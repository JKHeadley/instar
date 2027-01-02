import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { PromiseBeacon } from '../../src/monitoring/PromiseBeacon.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function tmpState() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beacon-extgov-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({}, null, 2));
  return { dir, cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/promise-beacon-external-block-governor.test.ts' }) };
}

describe('External waits', () => {
  const hour = 3600_000;
  let cleanup: () => void;
  let tracker: CommitmentTracker;
  let clock: number;
  let accept: boolean;
  let beacon: PromiseBeacon;
  let briefs: string[];
  let visible: string[];

  beforeEach(() => {
    const state = tmpState();
    cleanup = state.cleanup;
    tracker = new CommitmentTracker({ stateDir: state.dir, liveConfig: new LiveConfig(state.dir), originMachineId: 'north' });
    clock = Date.now();
    accept = true;
    briefs = [];
    visible = [];
    tracker.handOffExternalWait = async (_row, brief) => {
      briefs.push(brief);
      return accept ? 'submitted' : false;
    };
    beacon = new PromiseBeacon({
      userOutputEnabled: true, stateDir: state.dir, commitmentTracker: tracker,
      llmQueue: new LlmQueue({ maxDailyCents: 100 }), proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => '', getSessionForTopic: () => null, isSessionAlive: () => false,
      sendMessage: async (_topic, line) => { visible.push(line); },
      raiseAttention: (_id, line) => { visible.push(line); },
      waitMachineId: () => 'north', now: () => clock,
    });
  });
  afterEach(() => cleanup());

  const wait = () => tracker.record({
    userRequest: 'private question', agentResponse: 'Inspect the ``` kiln', type: 'one-time-action',
    owner: 'agent', blockedOn: 'external', topicId: 7,
  });

  it('hands off once per rolling day without telling a person', async () => {
    const c = wait();
    clock = Date.parse(c.createdAt) + 23 * hour;
    await beacon.sweepExternalBlocks();
    expect(briefs).toEqual([]);
    clock += 2 * hour;
    await Promise.all([beacon.sweepExternalBlocks(), beacon.sweepExternalBlocks()]);
    expect(briefs).toHaveLength(1);
    expect(briefs[0]).toContain(c.createdAt);
    expect(briefs[0]).toContain(`POST /commitments/${c.id}/probe`);
    expect(briefs[0]).toContain('kiln');
    expect(briefs[0]).not.toContain('private question');
    expect(briefs[0].split('```')).toHaveLength(3);
    expect(tracker.get(c.id)?.lastProbe).toBeUndefined();
    clock += 24 * hour - 1;
    await beacon.sweepExternalBlocks();
    expect(briefs).toHaveLength(1);
    clock++;
    await beacon.sweepExternalBlocks();
    expect(briefs).toHaveLength(2);
    expect(visible).toEqual([]);
    expect(tracker.get(c.id)?.status).toBe('pending');
  });

  it('retries a refused handoff next hour without writing a receipt', async () => {
    const c = wait();
    clock += 25 * hour;
    accept = false;
    await beacon.sweepExternalBlocks();
    expect(tracker.get(c.id)).toEqual(c);
    accept = true;
    clock += hour;
    await beacon.sweepExternalBlocks();
    expect(briefs).toHaveLength(2);
    expect(tracker.get(c.id)?.externalWaitHandedAt).toBe(new Date(clock).toISOString());
  });

  it('respects a new probe even on a wait older than two weeks', async () => {
    const c = wait();
    await tracker.mutate(c.id, row => ({ ...row, createdAt: new Date(clock - 16 * 24 * hour).toISOString() }));
    const checked = tracker.recordProbe(c.id, { checked: 'kiln display', readinessSignal: 'cooling' })!;
    clock = Date.parse(checked.lastProbe!.at) + 23 * hour;
    await beacon.sweepExternalBlocks();
    expect(briefs).toEqual([]);
    clock += 2 * hour;
    await beacon.sweepExternalBlocks();
    expect(briefs).toHaveLength(1);
    expect(briefs[0]).toContain(checked.lastProbe!.at);
  });

  it('returns only pending external waits belonging to this machine regardless of leadership', async () => {
    const c = wait();
    tracker.transitionState(wait().id, { owner: 'user' });
    tracker.transitionState(wait().id, { blockedOn: 'none' });
    tracker.deliver(wait().id);
    clock += 25 * hour;
    await tracker.mutate(c.id, row => ({ ...row, ownerMachineId: undefined }));
    await tracker.mutate(wait().id, row => ({ ...row, ownerMachineId: 'south' }));
    await beacon.sweepExternalBlocks();
    expect(briefs).toHaveLength(1);
    expect(briefs[0]).toContain(c.id);
  });
});
