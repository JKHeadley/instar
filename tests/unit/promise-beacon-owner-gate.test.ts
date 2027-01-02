import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CommitmentTracker, type Commitment } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';
import { PromiseBeacon } from '../../src/monitoring/PromiseBeacon.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function tmpState() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beacon-owner-gate-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({}, null, 2));
  return {
    dir,
    cleanup: () =>
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/promise-beacon-owner-gate.test.ts' }),
  };
}

function commitment(over: Partial<Commitment>): Commitment {
  return {
    id: 'CMT-001',
    userRequest: 'do x',
    agentResponse: 'on it',
    type: 'one-time-action',
    status: 'pending',
    createdAt: new Date().toISOString(),
    verificationCount: 0,
    violationCount: 0,
    topicId: 42,
    owner: 'agent',
    blockedOn: 'none',
    ...over,
  } as Commitment;
}

describe('PromiseBeacon with output enabled', () => {
  let dir: string;
  let cleanup: () => void;
  let sent: Array<{ topicId: number; text: string }>;
  let attention: Array<{ id: string; detail: string }>;
  let beacon: PromiseBeacon;

  beforeEach(() => {
    ({ dir, cleanup } = tmpState());
    sent = [];
    attention = [];
    const retired = { agentOwnedFollowthrough: () => ({ enabled: true, dryRun: false }) };
    beacon = new PromiseBeacon({
      ...retired,
      userOutputEnabled: true,
      stateDir: dir,
      commitmentTracker: new CommitmentTracker({ stateDir: dir, liveConfig: new LiveConfig(dir) }),
      llmQueue: new LlmQueue({ maxDailyCents: 100 }),
      proxyCoordinator: new ProxyCoordinator(),
      captureSessionOutput: () => '',
      getSessionForTopic: () => 'sess-1',
      isSessionAlive: () => true,
      sendMessage: async (topicId, text) => { sent.push({ topicId, text }); },
      raiseAttention: (id, detail) => { attention.push({ id, detail }); },
    });
  });
  afterEach(() => cleanup());

  const emit = (c: Commitment, kind: 'heartbeat' | 'closeOut' | 'rung2' | 'terminal') =>
    (beacon as unknown as { emitUserSend: (c: Commitment, t: string, k: string) => Promise<void> })
      .emitUserSend(c, 'msg', kind);

  it('honors enabled output for both owners even with the retired switch set', async () => {
    for (const owner of ['agent', 'user'] as const) {
      for (const kind of ['heartbeat', 'closeOut', 'rung2', 'terminal'] as const) {
        await emit(commitment({ owner }), kind);
      }
    }
    expect(sent).toHaveLength(8);
    expect(attention).toEqual([]);
  });

  it('skips an unaddressed failure without redirecting it to a person', async () => {
    await emit(commitment({ topicId: undefined }), 'terminal');
    expect(sent).toEqual([]);
    expect(attention).toEqual([]);
  });
});
