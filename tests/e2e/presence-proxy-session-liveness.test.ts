/**
 * E2E tests — PresenceProxy session liveness (split from presence-proxy.test.ts)
 *
 * The three cases where the watched session reads dead. Each waits out the
 * proxy's real 5 s liveness re-check (src/monitoring/PresenceProxy.ts, not
 * scaled by __dev_timerMultiplier), so they hold about half of the original
 * file's wall time; a separate file lets the e2e lane run them in another part.
 * Cases and helpers are copied unchanged.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  PresenceProxy,
  type PresenceProxyConfig,
  type ProxyMetadata,
} from '../../src/monitoring/PresenceProxy.js';
import type { MessageLoggedEvent } from '../../src/messaging/shared/MessagingEventBus.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { waitDeadlineMs } from '../helpers/loadScale.js';

// ── Helpers ─────────────────────────────────────────────────────────────

function createTempDir(): { dir: string; cleanup: () => void } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'presence-proxy-test-'));
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'presence-proxy'), { recursive: true });
  return {
    dir,
    cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/presence-proxy.test.ts:41' }),
  };
}

interface MockDeps {
  sentMessages: Array<{ topicId: number; text: string; metadata?: ProxyMetadata }>;
  capturedOutput: string;
  aliveSessions: Set<string>;
  topicSessionMap: Map<number, string>;
  processes: Array<{ pid: number; command: string }>;
  llmResponses: string[];
  llmCallCount: number;
  triageCalls: Array<{ topicId: number; sessionName: string }>;
}

function createMockConfig(tmpDir: string, deps: MockDeps, overrides?: Partial<PresenceProxyConfig>): PresenceProxyConfig {
  return {
    stateDir: path.join(tmpDir, '.instar'),
    intelligence: {
      evaluate: async (prompt: string) => {
        deps.llmCallCount++;
        const response = deps.llmResponses.shift() ?? 'The agent is currently working on something.';
        return response;
      },
    },
    agentName: 'TestAgent',
    captureSessionOutput: (_name: string, _lines?: number) => deps.capturedOutput,
    getSessionForTopic: (topicId: number) => deps.topicSessionMap.get(topicId) ?? null,
    isSessionAlive: (name: string) => deps.aliveSessions.has(name),
    sendMessage: async (topicId: number, text: string, metadata?: ProxyMetadata) => {
      deps.sentMessages.push({ topicId, text, metadata });
    },
    getAuthorizedUserIds: () => [123456],
    getProcessTree: () => deps.processes,
    triggerManualTriage: async (topicId: number, sessionName: string) => {
      deps.triageCalls.push({ topicId, sessionName });
    },

    // Use accelerated timers for testing
    __dev_timerMultiplier: 0.01, // 100x faster
    ...overrides,
  };
}

function createMockDeps(): MockDeps {
  return {
    sentMessages: [],
    capturedOutput: 'Reading file src/monitoring/PresenceProxy.ts\nWriting code...\nTool: Edit',
    aliveSessions: new Set(['test-session']),
    topicSessionMap: new Map([[100, 'test-session']]),
    processes: [{ pid: 1234, command: 'node /usr/bin/claude' }],
    llmResponses: [],
    llmCallCount: 0,
    triageCalls: [],
  };
}

function makeUserMessage(topicId: number, text: string): MessageLoggedEvent {
  return {
    messageId: Date.now(),
    channelId: String(topicId),
    text,
    fromUser: true,
    timestamp: new Date().toISOString(),
    sessionName: 'test-session',
  };
}

async function waitFor(
  fn: () => boolean,
  { timeoutMs = 5000, intervalMs = 50 } = {},
): Promise<void> {
  // Stretched by the shared load scale (never shorter than asked): under a busy
  // full run a tier that WOULD fire missed a fixed 10 s deadline.
  const deadlineMs = waitDeadlineMs(timeoutMs);
  const start = Date.now();
  while (!fn()) {
    if (Date.now() - start > deadlineMs) {
      throw new Error(`waitFor timed out after ${deadlineMs}ms (asked ${timeoutMs}ms)`);
    }
    await new Promise(r => setTimeout(r, intervalMs));
  }
}

// ── Tests ───────────────────────────────────────────────────────────────

describe('PresenceProxy E2E', () => {
  let tmpDir: string;
  let cleanup: () => void;
  let proxy: PresenceProxy;
  let deps: MockDeps;

  beforeEach(() => {
    const tmp = createTempDir();
    tmpDir = tmp.dir;
    cleanup = tmp.cleanup;
    deps = createMockDeps();
  });

  afterEach(() => {
    proxy?.stop();
    cleanup();
  });

  describe('Tier 3 — Stall Assessment', () => {
    it('leaves dead-session recovery and notices to SessionMonitor', { timeout: 30000 }, async () => {
      deps.llmResponses = ['Reading.', 'Progress.'];
      deps.aliveSessions.clear(); // Session is dead
      deps.processes = [];
      proxy = new PresenceProxy(createMockConfig(tmpDir, deps));
      proxy.start();

      proxy.onMessageLogged(makeUserMessage(100, 'test'));

      // PresenceProxy yields the dead conversation to SessionMonitor for recovery.
      await waitFor(() => !proxy.getActiveTopics().includes(100), { timeoutMs: 25000 });
      expect(deps.sentMessages.some(m => m.text.includes('stopped'))).toBe(false);
    });

    it('recovers from transient isSessionAlive false negative', async () => {
      // Simulate a session that briefly appears dead then comes back alive.
      // The retry logic should catch this and NOT declare the session dead.
      deps.llmResponses = ['Analyzing the request.'];
      let callCount = 0;
      const config = createMockConfig(tmpDir, deps);
      const originalIsAlive = config.isSessionAlive;
      config.isSessionAlive = (name: string) => {
        callCount++;
        // First call returns false (transient), subsequent calls return true
        if (callCount === 1) return false;
        return originalIsAlive(name);
      };

      proxy = new PresenceProxy(config);
      proxy.start();

      proxy.onMessageLogged(makeUserMessage(100, 'test'));

      // Should eventually send a tier 1 message (not a "stopped" message)
      await waitFor(() => deps.sentMessages.length >= 1, { timeoutMs: 15000 });

      const deadMsg = deps.sentMessages.find(m => m.text.includes('stopped'));
      expect(deadMsg).toBeUndefined(); // Should NOT have declared dead

      const tier1Msg = deps.sentMessages.find(m => m.metadata?.tier === 1);
      expect(tier1Msg).toBeDefined(); // Should have proceeded with tier 1
    });

    it('does not announce a stopped or finished session after a Tier 1 update', { timeout: 30000 }, async () => {
      // Session is alive for tier 1 but dies before tier 3.
      // Should get a "Session finished" summary, not "appears to have stopped."
      deps.llmResponses = ['Running CI checks.', 'The session completed its CI checks and exited normally.'];
      let tier1Fired = false;
      const config = createMockConfig(tmpDir, deps);
      const originalIsAlive = config.isSessionAlive;
      config.isSessionAlive = (name: string) => {
        if (tier1Fired) return false; // Die after tier 1
        return originalIsAlive(name);
      };

      proxy = new PresenceProxy(config);
      proxy.start();

      proxy.onMessageLogged(makeUserMessage(100, 'test'));

      // Wait for tier 1 to fire
      await waitFor(() => deps.sentMessages.length >= 1, { timeoutMs: 5000 });
      tier1Fired = true; // Now the session "dies"

      // The later death is handed to SessionMonitor; Tier 1 already gave status.
      await waitFor(() => !proxy.getActiveTopics().includes(100), { timeoutMs: 25000 });
      expect(deps.sentMessages.some(m => m.text.includes('stopped'))).toBe(false);
      expect(deps.sentMessages.some(m => m.text.includes('Session finished'))).toBe(false);
    });
  });
});
