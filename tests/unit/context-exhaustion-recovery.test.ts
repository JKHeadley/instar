import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// Mock the detector modules before importing SessionRecovery
vi.mock('../../src/monitoring/stall-detector.js', () => ({
  detectToolCallStall: vi.fn(() => null),
  DEFAULT_TOOL_THRESHOLDS: {},
}));

vi.mock('../../src/monitoring/crash-detector.js', () => ({
  detectCrashedSession: vi.fn(() => null),
  detectErrorLoop: vi.fn(() => null),
}));

vi.mock('../../src/monitoring/jsonl-truncator.js', () => ({
  truncateJsonlToSafePoint: vi.fn(),
}));

import { SessionRecovery, type SessionRecoveryDeps } from '../../src/monitoring/SessionRecovery.js';
import { classifySessionDeath, detectContextExhaustion, matchPatterns } from '../../src/monitoring/QuotaExhaustionDetector.js';

/**
 * Context Exhaustion Recovery tests.
 *
 * Validates that the system detects "conversation too long" errors
 * (which masquerade as quota errors) and recovers by killing the
 * session and respawning fresh with telegram history context.
 */

function createMockDeps(overrides: Partial<SessionRecoveryDeps> = {}): SessionRecoveryDeps {
  return {
    isSessionAlive: vi.fn(() => true),
    killSession: vi.fn(),
    respawnSession: vi.fn(async () => {}),
    getPanePid: vi.fn(() => null),
    ...overrides,
  };
}

let tmpDir: string;

function makeTmpDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ctx-exhaustion-test-'));
  fs.mkdirSync(path.join(dir, '.instar'), { recursive: true });
  return dir;
}

async function runWithTimers<T>(fn: () => Promise<T>): Promise<T> {
  const promise = fn();
  // Advance past the 7s grace window used by context-exhaustion recovery's
  // in-flight reply capture plus the 3s legacy fallback sleep.
  await vi.advanceTimersByTimeAsync(10000);
  return promise;
}

// ============================================================================
// QuotaExhaustionDetector — pattern detection
// ============================================================================

describe('QuotaExhaustionDetector — context exhaustion patterns', () => {
  it('detects "conversation too long" in tmux output', () => {
    const result = detectContextExhaustion(
      'Error during compaction: Error: Conversation too long. Press esc twice to go up a few messages and try again.'
    );
    expect(result.matched).toBe(true);
    expect(result.confidence).toBe('high');
  });

  it('detects "conversation is too long" when CLI-framed', () => {
    const result = detectContextExhaustion(
      'Error: Conversation is too long. Press esc twice to go up a few messages and try again.'
    );
    expect(result.matched).toBe(true);
    expect(result.confidence).toBe('high');
  });

  // FALSE-POSITIVE GUARD (RUN-2 2026-06-06 topic 13435 flood): the bare phrase as
  // CONTENT — not the framed CLI error — must NOT be detected. Without this, a
  // session that merely discusses the failure mode (or the recovery notice this
  // detector itself emits) re-trips detection and floods the user.
  it('does NOT detect the bare phrase without CLI error framing (content, not a live error)', () => {
    expect(detectContextExhaustion('conversation is too long').matched).toBe(false);
    expect(detectContextExhaustion('conversation too long').matched).toBe(false);
  });

  it('does NOT detect the recovery notice text (self-amplification guard)', () => {
    const notice = 'Session hit "conversation too long" and can\'t continue. Send a new message to start a fresh session with your recent history.';
    expect(detectContextExhaustion(notice).matched).toBe(false);
  });

  it('does NOT detect an agent narrating the failure mode', () => {
    const narration = 'Diagnosed the flood: the detector substring-matches "conversation too long" anywhere in the pane, so my own work mentioning it keeps re-tripping it.';
    expect(detectContextExhaustion(narration).matched).toBe(false);
  });

  it('DOES detect a real error even when the pane also contains narration of the phrase', () => {
    const mixed = 'earlier I wrote about conversation too long handling...\n' +
      'Error during compaction: Error: Conversation too long. Press esc twice to go up a few messages and try again.';
    const result = detectContextExhaustion(mixed);
    expect(result.matched).toBe(true);
    expect(result.confidence).toBe('high');
  });

  it('detects "error during compaction.*too long"', () => {
    const result = detectContextExhaustion(
      'Error during compaction: Error: Conversation too long'
    );
    expect(result.matched).toBe(true);
    expect(result.confidence).toBe('high');
  });

  it('detects "press esc twice to go up a few messages"', () => {
    const result = detectContextExhaustion(
      'Press esc twice to go up a few messages and try again.'
    );
    expect(result.matched).toBe(true);
    // This pattern alone is medium confidence (not a strong signal by itself)
    expect(result.confidence).toBe('medium');
  });

  it('does not latch on a soft wording that is only text (CMT-5047, 16 Dec 2026)', () => {
    // A bare sentence, an indented pasted agent message and a draft line in the input box are content.
    expect(detectContextExhaustion('context limit exceeded').matched).toBe(false);
    expect(detectContextExhaustion('  Since 13:13 Justin has been told the Chief is at its context limit and cannot reply.').matched).toBe(false);
    expect(detectContextExhaustion('› the session is latched at its context limit, please check').matched).toBe(false);
    expect(detectContextExhaustion('  my context window is getting full').matched).toBe(false);
    // Prose that merely starts with "error", and ordinary tool output under the tool-output mark (non-author review).
    expect(detectContextExhaustion('Error handling for context limits is covered by tests').matched).toBe(false);
    expect(detectContextExhaustion('  ⎿  The context limit check passed').matched).toBe(false);
  });

  it('still detects a soft wording on a line the CLI renders as an error', () => {
    expect(detectContextExhaustion('■ Codex ran out of room in the model context window; maximum context reached.').matched).toBe(true);
    expect(detectContextExhaustion('  ⎿  Context limit reached · /compact or /clear to continue').matched).toBe(true);
    expect(detectContextExhaustion('Context limit reached · /compact or /clear to continue').matched).toBe(true);
    expect(detectContextExhaustion('Error: context limit exceeded').matched).toBe(true);
  });

  it('returns false for normal output', () => {
    const result = detectContextExhaustion('Session ended. Goodbye!');
    expect(result.matched).toBe(false);
  });

  it('returns false for empty output', () => {
    const result = detectContextExhaustion('');
    expect(result.matched).toBe(false);
  });

  it('returns false for quota-related output', () => {
    const result = detectContextExhaustion('rate_limit_error: too many requests');
    expect(result.matched).toBe(false);
  });
});

describe('classifySessionDeath — context exhaustion vs quota', () => {
  it('classifies "conversation too long" as context_exhausted, not quota', () => {
    const result = classifySessionDeath(
      'Error during compaction: Error: Conversation too long. Press esc twice to go up a few messages and try again.\n' +
      "You're out of extra usage - resets 10pm (America/Los_Angeles)"
    );
    // Even though quota patterns might also be present, context_exhausted
    // should not be confused with quota_exhaustion
    // Note: "out of extra usage" doesn't match quota patterns, so context wins
    expect(result.cause).toBe('context_exhausted');
    expect(result.confidence).toBe('high');
  });

  it('classifies pure quota output as quota_exhaustion', () => {
    const result = classifySessionDeath(
      'overloaded_error: rate limit exceeded'
    );
    expect(result.cause).toBe('quota_exhaustion');
  });

  it('classifies pure context output with high confidence', () => {
    const result = classifySessionDeath(
      'Error during compaction: Error: Conversation too long'
    );
    expect(result.cause).toBe('context_exhausted');
    expect(result.confidence).toBe('high');
  });
});

// ============================================================================
// SessionRecovery — context exhaustion recovery
// ============================================================================

describe('SessionRecovery — context exhaustion', () => {
  let recovery: SessionRecovery;
  let deps: SessionRecoveryDeps;

  beforeEach(() => {
    vi.useFakeTimers();
    tmpDir = makeTmpDir();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    try {
      SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/context-exhaustion-recovery.test.ts:164' });
    } catch { /* cleanup best-effort */ }
  });

  it('detects context exhaustion from tmux output and recovers', async () => {
    const captureSessionOutput = vi.fn(() =>
      'Error during compaction: Error: Conversation too long. Press esc twice to go up a few messages and try again.'
    );
    const respawnSessionFresh = vi.fn(async () => {});

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const events: any[] = [];
    recovery.on('recovery:context_exhaustion', (data) => events.push(data));

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(result.failureType).toBe('context_exhaustion');
    expect(result.message).toContain('context exhaustion');
    expect(result.message).toContain('fresh session spawned');
    expect(deps.killSession).toHaveBeenCalledWith('stuck-session');
    expect(respawnSessionFresh).toHaveBeenCalledWith(
      1,
      'stuck-session',
      expect.stringContaining('context window limit'),
    );
    expect(events).toHaveLength(1);
    expect(events[0].topicId).toBe(1);
  });

  it('falls back to normal respawnSession when respawnSessionFresh is not provided', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      // No respawnSessionFresh — should use respawnSession
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(result.failureType).toBe('context_exhaustion');
    expect(deps.respawnSession).toHaveBeenCalled();
  });

  it('does not detect context exhaustion for dead sessions', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => false), // Session is dead
      captureSessionOutput,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await recovery.checkAndRecover(1, 'dead-session');

    // Context exhaustion detection only runs for alive sessions
    expect(result.failureType).not.toBe('context_exhaustion');
  });

  it('does not detect context exhaustion without captureSessionOutput dep', async () => {
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      // No captureSessionOutput
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await recovery.checkAndRecover(1, 'stuck-session');

    // Should fall through to no-JSONL path
    expect(result.failureType).not.toBe('context_exhaustion');
    expect(result.message).toBe('No JSONL found');
  });

  it('respects cooldown between context exhaustion recovery attempts', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');
    const respawnSessionFresh = vi.fn(async () => {});

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
    });
    // 15-minute cooldown
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 15 * 60 * 1000 }, deps);

    // First attempt should succeed
    const result1 = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result1.recovered).toBe(true);

    // Second attempt should be blocked by cooldown
    const result2 = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result2.recovered).toBe(false);
    expect(result2.message).toContain('cooldown');
  });

  it('respects maxAttempts for context exhaustion recovery', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');
    const respawnSessionFresh = vi.fn(async () => {});

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
    });
    // No cooldown, max 2 attempts
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0, maxAttempts: 2 }, deps);

    const result1 = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result1.recovered).toBe(true);
    expect(result1.attemptNumber).toBe(1);

    const result2 = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result2.recovered).toBe(true);
    expect(result2.attemptNumber).toBe(2);

    // Third attempt should be blocked
    const result3 = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result3.recovered).toBe(false);
    expect(result3.failureType).toBe('context_exhaustion');
  });

  it('runs context exhaustion check before JSONL-based checks', async () => {
    // When both context exhaustion AND stall are present, context exhaustion wins
    // because it runs first and the session should be respawned fresh, not resumed
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');
    const respawnSessionFresh = vi.fn(async () => {});

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    // Context exhaustion should win even if stall detector would also fire
    expect(result.failureType).toBe('context_exhaustion');
    expect(respawnSessionFresh).toHaveBeenCalled();
  });

  it('logs context exhaustion recovery events', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    // Check event log
    const eventLogPath = path.join(tmpDir, '.instar', 'recovery-events.jsonl');
    expect(fs.existsSync(eventLogPath)).toBe(true);

    const entries = fs.readFileSync(eventLogPath, 'utf-8').trim().split('\n').map(l => JSON.parse(l));
    expect(entries).toHaveLength(1);
    expect(entries[0].failureType).toBe('context_exhaustion');
    expect(entries[0].recovered).toBe(true);
    expect(entries[0].topicId).toBe(1);
  });

  it('getStats includes context exhaustion counts', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0 }, deps);

    await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    const stats = recovery.getStats(0);
    expect(stats.attempts.contextExhaustion).toBe(1);
    expect(stats.successes.contextExhaustion).toBe(1);
  });

  it('persists a timestamped per-topic wedge latch and reuses it after the banner scrolls away', async () => {
    let output = 'Conversation too long. Press esc twice to go up a few messages and try again.';
    let active = true;
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => output),
      hasActiveProcesses: vi.fn(() => active),
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0 }, deps);

    const deferred = await recovery.checkAndRecover(42, 'stuck-session');
    expect(deferred.deferred).toBe(true);
    expect(recovery.hasContextWedgedSeen(42)).toBe(true);
    const latchedState = JSON.parse(fs.readFileSync(path.join(tmpDir, '.instar', 'recovery-state.json'), 'utf-8'));
    expect(latchedState.wedgedSeen['42']).toMatchObject({
      firstSeenAt: expect.any(Number),
    });
    // Deferring is not a recovery attempt.
    expect(latchedState.attempts['context:stuck-session']).toBeUndefined();

    output = 'ordinary prompt output; original banner has scrolled away';
    active = false;
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0 }, deps);
    expect(recovery.hasContextWedgedSeen(42)).toBe(true);

    const recovered = await runWithTimers(() => recovery.checkAndRecover(42, 'stuck-session'));
    expect(recovered.recovered).toBe(true);
    expect(recovered.failureType).toBe('context_exhaustion');
    expect(recovery.hasContextWedgedSeen(42)).toBe(false);
    const clearedState = JSON.parse(fs.readFileSync(path.join(tmpDir, '.instar', 'recovery-state.json'), 'utf-8'));
    expect(clearedState.wedgedSeen).toEqual({});
    expect(clearedState.attempts['context:stuck-session']).toMatchObject({ count: 1 });
  });

  it('uses transcript growth as context-wall work evidence without spending an attempt', async () => {
    let probe = { resolved: true, path: '/tmp/session.jsonl', size: 100, mtime: 10 };
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.'),
      hasActiveProcesses: vi.fn(() => true),
      probeTranscript: vi.fn(() => probe),
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0 }, deps);

    const first = await recovery.checkAndRecover(42, 'stuck-session');
    expect(first.deferred).toBe(true);

    probe = { ...probe, size: 125, mtime: 20 };
    const growing = await recovery.checkAndRecover(42, 'stuck-session');
    expect(growing.deferred).toBe(true);
    expect(growing.message).toMatch(/transcript is still growing/i);

    const state = JSON.parse(fs.readFileSync(path.join(tmpDir, '.instar', 'recovery-state.json'), 'utf-8'));
    expect(state.attempts['context:stuck-session']).toBeUndefined();
    expect(deps.killSession).not.toHaveBeenCalled();
  });

  it('recovers a static transcript even when leftover helper processes exist', async () => {
    const probe = { resolved: true, path: '/tmp/session.jsonl', size: 100, mtime: 10 };
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.'),
      hasActiveProcesses: vi.fn(() => true),
      probeTranscript: vi.fn(() => probe),
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0 }, deps);

    expect((await recovery.checkAndRecover(42, 'stuck-session')).deferred).toBe(true);
    const recovered = await runWithTimers(() => recovery.checkAndRecover(42, 'stuck-session'));

    expect(recovered.recovered).toBe(true);
    expect(deps.killSession).toHaveBeenCalledWith('stuck-session');
    expect(respawnSessionFresh).toHaveBeenCalled();
  });

  it('forces recovery after the 30-minute latch ceiling even when transcript evidence stays unknown', async () => {
    let now = 1_000;
    const unresolved = { resolved: false, path: '', size: 0, mtime: 0 };
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.'),
      hasActiveProcesses: vi.fn(() => true),
      probeTranscript: vi.fn(() => unresolved),
      respawnSessionFresh,
      now: () => now,
    });
    recovery = new SessionRecovery({
      enabled: true,
      projectDir: tmpDir,
      cooldownMs: 0,
      contextExhaustionDeferralCeilingMs: 30 * 60_000,
    }, deps);

    expect((await recovery.checkAndRecover(42, 'stuck-session')).deferred).toBe(true);
    now += 30 * 60_000 + 1;
    const recovered = await runWithTimers(() => recovery.checkAndRecover(42, 'stuck-session'));

    expect(recovered.recovered).toBe(true);
    expect(deps.killSession).toHaveBeenCalledWith('stuck-session');
    expect(respawnSessionFresh).toHaveBeenCalled();
  });

  it('loads the legacy true-only latch without clearing the episode', () => {
    const stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(
      path.join(stateDir, 'recovery-state.json'),
      JSON.stringify({ attempts: {}, wedgedSeen: { '77': true } }),
    );
    deps = createMockDeps();
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    expect(recovery.hasContextWedgedSeen(77)).toBe(true);
    expect(recovery.getContextWedgedFirstSeenAt(77)).toEqual(expect.any(Number));
  });

  it('supports explicit manual clearing without a clock or inferred pane validation', () => {
    deps = createMockDeps();
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    recovery.markContextWedgedSeen(7);
    expect(recovery.hasContextWedgedSeen(7)).toBe(true);
    recovery.clearContextWedgedSeen(7);
    expect(recovery.hasContextWedgedSeen(7)).toBe(false);
  });

  // ==========================================================================
  // In-flight reply capture — prevents the fresh session from duplicating
  // a reply that the dying session had already sent but hadn't yet committed
  // to topic history at respawn time.
  //
  // Reproduction of the 2026-04-15 bug where new me re-answered an "older
  // path" question because the snapshot taken at T+3s didn't include the old
  // me's reply that landed at T+5s.
  // ==========================================================================

  it('captures an in-flight reply that lands during the grace window and puts it in the recovery prompt', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');
    const respawnSessionFresh = vi.fn(async () => {});

    // Simulate the dying session's reply landing in topic history at T+4s
    // (after kill, during grace window, before respawn).
    const detectedAt = Date.now();
    let callCount = 0;
    const getRecentTopicMessages = vi.fn((_topicId: number, _limit: number) => {
      callCount++;
      // First 3 polls return only user messages (reply hasn't committed yet)
      // After that, the in-flight reply appears
      if (callCount < 3) {
        return [
          { text: 'user asked a question', fromUser: true, timestamp: detectedAt - 1000 },
        ];
      }
      return [
        { text: 'user asked a question', fromUser: true, timestamp: detectedAt - 1000 },
        {
          text: 'in-flight agent reply that was mid-generation when context exhausted',
          fromUser: false,
          timestamp: detectedAt + 4000,
        },
      ];
    });

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
      getRecentTopicMessages,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(result.message).toContain('in-flight reply captured');

    // The recovery prompt passed to respawn must contain the captured reply
    expect(respawnSessionFresh).toHaveBeenCalled();
    const promptArg = (respawnSessionFresh.mock.calls[0] as any[])[2] as string;
    expect(promptArg).toContain('in-flight agent reply that was mid-generation');
    expect(promptArg).toContain('ALREADY SENT');
    expect(promptArg).toContain('do NOT repeat');
  });

  it('recovers normally when no in-flight reply lands during grace window', async () => {
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');
    const respawnSessionFresh = vi.fn(async () => {});

    // getRecentTopicMessages always returns only an old user message — no new agent reply
    const detectedAt = Date.now();
    const getRecentTopicMessages = vi.fn(() => [
      { text: 'user question', fromUser: true, timestamp: detectedAt - 2000 },
    ]);

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
      getRecentTopicMessages,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(result.message).not.toContain('in-flight reply captured');

    const promptArg = (respawnSessionFresh.mock.calls[0] as any[])[2] as string;
    expect(promptArg).not.toContain('ALREADY SENT');
    expect(promptArg).toContain('context window limit');
  });

  it('ignores agent messages older than the detection timestamp (pre-existing replies)', async () => {
    // Regression guard: we must only capture replies that land AFTER the
    // exhaustion was detected. A reply the user sees in history from 10
    // seconds before the failure is not "in-flight."
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');
    const respawnSessionFresh = vi.fn(async () => {});

    const detectedAt = Date.now();
    const getRecentTopicMessages = vi.fn(() => [
      { text: 'old agent reply from before the failure', fromUser: false, timestamp: detectedAt - 10000 },
    ]);

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
      getRecentTopicMessages,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(result.message).not.toContain('in-flight reply captured');

    const promptArg = (respawnSessionFresh.mock.calls[0] as any[])[2] as string;
    expect(promptArg).not.toContain('old agent reply');
  });

  it('falls back to a 3s static delay when getRecentTopicMessages is not wired', async () => {
    // Preserves prior behavior when the dep is absent (e.g., pre-wire servers).
    const captureSessionOutput = vi.fn(() => 'Conversation too long. Press esc twice to go up a few messages and try again.');
    const respawnSessionFresh = vi.fn(async () => {});

    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput,
      respawnSessionFresh,
      // getRecentTopicMessages intentionally omitted
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    // Without the dep, it still works — just no in-flight capture
    expect(result.message).not.toContain('in-flight reply captured');
  });
});

// ============================================================================
// matchPatterns — exported utility
// ============================================================================

describe('matchPatterns', () => {
  it('matches regex patterns', () => {
    expect(matchPatterns('context limit exceeded', ['context.*limit'])).toBe('context.*limit');
  });

  it('returns null when no patterns match', () => {
    expect(matchPatterns('hello world', ['context.*limit', 'conversation too long'])).toBeNull();
  });

  it('falls back to string matching for invalid regex', () => {
    // A pattern with unbalanced brackets would fail as regex
    expect(matchPatterns('test [broken', ['[broken'])).toBe('[broken');
  });
});

// ============================================================================
// SessionRecovery — /compact escalation (rung 1, non-destructive)
// 2026-06-06: the missing rung. Before the destructive fresh respawn, press
// /compact for a session genuinely stuck at the context wall, preserving the
// conversation. Falls through to fresh respawn only if /compact can't clear it.
// ============================================================================

describe('SessionRecovery — /compact escalation before fresh respawn', () => {
  let recovery: SessionRecovery;
  let deps: SessionRecoveryDeps;

  beforeEach(() => {
    vi.useFakeTimers();
    tmpDir = makeTmpDir();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    try {
      SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/context-exhaustion-recovery.test.ts:compact-escalation' });
    } catch { /* best-effort */ }
  });

  const WALL = 'Error: Conversation too long. Press esc twice to go up a few messages and try again.';

  it('/compact clears the wall → recovered WITHOUT killing/respawning (conversation preserved)', async () => {
    const attemptCompaction = vi.fn(async () => ({ cleared: true }));
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => WALL),
      hasActiveProcesses: vi.fn(() => false), // genuinely idle at the wall
      attemptCompaction,
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(result.message).toContain('/compact');
    expect(result.message).toMatch(/conversation preserved/i);
    expect(attemptCompaction).toHaveBeenCalledWith('stuck-session', 1);
    // The whole point: no destructive action when /compact worked.
    expect(deps.killSession).not.toHaveBeenCalled();
    expect(respawnSessionFresh).not.toHaveBeenCalled();
  });

  it('/compact fails to clear → falls through to the destructive fresh respawn', async () => {
    const attemptCompaction = vi.fn(async () => ({ cleared: false, reason: 'compaction-error' }));
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => WALL),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction,
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(attemptCompaction).toHaveBeenCalledTimes(1);
    expect(result.recovered).toBe(true); // recovered, but via the fresh respawn
    expect(result.message).toContain('fresh session spawned');
    expect(deps.killSession).toHaveBeenCalledWith('stuck-session');
    expect(respawnSessionFresh).toHaveBeenCalled();
  });

  it('does NOT /compact a working session (active children → defer, not compact)', async () => {
    const attemptCompaction = vi.fn(async () => ({ cleared: true }));
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => WALL),
      hasActiveProcesses: vi.fn(() => true), // working at 100% — must not be compacted
      attemptCompaction,
      respawnSessionFresh: vi.fn(async () => {}),
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'busy-session'));

    expect(attemptCompaction).not.toHaveBeenCalled();
    expect(result.deferred).toBe(true);
    expect(deps.killSession).not.toHaveBeenCalled();
  });

  it('a latched topic past the 30-minute ceiling whose screen shows a turn in progress is deferred: no /compact, no kill, no attempt spent (15 Dec 2026)', async () => {
    let now = 1_000;
    const unresolved = { resolved: false, path: '', size: 0, mtime: 0 };
    const attemptCompaction = vi.fn(async () => ({ cleared: true }));
    // The latch is set by the real CLI error shape. The plain-text pane this case used before no longer
    // latches (proved by the next case); the later idle pane stays plain so recovery rests on the saved latch.
    let pane = WALL;
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => pane),
      hasActiveProcesses: vi.fn(() => false),
      probeTranscript: vi.fn(() => unresolved),
      attemptCompaction,
      respawnSessionFresh: vi.fn(async () => {}),
      now: () => now,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0, maxAttempts: 1, contextExhaustionDeferralCeilingMs: 30 * 60_000 }, deps);

    expect((await recovery.checkAndRecover(4412, 'busy-codex-session')).deferred).toBe(true);
    now += 30 * 60_000 + 1;
    pane = '• Working (78m 12s • esc to interrupt)';
    const result = await runWithTimers(() => recovery.checkAndRecover(4412, 'busy-codex-session'));

    expect(result).toMatchObject({ recovered: false, deferred: true, failureType: 'context_exhaustion' });
    expect(result.message).toMatch(/turn in progress/);
    expect(attemptCompaction).not.toHaveBeenCalled();
    expect(deps.killSession).not.toHaveBeenCalled();
    // No attempt was spent: with maxAttempts 1, the session can still be recovered once it is idle.
    pane = 'agent message: the context window is full of old notes';
    const later = await runWithTimers(() => recovery.checkAndRecover(4412, 'busy-codex-session'));
    expect(attemptCompaction).toHaveBeenCalledTimes(1);
    expect(later.recovered).toBe(true);
  });

  it('a plain-text pane that only names a full window never latches: no deferral, no /compact, no kill (16 Dec 2026)', async () => {
    const attemptCompaction = vi.fn(async () => ({ cleared: true }));
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => 'agent message: the context window is full of old notes'),
      hasActiveProcesses: vi.fn(() => false),
      probeTranscript: vi.fn(() => ({ resolved: false, path: '', size: 0, mtime: 0 })),
      attemptCompaction,
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0, maxAttempts: 1, contextExhaustionDeferralCeilingMs: 30 * 60_000 }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(4413, 'plain-text-session'));

    expect(result.failureType).not.toBe('context_exhaustion');
    expect(result.deferred).not.toBe(true);
    expect(attemptCompaction).not.toHaveBeenCalled();
    expect(deps.killSession).not.toHaveBeenCalled();
    expect(respawnSessionFresh).not.toHaveBeenCalled();
  });

  it('/compact not taken because a turn started meanwhile: deferred, never falls through to the kill', async () => {
    const attemptCompaction = vi.fn(async () => ({ cleared: false, reason: 'session-working' }));
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => WALL),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction,
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(attemptCompaction).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ recovered: false, deferred: true });
    expect(deps.killSession).not.toHaveBeenCalled();
    expect(respawnSessionFresh).not.toHaveBeenCalled();
  });

  it('a turn that starts between a failed /compact and the restart defers the restart (fresh screen check before the kill)', async () => {
    let calls = 0;
    const attemptCompaction = vi.fn(async () => ({ cleared: false, reason: 'timeout' }));
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => (calls++ < 2 ? WALL : `${WALL}\n• Working (3s • esc to interrupt)`)),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction,
      respawnSessionFresh: vi.fn(async () => {}),
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(attemptCompaction).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ recovered: false, deferred: true });
    expect(deps.killSession).not.toHaveBeenCalled();
  });

  it('a thrown /compact still gets the fresh screen check before the restart', async () => {
    let calls = 0;
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => (calls++ < 2 ? WALL : '✻ Thinking… (1s · esc to interrupt)')),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction: vi.fn(async () => { throw new Error('tmux gone'); }),
      respawnSessionFresh: vi.fn(async () => {}),
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result.deferred).toBe(true);
    expect(deps.killSession).not.toHaveBeenCalled();
  });

  it('/compact withheld before sending spends no attempt and emits no action; with maxAttempts 1 a later idle check still recovers', async () => {
    const attemptCompaction = vi.fn()
      .mockResolvedValueOnce({ cleared: false, reason: 'withheld-working' })
      .mockResolvedValueOnce({ cleared: true });
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => WALL),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction,
      respawnSessionFresh: vi.fn(async () => {}),
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0, maxAttempts: 1 }, deps);
    const actions: unknown[] = [];
    recovery.on('recovery:context_exhaustion', (e) => actions.push(e));

    const first = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(first).toMatchObject({ recovered: false, deferred: true });
    expect(actions).toHaveLength(0);

    const second = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(second.recovered).toBe(true);
    expect(attemptCompaction).toHaveBeenCalledTimes(2);
    expect(actions).toHaveLength(1);
    expect(deps.killSession).not.toHaveBeenCalled();
  });

  it('an unreadable screen (null, whitespace, or a capture that throws) at the restart check defers and spends no attempt when nothing was sent', async () => {
    for (const late of [() => null, () => '  \n ', () => { throw new Error('tmux gone'); }]) {
      let calls = 0;
      deps = createMockDeps({
        isSessionAlive: vi.fn(() => true),
        captureSessionOutput: vi.fn(() => (calls++ < 2 ? WALL : late())) as SessionRecoveryDeps['captureSessionOutput'],
        hasActiveProcesses: vi.fn(() => false),
        respawnSessionFresh: vi.fn(async () => {}),
      });
      recovery = new SessionRecovery({ enabled: true, projectDir: makeTmpDir(), cooldownMs: 0, maxAttempts: 1 }, deps);
      const actions: unknown[] = [];
      recovery.on('recovery:context_exhaustion', (e) => actions.push(e));

      const first = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
      expect(first).toMatchObject({ recovered: false, deferred: true });
      expect(first.message).toMatch(/could not be read/);
      expect(deps.killSession).not.toHaveBeenCalled();
      expect(actions).toHaveLength(0);
      // The sole attempt was given back: once the screen reads idle, recovery proceeds.
      (deps.captureSessionOutput as ReturnType<typeof vi.fn>).mockImplementation(() => WALL);
      const second = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
      expect(second.recovered).toBe(true);
      expect(deps.killSession).toHaveBeenCalledTimes(1);
      expect(actions).toHaveLength(1);
    }
  });

  it('no /compact available, idle at first and busy before the restart: defers, no event, the sole attempt is kept for later', async () => {
    let calls = 0;
    let pane = () => (calls++ < 2 ? WALL : `${WALL}\n• Working (3s • esc to interrupt)`);
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => pane()),
      hasActiveProcesses: vi.fn(() => false),
      respawnSessionFresh: vi.fn(async () => {}),
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir, cooldownMs: 0, maxAttempts: 1 }, deps);
    const actions: unknown[] = [];
    recovery.on('recovery:context_exhaustion', (e) => actions.push(e));

    expect((await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'))).deferred).toBe(true);
    expect(actions).toHaveLength(0);
    pane = () => WALL;
    expect((await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'))).recovered).toBe(true);
    expect(actions).toHaveLength(1);
  });

  it('an unreadable screen at the start defers before anything is reserved or sent', async () => {
    let calls = 0;
    const attemptCompaction = vi.fn(async () => ({ cleared: true, sent: 'yes' as const }));
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      // The wall is detected on the first capture; the start check reads blank.
      captureSessionOutput: vi.fn(() => (calls++ < 1 ? WALL : '   ')),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result.deferred).toBe(true);
    expect(attemptCompaction).not.toHaveBeenCalled();
    expect(deps.killSession).not.toHaveBeenCalled();
  });

  it('a send that may have happened (refused or thrown) keeps the attempt and emits no action; a busy screen then defers the restart', async () => {
    for (const compactionImpl of [
      async () => ({ cleared: false, reason: 'inject-failed', sent: 'maybe' as const }),
      async () => { throw new Error('pane write failed'); },
    ]) {
      let calls = 0;
      deps = createMockDeps({
        isSessionAlive: vi.fn(() => true),
        captureSessionOutput: vi.fn(() => (calls++ < 2 ? WALL : '✻ Thinking… (1s · esc to interrupt)')),
        hasActiveProcesses: vi.fn(() => false),
        attemptCompaction: vi.fn(compactionImpl),
        respawnSessionFresh: vi.fn(async () => {}),
      });
      recovery = new SessionRecovery({ enabled: true, projectDir: makeTmpDir(), cooldownMs: 0, maxAttempts: 1 }, deps);
      const actions: unknown[] = [];
      recovery.on('recovery:context_exhaustion', (e) => actions.push(e));

      const first = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
      expect(first.deferred).toBe(true);
      expect(actions).toHaveLength(0);
      expect(deps.killSession).not.toHaveBeenCalled();
      // The attempt stays spent: with maxAttempts 1 the next check does not act again.
      (deps.captureSessionOutput as ReturnType<typeof vi.fn>).mockImplementation(() => WALL);
      await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
      expect(deps.killSession).not.toHaveBeenCalled();
    }
  });

  it('a quote of "esc to interrupt" in older text above an idle wall does not block recovery', async () => {
    const quoted = ['agent: the footer reads "esc to interrupt" while a turn runs', ...Array.from({ length: 12 }, (_, n) => `line ${n}`), WALL].join('\n');
    const attemptCompaction = vi.fn(async () => ({ cleared: true }));
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => quoted),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));
    expect(result.recovered).toBe(true);
    expect(attemptCompaction).toHaveBeenCalledTimes(1);
  });

  it('back-compat: no attemptCompaction dep → straight to fresh respawn (unchanged)', async () => {
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => WALL),
      hasActiveProcesses: vi.fn(() => false),
      respawnSessionFresh,
      // attemptCompaction intentionally absent
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(result.message).toContain('fresh session spawned');
    expect(respawnSessionFresh).toHaveBeenCalled();
  });

  it('compaction throwing is non-fatal → falls through to fresh respawn', async () => {
    const attemptCompaction = vi.fn(async () => { throw new Error('inject blew up'); });
    const respawnSessionFresh = vi.fn(async () => {});
    deps = createMockDeps({
      isSessionAlive: vi.fn(() => true),
      captureSessionOutput: vi.fn(() => WALL),
      hasActiveProcesses: vi.fn(() => false),
      attemptCompaction,
      respawnSessionFresh,
    });
    recovery = new SessionRecovery({ enabled: true, projectDir: tmpDir }, deps);

    const result = await runWithTimers(() => recovery.checkAndRecover(1, 'stuck-session'));

    expect(result.recovered).toBe(true);
    expect(respawnSessionFresh).toHaveBeenCalled();
  });
});

// ============================================================================
// server.ts wiring (dead-code guard) — the attemptCompaction dep must be wired
// and must actually press /compact + verify, or the escalation is inert.
// ============================================================================

describe('SessionRecovery /compact escalation — server.ts wiring', () => {
  const serverSrc = fs.readFileSync(
    path.join(process.cwd(), 'src/commands/server.ts'),
    'utf-8',
  );

  it('wires attemptCompaction into the SessionRecovery deps', () => {
    expect(serverSrc).toContain('attemptCompaction:');
  });

  it('the wired callback delegates to the behavioral context-control composition', () => {
    expect(serverSrc).toContain('attemptCompaction: createContextCompactionAttempt(sessionManager, {');
    expect(serverSrc).toContain('conversationRegistry.mintForInbound(routingKey).id');
  });

  it('the behavioral context-control composition is imported in server.ts', () => {
    expect(serverSrc).toMatch(/import\s*\{[^}]*createContextCompactionAttempt[^}]*\}\s*from\s*'\.\.\/monitoring\/ContextCompactionControl\.js'/);
  });
});
