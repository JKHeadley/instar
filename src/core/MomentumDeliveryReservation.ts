/**
 * Project Momentum S10: one delivery authority per session binding (docs/specs/project-momentum-s10-continuation.md §4).
 *
 * The binding's owning machine (the machine that runs the session and its intake) keeps one reservation per binding in a
 * durable ledger, `project-momentum/reservations/` (single writer, local file plus fsync). Every automated nudge into an
 * S10 binding (a Momentum wake, a stopgap wake, a Chief of Staff restart or redirect, any future dispatch) goes through
 * the same two calls under one per-binding lock:
 *
 *   1. `reserve(binding, deliveryId, source, aliases?)`: only when no reservation is non-terminal. It writes `reserved`
 *      with `generation + 1`. A different id while one is non-terminal is refused `momentum-outstanding`; the same id
 *      returns the existing state (a lease successor adopts it and never types twice). An id with a terminal outcome of
 *      `consumed`, `cancelled` or `outcome-unknown` returns that outcome and types nothing; only `inject-failed` (nothing
 *      was typed) may be reserved again.
 *   2. `inject(...)`: only when the reservation is `reserved` with that id and generation. `delivering` is fsynced before
 *      any key is sent, then the text is typed, then `delivered`. An older generation is refused `stale-generation`.
 *
 * Release is only: consumption (a backed receipt), a confirmed cancellation on the owning machine that cannot race its own
 * receipt, `inject-failed` before any key, `outcome-unknown` from the no-respawn evidence rule, or the capture-unavailable
 * recovery after a respawn. Time alone never releases a reservation. The replicated `delivery-reservation` record is a
 * read model for other machines; this ledger is the authority.
 *
 * `machine-local-justification: physical-file-locality` — the input box and the transcript exist only on the machine
 * running the session, so the reservation that guards them lives there.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import { TERMINAL_RESERVATION_STATES, type BindingMode, type DeliverySource, type ReservationState } from './ProjectMomentumRecords.js';

/** Fixed limits (spec, Fixed limits): each a tunable floor unless stated. */
export const S10_LIMITS = {
  /** Respawns tried for one held-unresolved delivery before only the repair request stands (reviewer blocker 2). */
  maxRespawnsPerDelivery: 2,
  /** Two input reads one read-spacing apart: default the wait-check interval, never below 60 seconds. */
  readSpacingMs: 3 * 60_000,
  minReadSpacingMs: 60_000,
  /** Three `unknown` reads before `held-unresolved` (`input-unreadable`); at least 2. */
  unknownReadsBeforeUnresolved: 3,
  /** Capture unavailable for 3 read-spacings before the recovery; at least 2. */
  captureUnavailableSpacings: 3,
  /** Takeover fence wait: 10 minutes, then a repair request; at least 2 read-spacings. */
  takeoverFenceMs: 10 * 60_000,
  /** Delivery outcomes kept 30 days; at least 7. */
  outcomeRetentionMs: 30 * 24 * 3_600_000,
  /** The intake's inject budget for the freshest-record catch-up. */
  injectBudgetMs: 10_000,
  /** The `turn-running` recheck. */
  turnRunningRecheckMs: 20_000,
  /** The chain baseline read timeout (before `reserve`, outside the lock). */
  baselineReadTimeoutMs: 10_000,
  /** A failed repair is re-raised at most once per read-spacing × 10. */
  repairReraiseSpacings: 10,
} as const;

export interface InputRead { at: number; obs: 'present' | 'cleared' | 'unknown'; idle: boolean; exact?: boolean }

export interface Reservation {
  deliveryId: string;
  aliases: string[];
  source: DeliverySource;
  episodeKey: string | null;
  triggeringTurnId: string | null;
  state: ReservationState;
  generation: number;
  reservedAt: number;
  deliveringAt: number | null;
  deliveredAt: number | null;
  settledAt: number | null;
  /** The HMAC of the full injected text, prefix included (internal N7), and its line count (for a clear). */
  textHmac: string | null;
  textLines: number;
  /** §7.2: the linked sources' fingerprints read just before `reserve`, with the read time; null when the read failed. */
  baseline: { fingerprints: Record<string, string>; readAt: number } | null;
  reads: InputRead[];
  unknownStreak: number;
  captureUnavailable: number;
  heldUnresolved: { subCause: string; step: string; at: number; lastRequestAt: number } | null;
  /**
   * The repair of this held-unresolved delivery (reviewer blocker 2): one incarnation id for the whole episode (so the
   * owner re-queue's derived ids are stable), whether the re-queue already ran, and how many respawns were tried.
   */
  repair?: {
    incarnation: string; requeued: boolean; respawnAttempts: number; lastAt: number;
    /** The owner re-queue picked before the respawn (recorded first, so a crash after the respawn still re-queues it). */
    pick?: Array<{ messageId: string; derivedId: string; head: string }>;
    /** A respawn succeeded for this delivery. */
    respawned?: boolean;
  };
  /** Adopted after a fenced takeover: a marker counts when captured after `fencedAt` (§4.1). */
  adopted: boolean;
  fencedAt: number | null;
  cancelReason?: string;
  /** The session incarnation the delivery was typed into (a respawn retires it). */
  incarnation: string | null;
  /** The text's opening, kept for the queued-message match (no secret: an automated nudge brief). */
  textPrefix?: string;
}

export interface LocalReceiptRow { turnId: string; turnSeq: number; captureMachineId: string; scan: 'complete' | 'unknown'; deliveries: string[]; turnEndAt: number; at: number; turnOpenedAt?: number | null; /** The openings of the turn's user prompt and queued records (the respawn re-queue reconcile). */ userHeads?: string[] }

interface BindingFile {
  bindingKey: string;
  mode: BindingMode;
  generation: number;
  current: Reservation | null;
  /** Terminal outcomes per delivery id (and alias), kept `outcomeRetentionMs` (GPT r4-1). */
  outcomes: Record<string, { outcome: ReservationState; at: number; reservationId: string }>;
  /** §4.3 `local-receipt` rows: every turn end captured for the binding while a reservation is non-terminal. */
  localReceipts: LocalReceiptRow[];
  takeover: { since: number; fenced: boolean; fencedAt: number | null; requested: boolean } | null;
  updatedAt: number;
  /** Per delivery id: its `delivering` time and source, kept so a settled delivery's own marker still resolves (rowFor). */
  lastDeliveringAt?: Record<string, number>;
  lastSource?: Record<string, DeliverySource>;
  /** The file on disk could not be read: no reservation is taken until it can be (nothing is typed twice). */
  unreadable?: boolean;
  /**
   * An owner re-queue a respawn left unfinished. Kept on the binding, not the reservation, so it stays readable after the
   * reservation settles or a new one is taken; cleared only once the re-queue ran (reviewer: the crash window).
   */
  pendingRequeue?: { topicId: string; pick: Array<{ messageId: string; derivedId: string; head: string }>; respawned: boolean; at: number } | null;
}

export type ReserveOutcome =
  | { outcome: 'reserved'; generation: number }
  | { outcome: 'existing'; state: ReservationState; generation: number }
  | { outcome: 'terminal'; state: ReservationState }
  | { outcome: 'refused'; reason: 'momentum-outstanding' | 'draining' | 'reservation-unknown' | 's7-mode' | 'ledger-unwritable'; heldBy?: DeliverySource };

export function isTerminal(s: ReservationState): boolean { return TERMINAL_RESERVATION_STATES.has(s); }

function bindingFileName(bindingKey: string): string { return `${crypto.createHash('sha256').update(bindingKey).digest('hex').slice(0, 32)}.json`; }

function fsyncWrite(file: string, text: string): void {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(tmp, file);
  try { const dfd = fs.openSync(path.dirname(file), 'r'); try { fs.fsyncSync(dfd); } finally { fs.closeSync(dfd); } } catch { /* @silent-fallback-ok: a directory fsync is not supported on every filesystem; the file itself is fsynced */ }
}

/** A per-key async mutex: calls for one key run one at a time, in order. */
export class KeyedLock {
  private readonly tails = new Map<string, Promise<unknown>>();
  async run<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((r) => { release = r; });
    const tail = prev.then(() => mine);
    this.tails.set(key, tail);
    try { await prev; return await fn(); } finally { release(); if (this.tails.get(key) === tail) this.tails.delete(key); }
  }
  held(key: string): boolean { return this.tails.has(key); }
}

/**
 * §4.1 (internal P1): the per-session injection lock in the intake. `inject`, the input-box clear and the respawn all take
 * it, so no other send interleaves with a repair. New in S10: the intake had no such lock.
 */
export class SessionInjectionLock extends KeyedLock {}

export class MomentumDeliveryLedger {
  private readonly dir: string;
  private readonly lock = new KeyedLock();
  private readonly cache = new Map<string, BindingFile>();
  /** delivery id or alias → binding key, rebuilt from the files at start. */
  private readonly index = new Map<string, string>();
  private readonly persisted = new Set<string>();
  private readonly hmacKeyValue: string;

  constructor(stateDir: string, private readonly opts: { machineId: string; now?: () => number } ) {
    this.dir = path.join(stateDir, 'project-momentum', 'reservations');
    fs.mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    this.hmacKeyValue = this.loadHmacKey();
    this.rebuildIndex();
  }

  private now(): number { return this.opts.now ? this.opts.now() : Date.now(); }

  /** The machine-local key the input readers compare the injected text's HMAC with. */
  hmacKey(): string { return this.hmacKeyValue; }

  private loadHmacKey(): string {
    const f = path.join(this.dir, 'input-hmac.key');
    try { const k = fs.readFileSync(f, 'utf8').trim(); if (/^[0-9a-f]{64}$/.test(k)) return k; } catch { /* @silent-fallback-ok: no key yet, one is written below */ }
    const k = crypto.randomBytes(32).toString('hex');
    try { fsyncWrite(f, k); } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.hmacKey', primary: 'Persist the input-box HMAC key', fallback: 'Use an in-memory key for this process', reason: `write failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'After a restart the input reads cannot match text typed before it; those reads are unknown, which holds the delivery and goes to repair.' });
    }
    return k;
  }

  private rebuildIndex(): void {
    let names: string[] = [];
    try { names = fs.readdirSync(this.dir).filter((n) => n.endsWith('.json')); } catch { names = []; } // @silent-fallback-ok: an unreadable directory is an empty ledger; the next write recreates it
    for (const n of names) {
      const f = this.readFile(path.join(this.dir, n));
      if (!f || f === 'unreadable') continue;
      this.cache.set(f.bindingKey, f);
      this.persisted.add(f.bindingKey);
      this.indexFile(f);
    }
  }

  private indexFile(f: BindingFile): void {
    for (const id of Object.keys(f.outcomes)) this.index.set(id, f.bindingKey);
    if (f.current) { this.index.set(f.current.deliveryId, f.bindingKey); for (const a of f.current.aliases) this.index.set(a, f.bindingKey); }
  }

  private readFile(p: string): BindingFile | null | 'unreadable' {
    try {
      const v = JSON.parse(fs.readFileSync(p, 'utf8')) as BindingFile;
      if (!v || typeof v.bindingKey !== 'string' || typeof v.generation !== 'number') return null;
      return { ...v, outcomes: v.outcomes ?? {}, localReceipts: Array.isArray(v.localReceipts) ? v.localReceipts : [], takeover: v.takeover ?? null };
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') return null;
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.ledgerRead', primary: 'Read a binding reservation file', fallback: 'Treat the binding as having an unreadable reservation (refuse new reservations)', reason: `read failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'No automated nudge is reserved for this binding until the file is readable; nothing is typed twice.' });
      return 'unreadable';
    }
  }

  private file(bindingKey: string): BindingFile {
    const hit = this.cache.get(bindingKey);
    if (hit) return hit;
    const fromDisk = this.readFile(path.join(this.dir, bindingFileName(bindingKey)));
    const f: BindingFile = fromDisk && fromDisk !== 'unreadable' ? fromDisk : { bindingKey, mode: 's7', generation: 0, current: null, outcomes: {}, localReceipts: [], takeover: null, updatedAt: this.now(), ...(fromDisk === 'unreadable' ? { unreadable: true } : {}) };
    this.cache.set(bindingKey, f);
    if (fromDisk && fromDisk !== 'unreadable') this.persisted.add(bindingKey);
    return f;
  }

  private save(f: BindingFile): void {
    const now = this.now();
    f.updatedAt = now;
    // Prune outcomes past retention and receipts no reservation needs.
    for (const [id, o] of Object.entries(f.outcomes)) if (now - o.at > S10_LIMITS.outcomeRetentionMs) { delete f.outcomes[id]; this.index.delete(id); }
    if (!f.current || isTerminal(f.current.state)) f.localReceipts = f.localReceipts.slice(-20);
    else f.localReceipts = f.localReceipts.slice(-200);
    fsyncWrite(path.join(this.dir, bindingFileName(f.bindingKey)), JSON.stringify(f));
    this.persisted.add(f.bindingKey);
    this.indexFile(f);
  }

  /** Run `fn` under the binding's lock (every mutation goes through here). */
  withBinding<T>(bindingKey: string, fn: () => Promise<T> | T): Promise<T> { return this.lock.run(bindingKey, fn); }

  snapshot(bindingKey: string): { mode: BindingMode; generation: number; current: Reservation | null; takeover: BindingFile['takeover']; localReceipts: LocalReceiptRow[] } {
    const f = this.file(bindingKey);
    return { mode: f.mode, generation: f.generation, current: f.current ? { ...f.current, reads: [...f.current.reads] } : null, takeover: f.takeover, localReceipts: [...f.localReceipts] };
  }

  /** Bindings this ledger has ever recorded (on disk): a binding only looked up, never written, is not listed. */
  bindings(): string[] { return [...this.persisted].sort(); }

  /** The binding's non-terminal reservation, or null. */
  held(bindingKey: string): Reservation | null {
    const c = this.file(bindingKey).current;
    return c && !isTerminal(c.state) ? c : null;
  }

  /** The terminal outcome of a delivery id (or alias) in one binding's file, or null (not settled here). */
  outcomeFor(bindingKey: string, deliveryId: string): ReservationState | null {
    if (!this.persisted.has(bindingKey)) return null;
    return this.file(bindingKey).outcomes[deliveryId]?.outcome ?? null;
  }

  outcomeOf(deliveryId: string): ReservationState | null {
    const b = this.index.get(deliveryId);
    if (!b) return null;
    const f = this.file(b);
    return f.outcomes[deliveryId]?.outcome ?? null;
  }

  /** §1: the capturing machine's own delivery row for an id or alias (the receipt matcher's backing test). */
  rowFor(id: string): { bindingKey: string; reservationId: string; deliveringAt: number; source: DeliverySource; adopted: boolean; fencedAt: number | null } | null {
    const b = this.index.get(id);
    if (!b) return null;
    const f = this.file(b);
    const r = f.current && (f.current.deliveryId === id || f.current.aliases.includes(id)) ? f.current : null;
    if (r && r.deliveringAt !== null) return { bindingKey: b, reservationId: r.deliveryId, deliveringAt: r.deliveringAt, source: r.source, adopted: r.adopted, fencedAt: r.fencedAt };
    const o = f.outcomes[id];
    // A settled delivery still backs its own marker (a late receipt for a cancelled id is evidence of the cancel race).
    if (o && o.outcome !== 'inject-failed') {
      const row = f.lastDeliveringAt?.[o.reservationId];
      if (typeof row === 'number') return { bindingKey: b, reservationId: o.reservationId, deliveringAt: row, source: f.lastSource?.[o.reservationId] ?? 'momentum', adopted: false, fencedAt: null };
    }
    return null;
  }

  mode(bindingKey: string): BindingMode { return this.file(bindingKey).mode; }

  /** The owning machine sets a binding's mode (internal P1). Leaving S10 with a delivery held is `draining` (§4.3). */
  setMode(bindingKey: string, mode: BindingMode): BindingMode {
    const f = this.file(bindingKey);
    const heldNow = !!f.current && !isTerminal(f.current.state);
    let next = mode;
    if (mode === 's7' && heldNow && (f.mode === 's10' || f.mode === 'draining')) next = 'draining';
    if (mode === 's10' && heldNow && f.mode !== 's10') next = f.mode; // a switch into S10 happens only with no delivery held
    if (next !== f.mode) { f.mode = next; this.save(f); }
    return next;
  }

  /** §4.3: a draining binding whose reservations have all settled switches to `s7`. */
  finishDrainIfSettled(bindingKey: string): boolean {
    const f = this.file(bindingKey);
    if (f.mode !== 'draining') return false;
    if (f.current && !isTerminal(f.current.state)) return false;
    f.mode = 's7'; this.save(f);
    return true;
  }

  /** §4.1 step 1, atomic per binding. Call inside `withBinding`. */
  reserve(input: { bindingKey: string; deliveryId: string; source: DeliverySource; aliases?: string[]; episodeKey?: string | null; triggeringTurnId?: string | null; baseline?: Reservation['baseline']; textHmac?: string | null; textLines?: number; textPrefix?: string; incarnation?: string | null }): ReserveOutcome {
    const f = this.file(input.bindingKey);
    if (f.unreadable) { this.cache.delete(input.bindingKey); return { outcome: 'refused', reason: 'ledger-unwritable' }; } // re-read next time
    if (f.takeover && !f.takeover.fenced) return { outcome: 'refused', reason: 'reservation-unknown' };
    const known = f.outcomes[input.deliveryId];
    if (known && known.outcome !== 'inject-failed') return { outcome: 'terminal', state: known.outcome };
    const cur = f.current;
    if (cur && !isTerminal(cur.state)) {
      if (cur.deliveryId === input.deliveryId || cur.aliases.includes(input.deliveryId)) return { outcome: 'existing', state: cur.state, generation: cur.generation };
      return { outcome: 'refused', reason: 'momentum-outstanding', heldBy: cur.source };
    }
    if (f.mode === 'draining') return { outcome: 'refused', reason: 'draining' };
    if (f.mode !== 's10') return { outcome: 'refused', reason: 's7-mode' };
    const generation = f.generation + 1;
    f.generation = generation;
    f.current = {
      deliveryId: input.deliveryId, aliases: (input.aliases ?? []).filter((a) => a !== input.deliveryId).slice(0, 2), source: input.source,
      episodeKey: input.episodeKey ?? null, triggeringTurnId: input.triggeringTurnId ?? null, state: 'reserved', generation,
      reservedAt: this.now(), deliveringAt: null, deliveredAt: null, settledAt: null, textHmac: input.textHmac ?? null, textLines: input.textLines ?? 1,
      baseline: input.baseline ?? null, reads: [], unknownStreak: 0, captureUnavailable: 0, heldUnresolved: null, adopted: false, fencedAt: null,
      incarnation: input.incarnation ?? null, ...(input.textPrefix ? { textPrefix: input.textPrefix.slice(0, 200) } : {}),
    };
    // A fresh reservation starts a fresh local-receipt window (the old rows belong to settled deliveries).
    f.localReceipts = f.localReceipts.slice(-20);
    try { this.save(f); } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.reserve', primary: 'Write the reservation (fsync) before any inject', fallback: 'Refuse the reservation; nothing is typed', reason: `write failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'This nudge is not sent now; the wake pass retries it under the same id.' });
      f.current = cur; f.generation = generation - 1;
      return { outcome: 'refused', reason: 'ledger-unwritable' };
    }
    return { outcome: 'reserved', generation };
  }

  /** Attach the text's HMAC and line count once the inject text is known (call inside `withBinding`). */
  noteText(bindingKey: string, deliveryId: string, generation: number, t: { textHmac: string; textLines: number; textPrefix?: string; incarnation?: string | null }): void {
    const f = this.file(bindingKey);
    const r = f.current;
    if (!r || r.deliveryId !== deliveryId || r.generation !== generation) return;
    r.textHmac = t.textHmac; r.textLines = t.textLines; if (t.textPrefix) r.textPrefix = t.textPrefix.slice(0, 200); if (t.incarnation !== undefined) r.incarnation = t.incarnation;
    this.save(f);
  }

  /** §4.1 step 2's state check: the reservation is `reserved` with this id and generation. */
  checkInject(bindingKey: string, deliveryId: string, generation: number): 'ok' | 'stale-generation' | 'not-reserved' {
    const f = this.file(bindingKey);
    const r = f.current;
    // An older generation is refused as stale before anything else (R94): the binding has moved on since it reserved.
    if (generation < f.generation) return 'stale-generation';
    if (!r || r.deliveryId !== deliveryId) return 'not-reserved';
    if (r.generation !== generation) return 'stale-generation';
    return r.state === 'reserved' ? 'ok' : 'not-reserved';
  }

  /** `delivering`, fsynced, before any key is sent. Throws when the row cannot be made durable (then nothing is typed). */
  markDelivering(bindingKey: string, deliveryId: string, generation: number): number {
    const f = this.file(bindingKey);
    const r = f.current;
    if (!r || r.deliveryId !== deliveryId || r.generation !== generation || r.state !== 'reserved') throw new Error('not-reserved');
    const at = this.now();
    const before = { lastDeliveringAt: f.lastDeliveringAt, lastSource: f.lastSource };
    r.state = 'delivering'; r.deliveringAt = at;
    f.lastDeliveringAt = { ...(f.lastDeliveringAt ?? {}), [r.deliveryId]: at };
    f.lastSource = { ...(f.lastSource ?? {}), [r.deliveryId]: r.source };
    try { this.save(f); } catch (err) {
      // Not durable: roll the in-memory row back, so nothing reads `delivering` for a send that never happened.
      r.state = 'reserved'; r.deliveringAt = null; f.lastDeliveringAt = before.lastDeliveringAt; f.lastSource = before.lastSource;
      throw err;
    }
    return at;
  }

  markDelivered(bindingKey: string, deliveryId: string): void {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || r.deliveryId !== deliveryId || r.state !== 'delivering') return;
    r.state = 'delivered'; r.deliveredAt = this.now();
    this.save(f);
  }

  /** Settle the current reservation with a terminal state, keeping the outcome per id (and alias). */
  private settle(f: BindingFile, state: ReservationState, reason?: string): void {
    const r = f.current;
    if (!r) return;
    const at = this.now();
    r.state = state; r.settledAt = at; if (reason) r.cancelReason = reason;
    for (const id of [r.deliveryId, ...r.aliases]) f.outcomes[id] = { outcome: state, at, reservationId: r.deliveryId };
    // Cancelling bumps the generation, so a sender that paused between reserve and inject is refused (R94).
    if (state === 'cancelled' || state === 'outcome-unknown') f.generation += 1;
    this.save(f);
  }

  /** `inject-failed`: only when the inject failed before any key was sent. Releases the reservation (R101). */
  markInjectFailed(bindingKey: string, deliveryId: string): void {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || r.deliveryId !== deliveryId || r.state !== 'reserved') return;
    this.settle(f, 'inject-failed');
  }

  /**
   * The inject reported that nothing was sent after the `delivering` row was written (no live session, the pane refused
   * input): `inject-failed`, which is never treated as an earlier delivery (internal N8).
   */
  markNotTyped(bindingKey: string, deliveryId: string): void {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || r.deliveryId !== deliveryId || r.state !== 'delivering') return;
    if (f.lastDeliveringAt) delete f.lastDeliveringAt[deliveryId];
    r.deliveringAt = null; // inject-failed is never an earlier delivery: it backs no marker (internal N8)
    this.settle(f, 'inject-failed');
  }

  /** Consumed: a backed receipt lists the delivery (or an alias). Returns the consumed reservation, or null. */
  consume(bindingKey: string, ids: ReadonlyArray<string>): Reservation | null {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || isTerminal(r.state) || !ids.some((id) => id === r.deliveryId || r.aliases.includes(id))) return null;
    this.settle(f, 'consumed');
    return { ...r };
  }

  cancel(bindingKey: string, deliveryId: string, reason: string): boolean {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || r.deliveryId !== deliveryId || isTerminal(r.state)) return false;
    this.settle(f, 'cancelled', reason);
    return true;
  }

  settleOutcomeUnknown(bindingKey: string, deliveryId: string, reason: string): boolean {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || r.deliveryId !== deliveryId || isTerminal(r.state)) return false;
    this.settle(f, 'outcome-unknown', reason);
    return true;
  }

  /** Record one input read on the owning machine's pane; keeps the last six and the unknown streak. */
  noteRead(bindingKey: string, read: InputRead): Reservation | null {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || isTerminal(r.state)) return null;
    r.reads = [...r.reads, read].slice(-6);
    r.unknownStreak = read.obs === 'unknown' ? r.unknownStreak + 1 : 0;
    this.save(f);
    return { ...r };
  }

  noteCapture(bindingKey: string, available: boolean): number {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || isTerminal(r.state)) return 0;
    r.captureUnavailable = available ? 0 : r.captureUnavailable + 1;
    this.save(f);
    return r.captureUnavailable;
  }

  markHeldUnresolved(bindingKey: string, subCause: string, step: string): { first: boolean; reraise: boolean } {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || isTerminal(r.state)) return { first: false, reraise: false };
    const now = this.now();
    if (!r.heldUnresolved) { r.heldUnresolved = { subCause, step, at: now, lastRequestAt: now }; this.save(f); return { first: true, reraise: false }; }
    const spacing = S10_LIMITS.readSpacingMs * S10_LIMITS.repairReraiseSpacings;
    const changed = r.heldUnresolved.subCause !== subCause || r.heldUnresolved.step !== step;
    const reraise = changed || now - r.heldUnresolved.lastRequestAt >= spacing;
    r.heldUnresolved = { subCause, step, at: r.heldUnresolved.at, lastRequestAt: reraise ? now : r.heldUnresolved.lastRequestAt };
    this.save(f);
    return { first: false, reraise };
  }

  /** §4.3 `local-receipt` rows: every turn end captured on this machine for the binding. */
  recordLocalReceipt(bindingKey: string, row: LocalReceiptRow): void {
    const f = this.file(bindingKey);
    if (f.localReceipts.some((x) => x.turnId === row.turnId && x.captureMachineId === row.captureMachineId)) return;
    f.localReceipts.push(row);
    this.save(f);
  }

  /** The repair state of the held delivery, created once per held-unresolved episode with a stable incarnation id. */
  repairState(bindingKey: string, newIncarnation: () => string): NonNullable<Reservation['repair']> | null {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || isTerminal(r.state)) return null;
    if (!r.repair) { r.repair = { incarnation: newIncarnation(), requeued: false, respawnAttempts: 0, lastAt: this.now() }; this.save(f); }
    return { ...r.repair };
  }

  noteRepair(bindingKey: string, patch: Partial<NonNullable<Reservation['repair']>>): void {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || isTerminal(r.state) || !r.repair) return;
    r.repair = { ...r.repair, ...patch, lastAt: this.now() };
    this.save(f);
  }

  /** Record the owner re-queue a respawn is about to need, before the respawn runs. */
  notePendingRequeue(bindingKey: string, p: { topicId: string; pick: Array<{ messageId: string; derivedId: string; head: string }>; respawned: boolean }): void {
    const f = this.file(bindingKey);
    f.pendingRequeue = { ...p, at: this.now() };
    this.save(f);
  }

  pendingRequeue(bindingKey: string): NonNullable<BindingFile['pendingRequeue']> | null {
    const p = this.file(bindingKey).pendingRequeue;
    return p ? { ...p, pick: [...p.pick] } : null;
  }

  clearPendingRequeue(bindingKey: string): void {
    const f = this.file(bindingKey);
    if (!f.pendingRequeue) return;
    f.pendingRequeue = null;
    this.save(f);
  }

  /** A respawn retired the delivery's incarnation (§4.1 repair step 2). */
  noteIncarnation(bindingKey: string, incarnation: string): void {
    const f = this.file(bindingKey); const r = f.current;
    if (!r || isTerminal(r.state)) return;
    r.incarnation = incarnation; r.reads = []; r.unknownStreak = 0;
    this.save(f);
  }

  // ── ownership transfer (GPT r2-2, GPT r3-3) ──

  /** An unplanned takeover is waiting for its fence: every reserve and inject is refused `reservation-unknown`. */
  takeoverPending(bindingKey: string): boolean { const t = this.file(bindingKey).takeover; return !!t && !t.fenced; }

  /**
   * The session now runs on another machine (§4.1 ownership transfer): this machine retires its own copy of the
   * reservation, with no outcome (the new owner's own reads decide it), so it never claims the binding is held here.
   */
  retireMoved(bindingKey: string): boolean {
    const f = this.file(bindingKey);
    if (!f.current || isTerminal(f.current.state)) return false;
    f.current = null; f.mode = 's7';
    this.save(f);
    return true;
  }

  /** A planned move: the binding's state travels in the handoff. */
  exportForMove(bindingKey: string): Record<string, unknown> {
    const f = this.file(bindingKey);
    return { bindingKey, mode: f.mode, generation: f.generation, current: f.current, outcomes: f.outcomes };
  }

  /** The new owner imports a moved binding before accepting any reserve; its own two reads decide what it holds. */
  importFromMove(payload: Record<string, unknown>): boolean {
    const bindingKey = typeof payload.bindingKey === 'string' ? payload.bindingKey : null;
    if (!bindingKey) return false;
    const f = this.file(bindingKey);
    const cur = payload.current as Reservation | null;
    f.generation = Math.max(f.generation, typeof payload.generation === 'number' ? payload.generation : 0);
    if (payload.outcomes && typeof payload.outcomes === 'object') for (const [id, o] of Object.entries(payload.outcomes as BindingFile['outcomes'])) if (!f.outcomes[id]) f.outcomes[id] = o;
    if (cur && !isTerminal(cur.state)) f.current = { ...cur, reads: [], unknownStreak: 0, captureUnavailable: 0, incarnation: null };
    if (payload.mode === 's10' || payload.mode === 'draining') f.mode = payload.mode;
    f.takeover = null;
    this.save(f);
    return true;
  }

  /** An unplanned takeover: every reserve is refused `reservation-unknown` until the takeover is fenced. */
  beginTakeover(bindingKey: string): void {
    const f = this.file(bindingKey);
    if (f.takeover && !f.takeover.fenced) return;
    f.takeover = { since: this.now(), fenced: false, fencedAt: null, requested: false };
    this.save(f);
  }

  /**
   * The fence arrived (a takeover or lease-lapse record with a higher fencing epoch). The new owner adopts what was
   * replicated, plus any wake intent recorded `minted` or `sent` without settlement, as a `delivering` reservation.
   */
  fence(bindingKey: string, adopt: Array<{ deliveryId: string; aliases?: string[]; source: DeliverySource; episodeKey?: string | null; state?: ReservationState }>): void {
    const f = this.file(bindingKey);
    const at = this.now();
    f.takeover = { since: f.takeover?.since ?? at, fenced: true, fencedAt: at, requested: f.takeover?.requested ?? false };
    const a = adopt.find((x) => !f.outcomes[x.deliveryId] && (!x.state || !isTerminal(x.state)));
    if (a && (!f.current || isTerminal(f.current.state))) {
      f.generation += 1;
      f.current = {
        deliveryId: a.deliveryId, aliases: (a.aliases ?? []).slice(0, 2), source: a.source, episodeKey: a.episodeKey ?? null, triggeringTurnId: null, state: 'delivering', generation: f.generation,
        reservedAt: at, deliveringAt: at, deliveredAt: null, settledAt: null, textHmac: null, textLines: 1, baseline: null, reads: [], unknownStreak: 0, captureUnavailable: 0,
        heldUnresolved: null, adopted: true, fencedAt: at, incarnation: null,
      };
      if (f.mode === 's7') f.mode = 's10';
    }
    this.save(f);
  }

  /** The fence wait's hard bound (R105): past it, the binding stays held and a repair is requested once. */
  takeoverOverdue(bindingKey: string): boolean {
    const f = this.file(bindingKey);
    if (!f.takeover || f.takeover.fenced) return false;
    if (this.now() - f.takeover.since < S10_LIMITS.takeoverFenceMs) return false;
    if (f.takeover.requested) return false;
    f.takeover.requested = true; this.save(f);
    return true;
  }
}

// ── the release decision (pure) ─────────────────────────────────────────────────────────────────────────────────

export interface ReleaseInput {
  r: Reservation;
  now: number;
  readSpacingMs: number;
  /** Turn ends captured on this machine since the reservation's `delivering` row. */
  capturedSince: ReadonlyArray<LocalReceiptRow>;
  /** A turn-end line for the binding is still waiting in the durable queue. */
  queuePending: boolean;
  /** The session's rollout or transcript end, sampled after the second idle read; null = capture unavailable. */
  sampledEnd: number | null;
  /** The capture cursor's committed offset (every turn end before it assessed), or null. */
  captureCursor: number | null;
  /** A live session whose work state was not positively idle. */
  sessionBusy?: boolean;
  /** The sentinel's Enter escalation finished for this text (tier A ended; tier C resolved or failed where enabled). */
  escalationFinished: boolean;
}

export type ReleaseDecision =
  | { action: 'hold'; why: string }
  | { action: 'cancel'; why: string }
  | { action: 'outcome-unknown'; why: string }
  | { action: 'held-unresolved'; subCause: 'input-present' | 'input-unreadable' | 'capture-unavailable' };

/** A `turnSeq` gap within one (binding, capture machine) pair, after the delivery (internal N5). */
export function turnSeqGap(rows: ReadonlyArray<LocalReceiptRow>): boolean {
  const byMachine = new Map<string, number[]>();
  for (const r of rows) { const a = byMachine.get(r.captureMachineId) ?? []; a.push(r.turnSeq); byMachine.set(r.captureMachineId, a); }
  for (const seqs of byMachine.values()) { seqs.sort((a, b) => a - b); for (let i = 1; i < seqs.length; i++) if (seqs[i] - seqs[i - 1] !== 1) return true; }
  return false;
}

/**
 * §4.1 release rules for a held reservation, decided on the owning machine from its own reads. Time alone never releases;
 * `unknown` never makes a nudge go out sooner. The capture-unavailable recovery and the escalation bounds lead to
 * `held-unresolved` (the repair path), never to a second nudge.
 */
export function decideRelease(i: ReleaseInput): ReleaseDecision {
  const r = i.r;
  if (isTerminal(r.state)) return { action: 'hold', why: 'terminal' };
  if (r.state !== 'reserved' && r.captureUnavailable >= S10_LIMITS.captureUnavailableSpacings) {
    if (i.sessionBusy) return { action: 'hold', why: 'capture-unavailable-busy' };
    return { action: 'held-unresolved', subCause: 'capture-unavailable' };
  }
  const reads = r.reads;
  const last = reads[reads.length - 1];
  const prev = reads[reads.length - 2];
  if (r.unknownStreak >= S10_LIMITS.unknownReadsBeforeUnresolved) return { action: 'held-unresolved', subCause: 'input-unreadable' };
  if (last && last.obs === 'present' && i.escalationFinished && r.state !== 'reserved') return { action: 'held-unresolved', subCause: 'input-present' };
  const twoCleared = !!last && !!prev && last.obs === 'cleared' && prev.obs === 'cleared' && last.idle && prev.idle && last.at - prev.at >= Math.max(S10_LIMITS.minReadSpacingMs, i.readSpacingMs) - 1_000;
  if (!twoCleared) return { action: 'hold', why: last ? `input-${last.obs}${last.idle ? '' : '-busy'}` : 'no-reads' };
  // Nothing was typed for a `reserved` reservation: two idle cleared reads confirm the input holds nothing for it (R94).
  if (r.state === 'reserved') return { action: 'cancel', why: 'reserved-never-typed' };
  // Internal D2 and GPT r5-2: the cancel never races its own receipt.
  if (i.queuePending) return { action: 'hold', why: 'turn-end-queued' };
  if (i.sampledEnd === null) return { action: 'hold', why: 'capture-unavailable' };
  if (i.captureCursor === null || i.captureCursor < i.sampledEnd) return { action: 'hold', why: 'capture-behind-sampled-end' };
  const since = i.capturedSince.filter((x) => x.turnEndAt >= (r.deliveringAt ?? 0));
  if (since.some((x) => x.scan === 'complete' && x.deliveries.some((d) => d === r.deliveryId || r.aliases.includes(d)))) return { action: 'hold', why: 'receipt-pending-consume' };
  const anyUnknown = since.some((x) => x.scan === 'unknown') || turnSeqGap(since);
  if (anyUnknown) return { action: 'outcome-unknown', why: 'scan-unknown' };
  return { action: 'cancel', why: 'not-received-cancelled' };
}

/** The repair step for a `held-unresolved` reservation (§4.1): clear on an exact match, else respawn. */
export function repairStep(r: Reservation, o: { clearTried: boolean; durableQueueOn: boolean; ownerMessagesMaybeInBox: boolean; captureUnavailable: boolean }): { step: 'clear' | 'respawn' | 'wait-queue-off'; why: string } {
  const last = r.reads[r.reads.length - 1];
  if (!o.clearTried && last && last.obs === 'present' && last.exact === true) return { step: 'clear', why: 'exact-match' };
  if (!o.durableQueueOn && o.ownerMessagesMaybeInBox) return { step: 'wait-queue-off', why: 'durable-queue-off' };
  return { step: 'respawn', why: o.captureUnavailable ? 'capture-unavailable' : last?.obs === 'unknown' ? 'input-unreadable' : 'no-exact-match' };
}

/**
 * §4.1 respawn re-queue (internal P1, post-cap 2 GPT v-3): the owner messages the intake typed after the pane's last
 * observed turn opened, minus those whose id matched a captured prompt or `queued_command` record through the sampled
 * offset. Each is re-enqueued under a derived id, because the durable store dedupes on (session_key, message_id).
 */
export function pickOwnerRequeue(ownerSends: ReadonlyArray<{ messageId: string; at: number }>, lastTurnOpenedAt: number | null, consumed: ReadonlySet<string>, incarnation: string): Array<{ messageId: string; derivedId: string }> {
  return ownerSends
    .filter((s) => lastTurnOpenedAt === null || s.at >= lastTurnOpenedAt)
    .filter((s) => !consumed.has(s.messageId))
    .map((s) => ({ messageId: s.messageId, derivedId: `${s.messageId}:respawn:${incarnation}` }));
}

/**
 * §2, §4.3: the binding's mode, decided by the owning machine. S10 needs the gate, the flag and the evidence (a verified
 * rollout and cursor for Codex, a derived transcript binding for Claude), and the switch into S10 happens only at an
 * episode boundary with no delivery held. Leaving S10 with a delivery held is `draining`.
 */
export function decideBindingMode(a: { current: BindingMode; gateOpen: boolean; flagOn: boolean; evidence: boolean; heldDelivery: boolean; atEpisodeBoundary: boolean }): BindingMode {
  const ok = a.gateOpen && a.flagOn && a.evidence;
  if (!ok) return a.current === 's7' ? 's7' : a.heldDelivery ? 'draining' : 's7';
  if (a.current === 's10') return 's10';
  if (a.current === 'draining') return a.heldDelivery ? 'draining' : 's7';
  return a.atEpisodeBoundary && !a.heldDelivery ? 's10' : 's7';
}

/**
 * §4.3 (post-cap, GPT r6-4; post-cap 2, internal v-1): the enrolled list keeps draining bindings until they settle, even
 * with the flag off. With nothing draining and the flag off, the answer is exactly the pre-S10 `{ enabled: false, keys: [] }`.
 */
export function enrolledListing(a: { enabled: boolean; enrolledKeys: ReadonlyArray<string>; modes: ReadonlyMap<string, BindingMode> }): { enabled: boolean; keys: string[]; bindings?: Array<{ key: string; mode: BindingMode }> } {
  const draining = [...a.modes].filter(([, m]) => m === 'draining').map(([k]) => k);
  if (!a.enabled && draining.length === 0) return { enabled: false, keys: [] };
  const keys = [...new Set([...(a.enabled ? a.enrolledKeys : []), ...draining])].sort();
  return { enabled: true, keys, bindings: keys.map((key) => ({ key, mode: a.modes.get(key) ?? 's7' })) };
}

// ── the intake's reserve-and-inject (§4.1, §4.2, §6) ───────────────────────────────────────────────────────────

export type IntakeOutcome =
  | { outcome: 'delivered'; deliveryId: string; generation: number }
  | { outcome: 'existing'; state: ReservationState }
  | { outcome: 'terminal'; state: ReservationState }
  | { outcome: 'refused'; reason: string; heldBy?: DeliverySource }
  | { outcome: 'dropped'; reason: 'turn-running' }
  | { outcome: 'inject-failed'; reason: string };

export interface IntakeDeps {
  ledger: MomentumDeliveryLedger;
  sessionLock: SessionInjectionLock;
  /** This machine's fencing epoch for the conversation is stale (internal P1). */
  fencingStale: (bindingKey: string) => boolean;
  /** Duplicate-session stand-down is active for the session. */
  standDown: (session: string) => boolean;
  workState: (session: string) => Promise<'working' | 'idle' | 'indeterminate'>;
  /**
   * The freshest-record rule (post-cap, internal D1; post-cap 2, GPT v-2): sample the rollout or transcript end and catch
   * capture up through it, within the inject budget. 'triggering' = the newest record is the delivery's triggering turn
   * end; 'newer' = a newer turn record (an unread `task_started`); 'unknown' = the catch-up could not finish in time.
   */
  freshest?: (bindingKey: string, triggeringTurnId: string, budgetMs: number) => Promise<'triggering' | 'newer' | 'unknown'>;
  /** Type the text into the pane. 'not-typed' = nothing was sent (no live session, the pane refused input). Throws after typing began. */
  type: (session: string, text: string, recheck?: () => boolean) => Promise<'typed' | 'not-typed'>;
  /** The full typed text's HMAC (with the machine-local key) and its line count, for the input reads. */
  hmac: (text: string) => string;
  now?: () => number;
}

/**
 * Reserve, then inject with the same generation, on the owning machine. `isMomentumWake` texts get the receiving
 * side's turn-running drop (with the freshest-record rule for a delivery that carries its triggering turn).
 */
export async function reserveAndInject(d: IntakeDeps, a: {
  bindingKey: string; session: string; deliveryId: string; source: DeliverySource; aliases?: string[]; episodeKey?: string | null;
  triggeringTurnId?: string | null; text: string; isMomentumWake: boolean; beforeInject?: () => boolean; baseline?: Reservation['baseline']; incarnation?: string | null;
}): Promise<IntakeOutcome> {
  const res = await d.ledger.withBinding(a.bindingKey, () => d.ledger.reserve({
    bindingKey: a.bindingKey, deliveryId: a.deliveryId, source: a.source, aliases: a.aliases, episodeKey: a.episodeKey ?? null,
    triggeringTurnId: a.triggeringTurnId ?? null, baseline: a.baseline ?? null, textHmac: d.hmac(a.text), textLines: a.text.split('\n').length, textPrefix: a.text.slice(0, 200), incarnation: a.incarnation ?? null,
  }));
  if (res.outcome === 'refused') return { outcome: 'refused', reason: res.reason, ...(res.heldBy ? { heldBy: res.heldBy } : {}) };
  if (res.outcome === 'terminal') return { outcome: 'terminal', state: res.state };
  if (res.outcome === 'existing') return res.state === 'delivered' ? { outcome: 'existing', state: res.state } : { outcome: 'refused', reason: 'reservation-unknown' };
  return injectReserved(d, { ...a, generation: res.generation });
}

/** §4.1 step 2: `inject(binding, deliveryId, generation, text)`, under the per-session injection lock. */
export async function injectReserved(d: IntakeDeps, a: { bindingKey: string; session: string; deliveryId: string; generation: number; triggeringTurnId?: string | null; text: string; isMomentumWake: boolean; beforeInject?: () => boolean }): Promise<IntakeOutcome> {
  return d.sessionLock.run(a.session, async () => {
    const chk = await d.ledger.withBinding(a.bindingKey, () => d.ledger.checkInject(a.bindingKey, a.deliveryId, a.generation));
    if (chk === 'stale-generation') return { outcome: 'refused', reason: 'stale-generation' } as IntakeOutcome;
    if (chk !== 'ok') return { outcome: 'refused', reason: 'not-reserved' } as IntakeOutcome;
    let refuse: string | null = null;
    try { if (d.fencingStale(a.bindingKey)) refuse = 'fencing-epoch-stale'; } catch { refuse = 'fencing-epoch-unreadable'; } // @silent-fallback-ok: an unreadable epoch refuses (nothing typed)
    try { if (!refuse && d.standDown(a.session)) refuse = 'stand-down'; } catch { refuse = refuse ?? 'stand-down-unreadable'; } // @silent-fallback-ok: an unreadable stand-down refuses (nothing typed)
    if (refuse) {
      // Nothing was typed: the id may be reserved again (R101's rule for inject-failed).
      await d.ledger.withBinding(a.bindingKey, () => d.ledger.markInjectFailed(a.bindingKey, a.deliveryId));
      return { outcome: 'refused', reason: refuse } as IntakeOutcome;
    }
    if (a.isMomentumWake) {
      let ws: 'working' | 'idle' | 'indeterminate' = 'indeterminate';
      try { ws = await d.workState(a.session); } catch { ws = 'indeterminate'; } // @silent-fallback-ok: unknown state delivers, the pre-existing behaviour
      if (ws === 'working') {
        let fresh: 'triggering' | 'newer' | 'unknown' = 'unknown';
        if (a.triggeringTurnId && d.freshest) {
          try { fresh = await d.freshest(a.bindingKey, a.triggeringTurnId, S10_LIMITS.injectBudgetMs); } catch { fresh = 'unknown'; } // @silent-fallback-ok: an unfinished catch-up keeps the working reading (the drop applies)
        }
        if (fresh !== 'triggering') {
          await d.ledger.withBinding(a.bindingKey, () => d.ledger.cancel(a.bindingKey, a.deliveryId, 'turn-running'));
          return { outcome: 'dropped', reason: 'turn-running' } as IntakeOutcome;
        }
      }
    }
    // `delivering` durable before any key.
    try { await d.ledger.withBinding(a.bindingKey, () => d.ledger.markDelivering(a.bindingKey, a.deliveryId, a.generation)); } catch (err) {
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.delivering', primary: 'Write the delivering row (fsync) before typing', fallback: 'Type nothing; the reservation stays reserved', reason: `write failed: ${err instanceof Error ? err.message : String(err)}`, impact: 'This nudge is not sent now; two idle reads release the reservation and the wake pass retries.' });
      return { outcome: 'refused', reason: 'delivering-unwritable' } as IntakeOutcome;
    }
    if (a.beforeInject) {
      let current = false;
      try { current = a.beforeInject(); } catch { /* @silent-fallback-ok: unreadable evidence withholds the injection */ }
      if (!current) {
        await d.ledger.withBinding(a.bindingKey, () => d.ledger.markNotTyped(a.bindingKey, a.deliveryId));
        return { outcome: 'refused', reason: 'momentum-observation-changed' } as IntakeOutcome;
      }
    }
    let typed: 'typed' | 'not-typed';
    try { typed = await d.type(a.session, a.text, a.beforeInject); } catch (err) {
      // A failure after typing began leaves `delivering`; the input reads decide it (internal N8).
      momentumDegradationReporter.report({ feature: 'ProjectMomentum.s10.inject', primary: 'Type the reserved nudge into the session', fallback: 'Leave the reservation delivering for the input reads to decide', reason: `inject threw: ${err instanceof Error ? err.message : String(err)}`, impact: 'The nudge may or may not be in the input box; it is held until the owning machine reads the box.' });
      return { outcome: 'refused', reason: 'reservation-unknown' } as IntakeOutcome;
    }
    if (typed === 'not-typed') {
      // Nothing was sent: inject-failed (written over delivering, which held no key).
      await d.ledger.withBinding(a.bindingKey, () => d.ledger.markNotTyped(a.bindingKey, a.deliveryId));
      return { outcome: 'inject-failed', reason: 'not-typed' } as IntakeOutcome;
    }
    await d.ledger.withBinding(a.bindingKey, () => d.ledger.markDelivered(a.bindingKey, a.deliveryId));
    return { outcome: 'delivered', deliveryId: a.deliveryId, generation: a.generation } as IntakeOutcome;
  });
}
