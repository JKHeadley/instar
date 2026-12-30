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
  resolveInternalCodexAccount,
  setInternalCodexAccountSource,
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

describe('a login that is slow for one model', () => {
  const T = Date.now();
  const SEC = 1000;
  const MIN = 60 * SEC;
  const ORDER = ['oak', 'elm', 'fir'];
  const call = (accountId: string, seconds: number, at: number, more: { ok?: boolean; timedOut?: boolean; tryToken?: object } = {}) =>
    recordInternalCodexCall({ accountId, latencyMs: seconds * SEC, ok: true, shortCheckModel: 'big', ...more }, at);
  const OUT = { ok: false, timedOut: true };
  /** Enough calls to know the usual time of the model: four seconds. */
  const usual = (at = T - 60 * MIN) => { for (let i = 0; i < 20; i++) call('fir', 4, at + i * SEC); };
  const next = (at: number, model = 'big', keepModel = false) => resolveInternalCodexAccount({ model, keepModel }, at);
  const use = (ids = ORDER) => setInternalCodexAccountSource((isHeld) => {
    const id = ids.find((x) => !isHeld(x));
    return id ? { accountId: id, configHome: `/slots/${id}` } : null;
  });

  afterEach(() => { setInternalCodexAccountSource(null); flushInternalCodexCalls(); });

  it('sends the check after a timeout to another login, for that model only', () => {
    use();
    expect(next(T)?.accountId).toBe('oak');
    call('oak', 30, T, OUT);
    expect(next(T + SEC)?.accountId).toBe('elm');
    expect(next(T + SEC, 'small')?.accountId).toBe('oak');
    // A call that is no short check names no model and keeps the usual order.
    expect(resolveInternalCodexAccount(undefined, T + SEC)?.accountId).toBe('oak');
  });

  it('lets exactly one check try the login after its rest, and rests it again when that one is slow', () => {
    use();
    usual();
    call('oak', 30, T, OUT);
    const back = T + 61 * SEC;
    const first = next(back);
    expect(first?.accountId).toBe('oak');
    expect(next(back + SEC)?.accountId).toBe('elm');
    call('oak', 14, back + 14 * SEC, { tryToken: first?.tryToken });
    expect(next(back + 10 * MIN)?.accountId).toBe('elm');
    const again = back + 16 * MIN;
    const second = next(again);
    expect(second?.accountId).toBe('oak');
    call('oak', 4, again + 4 * SEC, { tryToken: second?.tryToken });
    expect([next(again + 5 * SEC)?.accountId, next(again + 6 * SEC)?.accountId]).toEqual(['oak', 'oak']);
  });

  it('settles a try only by its own call, whatever an older one reports late', () => {
    for (const late of [{ seconds: 1, more: { ok: false } }, { seconds: 3, more: {} }, { seconds: 29, more: OUT }]) {
      use();
      call('oak', 30, T, OUT);
      const back = T + 61 * SEC;
      const trying = next(back);
      call('oak', late.seconds, back + SEC, late.more);
      expect(next(back + 2 * SEC)?.accountId).toBe('elm');
      call('oak', 3, back + 3 * SEC, { tryToken: trying?.tryToken });
      expect(next(back + 4 * SEC)?.accountId).toBe('oak');
    }
  });

  it('gives a lost try to another check, and the lost one no longer decides', () => {
    use();
    call('oak', 30, T, OUT);
    const lost = next(T + 61 * SEC);
    const replaced = T + 122 * SEC;
    const second = next(replaced);
    expect(second?.accountId).toBe('oak');
    expect(second?.tryToken).not.toBe(lost?.tryToken);
    call('oak', 2, replaced + SEC, { tryToken: lost?.tryToken });
    expect(next(replaced + 2 * SEC)?.accountId).toBe('elm');
  });

  it('starts no second try when every login rests', () => {
    use(['oak']);
    call('oak', 30, T, OUT);
    expect(next(T + SEC)?.tryToken).toBeUndefined();
    const back = T + 61 * SEC;
    expect(next(back)?.tryToken).toBeDefined();
    const other = next(back + SEC);
    expect([other?.accountId, other?.tryToken]).toEqual(['oak', undefined]);
  });

  it('rests after three calls in a row that take three times the usual time', () => {
    for (const [seconds, expected] of [[13, 'elm'], [11, 'oak']] as const) {
      use();
      usual();
      for (let i = 0; i < 2; i++) call('oak', seconds, T + i * SEC);
      expect(next(T + 3 * SEC)?.accountId).toBe('oak');
      call('oak', seconds, T + 4 * SEC);
      expect(next(T + 5 * SEC)?.accountId).toBe(expected);
      expect(next(T + 14 * MIN)?.accountId).toBe(expected);
    }
  });

  it('leaves a login alone that is quick in between, or slow only now and then', () => {
    use();
    usual();
    for (let i = 0; i < 15; i++) call('oak', i % 3 === 2 ? 4 : 14, T + i * SEC);
    expect(next(T + 16 * SEC)?.accountId).toBe('oak');
    use();
    usual();
    for (const minutes of [0, 8, 16]) call('oak', 14, T + minutes * MIN);
    expect(next(T + 17 * MIN)?.accountId).toBe('oak');
  });

  it('counts only calls out of time while the usual time is unknown', () => {
    use();
    for (let i = 0; i < 6; i++) call('oak', 25, T + i * SEC);
    expect(next(T + 7 * SEC)?.accountId).toBe('oak');
    call('oak', 30, T + 8 * SEC, OUT);
    expect(next(T + 9 * SEC)?.accountId).toBe('elm');
  });

  it('lets a running try finish while another login turns slow', () => {
    use();
    usual();
    call('oak', 30, T, OUT);
    const back = T + 61 * SEC;
    const trying = next(back);
    for (let i = 0; i < 3; i++) call('elm', 14, back + i * SEC);
    expect(next(back + 3 * SEC)?.accountId).toBe('fir');
    call('oak', 4, back + 4 * SEC, { tryToken: trying?.tryToken });
    expect(next(back + 5 * SEC)?.accountId).toBe('oak');
  });

  it('still answers in the usual order when all rest', () => {
    use(['oak', 'elm']);
    usual();
    for (const id of ['oak', 'elm']) for (let i = 0; i < 3; i++) call(id, 15, T + i * SEC);
    expect(next(T + 5 * SEC)?.accountId).toBe('oak');
    use(['oak']);
    call('oak', 30, T, OUT);
    expect(next(T + SEC)?.accountId).toBe('oak');
  });

  it('brings the light model only when two different logins ran out of time', () => {
    use();
    call('oak', 30, T, OUT);
    call('oak', 30, T + SEC, OUT);
    expect(next(T + 2 * SEC)?.useLightModel).toBeUndefined();
    call('elm', 30, T + 3 * SEC, OUT);
    expect(next(T + 4 * SEC)?.useLightModel).toBe(true);
    expect(next(T + 4 * SEC, 'small')?.useLightModel).toBeUndefined();
    expect(next(T + 6 * MIN)?.useLightModel).toBeUndefined();
  });

  it('takes neither a quick failure, nor another error, nor a deadline without fair time for a timeout', () => {
    for (const [seconds, more] of [[1, { ok: false }], [11, { ok: false }], [2, OUT]] as const) {
      use();
      call('oak', seconds, T, more);
      call('elm', seconds, T, more);
      expect(next(T + SEC)).toEqual({ accountId: 'oak', configHome: '/slots/oak' });
    }
  });

  it('writes each rest with its reason into the hourly row, once per rest', () => {
    const at = Math.floor(T / HOUR) * HOUR;
    use();
    usual(at);
    call('oak', 30, at + 21 * SEC, OUT);
    call('oak', 30, at + 22 * SEC, OUT);
    call('oak', 14, at + 23 * SEC);
    call('oak', 14, at + 24 * SEC);
    const back = next(at + 16 * MIN);
    call('oak', 14, at + 17 * MIN, { tryToken: back?.tryToken });
    const rows = Object.fromEntries(internalCodexCallTally().map((r) => [r.accountId, r]));
    expect(rows.fir).not.toHaveProperty('rests');
    expect(rows.oak!.rests!.map((r) => r.reason)).toEqual(['ran-out-of-time', 'slower-than-usual', 'slow-again']);
    expect(rows.oak!.rests![0]).toEqual({ at: at + 21 * SEC, until: at + 81 * SEC, model: 'big', reason: 'ran-out-of-time' });
  });

  it('counts a deadline of ten seconds that reaches the program a little later', () => {
    use();
    call('oak', 9.8, T, OUT);
    expect(next(T + SEC)?.accountId).toBe('elm');
  });

  it('keeps a pinned model, and rests a login for the light model by itself', () => {
    use();
    for (const id of ['oak', 'elm']) call(id, 30, T, OUT);
    expect(next(T + SEC)?.useLightModel).toBe(true);
    expect(next(T + SEC, 'big', true)?.useLightModel).toBeUndefined();
    recordInternalCodexCall({ accountId: 'oak', latencyMs: 30 * SEC, shortCheckModel: 'small', ...OUT }, T);
    expect(next(T + SEC, 'small', true)?.accountId).toBe('elm');
  });
});
