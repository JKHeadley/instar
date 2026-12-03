/**
 * The Antigravity admission gate and peer pull, rounds 9 and 10 (helper A). Both sides of
 * each boundary:
 *  - D81/D98/D110: a peer's ended run is seen across pulls; history coverage; skew padding;
 *  - D105: run retention follows the oldest holder's last balance read (40 min .. 7 days);
 *  - D115: one share per pull interval, debited by each local admission;
 *  - D116/D91: an uncorroborated log wall stays local through a whole pull cycle;
 *  - D88: credit balance above 0 needs a lane seed of room above the wall;
 *  - D89: a metered next reviewer door admits the reviewer down to the wall;
 *  - §2: a refused chosen candidate is excluded and its reservation released;
 *  - D113: the cross-engine mover never offers antigravity-cli or an engine not enabled.
 */
import { describe, it, expect } from 'vitest';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';
import {
  ANTIGRAVITY_PEER_PULL_INTERVAL_MS,
  ANTIGRAVITY_PEER_RUN_PAD_MIN_MS,
  ANTIGRAVITY_RUN_INTERVAL_KEEP_MS,
  ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS,
  AntigravityQuotaGate,
  placeAntigravityWork,
  type AgyPeerAccountState,
} from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { agyStatesFromQuotaBody, agyPeerWallLifts } from '../../src/providers/adapters/antigravity-cli/peerReadings.js';
import { confirmAgyChosenPlacement } from '../../src/providers/adapters/antigravity-cli/placement.js';
import { agyMoverCandidates } from '../../src/monitoring/neverSilent/neverSilentWiring.js';
import { agyOldestBalanceReadMs } from '../../src/providers/adapters/antigravity-cli/agyServerWiring.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const iso = (ms: number) => new Date(ms).toISOString();

function q(five: number | null, week: number | null, measuredAtMs = NOW - 10 * MIN): AccountQuotaSnapshot {
  const w = (rem: number | null, reset: number) => rem === null ? { unknown: true as const } : { utilizationPct: 100 - rem, resetsAt: iso(reset) };
  return {
    source: 'antigravity-usage-page',
    measuredAt: iso(measuredAtMs),
    groups: { gemini: { fiveHour: w(five, NOW + 5 * HOUR), sevenDay: w(week, NOW + 7 * 24 * HOUR) } },
  } as AccountQuotaSnapshot;
}

function acct(id: string, lastQuota: AccountQuotaSnapshot | null): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`, provider: 'google', framework: 'antigravity-cli',
    configHome: `/homes/${id}`, status: 'active', lastQuota, enrolledAt: iso(NOW - 1e9), version: 1,
  } as SubscriptionAccount;
}

/** One account as a peer's quota route serves it. */
function routeBody(over: Record<string, unknown>) {
  return { accounts: [{ email: 'agy-1@example.com', framework: 'antigravity-cli', ...over }] };
}

describe('D115: one share per pull interval, debited by each local admission', () => {
  it('12-point headroom, 2 machines, 3-point jobs: at most 2 jobs per machine', () => {
    const peerOf = (id: string): AgyPeerAccountState[] => [{ machineId: id, fetchedAtMs: NOW - MIN, snapshot: null, outstanding: { gemini: { fiveHourPct: 0, weeklyPct: 0 } } }];
    const gateA = new AntigravityQuotaGate({ peerStates: () => peerOf('b') });
    const gateB = new AntigravityQuotaGate({ peerStates: () => peerOf('a') });
    const a = acct('agy-1', q(32, 90)); // 32 − 20 reserve = 12 points of headroom
    const per = new Map([[gateA, 0], [gateB, 0]]);
    // Simultaneous admissions: the two machines interleave within one interval.
    for (let i = 0; i < 5; i++) {
      for (const g of [gateA, gateB]) {
        if (placeAntigravityWork([a], { lane: 'job', nowMs: NOW + i, gate: g }).kind === 'antigravity') per.set(g, per.get(g)! + 1);
      }
    }
    expect(per.get(gateA)).toBe(2);
    expect(per.get(gateB)).toBe(2);
  });

  it('D123: the next pull against the SAME reading subtracts local and peer outstanding before dividing', () => {
    // Each machine sees the other's outstanding as it was at that machine's last pull.
    const peerOut = { a: 0, b: 0 };
    const peerOf = (id: 'a' | 'b'): AgyPeerAccountState[] => [{ machineId: id, fetchedAtMs: NOW - MIN, snapshot: null, outstanding: { gemini: { fiveHourPct: peerOut[id], weeklyPct: 0 } } }];
    const gateA = new AntigravityQuotaGate({ peerStates: () => peerOf('b') });
    const gateB = new AntigravityQuotaGate({ peerStates: () => peerOf('a') });
    const a = acct('agy-1', q(32, 90)); // 12 points of headroom over the 20 reserve
    const count = new Map([[gateA, 0], [gateB, 0]]);
    const round = (t: number) => {
      for (let i = 0; i < 5; i++) {
        for (const g of [gateA, gateB]) {
          if (placeAntigravityWork([a], { lane: 'job', nowMs: t + i, gate: g }).kind === 'antigravity') count.set(g, count.get(g)! + 1);
        }
      }
    };
    round(NOW);
    expect([count.get(gateA), count.get(gateB)]).toEqual([2, 2]); // 12 points committed, still running
    // Second pull, no new reading: each peer now reports the other's 6 points outstanding.
    peerOut.a = gateA.outstanding('agy-1', 'gemini', NOW + ANTIGRAVITY_PEER_PULL_INTERVAL_MS, NOW - 10 * MIN).fiveHourPct;
    peerOut.b = gateB.outstanding('agy-1', 'gemini', NOW + ANTIGRAVITY_PEER_PULL_INTERVAL_MS, NOW - 10 * MIN).fiveHourPct;
    expect(peerOut.a).toBeGreaterThanOrEqual(6);
    round(NOW + ANTIGRAVITY_PEER_PULL_INTERVAL_MS);
    // The headroom is spent: the share subtracts this machine's own running work too, so no
    // machine admits more (dividing only the peer's part would admit one more job each).
    expect([count.get(gateA), count.get(gateB)]).toEqual([2, 2]);
  });

  it('a dry-run peek does not debit the share; the next interval computes a fresh share', () => {
    const gate = new AntigravityQuotaGate({ peerStates: () => [] });
    const a = acct('agy-1', q(26, 90)); // 6 points alone: two 3-point jobs
    for (let i = 0; i < 5; i++) gate.peek(a, 'job', NOW, { dryRun: true });
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate }).kind).toBe('antigravity');
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW + 1, gate }).kind).toBe('antigravity');
    expect(gate.peek(a, 'job', NOW + 2, { dryRun: true }).admit).toBe(false);
  });
});

describe('D116 / D91: an uncorroborated session-log wall never leaves this machine', () => {
  it('held locally, not pushed, not served, so a full pull cycle carries no wall', () => {
    const pushes: boolean[] = [];
    const gate = new AntigravityQuotaGate({ onWallSet: (_a, _g, _w, info) => pushes.push(info.pushable) });
    const a = acct('agy-1', q(50, 90));
    gate.markWalled('agy-1', NOW + HOUR, NOW, 'gemini', null, undefined, { source: 'session-log', pidMatches: true, cliAgrees: false });
    expect(gate.wallUntil('agy-1', NOW)).not.toBeNull(); // still walls here
    expect(pushes).toEqual([false]);
    const published = gate.publishedState(a, NOW);
    expect(published.gemini.wall).toBeNull();
    // The peer pulls this machine's route: no wall arrives.
    const peer = agyStatesFromQuotaBody(routeBody({ groups: published }), 'm-a', NOW + MIN);
    expect([...peer.values()][0]?.walls).toBeUndefined();
  });

  it('pid + CLI agreement (or a structured run error) makes the wall publishable', () => {
    const pushes: boolean[] = [];
    const gate = new AntigravityQuotaGate({ onWallSet: (_a, _g, _w, info) => pushes.push(info.pushable) });
    gate.markWalled('agy-1', NOW + HOUR, NOW, 'gemini', null, undefined, { source: 'session-log', pidMatches: true, cliAgrees: true });
    gate.markWalled('agy-2', NOW + HOUR, NOW, 'gemini', null, undefined, { source: 'run-error' });
    expect(pushes).toEqual([true, true]);
    expect(gate.publishedState(acct('agy-1', null), NOW).gemini.wall).not.toBeNull();
  });
});

describe('D105: run retention follows the oldest holder\'s last balance read', () => {
  it('unknown read → 7 days; an old read → back to it; a recent read → the 40-minute floor; capped at 7 days', () => {
    let oldest: number | null = null;
    const gate = new AntigravityQuotaGate({ oldestBalanceReadMs: () => oldest });
    expect(gate.runRetentionMs('agy-1', NOW)).toBe(ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS);
    oldest = NOW - 3 * HOUR;
    expect(gate.runRetentionMs('agy-1', NOW)).toBe(3 * HOUR + 20 * MIN);
    oldest = NOW - MIN;
    expect(gate.runRetentionMs('agy-1', NOW)).toBe(ANTIGRAVITY_RUN_INTERVAL_KEEP_MS);
    oldest = NOW - 10 * 24 * HOUR;
    expect(gate.runRetentionMs('agy-1', NOW)).toBe(ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS);
    expect(gate.historyCompleteFromMs('agy-1', NOW)).toBe(NOW - ANTIGRAVITY_RUN_INTERVAL_MAX_KEEP_MS);
  });

  it('an ended run is served while it is inside the retention, dropped after', () => {
    let oldest = NOW - 2 * HOUR;
    const gate = new AntigravityQuotaGate({ oldestBalanceReadMs: () => oldest });
    const id = gate.reserve('agy-1', { lane: 'job' }, NOW - 3 * HOUR);
    gate.finish('agy-1', id, NOW - 90 * MIN);
    expect(gate.recentRuns('agy-1', NOW)).toHaveLength(1);
    // Every holder read the balance again a minute ago: the 40-minute floor applies.
    oldest = NOW - MIN;
    expect(gate.recentRuns('agy-1', NOW)).toHaveLength(0);
  });

  it('the oldest read among holders; any holder with none ⇒ unknown', () => {
    expect(agyOldestBalanceReadMs(NOW - HOUR, [{ lastBalanceReadAtMs: NOW - 2 * HOUR }])).toBe(NOW - 2 * HOUR);
    expect(agyOldestBalanceReadMs(NOW - HOUR, [{ lastBalanceReadAtMs: null }])).toBeNull();
    expect(agyOldestBalanceReadMs(null, [])).toBeNull();
  });
});

describe('D81 / D98 / D110: a peer\'s runs across pulls', () => {
  it('a peer job ends between pulls, then a credit drop → precautionary pause (overlap)', () => {
    // Pull at NOW + 30 min: the peer ran 10..20 min (ended between the two pulls).
    const body = routeBody({
      recentRuns: [{ start: NOW + 10 * MIN, end: NOW + 20 * MIN, lane: 'job' }],
      historyCompleteFrom: NOW - HOUR,
      historyCompleteThrough: NOW + 30 * MIN,
    });
    const state = [...agyStatesFromQuotaBody(body, 'm-peer', NOW + 30 * MIN).values()][0]!;
    const gate = new AntigravityQuotaGate({ peerStates: () => [state] });
    const v = gate.judgeCreditChange(acct('agy-1', null), { fromMs: NOW + 15 * MIN, toMs: NOW + 25 * MIN, before: 100, after: 90 }, NOW + 31 * MIN);
    expect(v.verdict).toBe('precautionary-pause');
    expect(v.overlapBy).toEqual(['m-peer']);
  });

  it('a decrease whose window the peer history does not fully cover → precautionary pause (`m-peer?`)', () => {
    const body = routeBody({ recentRuns: [], historyCompleteFrom: NOW + 20 * MIN, historyCompleteThrough: NOW + 30 * MIN });
    const state = [...agyStatesFromQuotaBody(body, 'm-peer', NOW + 30 * MIN).values()][0]!;
    const gate = new AntigravityQuotaGate({ peerStates: () => [state] });
    expect(gate.runsOverlapping(acct('agy-1', null), NOW + 10 * MIN, NOW + 25 * MIN, NOW + 31 * MIN)).toEqual(['m-peer?']);
    // Fully covered and idle: no overlap (unattributed account activity).
    const covered = [...agyStatesFromQuotaBody(routeBody({ recentRuns: [], historyCompleteFrom: NOW - HOUR, historyCompleteThrough: NOW + 30 * MIN }), 'm-peer', NOW + 30 * MIN).values()][0]!;
    expect(new AntigravityQuotaGate({ peerStates: () => [covered] }).runsOverlapping(acct('agy-1', null), NOW + 10 * MIN, NOW + 25 * MIN, NOW + 31 * MIN)).toEqual([]);
  });

  it('D110: `through` is clamped to the receive time; runs are padded by the skew, at least 2 min', () => {
    const recv = NOW + 30 * MIN;
    const ahead = [...agyStatesFromQuotaBody(routeBody({
      recentRuns: [{ start: NOW, end: NOW + 10 * MIN }], historyCompleteFrom: NOW - HOUR, historyCompleteThrough: recv + 5 * MIN,
    }), 'm-peer', recv).values()][0]!;
    expect(ahead.historyComplete?.throughMs).toBe(recv);
    expect(ahead.runs?.[0]).toEqual(expect.objectContaining({ fromMs: NOW - 5 * MIN, toMs: NOW + 15 * MIN }));
    const exact = [...agyStatesFromQuotaBody(routeBody({
      recentRuns: [{ start: NOW, end: NOW + 10 * MIN }], historyCompleteFrom: NOW - HOUR, historyCompleteThrough: recv,
    }), 'm-peer', recv).values()][0]!;
    expect(exact.runs?.[0]).toEqual(expect.objectContaining({ fromMs: NOW - ANTIGRAVITY_PEER_RUN_PAD_MIN_MS, toMs: NOW + 10 * MIN + ANTIGRAVITY_PEER_RUN_PAD_MIN_MS }));
  });

  it('D92: a peer wall that disappears at the next pull is a wall-lift', () => {
    const k = 'antigravity-cli:agy-1@example.com';
    const before = new Map([[k, { machineId: 'm', fetchedAtMs: NOW, snapshot: null, walls: { gemini: { untilMs: NOW + HOUR, setAtMs: NOW } } } as AgyPeerAccountState]]);
    const after = new Map([[k, { machineId: 'm', fetchedAtMs: NOW + 10 * MIN, snapshot: null } as AgyPeerAccountState]]);
    expect(agyPeerWallLifts(before, after, 'm', NOW + 10 * MIN)).toEqual([{ email: k, machineId: 'm', group: 'gemini' }]);
    expect(agyPeerWallLifts(before, before, 'm', NOW + 10 * MIN)).toEqual([]);
  });
});

describe('D88: credit balance above 0', () => {
  it('a job needs a lane seed of room above the wall; with no reading it is refused; a session is not affected', () => {
    const gate = new AntigravityQuotaGate({ creditBalance: () => 5 });
    expect(gate.peek(acct('agy-1', null), 'job', NOW, { dryRun: true, untilWall: true })).toEqual(expect.objectContaining({ admit: false }));
    expect(gate.peek(acct('agy-1', q(2, 90)), 'job', NOW, { dryRun: true, untilWall: true })).toEqual(expect.objectContaining({ admit: false, reason: 'quota-reserve' }));
    expect(gate.peek(acct('agy-1', q(4, 90)), 'job', NOW, { dryRun: true, untilWall: true }).admit).toBe(true);
    expect(gate.peek(acct('agy-1', q(2, 90)), 'session', NOW, { dryRun: true }).admit).toBe(true);
  });

  it('balance 0: down to the wall as before', () => {
    const gate = new AntigravityQuotaGate({ creditBalance: () => 0 });
    expect(gate.peek(acct('agy-1', q(2, 90)), 'job', NOW, { dryRun: true, untilWall: true }).admit).toBe(true);
  });
});

describe('D89: a metered next reviewer door admits the reviewer down to the wall', () => {
  it('10 % left: refused normally, admitted when the next door is metered', () => {
    const gate = new AntigravityQuotaGate();
    const a = acct('agy-1', q(10, 90));
    expect(gate.peek(a, 'reviewer', NOW, { dryRun: true }).admit).toBe(false);
    expect(gate.peek(a, 'reviewer', NOW, { dryRun: true, nextReviewerDoorMetered: true }).admit).toBe(true);
  });
});

describe('§2: the chosen candidate\'s identity is confirmed before launch', () => {
  it('a refused account is excluded and its reservation released; the next candidate is confirmed', async () => {
    const gate = new AntigravityQuotaGate();
    const accounts = [acct('agy-1', q(90, 90)), acct('agy-2', q(80, 90))];
    const confirmed: string[] = [];
    const d = await confirmAgyChosenPlacement({
      gate,
      place: (exclude) => placeAntigravityWork(accounts, { lane: 'job', nowMs: NOW, gate, exclude }),
      chosen: (x) => (x.kind === 'antigravity' ? { accountId: x.account.id, reservationId: x.reservationId, configHome: x.account.configHome ?? null } : null),
      confirm: async (c) => {
        confirmed.push(c.accountId ?? 'default');
        return c.accountId === 'agy-1'
          ? { ok: false, reason: 'antigravity-identity-mismatch', detail: 'identity probe: mismatch' }
          : { ok: true, email: `${c.accountId}@example.com`, probed: true };
      },
    });
    expect(confirmed).toEqual(['agy-1', 'agy-2']);
    expect(d.kind === 'antigravity' && d.account.id).toBe('agy-2');
    expect(gate.load('agy-1').reservations.every((r) => r.releasedAtMs !== undefined)).toBe(true);
  });

  it('every candidate refused → a fallback, never an unconfirmed launch', async () => {
    const gate = new AntigravityQuotaGate();
    const d = await confirmAgyChosenPlacement({
      gate,
      place: (exclude) => placeAntigravityWork([acct('agy-1', q(90, 90))], { lane: 'job', nowMs: NOW, gate, exclude }),
      chosen: (x) => (x.kind === 'antigravity' ? { accountId: x.account.id, reservationId: x.reservationId, configHome: x.account.configHome ?? null } : null),
      confirm: async () => ({ ok: false, reason: 'antigravity-identity-unverified', detail: 'timeout' }),
    });
    expect(d.kind).toBe('fallback');
  });
});

describe('D113: the never-silent cross-engine mover', () => {
  it('never offers antigravity-cli, and only enabled engines (an agy-only agent gets none)', () => {
    expect(agyMoverCandidates(['claude-code', 'antigravity-cli', 'codex-cli'], ['antigravity-cli'])).toEqual([]);
    expect(agyMoverCandidates(['claude-code', 'antigravity-cli', 'codex-cli'], ['antigravity-cli', 'codex-cli'])).toEqual(['codex-cli']);
    expect(agyMoverCandidates(['claude-code', 'antigravity-cli'], null)).toEqual(['claude-code']);
  });
});
