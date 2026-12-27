/**
 * Unit + wiring-integrity — the capture→backlog→drain semantics in
 * CorrectionCaptureLoop (the resilience extension).
 *
 *   - isCapacityThrow: classifies the four capacity shapes (daily-cap, reserve,
 *     LlmAbortedError, breaker-open) as backloggable; a genuine fault is not.
 *   - captureAndDistill: a CAPACITY distill throw → 'distill-backlogged' (entry
 *     persisted, ONLY pre-scrubbed text). A NON-capacity throw → 'distill-dropped'
 *     (no entry). No backlog wired → old 'distill-dropped'. Fire-and-forget holds.
 *   - drainBacklog: SKIPPED while the breaker is open (no claim, no distill).
 *     When available, distills each entry → ledger, markDistilled on success,
 *     bumpAttempt on failure. Off-hot-path (returns a result; never throws).
 */
import { IntelligenceRouter } from '../../src/core/IntelligenceRouter.js';
import { CodexExecJsonTimeoutError } from '../../src/providers/adapters/openai-codex/transport/codexSpawn.js';
import { mapExecError } from '../../src/providers/adapters/openai-codex/errors.js';
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  captureAndDistill,
  drainBacklog,
  isCapacityThrow,
  CaptureRing,
} from '../../src/monitoring/CorrectionCaptureLoop.js';
import { CorrectionCaptureBacklog } from '../../src/monitoring/CorrectionCaptureBacklog.js';
import { CorrectionLedger } from '../../src/monitoring/CorrectionLedger.js';
import { LlmAbortedError } from '../../src/monitoring/LlmQueue.js';
import { LlmCircuitOpenError } from '../../src/core/LlmCircuitBreaker.js';

function freshRing() {
  return new CaptureRing({ captureContextTurns: 6, captureTopicMapMax: 10, topicTtlMs: 600_000 });
}

describe('isCapacityThrow', () => {
  it('classifies the four capacity shapes as backloggable', () => {
    expect(isCapacityThrow(new Error('LLM daily spend cap exceeded'))).toBe(true);
    expect(isCapacityThrow(new Error('LLM background lane would breach interactive reserve'))).toBe(true);
    expect(isCapacityThrow(new LlmAbortedError())).toBe(true);
    expect(isCapacityThrow(new LlmCircuitOpenError(15_000))).toBe(true);
    expect(isCapacityThrow(new Error('429 Too Many Requests'))).toBe(true);
    expect(isCapacityThrow(new Error('quota exceeded'))).toBe(true);
  });
  it('does NOT classify a genuine fault as capacity (it drops, preserving old behavior)', () => {
    expect(isCapacityThrow(new Error('JSON parse error'))).toBe(false);
    expect(isCapacityThrow(new Error('ECONNREFUSED'))).toBe(false);
    expect(isCapacityThrow(null)).toBe(false);
    expect(isCapacityThrow(undefined)).toBe(false);
  });
});

describe('captureAndDistill — capacity throw routes to the backlog', () => {
  let ledger: CorrectionLedger | null = null;
  let backlog: CorrectionCaptureBacklog | null = null;
  afterEach(() => { ledger?.close(); backlog?.close(); ledger = null; backlog = null; });

  it('queues a Codex timeout after the router exhausts its alternate provider', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    const timeout = new CodexExecJsonTimeoutError(30_000, '');
    const alternate = vi.fn(async () => { throw new Error('unavailable'); });
    const router = new IntelligenceRouter({
      defaultProvider: { evaluate: alternate }, defaultFramework: 'claude-code',
      resolveConfig: () => ({ default: 'codex-cli', failureSwap: ['pi-cli'] }),
      buildProvider: fw => fw === 'codex-cli' ? { evaluate: async () => { throw timeout; } } : { evaluate: alternate },
      nonGatingFailureSwap: { enabled: true },
    });
    let caught: unknown;
    const decision = await captureAndDistill({
      ring: freshRing(), ledger, backlog,
      distill: prompt => router.evaluate(prompt, { model: 'fast', attribution: { component: 'server:correction-learning' } })
        .catch(error => { caught = error; throw error; }),
    }, { topicId: 42, text: 'The list still shows yesterday.', fromUser: true, deterministicWeight: 3, isLearningSignal: true });
    expect(alternate).toHaveBeenCalled();
    expect(caught).toBe(timeout);
    expect(decision).toBe('distill-backlogged');
    expect(backlog.count()).toBe(1);
  });

  it('recognizes the adapter timeout and leaves programming errors out of the queue', () => {
    expect(isCapacityThrow(mapExecError(Object.assign(new Error('command failed'), { killed: true })))).toBe(true);
    expect(isCapacityThrow(new TypeError('invalid timeout argument'))).toBe(false);
  });

  it('a CAPACITY distill throw enqueues the pre-scrubbed capture and returns distill-backlogged', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    const decision = await captureAndDistill(
      {
        ring: freshRing(),
        ledger,
        backlog,
        distill: async () => { throw new Error('LLM daily spend cap exceeded'); },
      },
      { topicId: 42, text: 'from now on lead with the action', fromUser: true, deterministicWeight: 3, isLearningSignal: true },
    );
    expect(decision).toBe('distill-backlogged');
    expect(backlog.count()).toBe(1);
  });

  it('only pre-scrubbed turn text lands in the backlog (a secret is scrubbed)', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    const secret = 'ghp_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    await captureAndDistill(
      {
        ring: freshRing(),
        ledger,
        backlog,
        distill: async () => { throw new LlmCircuitOpenError(15_000); },
      },
      { topicId: 1, text: `my token ${secret} stop asking`, fromUser: true, deterministicWeight: 3, isLearningSignal: true },
    );
    const [entry] = backlog.claimBatch(10);
    const text = entry.turns.map((t) => t.text).join(' ');
    expect(text).not.toContain(secret);
  });

  it('a NON-capacity distill throw drops (no backlog entry)', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    const decision = await captureAndDistill(
      {
        ring: freshRing(),
        ledger,
        backlog,
        distill: async () => { throw new Error('malformed provider output'); },
      },
      { topicId: 1, text: 'x', fromUser: true, deterministicWeight: 3, isLearningSignal: true },
    );
    expect(decision).toBe('distill-dropped');
    expect(backlog.count()).toBe(0);
  });

  it('no backlog wired → capacity throw still drops (old behavior preserved)', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    const decision = await captureAndDistill(
      {
        ring: freshRing(),
        ledger,
        backlog: null,
        distill: async () => { throw new Error('LLM daily spend cap exceeded'); },
      },
      { topicId: 1, text: 'x', fromUser: true, deterministicWeight: 3, isLearningSignal: true },
    );
    expect(decision).toBe('distill-dropped');
  });

  it('a backlog enqueue fault falls back to the old drop (never throws into the seam)', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    const throwingBacklog = { enqueue: () => { throw new Error('disk full'); } } as unknown as CorrectionCaptureBacklog;
    const promise = captureAndDistill(
      {
        ring: freshRing(),
        ledger,
        backlog: throwingBacklog,
        distill: async () => { throw new Error('429 rate limit'); },
      },
      { topicId: 1, text: 'x', fromUser: true, deterministicWeight: 3, isLearningSignal: true },
    );
    await expect(promise).resolves.toBe('distill-dropped');
  });
});

describe('drainBacklog — off-hot-path, breaker-gated retry', () => {
  let ledger: CorrectionLedger | null = null;
  let backlog: CorrectionCaptureBacklog | null = null;
  afterEach(() => { ledger?.close(); backlog?.close(); ledger = null; backlog = null; });

  function seedOne() {
    backlog!.enqueue({ topicId: 7, turns: [{ fromUser: true, text: 'lead with the action', at: 0 }], deterministicWeight: 3 });
  }

  it('is SKIPPED while the breaker is open — no claim, no distill', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    seedOne();
    const distill = vi.fn(async () => '{}');
    const result = await drainBacklog(
      { backlog, ledger, distill, llmAvailable: () => false },
      5,
    );
    expect(result.skipped).toBe('breaker-open');
    expect(distill).not.toHaveBeenCalled();
    expect(backlog.count()).toBe(1); // entry untouched
  });

  it('drains a backlogged capture into the ledger when the LLM is available, then deletes the row', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    seedOne();
    const distill = vi.fn(async () =>
      JSON.stringify({ learning: 'lead with the action', kind: 'user-preference', llm_confidence: 0.9, scrubbed_summary: 'lead with the action' }),
    );
    const result = await drainBacklog(
      { backlog, ledger, distill, llmAvailable: () => true },
      5,
    );
    expect(result.recorded).toBe(1);
    expect(backlog.count()).toBe(0);     // distilled → deleted
    expect(ledger.countRecords()).toBe(1);
  });

  it.each(['at once', 'from the waiting list'])('stores the number of the correcting message, %s', async (way) => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    const stored = vi.spyOn(ledger, 'record');
    const ring = freshRing();
    const answer = async () => JSON.stringify({ learning: 'show the newest list', kind: 'user-preference', llm_confidence: 0.9, scrubbed_summary: 'newest list' });
    const deps = { ring, ledger, backlog, distill: way === 'at once' ? answer : async () => { throw new LlmCircuitOpenError(1000); } };
    const turn = { topicId: 7, deterministicWeight: 0, isLearningSignal: false };
    await captureAndDistill(deps, { ...turn, messageId: 11, text: 'Please show me the list.', fromUser: true });
    await captureAndDistill(deps, { ...turn, messageId: 12, text: 'Here it is.', fromUser: false });
    await captureAndDistill(deps, { topicId: 7, messageId: 13, text: 'The list still shows yesterday.', fromUser: true, deterministicWeight: 3, isLearningSignal: true });
    // Said after the correction: never the number that is stored.
    await captureAndDistill(deps, { ...turn, messageId: 14, text: 'Thank you.', fromUser: true });
    if (way !== 'at once') expect((await drainBacklog({ backlog, ledger, distill: answer, llmAvailable: () => true }, 5)).recorded).toBe(1);
    expect(stored).toHaveBeenCalledTimes(1);
    expect(stored.mock.calls[0]![0]).toMatchObject({ topicId: 7, messageId: 13 });
  });

  it('a waiting correction without a number gets none from an earlier message', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    const stored = vi.spyOn(ledger, 'record');
    backlog.enqueue({ topicId: 7, deterministicWeight: 3, turns: [
      { fromUser: true, text: 'Please show me the list.', at: 0, messageId: 11 },
      { fromUser: true, text: 'The list still shows yesterday.', at: 0 },
    ] });
    await drainBacklog({ backlog, ledger, llmAvailable: () => true,
      distill: async () => JSON.stringify({ learning: 'show the newest list', kind: 'user-preference', llm_confidence: 0.9, scrubbed_summary: 'newest list' }) }, 5);
    expect(stored).toHaveBeenCalledTimes(1);
    expect(stored.mock.calls[0]![0].messageId).toBeNull();
  });

  it('a failed drain distill bumps the attempt (entry retained until exhausted)', async () => {
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:', maxRetries: 3, minRetryGapMs: 0 });
    seedOne();
    const distill = vi.fn(async () => { throw new Error('LLM daily spend cap exceeded'); });
    const result = await drainBacklog(
      { backlog, ledger, distill, llmAvailable: () => true },
      5,
    );
    expect(result.failed).toBe(1);
    expect(result.dropped).toBe(0);
    expect(backlog.count()).toBe(1); // retained
  });

  it('off-hot-path + fail-open: never throws even if the ledger record path faults', async () => {
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:' });
    seedOne();
    const brokenLedger = { record: () => { throw new Error('ledger boom'); } } as unknown as CorrectionLedger;
    const distill = async () =>
      JSON.stringify({ learning: 'x', kind: 'user-preference', llm_confidence: 1, scrubbed_summary: 's' });
    const promise = drainBacklog(
      { backlog, ledger: brokenLedger, distill, llmAvailable: () => true },
      5,
    );
    await expect(promise).resolves.toBeDefined();
  });

  it('prunes expired entries before draining (TTL bound)', async () => {
    let clock = 100_000;
    ledger = new CorrectionLedger({ dbPath: ':memory:', machineId: 't' });
    backlog = new CorrectionCaptureBacklog({ dbPath: ':memory:', now: () => clock });
    backlog.enqueue({ topicId: 1, turns: [{ fromUser: true, text: 'stale', at: 0 }], deterministicWeight: 1, capturedAt: 1_000 });
    const distill = vi.fn(async () => '{}');
    const result = await drainBacklog(
      { backlog, ledger, distill, llmAvailable: () => true, ttlMs: 5_000 },
      5,
    );
    expect(result.pruned).toBe(1);
    expect(backlog.count()).toBe(0);
    expect(distill).not.toHaveBeenCalled(); // pruned away before claim
  });
});
