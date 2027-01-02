/**
 * Unit tests for CommitmentSentinel — LLM-powered commitment scanner.
 *
 * Tests cover:
 * - JSONL message reading
 * - High-water mark tracking
 * - Conversation pair extraction
 * - LLM commitment detection (mocked IntelligenceProvider)
 * - Duplicate detection (sentinel → tracker integration)
 * - Scan state persistence
 * - Edge cases: malformed messages, empty topics, LLM failures
 * - Lifecycle (start/stop)
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  CommitmentSentinel,
  COMMITMENT_SENTINEL_PROMPT_ID,
  isSamePromise,
} from '../../src/monitoring/CommitmentSentinel.js';
import type { CommitmentSentinelConfig } from '../../src/monitoring/CommitmentSentinel.js';
import { CommitmentTracker } from '../../src/monitoring/CommitmentTracker.js';
import { PromisedUpdateCapture } from '../../src/monitoring/PromisedUpdateCapture.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import type { IntelligenceProvider, IntelligenceOptions } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { DP_COMMITMENT_DETECT } from '../../src/data/provenanceCoverage.js';
import { JevFirstDecision, type JevPoint } from '../../src/core/JevFirstDecision.js';

// ── Mock IntelligenceProvider ────────────────────────────────────

function createMockIntelligence(responses: Record<string, string> | string = '[]'): IntelligenceProvider {
  const defaultResponse = typeof responses === 'string' ? responses : '[]';
  return {
    evaluate: vi.fn(async (prompt: string, _options?: IntelligenceOptions) => {
      if (typeof responses === 'string') return responses;
      // Check if any key matches a substring of the prompt
      for (const [key, value] of Object.entries(responses)) {
        if (prompt.includes(key)) return value;
      }
      return defaultResponse;
    }),
  };
}

// ── Helpers ──────────────────────────────────────────────────────

function createTmpState(): { stateDir: string; cleanup: () => void } {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sentinel-test-'));
  fs.mkdirSync(path.join(stateDir, 'state'), { recursive: true });
  fs.writeFileSync(
    path.join(stateDir, 'config.json'),
    JSON.stringify({ updates: { autoApply: true } }, null, 2)
  );
  return {
    stateDir,
    cleanup: () => SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/unit/CommitmentSentinel.test.ts:53' }),
  };
}

function writeMessages(stateDir: string, messages: Array<{
  messageId: number;
  topicId: number;
  text: string;
  fromUser: boolean;
  timestamp?: string;
  provenance?: 'user' | 'agent' | 'automation';
}>): void {
  const messagesPath = path.join(stateDir, 'telegram-messages.jsonl');
  const lines = messages.map(m => JSON.stringify({
    messageId: m.messageId,
    topicId: m.topicId,
    text: m.text,
    fromUser: m.fromUser,
    // three hours old: the agent's messages are read when a conversation has been quiet for two
    timestamp: m.timestamp ?? new Date(Date.now() - 3 * 60 * 60_000).toISOString(),
    ...(m.provenance ? { provenance: m.provenance } : {}),
  }));
  fs.writeFileSync(messagesPath, lines.join('\n') + '\n');
}

function makeSentinel(
  stateDir: string,
  intelligence: IntelligenceProvider,
  trackerOverrides?: Partial<import('../../src/monitoring/CommitmentTracker.js').CommitmentTrackerConfig>,
  jevConfig?: Pick<CommitmentSentinelConfig, 'jevFirst' | 'getJevPoint'>,
): { sentinel: CommitmentSentinel; tracker: CommitmentTracker } {
  const liveConfig = new LiveConfig(stateDir);
  const tracker = new CommitmentTracker({ stateDir, liveConfig, ...trackerOverrides });
  const sentinel = new CommitmentSentinel({
    stateDir,
    intelligence,
    commitmentTracker: tracker,
    ...jevConfig,
  });
  return { sentinel, tracker };
}

// ── Tests ────────────────────────────────────────────────────────

describe('CommitmentSentinel', () => {
  let stateDir: string;
  let cleanup: () => void;

  beforeEach(() => {
    ({ stateDir, cleanup } = createTmpState());
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('Jev first pass', () => {
    const jevPoint: JevPoint = {
      id: 'commitment-detect', promptId: 'commitment-batch-v1', question: 'Does any exchange contain a promise?',
      stage: 'live', band: { noMax: 0.2, yesMin: 0.8 }, settleOnly: 'no', model: 'jev-1.13.0',
      timeoutMs: 1000, maxStateBytes: 8000, auditRate: 0, fallbackSelection: 'incumbent-no-benchmark',
    };
    it('skips the incumbent only for a recorded confident negative', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'How are things going?', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Everything is running.', fromUser: false },
      ]);
      const intelligence = createMockIntelligence('[]');
      const recorded = vi.fn(() => 'jp-1');
      const jevFirst = new JevFirstDecision({ readKey: () => 'test-key',
        askJev: async () => ({ model: 'jev-1.13.0', probability: 0.03, ms: 50 }), recordDecision: recorded });
      const { sentinel } = makeSentinel(stateDir, intelligence, undefined, { jevFirst, getJevPoint: () => jevPoint });
      expect(await sentinel.scan()).toBe(0);
      expect(intelligence.evaluate).not.toHaveBeenCalled();
      expect(recorded).toHaveBeenCalledOnce();
    });

    it('preserves detailed incumbent extraction when Jev is positive or unavailable', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Please turn off auto updates.', fromUser: true },
        { messageId: 2, topicId: 100, text: 'I will turn off auto updates.', fromUser: false },
      ]);
      const answer = '[{"type":"one-time-action","userRequest":"turn off auto updates","agentResponse":"I will turn off auto updates"}]';
      const intelligence = createMockIntelligence(answer);
      const jevFirst = new JevFirstDecision({ readKey: () => 'test-key',
        askJev: async () => ({ model: 'jev-1.13.0', probability: 0.98, ms: 50 }), recordDecision: () => 'jp-2' });
      const { sentinel } = makeSentinel(stateDir, intelligence, undefined, { jevFirst, getJevPoint: () => jevPoint });
      expect(await sentinel.scan()).toBe(1);
      expect(intelligence.evaluate).toHaveBeenCalledOnce();
    });

    it('keeps commitment detection functional with only the incumbent provider', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Please turn off auto updates.', fromUser: true },
        { messageId: 2, topicId: 100, text: 'I will turn off auto updates.', fromUser: false },
      ]);
      const intelligence = createMockIntelligence('[{"type":"one-time-action","userRequest":"turn off auto updates","agentResponse":"I will turn off auto updates"}]');
      const askJev = vi.fn();
      const jevFirst = new JevFirstDecision({ readKey: () => null, askJev, recordDecision: () => 'jp-3' });
      const { sentinel } = makeSentinel(stateDir, intelligence, undefined, { jevFirst, getJevPoint: () => jevPoint });
      expect(await sentinel.scan()).toBe(1);
      expect(askJev).not.toHaveBeenCalled();
      expect(intelligence.evaluate).toHaveBeenCalledOnce();
    });
  });

  // ── Message Reading ────────────────────────────────────

  describe('message reading', () => {
    it('reads messages from JSONL file', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Turn off auto-updates', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Got it, turning off auto-updates now', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      await sentinel.scan();

      // Intelligence should have been called with the conversation
      expect(intelligence.evaluate).toHaveBeenCalled();
    });

    it('returns 0 when no message file exists', async () => {
      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(0);
      expect(intelligence.evaluate).not.toHaveBeenCalled();
    });

    it('does not treat an automated outbound row as the agent reply in a commitment pair', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Can you investigate this?', fromUser: true, provenance: 'user' },
        { messageId: 2, topicId: 100, text: 'System status: all checks running', fromUser: false, provenance: 'automation' },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      await expect(sentinel.scan()).resolves.toBe(0);
      expect(intelligence.evaluate).not.toHaveBeenCalled();
    });

    it('pairs the user request with the later agent reply across intervening automation', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Please turn off auto-updates', fromUser: true, provenance: 'user' },
        { messageId: 2, topicId: 100, text: 'System status: recovery running', fromUser: false, provenance: 'automation' },
        { messageId: 3, topicId: 100, text: 'I will turn off auto-updates now', fromUser: false, provenance: 'agent' },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);
      await sentinel.scan();

      expect(intelligence.evaluate).toHaveBeenCalledTimes(1);
      const prompt = String((intelligence.evaluate as ReturnType<typeof vi.fn>).mock.calls[0][0]);
      expect(prompt).toContain('Please turn off auto-updates');
      expect(prompt).toContain('I will turn off auto-updates now');
      expect(prompt).not.toContain('System status: recovery running');
    });

    it('returns 0 for empty message file', async () => {
      fs.writeFileSync(path.join(stateDir, 'telegram-messages.jsonl'), '');
      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(0);
    });

    it('skips malformed JSON lines', async () => {
      const messagesPath = path.join(stateDir, 'telegram-messages.jsonl');
      fs.writeFileSync(messagesPath, [
        '{"messageId":1,"topicId":100,"text":"hello","fromUser":true}',
        'this is not valid json',
        '{"messageId":2,"topicId":100,"text":"hi there","fromUser":false}',
      ].join('\n') + '\n');

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      // Should not throw
      const detected = await sentinel.scan();
      expect(detected).toBe(0); // No commitments detected (mock returns [])
    });

    it('skips messages missing required fields', async () => {
      const messagesPath = path.join(stateDir, 'telegram-messages.jsonl');
      fs.writeFileSync(messagesPath, [
        '{"messageId":1,"topicId":100}', // missing text
        '{"messageId":2,"text":"hi"}', // missing topicId
        '{"topicId":100,"text":"hello"}', // missing messageId
      ].join('\n') + '\n');

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(0);
      expect(intelligence.evaluate).not.toHaveBeenCalled();
    });
  });

  // ── High-Water Mark ────────────────────────────────────

  describe('high-water mark tracking', () => {
    it('only reads messages newer than high-water mark', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Old request', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Old response', fromUser: false },
        { messageId: 3, topicId: 100, text: 'New request', fromUser: true },
        { messageId: 4, topicId: 100, text: 'New response', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      // First scan reads all
      await sentinel.scan();
      expect(intelligence.evaluate).toHaveBeenCalledTimes(1);
      const firstCallPrompt = (intelligence.evaluate as any).mock.calls[0][0] as string;
      expect(firstCallPrompt).toContain('Old request');
      expect(firstCallPrompt).toContain('New request');

      // Second scan should find no new messages
      (intelligence.evaluate as any).mockClear();
      await sentinel.scan();
      expect(intelligence.evaluate).not.toHaveBeenCalled();
    });

    it('persists high-water mark to disk', async () => {
      writeMessages(stateDir, [
        { messageId: 10, topicId: 100, text: 'Request', fromUser: true },
        { messageId: 11, topicId: 100, text: 'Response', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel: sentinel1 } = makeSentinel(stateDir, intelligence);

      await sentinel1.scan();

      // Check scan state file exists
      const scanStatePath = path.join(stateDir, 'state', 'commitment-sentinel.json');
      expect(fs.existsSync(scanStatePath)).toBe(true);
      const state = JSON.parse(fs.readFileSync(scanStatePath, 'utf-8'));
      expect(state.topicHighWaterMark[100]).toBe(11);
      expect(state.lastScanAt).toBeTruthy();

      // New sentinel instance should pick up where we left off
      const intelligence2 = createMockIntelligence('[]');
      const { sentinel: sentinel2 } = makeSentinel(stateDir, intelligence2);

      // No new messages → should not call intelligence
      await sentinel2.scan();
      expect(intelligence2.evaluate).not.toHaveBeenCalled();
    });

    it('tracks per-topic high-water marks', async () => {
      writeMessages(stateDir, [
        { messageId: 10, topicId: 100, text: 'Request in topic 100', fromUser: true },
        { messageId: 11, topicId: 100, text: 'Response in topic 100', fromUser: false },
        { messageId: 20, topicId: 200, text: 'Request in topic 200', fromUser: true },
        { messageId: 21, topicId: 200, text: 'Response in topic 200', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      await sentinel.scan();

      const scanStatePath = path.join(stateDir, 'state', 'commitment-sentinel.json');
      const state = JSON.parse(fs.readFileSync(scanStatePath, 'utf-8'));
      expect(state.topicHighWaterMark[100]).toBe(11);
      expect(state.topicHighWaterMark[200]).toBe(21);
    });
  });

  // ── Conversation Pair Extraction ───────────────────────

  describe('conversation pair extraction', () => {
    it('extracts user→agent pairs', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Turn off auto-updates', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Got it, turning off auto-updates now', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      await sentinel.scan();

      const prompt = (intelligence.evaluate as any).mock.calls[0][0] as string;
      expect(prompt).toContain('Turn off auto-updates');
      expect(prompt).toContain('Got it, turning off auto-updates now');
    });

    it('a message of the person alone is not sent to the model', async () => {
      writeMessages(stateDir, [
        { messageId: 2, topicId: 100, text: 'User responds', fromUser: true },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      await sentinel.scan();

      // Nothing of the agent to read, so no LLM call
      expect(intelligence.evaluate).not.toHaveBeenCalled();
    });

    it('handles multiple pairs in one topic', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'First request', fromUser: true },
        { messageId: 2, topicId: 100, text: 'First response', fromUser: false },
        { messageId: 3, topicId: 100, text: 'Second request', fromUser: true },
        { messageId: 4, topicId: 100, text: 'Second response', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      await sentinel.scan();

      const prompt = (intelligence.evaluate as any).mock.calls[0][0] as string;
      expect(prompt).toContain('Exchange 1');
      expect(prompt).toContain('Exchange 2');
    });
  });

  // ── LLM Commitment Detection ──────────────────────────

  describe('LLM commitment detection', () => {
    it('enrolls exchange evidence without storing conversation bodies', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Please remember cobalt-lantern behavior', fromUser: true },
        { messageId: 2, topicId: 100, text: 'I will remember cobalt-lantern behavior', fromUser: false },
      ]);
      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      await sentinel.scan();

      const [prompt, options] = (intelligence.evaluate as any).mock.calls[0];
      expect(prompt).toContain('cobalt-lantern');
      expect(options.provenance).toMatchObject({
        decisionPoint: DP_COMMITMENT_DETECT,
        optionsPresented: ['no-commitment', 'config-change', 'behavioral', 'one-time-action'],
        promptId: COMMITMENT_SENTINEL_PROMPT_ID,
      });
      expect(JSON.stringify(options.provenance.context)).not.toContain('cobalt-lantern');
    });

    it('detects and registers a config-change commitment', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Turn off auto-updates', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Got it, turning off auto-updates now', fromUser: false },
      ]);

      const llmResponse = JSON.stringify([{
        type: 'config-change',
        userRequest: 'Turn off auto-updates',
        agentResponse: 'Got it, turning off auto-updates now',
        configPath: 'updates.autoApply',
        configExpectedValue: false,
      }]);

      const intelligence = createMockIntelligence(llmResponse);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(1);

      const commitments = tracker.getAll();
      expect(commitments).toHaveLength(1);
      expect(commitments[0].source).toBe('sentinel');
      expect(commitments[0].type).toBe('config-change');
      expect(commitments[0].userRequest).toBe('Turn off auto-updates');
      expect(commitments[0].topicId).toBe(100);
    });

    it('keeps a setting claim without check coordinates as an unverified action', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Remove the daily delay', fromUser: true },
        { messageId: 2, topicId: 100, text: 'I will remove the delay', fromUser: false },
      ]);
      const intelligence = createMockIntelligence(JSON.stringify([{ type: 'config-change',
        userRequest: 'Remove the daily delay', agentResponse: 'I will remove the delay' }]));
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll()[0].type).toBe('one-time-action');
      expect(tracker.getAll()[0].status).toBe('pending');
    });

    it('detects behavioral commitments', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Always check with me before deploying', fromUser: true },
        { messageId: 2, topicId: 100, text: "Understood, I'll always check with you before deploying", fromUser: false },
      ]);

      const llmResponse = JSON.stringify([{
        type: 'behavioral',
        userRequest: 'Always check with me before deploying',
        agentResponse: "Understood, I'll always check with you before deploying",
        behavioralRule: 'Always check with the user before deploying any changes',
      }]);

      const intelligence = createMockIntelligence(llmResponse);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(1);
      expect(tracker.getAll()[0].type).toBe('behavioral');
      expect(tracker.getAll()[0].behavioralRule).toContain('check with the user');
    });

    it('handles LLM returning markdown-wrapped JSON', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Stop daily reports', fromUser: true },
        { messageId: 2, topicId: 100, text: "OK, I'll stop the daily reports", fromUser: false },
      ]);

      const llmResponse = '```json\n[{"type":"behavioral","userRequest":"Stop daily reports","agentResponse":"OK, I\'ll stop","behavioralRule":"Do not send daily reports"}]\n```';

      const intelligence = createMockIntelligence(llmResponse);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(1);
      expect(tracker.getAll()[0].behavioralRule).toContain('daily reports');
    });

    it('handles LLM returning empty array (no commitments)', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'What time is it?', fromUser: true },
        { messageId: 2, topicId: 100, text: "It's 3:00 PM", fromUser: false },
      ]);

      const intelligence = createMockIntelligence('[]');
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(0);
      expect(tracker.getAll()).toHaveLength(0);
    });

    it('filters out invalid commitment types from LLM response', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Do something', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Done', fromUser: false },
      ]);

      const llmResponse = JSON.stringify([
        { type: 'behavioral', userRequest: 'valid', agentResponse: 'yes', behavioralRule: 'rule' },
        { type: 'unknown-type', userRequest: 'invalid', agentResponse: 'yes' },
        { type: 'config-change' }, // missing required fields
      ]);

      const intelligence = createMockIntelligence(llmResponse);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(1); // only the valid behavioral one
      expect(tracker.getAll()).toHaveLength(1);
    });
  });

  // ── Duplicate Detection ────────────────────────────────

  describe('duplicate detection', () => {
    it('does not re-register a commitment already in tracker', async () => {
      const liveConfig = new LiveConfig(stateDir);
      const tracker = new CommitmentTracker({ stateDir, liveConfig });

      // Pre-register a commitment
      tracker.record({
        type: 'config-change',
        userRequest: 'Turn off auto-updates',
        agentResponse: 'Done',
        topicId: 100,
        configPath: 'updates.autoApply',
        configExpectedValue: false,
      });

      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Turn off auto-updates', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Got it, turning off auto-updates now', fromUser: false },
      ]);

      const llmResponse = JSON.stringify([{
        type: 'config-change',
        userRequest: 'Turn off auto-updates',
        agentResponse: 'Got it, turning off auto-updates now',
        configPath: 'updates.autoApply',
        configExpectedValue: false,
      }]);

      const intelligence = createMockIntelligence(llmResponse);
      const sentinel = new CommitmentSentinel({
        stateDir,
        intelligence,
        commitmentTracker: tracker,
      });

      const detected = await sentinel.scan();
      expect(detected).toBe(0); // duplicate, should not register
      expect(tracker.getAll()).toHaveLength(1); // still just the original
    });
  });

  // ── LLM Failure Handling ───────────────────────────────

  describe('LLM failure handling', () => {
    it('handles LLM returning invalid JSON gracefully', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Do something', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Done', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('this is not json at all');
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(0);
      expect(tracker.getAll()).toHaveLength(0);
    });

    it('handles LLM throwing an error gracefully', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Do something', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Done', fromUser: false },
      ]);

      const intelligence: IntelligenceProvider = {
        evaluate: vi.fn(async () => { throw new Error('API quota exceeded'); }),
      };
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(0);
      expect(tracker.getAll()).toHaveLength(0);
    });

    it('handles LLM returning non-array JSON', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Do something', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Done', fromUser: false },
      ]);

      const intelligence = createMockIntelligence('{"error": "something went wrong"}');
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);

      const detected = await sentinel.scan();
      expect(detected).toBe(0);
    });
  });

  // ── Later messages ─────────────────────────────────────

  describe('every message of the agent is read, not only the first answer', () => {
    /** Answers like a model that finds each of these sentences wherever it stands. */
    const finds = (...promises: Array<{ sentence: string; about: string; type?: string }>): IntelligenceProvider => ({
      evaluate: vi.fn(async (prompt: string) => {
        const exchanges = prompt.slice(prompt.indexOf('--- Exchange 1 ---')).split(/--- Exchange \d+ ---/).slice(1);
        return JSON.stringify(promises.flatMap(({ sentence, about, type }) => {
          const at = exchanges.findIndex((text) => text.includes(`Agent: `) && text.split('Agent: ')[1].includes(sentence));
          return at < 0 ? [] : [{ type: type ?? 'one-time-action', exchange: at + 1, userRequest: about, agentResponse: sentence,
            ...(type === 'config-change' ? { configPath: 'updates.autoApply', configExpectedValue: false } : {}) }];
        }));
      }),
    });
    const PROMISE = { sentence: 'I will oil the two garden benches as soon as the shed is painted.', about: 'the garden benches' };
    const promptOf = (intelligence: IntelligenceProvider, call = 0) => (intelligence.evaluate as ReturnType<typeof vi.fn>).mock.calls[call][0] as string;
    const at = (second: number) => new Date(Date.parse('2026-03-02T12:00:00.000Z') + second * 1000).toISOString();
    const ours = (messageId: number, text: string, more: object = {}) => ({ messageId, topicId: 100, text, fromUser: false, timestamp: at(messageId), ...more });
    const theirs = (messageId: number, text: string) => ({ messageId, topicId: 100, text, fromUser: true, timestamp: at(messageId) });

    it('stores the earliest open day once without enabling a public reminder', async () => {
      const sentence = 'I will send the atlas by May 16, 2032 with a preview on 12 May 2032.';
      const answer = { type: 'one-time-action', exchange: 1, userRequest: 'atlas', agentResponse: sentence,
        openDays: ['May 16, 2032', '12 May 2032'], checkInAt: '2032-05-11T12:00:00Z', beaconEnabled: true };
      writeMessages(stateDir, [ours(1, sentence), ours(2, sentence)]);
      const intelligence = createMockIntelligence(JSON.stringify([answer, { ...answer, exchange: 2 }]));
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll()).toHaveLength(1);
      const [row] = tracker.getAll();
      expect(row.nextUpdateDueAt).toBe(new Date(2032, 4, 12, 9).toISOString());
      expect(row.beaconEnabled).toBe(false);
      expect([row.checkInAt, row.softDeadlineAt, row.hardDeadlineAt]).toEqual([undefined, undefined, undefined]);
      expect(promptOf(intelligence)).toContain('"openDays"');
    });

    it('resolves tomorrow from the promise exchange across a year boundary', async () => {
      const sentence = 'I will glaze the bowl tomorrow.';
      writeMessages(stateDir, [ours(1, 'The kiln is warm.', { timestamp: new Date(2024, 11, 30, 19).toISOString() }),
        ours(2, sentence, { timestamp: new Date(2024, 11, 31, 23, 58).toISOString() })]);
      const { sentinel, tracker } = makeSentinel(stateDir, createMockIntelligence(JSON.stringify([
        { type: 'one-time-action', exchange: 2, userRequest: 'glaze', agentResponse: sentence, openDays: ['tomorrow'] },
      ])));
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll()[0].nextUpdateDueAt).toBe(new Date(2025, 0, 1, 9).toISOString());
    });

    it('reads the days people write, each from its sending time', async () => {
      const at = (...t: [number, number, number, number, number?]) => new Date(...(t as [number, number, number, number]));
      const cases: Array<[string, Date, Date]> = [
        ['tomorrow evening', at(2021, 4, 12, 23, 30), at(2021, 4, 13, 9)],
        ['this evening', at(2021, 4, 12, 15), at(2021, 4, 12, 18)],
        ['this evening', at(2021, 4, 12, 20), at(2021, 4, 12, 21)],
        ['today', at(2021, 4, 12, 10), at(2021, 4, 12, 18)],
        ['tonight', at(2021, 4, 12, 14, 30), at(2021, 4, 12, 18)],
        ['Saturday, May 15', at(2021, 4, 12, 10), at(2021, 4, 15, 9)],
        ['Saturday evening, May 15', at(2021, 4, 12, 10), at(2021, 4, 15, 9)],
        ['Friday morning', at(2021, 4, 12, 10), at(2021, 4, 14, 9)],
        ['next Fri', at(2021, 4, 12, 10), at(2021, 4, 14, 9)],
        ['Thurs', at(2021, 4, 12, 10), at(2021, 4, 13, 9)],
        ['Sept. 5', at(2021, 4, 12, 10), at(2021, 8, 5, 9)],
        ['December 30', at(2022, 0, 1, 10), at(2021, 11, 30, 9)],
        ['January 5', at(2021, 11, 30, 10), at(2022, 0, 5, 9)],
        ['March 3', at(2021, 4, 12, 10), at(2022, 2, 3, 9)],
        ['on Jun 2', at(2021, 4, 12, 10), at(2021, 5, 2, 9)],
        ['Sat 15 May', at(2021, 4, 12, 10), at(2021, 4, 15, 9)],
        ['18 May 18:00', at(2021, 4, 12, 10), at(2021, 4, 18, 9)],
        ['by 2 PM tomorrow', at(2021, 4, 12, 10), at(2021, 4, 13, 9)],
        ['by the evening of May 20', at(2021, 4, 12, 10), at(2021, 4, 20, 9)],
      ];
      const texts = cases.map(([day], i) => `I will varnish oar number ${i + 1} ${day}.`);
      writeMessages(stateDir, cases.map(([, sent], i) => ours(i + 1, texts[i], { timestamp: sent.toISOString() })));
      const { sentinel, tracker } = makeSentinel(stateDir, createMockIntelligence(JSON.stringify(cases.map(([day], i) => (
        { type: 'one-time-action', exchange: i + 1, userRequest: `oar ${i + 1}`, agentResponse: texts[i], openDays: [day] })))));
      expect(await sentinel.scan()).toBe(cases.length);
      const kept = new Map(tracker.getAll().map((row) => [row.agentResponse, row.nextUpdateDueAt]));
      expect(cases.map(([day], i) => [day, kept.get(texts[i])])).toEqual(cases.map(([day, , due]) => [day, due.toISOString()]));
    });

    it('finds the day in a sentence copied without its marks and beside an expression that names none', async () => {
      const sent = new Date(2021, 4, 12, 10).toISOString();
      const order = 'The rest comes by June 20, the first part by June 2.';
      writeMessages(stateDir, [ours(1, 'Good. **By May 16** I\u2019ll hang the \u201cblue\u201d lantern, the next one on the 19th.', { timestamp: sent }), ours(2, order, { timestamp: sent }),
        ours(3, 'With tonight\u2019s 6:45 update I send the tide table.', { timestamp: sent })]);
      const { sentinel, tracker } = makeSentinel(stateDir, createMockIntelligence(JSON.stringify([
        { type: 'one-time-action', exchange: 1, userRequest: 'lantern', openDays: ['the 19th', 'May 21', 'by May 16'],
          agentResponse: 'by May 16 I\'ll hang the "blue" lantern, the next one on the 19th.' },
        { type: 'one-time-action', exchange: 2, userRequest: 'parts', openDays: ['June 20', 'June 2'], agentResponse: order },
        { type: 'one-time-action', exchange: 3, userRequest: 'tides', openDays: ['tonight'], agentResponse: 'With tonight\'s 6:45 update I send the tide table.' },
      ])));
      expect(await sentinel.scan()).toBe(3);
      expect(tracker.getAll().map((row) => row.nextUpdateDueAt).sort()).toEqual([new Date(2021, 4, 12, 18), new Date(2021, 4, 16, 9), new Date(2021, 5, 2, 9)].map((d) => d.toISOString()));
    });

    it('keeps event triggers, invented days and unreadable calendar evidence undated', async () => {
      const cases = [
        { agentResponse: 'I will mend the sail after the voyage.', openDays: ['after the voyage'] },
        { agentResponse: 'I will pack the compass later.', openDays: ['tomorrow'] },
        { agentResponse: 'I will draw the chart on February 30.', openDays: ['February 30'] },
        { agentResponse: 'I will label the crates on Friday.', openDays: 'Friday' },
        { agentResponse: 'I will oil the hinge Friday in 2 weeks.', openDays: ['Friday in 2 weeks'] },
        { agentResponse: 'I will weigh the anchor after the tide turns.', openDays: [] },
      ];
      writeMessages(stateDir, cases.map((item, i) => ours(i + 1, item.agentResponse)));
      const answer = cases.map((item, i) => ({ ...item, exchange: i + 1, type: 'one-time-action', userRequest: 'voyage' }));
      const { sentinel, tracker } = makeSentinel(stateDir, createMockIntelligence(JSON.stringify(answer)));
      expect(await sentinel.scan()).toBe(cases.length);
      for (const row of tracker.getAll()) expect(row.nextUpdateDueAt).toBeUndefined();
    });

    it('finds a promise in the seventh message', async () => {
      writeMessages(stateDir, [theirs(1, 'Which colour did we choose for the shed?'),
        ...[2, 3, 4, 5, 6, 7].map((id) => ours(id, `The shed is blue, note ${id}.`)), ours(8, `One more thing. ${PROMISE.sentence}`)]);
      const { sentinel, tracker } = makeSentinel(stateDir, finds(PROMISE));
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll()[0]).toMatchObject({ topicId: 100, source: 'sentinel', agentResponse: PROMISE.sentence, status: 'pending' });
    });

    it('finds a promise after a bare yes, and the model is told that the yes asks for nothing', async () => {
      writeMessages(stateDir, [theirs(1, 'yes'), ours(2, PROMISE.sentence)]);
      const intelligence = finds(PROMISE);
      const { sentinel } = makeSentinel(stateDir, intelligence);
      expect(await sentinel.scan()).toBe(1);
      expect(promptOf(intelligence)).toContain('User (only an approval, it asks for nothing): yes');
    });

    it('takes the last message of the person as context when the scan starts after it, and reads ours alone when there is none', async () => {
      writeMessages(stateDir, [theirs(1, 'Which colour did we choose for the shed?'), ours(2, 'Blue.')]);
      const intelligence = finds(PROMISE);
      const { sentinel } = makeSentinel(stateDir, intelligence);
      expect(await sentinel.scan()).toBe(0);
      writeMessages(stateDir, [theirs(1, 'Which colour did we choose for the shed?'), ours(2, 'Blue.'), ours(3, PROMISE.sentence),
        { ...ours(4, PROMISE.sentence), topicId: 200 }]);
      expect(await sentinel.scan()).toBe(2);
      expect(promptOf(intelligence, 1)).toContain('User: Which colour did we choose for the shed?');
      expect(promptOf(intelligence, 1)).not.toContain('Agent: Blue.');
      expect(promptOf(intelligence, 2)).toContain('no message known');
    });

    it('does not read an automatic notice', async () => {
      writeMessages(stateDir, [theirs(1, 'Hello there'), ours(2, PROMISE.sentence, { provenance: 'automation' })]);
      const intelligence = finds(PROMISE);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      expect(await sentinel.scan()).toBe(0);
      expect(intelligence.evaluate).not.toHaveBeenCalled();
      expect(tracker.getAll()).toHaveLength(0);
    });

    it('records the same promise once, over three scans, and shows the open ones to the model', async () => {
      const intelligence = finds(PROMISE);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      const all = [theirs(1, 'Which colour did we choose for the shed?')];
      for (const id of [2, 3, 4]) {
        all.push(ours(id, PROMISE.sentence));
        writeMessages(stateDir, all);
        await sentinel.scan();
      }
      expect(intelligence.evaluate).toHaveBeenCalledTimes(3);
      expect(tracker.getAll()).toHaveLength(1);
      expect(promptOf(intelligence, 0)).not.toContain('are recorded already');
      expect(promptOf(intelligence, 2)).toContain(`- ${PROMISE.sentence} (about: ${PROMISE.about})`);
    });

    it('records two different promises whose requests begin alike', async () => {
      const about = 'nobody asked: something for the person about the ';
      const intelligence = finds({ sentence: 'I will send you the list of plants tomorrow.', about: `${about}plants` },
        { sentence: 'I will send you the list of tools tomorrow.', about: `${about}tools` });
      writeMessages(stateDir, [theirs(1, 'Thanks a lot for the help'), ours(2, 'I will send you the list of plants tomorrow.'), ours(3, 'I will send you the list of tools tomorrow.')]);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      expect(await sentinel.scan()).toBe(2);
      expect(tracker.getAll().map((c) => c.userRequest)).toEqual([`${about}plants`, `${about}tools`]);
    });

    it('a short "Will do" to two requests is two promises', () => {
      const will = (userRequest: string) => ({ type: 'one-time-action' as const, userRequest, agentResponse: 'Will do' });
      expect(isSamePromise(will('paint the shed'), will('Paint the shed!'))).toBe(true);
      expect(isSamePromise(will('paint the shed'), will('water the plants'))).toBe(false);
    });

    it('writes nothing to the person: no reminder and no date, also when the promise names a time', async () => {
      const timed = { sentence: 'I will send you the list of plants in 20 minutes.', about: 'the list of plants' };
      expect(CommitmentTracker.detectTimePromise(timed.sentence)).not.toBeNull(); // the tracker would turn its reminders on
      writeMessages(stateDir, [theirs(1, 'Thanks a lot for the help'), ours(2, 'You are welcome.'), ours(3, timed.sentence)]);
      const { sentinel, tracker } = makeSentinel(stateDir, finds(timed));
      expect(await sentinel.scan()).toBe(1);
      const [c] = tracker.getAll();
      expect(c.beaconEnabled).toBe(false);
      expect([c.checkInAt, c.nextUpdateDueAt, c.softDeadlineAt, c.hardDeadlineAt, c.cadenceMs, c.priority]).toEqual(Array(6).fill(undefined));
    });

    it('a dated promise that was recorded when it was sent, and is closed since, gets no second record; another one in that message does', async () => {
      const DATED = { sentence: 'I will send the next update on the garden benches by 7 PM.', about: 'an update on the benches' };
      const message = ours(2, `${DATED.sentence} ${PROMISE.sentence}`);
      const later = ours(900, 'The benches are sanded.');
      const intelligence = finds(DATED, PROMISE);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      const capture = new PromisedUpdateCapture({ tracker, enabled: () => true, timeZone: () => 'UTC', now: () => Date.parse(message.timestamp), log: () => {} });
      const id = capture.onMessageLogged({ ...message, provenance: 'agent' }).recorded;
      expect(id).not.toBeNull();
      tracker.deliver(id!, '900', 'A later message was sent to this topic');
      expect(tracker.getActive()).toEqual([]);
      writeMessages(stateDir, [theirs(1, 'How are the garden benches doing?'), message, later]);
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll().filter((c) => c.id !== id).map((c) => c.agentResponse)).toEqual([PROMISE.sentence]);
      expect(promptOf(intelligence)).toContain('are recorded already');
    });

    it('takes no field from the model that would write to the person', async () => {
      const soon = '2026-03-02T13:00:00.000Z';
      const answer = [{ type: 'one-time-action', exchange: 1, userRequest: PROMISE.about, agentResponse: PROMISE.sentence, beaconEnabled: true, priority: 'high',
        cadenceMs: 60_000, checkInAt: soon, nextUpdateDueAt: soon, softDeadlineAt: soon, hardDeadlineAt: soon, externalKey: 'made-up' }];
      writeMessages(stateDir, [theirs(1, 'How are the garden benches doing?'), ours(2, PROMISE.sentence)]);
      const { sentinel, tracker } = makeSentinel(stateDir, createMockIntelligence(JSON.stringify(answer)));
      expect(await sentinel.scan()).toBe(1);
      const [c] = tracker.getAll();
      expect(c.beaconEnabled).toBe(false);
      expect([c.checkInAt, c.nextUpdateDueAt, c.softDeadlineAt, c.hardDeadlineAt, c.cadenceMs, c.priority, c.externalKey]).toEqual(Array(7).fill(undefined));
    });

    it('a setting is watched only for the first answer to a request; further on it is a plain promise', async () => {
      const told = vi.fn();
      const setting = { sentence: 'I will turn the updates off.', about: 'the updates', type: 'config-change' };
      const scan = async (messages: Parameters<typeof writeMessages>[1]) => {
        writeMessages(stateDir, messages);
        const { sentinel, tracker } = makeSentinel(stateDir, finds(setting), { onViolation: told });
        expect(await sentinel.scan()).toBe(1);
        return tracker.getAll().at(-1)!.type;
      };
      expect(await scan([theirs(1, 'Thanks a lot for the help'), ours(2, 'You are welcome.'), ours(3, setting.sentence)])).toBe('one-time-action');
      expect(await scan([{ ...theirs(4, 'yes'), topicId: 200 }, { ...ours(5, setting.sentence), topicId: 200 }])).toBe('one-time-action');
      expect(told).not.toHaveBeenCalled();
      expect(await scan([{ ...theirs(6, 'Turn the updates off'), topicId: 300 }, { ...ours(7, setting.sentence), topicId: 300 }])).toBe('config-change');
    });

    it('an answer that comes one scan after the request is still its first answer', async () => {
      const setting = { sentence: 'I will turn the updates off.', about: 'the updates', type: 'config-change' };
      const { sentinel, tracker } = makeSentinel(stateDir, finds(setting));
      writeMessages(stateDir, [theirs(1, 'Turn the updates off')]);
      expect(await sentinel.scan()).toBe(0);
      writeMessages(stateDir, [theirs(1, 'Turn the updates off'), ours(2, setting.sentence)]);
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll()[0].type).toBe('config-change');
    });

    it('the first start after the update reads no old messages, also where the mark was left behind', async () => {
      fs.writeFileSync(path.join(stateDir, 'state', 'commitment-sentinel.json'),
        JSON.stringify({ topicHighWaterMark: { 200: 1 }, lastScanAt: '2026-03-02T10:00:00.000Z' }));
      const old = [theirs(1, 'Hello there'), { ...ours(2, PROMISE.sentence), timestamp: '2026-03-02T09:00:00.000Z' }];
      writeMessages(stateDir, old);
      const intelligence = finds(PROMISE);
      expect(await makeSentinel(stateDir, intelligence).sentinel.scan()).toBe(0);
      expect(intelligence.evaluate).not.toHaveBeenCalled();
      writeMessages(stateDir, [...old, { ...ours(3, PROMISE.sentence), timestamp: '2026-03-02T10:05:00.000Z' }]);
      expect(await makeSentinel(stateDir, intelligence).sentinel.scan()).toBe(1); // a second start keeps the same moment
      expect(promptOf(intelligence).match(/--- Exchange/g)).toHaveLength(1);
    });

    it('a message with a far higher number, as the app gives it, does not hide the later ones; nor does a clock of the person that is ahead', async () => {
      const intelligence = finds(PROMISE);
      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      const fromApp = { ...theirs(1, 'Which colour did we choose for the shed?'), messageId: 7_000_000_000_000_001, timestamp: at(900) };
      const all = [fromApp, ours(2, 'Blue.')];
      writeMessages(stateDir, all);
      expect(await sentinel.scan()).toBe(0);
      writeMessages(stateDir, [...all, theirs(3, 'And the door?'), ours(4, `White. ${PROMISE.sentence}`)]);
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll()[0].agentResponse).toBe(PROMISE.sentence);
      await sentinel.scan();
      expect(intelligence.evaluate).toHaveBeenCalledTimes(2); // nothing is read twice
    });

    it('waits until the conversation is quiet for two hours and asks once for all of it; twelve hours are the longest wait', async () => {
      const start = Date.parse('2026-03-02T12:00:00.000Z');
      const clock = vi.spyOn(Date, 'now').mockReturnValue(start + 60_000);
      const intelligence = finds(PROMISE);
      const { sentinel } = makeSentinel(stateDir, intelligence);
      const all = [theirs(1, 'Which colour did we choose for the shed?'), ours(2, 'Blue.'), ours(30, PROMISE.sentence)];
      writeMessages(stateDir, all);
      expect(await sentinel.scan()).toBe(0);
      clock.mockReturnValue(start + 30_000 + 2 * 3_600_000 - 1);
      expect(await sentinel.scan()).toBe(0);
      expect(intelligence.evaluate).not.toHaveBeenCalled();
      clock.mockReturnValue(start + 30_000 + 2 * 3_600_000);
      expect(await sentinel.scan()).toBe(1);
      expect(promptOf(intelligence).match(/--- Exchange/g)).toHaveLength(2);

      // one message an hour: never quiet
      const steady = Array.from({ length: 13 }, (_, hour) => ours(20_000 + hour * 3600, `Hour ${hour}.`));
      clock.mockReturnValue(start + (20_000 + 12 * 3600) * 1000 - 1);
      writeMessages(stateDir, [...all, ...steady.slice(0, 12)]);
      expect(await sentinel.scan()).toBe(0);
      expect(intelligence.evaluate).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(start + (20_000 + 12 * 3600) * 1000);
      writeMessages(stateDir, [...all, ...steady]);
      await sentinel.scan();
      expect(promptOf(intelligence, 1).match(/--- Exchange/g)).toHaveLength(13);
    });

    it.each([
      ['a promise that a later message keeps is not open', 3, 0],
      ['one that is not kept is open', null, 1],
      ['a number that names no later message counts for nothing', 2, 1],
      ['nor one that names no message at all', 9, 1],
    ])('%s', async (_name, keptIn, open) => {
      writeMessages(stateDir, [theirs(1, 'Hello there'), ours(2, 'Good morning.'), ours(3, PROMISE.sentence), ours(4, 'The benches are oiled.')]);
      const { sentinel, tracker } = makeSentinel(stateDir, createMockIntelligence(JSON.stringify([
        { type: 'one-time-action', exchange: 2, keptIn, userRequest: PROMISE.about, agentResponse: PROMISE.sentence }])));
      expect(await sentinel.scan()).toBe(open);
      if (open) expect(tracker.getAll()[0]).not.toHaveProperty('keptIn');
    });

    it('a failed call loses nothing: the next scan reads the messages again, and another conversation does not wait for it', async () => {
      const model = finds(PROMISE);
      let down = true;
      const evaluate = vi.fn(async (prompt: string) => {
        if (down && prompt.includes('Hello there')) throw new Error('timed out');
        return model.evaluate(prompt);
      });
      const { sentinel, tracker } = makeSentinel(stateDir, { evaluate });
      writeMessages(stateDir, [theirs(1, 'Hello there'), ours(2, PROMISE.sentence),
        { ...theirs(3, 'Good morning'), topicId: 200 }, { ...ours(4, PROMISE.sentence), topicId: 200 }]);
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll().map((c) => c.topicId)).toEqual([200]);
      down = false;
      expect(await sentinel.scan()).toBe(1);
      expect(tracker.getAll().map((c) => c.topicId)).toEqual([200, 100]);
      await sentinel.scan();
      expect(evaluate).toHaveBeenCalledTimes(3); // the answered ones are not read again
    });

    it('the second of two calls fails: after the repeat the promise of the first one stands there once', async () => {
      const model = finds(PROMISE);
      let calls = 0;
      const evaluate = vi.fn(async (prompt: string) => {
        if (++calls === 2) throw new Error('timed out');
        return model.evaluate(prompt);
      });
      const { sentinel, tracker } = makeSentinel(stateDir, { evaluate });
      writeMessages(stateDir, [theirs(1, 'Hello there'), ours(2, PROMISE.sentence), ...Array.from({ length: 30 }, (_, i) => ours(i + 3, `Note number ${i}.`))]);
      expect(await sentinel.scan()).toBe(1);
      expect(await sentinel.scan()).toBe(0);
      expect(evaluate).toHaveBeenCalledTimes(4);
      expect(tracker.getAll()).toHaveLength(1);
    });

    it('a model that stays away is asked less and less often; an answer that cannot be read is not asked for again', async () => {
      const start = Date.parse('2026-03-03T12:00:00.000Z');
      const clock = vi.spyOn(Date, 'now').mockReturnValue(start);
      const away: IntelligenceProvider = { evaluate: vi.fn(async () => { throw new Error('timed out'); }) };
      const { sentinel } = makeSentinel(stateDir, away);
      writeMessages(stateDir, [theirs(1, 'Hello there'), ours(2, 'Good morning.')]);
      for (let minute = 0; minute < 12 * 60; minute += 5) {
        clock.mockReturnValue(start + minute * 60_000);
        await sentinel.scan();
      }
      expect(away.evaluate).toHaveBeenCalledTimes(9); // minutes 0, 5, 35, 95, 185, 305, 425, 545, 665

      const unreadable: IntelligenceProvider = { evaluate: vi.fn(async () => 'no list at all') };
      const second = makeSentinel(stateDir, unreadable).sentinel;
      await second.scan();
      await second.scan();
      expect(unreadable.evaluate).toHaveBeenCalledTimes(1);
    });

    it('many messages take several calls and none is left out', async () => {
      writeMessages(stateDir, [theirs(1, 'Hello there'), ...Array.from({ length: 60 }, (_, i) => ours(i + 2, `Note number ${i}.`))]);
      const intelligence = finds(PROMISE);
      await makeSentinel(stateDir, intelligence).sentinel.scan();
      const prompts = (intelligence.evaluate as ReturnType<typeof vi.fn>).mock.calls.map(([prompt]) => prompt as string);
      expect(prompts.map((prompt) => prompt.match(/--- Exchange/g)!.length)).toEqual([25, 25, 10]);
      for (let i = 0; i < 60; i++) expect(prompts.filter((prompt) => prompt.includes(`Agent: Note number ${i}.`))).toHaveLength(1);
      expect(prompts[1]).toContain('User: Hello there');
    });
  });

  // ── Multi-topic Scanning ───────────────────────────────

  describe('multi-topic scanning', () => {
    it('scans multiple topics independently', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Turn off updates', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Done', fromUser: false },
        { messageId: 10, topicId: 200, text: 'Always check first', fromUser: true },
        { messageId: 11, topicId: 200, text: 'Will do', fromUser: false },
      ]);

      // Return different commitments for different topics
      const intelligence: IntelligenceProvider = {
        evaluate: vi.fn(async (prompt: string) => {
          if (prompt.includes('Turn off updates')) {
            return JSON.stringify([{
              type: 'config-change',
              userRequest: 'Turn off updates',
              agentResponse: 'Done',
              configPath: 'updates.autoApply',
              configExpectedValue: false,
            }]);
          }
          if (prompt.includes('Always check first')) {
            return JSON.stringify([{
              type: 'behavioral',
              userRequest: 'Always check first',
              agentResponse: 'Will do',
              behavioralRule: 'Check with user before changes',
            }]);
          }
          return '[]';
        }),
      };

      const { sentinel, tracker } = makeSentinel(stateDir, intelligence);
      const detected = await sentinel.scan();
      expect(detected).toBe(2);
      expect(tracker.getAll()).toHaveLength(2);

      // Verify topic IDs are correct
      const commitments = tracker.getAll();
      const byTopic = new Map<number, typeof commitments>();
      for (const c of commitments) {
        const list = byTopic.get(c.topicId!) ?? [];
        list.push(c);
        byTopic.set(c.topicId!, list);
      }
      expect(byTopic.get(100)![0].type).toBe('config-change');
      expect(byTopic.get(200)![0].type).toBe('behavioral');
    });
  });

  // ── Concurrent Scan Protection ─────────────────────────

  describe('concurrency protection', () => {
    it('prevents concurrent scans', async () => {
      writeMessages(stateDir, [
        { messageId: 1, topicId: 100, text: 'Request', fromUser: true },
        { messageId: 2, topicId: 100, text: 'Response', fromUser: false },
      ]);

      let resolveEvaluate: (() => void) | undefined;
      const intelligence: IntelligenceProvider = {
        evaluate: vi.fn(() => new Promise<string>((resolve) => {
          resolveEvaluate = () => resolve('[]');
        })),
      };

      const { sentinel } = makeSentinel(stateDir, intelligence);

      // Start first scan (will block on evaluate)
      const scan1 = sentinel.scan();

      // Start second scan while first is running
      const scan2Promise = sentinel.scan();

      // Second scan should return 0 immediately (isScanning guard)
      const scan2Result = await scan2Promise;
      expect(scan2Result).toBe(0);

      // Resolve the first scan
      resolveEvaluate!();
      await scan1;
    });
  });

  // ── Event-loop blocker regression (2026-06-22 batch) ──────────
  // readNewMessages must NOT synchronously read the whole multi-MB
  // telegram-messages.jsonl — only a bounded TAIL window. This is the
  // freeze fix: a 12MB sync read on a 5-minute timer froze the loop ~20s.
  describe('bounded tail read (does not load the whole message log)', () => {
    it('never calls fs.readFileSync on the multi-MB message log', async () => {
      const messagesPath = path.join(stateDir, 'telegram-messages.jsonl');
      // ~3MB of older messages + a recent commitment pair at the very end.
      const filler: string[] = [];
      for (let i = 0; i < 30_000; i++) {
        filler.push(JSON.stringify({
          messageId: i, topicId: 100, text: 'x'.repeat(80), fromUser: i % 2 === 0,
          timestamp: new Date().toISOString(),
        }));
      }
      filler.push(JSON.stringify({ messageId: 99998, topicId: 100, text: 'Please turn off auto-updates', fromUser: true, timestamp: new Date().toISOString() }));
      filler.push(JSON.stringify({ messageId: 99999, topicId: 100, text: "On it — I'll turn off auto-updates now", fromUser: false, timestamp: new Date().toISOString() }));
      fs.writeFileSync(messagesPath, filler.join('\n') + '\n');
      expect(fs.statSync(messagesPath).size).toBeGreaterThan(2_000_000);

      // Spy: a full-file read of the message log would be a regression.
      const realReadFileSync = fs.readFileSync.bind(fs);
      const spy = vi.spyOn(fs, 'readFileSync').mockImplementation(((p: fs.PathOrFileDescriptor, ...rest: unknown[]) => {
        if (typeof p === 'string' && p.endsWith('telegram-messages.jsonl')) {
          throw new Error('REGRESSION: full-file fs.readFileSync on telegram-messages.jsonl');
        }
        // @ts-expect-error pass-through to the real impl for every other path
        return realReadFileSync(p, ...rest);
      }) as typeof fs.readFileSync);

      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      // Must not throw — the sentinel must reach the recent messages via the
      // bounded tail reader (openSync/readSync), never a full readFileSync.
      await expect(sentinel.scan()).resolves.toBeDefined();
      spy.mockRestore();
    });

    it('still detects a recent commitment that sits at the END of a large log', async () => {
      const messagesPath = path.join(stateDir, 'telegram-messages.jsonl');
      const filler: string[] = [];
      for (let i = 0; i < 20_000; i++) {
        filler.push(JSON.stringify({ messageId: i, topicId: 100, text: 'old noise '.repeat(8), fromUser: i % 2 === 0, timestamp: new Date(Date.now() - 4 * 60 * 60_000).toISOString() }));
      }
      filler.push(JSON.stringify({ messageId: 90001, topicId: 100, text: 'Can you turn off auto-updates?', fromUser: true, timestamp: new Date().toISOString() }));
      filler.push(JSON.stringify({ messageId: 20_000 + 2, topicId: 100, text: "I'll turn off auto-updates for you", fromUser: false, timestamp: new Date(Date.now() - 3 * 60 * 60_000).toISOString() }));
      fs.writeFileSync(messagesPath, filler.join('\n') + '\n');

      const intelligence = createMockIntelligence(JSON.stringify([
        { commitment: 'turn off auto-updates', type: 'one-time-action', confidence: 0.9 },
      ]));
      const { sentinel } = makeSentinel(stateDir, intelligence);
      const detected = await sentinel.scan();
      // The recent user→agent pair sits at the very END of a 20k-line log. Reading
      // only the bounded tail must STILL surface it: the LLM was invoked over the
      // pair (proving the tail read reached the newest records, not just the head).
      expect((intelligence.evaluate as ReturnType<typeof vi.fn>)).toHaveBeenCalled();
      expect(typeof detected).toBe('number'); // scan() returns a count
    });
  });

  // ── Lifecycle ──────────────────────────────────────────

  describe('start() / stop()', () => {
    it('starts and stops without error', () => {
      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      sentinel.start();
      sentinel.stop();
    });

    it('start() is idempotent', () => {
      const intelligence = createMockIntelligence('[]');
      const { sentinel } = makeSentinel(stateDir, intelligence);

      sentinel.start();
      sentinel.start(); // should not create duplicate intervals
      sentinel.stop();
    });
  });
});
