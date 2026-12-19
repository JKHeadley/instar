/**
 * Project Momentum S10: the continuation's pure rules (docs/specs/project-momentum-s10-continuation.md §5, §7).
 *
 * clampS10Config (Fixed limits), the background hold and the owner-turn hold (§5), the chain window's ordered evidence
 * (§7.2, C19's "a change already in the baseline writes no chain-link", R115), and the stall-to-next-step measure
 * (§7.4, R108).
 */
import { describe, it, expect } from 'vitest';
import {
  clampS10Config, S10_DEFAULTS, computeBackgroundHold, BACKGROUND_HOLD_MAX_MS, ownerTurnHoldUntil, chainEvidence, stallEntries, stallMeasure,
  type StallEntry,
} from '../../src/core/MomentumContinuation.js';

const T0 = Date.parse('2026-11-29T18:00:00.000Z');
const MIN = 60_000;

describe('clampS10Config (Fixed limits)', () => {
  it('R-limits: defaults for a missing or non-numeric value', () => {
    expect(clampS10Config(null)).toEqual(S10_DEFAULTS);
    expect(clampS10Config(undefined)).toEqual({ ownerTurnHoldMinutes: 5, chainedWakesPerDay: 24, chainSkewMs: 30_000 });
    expect(clampS10Config({ ownerTurnHoldMinutes: 'five', chainedWakesPerDay: NaN, chainSkewSeconds: '30' })).toEqual(S10_DEFAULTS);
  });
  it('R-limits: owner-turn hold in [0, 30] minutes, chained wakes in [0, 48] a day (whole), skew at least 5 s', () => {
    expect(clampS10Config({ ownerTurnHoldMinutes: -1 }).ownerTurnHoldMinutes).toBe(0);
    expect(clampS10Config({ ownerTurnHoldMinutes: 0 }).ownerTurnHoldMinutes).toBe(0);
    expect(clampS10Config({ ownerTurnHoldMinutes: 30 }).ownerTurnHoldMinutes).toBe(30);
    expect(clampS10Config({ ownerTurnHoldMinutes: 31 }).ownerTurnHoldMinutes).toBe(30);
    expect(clampS10Config({ chainedWakesPerDay: -3 }).chainedWakesPerDay).toBe(0);
    expect(clampS10Config({ chainedWakesPerDay: 48 }).chainedWakesPerDay).toBe(48);
    expect(clampS10Config({ chainedWakesPerDay: 49 }).chainedWakesPerDay).toBe(48);
    expect(clampS10Config({ chainedWakesPerDay: 2.7 }).chainedWakesPerDay).toBe(2);
    expect(clampS10Config({ chainSkewSeconds: 1 }).chainSkewMs).toBe(5_000);
    expect(clampS10Config({ chainSkewSeconds: 5 }).chainSkewMs).toBe(5_000);
    expect(clampS10Config({ chainSkewSeconds: 45 }).chainSkewMs).toBe(45_000);
    expect(clampS10Config({ chainSkewSeconds: 100_000 }).chainSkewMs).toBe(10 * MIN);
  });
});

describe('§5 the background hold and the owner-turn hold', () => {
  const base = { stopAt: T0, prevTurnEndAt: T0 - 10 * MIN, liveSubagents: [] as Array<{ agentId: string; startedAt: number }>, openTasks: [] as Array<{ taskKey: string; startedAt: number | null }>, heldBefore: new Set<string>() };
  it('R109: a live subagent holds, for at most an hour from the Stop', () => {
    expect(computeBackgroundHold({ ...base, liveSubagents: [{ agentId: 'a1', startedAt: T0 - 20 * MIN }] }))
      .toEqual({ kind: 'subagent', startedAt: T0 - 20 * MIN, untilMs: T0 + BACKGROUND_HOLD_MAX_MS, taskKey: 'subagent:a1' });
    expect(BACKGROUND_HOLD_MAX_MS).toBe(60 * MIN);
  });
  it('R118: a background task holds only when started since the previous turn end; a task that already held never holds again', () => {
    expect(computeBackgroundHold({ ...base, openTasks: [{ taskKey: 'sh1', startedAt: T0 - 20 * MIN }] })).toBeNull(); // before the previous turn end
    expect(computeBackgroundHold({ ...base, openTasks: [{ taskKey: 'sh1', startedAt: null }] })).toBeNull();
    expect(computeBackgroundHold({ ...base, openTasks: [{ taskKey: 'sh2', startedAt: T0 - 5 * MIN }] }))
      .toEqual({ kind: 'background-task', startedAt: T0 - 5 * MIN, untilMs: T0 + 60 * MIN, taskKey: 'task:sh2' });
    expect(computeBackgroundHold({ ...base, openTasks: [{ taskKey: 'sh2', startedAt: T0 - 5 * MIN }], heldBefore: new Set(['task:sh2']) })).toBeNull();
    expect(computeBackgroundHold({ ...base, prevTurnEndAt: null, openTasks: [{ taskKey: 'sh3', startedAt: T0 - 999 * MIN }] })).toMatchObject({ kind: 'background-task' });
    // A subagent that already held falls through to a task that has not.
    expect(computeBackgroundHold({ ...base, liveSubagents: [{ agentId: 'a1', startedAt: T0 - MIN }], openTasks: [{ taskKey: 'sh4', startedAt: T0 - MIN }], heldBefore: new Set(['subagent:a1']) }))
      .toMatchObject({ kind: 'background-task', taskKey: 'task:sh4' });
    expect(computeBackgroundHold(base)).toBeNull();
  });
  it('R110: the owner-turn hold follows a turn the owner opened, for the configured minutes; 0 turns it off', () => {
    expect(ownerTurnHoldUntil(true, T0, S10_DEFAULTS)).toBe(T0 + 5 * MIN);
    expect(ownerTurnHoldUntil(false, T0, S10_DEFAULTS)).toBeNull();
    expect(ownerTurnHoldUntil(true, T0, clampS10Config({ ownerTurnHoldMinutes: 0 }))).toBeNull();
    expect(ownerTurnHoldUntil(true, T0, clampS10Config({ ownerTurnHoldMinutes: 12 }))).toBe(T0 + 12 * MIN);
  });
});

describe('§7.2 the chain window (chainEvidence)', () => {
  const D = T0; // the delivering row
  const ev = (over: Partial<Parameters<typeof chainEvidence>[0]> = {}) => chainEvidence({
    baseline: { 'pr:4100': 'OPEN:a', 'ci:main': 'pending' },
    current: new Map([['pr:4100', 'OPEN:b'], ['ci:main', 'pending']]),
    eventAt: new Map([['pr:4100', D + 2 * MIN]]),
    deliveringAt: D, markerAt: D + 1_000, kind: 'new-turn', turnEndAt: D + 4 * MIN, skewMs: 30_000, ...over,
  });
  it('R115: a commit 2 min after delivering and 2 min before turnEndAt is a chain', () => {
    expect(ev()).toBe('chain');
  });
  it('R115: an event time inside either skew band, or missing, is chain-order-unknown', () => {
    expect(ev({ eventAt: new Map([['pr:4100', D + 4 * MIN - 10_000]]) })).toBe('chain-order-unknown'); // 10 s before turnEndAt
    expect(ev({ eventAt: new Map([['pr:4100', D + 10_000]]) })).toBe('chain-order-unknown'); // 10 s after delivering
    expect(ev({ eventAt: new Map([['pr:4100', D + 30_000]]) })).toBe('chain-order-unknown'); // exactly at the bound: strict
    expect(ev({ eventAt: new Map([['pr:4100', null]]) })).toBe('chain-order-unknown');
    expect(ev({ eventAt: new Map() })).toBe('chain-order-unknown');
    expect(ev({ eventAt: new Map([['pr:4100', D - MIN]]) })).toBe('chain-order-unknown'); // a CI run before the delivering row
  });
  it('R115: no baseline (the read failed or timed out, or an adopted delivery) is chain-order-unknown', () => {
    expect(ev({ baseline: null })).toBe('chain-order-unknown');
  });
  it('C19: a change already present in the delivery-time baseline writes no chain-link (no-change)', () => {
    expect(ev({ current: new Map([['pr:4100', 'OPEN:a'], ['ci:main', 'pending']]) })).toBe('no-change');
    expect(ev({ current: new Map([['pr:4100', null]]) })).toBe('no-change'); // an unreadable current fingerprint is no change
    expect(ev({ current: new Map([['pr:9999', 'MERGED:x']]), eventAt: new Map([['pr:9999', D + 2 * MIN]]) })).toBe('no-change'); // not in the baseline
  });
  it('R115: a queued-mid-turn receipt\'s window starts at max(delivering, markerAt) + ε', () => {
    const queued = { kind: 'queued-mid-turn' as const, markerAt: D + 3 * MIN, turnEndAt: D + 10 * MIN };
    expect(ev({ ...queued, eventAt: new Map([['pr:4100', D + 2 * MIN]]) })).toBe('chain-order-unknown'); // before the queued marker
    expect(ev({ ...queued, eventAt: new Map([['pr:4100', D + 3 * MIN + 20_000]]) })).toBe('chain-order-unknown'); // inside its skew band
    expect(ev({ ...queued, eventAt: new Map([['pr:4100', D + 4 * MIN]]) })).toBe('chain');
    expect(ev({ ...queued, markerAt: D - 5 * MIN, eventAt: new Map([['pr:4100', D + 20_000]]) })).toBe('chain-order-unknown'); // delivering is the floor
    expect(ev({ kind: 'new-turn', markerAt: D + 3 * MIN, turnEndAt: D + 10 * MIN, eventAt: new Map([['pr:4100', D + 2 * MIN]]) })).toBe('chain'); // new-turn ignores markerAt
  });
  it('R115: one ordered change among several is enough', () => {
    expect(ev({ current: new Map([['pr:4100', 'OPEN:b'], ['ci:main', 'success']]), eventAt: new Map([['pr:4100', null], ['ci:main', D + 2 * MIN]]) })).toBe('chain');
  });
});

describe('§7.4 the stall-to-next-step measure', () => {
  it('R108: four stalls (answered at 2 min, held 45 min then repaired, open 40 min, owner-resumed at 35 min) leave 3 of 4 unanswered at 30 minutes', () => {
    const now = T0 + 60 * MIN;
    const stalls: StallEntry[] = [
      { episodeKey: 'e1', turnEndAt: T0, state: 'answered', closedAt: T0 + 2 * MIN, latencyMs: 2 * MIN, kind: 'new-turn', holdReason: 'none', source: 'momentum' },
      { episodeKey: 'e2', turnEndAt: T0, state: 'answered', closedAt: T0 + 45 * MIN, latencyMs: 45 * MIN, kind: 'queued-mid-turn', holdReason: 'held', source: 'momentum' },
      { episodeKey: 'e3', turnEndAt: now - 40 * MIN, state: 'open' },
      { episodeKey: 'e4', turnEndAt: T0, state: 'owner-resumed', closedAt: T0 + 35 * MIN },
    ];
    const m = stallMeasure(stalls, now, (k) => (k === 'e3' ? 'background-hold' : 'none'));
    expect(m.unansweredAt30).toEqual({ eligible: 4, unanswered: 3, fraction: 0.75 });
    expect(m.answered).toEqual([
      { latencyMs: 2 * MIN, kind: 'new-turn', holdReason: 'none', source: 'momentum' },
      { latencyMs: 45 * MIN, kind: 'queued-mid-turn', holdReason: 'held', source: 'momentum' },
    ]);
    expect(m.open).toEqual([{ episodeKey: 'e3', ageMs: 40 * MIN, holdReason: 'background-hold' }]);
    expect(m.outcomeUnknown).toBe(0);
  });
  it('R108: a stall younger than 30 minutes is not eligible; resolved within 30 counts answered; an outcome-unknown is never answered', () => {
    const now = T0 + 60 * MIN;
    const m = stallMeasure([
      { episodeKey: 'young', turnEndAt: now - 10 * MIN, state: 'open' },
      { episodeKey: 'resolved', turnEndAt: T0, state: 'resolved', closedAt: T0 + 20 * MIN },
      { episodeKey: 'late-resolved', turnEndAt: T0, state: 'resolved', closedAt: T0 + 31 * MIN },
      { episodeKey: 'unknown', turnEndAt: T0, state: 'answered', latencyMs: MIN, outcomeUnknown: true },
    ], now);
    expect(m.unansweredAt30).toEqual({ eligible: 3, unanswered: 2, fraction: 2 / 3 });
    expect(m.outcomeUnknown).toBe(1);
    expect(stallMeasure([], now).unansweredAt30).toEqual({ eligible: 0, unanswered: 0, fraction: null });
  });
  it('R108: stallEntries reads the newest server stop-record revision of each episode, for the project only', () => {
    const KEY = 'telegram:150870';
    const rec = (episodeKey: string, physical: number, stall: Record<string, unknown> | undefined, over: Record<string, unknown> = {}) => ({
      origin: 'm1', data: { recordType: 'stop-record', conversationKey: KEY, writerRole: 'server', hlc: { physical, logical: 0 }, body: { episodeKey, ...(stall ? { stall } : {}) }, ...over },
    });
    const entries = [
      rec('e2', 5, { turnEndAt: T0 + 10, state: 'open' }),
      rec('e1', 1, { turnEndAt: T0, state: 'open' }),
      rec('e1', 3, { turnEndAt: T0, state: 'answered', latencyMs: 60_000, closedAt: T0 + 60_000 }),
      rec('e1', 2, { turnEndAt: T0, state: 'open' }), // older revision, arriving later
      rec('e3', 9, { turnEndAt: T0 + 5, state: 'open' }, { conversationKey: 'telegram:999' }),
      rec('e4', 9, { turnEndAt: T0 + 5, state: 'open' }, { writerRole: 'project-session' }),
      rec('e5', 9, undefined),
    ];
    expect(stallEntries(entries, KEY)).toEqual([
      { episodeKey: 'e1', turnEndAt: T0, state: 'answered', latencyMs: 60_000, closedAt: T0 + 60_000 },
      { episodeKey: 'e2', turnEndAt: T0 + 10, state: 'open' },
    ]);
  });
});
