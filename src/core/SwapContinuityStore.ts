/**
 * SwapContinuityStore — the honest record of account moves (spec:
 * docs/specs/account-move-continuity-repair.md §4 "Honest result").
 *
 * Each row is one account move of one conversation, keyed by the Telegram
 * topic id (as a string) or a Slack routing key plus the NEW session name. It
 * says which framework moved, the resume id, the source and landed account
 * ids, the pre-stop size and SHA-256 of the transcript prefix (Claude, Codex),
 * when the move happened, and its continuity state:
 *   pending  — resumability was proved and the respawn carries the same id;
 *   resumed  — pending plus the first-turn confirmation;
 *   fresh    — the respawn launched without a resume id, or a new id appeared;
 *   unknown  — not measurable (never reads as success).
 * A confirmable pending row DISPLAYS as `unconfirmed` once confirmation was
 * actually due and did not come: an inbound message reached the moved session
 * and more than an hour passed after it. A quiet conversation stays pending.
 *
 * Before a confirmer exists (`registerContinuityConfirmer()` not yet called),
 * rows are written `confirmable: false`: they never read unconfirmed, raise
 * nothing, emit no DegradationReporter event, and simply age out.
 *
 * Posture:
 *  - machine-local-justification: physical-credential-locality. Every row is
 *    derived from transcript files inside login homes on THIS machine's disk;
 *    its digest can only be checked against that disk. The read route reports
 *    this machine's moves only.
 *  - NOT in backups: a restored row could not be checked against files that
 *    are not on the restoring disk.
 *  - Kept OUT of swap-ledger.jsonl: the anti-thrash brakes and the busy-turn
 *    gate's ladder metrics read that ledger and must not see these rows, nor
 *    the `placement-failed:*` / `deferred:*` refusal counts kept here.
 *  - Account ids only — never a config-home path. Any account id containing a
 *    path separator is rejected.
 *  - Bounded: MAX_ROWS rows; resolved rows are evicted first; a new move's
 *    record is never dropped.
 *
 * The file is state/swap-continuity.json under the given stateDir, mode 0600,
 * written through SafeFsExecutor's atomic writer.
 */

import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';

export const MAX_ROWS = 500;
export const PENDING_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const UNCONFIRMED_AFTER_MS = 60 * 60 * 1000;
export const INBOUND_PERSIST_DEBOUNCE_MS = 60 * 1000;
export const UNCONFIRMED_CHECK_INTERVAL_MS = 60 * 60 * 1000;

export type SwapContinuityState = 'pending' | 'resumed' | 'fresh' | 'unknown';
export type SwapContinuityDisplayedState = SwapContinuityState | 'unconfirmed';

export interface SwapContinuityRow {
  /** Telegram topic id as a string, or a Slack routing key. */
  key: string;
  /** The NEW session name (after the move). */
  sessionName: string;
  framework: string;
  resumeId: string | null;
  sourceAccountId: string;
  landedAccountId: string | null;
  preStopSize: number | null;
  preStopSha256: string | null;
  /** ISO time of the move. */
  movedAt: string;
  state: SwapContinuityState;
  /** False until a first-turn confirmer is registered on this store. */
  confirmable: boolean;
  /** ISO time of the first inbound message after the move (null until one arrives). */
  lastInboundAt: string | null;
  /** ISO time this row was listed in an unconfirmed summary (each row once ever). */
  listedUnconfirmedAt: string | null;
  /** Transcript size placed after the stop (recorded at the respawn). */
  postStopSize?: number | null;
  /** ISO time of the respawn. */
  respawnAt?: string | null;
}

export interface SwapContinuityDisplayedRow extends SwapContinuityRow {
  displayedState: SwapContinuityDisplayedState;
}

/** Input to record(): defaults fill state/confirmable/lastInboundAt/listedUnconfirmedAt. */
export type SwapContinuityRecordInput = Omit<
  SwapContinuityRow,
  'state' | 'confirmable' | 'lastInboundAt' | 'listedUnconfirmedAt'
> & {
  state?: SwapContinuityState;
};

export type SwapContinuityPatch = Partial<
  Omit<SwapContinuityRow, 'key' | 'sessionName' | 'confirmable' | 'listedUnconfirmedAt'>
>;

export interface SwapContinuityListResult {
  rows: SwapContinuityDisplayedRow[];
  counts: Record<SwapContinuityDisplayedState, number>;
  evictedPending: number;
  /** Refusal / deferral counts by code (`placement-failed:*`, `deferred:*`). */
  refusals: Record<string, number>;
  confirmerRegistered: boolean;
}

/** The first-turn confirmer's handle; the store only records that one exists. */
export type ContinuityConfirmer = (row: SwapContinuityRow) => unknown;

interface PersistedShape {
  version: 1;
  rows: SwapContinuityRow[];
  evictedPending: number;
  refusals: Record<string, number>;
}

export interface SwapContinuityStoreOptions {
  stateDir: string;
  /** Injectable clock (ms since epoch). */
  now?: () => number;
}

const ACCOUNT_FIELDS = ['sourceAccountId', 'landedAccountId'] as const;
const MAX_CODE_LENGTH = 200;
const VALID_STATES: ReadonlySet<string> = new Set(['pending', 'resumed', 'fresh', 'unknown']);

export class SwapContinuityPathError extends Error {
  constructor(field: string) {
    super(`SwapContinuityStore: ${field} must be an account id, not a path`);
    this.name = 'SwapContinuityPathError';
  }
}

function assertAccountId(field: string, value: unknown): void {
  if (value === null || value === undefined) return;
  if (typeof value !== 'string') throw new SwapContinuityPathError(field);
  if (value.includes('/') || value.includes('\\')) throw new SwapContinuityPathError(field);
}

function rowId(key: string, sessionName: string): string {
  return `${key}\u0000${sessionName}`;
}

function isResolved(row: SwapContinuityRow): boolean {
  return row.state !== 'pending' || !row.confirmable;
}

export class SwapContinuityStore {
  readonly filePath: string;
  private readonly now: () => number;
  private rows: SwapContinuityRow[] = [];
  private evictedPending = 0;
  private refusals: Record<string, number> = {};
  private confirmer: ContinuityConfirmer | null = null;
  private lastPersistAt = Number.NEGATIVE_INFINITY;
  private dirty = false;
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(opts: SwapContinuityStoreOptions) {
    this.filePath = path.join(opts.stateDir, 'state', 'swap-continuity.json');
    this.now = opts.now ?? (() => Date.now());
    this.load();
  }

  // ── Confirmer ────────────────────────────────────────────────────────────

  /**
   * Called by the first-turn confirmer when it lands. New rows then start
   * `confirmable: true`; rows already written `confirmable: false` stay false.
   */
  registerContinuityConfirmer(fn: ContinuityConfirmer): void {
    this.confirmer = fn;
  }

  hasConfirmer(): boolean {
    return this.confirmer !== null;
  }

  getConfirmer(): ContinuityConfirmer | null {
    return this.confirmer;
  }

  // ── Writes ───────────────────────────────────────────────────────────────

  /** Record a new move. Never dropped: when full, an older row is evicted instead. */
  record(input: SwapContinuityRecordInput): SwapContinuityRow {
    for (const f of ACCOUNT_FIELDS) assertAccountId(f, input[f]);
    if (!input.key || !input.sessionName) throw new Error('SwapContinuityStore.record: key and sessionName are required');
    const state = input.state ?? 'pending';
    if (!VALID_STATES.has(state)) throw new Error(`SwapContinuityStore.record: invalid state ${String(state)}`);
    const row: SwapContinuityRow = {
      key: String(input.key),
      sessionName: String(input.sessionName),
      framework: input.framework,
      resumeId: input.resumeId ?? null,
      sourceAccountId: input.sourceAccountId,
      landedAccountId: input.landedAccountId ?? null,
      preStopSize: input.preStopSize ?? null,
      preStopSha256: input.preStopSha256 ?? null,
      movedAt: input.movedAt,
      state,
      confirmable: this.confirmer !== null,
      lastInboundAt: null,
      listedUnconfirmedAt: null,
    };
    if (input.postStopSize !== undefined) row.postStopSize = input.postStopSize;
    if (input.respawnAt !== undefined) row.respawnAt = input.respawnAt;

    const id = rowId(row.key, row.sessionName);
    this.rows = this.rows.filter((r) => rowId(r.key, r.sessionName) !== id);
    this.ageOut(this.now());
    while (this.rows.length >= MAX_ROWS) this.evictOne();
    this.rows.push(row);
    this.persist();
    return { ...row };
  }

  /** Patch an existing row. Returns the updated row, or null when there is none. */
  update(key: string, sessionName: string, patch: SwapContinuityPatch): SwapContinuityRow | null {
    for (const f of ACCOUNT_FIELDS) if (f in patch) assertAccountId(f, patch[f]);
    if (patch.state !== undefined && !VALID_STATES.has(patch.state)) {
      throw new Error(`SwapContinuityStore.update: invalid state ${String(patch.state)}`);
    }
    const row = this.find(key, sessionName);
    if (!row) return null;
    const { key: _k, sessionName: _s, confirmable: _c, listedUnconfirmedAt: _l, ...safe } =
      patch as SwapContinuityPatch & Partial<SwapContinuityRow>;
    Object.assign(row, safe);
    this.persist();
    return { ...row };
  }

  /**
   * Note an inbound message to a moved conversation. Only acts on a key with a
   * pending row (an in-memory lookup). Stores the FIRST inbound after the move:
   * that is when confirmation became due. Persisted at most once a minute.
   * Returns true when a row was changed.
   */
  noteInbound(key: string, at: string | number | Date = this.now()): boolean {
    const atMs = typeof at === 'number' ? at : new Date(at).getTime();
    if (!Number.isFinite(atMs)) return false;
    let changed = false;
    for (const row of this.rows) {
      if (row.key !== String(key) || row.state !== 'pending' || row.lastInboundAt) continue;
      if (atMs < Date.parse(row.movedAt)) continue; // an inbound before the move is not due
      row.lastInboundAt = new Date(atMs).toISOString();
      changed = true;
    }
    if (!changed) return false;
    this.dirty = true;
    const nowMs = this.now();
    const elapsed = nowMs - this.lastPersistAt;
    if (elapsed >= INBOUND_PERSIST_DEBOUNCE_MS) {
      this.persist();
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        try {
          if (this.dirty) this.persist();
        } catch {
          /* @silent-fallback-ok: the next write flushes the dirty rows */
        }
      }, INBOUND_PERSIST_DEBOUNCE_MS - elapsed);
      this.flushTimer.unref?.();
    }
    return true;
  }

  /** Count a refusal or deferral by code (`placement-failed:*`, `deferred:*`). */
  noteRefusal(code: string): void {
    const c = String(code).slice(0, MAX_CODE_LENGTH);
    if (!c) return;
    this.refusals[c] = (this.refusals[c] ?? 0) + 1;
    this.persist();
  }

  /** Write any debounced inbound times now. */
  flush(): void {
    if (this.dirty) this.persist();
  }

  /** Stop the debounce timer (flushing first). */
  close(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.flush();
  }

  // ── Reads ────────────────────────────────────────────────────────────────

  get(key: string, sessionName: string): SwapContinuityRow | null {
    const row = this.find(key, sessionName);
    return row ? { ...row } : null;
  }

  /** True when the key has a pending row (cheap in-memory check for inbound paths). */
  hasPending(key: string): boolean {
    return this.rows.some((r) => r.key === String(key) && r.state === 'pending');
  }

  list(nowMs: number = this.now()): SwapContinuityListResult {
    if (this.ageOut(nowMs)) this.persist();
    const counts: Record<SwapContinuityDisplayedState, number> = {
      pending: 0, resumed: 0, fresh: 0, unknown: 0, unconfirmed: 0,
    };
    const rows = this.rows
      .map((r) => ({ ...r, displayedState: this.displayedState(r, nowMs) }))
      .sort((a, b) => Date.parse(b.movedAt) - Date.parse(a.movedAt));
    for (const r of rows) counts[r.displayedState] += 1;
    return {
      rows,
      counts,
      evictedPending: this.evictedPending,
      refusals: { ...this.refusals },
      confirmerRegistered: this.confirmer !== null,
    };
  }

  displayedState(row: SwapContinuityRow, nowMs: number = this.now()): SwapContinuityDisplayedState {
    if (row.state !== 'pending' || !row.confirmable || !row.lastInboundAt) return row.state;
    const inbound = Date.parse(row.lastInboundAt);
    if (!Number.isFinite(inbound)) return row.state;
    return nowMs - inbound > UNCONFIRMED_AFTER_MS ? 'unconfirmed' : 'pending';
  }

  /**
   * Rows that NEWLY read unconfirmed (each listed once ever). Returns [] when
   * no confirmer is registered. Marks the returned rows listed and persists.
   */
  checkUnconfirmed(nowMs: number = this.now()): SwapContinuityRow[] {
    let changed = this.ageOut(nowMs);
    if (!this.confirmer) {
      if (changed) this.persist();
      return [];
    }
    const out: SwapContinuityRow[] = [];
    const stamp = new Date(nowMs).toISOString();
    for (const row of this.rows) {
      if (row.listedUnconfirmedAt) continue;
      if (this.displayedState(row, nowMs) !== 'unconfirmed') continue;
      row.listedUnconfirmedAt = stamp;
      out.push({ ...row });
      changed = true;
    }
    if (changed) this.persist();
    return out;
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private find(key: string, sessionName: string): SwapContinuityRow | undefined {
    const id = rowId(String(key), String(sessionName));
    return this.rows.find((r) => rowId(r.key, r.sessionName) === id);
  }

  /** Confirmable pending rows older than PENDING_MAX_AGE_MS become unknown (one report each). */
  private ageOut(nowMs: number): boolean {
    let changed = false;
    for (const row of this.rows) {
      if (row.state !== 'pending' || !row.confirmable) continue;
      const moved = Date.parse(row.movedAt);
      if (!Number.isFinite(moved) || nowMs - moved <= PENDING_MAX_AGE_MS) continue;
      row.state = 'unknown';
      changed = true;
      try {
        DegradationReporter.getInstance().report({
          feature: 'SwapContinuityStore',
          primary: 'An account move is confirmed resumed after its first turn',
          fallback: 'The move is labelled unknown after 30 days without confirmation',
          reason: `Move of ${row.key} to session ${row.sessionName} (${row.framework}) stayed pending for over 30 days`,
          impact: 'Whether this conversation continued after the account move cannot be confirmed',
        });
      } catch {
        /* @silent-fallback-ok: a reporter failure must not block the store */
      }
    }
    return changed;
  }

  private evictOne(): void {
    const byAge = (a: SwapContinuityRow, b: SwapContinuityRow) => Date.parse(a.movedAt) - Date.parse(b.movedAt);
    const resolved = this.rows.filter(isResolved).sort(byAge);
    const victim = resolved[0] ?? [...this.rows].sort(byAge)[0];
    if (!victim) return;
    if (!isResolved(victim)) this.evictedPending += 1;
    this.rows = this.rows.filter((r) => r !== victim);
  }

  private load(): void {
    let raw: string;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch {
      return; // no file yet
    }
    try {
      const parsed = JSON.parse(raw) as Partial<PersistedShape>;
      const rows = Array.isArray(parsed.rows) ? parsed.rows : [];
      this.rows = rows.filter(
        (r): r is SwapContinuityRow =>
          !!r && typeof r.key === 'string' && typeof r.sessionName === 'string' && VALID_STATES.has(r.state)
          && typeof r.movedAt === 'string'
          && !ACCOUNT_FIELDS.some((f) => typeof r[f] === 'string' && /[\\/]/.test(r[f] as string)),
      ).map((r) => ({ ...r, confirmable: r.confirmable === true }));
      this.evictedPending = typeof parsed.evictedPending === 'number' ? parsed.evictedPending : 0;
      this.refusals = parsed.refusals && typeof parsed.refusals === 'object' ? { ...parsed.refusals } : {};
    } catch {
      // @silent-fallback-ok: an unreadable store starts empty; rows are labels only, nothing is gated on them
      this.rows = [];
    }
  }

  private persist(): void {
    const body: PersistedShape = {
      version: 1,
      rows: this.rows,
      evictedPending: this.evictedPending,
      refusals: this.refusals,
    };
    SafeFsExecutor.atomicWriteJsonSync(this.filePath, body, {
      operation: 'src/core/SwapContinuityStore.ts:persist',
      mode: 0o600,
    });
    try {
      fs.chmodSync(this.filePath, 0o600);
    } catch {
      /* @silent-fallback-ok: the temp file was already created 0600 */
    }
    this.lastPersistAt = this.now();
    this.dirty = false;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }
}

/**
 * Hourly unconfirmed-move check (no session, no model call). Calls raise() at
 * most once per check, with every row that newly became unconfirmed; skipped
 * when there are none. Returns a stop function. The timer is unref'd.
 */
export function startUnconfirmedTimer(
  store: SwapContinuityStore,
  raise: (rows: SwapContinuityRow[]) => void,
  intervalMs: number = UNCONFIRMED_CHECK_INTERVAL_MS,
): () => void {
  const tick = () => {
    try {
      const rows = store.checkUnconfirmed();
      if (rows.length > 0) raise(rows);
    } catch (err) {
      console.warn(`[SwapContinuityStore] unconfirmed check failed: ${(err as Error).message}`);
    }
  };
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}
