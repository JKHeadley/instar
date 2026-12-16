/**
 * A machine that may not speak for a commitment's topic re-checks at the standby wait, not every second.
 *
 * Why: a non-speaker never sends a heartbeat, so lastHeartbeatAt never advances and schedule()'s due time stays
 * in the past. Re-arming with the default 1 s floor re-checked (and logged) such commitments every second,
 * forever: a standby machine logged about 14 silent decisions a second for one topic on 15 Dec 2026. The standby
 * wait is the commitment's cadence capped at STANDBY_RECHECK_CAP_MS (60 s).
 *
 * Covers, on a fake clock: a silent verdict, a deferred verdict, the legacy static owner gate, a takeover at the
 * next re-check that sends exactly once.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CommitmentTracker, type Commitment } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { PromiseBeacon, STANDBY_RECHECK_CAP_MS } from '../../src/monitoring/PromiseBeacon.js';
import type { SpeakerElection, SpeakerVerdict } from '../../src/monitoring/SpeakerElection.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const OP = 'tests/unit/promise-beacon-standby-recheck.test.ts';
const CADENCE = 20 * 60_000;

describe('PromiseBeacon standby re-check (non-speaker re-arm)', () => {
  let dir: string;
  let tracker: CommitmentTracker;
  let sent: Array<{ topicId: number; text: string }>;
  let verdict: SpeakerVerdict;
  let decide: ReturnType<typeof vi.fn>;
  let beacon: PromiseBeacon | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beacon-standby-'));
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'config.json'), '{}');
    tracker = new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir) });
    sent = [];
    verdict = { speak: false, defer: false, reason: 'owner-other' } as SpeakerVerdict;
    decide = vi.fn(() => verdict);
  });

  afterEach(() => {
    beacon?.stop();
    beacon = undefined;
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: OP });
  });

  function makeBeacon(withElection: boolean): PromiseBeacon {
    const b = new PromiseBeacon({
      userOutputEnabled: true,
      stateDir: dir,
      commitmentTracker: tracker,
      llmQueue: new LlmQueue({ maxDailyCents: 100 }),
      proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => 'new output',
      getSessionForTopic: () => 'sess-1',
      isSessionAlive: () => true,
      sendMessage: async (topicId, text) => { sent.push({ topicId, text }); },
      generateStatusLine: async () => 'STATUS',
      aggregateByTopic: false,
      currentMachineId: 'm_self',
      ...(withElection ? { speakerElection: { decide } as unknown as SpeakerElection } : {}),
    });
    b.start();
    return b;
  }

  /** A pending commitment whose next heartbeat is already overdue (created two cadences ago). */
  function overdueCommitment(over: { cadenceMs?: number; ownerMachineId?: string } = {}): Commitment {
    const c = tracker.record({
      type: 'one-time-action', userRequest: 'ship x', agentResponse: 'will ship',
      topicId: 4242, beaconEnabled: true, cadenceMs: over.cadenceMs ?? CADENCE,
      nextUpdateDueAt: '2099-01-01T00:00:00Z',
      ...(over.ownerMachineId ? { ownerMachineId: over.ownerMachineId } : {}),
    });
    vi.setSystemTime(Date.now() + 2 * (over.cadenceMs ?? CADENCE));
    return c;
  }

  it('the cap is 60 s', () => {
    expect(STANDBY_RECHECK_CAP_MS).toBe(60_000);
  });

  it('a silent verdict re-checks after 60 s, not every second', async () => {
    beacon = makeBeacon(true);
    const c = overdueCommitment();
    await beacon.fire(c.id);
    expect(decide).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(STANDBY_RECHECK_CAP_MS - 1_000);
    expect(decide).toHaveBeenCalledTimes(1); // the old 1 s floor would have asked 59 more times
    await vi.advanceTimersByTimeAsync(1_000);
    expect(decide).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(decide).toHaveBeenCalledTimes(12); // one ask a minute, not 600
    expect(sent).toHaveLength(0);
  });

  it('a deferred verdict waits the same standby interval', async () => {
    verdict = { speak: false, defer: true, reason: 'lease-unstable-defer' };
    beacon = makeBeacon(true);
    const c = overdueCommitment();
    await beacon.fire(c.id);
    await vi.advanceTimersByTimeAsync(STANDBY_RECHECK_CAP_MS - 1_000);
    expect(decide).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(decide).toHaveBeenCalledTimes(2);
  });

  it('the legacy static owner gate (no election) also waits the standby interval', async () => {
    beacon = makeBeacon(false);
    const c = overdueCommitment({ ownerMachineId: 'm_other' });
    const fire = vi.spyOn(beacon, 'fire');
    await beacon.fire(c.id);
    expect(fire).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(STANDBY_RECHECK_CAP_MS - 1_000);
    expect(fire).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(fire).toHaveBeenCalledTimes(2);
    expect(sent).toHaveLength(0);
  });

  it('takes over at the next re-check once it may speak, and sends exactly once', async () => {
    beacon = makeBeacon(true);
    const c = overdueCommitment();
    await beacon.fire(c.id);
    expect(sent).toHaveLength(0);

    verdict = { speak: true, defer: false, reason: 'owner-self' } as SpeakerVerdict;
    await vi.advanceTimersByTimeAsync(STANDBY_RECHECK_CAP_MS);
    expect(sent).toHaveLength(1);

    // The heartbeat moved lastHeartbeatAt, so the next one waits a full cadence: no double send.
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(sent).toHaveLength(1);
  });
});
