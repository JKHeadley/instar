/**
 * The Antigravity self-action brakes the convergence registry drives
 * (src/testing/selfActionRegistry.ts, agy-* entries): each is the real decision the
 * controller calls, tested on both sides of its boundary.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  AGY_VERIFICATION_RUN_BOOKED_USD,
  CREDIT_VERIFICATION_REASK_COOLOFF_MS,
  creditGrantRunDecision,
  creditReaskDecision,
  creditVerificationCallId,
} from '../../src/providers/adapters/antigravity-cli/creditVerification.js';
import { AGY_REPAIR_DEDUPE_MS, agyRepairEmitDue } from '../../src/providers/adapters/antigravity-cli/admission.js';
import {
  ANTIGRAVITY_QUOTA_READ_INTERVAL_MS,
  ANTIGRAVITY_READER_FAILOVER_STEP_MS,
  ANTIGRAVITY_REPLICATED_READING_FRESH_MS,
  agySignInHandOffNextAtMs,
  antigravityReadDueAfterMs,
} from '../../src/providers/adapters/antigravity-cli/quotaReader.js';
import { AGY_FRESH_ROOM_SKIP_MIN_GAP_MS, AGY_REPLAY_RETRY_BASE_MS, AGY_REPLAY_RETRY_MAX_MS, AgyHeldMessageStore, agyHeldReplayDecision, agyHeldReplayDue, agyHeldReplayPending } from '../../src/core/agyCapacityWait.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-self-action-'));
afterAll(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/antigravity-self-action-brakes.test.ts' }));
const T = 1_900_000_000_000;
const H = 3_600_000;

describe('credit verification: the grant run', () => {
  it('a run that did not verify cools off 7 days; a verified one does not block', () => {
    const last = { at: new Date(T).toISOString(), verified: false };
    expect(creditGrantRunDecision({ last, spentTodayUsd: 0, dailyUsd: 50, nowMs: T + CREDIT_VERIFICATION_REASK_COOLOFF_MS - 1 })).toBe('cooling-off');
    expect(creditGrantRunDecision({ last, spentTodayUsd: 0, dailyUsd: 50, nowMs: T + CREDIT_VERIFICATION_REASK_COOLOFF_MS })).toBe('run');
    expect(creditGrantRunDecision({ last: { ...last, verified: true }, spentTodayUsd: 0, dailyUsd: 50, nowMs: T + 1 })).toBe('run');
  });

  it('the daily discretionary cap: one more run must fit', () => {
    expect(creditGrantRunDecision({ last: null, spentTodayUsd: 50 - AGY_VERIFICATION_RUN_BOOKED_USD, dailyUsd: 50, nowMs: T })).toBe('run');
    expect(creditGrantRunDecision({ last: null, spentTodayUsd: 50 - AGY_VERIFICATION_RUN_BOOKED_USD + 0.01, dailyUsd: 50, nowMs: T })).toBe('over-budget');
  });

  it('the callId is per key and UTC day', () => {
    expect(creditVerificationCallId('k', T)).toBe(creditVerificationCallId('k', T + 60_000));
    expect(creditVerificationCallId('k', T)).not.toBe(creditVerificationCallId('k', T + 24 * H));
    expect(creditVerificationCallId('k', T)).not.toBe(creditVerificationCallId('k2', T));
  });
});

describe('credit verification: the owner re-ask', () => {
  it('holds without a fresh refusal, and for 7 days from the decline', () => {
    expect(creditReaskDecision({ sinceMs: T, lastNeedAtMs: null, nowMs: T + 30 * 24 * H })).toBe('hold');
    expect(creditReaskDecision({ sinceMs: T, lastNeedAtMs: T - 1, nowMs: T + 30 * 24 * H })).toBe('hold');
    expect(creditReaskDecision({ sinceMs: T, lastNeedAtMs: T + 1, nowMs: T + CREDIT_VERIFICATION_REASK_COOLOFF_MS - 1 })).toBe('hold');
    expect(creditReaskDecision({ sinceMs: T, lastNeedAtMs: T + 1, nowMs: T + CREDIT_VERIFICATION_REASK_COOLOFF_MS })).toBe('ask');
  });
});

describe('repair re-emit window', () => {
  it('first emit is due; again only after 30 minutes', () => {
    expect(agyRepairEmitDue(undefined, T)).toBe(true);
    expect(agyRepairEmitDue(T, T + AGY_REPAIR_DEDUPE_MS - 1)).toBe(false);
    expect(agyRepairEmitDue(T, T + AGY_REPAIR_DEDUPE_MS)).toBe(true);
    expect(agyRepairEmitDue(T, T + 1000, 1000)).toBe(true);
  });
});

describe('quota reader cadence and sign-in hand-off backoff', () => {
  it('the elected reader reads every 45 min; the others wait their place in line', () => {
    expect(antigravityReadDueAfterMs(0)).toBe(ANTIGRAVITY_QUOTA_READ_INTERVAL_MS);
    expect(antigravityReadDueAfterMs(1)).toBe(ANTIGRAVITY_REPLICATED_READING_FRESH_MS);
    expect(antigravityReadDueAfterMs(3)).toBe(ANTIGRAVITY_REPLICATED_READING_FRESH_MS + 2 * ANTIGRAVITY_READER_FAILOVER_STEP_MS);
  });

  it('1 h, 2 h, 4 h … capped at 24 h; a success clears it', () => {
    expect(agySignInHandOffNextAtMs(0, T)).toBe(0);
    expect(agySignInHandOffNextAtMs(1, T)).toBe(T + H);
    expect(agySignInHandOffNextAtMs(3, T)).toBe(T + 4 * H);
    expect(agySignInHandOffNextAtMs(6, T)).toBe(T + 24 * H);
    expect(agySignInHandOffNextAtMs(40, T)).toBe(T + 24 * H);
  });
});

describe('held-conversation replay backoff (D92)', () => {
  it('first replay always; then 1, 2, 4 … 30 minutes from the last try', () => {
    expect(agyHeldReplayDue({}, T)).toBe(true);
    expect(agyHeldReplayDue({ replayAttempts: 1, lastReplayAttemptAtMs: T }, T + AGY_REPLAY_RETRY_BASE_MS - 1)).toBe(false);
    expect(agyHeldReplayDue({ replayAttempts: 1, lastReplayAttemptAtMs: T }, T + AGY_REPLAY_RETRY_BASE_MS)).toBe(true);
    expect(agyHeldReplayDue({ replayAttempts: 3, lastReplayAttemptAtMs: T }, T + 4 * AGY_REPLAY_RETRY_BASE_MS - 1)).toBe(false);
    expect(agyHeldReplayDue({ replayAttempts: 20, lastReplayAttemptAtMs: T }, T + AGY_REPLAY_RETRY_MAX_MS - 1)).toBe(false);
    expect(agyHeldReplayDue({ replayAttempts: 20, lastReplayAttemptAtMs: T }, T + AGY_REPLAY_RETRY_MAX_MS)).toBe(true);
  });

  it('a genuine lift (a fresh reading with room, newer than the last try) replays at once, even after many tries', () => {
    const row = { replayAttempts: 20, lastReplayAttemptAtMs: T };
    expect(agyHeldReplayDue(row, T + 60_000, T + 30_000)).toBe(true);
  });

  it('the fresh-room skip is used at most once per 10 minutes per conversation (many accounts reporting room)', () => {
    const row = { replayAttempts: 20, lastReplayAttemptAtMs: T, lastFreshSkipAtMs: T };
    expect(agyHeldReplayDecision(row, T + 60_000, T + 30_000)).toBe('wait');
    expect(agyHeldReplayDecision({ ...row, lastFreshSkipAtMs: T + 60_000 - AGY_FRESH_ROOM_SKIP_MIN_GAP_MS }, T + 60_000, T + 30_000)).toBe('fresh-room');
  });

  it('blocker 3: a lift after the last try keeps the row pending, even with no or a future reset time', () => {
    expect(agyHeldReplayPending({ retryAtMs: null, lastLiftAtMs: T + 10, lastReplayAttemptAtMs: T }, T + 20)).toBe(true);
    expect(agyHeldReplayPending({ retryAtMs: T + H, lastLiftAtMs: T + 10, lastReplayAttemptAtMs: T }, T + 20)).toBe(true);
    expect(agyHeldReplayPending({ retryAtMs: null, lastLiftAtMs: T, lastReplayAttemptAtMs: T + 10 }, T + 20)).toBe(false); // already tried after it
    expect(agyHeldReplayPending({ retryAtMs: T + H }, T + 20)).toBe(false);
    expect(agyHeldReplayPending({ retryAtMs: T }, T + 20)).toBe(true);
    // ...and the backoff then decides when: delayed, not dropped.
    const row = { replayAttempts: 1, lastReplayAttemptAtMs: T };
    expect(agyHeldReplayDecision(row, T + 30_000)).toBe('wait');
    expect(agyHeldReplayDecision(row, T + AGY_REPLAY_RETRY_BASE_MS)).toBe('backoff-passed');
  });

  it('the store records a lift on every held row', () => {
    const store = new AgyHeldMessageStore(path.join(root, 'held-lift.json'));
    store.hold({ key: 'topic:7', target: { telegramTopicId: 7 }, name: '', retryAtMs: null, message: 'hi' }, T);
    store.noteLift(T + 5);
    expect(store.list(T + 6)[0]).toMatchObject({ lastLiftAtMs: T + 5 });
  });

  it('a stale reading, or only a passed reset time, keeps the backoff', () => {
    const row = { replayAttempts: 20, lastReplayAttemptAtMs: T };
    expect(agyHeldReplayDue(row, T + 60_000, T - 1)).toBe(false); // the reading predates the last try
    expect(agyHeldReplayDue(row, T + 60_000, T)).toBe(false);     // not strictly newer
    expect(agyHeldReplayDue(row, T + 60_000, null)).toBe(false);  // no fresh reading: reset time alone
  });

  it('agyFreshRoomAtMs: only a fresh, unwalled reading at or above the thresholds counts', async () => {
    const { agyFreshRoomAtMs, AGY_FRESH_ROOM_MAX_AGE_MS } = await import('../../src/commands/antigravityWiring.js');
    const qf = await import('../../src/providers/adapters/antigravity-cli/quotaFailover.js');
    const { ANTIGRAVITY_CLI_FRAMEWORK } = await import('../../src/core/frameworkFacts.js');
    const snap = (measuredAtMs: number, fivePct: number) => ({
      source: 'antigravity-usage-page', measuredAt: new Date(measuredAtMs).toISOString(),
      groups: { gemini: { fiveHour: { utilizationPct: 100 - fivePct, resetsAt: new Date(T + 2 * H).toISOString() }, sevenDay: { utilizationPct: 10, resetsAt: new Date(T + 48 * H).toISOString() } } },
    });
    const acct = (id: string, s: unknown) => ({ id, framework: ANTIGRAVITY_CLI_FRAMEWORK, status: 'active', lastQuota: s });
    const noWall = () => null;
    const now = T + 5 * 60_000;
    expect(agyFreshRoomAtMs([acct('a', snap(T, 80))], now, qf, noWall)).toBe(T);
    expect(agyFreshRoomAtMs([acct('a', snap(now - AGY_FRESH_ROOM_MAX_AGE_MS - 1, 80))], now, qf, noWall)).toBeNull(); // stale
    expect(agyFreshRoomAtMs([acct('a', snap(T, 5))], now, qf, noWall)).toBeNull(); // no room
    expect(agyFreshRoomAtMs([acct('a', snap(T, 80))], now, qf, () => now + H)).toBeNull(); // still walled
    // Group-aware: a Claude/GPT-pinned conversation qualifies only on the Claude & GPT group.
    expect(agyFreshRoomAtMs([acct('a', snap(T, 80))], now, qf, noWall, 'claude-gpt')).toBeNull();
  });

  it('the try is counted on disk and survives a re-hold by the replayed spawn', () => {
    const store = new AgyHeldMessageStore(path.join(root, 'held.json'));
    store.hold({ key: 'topic:1', target: { telegramTopicId: 1 }, name: '', retryAtMs: T, message: 'hi' }, T);
    store.noteReplayAttempt('topic:1', T + 1);
    store.hold({ key: 'topic:1', target: { telegramTopicId: 1 }, name: '', retryAtMs: T + 2, message: 'hi' }, T + 2); // re-walled
    const row = store.list(T + 3)[0]!;
    expect(row).toMatchObject({ replayAttempts: 1, lastReplayAttemptAtMs: T + 1 });
    expect(agyHeldReplayDue(row, T + 3)).toBe(false);
  });
});
