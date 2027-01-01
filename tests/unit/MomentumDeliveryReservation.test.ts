/**
 * Project Momentum S10: one delivery authority per session binding (docs/specs/project-momentum-s10-continuation.md §4).
 *
 * C18 (the reservation ledger and the intake's reserve-and-inject), C21 (the cancel precondition), plus the pure rules
 * around them: turnSeqGap, repairStep, pickOwnerRequeue, decideBindingMode, enrolledListing, KeyedLock, the held-unresolved
 * re-raise spacing, the fenced takeover and its bound, the move handoff, and an unreadable ledger file. Real ledger over a
 * temp state directory; only the pane (`type`) and the session readers are stubbed.
 */
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  MomentumDeliveryLedger, SessionInjectionLock, KeyedLock, reserveAndInject, injectReserved, decideRelease, turnSeqGap, repairStep,
  pickOwnerRequeue, decideBindingMode, enrolledListing, S10_LIMITS,
  type IntakeDeps, type Reservation, type ReleaseInput, type LocalReceiptRow, type InputRead,
} from '../../src/core/MomentumDeliveryReservation.js';
import { composerHmac } from '../../src/core/MomentumWakeReceipt.js';
import { StuckInputSentinel } from '../../src/core/StuckInputSentinel.js';
import { SessionRecoveryChannel } from '../../src/core/SessionRecoveryChannel.js';

const KEY = 'telegram:150870';
const SESSION = 'echo-project-momentum';
const T0 = Date.parse('2026-11-29T18:00:00.000Z');
const W1 = 'a1b2c3d4e5f60718';
const W2 = 'f0e1d2c3b4a59687';
const K1 = 'telegram:150870:7:42';

function mk(now = { t: T0 }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-res-'));
  const ledger = new MomentumDeliveryLedger(dir, { machineId: 'm1', now: () => now.t });
  return { dir, ledger, now };
}
const gen = (r: unknown) => (r as { generation: number }).generation;

describe('C18: the reservation ledger', () => {
  it('C18: no reservation is taken while the binding is in S7 mode; setMode(key, s10) enables reserve', () => {
    const { ledger } = mk();
    expect(ledger.mode(KEY)).toBe('s7');
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toEqual({ outcome: 'refused', reason: 's7-mode' });
    expect(ledger.setMode(KEY, 's10')).toBe('s10');
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toEqual({ outcome: 'reserved', generation: 1 });
  });

  it('C18: a second id is refused momentum-outstanding (with heldBy); the same id or an alias returns the existing state', () => {
    const { ledger } = mk();
    ledger.setMode(KEY, 's10');
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum', aliases: [K1] })).toEqual({ outcome: 'reserved', generation: 1 });
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'stopgap' })).toEqual({ outcome: 'refused', reason: 'momentum-outstanding', heldBy: 'momentum' });
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toEqual({ outcome: 'existing', state: 'reserved', generation: 1 });
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: K1, source: 'cos' })).toEqual({ outcome: 'existing', state: 'reserved', generation: 1 });
    expect(ledger.held(KEY)).toMatchObject({ deliveryId: W1, aliases: [K1], state: 'reserved', generation: 1 });
  });

  it('C18: a terminal outcome (consumed, cancelled, outcome-unknown) is returned for its id and nothing is reserved; generations bump', () => {
    const { ledger } = mk();
    ledger.setMode(KEY, 's10');
    const g1 = gen(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum', aliases: [K1] }));
    ledger.markDelivering(KEY, W1, g1);
    expect(ledger.consume(KEY, [K1])).toMatchObject({ deliveryId: W1 }); // consumed through its alias
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toEqual({ outcome: 'terminal', state: 'consumed' });
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: K1, source: 'cos' })).toEqual({ outcome: 'terminal', state: 'consumed' });
    expect(ledger.outcomeOf(W1)).toBe('consumed');
    expect(ledger.held(KEY)).toBeNull();

    const g2 = gen(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'momentum' }));
    expect(g2).toBe(2);
    expect(ledger.cancel(KEY, W2, 'reserved-never-typed')).toBe(true);
    expect(ledger.snapshot(KEY).generation).toBe(3); // cancelling bumps the generation (R94)
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'momentum' })).toEqual({ outcome: 'terminal', state: 'cancelled' });

    const W3 = 'cccccccc33333333';
    const g4 = gen(ledger.reserve({ bindingKey: KEY, deliveryId: W3, source: 'momentum' }));
    expect(g4).toBe(4);
    ledger.markDelivering(KEY, W3, g4);
    expect(ledger.settleOutcomeUnknown(KEY, W3, 'scan-unknown')).toBe(true);
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W3, source: 'momentum' })).toEqual({ outcome: 'terminal', state: 'outcome-unknown' });
    expect(ledger.snapshot(KEY).generation).toBe(5);
    // Settling an already-terminal reservation does nothing.
    expect(ledger.cancel(KEY, W3, 'x')).toBe(false);
    expect(ledger.consume(KEY, [W3])).toBeNull();
  });

  it('C18: only inject-failed (nothing typed) may be reserved again, under a new generation', () => {
    const { ledger } = mk();
    ledger.setMode(KEY, 's10');
    ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' });
    ledger.markInjectFailed(KEY, W1);
    expect(ledger.outcomeOf(W1)).toBe('inject-failed');
    expect(ledger.held(KEY)).toBeNull();
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toEqual({ outcome: 'reserved', generation: 2 });
    expect(ledger.rowFor(W1)).toBeNull(); // reserved, not delivering: no delivery row yet
  });

  it('C18: the ledger is durable: a new instance over the same directory sees the held reservation and the outcomes', () => {
    const { dir, ledger } = mk();
    ledger.setMode(KEY, 's10');
    const g = gen(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum', aliases: [K1] }));
    const at = ledger.markDelivering(KEY, W1, g);
    const again = new MomentumDeliveryLedger(dir, { machineId: 'm1' });
    expect(again.mode(KEY)).toBe('s10');
    expect(again.held(KEY)).toMatchObject({ deliveryId: W1, state: 'delivering', deliveringAt: at });
    expect(again.rowFor(K1)).toMatchObject({ bindingKey: KEY, reservationId: W1, deliveringAt: at, source: 'momentum', adopted: false, fencedAt: null });
    expect(again.hmacKey()).toBe(ledger.hmacKey()); // the input-box HMAC key survives a restart
    expect(again.hmacKey()).toMatch(/^[0-9a-f]{64}$/);
    expect(again.bindings()).toEqual([KEY]);
  });

  it('C18: a settled delivery still backs its own marker (rowFor); markNotTyped settles inject-failed', () => {
    const { ledger } = mk();
    ledger.setMode(KEY, 's10');
    const g = gen(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'stopgap' }));
    const at = ledger.markDelivering(KEY, W1, g);
    ledger.markDelivered(KEY, W1);
    ledger.cancel(KEY, W1, 'not-received-cancelled');
    expect(ledger.rowFor(W1)).toMatchObject({ reservationId: W1, deliveringAt: at, source: 'stopgap' });
    ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'momentum' });
    const g2 = ledger.snapshot(KEY).current!.generation;
    ledger.markDelivering(KEY, W2, g2);
    ledger.markNotTyped(KEY, W2); // the pane refused: inject-failed over delivering
    expect(ledger.outcomeOf(W2)).toBe('inject-failed');
    expect(ledger.held(KEY)).toBeNull();
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'momentum' })).toMatchObject({ outcome: 'reserved' });
    // (rowFor(W2) after markNotTyped is reported as a defect: the current row keeps its deliveringAt and still backs a marker.)
  });

  it('C18: an unreadable reservation file refuses every reserve (nothing is typed twice)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-res-'));
    const resDir = path.join(dir, 'project-momentum', 'reservations');
    fs.mkdirSync(resDir, { recursive: true });
    fs.writeFileSync(path.join(resDir, `${crypto.createHash('sha256').update(KEY).digest('hex').slice(0, 32)}.json`), '{broken');
    const ledger = new MomentumDeliveryLedger(dir, { machineId: 'm1' });
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toEqual({ outcome: 'refused', reason: 'ledger-unwritable' });
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toEqual({ outcome: 'refused', reason: 'ledger-unwritable' }); // re-read, still refused
  });

  it('C18: leaving S10 with a delivery held is draining; every reserve is refused until it settles; then the drain finishes', () => {
    const { ledger } = mk();
    ledger.setMode(KEY, 's10');
    ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' });
    expect(ledger.setMode(KEY, 's7')).toBe('draining');
    expect(ledger.setMode(KEY, 's10')).toBe('draining'); // never back into S10 with a delivery held
    expect(ledger.finishDrainIfSettled(KEY)).toBe(false);
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'stopgap' })).toMatchObject({ outcome: 'refused', reason: 'momentum-outstanding' });
    ledger.cancel(KEY, W1, 'reserved-never-typed');
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'stopgap' })).toEqual({ outcome: 'refused', reason: 'draining' });
    expect(ledger.finishDrainIfSettled(KEY)).toBe(true);
    expect(ledger.mode(KEY)).toBe('s7');
    expect(ledger.finishDrainIfSettled(KEY)).toBe(false);
    // With nothing held, leaving S10 goes straight to s7.
    const other = 'telegram:150871';
    ledger.setMode(other, 's10');
    expect(ledger.setMode(other, 's7')).toBe('s7');
  });

  it('C18: reads keep the last six and the unknown streak; capture-unavailable counts; local receipts dedupe per turn and machine', () => {
    const { ledger } = mk();
    ledger.setMode(KEY, 's10');
    ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' });
    for (let i = 0; i < 8; i++) ledger.noteRead(KEY, { at: T0 + i, obs: 'unknown', idle: true });
    const r = ledger.noteRead(KEY, { at: T0 + 9, obs: 'unknown', idle: true })!;
    expect(r.reads).toHaveLength(6);
    expect(r.unknownStreak).toBe(9);
    expect(ledger.noteRead(KEY, { at: T0 + 10, obs: 'cleared', idle: true })!.unknownStreak).toBe(0);
    expect(ledger.noteCapture(KEY, false)).toBe(1);
    expect(ledger.noteCapture(KEY, false)).toBe(2);
    expect(ledger.noteCapture(KEY, true)).toBe(0);
    const row: LocalReceiptRow = { turnId: 'T1', turnSeq: 1, captureMachineId: 'm1', scan: 'complete', deliveries: [], turnEndAt: T0 + 5, at: T0 + 5 };
    ledger.recordLocalReceipt(KEY, row);
    ledger.recordLocalReceipt(KEY, { ...row, turnSeq: 9 });
    ledger.recordLocalReceipt(KEY, { ...row, captureMachineId: 'm2' });
    expect(ledger.snapshot(KEY).localReceipts.map((x) => [x.turnId, x.captureMachineId, x.turnSeq])).toEqual([['T1', 'm1', 1], ['T1', 'm2', 1]]);
    ledger.noteIncarnation(KEY, 'inc-2');
    expect(ledger.held(KEY)).toMatchObject({ incarnation: 'inc-2', reads: [], unknownStreak: 0 });
  });

  it('C18: markHeldUnresolved raises once, re-raises only after the spacing or when the cause or step changes', () => {
    const now = { t: T0 };
    const { ledger } = mk(now);
    ledger.setMode(KEY, 's10');
    ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' });
    expect(ledger.markHeldUnresolved(KEY, 'input-present', 'clear')).toEqual({ first: true, reraise: false });
    now.t += 60_000;
    expect(ledger.markHeldUnresolved(KEY, 'input-present', 'clear')).toEqual({ first: false, reraise: false });
    now.t = T0 + S10_LIMITS.readSpacingMs * S10_LIMITS.repairReraiseSpacings;
    expect(ledger.markHeldUnresolved(KEY, 'input-present', 'clear')).toEqual({ first: false, reraise: true });
    now.t += 1_000;
    expect(ledger.markHeldUnresolved(KEY, 'input-present', 'clear')).toEqual({ first: false, reraise: false });
    expect(ledger.markHeldUnresolved(KEY, 'input-present', 'respawn')).toEqual({ first: false, reraise: true }); // the step changed
    expect(ledger.held(KEY)!.heldUnresolved).toMatchObject({ subCause: 'input-present', step: 'respawn', at: T0 });
    ledger.cancel(KEY, W1, 'x');
    expect(ledger.markHeldUnresolved(KEY, 'input-present', 'clear')).toEqual({ first: false, reraise: false }); // nothing held
  });

  it('C18: an unplanned takeover refuses reserve until fenced; the fence wait has a bound; the fence adopts the replicated delivery', () => {
    const now = { t: T0 };
    const { ledger } = mk(now);
    ledger.beginTakeover(KEY);
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'momentum' })).toEqual({ outcome: 'refused', reason: 'reservation-unknown' });
    now.t += S10_LIMITS.takeoverFenceMs - 1;
    expect(ledger.takeoverOverdue(KEY)).toBe(false);
    now.t += 1;
    expect(ledger.takeoverOverdue(KEY)).toBe(true); // a repair is requested once
    expect(ledger.takeoverOverdue(KEY)).toBe(false);
    ledger.fence(KEY, [{ deliveryId: W1, source: 'momentum', aliases: [K1] }]);
    expect(ledger.takeoverOverdue(KEY)).toBe(false);
    expect(ledger.mode(KEY)).toBe('s10');
    expect(ledger.held(KEY)).toMatchObject({ deliveryId: W1, aliases: [K1], state: 'delivering', adopted: true, fencedAt: now.t, deliveringAt: now.t });
    expect(ledger.rowFor(K1)).toMatchObject({ reservationId: W1, adopted: true, fencedAt: now.t });
    expect(ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'momentum' })).toMatchObject({ outcome: 'refused', reason: 'momentum-outstanding' });
    // An id with a recorded outcome, or a terminal replicated state, is never adopted.
    const other = 'telegram:150872';
    ledger.beginTakeover(other);
    ledger.fence(other, [{ deliveryId: W2, source: 'momentum', state: 'consumed' }]);
    expect(ledger.held(other)).toBeNull();
  });

  it('C18: a planned move carries the binding; the new owner keeps the reservation with fresh reads and the outcomes', () => {
    const a = mk();
    a.ledger.setMode(KEY, 's10');
    a.ledger.reserve({ bindingKey: KEY, deliveryId: 'dddddddd44444444', source: 'momentum' });
    a.ledger.consume(KEY, ['dddddddd44444444']);
    const g = gen(a.ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' }));
    a.ledger.markDelivering(KEY, W1, g);
    a.ledger.noteRead(KEY, { at: T0, obs: 'present', idle: true });
    const payload = a.ledger.exportForMove(KEY);
    const b = mk();
    expect(b.ledger.importFromMove(payload)).toBe(true);
    expect(b.ledger.mode(KEY)).toBe('s10');
    expect(b.ledger.snapshot(KEY).generation).toBe(2);
    expect(b.ledger.held(KEY)).toMatchObject({ deliveryId: W1, state: 'delivering', reads: [], unknownStreak: 0, incarnation: null });
    expect(b.ledger.outcomeOf('dddddddd44444444')).toBe('consumed');
    expect(b.ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'stopgap' })).toMatchObject({ outcome: 'refused', reason: 'momentum-outstanding' });
    expect(b.ledger.importFromMove({})).toBe(false);
  });
});

describe('C18: reserve and inject at the intake', () => {
  function intake(over: Partial<IntakeDeps> = {}) {
    const { dir, ledger } = mk();
    ledger.setMode(KEY, 's10');
    const typed: string[] = [];
    const seen: Array<{ memory: string | undefined; disk: string | undefined }> = [];
    const deps: IntakeDeps = {
      ledger, sessionLock: new SessionInjectionLock(),
      fencingStale: () => false, standDown: () => false, workState: async () => 'idle',
      type: async (_s, t) => {
        // At the moment the first key would be sent, the delivering row is already in memory and on disk.
        seen.push({ memory: ledger.snapshot(KEY).current?.state, disk: new MomentumDeliveryLedger(dir, { machineId: 'm1' }).snapshot(KEY).current?.state });
        typed.push(t);
        return 'typed';
      },
      hmac: (t) => composerHmac(t, ledger.hmacKey()),
      ...over,
    };
    return { deps, ledger, typed, seen };
  }
  const args = (over: Record<string, unknown> = {}) => ({ bindingKey: KEY, session: SESSION, deliveryId: W1, source: 'momentum' as const, text: `[Project Momentum] continue [momentum-wake ${W1}]`, isMomentumWake: true, ...over });

  it('does not type or back a receipt when the main-branch observation guard rejects after reservation', async () => {
    const { deps, ledger, typed } = intake();
    const beforeInject = () => {
      expect(ledger.snapshot(KEY).current?.state).toBe('delivering');
      return false;
    };
    await expect(reserveAndInject(deps, args({ beforeInject })))
      .resolves.toEqual({ outcome: 'refused', reason: 'momentum-observation-changed' });
    expect(typed).toEqual([]);
    expect(ledger.held(KEY)).toBeNull();
    expect(ledger.rowFor(W1)?.deliveringAt ?? null).toBeNull();
  });

  it('C18: delivering is written (and fsynced) before type is called; then delivered, with the text HMAC kept', async () => {
    const { deps, ledger, typed, seen } = intake();
    const out = await reserveAndInject(deps, args());
    expect(out).toEqual({ outcome: 'delivered', deliveryId: W1, generation: 1 });
    expect(typed).toHaveLength(1);
    expect(seen).toEqual([{ memory: 'delivering', disk: 'delivering' }]);
    const r = ledger.held(KEY)!;
    expect(r.state).toBe('delivered');
    expect(r.textHmac).toBe(composerHmac(args().text, ledger.hmacKey()));
    expect(ledger.rowFor(W1)).toMatchObject({ reservationId: W1 });
    // A re-sent claim for the same delivery adopts it and never types twice.
    expect(await reserveAndInject(deps, args())).toEqual({ outcome: 'existing', state: 'delivered' });
    expect(typed).toHaveLength(1);
  });

  it('C18: an older generation is refused stale-generation; a cancelled reservation is never typed (R94)', async () => {
    const { deps, ledger, typed } = intake();
    const g1 = gen(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' }));
    expect(await injectReserved(deps, { ...args(), generation: g1 - 1 })).toEqual({ outcome: 'refused', reason: 'stale-generation' });
    ledger.cancel(KEY, W1, 'reserved-never-typed');
    // The cancel bumped the generation, so the paused sender's generation is now older: refused stale-generation (R94).
    expect(await injectReserved(deps, { ...args(), generation: g1 })).toEqual({ outcome: 'refused', reason: 'stale-generation' });
    ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'momentum' });
    expect(await injectReserved(deps, { ...args({ deliveryId: W2 }), generation: g1 })).toEqual({ outcome: 'refused', reason: 'stale-generation' });
    expect(typed).toEqual([]);
  });

  it('C18: a stale fencing epoch or an active stand-down refuses with nothing typed, and the id may be reserved again', async () => {
    for (const [over, reason] of [
      [{ fencingStale: () => true }, 'fencing-epoch-stale'],
      [{ standDown: () => true }, 'stand-down'],
      [{ fencingStale: () => { throw new Error('epoch unreadable'); } }, 'fencing-epoch-unreadable'],
      [{ standDown: () => { throw new Error('unreadable'); } }, 'stand-down-unreadable'],
    ] as const) {
      const { deps, ledger, typed } = intake(over as Partial<IntakeDeps>);
      expect(await reserveAndInject(deps, args()), reason).toEqual({ outcome: 'refused', reason });
      expect(typed, reason).toEqual([]);
      expect(ledger.outcomeOf(W1)).toBe('inject-failed');
      expect(ledger.reserve({ bindingKey: KEY, deliveryId: W1, source: 'momentum' })).toMatchObject({ outcome: 'reserved' });
    }
  });

  it('C18: a running turn drops a Momentum wake before typing (cancelled, turn-running) unless the triggering turn end is the freshest record', async () => {
    const working = intake({ workState: async () => 'working' });
    expect(await reserveAndInject(working.deps, args())).toEqual({ outcome: 'dropped', reason: 'turn-running' });
    expect(working.typed).toEqual([]);
    expect(working.ledger.snapshot(KEY).current).toMatchObject({ state: 'cancelled', cancelReason: 'turn-running' });

    const freshest = vi.fn(async () => 'triggering' as const);
    const fresh = intake({ workState: async () => 'working', freshest });
    expect(await reserveAndInject(fresh.deps, args({ triggeringTurnId: 'turn-9' }))).toMatchObject({ outcome: 'delivered' });
    expect(freshest).toHaveBeenCalledWith(KEY, 'turn-9', S10_LIMITS.injectBudgetMs);

    for (const answer of ['newer', 'unknown'] as const) {
      const n = intake({ workState: async () => 'working', freshest: async () => answer });
      expect(await reserveAndInject(n.deps, args({ triggeringTurnId: 'turn-9' })), answer).toEqual({ outcome: 'dropped', reason: 'turn-running' });
    }
    // Not a Momentum wake (a Chief of Staff redirect): no turn-running drop at the intake.
    const cos = intake({ workState: async () => 'working' });
    expect(await reserveAndInject(cos.deps, args({ isMomentumWake: false, source: 'cos', deliveryId: K1 }))).toMatchObject({ outcome: 'delivered' });
    // An unreadable work state delivers (the pre-existing behaviour).
    const unk = intake({ workState: async () => { throw new Error('pane'); } });
    expect(await reserveAndInject(unk.deps, args())).toMatchObject({ outcome: 'delivered' });
  });

  it('C18: a pane that took nothing is inject-failed; a throw after typing began leaves delivering for the reads to decide', async () => {
    const none = intake({ type: async () => 'not-typed' });
    expect(await reserveAndInject(none.deps, args())).toEqual({ outcome: 'inject-failed', reason: 'not-typed' });
    expect(none.ledger.outcomeOf(W1)).toBe('inject-failed');
    const threw = intake({ type: async () => { throw new Error('tmux died mid-send'); } });
    expect(await reserveAndInject(threw.deps, args())).toEqual({ outcome: 'refused', reason: 'reservation-unknown' });
    expect(await reserveAndInject(threw.deps, args())).toEqual({ outcome: 'refused', reason: 'reservation-unknown' });
    expect(threw.ledger.held(KEY)!.state).toBe('delivering');
  });

  it('C18: reserve refusals and terminal outcomes pass straight through, and type nothing', async () => {
    const s7 = intake();
    s7.ledger.setMode('telegram:1', 's7');
    expect(await reserveAndInject(s7.deps, args({ bindingKey: 'telegram:1' }))).toEqual({ outcome: 'refused', reason: 's7-mode' });
    const held = intake();
    held.ledger.reserve({ bindingKey: KEY, deliveryId: W2, source: 'stopgap' });
    expect(await reserveAndInject(held.deps, args())).toEqual({ outcome: 'refused', reason: 'momentum-outstanding', heldBy: 'stopgap' });
    const done = intake();
    await reserveAndInject(done.deps, args());
    done.ledger.consume(KEY, [W1]);
    expect(await reserveAndInject(done.deps, args())).toEqual({ outcome: 'terminal', state: 'consumed' });
    expect(done.typed).toHaveLength(1);
    expect(s7.typed).toEqual([]); expect(held.typed).toEqual([]);
  });
});

// ── C21: the release decision ──

function res(over: Partial<Reservation> = {}): Reservation {
  return {
    deliveryId: W1, aliases: [K1], source: 'momentum', episodeKey: null, triggeringTurnId: null, state: 'delivered', generation: 1,
    reservedAt: T0, deliveringAt: T0 + 1_000, deliveredAt: T0 + 1_100, settledAt: null, textHmac: null, textLines: 1, baseline: null,
    reads: [], unknownStreak: 0, captureUnavailable: 0, heldUnresolved: null, adopted: false, fencedAt: null, incarnation: null, ...over,
  };
}
const SPACING = 3 * 60_000;
const read = (at: number, obs: InputRead['obs'] = 'cleared', idle = true, exact?: boolean): InputRead => ({ at, obs, idle, ...(exact !== undefined ? { exact } : {}) });
const twoCleared = [read(T0 + 10_000), read(T0 + 10_000 + SPACING)];
const lr = (over: Partial<LocalReceiptRow> = {}): LocalReceiptRow => ({ turnId: 'T1', turnSeq: 1, captureMachineId: 'm1', scan: 'complete', deliveries: [], turnEndAt: T0 + 5_000, at: T0 + 5_000, ...over });
function rel(over: Partial<ReleaseInput> & { r?: Reservation } = {}): ReleaseInput {
  return { r: res({ reads: twoCleared }), now: T0 + 20 * 60_000, readSpacingMs: SPACING, capturedSince: [], queuePending: false, sampledEnd: 500, captureCursor: 500, escalationFinished: false, ...over };
}

describe('C21: the cancel precondition (decideRelease)', () => {
  it('holds a busy turn even when both capture and input reads have failed repeatedly', () => {
    const r = res({ captureUnavailable: S10_LIMITS.captureUnavailableSpacings,
      unknownStreak: S10_LIMITS.unknownReadsBeforeUnresolved, reads: [read(T0, 'unknown', false)] });
    const input = rel({ r, sampledEnd: null, captureCursor: null });
    const busy = { ...input, sessionBusy: true };
    expect(decideRelease(busy)).toEqual({ action: 'hold', why: 'capture-unavailable-busy' });
    busy.sessionBusy = false;
    expect(decideRelease(busy)).toEqual({ action: 'held-unresolved', subCause: 'capture-unavailable' });
  });

  it('C21: two idle cleared reads with a captured unknown scan since delivering → outcome-unknown, only with the queue clear and the cursor at the sampled end', () => {
    const unknownRow = [lr({ scan: 'unknown' })];
    expect(decideRelease(rel({ capturedSince: unknownRow }))).toEqual({ action: 'outcome-unknown', why: 'scan-unknown' });
    expect(decideRelease(rel({ capturedSince: unknownRow, queuePending: true }))).toEqual({ action: 'hold', why: 'turn-end-queued' });
    expect(decideRelease(rel({ capturedSince: unknownRow, captureCursor: 499 }))).toEqual({ action: 'hold', why: 'capture-behind-sampled-end' });
    expect(decideRelease(rel({ capturedSince: unknownRow, captureCursor: null }))).toEqual({ action: 'hold', why: 'capture-behind-sampled-end' });
    expect(decideRelease(rel({ capturedSince: unknownRow, sampledEnd: null }))).toEqual({ action: 'hold', why: 'capture-unavailable' });
  });

  it('C21: with the queue pending, every scan none still holds', () => {
    expect(decideRelease(rel({ capturedSince: [lr()], queuePending: true }))).toEqual({ action: 'hold', why: 'turn-end-queued' });
  });

  it('C21: every row complete and not listing the id, queue clear, cursor reached → cancel', () => {
    expect(decideRelease(rel({ capturedSince: [lr(), lr({ turnId: 'T2', turnSeq: 2, deliveries: ['someone-else-0000'] })] }))).toEqual({ action: 'cancel', why: 'not-received-cancelled' });
    expect(decideRelease(rel())).toEqual({ action: 'cancel', why: 'not-received-cancelled' }); // no turn ended since
  });

  it('C21: a complete row listing the id (or its alias) holds: the receipt is about to consume it', () => {
    expect(decideRelease(rel({ capturedSince: [lr({ deliveries: [W1] })] }))).toEqual({ action: 'hold', why: 'receipt-pending-consume' });
    expect(decideRelease(rel({ capturedSince: [lr({ deliveries: [K1] })] }))).toEqual({ action: 'hold', why: 'receipt-pending-consume' });
  });

  it('C21: a reservation never typed cancels on two idle cleared reads, whatever the capture says', () => {
    expect(decideRelease(rel({ r: res({ state: 'reserved', deliveringAt: null, reads: twoCleared }), queuePending: true, sampledEnd: null }))).toEqual({ action: 'cancel', why: 'reserved-never-typed' });
  });

  it('C21: reads too close together, a busy read, or a present read hold; a row from before delivering is ignored; a turnSeq gap is unknown', () => {
    expect(decideRelease(rel({ r: res({ reads: [read(T0), read(T0 + 30_000)] }) })).action).toBe('hold');
    expect(decideRelease(rel({ r: res({ reads: [read(T0), read(T0 + SPACING, 'cleared', false)] }) }))).toEqual({ action: 'hold', why: 'input-cleared-busy' });
    expect(decideRelease(rel({ r: res({ reads: [read(T0), read(T0 + SPACING, 'present')] }) }))).toEqual({ action: 'hold', why: 'input-present' });
    expect(decideRelease(rel({ r: res({ reads: [] }) }))).toEqual({ action: 'hold', why: 'no-reads' });
    expect(decideRelease(rel({ capturedSince: [lr({ scan: 'unknown', turnEndAt: T0 })] }))).toEqual({ action: 'cancel', why: 'not-received-cancelled' });
    expect(decideRelease(rel({ capturedSince: [lr({ turnSeq: 1 }), lr({ turnId: 'T3', turnSeq: 3 })] }))).toEqual({ action: 'outcome-unknown', why: 'scan-unknown' });
    expect(decideRelease(rel({ r: res({ state: 'consumed', reads: twoCleared }) }))).toEqual({ action: 'hold', why: 'terminal' });
  });

  it('C21: the escalation bounds lead to held-unresolved, never a second nudge', () => {
    expect(decideRelease(rel({ r: res({ unknownStreak: 3, reads: [read(T0, 'unknown')] }) }))).toEqual({ action: 'held-unresolved', subCause: 'input-unreadable' });
    expect(decideRelease(rel({ r: res({ captureUnavailable: 3, reads: twoCleared }) }))).toEqual({ action: 'held-unresolved', subCause: 'capture-unavailable' });
    expect(decideRelease(rel({ r: res({ captureUnavailable: 3, state: 'reserved', reads: twoCleared }) }))).toEqual({ action: 'cancel', why: 'reserved-never-typed' });
    expect(decideRelease(rel({ r: res({ reads: [read(T0, 'present')] }), escalationFinished: true }))).toEqual({ action: 'held-unresolved', subCause: 'input-present' });
    expect(decideRelease(rel({ r: res({ reads: [read(T0, 'present')] }), escalationFinished: false })).action).toBe('hold');
  });

  it('C21: turnSeqGap is checked within each capture machine only', () => {
    expect(turnSeqGap([lr({ captureMachineId: 'm1', turnSeq: 4 }), lr({ captureMachineId: 'm1', turnSeq: 5 }), lr({ captureMachineId: 'm2', turnSeq: 1 })])).toBe(false);
    expect(turnSeqGap([lr({ captureMachineId: 'm1', turnSeq: 4 }), lr({ captureMachineId: 'm2', turnSeq: 9 })])).toBe(false); // a machine change is not a gap
    expect(turnSeqGap([lr({ captureMachineId: 'm1', turnSeq: 4 }), lr({ captureMachineId: 'm1', turnSeq: 6 })])).toBe(true);
    expect(turnSeqGap([])).toBe(false);
  });
});

describe('C21: the repair path and the respawn re-queue', () => {
  const base = { clearTried: false, durableQueueOn: true, ownerMessagesMaybeInBox: false, captureUnavailable: false };
  it('C21: clear only on an exact present read; otherwise respawn; with the durable queue off and owner text in the box, wait', () => {
    expect(repairStep(res({ reads: [read(T0, 'present', true, true)] }), base)).toEqual({ step: 'clear', why: 'exact-match' });
    expect(repairStep(res({ reads: [read(T0, 'present', true, false)] }), base)).toEqual({ step: 'respawn', why: 'no-exact-match' });
    expect(repairStep(res({ reads: [read(T0, 'present', true, true)] }), { ...base, clearTried: true })).toEqual({ step: 'respawn', why: 'no-exact-match' });
    expect(repairStep(res({ reads: [read(T0, 'unknown')] }), base)).toEqual({ step: 'respawn', why: 'input-unreadable' });
    expect(repairStep(res({ reads: [] }), { ...base, captureUnavailable: true })).toEqual({ step: 'respawn', why: 'capture-unavailable' });
    expect(repairStep(res({ reads: [read(T0, 'present', true, false)] }), { ...base, durableQueueOn: false, ownerMessagesMaybeInBox: true })).toEqual({ step: 'wait-queue-off', why: 'durable-queue-off' });
    expect(repairStep(res({ reads: [read(T0, 'present', true, false)] }), { ...base, durableQueueOn: false })).toMatchObject({ step: 'respawn' });
  });

  it('C21: pickOwnerRequeue re-queues owner messages typed since the last turn opened, minus consumed ones, under derived ids', () => {
    const sends = [{ messageId: 'm1', at: T0 + 5 }, { messageId: 'm2', at: T0 + 15 }, { messageId: 'm3', at: T0 + 20 }];
    expect(pickOwnerRequeue(sends, T0 + 10, new Set(['m3']), 'inc-2')).toEqual([{ messageId: 'm2', derivedId: 'm2:respawn:inc-2' }]);
    expect(pickOwnerRequeue(sends, null, new Set(), 'inc-3').map((x) => x.derivedId)).toEqual(['m1:respawn:inc-3', 'm2:respawn:inc-3', 'm3:respawn:inc-3']);
    expect(pickOwnerRequeue([], T0, new Set(), 'i')).toEqual([]);
  });
});

describe('C18: the binding mode and the enrolled list (§2, §4.3)', () => {
  const m = (over: Partial<Parameters<typeof decideBindingMode>[0]>) => decideBindingMode({ current: 's7', gateOpen: true, flagOn: true, evidence: true, heldDelivery: false, atEpisodeBoundary: true, ...over });
  it('C18: decideBindingMode, every branch', () => {
    expect(m({})).toBe('s10');
    expect(m({ atEpisodeBoundary: false })).toBe('s7');
    expect(m({ heldDelivery: true })).toBe('s7');
    expect(m({ current: 's10' })).toBe('s10');
    expect(m({ current: 'draining', heldDelivery: true })).toBe('draining');
    expect(m({ current: 'draining', heldDelivery: false })).toBe('s7');
    for (const off of [{ gateOpen: false }, { flagOn: false }, { evidence: false }]) {
      expect(m({ ...off }), JSON.stringify(off)).toBe('s7');
      expect(m({ ...off, current: 's10', heldDelivery: true })).toBe('draining');
      expect(m({ ...off, current: 's10', heldDelivery: false })).toBe('s7');
      expect(m({ ...off, current: 'draining', heldDelivery: true })).toBe('draining');
      expect(m({ ...off, current: 'draining', heldDelivery: false })).toBe('s7');
      expect(m({ ...off, current: 's7', heldDelivery: true })).toBe('s7');
    }
  });

  it('C18: enrolledListing: the flag off with nothing draining is exactly the pre-S10 answer; draining bindings stay listed', () => {
    expect(enrolledListing({ enabled: false, enrolledKeys: ['telegram:1'], modes: new Map([['telegram:1', 's10']]) })).toEqual({ enabled: false, keys: [] });
    expect(enrolledListing({ enabled: false, enrolledKeys: ['telegram:1'], modes: new Map([['telegram:1', 's7'], ['telegram:2', 'draining']]) }))
      .toEqual({ enabled: true, keys: ['telegram:2'], bindings: [{ key: 'telegram:2', mode: 'draining' }] });
    expect(enrolledListing({ enabled: true, enrolledKeys: ['telegram:3', 'telegram:1'], modes: new Map([['telegram:1', 's10'], ['telegram:2', 'draining']]) }))
      .toEqual({ enabled: true, keys: ['telegram:1', 'telegram:2', 'telegram:3'], bindings: [{ key: 'telegram:1', mode: 's10' }, { key: 'telegram:2', mode: 'draining' }, { key: 'telegram:3', mode: 's7' }] });
  });
});

describe('C18: KeyedLock serialises per key', () => {
  it('C18: calls for one key run one at a time in order; other keys are not blocked; a throw releases the lock', async () => {
    const lock = new KeyedLock();
    const log: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const a = lock.run('k', async () => { log.push('a-start'); await gate; log.push('a-end'); return 1; });
    const b = lock.run('k', async () => { log.push('b'); return 2; });
    const c = lock.run('other', async () => { log.push('c'); return 3; });
    await c;
    expect(log).toEqual(['a-start', 'c']);
    expect(lock.held('k')).toBe(true);
    release();
    expect(await Promise.all([a, b])).toEqual([1, 2]);
    expect(log).toEqual(['a-start', 'c', 'a-end', 'b']);
    expect(lock.held('k')).toBe(false);
    await expect(lock.run('k', () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await lock.run('k', () => 'after')).toBe('after');
  });
});

describe('C18: the input readers the release reads use', () => {
  it('C18: StuckInputSentinel.readPromptLine reads the Claude prompt line (null when empty)', () => {
    expect(StuckInputSentinel.readPromptLine('output\n❯ [momentum-wake a1b2c3d4] continue\n')).toBe('[momentum-wake a1b2c3d4] continue');
    expect(StuckInputSentinel.readPromptLine('output\n❯ \n')).toBeNull();
    expect(StuckInputSentinel.readPromptLine('no prompt here')).toBeNull();
  });

  it('C18: escalationFinished is false until the keypress ladder (tier A) has run its course, with escalation off', () => {
    const SESS = 'echo-codey-mentor';
    const MARKER = 'INJ_MARKER_7f3a';
    const manager = {
      listRunningSessions: vi.fn(() => [{ tmuxSession: SESS }]),
      tmuxSessionExists: vi.fn((n: string) => n === SESS),
      captureOutput: vi.fn(() => ['── codey ──', `› ${MARKER}`, 'Session paused.'].join('\n')),
      fireStuckInputRecovery: vi.fn().mockReturnValue({ status: 'attempted' }),
      getStrandedDraftMarker: vi.fn(() => ({ marker: MARKER, framework: 'codex-cli', injectedAt: 0, deliveryId: 'd1', conversationId: 'c1' })),
      clearStrandedDraftMarker: vi.fn(),
      strandedDraftMarkerSessions: vi.fn(() => [SESS]),
      isMarkerStuckAtPrompt: vi.fn((pane: string, marker: string) => pane.split('\n').some((l) => (l.includes('❯') || l.includes('›')) && l.includes(marker))),
    };
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-stuck-'));
    const s = new StuckInputSentinel(manager as never, { stateDir, noPersist: true, minTicksBeforeFire: 2, maxAttempts: 4, recoveryChannel: new SessionRecoveryChannel(stateDir), escalationEnabled: false });
    expect(s.escalationFinished(SESS)).toBe(false); // no record yet
    s.tick(); s.tick();
    expect(s.escalationFinished(SESS)).toBe(false); // one keypress so far
    for (let i = 0; i < 6; i++) s.tick();
    expect(manager.fireStuckInputRecovery).toHaveBeenCalledTimes(4);
    expect(s.escalationFinished(SESS)).toBe(true);
    expect(s.escalationFinished('another-session')).toBe(false);
  });
});
