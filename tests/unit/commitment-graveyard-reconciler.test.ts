import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

import { PromiseBeacon } from '../../src/monitoring/PromiseBeacon.js';
import { LlmQueue } from '../../src/monitoring/LlmQueue.js';
import { ProxyCoordinator } from '../../src/monitoring/ProxyCoordinator.js';

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-recon-'));
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({}, null, 2));
  return { dir, cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/commitment-graveyard-reconciler.test.ts' }) };
}

const base = { type: 'one-time-action' as const };

describe('replacement references', () => {
  let cleanup: () => void;
  let t: CommitmentTracker;
  let dir: string;
  beforeEach(() => {
    const state = tmp();
    dir = state.dir;
    cleanup = state.cleanup;
    t = new CommitmentTracker({ stateDir: state.dir, liveConfig: new LiveConfig(state.dir) });
  });
  afterEach(() => cleanup());

  it('leaves the original open after a sweep with an old enabled setting', async () => {
    const next = t.record({ ...base, userRequest: 'Check the clay', agentResponse: 'Inspect the sample' });
    const original = t.record({ ...base, userRequest: 'Check the glaze', agentResponse: 'Inspect the finish', supersededBy: next.id });
    t.deliver(next.id);
    const legacy = { agentOwnedFollowthrough: () => ({ enabled: true, dryRun: false }) };
    const beacon = new PromiseBeacon({
      ...legacy, stateDir: dir, commitmentTracker: t,
      llmQueue: new LlmQueue({ maxDailyCents: 100 }), proxyCoordinator: new ProxyCoordinator(),
      getSessionForTopic: () => null, isSessionAlive: () => false, captureSessionOutput: () => '',
      sendMessage: async () => {},
    });
    vi.useFakeTimers();
    try {
      beacon.start();
      await vi.advanceTimersByTimeAsync(3600_000);
      expect(t.get(original.id)).toMatchObject({ status: 'pending', supersededBy: next.id });
    } finally {
      beacon.stop();
      vi.useRealTimers();
    }
  });
});
