/**
 * SentLedger — the order pass's record of what it sent (docs/specs/orders-come-back.md,
 * "Record of sending").
 *
 * Each key (an issuer's list for a local date, or one notice for one order at
 * one moment) is written `pending` with an attempt count BEFORE the send and
 * stamped `sent` after it is accepted. Inter-session messages carry no
 * idempotency key, so a crash between send and stamp can repeat a send; three
 * attempts per key is the brake, after which the key is `gave-up` and the list
 * stays available by pull. Rows older than 30 days are dropped on load.
 *
 * A send that was definitely refused (the router answered "not delivered") is not
 * a crash between send and stamp, so it does not use up one of the three
 * attempts: `recordFailure` gives the attempt back and holds the key for a
 * growing wait (5 minutes, doubling, at most 6 hours) before the next try.
 * After SENT_MAX_REFUSALS refusals (about two and a half days) the key is
 * `gave-up`; the order stays on the issuer's list and the Chief of Staff copy.
 */
import fs from 'node:fs';
import path from 'node:path';

export const SENT_MAX_ATTEMPTS = 3;
/** Refused sends allowed per key before it gives up (5 min doubling to 6 h: about 58 hours). */
export const SENT_MAX_REFUSALS = 16;
/** Wait after the first refusal; it doubles with each further refusal. */
export const SENT_FAILURE_WAIT_BASE_MS = 5 * 60_000;
/** The longest wait between two tries after refusals. */
export const SENT_FAILURE_WAIT_MAX_MS = 6 * 60 * 60_000;
const KEEP_MS = 30 * 24 * 60 * 60_000;
/** The key shapes this ledger writes: notice, pick-up, digest, Chief of Staff copy and list. */
const KEY_RE = /^(?:n|p|d|cos7|cosd):[^\n]{1,300}$/;
/** At most this many rows are read from one absorb: the peer reader's 16 machines x 5,000 rows. */
const ABSORB_MAX_ROWS = 80_000;

export type SentState = 'pending' | 'sent' | 'gave-up';

export interface SentRow {
  key: string;
  state: SentState;
  attempts: number;
  at: string;
  /** Sends the router definitely refused for this key (not counted as attempts). */
  failures?: number;
  /** No new attempt before this time (the wait after a refused send). */
  holdUntil?: string;
}

const RANK: Record<SentState, number> = { pending: 0, 'gave-up': 1, sent: 2 };

/**
 * A row from another machine, checked field by field: a key this ledger would write,
 * a known state, a whole attempt count within the cap, and a readable time inside the
 * kept window and not in the future (one day of clock skew allowed). Anything else is
 * dropped. Returns a clean copy carrying only the known fields.
 */
export function validSentRow(r: unknown, nowMs: number): SentRow | null {
  if (!r || typeof r !== 'object') return null;
  const o = r as Record<string, unknown>;
  if (typeof o.key !== 'string' || !KEY_RE.test(o.key)) return null;
  if (typeof o.state !== 'string' || !Object.hasOwn(RANK, o.state)) return null;
  if (typeof o.attempts !== 'number' || !Number.isInteger(o.attempts) || o.attempts < 0 || o.attempts > SENT_MAX_ATTEMPTS) return null;
  const at = typeof o.at === 'string' ? Date.parse(o.at) : NaN;
  if (!Number.isFinite(at) || at < nowMs - KEEP_MS || at > nowMs + 24 * 60 * 60_000) return null;
  const row: SentRow = { key: o.key, state: o.state as SentState, attempts: o.attempts, at: new Date(at).toISOString() };
  if (o.failures !== undefined) {
    if (typeof o.failures !== 'number' || !Number.isInteger(o.failures) || o.failures < 0 || o.failures > SENT_MAX_REFUSALS) return null;
    row.failures = o.failures;
  }
  if (o.holdUntil !== undefined) {
    const h = typeof o.holdUntil === 'string' ? Date.parse(o.holdUntil) : NaN;
    if (!Number.isFinite(h) || h > nowMs + SENT_FAILURE_WAIT_MAX_MS + 24 * 60 * 60_000) return null;
    row.holdUntil = new Date(h).toISOString();
  }
  return row;
}

export class SentLedger {
  readonly file: string;
  private rows = new Map<string, SentRow>();
  private loaded = false;
  writeFailures = 0;

  constructor(stateDir: string, private readonly now: () => number = Date.now) {
    this.file = path.join(stateDir, 'state', 'follow-through', 'sent.jsonl');
  }

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    let text = '';
    try { text = fs.readFileSync(this.file, 'utf-8'); } catch { return; /* @silent-fallback-ok — no ledger yet */ }
    const cutoff = this.now() - KEEP_MS;
    for (const line of text.split('\n')) {
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line) as SentRow;
        if (typeof r.key !== 'string' || Date.parse(r.at) < cutoff) continue;
        this.rows.set(r.key, r);
      } catch { /* @silent-fallback-ok — a torn last line is skipped */ }
    }
    this.compact();
  }

  get(key: string): SentRow | null {
    this.load();
    return this.rows.get(key) ?? null;
  }

  /** May this key be sent now? False once sent or given up, and while waiting after a refused send. */
  shouldSend(key: string): boolean {
    const r = this.get(key);
    if (!r) return true;
    if (r.state !== 'pending') return false;
    return !(r.holdUntil && Date.parse(r.holdUntil) > this.now());
  }

  /** Mark an attempt BEFORE sending. Returns false (and stamps gave-up) past the cap. */
  beginAttempt(key: string): boolean {
    this.load();
    const r = this.rows.get(key);
    const attempts = (r?.attempts ?? 0) + 1;
    if (r && r.state !== 'pending') return false;
    if (attempts > SENT_MAX_ATTEMPTS) {
      this.put({ key, state: 'gave-up', attempts: r?.attempts ?? SENT_MAX_ATTEMPTS, at: new Date(this.now()).toISOString() });
      return false;
    }
    this.put({ ...this.carry(r), key, state: 'pending', attempts, at: new Date(this.now()).toISOString() });
    return true;
  }

  /**
   * The send for this key was definitely refused (nothing was delivered). Gives the
   * attempt back, so a refusal never counts toward the three-attempt brake, and holds
   * the key for a growing wait before the next try.
   */
  recordFailure(key: string): void {
    this.load();
    const r = this.rows.get(key);
    if (r && r.state !== 'pending') return;
    const failures = Math.min((r?.failures ?? 0) + 1, SENT_MAX_REFUSALS);
    const attempts = Math.max((r?.attempts ?? 1) - 1, 0);
    const nowMs = this.now();
    if (failures >= SENT_MAX_REFUSALS) {
      // The settling brake for refusals: the key stops trying; the order is still listed by pull.
      this.put({ key, state: 'gave-up', attempts, at: new Date(nowMs).toISOString(), failures });
      return;
    }
    const wait = Math.min(SENT_FAILURE_WAIT_BASE_MS * 2 ** Math.min(failures - 1, 20), SENT_FAILURE_WAIT_MAX_MS);
    this.put({ key, state: 'pending', attempts, at: new Date(nowMs).toISOString(), failures, holdUntil: new Date(nowMs + wait).toISOString() });
  }

  private carry(r: SentRow | undefined): Partial<SentRow> {
    return r?.failures ? { failures: r.failures } : {};
  }

  markSent(key: string): void {
    const r = this.get(key);
    this.put({ key, state: 'sent', attempts: r?.attempts ?? 1, at: new Date(this.now()).toISOString() });
  }

  /** Rows for a merged read by a new lease holder. */
  all(): SentRow[] {
    this.load();
    return [...this.rows.values()];
  }

  /**
   * Fold in another machine's rows (a former lease holder's), keeping the stronger
   * state; between two pending rows the higher attempt count wins, so an attempt the
   * other machine may have sent still counts here. Each row is validated first, and a
   * row that changes this ledger is written to disk, so a restart keeps it.
   * Returns how many rows were taken.
   */
  absorb(rows: unknown): number {
    this.load();
    if (!Array.isArray(rows)) return 0;
    const nowMs = this.now();
    let taken = 0;
    for (const raw of rows.slice(0, ABSORB_MAX_ROWS)) {
      const r = validSentRow(raw, nowMs);
      if (!r) continue;
      const mine = this.rows.get(r.key);
      const stronger = !mine
        || RANK[r.state] > RANK[mine.state]
        || (r.state === 'pending' && mine.state === 'pending' && r.attempts > mine.attempts);
      if (!stronger) continue;
      // A peer's wait is advice for its own sends; this machine keeps its own wait and
      // the higher refusal count, so taking a peer row never shortens the next wait.
      const { holdUntil: _peerHold, ...rest } = r;
      const row: SentRow = { ...rest };
      const failures = Math.max(mine?.failures ?? 0, rest.failures ?? 0);
      if (failures) row.failures = failures; else delete row.failures;
      if (mine?.holdUntil && row.state === 'pending') row.holdUntil = mine.holdUntil;
      this.put(row);
      taken++;
    }
    return taken;
  }

  private put(row: SentRow): void {
    this.rows.set(row.key, row);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.appendFileSync(this.file, `${JSON.stringify(row)}\n`, 'utf-8');
    } catch (err) {
      // @silent-fallback-ok — counted on the pass status; the in-memory row still guards this process.
      this.writeFailures++;
      console.warn(`[follow-through] sent ledger write failed: ${err}`);
    }
  }

  private compact(): void {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      fs.writeFileSync(tmp, [...this.rows.values()].map((r) => JSON.stringify(r)).join('\n') + (this.rows.size ? '\n' : ''), 'utf-8');
      fs.renameSync(tmp, this.file);
    } catch { /* @silent-fallback-ok — compaction is housekeeping; appends still work */ }
  }
}
