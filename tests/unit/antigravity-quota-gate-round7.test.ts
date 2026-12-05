/**
 * The Antigravity admission gate, round-6/7 decisions (helper A). Both sides of every
 * boundary:
 *  - lane `session` is admitted below the reserve down to the wall; `job`/`reviewer` keep it
 *    (or, with no fallback, are admitted down to the wall);
 *  - D26 cross-machine overlap bound and the stale-peer margin;
 *  - D10 release-by-reading 10 minutes after the finish; session renewal (P9/D47);
 *  - P9 corruption-guard cap; D40 seed → p75; D41 reserve scaled by time to reset;
 *  - D45 suspect readings (reset or CLI agreement only), peer walls, early lifts only;
 *  - D37 wall push hook; S9 mtime reload; owner-use arithmetic;
 *  - round 8: D66 one agent-wide reserve (no per-peer strictest), the 50 % clamp, the peer
 *    reservation-sum cap, D71 wall ends and re-walls, P10 CLI lifts / token-checked samples /
 *    six refused renewals, D79 headroom share, D64 credit-drop attribution.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  ANTIGRAVITY_PEER_STATE_MAX_AGE_MS,
  ANTIGRAVITY_RELEASE_AFTER_FINISH_MS,
  ANTIGRAVITY_RESERVATION_CAP,
  ANTIGRAVITY_SESSION_RESERVATION_MS,
  ANTIGRAVITY_STALE_PEER_MARGIN_MAX_MS,
  AntigravityQuotaGate,
  agyOwnerUseEstimate,
  agyOwnerUseLine,
  agyPercentile,
  agyReadingsAgree,
  agyScaledReserve,
  agyCreditVerdict,
  agySampleConsistentWithTokens,
  agyWallEndMs,
  placeAntigravityWork,
  quotaStatePathForHome,
  type AgyPeerAccountState,
} from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';
import { ANTIGRAVITY_SEED_ESTIMATES } from '../../src/providers/adapters/antigravity-cli/admission.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const iso = (ms: number) => new Date(ms).toISOString();

/** A Gemini-group reading; each window resets a full window from `NOW` unless given. */
function q(five: number | null, week: number | null, measuredAtMs = NOW - 10 * MIN, opts: { source?: string; fiveResetMs?: number; weekResetMs?: number; identity?: string | null } = {}): AccountQuotaSnapshot {
  const w = (rem: number | null, reset: number) => rem === null ? { unknown: true as const } : { utilizationPct: 100 - rem, resetsAt: iso(reset) };
  const source = opts.source ?? 'antigravity-usage-page';
  return {
    source,
    // P10: a CLI /usage reading carries the identity its own check confirmed.
    ...(source === 'antigravity-cli-usage' ? { identity: opts.identity === undefined ? 'agy-1@example.com' : opts.identity } : {}),
    measuredAt: iso(measuredAtMs),
    groups: { gemini: { fiveHour: w(five, opts.fiveResetMs ?? NOW + 5 * HOUR), sevenDay: w(week, opts.weekResetMs ?? NOW + 7 * 24 * HOUR) } },
  } as AccountQuotaSnapshot;
}

function acct(id: string, lastQuota: AccountQuotaSnapshot | null): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`, provider: 'google', framework: 'antigravity-cli',
    configHome: `/homes/${id}`, status: 'active', lastQuota, enrolledAt: iso(NOW - 1e9), version: 1,
  } as SubscriptionAccount;
}

function withTmp<T>(fn: (dir: string) => T): T {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-gate7-'));
  try { return fn(dir); } finally {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/antigravity-quota-gate-round7.test.ts' });
  }
}

describe('the reserve applies to jobs and reviews, not to interactive sessions (spec §6.4)', () => {
  // 15 % five-hour left: below the 20 % reserve, above the wall.
  const low = () => acct('agy-1', q(15, 90));

  it('session: admitted below the reserve, down to the wall', () => {
    const gate = new AntigravityQuotaGate();
    expect(gate.peek(low(), 'session', NOW)).toEqual({ admit: true, basis: 'reading' });
  });

  it('session: refused only by the wall (or an empty window)', () => {
    const gate = new AntigravityQuotaGate();
    gate.markWalled('agy-1', NOW + HOUR, NOW - MIN);
    expect(gate.peek(acct('agy-1', q(15, 90, NOW - 10 * MIN)), 'session', NOW)).toEqual({ admit: false, reason: 'walled' });
    expect(new AntigravityQuotaGate().peek(acct('agy-1', q(0, 90)), 'session', NOW)).toEqual({ admit: false, reason: 'quota-reserve' });
  });

  it.each(['job', 'reviewer'] as const)('%s: refused below the reserve when a fallback exists', (lane) => {
    expect(new AntigravityQuotaGate().peek(low(), lane, NOW)).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(placeAntigravityWork([low()], { lane, nowMs: NOW, gate: new AntigravityQuotaGate() }).kind).toBe('fallback');
  });

  it.each(['job', 'reviewer'] as const)('%s: admitted above the reserve', (lane) => {
    expect(new AntigravityQuotaGate().peek(acct('agy-1', q(60, 90)), lane, NOW).admit).toBe(true);
  });

  it.each(['job', 'reviewer'] as const)('%s: with no fallback, admitted down to the wall (untilWall), refused by the wall', (lane) => {
    expect(placeAntigravityWork([low()], { lane, nowMs: NOW, gate: new AntigravityQuotaGate(), untilWall: true }).kind).toBe('antigravity');
    const walled = new AntigravityQuotaGate();
    walled.markWalled('agy-1', NOW + HOUR, NOW - MIN);
    expect(placeAntigravityWork([acct('agy-1', q(15, 90, NOW - 10 * MIN))], { lane, nowMs: NOW, gate: walled, untilWall: true }).kind).toBe('fallback');
  });
});

describe('D26: cross-machine quota is best effort', () => {
  it('two machines admitting before their first pull overshoot by at most one reservation each; after the pull both refuse', () => {
    // 23 % five-hour left, 20 % reserve, job seed 3 %: room for exactly one job.
    const reading = q(23, 90);
    const statesFor: Record<string, AgyPeerAccountState[]> = { a: [], b: [] };
    const gateA = new AntigravityQuotaGate({ peerStates: () => statesFor.a });
    const gateB = new AntigravityQuotaGate({ peerStates: () => statesFor.b });
    const a = acct('agy-1', reading);
    const placedA = placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate: gateA });
    const placedB = placeAntigravityWork([a], { lane: 'job', nowMs: NOW, gate: gateB });
    const admitted = [placedA, placedB].filter((p) => p.kind === 'antigravity').length;
    expect(admitted).toBeLessThanOrEqual(1 + 1); // room (1) + one per other machine
    // Each machine on its own stops after one.
    expect(placeAntigravityWork([a], { lane: 'job', nowMs: NOW + 1, gate: gateA }).kind).toBe('fallback');
    // The pull: each sees the other's outstanding reservation.
    statesFor.a = [{ machineId: 'b', fetchedAtMs: NOW + MIN, snapshot: null, outstanding: { gemini: gateB.publishedState(a, NOW + MIN).gemini.outstanding } }];
    statesFor.b = [{ machineId: 'a', fetchedAtMs: NOW + MIN, snapshot: null, outstanding: { gemini: gateA.publishedState(a, NOW + MIN).gemini.outstanding } }];
    expect(gateA.peek(a, 'job', NOW + 2 * MIN, { dryRun: true })).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(gateB.peek(a, 'job', NOW + 2 * MIN, { dryRun: true })).toEqual({ admit: false, reason: 'quota-reserve' });
  });

  const peer = (fetchedAtMs: number): AgyPeerAccountState => ({ machineId: 'm-peer', fetchedAtMs, snapshot: null });

  it('a stale peer (older than two pulls) adds its lane seed to the local estimate', () => {
    const seed = ANTIGRAVITY_SEED_ESTIMATES.job;
    const fresh = new AntigravityQuotaGate({ peerStates: () => [peer(NOW - ANTIGRAVITY_PEER_STATE_MAX_AGE_MS)] });
    const stale = new AntigravityQuotaGate({ peerStates: () => [peer(NOW - ANTIGRAVITY_PEER_STATE_MAX_AGE_MS - 1)] });
    const a = acct('agy-1', null);
    expect(fresh.estimateWithPeerMargin(a, { lane: 'job' }, NOW)).toEqual(seed);
    expect(stale.estimateWithPeerMargin(a, { lane: 'job' }, NOW)).toEqual({ fiveHourPct: 2 * seed.fiveHourPct, weeklyPct: 2 * seed.weeklyPct });
  });

  it('the margin moves the admission boundary, and ends after 24 hours', () => {
    // 24 %: one job fits with no margin (24 − 3 = 21 ≥ 20), not with one stale peer (24 − 6 = 18).
    const a = acct('agy-1', q(24, 90));
    expect(new AntigravityQuotaGate({ peerStates: () => [] }).peek(a, 'job', NOW).admit).toBe(true);
    expect(new AntigravityQuotaGate({ peerStates: () => [peer(NOW - HOUR)] }).peek(a, 'job', NOW)).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(new AntigravityQuotaGate({ peerStates: () => [peer(NOW - ANTIGRAVITY_STALE_PEER_MARGIN_MAX_MS - 1)] }).peek(a, 'job', NOW).admit).toBe(true);
  });

  it("a stale peer's outstanding reservations are not used (the margin replaces them)", () => {
    const gate = new AntigravityQuotaGate({ peerStates: () => [{ ...peer(NOW - HOUR), outstanding: { gemini: { fiveHourPct: 50, weeklyPct: 0 } } }] });
    expect(gate.peerOutstanding(acct('agy-1', null), 'gemini', NOW)).toEqual({ fiveHourPct: 0, weeklyPct: 0 });
  });
});

describe('D10: release by a reading taken 10 minutes after the finish', () => {
  it('a reading at finish + 9:59 keeps the reservation; at finish + 10:00 it releases it', () => {
    const gate = new AntigravityQuotaGate();
    const id = gate.reserve('agy-1', { lane: 'job' }, NOW);
    gate.finish('agy-1', id, NOW + MIN);
    expect(gate.outstanding('agy-1', 'gemini', NOW + 30 * MIN, NOW + MIN + ANTIGRAVITY_RELEASE_AFTER_FINISH_MS - 1000).fiveHourPct).toBe(3);
    expect(gate.outstanding('agy-1', 'gemini', NOW + 30 * MIN, NOW + MIN + ANTIGRAVITY_RELEASE_AFTER_FINISH_MS).fiveHourPct).toBe(0);
  });
});

describe('session renewal (D10, P9, D47)', () => {
  it('renews for 75 minutes from now; an unknown or finished reservation is not renewed', () => {
    const gate = new AntigravityQuotaGate();
    const id = gate.reserve('agy-1', { lane: 'session' }, NOW);
    expect(gate.outstanding('agy-1', 'gemini', NOW + ANTIGRAVITY_SESSION_RESERVATION_MS + 1, null).fiveHourPct).toBe(0);
    expect(gate.renewAgyReservation('agy-1', id, NOW + HOUR)).toBe(true);
    expect(gate.outstanding('agy-1', 'gemini', NOW + HOUR + ANTIGRAVITY_SESSION_RESERVATION_MS - 1, null).fiveHourPct).toBe(2);
    expect(gate.outstanding('agy-1', 'gemini', NOW + HOUR + ANTIGRAVITY_SESSION_RESERVATION_MS + 1, null).fiveHourPct).toBe(0);
    expect(gate.renewAgyReservation('agy-1', 'nope', NOW)).toBe(false);
    gate.finish('agy-1', id, NOW + HOUR + 1);
    expect(gate.renewAgyReservation('agy-1', id, NOW + HOUR + 2)).toBe(false);
  });

  it('a refused re-admission keeps the pane (still renewed) and is booked over-reserve; an admitted one books nothing', () => {
    const refused: string[] = [];
    const gate = new AntigravityQuotaGate({ onRenewRefused: (_a, _r, reason) => refused.push(reason) });
    const a = acct('agy-1', q(60, 90, NOW - 10 * MIN));
    const id = gate.reserve('agy-1', { lane: 'session' }, NOW);
    expect(gate.renewAgyReservation('agy-1', id, NOW + HOUR, a)).toBe(true);
    expect(refused).toEqual([]);
    gate.markWalled('agy-1', NOW + 4 * HOUR, NOW + HOUR);
    expect(gate.renewAgyReservation('agy-1', id, NOW + 2 * HOUR, a)).toBe(true);
    expect(refused).toEqual(['over-reserve:walled']);
    expect(gate.load('agy-1').reservations.find((r) => r.id === id)?.lastRenewRefusal).toEqual({ atMs: NOW + 2 * HOUR, reason: 'over-reserve:walled' });
  });
});

describe('P9: the 500-reservation cap is a corruption guard', () => {
  it('at the cap admission refuses with a reason; one below it admits', () => {
    const gate = new AntigravityQuotaGate();
    for (let i = 0; i < ANTIGRAVITY_RESERVATION_CAP - 1; i++) gate.reserve('agy-1', { lane: 'job', deadlineMs: 10 * HOUR }, NOW);
    const a = acct('agy-1', null);
    expect(gate.peek(a, 'session', NOW).admit).toBe(true);
    gate.reserve('agy-1', { lane: 'job', deadlineMs: 10 * HOUR }, NOW);
    expect(gate.peek(a, 'session', NOW)).toEqual({ admit: false, reason: 'reservation-cap' });
  });
});

describe('D40: seeds until five isolated samples, then the 75th percentile', () => {
  const sample = (pct: number, i: number) => ({ lane: 'job', group: 'gemini', fiveHourPct: pct, weeklyPct: pct / 4, atMs: NOW - (10 - i) * MIN });

  it('four samples: the seed', () => withTmp((dir) => {
    const file = path.join(dir, 'quota-state.json');
    fs.writeFileSync(file, JSON.stringify({ version: 1, walls: {}, reservations: [], samples: [1, 1, 1, 1].map(sample) }));
    const gate = new AntigravityQuotaGate({ stateFileFor: () => file });
    gate.load('agy-1');
    expect(gate.estimate({ lane: 'job' })).toEqual(ANTIGRAVITY_SEED_ESTIMATES.job);
  }));

  it('five samples: their p75, which may be below the seed', () => withTmp((dir) => {
    const file = path.join(dir, 'quota-state.json');
    fs.writeFileSync(file, JSON.stringify({ version: 1, walls: {}, reservations: [], samples: [0.5, 1, 1.5, 2, 9].map(sample) }));
    const gate = new AntigravityQuotaGate({ stateFileFor: () => file });
    gate.load('agy-1');
    expect(gate.estimate({ lane: 'job' })).toEqual({ fiveHourPct: 2, weeklyPct: 0.5 });
  }));

  it('agyPercentile is nearest-rank', () => {
    expect(agyPercentile([4, 1, 3, 2], 0.75)).toBe(3);
    expect(agyPercentile([5], 0.75)).toBe(5);
    expect(agyPercentile([], 0.75)).toBe(0);
  });
});

describe('D41: the job/review reserve scales with the time left to the reset', () => {
  it('scaled = threshold × time to reset / window; unknown reset = full; a passed reset = the wall floor', () => {
    expect(agyScaledReserve(20, NOW + 2.5 * HOUR, 5 * HOUR, NOW)).toBe(10);
    expect(agyScaledReserve(20, null, 5 * HOUR, NOW)).toBe(20);
    expect(agyScaledReserve(20, NOW + 10 * HOUR, 5 * HOUR, NOW)).toBe(20);
    expect(agyScaledReserve(20, NOW - 1, 5 * HOUR, NOW)).toBeGreaterThan(0);
    expect(agyScaledReserve(20, NOW - 1, 5 * HOUR, NOW)).toBeLessThan(1e-6);
  });

  it('12 % left: a job is refused 2.5 h before the reset (needs 10 after its 3 %) and admitted 2 h before (needs 8)', () => {
    const at = (fiveResetMs: number) => acct('agy-1', q(12, 90, NOW - 10 * MIN, { fiveResetMs }));
    expect(new AntigravityQuotaGate().peek(at(NOW + 2.5 * HOUR), 'job', NOW)).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(new AntigravityQuotaGate().peek(at(NOW + 2 * HOUR), 'job', NOW).admit).toBe(true);
  });
});

describe('D45: suspect readings', () => {
  it('a pre-exhaustion suspicion is NOT cleared by a lower page reading; it clears at the reset', () => {
    const gate = new AntigravityQuotaGate();
    // Both windows reset in 2 h, so the wall (D71: the later trusted reset) also ends then.
    const before = q(80, 90, NOW - 20 * MIN, { fiveResetMs: NOW + 2 * HOUR, weekResetMs: NOW + 2 * HOUR });
    gate.markWalled('agy-1', NOW + 30 * MIN, NOW - 10 * MIN, 'gemini', before);
    expect(gate.load('agy-1').suspect?.gemini?.kind).toBe('pre-exhaustion');
    const lower = acct('agy-1', q(60, 90, NOW - MIN, { fiveResetMs: NOW + 2 * HOUR }));
    expect(gate.readingFor(lower, 'gemini', NOW).suspect).toBe(true);
    expect(gate.readingFor(lower, 'gemini', NOW + 2 * HOUR + 1).suspect).toBe(false);
  });

  it('a CLI reading that agrees within one point clears it; one that does not, does not; it asks for the cross-check once', () => {
    const asked: string[] = [];
    let cli: AccountQuotaSnapshot | null = null;
    const gate = new AntigravityQuotaGate({ peerReadings: () => (cli ? [cli] : []), onSuspect: (id, g) => asked.push(`${id}:${g}`) });
    gate.markWalled('agy-1', NOW + HOUR, NOW - 10 * MIN, 'gemini', q(80, 90, NOW - 20 * MIN));
    const page = acct('agy-1', q(80, 90, NOW - 20 * MIN));
    expect(gate.readingFor(page, 'gemini', NOW).suspect).toBe(true);
    expect(gate.readingFor(page, 'gemini', NOW + MIN).suspect).toBe(true);
    expect(asked).toEqual(['agy-1:gemini']);
    cli = q(78.5, 90, NOW - 5 * MIN, { source: 'antigravity-cli-usage' });
    expect(gate.readingFor(page, 'gemini', NOW + 2 * MIN).suspect).toBe(true);
    cli = q(79.2, 90.4, NOW - 4 * MIN, { source: 'antigravity-cli-usage' });
    expect(gate.readingFor(page, 'gemini', NOW + 3 * MIN).suspect).toBe(false);
  });

  it('agyReadingsAgree needs one shared window and every shared window within a point', () => {
    const r = (f: number | null, w: number | null) => ({ fiveHourRemainingPct: f, weeklyRemainingPct: w });
    expect(agyReadingsAgree(r(50, 50), r(51, 49))).toBe(true);
    expect(agyReadingsAgree(r(50, 50), r(51.5, 50))).toBe(false);
    expect(agyReadingsAgree(r(50, null), r(null, 50))).toBe(false);
    expect(agyReadingsAgree(null, r(1, 1))).toBe(false);
  });

  it("a peer's wall is not lifted early by a reading here (its setter's rules), a local one is", () => {
    const peerWall: AgyPeerAccountState = { machineId: 'm-peer', fetchedAtMs: NOW, snapshot: null, walls: { gemini: { untilMs: NOW + HOUR, setAtMs: NOW - 30 * MIN, setBy: 'm-peer' } } };
    const cli = q(80, 90, NOW - MIN, { source: 'antigravity-cli-usage' });
    expect(new AntigravityQuotaGate({ peerStates: () => [peerWall] }).peek(acct('agy-1', cli), 'job', NOW)).toEqual({ admit: false, reason: 'walled' });
    const local = new AntigravityQuotaGate({ peerStates: () => [] });
    local.markWalled('agy-1', NOW + HOUR, NOW - 30 * MIN);
    expect(local.peek(acct('agy-1', cli), 'job', NOW).admit).toBe(true);
  });

  it('only early lifts count toward the flapping brake: walls that hold to their reset do not', () => {
    const gate = new AntigravityQuotaGate();
    for (let i = 0; i < 5; i++) gate.markWalled('agy-1', NOW + i * HOUR + 30 * MIN, NOW + i * HOUR);
    expect(gate.isFlapping('agy-1', NOW + 5 * HOUR)).toBe(false);
  });

  it('three early lifts in 24 h engage the brake and book one repair record', () => {
    const flaps: string[] = [];
    const gate = new AntigravityQuotaGate({ onFlapping: (id) => flaps.push(id) });
    for (let i = 0; i < 3; i++) {
      const t = NOW + i * 2 * HOUR;
      gate.markWalled('agy-1', t + HOUR, t);
      const cli = acct('agy-1', q(80, 90, t + MIN, { source: 'antigravity-cli-usage' }));
      expect(gate.peek(cli, 'job', t + 2 * MIN).admit).toBe(true);
    }
    expect(gate.isFlapping('agy-1', NOW + 5 * HOUR)).toBe(true);
    expect(flaps).toEqual(['agy-1']);
    gate.markWalled('agy-1', NOW + 7 * HOUR, NOW + 6 * HOUR);
    const cli = acct('agy-1', q(80, 90, NOW + 6 * HOUR + MIN, { source: 'antigravity-cli-usage' }));
    expect(gate.peek(cli, 'job', NOW + 6 * HOUR + 2 * MIN)).toEqual({ admit: false, reason: 'walled' });
  });

  it('the published state carries the setter and when a suspicion ends', () => {
    const gate = new AntigravityQuotaGate({ selfMachineId: () => 'm-self' });
    gate.markWalled('agy-1', NOW + HOUR, NOW - MIN, 'gemini', q(80, 90, NOW - 20 * MIN, { fiveResetMs: NOW + 2 * HOUR }));
    const g = gate.publishedState(acct('agy-1', null), NOW).gemini;
    // D71: the reading shows no window empty, so the wall runs to the later trusted reset (weekly).
    expect(g.wall).toEqual({ untilMs: NOW + 7 * 24 * HOUR, setAtMs: NOW - MIN, setBy: 'm-self' });
    expect(g.suspect).toBe(true);
    expect(g.suspectUntilMs).toBe(NOW + 2 * HOUR);
  });
});

describe('D37: setting a wall pushes it', () => {
  it('onWallSet receives the wall; a throwing hook never stops the wall', () => {
    const seen: Array<[string, string, number]> = [];
    new AntigravityQuotaGate({ onWallSet: (id, g, w) => seen.push([id, g, w.untilMs]) }).markWalled('agy-1', NOW + HOUR, NOW, 'claude-gpt');
    expect(seen).toEqual([['agy-1', 'claude-gpt', NOW + HOUR]]);
    const g = new AntigravityQuotaGate({ onWallSet: () => { throw new Error('x'); } });
    g.markWalled('agy-1', NOW + HOUR, NOW);
    expect(g.wallUntil('agy-1', NOW)).toBe(NOW + HOUR);
  });
});

describe('D66: the reserve is ONE agent-wide value (replaces D58)', () => {
  const peer = (minFiveHourPct: number, minWeeklyPct: number): AgyPeerAccountState =>
    ({ machineId: 'm-peer', fetchedAtMs: NOW, snapshot: null, reserve: { minFiveHourPct, minWeeklyPct } });

  it("a peer's own configured reserve no longer tightens this machine's", () => {
    const a = acct('agy-1', q(30, 90));
    expect(new AntigravityQuotaGate({ peerStates: () => [peer(30, 15)] }).effectiveThresholds(a, NOW)).toEqual(expect.objectContaining({ minFiveHourPct: 20, minWeeklyPct: 15 }));
  });

  it('the agent-wide value replaces the configured one, on both sides of the boundary', () => {
    const a = acct('agy-1', q(30, 90));
    expect(new AntigravityQuotaGate({ agentReserve: () => ({ minFiveHourPct: 25, minWeeklyPct: 15 }) }).peek(a, 'job', NOW).admit).toBe(true); // 30 − 3 ≥ 25
    expect(new AntigravityQuotaGate({ agentReserve: () => ({ minFiveHourPct: 28, minWeeklyPct: 15 }) }).peek(a, 'job', NOW)).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(new AntigravityQuotaGate({ agentReserve: () => null, thresholds: { minFiveHourPct: 28 } }).peek(a, 'job', NOW).admit).toBe(false);
  });

  it('a reserve above 50 % is clamped to 50 and one repair record names it', () => {
    const repairs: string[] = [];
    const gate = new AntigravityQuotaGate({ agentReserve: () => ({ minFiveHourPct: 70, minWeeklyPct: 50 }), onRepair: (k) => repairs.push(k) });
    expect(gate.thresholds()).toEqual(expect.objectContaining({ minFiveHourPct: 50, minWeeklyPct: 50 }));
    gate.thresholds();
    expect(repairs).toEqual(['reserve-clamped']);
  });
});

describe("clamp: a peer's reservation sum", () => {
  it('is capped at 500 × the largest lane seed, with a repair record; a normal sum passes through', () => {
    const repairs: string[] = [];
    const cap = 500 * Math.max(...Object.values(ANTIGRAVITY_SEED_ESTIMATES).map((x) => x.fiveHourPct));
    const huge: AgyPeerAccountState = { machineId: 'm-peer', fetchedAtMs: NOW, snapshot: null, outstanding: { gemini: { fiveHourPct: cap + 1, weeklyPct: 0 } } };
    const gate = new AntigravityQuotaGate({ peerStates: () => [huge], onRepair: (k) => repairs.push(k) });
    expect(gate.peerOutstanding(acct('agy-1', null), 'gemini', NOW).fiveHourPct).toBe(cap);
    expect(repairs).toEqual(['peer-reservation-sum-capped']);
    const ok: AgyPeerAccountState = { ...huge, outstanding: { gemini: { fiveHourPct: 6, weeklyPct: 1 } } };
    expect(new AntigravityQuotaGate({ peerStates: () => [ok] }).peerOutstanding(acct('agy-1', null), 'gemini', NOW)).toEqual({ fiveHourPct: 6, weeklyPct: 1 });
  });
});

describe('D71: when a wall ends', () => {
  it('uses the exhausted window\'s reset when it is at least 5 minutes ahead; else the hint; else 5 hours', () => {
    const empty5 = q(0, 90, NOW - MIN, { fiveResetMs: NOW + 2 * HOUR });
    expect(agyWallEndMs({ snapshot: empty5, group: 'gemini', nowMs: NOW })).toBe(NOW + 2 * HOUR);
    const soon = q(0, 90, NOW - MIN, { fiveResetMs: NOW + 4 * MIN });
    expect(agyWallEndMs({ snapshot: soon, group: 'gemini', nowMs: NOW, hintMs: NOW + 3 * HOUR })).toBe(NOW + 3 * HOUR);
    expect(agyWallEndMs({ snapshot: soon, group: 'gemini', nowMs: NOW })).toBe(NOW + 5 * HOUR);
    const five = q(0, 90, NOW - MIN, { fiveResetMs: NOW + 5 * MIN });
    expect(agyWallEndMs({ snapshot: five, group: 'gemini', nowMs: NOW })).toBe(NOW + 5 * MIN);
  });

  it('ignores a reading taken before the last reset', () => {
    const old = q(0, 90, NOW - 2 * HOUR, { fiveResetMs: NOW + 2 * HOUR });
    expect(agyWallEndMs({ snapshot: old, group: 'gemini', nowMs: NOW, lastResetAtMs: NOW - HOUR })).toBe(NOW + 5 * HOUR);
    expect(agyWallEndMs({ snapshot: old, group: 'gemini', nowMs: NOW, lastResetAtMs: NOW - 3 * HOUR })).toBe(NOW + 2 * HOUR);
  });

  it('with the exhausted window unknown, uses the later of the group\'s trusted resets', () => {
    const room = q(40, 90, NOW - MIN, { fiveResetMs: NOW + 2 * HOUR, weekResetMs: NOW + 50 * HOUR });
    expect(agyWallEndMs({ snapshot: room, group: 'gemini', nowMs: NOW })).toBe(NOW + 50 * HOUR);
  });

  it('a new wall within 15 minutes of a reset lift counts toward the flapping brake; at 16 minutes it does not', () => {
    const at = (gap: number) => {
      const gate = new AntigravityQuotaGate();
      let t = NOW;
      for (let i = 0; i < 3; i++) {
        gate.markWalled('agy-1', t + HOUR, t);
        t = t + HOUR + gap; // the wall ran to its reset, then a new wall `gap` later
      }
      gate.markWalled('agy-1', t + HOUR, t);
      return gate.isFlapping('agy-1', t);
    };
    expect(at(15 * MIN)).toBe(true);
    expect(at(16 * MIN)).toBe(false);
  });
});

describe('P10', () => {
  it('a CLI /usage reading lifts a wall only with its identity check and room in the walled group', () => {
    const lift = (snap: AccountQuotaSnapshot) => {
      const gate = new AntigravityQuotaGate();
      gate.markWalled('agy-1', NOW + HOUR, NOW - 30 * MIN);
      return gate.peek(acct('agy-1', snap), 'job', NOW).admit;
    };
    expect(lift(q(80, 90, NOW - MIN, { source: 'antigravity-cli-usage' }))).toBe(true);
    expect(lift(q(80, 90, NOW - MIN, { source: 'antigravity-cli-usage', identity: null }))).toBe(false);
    expect(lift(q(80, 90, NOW - MIN, { source: 'antigravity-cli-usage', identity: 'someone@example.com' }))).toBe(false);
    expect(lift(q(0, 90, NOW - MIN, { source: 'antigravity-cli-usage' }))).toBe(false);
  });

  it('a sample whose drop is more than its tokens imply is discarded; one in line is kept', () => {
    const prior = [1, 2, 3].map((i) => ({ lane: 'job' as const, group: 'gemini' as const, fiveHourPct: 1, weeklyPct: 0.1, atMs: NOW - i * HOUR, tokens: 1000 }));
    const sample = (pct: number) => ({ lane: 'job' as const, group: 'gemini' as const, fiveHourPct: pct, weeklyPct: 0.1, atMs: NOW, tokens: 1000 });
    expect(agySampleConsistentWithTokens(sample(4), prior)).toBe(true); // ≤ 1 × 3 + 1
    expect(agySampleConsistentWithTokens(sample(4.1), prior)).toBe(false);
    expect(agySampleConsistentWithTokens({ ...sample(40), tokens: undefined }, prior)).toBe(true);
    expect(agySampleConsistentWithTokens(sample(40), prior.slice(0, 2))).toBe(true);
  });

  it('six refused renewals in a row raise one signal-only alert; an admitted renewal resets the count', () => {
    const alerts: number[] = [];
    const gate = new AntigravityQuotaGate({ onOverReserveAlert: (_a, _r, n) => alerts.push(n) });
    const id = gate.reserve('agy-1', { lane: 'session' }, NOW);
    const walledAcct = acct('agy-1', q(0, 0, NOW));
    for (let i = 1; i <= 7; i++) expect(gate.renewAgyReservation('agy-1', id, NOW + i * MIN, walledAcct)).toBe(true);
    expect(alerts).toEqual([6]);
    const fine = acct('agy-1', q(80, 90, NOW + 8 * MIN));
    gate.renewAgyReservation('agy-1', id, NOW + 9 * MIN, fine);
    expect(gate.load('agy-1').reservations.find((r) => r.id === id)?.renewRefusals).toBeUndefined();
  });
});

describe('D79: each machine admits against its share of the headroom between pulls', () => {
  it('two machines, 30 % left, 20 % reserve, 3 % seeds: together they never over-admit (the 6-job case)', () => {
    const reading = q(30, 90);
    // Each sees the other as holding the account (from an earlier pull) but not its new reservations.
    const peerOf = (id: string): AgyPeerAccountState[] => [{ machineId: id, fetchedAtMs: NOW - MIN, snapshot: null, outstanding: { gemini: { fiveHourPct: 0, weeklyPct: 0 } } }];
    const gateA = new AntigravityQuotaGate({ peerStates: () => peerOf('b') });
    const gateB = new AntigravityQuotaGate({ peerStates: () => peerOf('a') });
    const a = acct('agy-1', reading);
    let admitted = 0;
    for (let i = 0; i < 6; i++) {
      for (const g of [gateA, gateB]) if (placeAntigravityWork([a], { lane: 'job', nowMs: NOW + i, gate: g }).kind === 'antigravity') admitted += 1;
    }
    // Headroom 10 %, shared by 2: 5 % each ⇒ one 3 % job per machine (6 % ≤ 10 %), never 6 jobs.
    expect(admitted).toBe(2);
    expect(admitted * ANTIGRAVITY_SEED_ESTIMATES.job.fiveHourPct).toBeLessThanOrEqual(30 - 20);
  });

  it('alone, the whole headroom is this machine\'s (three 3 % jobs fit in 10 %)', () => {
    const gate = new AntigravityQuotaGate({ peerStates: () => [] });
    const a = acct('agy-1', q(30, 90));
    let admitted = 0;
    for (let i = 0; i < 6; i++) if (placeAntigravityWork([a], { lane: 'job', nowMs: NOW + i, gate }).kind === 'antigravity') admitted += 1;
    expect(admitted).toBe(3);
  });

  it('the session lane is unaffected by the share', () => {
    const gate = new AntigravityQuotaGate({ peerStates: () => [{ machineId: 'b', fetchedAtMs: NOW, snapshot: null }] });
    expect(gate.peek(acct('agy-1', q(21, 90)), 'session', NOW)).toEqual({ admit: true, basis: 'reading' });
  });
});

describe('D64: credit-drop attribution', () => {
  it('the verdict: a rise is a new baseline, no change is unchanged, a drop pauses only when a run overlapped', () => {
    expect(agyCreditVerdict(100, 120, true)).toBe('new-baseline');
    expect(agyCreditVerdict(100, 100, true)).toBe('unchanged');
    expect(agyCreditVerdict(100, 90, true)).toBe('precautionary-pause');
    expect(agyCreditVerdict(100, 90, false)).toBe('unattributed-account-activity');
  });

  it('a local run overlapping the gap → precautionary pause; none → unattributed account activity, account open', () => {
    const gate = new AntigravityQuotaGate({ selfMachineId: () => 'm-self', peerStates: () => [] });
    const a = acct('agy-1', null);
    const id = gate.reserve('agy-1', { lane: 'job' }, NOW);
    gate.finish('agy-1', id, NOW + 10 * MIN);
    expect(gate.judgeCreditChange(a, { fromMs: NOW + 5 * MIN, toMs: NOW + 20 * MIN, before: 100, after: 90 }, NOW + 21 * MIN))
      .toEqual(expect.objectContaining({ verdict: 'precautionary-pause', overlapBy: ['m-self'] }));
    expect(gate.judgeCreditChange(a, { fromMs: NOW + 11 * MIN, toMs: NOW + 20 * MIN, before: 100, after: 90 }, NOW + 21 * MIN))
      .toEqual(expect.objectContaining({ verdict: 'unattributed-account-activity', overlapBy: [] }));
    expect(gate.load('agy-1').creditEvents?.map((e) => e.verdict)).toEqual(['precautionary-pause', 'unattributed-account-activity']);
  });

  it("a peer's run (from its published runs) overlaps; a peer pulled before the gap ended counts as overlapping", () => {
    const a = acct('agy-1', null);
    const peerRun: AgyPeerAccountState = { machineId: 'm-peer', fetchedAtMs: NOW + 25 * MIN, snapshot: null, runs: [{ fromMs: NOW + 12 * MIN, toMs: null }] };
    expect(new AntigravityQuotaGate({ peerStates: () => [peerRun] }).runsOverlapping(a, NOW + 11 * MIN, NOW + 20 * MIN, NOW + 26 * MIN)).toEqual(['m-peer']);
    const idle: AgyPeerAccountState = { ...peerRun, runs: [] };
    expect(new AntigravityQuotaGate({ peerStates: () => [idle] }).runsOverlapping(a, NOW + 11 * MIN, NOW + 20 * MIN, NOW + 26 * MIN)).toEqual([]);
    const early: AgyPeerAccountState = { ...idle, fetchedAtMs: NOW + 15 * MIN };
    expect(new AntigravityQuotaGate({ peerStates: () => [early] }).runsOverlapping(a, NOW + 11 * MIN, NOW + 20 * MIN, NOW + 26 * MIN)).toEqual(['m-peer?']);
  });
});

describe('S9: state is served from memory and re-read when the file changes', () => {
  it('an outside write to the file is seen; no change, no re-read', () => withTmp((dir) => {
    const file = quotaStatePathForHome(path.join(dir, 'antigravity-cli-1', 'tools'));
    expect(file).toBe(path.join(dir, 'antigravity-cli-1', 'quota-state.json'));
    expect(quotaStatePathForHome(path.join(dir, 'antigravity-cli-1'))).toBe(path.join(dir, 'antigravity-cli-1', 'quota-state.json'));
    const gate = new AntigravityQuotaGate({ stateFileFor: () => file });
    gate.markWalled('agy-1', NOW + HOUR, NOW);
    const first = gate.load('agy-1');
    expect(gate.load('agy-1')).toBe(first);
    const next = { ...JSON.parse(fs.readFileSync(file, 'utf8')), walls: {} };
    fs.writeFileSync(file, JSON.stringify(next) + '   ');
    expect(gate.wallUntil('agy-1', NOW)).toBeNull();
  }));
});

describe('admission refusals are remembered for the Accounts row', () => {
  it('a real refusal is kept; a dry-run peek is not', () => {
    const gate = new AntigravityQuotaGate();
    const a = acct('agy-1', q(10, 90));
    gate.peek(a, 'job', NOW, { dryRun: true });
    expect(gate.lastRefusal('agy-1')).toBeNull();
    gate.peek(a, 'job', NOW);
    expect(gate.lastRefusal('agy-1')).toEqual({ atMs: NOW, lane: 'job', reason: 'quota-reserve' });
  });
});

describe('owner-use estimate: account-wide drop minus Instar booked usage', () => {
  const r = (atMin: number, five: number | null, week: number | null) => ({ atMs: NOW + atMin * MIN, five, week });

  it('subtracts what Instar booked between the readings', () => {
    const est = agyOwnerUseEstimate([r(0, 90, 80), r(60, 70, 74)], [{ atMs: NOW + 30 * MIN, five: 6, week: 2 }]);
    expect(est).toEqual({ fiveHourPct: 14, weeklyPct: 4, fromMs: NOW, toMs: NOW + 60 * MIN });
  });

  it('a pair across a reset (the reading rose) is not a measurement; Instar booking more than the drop floors at 0', () => {
    expect(agyOwnerUseEstimate([r(0, 10, 80), r(60, 95, 78), r(120, 90, 77)], []).fiveHourPct).toBe(5);
    expect(agyOwnerUseEstimate([r(0, 90, 80), r(60, 88, 80)], [{ atMs: NOW + MIN, five: 5, week: 1 }])).toEqual(expect.objectContaining({ fiveHourPct: 0, weeklyPct: 0 }));
  });

  it('no prior reading → unknown', () => {
    expect(agyOwnerUseEstimate([], [])).toEqual({ fiveHourPct: null, weeklyPct: null, fromMs: null, toMs: null });
    expect(agyOwnerUseEstimate([r(0, 90, 80)], [])).toEqual({ fiveHourPct: null, weeklyPct: null, fromMs: null, toMs: null });
    expect(agyOwnerUseEstimate([r(0, null, 80), r(60, 50, null)], []).fiveHourPct).toBeNull();
  });

  it('the gate logs readings and bookings, and the weekly line says it in plain words', () => {
    const gate = new AntigravityQuotaGate();
    gate.readingFor(acct('agy-1', q(90, 80, NOW)), 'gemini', NOW);
    gate.reserve('agy-1', { lane: 'job' }, NOW + MIN);
    gate.readingFor(acct('agy-1', q(80, 77, NOW + HOUR)), 'gemini', NOW + HOUR);
    const est = gate.ownerUse('agy-1', 'gemini', NOW + HOUR);
    expect(est.fiveHourPct).toBe(7);
    expect(est.weeklyPct).toBe(2.25);
    expect(agyOwnerUseLine('one@example.com', 'gemini', est)).toMatch(/about 2.25% of the weekly allowance went to your own use/);
    expect(agyOwnerUseLine('one@example.com', 'gemini', agyOwnerUseEstimate([], []))).toMatch(/unknown/);
  });
});
