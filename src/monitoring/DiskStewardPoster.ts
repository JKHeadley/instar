/**
 * DiskStewardPoster — writes and sends a machine's disk post (spec docs/specs/disk-steward.md §3.5).
 *
 * Runs only on the lease holder. The text comes from a fixed template and the
 * numbers in the due post. Folders are not named (the full list is in GET /disk-steward);
 * cleanup details stay on the machine page.
 * No free text from any machine is ever posted. No line asks the reader for anything.
 */
import { notificationStamper, withNotificationEnvelope } from '../messaging/notificationStampers.js';
import { diskFloorEnvelope, QuietRecordedError } from '../messaging/NotificationSelectivityGate.js';
import { consolePageUrl, type OperatorLinkOrigin } from '../server/dashboardPaths.js';
import { shortageStep } from './diskSteward/levels.js';
import type { DuePost, SendOutcome } from './DiskSteward.js';

const stampNotification = notificationStamper('src/monitoring/DiskStewardPoster.ts');
const gb = (bytes: number): string => {
  const value = bytes / 1_000_000_000;
  return (value < 10 ? value.toFixed(1) : Math.round(value)) + ' GB';
};

/** Machine-supplied names: only safe characters, at most 60 of them. */
export function cleanName(name: string): string | null {
  const t = name.trim();
  if (!t || t.length > 60 || !/^[A-Za-z0-9._\-/]+$/.test(t) || t.includes('..')) return null;
  return t;
}

/** A machine's display name: letters, digits, spaces and simple punctuation, at most 40 characters. */
export function cleanMachineName(name: string): string | null {
  const t = name.trim().replace(/\s+/g, ' ');
  if (!t || t.length > 40 || !/^[A-Za-z0-9 ._'()\-]+$/.test(t)) return null;
  return t;
}

export function renderPost(post: DuePost): string {
  const name = cleanMachineName(post.machineName) ?? post.machineId.slice(0, 12);
  const amount = `${gb(post.free)} of ${gb(post.total)} are free`;
  if (post.kind === 'manual') {
    if (post.total <= 0) return `${name} has no current storage reading.`;
    const freed = post.cleared.reduce((sum, c) => sum + c.bytes, 0);
    return `${name} has ${gb(post.free)} free of ${gb(post.total)}.${freed >= 1e8 ? ` The last clearing freed ${gb(freed)}.` : ''}`;
  }
  if (post.kind === 'recovery') return `${name} has enough space again: ${amount}.`;
  // Older peers can mark a forecast alone critical. Use the actual upload boundary.
  const full = post.total > 0 && shortageStep(post.free, post.total) === 3;
  const pct = post.total > 0 ? Math.round(post.free / post.total * 100) : 0;
  const head = `${name} is ${full ? 'almost full' : 'getting low on space'}: ${amount} (${pct}%).`;
  const uploads = full ? " New files can't be uploaded there until there is more room." : '';
  const care = !post.pruneEnabled
    ? `Automatic clearing is off there, so I'm watching it and will tell you ${full ? 'when it' : 'if it gets full or'} has enough space again.`
    : post.cleanupNotHelping
      ? "Clearing alone isn't enough. I'm keeping at it, and I'll tell you when it has enough space again."
      : full ? "I'm clearing what is safe to remove." : "I'm already clearing what is safe to remove.";
  return `${head}${uploads} ${care}`;
}

export interface PosterDeps {
  operatorLinkOrigin?: () => OperatorLinkOrigin;
  resolveTopicId: () => Promise<number | null>;
  sendToTopic: (topicId: number, text: string) => Promise<unknown>;
  log: (e: Record<string, unknown>) => void;
  /** The owner explicitly quieted disk notices (no-data-loss-on-machine-death.md §6.2): the post says so. */
  ownerQuieted?: () => boolean;
}

/** The line a disk post carries when the owner chose to keep disk notices quiet (§6.2: the choice stays, and the post shows it). */
export const OWNER_QUIET_LINE = 'Disk notices are switched off, so this one waits in your Notifications feed. You can turn them back on there.';

export function makeDiskStewardSender(deps: PosterDeps): (post: DuePost) => Promise<SendOutcome> {
  return async (post) => {
    const topicId = await deps.resolveTopicId();
    if (topicId === null) { deps.log({ event: 'post-no-topic', postId: post.postId }); return 'failed'; }
    let quieted = false;
    try { quieted = deps.ownerQuieted?.() === true; } catch { quieted = false; } // @silent-fallback-ok — unknown choice: the post goes out without the line
    const body = renderPost(post);
    let text = quieted ? `${body}\n${OWNER_QUIET_LINE}` : body;
    try {
      const address = deps.operatorLinkOrigin?.();
      if (address?.kind === 'public' && post.machineId) {
        const id = post.machineId === 'local' ? 'self' : post.machineId;
        text += '\n' + consolePageUrl(address.origin, '#/capacity/machines?m=' + encodeURIComponent(id));
      }
    } catch { /* @silent-fallback-ok — a missing machine link must never hold a disk warning */ }
    try {
      if (post.critical && post.kind !== 'recovery') {
        await withNotificationEnvelope(diskFloorEnvelope(post.machineId, post.episodeStart, post.stage), async () => deps.sendToTopic(topicId, text));
      } else {
        await withNotificationEnvelope(stampNotification(), async () => deps.sendToTopic(topicId, text));
      }
    } catch (e) {
      // The gate recorded it quietly: no person saw it, so it is NOT delivered
      // (no-data-loss-on-machine-death.md §6.2). It must not reset the repeat clock or
      // advance the backoff; the steward retries on its send backoff, and the daily
      // summary of quiet notices runs on any day a disk post was quiet.
      if (e instanceof QuietRecordedError) {
        deps.log({ event: 'recorded-quiet', postId: post.postId, machineId: post.machineId, quietId: e.receipt.quietId });
        return 'not-delivered';
      }
      throw e;
    }
    deps.log({ event: 'posted', postId: post.postId, machineId: post.machineId, kind: post.kind, level: post.level, critical: post.critical });
    return 'posted';
  };
}
