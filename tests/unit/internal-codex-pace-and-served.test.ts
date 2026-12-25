/**
 * Internal Codex calls leave an account on pace to wall before its reset, and record
 * which account served them (fixes 1 and 2 of the 2026-12-07 gate-timeout report).
 *
 * Seen 2026-12-07 09:53 PST: Codex Dawn SageMind at 70% weekly, rising ~2 points an hour,
 * reset Wed 23:33, wall projected ~00:36 that night. Every internal call (~515 an hour from
 * the Studio server) went to it, because its weekly reset was the soonest, while Adriana
 * sat at 41%. /metrics/features could not say which account served them.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  pickInternalCallAccount,
  weeklyPaceWouldWall,
  WEEKLY_PACE_WALL_PCT,
} from '../../src/core/SubscriptionPool.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import {
  flushInternalCodexCalls,
  internalCodexCallTally,
  recordInternalCodexCall,
  setInternalCodexCallSink,
  type InternalCodexHourRow,
} from '../../src/core/internalCodexAccount.js';

const HOUR = 3_600_000;
// Mon 7 Dec 2026 09:53 PST.
const NOW = Date.parse('2026-12-07T17:53:00Z');
const DAWN_RESET = '2026-12-10T07:33:00Z'; // Wed 23:33 PST: ~61.7 h of 168 left

function acct(id: string, weekPct: number, resetsAt: string): SubscriptionAccount {
  return {
    id,
    nickname: id,
    email: `${id}@example.com`,
    provider: 'openai',
    framework: 'codex-cli',
    configHome: `/slots/${id}`,
    status: 'active',
    enrolledAt: '2026-08-01T00:00:00Z',
    version: 1,
    lastQuota: { measuredAt: new Date(NOW).toISOString(), sevenDay: { utilizationPct: weekPct, resetsAt } },
  } as SubscriptionAccount;
}

describe('weeklyPaceWouldWall', () => {
  it('the incident: 70% with ~62 h of 168 left projects past the wall', () => {
    expect(weeklyPaceWouldWall(acct('dawn', 70, DAWN_RESET), NOW)).toBe(true);
  });

  it('the same 70% with 12 h left is spending room that would expire: not on pace', () => {
    expect(weeklyPaceWouldWall(acct('soon', 70, new Date(NOW + 12 * HOUR).toISOString()), NOW)).toBe(false);
  });

  it('both sides of the line: projected just under vs at the threshold', () => {
    // Half the week elapsed ⇒ projected = 2 x used.
    const half = new Date(NOW + 84 * HOUR).toISOString();
    expect(weeklyPaceWouldWall(acct('a', WEEKLY_PACE_WALL_PCT / 2 - 0.5, half), NOW)).toBe(false);
    expect(weeklyPaceWouldWall(acct('a', WEEKLY_PACE_WALL_PCT / 2, half), NOW)).toBe(true);
  });

  it('too early in the week to read a pace, or no live reading: never acted on', () => {
    expect(weeklyPaceWouldWall(acct('fresh', 9, new Date(NOW + 160 * HOUR).toISOString()), NOW)).toBe(false);
    expect(weeklyPaceWouldWall(acct('passed', 99, new Date(NOW - HOUR).toISOString()), NOW)).toBe(false);
    expect(weeklyPaceWouldWall({ ...acct('none', 0, DAWN_RESET), lastQuota: null } as SubscriptionAccount, NOW)).toBe(false);
  });
});

describe('pickInternalCallAccount with the pace check', () => {
  it('THE POINT: the soonest-reset account on pace to wall is passed over for one that is not', () => {
    // As on 7 Dec: resets 87 minutes apart, outside the one-hour group, so reset order alone picks Dawn SageMind.
    const dawn = acct('dawn', 70, DAWN_RESET); // projected ~110%
    const adriana = acct('adriana', 41, '2026-12-10T09:00:00Z'); // projected ~65%, outside the one-hour reset group
    expect(pickInternalCallAccount([dawn, adriana], 'codex-cli', NOW)?.accountId).toBe('adriana');
    // Control: the same Dawn SageMind NOT on pace keeps its reset-first turn.
    expect(pickInternalCallAccount([acct('dawn', 50, DAWN_RESET), adriana], 'codex-cli', NOW)?.accountId).toBe('dawn');
  });

  it('a later reset inside the one-hour group wins when it has more room', () => {
    const soon = acct('soon', 40, '2026-12-10T07:33:00Z');
    const later = acct('later', 10, '2026-12-10T08:20:00Z');
    expect(pickInternalCallAccount([soon, later], 'codex-cli', NOW)?.accountId).toBe('later');
  });

  it('reset order still wins among accounts not on pace (expiring room is still spent first)', () => {
    const soon = acct('soon', 60, new Date(NOW + 24 * HOUR).toISOString()); // projected ~70%
    const later = acct('later', 10, '2026-12-12T00:00:00Z');
    expect(pickInternalCallAccount([later, soon], 'codex-cli', NOW)?.accountId).toBe('soon');
  });

  it('when every account is on pace the order is unchanged (never worse than before)', () => {
    const dawn = acct('dawn', 70, DAWN_RESET);
    const amrch = acct('amrch', 80, '2026-12-11T00:00:00Z');
    expect(pickInternalCallAccount([amrch, dawn], 'codex-cli', NOW)?.accountId).toBe('dawn');
  });
});

describe('served-account tally', () => {
  afterEach(() => {
    setInternalCodexCallSink(null);
    flushInternalCodexCalls();
  });

  it('counts calls, failures and latency per account within the hour', () => {
    recordInternalCodexCall({ accountId: 'adriana', latencyMs: 4000, ok: true }, NOW);
    recordInternalCodexCall({ accountId: 'adriana', latencyMs: 6000, ok: false }, NOW + 1000);
    recordInternalCodexCall({ accountId: 'dawn', latencyMs: 30_000, ok: false }, NOW + 2000);
    const rows = internalCodexCallTally().sort((a, b) => a.accountId.localeCompare(b.accountId));
    expect(rows).toEqual([
      { hour: '2026-12-07T17:00:00.000Z', accountId: 'adriana', calls: 2, failed: 1, avgLatencyMs: 5000 },
      { hour: '2026-12-07T17:00:00.000Z', accountId: 'dawn', calls: 1, failed: 1, avgLatencyMs: 30_000 },
    ]);
  });

  it('hands the finished hour to the sink at the hour change and starts empty', () => {
    const got: InternalCodexHourRow[][] = [];
    setInternalCodexCallSink((rows) => got.push(rows));
    recordInternalCodexCall({ accountId: 'dawn', latencyMs: 100, ok: true }, NOW);
    recordInternalCodexCall({ accountId: 'dawn', latencyMs: 100, ok: true }, NOW + HOUR);
    expect(got).toHaveLength(1);
    expect(got[0]).toEqual([{ hour: '2026-12-07T17:00:00.000Z', accountId: 'dawn', calls: 1, failed: 0, avgLatencyMs: 100 }]);
    expect(internalCodexCallTally()).toEqual([{ hour: '2026-12-07T18:00:00.000Z', accountId: 'dawn', calls: 1, failed: 0, avgLatencyMs: 100 }]);
  });

  it('a throwing sink or a malformed sample never throws into the call', () => {
    setInternalCodexCallSink(() => { throw new Error('disk full'); });
    recordInternalCodexCall({ accountId: 'dawn', latencyMs: 1, ok: true }, NOW);
    expect(() => recordInternalCodexCall({ accountId: 'dawn', latencyMs: 1, ok: true }, NOW + HOUR)).not.toThrow();
    expect(() => recordInternalCodexCall({ accountId: '', latencyMs: 1, ok: true }, NOW + HOUR)).not.toThrow();
    expect(() => recordInternalCodexCall(undefined as never, NOW + HOUR)).not.toThrow();
  });
});

describe('wiring: the server feeds the tally from both internal Codex provider builds', () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
  const server = fs.readFileSync(path.join(root, 'src/commands/server.ts'), 'utf8');
  const factory = fs.readFileSync(path.join(root, 'src/core/intelligenceProviderFactory.ts'), 'utf8');

  it('every build that passes resolveInternalCodexAccount also passes recordInternalCodexCall', () => {
    const resolves = server.match(/resolveAccount: resolveInternalCodexAccount/g) ?? [];
    const observes = server.match(/onCallObserved: recordInternalCodexCall/g) ?? [];
    expect(resolves.length).toBeGreaterThanOrEqual(2);
    expect(observes.length).toBe(resolves.length);
  });

  it('the factory forwards the observer to the Codex provider, and the server sets a sink', () => {
    expect(factory).toContain('...(options.onCallObserved ? { onCallObserved: options.onCallObserved } : {})');
    expect(server).toContain('setInternalCodexCallSink(');
    expect(server).toContain("'internal-codex-account-calls.jsonl'");
  });
});
