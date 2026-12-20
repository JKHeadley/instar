/**
 * A "session is not alive" reading gets one recheck before anything acts on it.
 * Production waits 5 s; only __dev_timerMultiplier (tests) shortens it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PresenceProxy, type PresenceProxyConfig } from '../../src/monitoring/PresenceProxy.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('PresenceProxy liveness recheck delay', () => {
  let dir: string;
  let proxy: PresenceProxy | undefined;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'presence-recheck-'));
    vi.useFakeTimers();
  });

  afterEach(() => {
    proxy?.stop();
    proxy = undefined;
    vi.useRealTimers();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/presence-proxy-recheck-delay.test.ts:cleanup' });
  });

  /** Times, from the user's message, at which the proxy read the session as dead. */
  async function livenessReads(timerMultiplier: number | undefined, runForMs: number): Promise<number[]> {
    const start = Date.now();
    const reads: number[] = [];
    const config: PresenceProxyConfig = {
      stateDir: dir,
      intelligence: { evaluate: async () => 'Working.' },
      agentName: 'TestAgent',
      captureSessionOutput: () => 'Reading a file',
      getSessionForTopic: () => 'test-session',
      isSessionAlive: () => { reads.push(Date.now() - start); return false; },
      sendMessage: async () => {},
      getAuthorizedUserIds: () => [123456],
      getProcessTree: () => [],
      ...(timerMultiplier === undefined ? {} : { __dev_timerMultiplier: timerMultiplier }),
    };
    proxy = new PresenceProxy(config);
    proxy.start();
    proxy.onMessageLogged({
      messageId: 1, channelId: '100', text: 'test', fromUser: true,
      timestamp: new Date(start).toISOString(), sessionName: 'test-session',
    });
    await vi.advanceTimersByTimeAsync(runForMs);
    return reads;
  }

  it('waits the full 5 seconds in production', async () => {
    // Tier 1 is due at 20 s, so the recheck is due at 25 s and not a moment earlier.
    const reads = await livenessReads(undefined, 24_999);
    expect(reads).toEqual([20_000]);
    await vi.advanceTimersByTimeAsync(1);
    expect(reads.slice(0, 2)).toEqual([20_000, 25_000]);
  });

  it('follows the test multiplier like the tier marks', async () => {
    expect((await livenessReads(0.01, 250)).slice(0, 2)).toEqual([200, 250]);
  });
});
