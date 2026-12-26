/**
 * Unit tests for PromiseBeacon — the per-commitment heartbeat monitor.
 *
 * Covers Phase 1 spec surface:
 *  - Snapshot-hash gate: unchanged tmux output emits a templated heartbeat
 *    and does NOT call the LLM.
 *  - Session-epoch mismatch transitions the commitment to `violated` with
 *    reason `session-lost`.
 *  - Quiet hours suppress heartbeats as `beaconSuppressed` (non-terminal).
 *  - Daily spend cap hit → beaconSuppressed, no heartbeat emitted.
 *  - Delivery stops the beacon for a commitment.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { evaluateSleep, DEFAULT_SLEEP_THRESHOLDS } from '../../src/monitoring/SleepController.js';
import { PromiseBeacon, type PromiseBeaconConfig } from '../../src/monitoring/PromiseBeacon.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function tmpState() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'promise-beacon-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), '{}');
  return { dir, cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/PromiseBeacon.test.ts:28' }) };
}

function baseTracker(dir: string) {
  return new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir) });
}

describe('PromiseBeacon', () => {
  let dir: string;
  let cleanup: () => void;
  beforeEach(() => { ({ dir, cleanup } = tmpState()); });
  afterEach(() => cleanup());

  function timedBeacon(options: Partial<PromiseBeaconConfig> = {}) {
    const tracker = baseTracker(dir);
    const beacon = new PromiseBeacon({
      stateDir: dir, commitmentTracker: tracker, llmQueue: new LlmQueue({ maxDailyCents: 100 }),
      proxyCoordinator: new ProxyCoordinator(), captureSessionOutput: () => '',
      getSessionForTopic: () => null, isSessionAlive: () => false, sendMessage: async () => {},
      ...options,
    });
    return { beacon, tracker };
  }

  it('recovers a quiet-hours retry on restart and rechecks quiet hours before sending', async () => {
    const first = timedBeacon();
    const c = first.tracker.record({
      type: 'one-time-action', userRequest: 'report progress', agentResponse: 'will check',
      topicId: 42, beaconEnabled: true, cadenceMs: 300_000, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    first.beacon.start();
    first.beacon.stopFor(c.id);
    await first.beacon['suppress'](c, 'quiet-hours');
    first.beacon.stop();
    const sendMessage = vi.fn(async () => {});
    const now = new Date().setHours(23, 0, 0, 0);
    const { beacon, tracker } = timedBeacon({
      userOutputEnabled: true, sendMessage, quietHours: { start: '22:00', end: '08:00' },
      now: () => now,
    });
    beacon['updateHotState'](c.id, hot => { hot.lastHeartbeatAt = new Date(now).toISOString(); });
    try {
      beacon.start();
      await vi.waitFor(() => expect(beacon.getScheduledIds()).toContain(c.id), { timeout: 10_000 });
      expect(tracker.get(c.id)?.beaconSuppressed).toBe(false);
      expect(tracker.get(c.id)?.beaconSuppressionReason).toBeUndefined();
      beacon.stopFor(c.id);
      await beacon.fire(c.id);
      expect(tracker.get(c.id)?.beaconSuppressionReason).toBe('quiet-hours');
      expect(beacon.getScheduledIds()).toContain(c.id);
      expect(sendMessage).not.toHaveBeenCalled();
    } finally { beacon.stop(); }
  });

  it.each(['daily-spend-cap', 'boot-cap-exceeded', 'conversation-unreachable'])(
    'leaves %s suppressed on a fresh start', async reason => {
      const first = timedBeacon();
      const c = first.tracker.record({
        type: 'one-time-action', userRequest: 'check progress', agentResponse: 'will check',
        topicId: 42, beaconEnabled: true, nextUpdateDueAt: '2099-01-01T00:00:00Z',
      });
      await first.tracker.mutate(c.id, prev => ({ ...prev, beaconSuppressed: true, beaconSuppressionReason: reason }));
      const companion = first.tracker.record({
        type: 'one-time-action', userRequest: 'report progress', agentResponse: 'will report',
        topicId: 43, beaconEnabled: true, cadenceMs: 300_000, nextUpdateDueAt: '2099-01-01T00:00:00Z',
      });
      await first.tracker.mutate(companion.id, prev => ({
        ...prev, beaconSuppressed: true, beaconSuppressionReason: 'quiet-hours',
      }));
      const { beacon, tracker } = timedBeacon();
      try {
        beacon.start();
        await vi.waitFor(() => expect(beacon.getScheduledIds()).toContain(companion.id), { timeout: 10_000 });
        expect(beacon.getScheduledIds()).toEqual([companion.id]);
        expect(tracker.get(c.id)?.beaconSuppressed).toBe(true);
        expect(tracker.get(c.id)?.beaconSuppressionReason).toBe(reason);
      } finally { beacon.stop(); }
    },
  );

  it.each(['heartbeat', 'grouped send', 'daily cap retry'])('keeps the server awake during a pending %s', async kind => {
    const { beacon, tracker } = timedBeacon();
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    vi.useFakeTimers();
    try {
      beacon.start();
      const c = tracker.record({
        type: 'one-time-action', userRequest: 'check progress', agentResponse: 'will check',
        topicId: 42, beaconEnabled: true, cadenceMs: 300_000, nextUpdateDueAt: '2099-01-01T00:00:00Z',
      });
      if (kind === 'heartbeat') {
        vi.spyOn(beacon, 'fire').mockReturnValue(held);
      } else {
        beacon.stopFor(c.id);
        if (kind === 'grouped send') {
          vi.spyOn(beacon, 'flushTopicAggregate').mockImplementation(async () => { await held; return 'sent'; });
          beacon['armAggregateTimer'](42, { lastSentAt: new Date().toISOString(), cadenceMs: 300_000, pending: [] });
        } else {
          await beacon['suppress'](c, 'daily-spend-cap');
          expect(beacon.nextFireAt?.()).toBe(Date.now());
          beacon.stopFor(c.id);
          expect(beacon.nextFireAt()).toBeNull();
          await beacon['suppress'](c, 'daily-spend-cap');
          vi.spyOn(tracker, 'mutate').mockImplementation(async () => { await held; return c; });
        }
      }
      const decision = () => evaluateSleep({
        now: Date.now(), runningSessions: 0, lastActivityAt: Date.now() - 1_800_000, lastInboundAt: null,
        leaseActive: false, holdsLease: false, inflightWork: false, nextScheduledJobAt: beacon.nextFireAt?.(),
      }, DEFAULT_SLEEP_THRESHOLDS).decision;
      expect(beacon.nextFireAt?.()).toBe(kind === 'daily cap retry' ? Date.now() : Date.now() + 300_000);
      expect(decision()).toBe(kind === 'daily cap retry' ? 'keep-awake' : 'would-sleep');
      await vi.advanceTimersByTimeAsync(kind === 'daily cap retry' ? 3_600_000 : 300_000);
      const now = Date.now();
      expect(beacon.getScheduledIds()).toEqual([]);
      expect(beacon.nextFireAt?.()).toBe(now);
      expect(decision()).toBe('keep-awake');
      release();
      await vi.advanceTimersByTimeAsync(0);
      expect(beacon.nextFireAt()).toBe(kind === 'daily cap retry' ? now + 1000 : null);
      beacon.stopFor(c.id);
      expect(decision()).toBe('would-sleep');
    } finally {
      release();
      beacon.stop();
      vi.useRealTimers();
    }
  });

  it('reports only armed heartbeat deadlines and drops them on pause, firing and stop', async () => {
    const { beacon, tracker } = timedBeacon();
    vi.useFakeTimers();
    try {
      expect(beacon.nextFireAt?.()).toBeNull();
      beacon.start();
      const c = tracker.record({
        type: 'one-time-action', userRequest: 'check progress', agentResponse: 'will check',
        topicId: 42, beaconEnabled: true, cadenceMs: 300_000, nextUpdateDueAt: '2001-01-01T00:00:00Z',
      });
      expect(beacon.nextFireAt()).toBe(Date.now() + 300_000);
      beacon.stopFor(c.id);
      beacon.schedule({ ...c, beaconPaused: true });
      expect(beacon.nextFireAt()).toBeNull();
      beacon.schedule(c);
      vi.spyOn(beacon, 'fire').mockResolvedValue(undefined);
      await vi.advanceTimersByTimeAsync(300_000);
      expect(beacon.fire).toHaveBeenCalledWith(c.id);
      expect(beacon.nextFireAt()).toBeNull();
      beacon.schedule(c);
      expect(beacon.nextFireAt()).toBe(Date.now() + 1000);
      beacon.stop();
      expect(beacon.nextFireAt()).toBeNull();
    } finally {
      beacon.stop();
      vi.useRealTimers();
    }
  });

  it('B1: suppresses the heartbeat entirely when the tmux snapshot is unchanged (default)', async () => {
    const tracker = baseTracker(dir);
    const sent: Array<{ topicId: number; text: string }> = [];
    const queue = new LlmQueue({ maxDailyCents: 100 });
    const spy = vi.fn(async () => 'LLM-RESULT');

    const beacon = new PromiseBeacon({
      userOutputEnabled: true,
      stateDir: dir,
      commitmentTracker: tracker,
      llmQueue: queue,
      proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => 'static output\nline two',
      getSessionForTopic: () => 'sess-1',
      isSessionAlive: () => true,
      sendMessage: async (topicId, text) => { sent.push({ topicId, text }); },
      generateStatusLine: spy,
      // suppressUnchangedHeartbeats defaults to true — no explicit config.
    });
    beacon.start();

    const c = tracker.record({
      type: 'one-time-action', userRequest: 'ship x', agentResponse: 'will ship',
      topicId: 42, beaconEnabled: true, cadenceMs: 60_000, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });

    // Fire twice — first fire is genuine new output (no prior hash) → real LLM
    // line; second fire's snapshot is identical → unchanged → SUPPRESSED (B1).
    await beacon.fire(c.id);
    await beacon.fire(c.id);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(sent.length).toBe(1); // only the first, genuine-output heartbeat
    expect(sent[0].text).toContain('LLM-RESULT');
    beacon.stop();
  });

  it('B1 rollback: suppressUnchangedHeartbeats:false restores the legacy templated heartbeat', async () => {
    const tracker = baseTracker(dir);
    const sent: Array<{ topicId: number; text: string }> = [];
    const queue = new LlmQueue({ maxDailyCents: 100 });
    const spy = vi.fn(async () => 'LLM-RESULT');

    const beacon = new PromiseBeacon({
      userOutputEnabled: true,
      stateDir: dir,
      commitmentTracker: tracker,
      llmQueue: queue,
      proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => 'static output\nline two',
      getSessionForTopic: () => 'sess-1',
      isSessionAlive: () => true,
      sendMessage: async (topicId, text) => { sent.push({ topicId, text }); },
      generateStatusLine: spy,
      suppressUnchangedHeartbeats: false,
      // Isolate the B1 rollback surface from the independent topic-aggregation
      // cadence (covered in PromiseBeacon-aggregation.test.ts).
      aggregateByTopic: false,
    });
    beacon.start();

    const c = tracker.record({
      type: 'one-time-action', userRequest: 'ship x', agentResponse: 'will ship',
      topicId: 42, beaconEnabled: true, cadenceMs: 60_000, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });

    await beacon.fire(c.id);
    await beacon.fire(c.id);

    expect(sent.length).toBe(2);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(sent[1].text).toMatch(/still (on it|working)|no (new|fresh) output|terminal quiet|snapshot unchanged|no visible change/i);
    beacon.stop();
  });

  it('transitions to violated when sessionEpoch mismatches the live session', async () => {
    const tracker = baseTracker(dir);
    const sent: Array<{ text: string }> = [];
    const beacon = new PromiseBeacon({
      userOutputEnabled: true,
      stateDir: dir,
      commitmentTracker: tracker,
      llmQueue: new LlmQueue({ maxDailyCents: 100 }),
      proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => 'x',
      getSessionForTopic: () => 'sess-1',
      isSessionAlive: () => true,
      getSessionEpoch: () => 'NEW-EPOCH',
      sendMessage: async (_topicId, text) => { sent.push({ text }); },
    });
    beacon.start();

    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 10, beaconEnabled: true, cadenceMs: 60_000,
      nextUpdateDueAt: '2099-01-01T00:00:00Z', sessionEpoch: 'OLD-EPOCH',
    });
    await beacon.fire(c.id);

    const after = tracker.getAll().find(x => x.id === c.id)!;
    expect(after.status).toBe('violated');
    expect(after.resolution).toBe('session-lost');
    expect(sent[0].text).toMatch(/session-lost|violated/);
    beacon.stop();
  });

  it('suppresses during quiet hours without violating the commitment', async () => {
    const tracker = baseTracker(dir);
    const sent: string[] = [];
    // Set clock to 23:00 local (inside default 22:00-08:00 window).
    const frozen = new Date();
    frozen.setHours(23, 0, 0, 0);

    const beacon = new PromiseBeacon({
      userOutputEnabled: true,
      stateDir: dir,
      commitmentTracker: tracker,
      llmQueue: new LlmQueue({ maxDailyCents: 100 }),
      proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => 'x',
      getSessionForTopic: () => 'sess-1',
      isSessionAlive: () => true,
      sendMessage: async (_topicId, text) => { sent.push(text); },
      quietHours: { start: '22:00', end: '08:00' },
      now: () => frozen.getTime(),
    });
    beacon.start();

    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 11, beaconEnabled: true, cadenceMs: 60_000, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    await beacon.fire(c.id);

    expect(sent.length).toBe(0);
    const after = tracker.getAll().find(x => x.id === c.id)!;
    expect(after.status).toBe('pending');
    expect(after.beaconSuppressed).toBe(true);
    expect(after.beaconSuppressionReason).toBe('quiet-hours');
    beacon.stop();
  });

  it('suppresses (not violates) when the daily LLM spend cap is already hit', async () => {
    const tracker = baseTracker(dir);
    const queue = new LlmQueue({ maxDailyCents: 5 });
    // Exhaust the cap.
    await queue.enqueue('interactive', async () => 'x', 5);

    const sent: string[] = [];
    const beacon = new PromiseBeacon({
      userOutputEnabled: true,
      stateDir: dir,
      commitmentTracker: tracker,
      llmQueue: queue,
      proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => 'x',
      getSessionForTopic: () => 'sess-1',
      isSessionAlive: () => true,
      sendMessage: async (_topicId, text) => { sent.push(text); },
      maxDailyLlmSpendCents: 5,
    });
    beacon.start();

    const c = tracker.record({
      type: 'one-time-action', userRequest: 'x', agentResponse: 'y',
      topicId: 12, beaconEnabled: true, cadenceMs: 60_000, nextUpdateDueAt: '2099-01-01T00:00:00Z',
    });
    await beacon.fire(c.id);

    expect(sent.length).toBe(0);
    const after = tracker.getAll().find(x => x.id === c.id)!;
    expect(after.beaconSuppressed).toBe(true);
    expect(after.beaconSuppressionReason).toBe('daily-spend-cap');
    expect(after.status).toBe('pending');
    beacon.stop();
  });
});
