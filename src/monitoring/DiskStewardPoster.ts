/**
 * DiskStewardPoster — writes and sends a machine's disk post (spec docs/specs/disk-steward.md §3.5).
 *
 * Runs only on the lease holder. The text comes from a fixed template and the
 * numbers in the due post. Folders are not named (the full list is in GET /disk-steward);
 * agent names that came from a machine's measurement are cleaned.
 * No free text from any machine is ever posted. No line asks the reader for anything.
 */
import { notificationStamper, withNotificationEnvelope } from '../messaging/notificationStampers.js';
import { diskFloorEnvelope, QuietRecordedError } from '../messaging/NotificationSelectivityGate.js';
import { consolePageUrl, type OperatorLinkOrigin } from '../server/dashboardPaths.js';
import { shortageStep } from './diskSteward/levels.js';
import type { DuePost, SendOutcome } from './DiskSteward.js';

const stampNotification = notificationStamper('src/monitoring/DiskStewardPoster.ts');
const GiB = 1024 ** 3;

const gib = (b: number): string => {
  const v = b / GiB;
  return v >= 10 ? `${Math.round(v)} GiB` : `${v.toFixed(1)} GiB`;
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

const CATEGORY_LABEL: Record<string, string> = { 'npm-cache': 'npm cache', 'derived-data': 'Xcode build files', 'context-archive': 'old conversation transcripts', 'update-leftovers': 'leftover update downloads' };

function ago(ms: number): string {
  const h = Math.round(ms / 3_600_000);
  return h < 1 ? 'just now' : h === 1 ? '1 h ago' : `${h} h ago`;
}

const diskCare = (post: DuePost) => post.kind === 'recovery' || !post.pruneEnabled ? "I'm keeping an eye on the space." : "I'm on it and keep clearing what is safe.";

export function renderPost(post: DuePost, now: number = Date.now()): string {
  const name = cleanMachineName(post.machineName) ?? post.machineId.slice(0, 12);
  const pct = post.total > 0 ? Math.round((post.free / post.total) * 100) : 0;
  const lines: string[] = [];
  if (post.kind === 'recovery') {
    lines.push(`${name}: enough space again for a day, ${gib(post.free)} free of ${gib(post.total)} (${pct}%). ${diskCare(post)}`);
    return lines.join('\n');
  }
  let head = `${name}: ${gib(post.free)} free of ${gib(post.total)} (${pct}%)`;
  if (post.change24h !== null && Math.abs(post.change24h) >= 0.5 * GiB) head += post.change24h < 0 ? `, down ${gib(-post.change24h)} in the last day` : `, up ${gib(post.change24h)} in the last day`;
  head += '.';
  // Read from the free space itself: an older machine marks a post critical on a forecast alone.
  if (post.total > 0 && shortageStep(post.free, post.total) === 3) head += ' That is below the 5% where uploads are refused.';
  const lowHours = typeof post.lowSince === 'number' ? Math.floor((now - post.lowSince) / 3_600_000) : 0;
  if (lowHours >= 1) head += ` This began ${lowHours < 48 ? `${lowHours} h` : `${Math.floor(lowHours / 24)} days`} ago.`;
  head += ' ' + diskCare(post);
  lines.push(head);

  if (post.cleared.length) {
    const total = post.cleared.reduce((a, c) => a + c.bytes, 0);
    lines.push(`I cleared ${gib(total)} just now: ${post.cleared.map((c) => `${CATEGORY_LABEL[c.category] ?? c.category} ${gib(c.bytes)}`).join(', ')}.`);
  }
  if (post.cleanupNotHelping) lines.push('Automatic cleanup is not freeing enough; space has to come from elsewhere.');
  if (!post.pruneEnabled && post.cacheReclaimableBytes >= 0.5 * GiB) {
    lines.push(`${gib(post.cacheReclaimableBytes)} of npm cache and Xcode build files can be cleared; automatic cleanup on ${name} is off or only in preview. Ask me here if you want to know more.`);
  }
  const wt = post.worktrees;
  if (wt) {
    if (wt.reclaimable > 0) {
      const size = wt.reclaimableBytes !== null ? ` (${gib(wt.reclaimableBytes)})` : '';
      lines.push(post.reaperArmed
        ? `Finished worktrees: ${wt.reclaimable}${size}; the worktree cleaner removes them on its next pass.`
        : `Finished worktrees: ${wt.reclaimable}${size} the worktree cleaner can remove; it is off or only in preview on ${name}.`);
    }
    const inUse = wt.kept['in-use'] ?? 0;
    const dirty = wt.kept['uncommitted-changes'] ?? 0;
    const parts: string[] = [];
    if (inUse) parts.push(`${inUse} in use or linked to by other checkouts`);
    if (dirty) parts.push(`${dirty} with work or leftovers I can't prove are safe (tracked)`);
    if (parts.length) lines.push(`Worktrees kept on purpose: ${parts.join(', ')}.`);
  }
  const wd = post.wholeDisk;
  // A peer's post arrives as data: render only well-formed numbers and names.
  if (wd && typeof wd.usedBytes === 'number' && wd.usedBytes > 0 && Array.isArray(wd.owners)) {
    const valid = wd.owners.filter((o) => o && typeof o.owner === 'string' && typeof o.bytes === 'number' && Number.isFinite(o.bytes));
    const owners = valid
      .filter((o) => !o.owner.startsWith('~/'))
      .map((o) => { const n = cleanName(o.owner); return n ? `agent ${n} ${gib(o.bytes)}` : null; })
      .filter((x): x is string => x !== null)
      .slice(0, 5);
    const folders = valid.filter((o) => o.owner.startsWith('~/')).reduce((a, o) => a + o.bytes, 0);
    if (folders > 0) owners.push(`other folders in the home folder ${gib(folders)}`);
    if (owners.length) {
      const when = ` (measured ${typeof wd.at === 'number' ? ago(now - wd.at) : 'earlier'}${wd.partial ? ', partial: at least these' : ''})`;
      const what = `folders I don't open (personal files, app data, the system)${Array.isArray(wd.unfinished) && wd.unfinished.length ? " or didn't finish counting" : ''}`;
      const rest = typeof wd.notOpenedBytes === 'number' && wd.notOpenedBytes >= 0.5 * GiB ? `; ${gib(wd.notOpenedBytes)} is in ${what}` : '';
      lines.push(`Whole disk, ${gib(wd.usedBytes)} used: ${owners.join(', ')}${rest}${when}.`);
    }
  }
  // Only a cleanup that is on and went silent is named; off is a choice, and never seen may be an older version.
  const stopped = (Array.isArray(wd?.cleanups) ? wd.cleanups : [])
    .map((c) => { const n = c && c.state === 'stopped' && typeof c.agent === 'string' ? cleanName(c.agent) : null; return n ? `${c.cleaner === 'work-copies' ? 'work copies' : 'caches'} of agent ${n}` : null; })
    .filter((n): n is string => !!n);
  if (stopped.length) lines.push(`No automatic cleanup for over two days: ${stopped.slice(0, 5).join(', ')}${stopped.length > 5 ? ` and ${stopped.length - 5} more` : ''}.`);
  if (!post.pruneEnabled && !post.cleared.length && post.cacheReclaimableBytes < 0.5 * GiB) {
    lines.push('Nothing here is safe for me to clear automatically.');
  }
  return lines.join('\n');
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
