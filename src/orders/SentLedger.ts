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
 */
import fs from 'node:fs';
import path from 'node:path';

export const SENT_MAX_ATTEMPTS = 3;
const KEEP_MS = 30 * 24 * 60 * 60_000;

export type SentState = 'pending' | 'sent' | 'gave-up';

export interface SentRow {
  key: string;
  state: SentState;
  attempts: number;
  at: string;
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

  /** May this key be sent now? False once sent or given up. */
  shouldSend(key: string): boolean {
    const r = this.get(key);
    return !r || r.state === 'pending';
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
    this.put({ key, state: 'pending', attempts, at: new Date(this.now()).toISOString() });
    return true;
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

  /** Fold in another machine's rows (a former lease holder's), keeping the stronger state. */
  absorb(rows: SentRow[]): void {
    this.load();
    const rank: Record<SentState, number> = { pending: 0, 'gave-up': 1, sent: 2 };
    for (const r of rows) {
      if (!r || typeof r.key !== 'string' || !(r.state in rank)) continue;
      const mine = this.rows.get(r.key);
      if (!mine || rank[r.state] > rank[mine.state]) this.rows.set(r.key, { ...r });
    }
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
