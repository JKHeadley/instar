/**
 * Approval reminder for sign-in repairs (CMT-1541, operator 2026-11-09).
 *
 * A repair in `approval` mode waits in state `suggested` until the operator taps
 * Repair. Its first notice is raised once, on the attention path; if that notice
 * is missed the repair can wait unseen for a day (a gearfinity3d repair on the
 * Mac Studio waited from 2026-11-08 10:30 UTC). This reminds ONCE per waiting
 * spell, after `thresholdMs`, on the same attention row as the first notice
 * (same condition key), with a direct link to the Accounts page's "Needs you"
 * section.
 *
 * No reminder is sent during the operator's night hours (the same local window the slow
 * retry's re-offers respect, default 23:00-08:00); it goes out at the first pass after.
 *
 * Signal only: it never approves, starts, or changes a repair. Delivery goes
 * through the caller's notify (the existing attention path), so Quiet-by-Default
 * holds: the row lands in the attention queue / Notifications feed, and pushes
 * only where the operator chose to push that category.
 *
 * The link must open on the operator's phone: while this agent's tunnel is configured but not
 * up yet (right after a restart), the caller returns `'deferred'` and the pass tries again
 * later, instead of sending a localhost link.
 *
 * Restart-safe without new state: the reminder text names the absolute time the
 * wait started, so a restart that re-sends it lands as an unchanged repeat on
 * the same attention row (no second push). A new waiting spell (re-offered
 * repair) has a new start time and gets its own reminder.
 */

/* @self-action-controller: relogin-approval-reminder */
import type { SubscriptionReloginEpisode, SubscriptionReloginEvent } from './SubscriptionReloginStore.js';

export const DEFAULT_APPROVAL_REMINDER_HOURS = 4;

export interface RepairReceipt {
  stop: string; attempted: number; first: number | null; reminded: boolean; messageId?: string;
}
export interface RepairHandover {
  read: (cell: string) => RepairReceipt | null;
  save: (cell: string, receipt: RepairReceipt) => void;
  machineName?: () => string;
  ready?: () => boolean;
  phase: (messageId: string) => Promise<string | undefined>;
  deliver: (line: string) => Promise<string | null>;
}

export interface RepairReader { machine: string; session: string }

/** Resolve afresh on each delivery. A configured remote reader needs no local session. */
export async function deliverRepairLetter(line: string, route: {
  reader: unknown;
  sessions: () => ReadonlyArray<{ tmuxSession: string }>;
  main: () => string | null | undefined;
  alive: (session: string) => boolean;
  send: (target: RepairReader, body: string) => Promise<{ phase: string; messageId: string }>;
}): Promise<string | null> {
  let target: RepairReader;
  if (route.reader != null) {
    const { machine, session } = route.reader as Partial<RepairReader>;
    if (typeof machine !== 'string' || !machine.trim() || typeof session !== 'string' || !session.trim()) return null;
    target = { machine, session };
  } else {
    const watcher = route.sessions().find(s => (s.tmuxSession === 'token-pacing' || s.tmuxSession.endsWith('-token-pacing'))
      && route.alive(s.tmuxSession));
    const session = watcher?.tmuxSession ?? route.main();
    if (!session || !route.alive(session)) return null;
    target = { machine: 'local', session };
  }
  const receipt = await route.send(target, line);
  return ['queued', 'received', 'delivered', 'relaying', 'read'].includes(receipt.phase) ? receipt.messageId : null;
}

const explanations: Record<string, string> = {
  'token-refused-after-closure': 'The account token was refused after it had cleared the repair.',
  'login-method-not-autonomous': 'No sign-in method is registered for this account on this machine.',
  'agent-hard-line': 'The helper reached a step reserved for the account holder.',
  'phone-confirmation': 'The account holder needs to confirm on their device.',
  'automation-permission': 'The machine needs permission to operate the browser.',
  'permission-expansion': 'The requested permissions changed.',
  'vault-reference-missing': 'The saved sign-in details are incomplete.',
  'passkey-refused': 'The provider declined the passkey.',
  'wrong-identity': 'The signed-in identity did not match.',
  'unexpected-origin': 'The sign-in opened an unexpected site.',
  'provider-rejected': 'The sign-in was declined or approval expired.',
  'authority-degraded': 'The machine could not verify permission to proceed.',
  'no-healthy-seat': 'No other account could run the helper.',
  'uncertain-external-outcome': 'The previous attempt has no confirmed result.',
  'captcha': 'The provider needs the account holder to verify their presence.',
};

/** Use the repair scan and existing agent state. A refused delivery keeps its attempt time only. */
export async function handOverRepair(port: RepairHandover, account: string, machine: string, stop: string,
  reason: string, handsOff: boolean, now: number): Promise<void> {
  try {
    await deliverHandover(port, account, machine, stop, reason, handsOff, now);
  } catch {
    // @silent-fallback-ok: leave delivery due for the next repair scan if the session or state is unavailable.
    return;
  }
}

async function deliverHandover(port: RepairHandover, account: string, machine: string, stop: string,
  reason: string, handsOff: boolean, now: number): Promise<void> {
  if (port.ready?.() === false) return;
  const cell = JSON.stringify([machine, account]);
  const prior = port.read(cell);
  const last = prior?.stop === stop ? prior : null;
  if (last && now - last.attempted < 15 * 60_000) return;
  let first = last?.first ?? null;
  if (last?.messageId) {
    const phase = await port.phase(last.messageId);
    if (phase === 'failed' || phase === 'dead-lettered') {
      if (!last.reminded) first = null;
    } else if (last.reminded) return;
  }
  const repeat = first !== null;
  if (first !== null && (handsOff || reason === 'agent-hard-line' || reason === 'token-refused-after-closure'
      || now - first < 86_400_000)) return;
  const label = (value: string, fallback: string) =>
    /^[a-zA-Z0-9 ._-]{1,100}$/.test(value) && !/\d{4}|oauth_token|vault/i.test(value) ? value : fallback;
  const why = Object.prototype.hasOwnProperty.call(explanations, reason) ? explanations[reason]
    : `The repair stopped (${label(reason, 'unknown reason')}).`;
  const next = handsOff ? 'This account is not touched by us. Leave it alone.'
    : 'Use the subscription-signin procedure to sign in by hand. Leave any step only the account holder can take to them.';
  const reminder = repeat ? ' Please name a day for follow-up.' : '';
  const where = label(port.machineName?.() || machine, 'the originating machine');
  const who = label(account, 'the account shown in the repair record');
  // Persist the attempt before sending so a refusal or exception is paced across restarts.
  const attempt = { stop, attempted: now, first, reminded: false };
  port.save(cell, attempt);
  const messageId = await port.deliver(`Internal only. Do not message a person about this letter. Sign-in stopped for ${who} on ${where}. ${why} ${next}${reminder}`);
  if (messageId) port.save(cell, { ...attempt, first: first ?? now, reminded: repeat, messageId });
}
const MIN_TICK_MS = 60_000;

export interface ApprovalReminderDue {
  episode: SubscriptionReloginEpisode;
  waitingSinceMs: number;
  /** One reminder per waiting spell: episode id + the moment the wait began. */
  key: string;
}

/** When the current wait began: the newest event INTO `suggested`, else the row's last update. */
export function waitingSinceMs(episode: SubscriptionReloginEpisode, eventsNewestFirst: SubscriptionReloginEvent[]): number | null {
  const entered = eventsNewestFirst.find((e) => e.toState === 'suggested');
  const t = Date.parse(entered?.at ?? episode.updatedAt);
  return Number.isFinite(t) ? t : null;
}

/** Approval-mode repairs that have waited at least `thresholdMs` and were not reminded this spell. */
export function dueApprovalReminders(
  episodes: SubscriptionReloginEpisode[],
  opts: { nowMs: number; thresholdMs: number; waitingSince: (ep: SubscriptionReloginEpisode) => number | null; sent: ReadonlySet<string> },
): ApprovalReminderDue[] {
  if (!(opts.thresholdMs > 0)) return [];
  const out: ApprovalReminderDue[] = [];
  for (const episode of episodes) {
    if (episode.state !== 'suggested' || episode.mode !== 'approval') continue;
    const since = opts.waitingSince(episode);
    if (since === null || opts.nowMs - since < opts.thresholdMs) continue;
    const key = `${episode.id}@${new Date(since).toISOString()}`;
    if (opts.sent.has(key)) continue;
    out.push({ episode, waitingSinceMs: since, key });
  }
  return out;
}

/** "Nov 8, 3:30 AM" in this machine's time zone — absolute, so the text never changes for one wait. */
export function waitStartWords(ms: number): string {
  return new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function approvalReminderSummary(input: {
  doorway: string; account: string | null; machine: string | null; waitingSinceMs: number; link: string;
}): string {
  const who = input.account ? ` for ${input.account}` : '';
  const where = input.machine ? ` on ${input.machine}` : '';
  return `A ${input.doorway} sign-in repair${who}${where} has been waiting for your approval since ${waitStartWords(input.waitingSinceMs)}. `
    + `Nothing happens until you approve it. Open Accounts and tap Repair: ${input.link}`;
}

export interface ApprovalReminderDeps {
  /** Episodes on THIS machine in state `suggested`. */
  listSuggested: () => SubscriptionReloginEpisode[];
  waitingSince: (ep: SubscriptionReloginEpisode) => number | null;
  /**
   * Deliver one reminder (the existing attention path). A rejection retries next tick.
   * Returning `'deferred'` means "not yet" (e.g. the tunnel has no public URL yet, so the link
   * would not open on the operator's phone): nothing is sent and the next pass tries again.
   */
  remind: (due: ApprovalReminderDue) => Promise<void | 'deferred'> | void | 'deferred';
  thresholdMs: number;
  /** True while a reminder must not be sent (the operator's night hours); the pass waits for the next tick. */
  inQuietHours?: (nowMs: number) => boolean;
  intervalMs?: number;
  now?: () => number;
  log?: (line: string) => void;
}

export class SubscriptionReloginApprovalReminder {
  private readonly sent = new Set<string>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  constructor(private readonly d: ApprovalReminderDeps) {}

  /** One pass. Returns the keys reminded on this pass. */
  async tick(): Promise<string[]> {
    if (this.running) return [];
    this.running = true;
    const done: string[] = [];
    try {
      const nowMs = (this.d.now ?? Date.now)();
      if (this.d.inQuietHours?.(nowMs)) return done;
      let episodes: SubscriptionReloginEpisode[] = [];
      try { episodes = this.d.listSuggested(); }
      catch { return done; /* @silent-fallback-ok: an unreadable store reminds nothing this pass; the next pass reads again */ }
      for (const due of dueApprovalReminders(episodes, { nowMs, thresholdMs: this.d.thresholdMs, waitingSince: this.d.waitingSince, sent: this.sent })) {
        try {
          if (await this.d.remind(due) === 'deferred') {
            this.d.log?.(`[relogin-reminder] reminder for ${due.episode.id} deferred (no public link yet); retrying next pass`);
            continue;
          }
          this.sent.add(due.key);
          done.push(due.key);
        } catch (err) {
          this.d.log?.(`[relogin-reminder] delivery failed for ${due.episode.id}; retrying next pass: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      // Forget spells that ended (approved, cancelled, re-offered) so the set stays bounded.
      const live = new Set(episodes.map((e) => e.id));
      for (const key of this.sent) if (!live.has(key.slice(0, key.indexOf('@')))) this.sent.delete(key);
      return done;
    } finally {
      this.running = false;
    }
  }

  start(): void {
    if (this.timer || !(this.d.thresholdMs > 0)) return;
    const every = Math.max(MIN_TICK_MS, this.d.intervalMs ?? 15 * 60_000);
    this.timer = setInterval(() => { void this.tick(); }, every);
    this.timer.unref?.();
    void this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
