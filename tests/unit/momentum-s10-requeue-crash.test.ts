/**
 * Project Momentum S10 (reviewer: the respawn-then-requeue crash window). The process stops after a successful respawn
 * and before the owner re-queue ran. On restart, the boot sweep and the guard pass finish the re-queue before any
 * release decision, so the fresh pane's two idle cleared reads (which cancel the reservation) never lose the owner
 * messages, and each message is re-queued exactly once.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildS10Runtime, type S10RuntimeDeps } from '../../src/server/projectMomentumS10Runtime.js';
import { MomentumDeliveryLedger } from '../../src/core/MomentumDeliveryReservation.js';

const KEY = 'telegram:7001';
const W = '0123456789abcdef0123456789abcdef';

describe('S10: a crash between the respawn and the owner re-queue', () => {
  const stops: Array<() => void> = [];
  afterEach(() => { for (const s of stops.splice(0)) s(); vi.useRealTimers(); });

  it('the re-queue is completed on restart, exactly once, even though the fresh pane cancels the reservation', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-11-29T12:00:00Z') });
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-crash-'));
    // Before the crash: a held-unresolved delivery, a successful respawn, and the pick saved, but no re-queue yet.
    const before = new MomentumDeliveryLedger(stateDir, { machineId: 'm1' });
    before.setMode(KEY, 's10');
    before.reserve({ bindingKey: KEY, deliveryId: W, source: 'momentum' });
    // (Left `reserved`: the fresh pane's two idle cleared reads release it with no capture needed, the case the reviewer named.)
    const pick = [{ messageId: 'msg-1', derivedId: 'msg-1:respawn:abc123', head: 'owner message one' }, { messageId: 'msg-2', derivedId: 'msg-2:respawn:abc123', head: 'owner message two' }];
    before.notePendingRequeue(KEY, { topicId: '7001', pick, respawned: true });

    // The restart: a fresh runtime on the same state directory, with an idle pane whose box reads empty.
    const requeued: Array<{ topicId: string; messageId: string; payload: string }> = [];
    const deps: S10RuntimeDeps = {
      stateDir, machineId: 'm1', enabled: () => true, gateOpen: () => true, holdsLease: () => true,
      union: () => ({ complete: true, entries: [] }), write: () => ({ outcome: 'emitted' }),
      runningSessions: () => [{ id: 'i1', tmuxSession: 'echo-a', telegramTopicId: 7001, framework: 'claude-code', startedAt: '2026-11-29T11:00:00Z' }],
      sessionWorkState: async () => 'idle',
      capturePane: () => '❯ \n',
      capturePaneAnsi: () => '❯ \n',
      requeue: () => (topicId, messageId, payload) => { requeued.push({ topicId, messageId, payload }); return true; },
      queuePending: () => false,
      config: () => ({ ownerTurnHoldMinutes: 5, chainedWakesPerDay: 24, chainSkewMs: 30_000 }),
    };
    const rt = buildS10Runtime(deps);
    stops.push(rt.stop);

    // The boot sweep ran the re-queue before any guard pass.
    expect(requeued.map((r) => r.messageId)).toEqual(['msg-1:respawn:abc123', 'msg-2:respawn:abc123']);
    expect(requeued.every((r) => r.topicId === '7001')).toBe(true);
    expect(rt.ledger.pendingRequeue(KEY)).toBeNull();

    // Two idle cleared reads one read-spacing apart: the reservation is released, and nothing is re-queued again.
    await rt.guardPass();
    await vi.advanceTimersByTimeAsync(3 * 60_000); // the timer starts a pass of its own: let it finish
    await rt.guardPass();
    expect(requeued).toHaveLength(2);
    expect(rt.ledger.held(KEY)).toBeNull();
  });

  it('a crash during the respawn itself (still respawned:false): the boot sweep re-queues it exactly once', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-11-29T12:00:00Z') });
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-crash-'));
    const l = new MomentumDeliveryLedger(stateDir, { machineId: 'm1' });
    l.setMode(KEY, 's10');
    l.reserve({ bindingKey: KEY, deliveryId: W, source: 'momentum' });
    // Recorded before the respawn; the process died inside it, so the session may already be fresh.
    l.notePendingRequeue(KEY, { topicId: '7001', pick: [{ messageId: 'm', derivedId: 'm:respawn:x', head: 'h' }], respawned: false });
    const requeued: string[] = [];
    const rt = buildS10Runtime({
      stateDir, machineId: 'm1', enabled: () => true, gateOpen: () => true, holdsLease: () => true,
      union: () => ({ complete: true, entries: [] }), write: () => ({ outcome: 'emitted' }),
      runningSessions: () => [{ id: 'i1', tmuxSession: 'echo-a', telegramTopicId: 7001, framework: 'claude-code', startedAt: '2026-11-29T11:00:00Z' }],
      sessionWorkState: async () => 'idle', capturePane: () => '❯ \n', capturePaneAnsi: () => '❯ \n', queuePending: () => false,
      requeue: () => (_t, id) => { requeued.push(id); return true; },
      config: () => ({ ownerTurnHoldMinutes: 5, chainedWakesPerDay: 24, chainSkewMs: 30_000 }),
    });
    stops.push(rt.stop);
    // A duplicate owner message is preferred to a lost one (Known gap 10); the derived id is kept, so the store dedupes.
    expect(requeued).toEqual(['m:respawn:x']);
    expect(rt.ledger.pendingRequeue(KEY)).toBeNull();
    await rt.guardPass();
    vi.advanceTimersByTime(3 * 60_000);
    await rt.guardPass();
    expect(requeued).toEqual(['m:respawn:x']);
  });

  it('an unrespawned entry left behind while running is re-queued and cleared once it is older than the bound', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-11-29T12:00:00Z') });
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-s10-crash-'));
    const requeued: string[] = [];
    const rt = buildS10Runtime({
      stateDir, machineId: 'm1', enabled: () => true, gateOpen: () => true, holdsLease: () => true,
      union: () => ({ complete: true, entries: [] }), write: () => ({ outcome: 'emitted' }), runningSessions: () => [],
      requeue: () => (_t, id) => { requeued.push(id); return true; },
      config: () => ({ ownerTurnHoldMinutes: 5, chainedWakesPerDay: 24, chainSkewMs: 30_000 }),
    });
    stops.push(rt.stop);
    rt.ledger.setMode(KEY, 's10');
    rt.ledger.notePendingRequeue(KEY, { topicId: '7001', pick: [{ messageId: 'm', derivedId: 'm:respawn:y', head: 'h' }], respawned: false });
    await rt.guardPass();
    expect(requeued).toEqual([]); // younger than the bound: a respawn may still be finishing
    vi.advanceTimersByTime(2 * 60_000 + 1);
    await rt.guardPass();
    expect(requeued).toEqual(['m:respawn:y']);
    expect(rt.ledger.pendingRequeue(KEY)).toBeNull();
    await rt.guardPass();
    expect(requeued).toEqual(['m:respawn:y']);
  });
});
