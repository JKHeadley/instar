/**
 * Antigravity quota admission (spec antigravity-ai-pro-lane §6.4, as amended 2026-12-01):
 * known evidence first, no blind floor (a missing/stale reading admits every lane and is
 * booked `unmeasured`), seeds are floors, reservations count, group by model.
 */
import { describe, it, expect } from 'vitest';
import {
  ANTIGRAVITY_SEED_ESTIMATES,
  decideAntigravityAdmission,
  laneEstimate,
  quotaGroupForModel,
  type AntigravityLane,
} from '../../src/providers/adapters/antigravity-cli/admission.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const fresh = (five: number | null, week: number | null, ageMin = 10) => ({
  fiveHourRemainingPct: five,
  weeklyRemainingPct: week,
  measuredAtMs: NOW - ageMin * 60_000,
});
const LANES: AntigravityLane[] = ['reviewer', 'job', 'session'];

describe('decideAntigravityAdmission — thresholds', () => {
  it('admits on a fresh reading above both thresholds', () => {
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(80, 90) }))
      .toEqual({ admit: true, basis: 'reading' });
  });

  it('admits at exactly 20 % / 15 % (D7 defaults) and refuses just below either', () => {
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(20, 15) }).admit).toBe(true);
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(19.9, 90) }))
      .toEqual({ admit: false, reason: 'quota-reserve' });
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(90, 14.9) }))
      .toEqual({ admit: false, reason: 'quota-reserve' });
  });

  it('honours configured thresholds', () => {
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(15, 90), thresholds: { minFiveHourPct: 10 } }).admit).toBe(true);
  });
});

describe('decideAntigravityAdmission — reservations and estimates', () => {
  it('outstanding reservations and the candidate estimate count against the reading', () => {
    const base = { lane: 'job' as const, nowMs: NOW, reading: fresh(25, 90) };
    expect(decideAntigravityAdmission({ ...base, candidateEstimate: { fiveHourPct: 3, weeklyPct: 0.75 } }).admit).toBe(true);
    expect(decideAntigravityAdmission({
      ...base,
      outstandingReservations: { fiveHourPct: 3, weeklyPct: 0 },
      candidateEstimate: { fiveHourPct: 3, weeklyPct: 0.75 },
    })).toEqual({ admit: false, reason: 'quota-reserve' });
  });

  it('two callers on one snapshot cannot both pass at the threshold', () => {
    const est = { fiveHourPct: 3, weeklyPct: 0.75 };
    const first = decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(24, 90), candidateEstimate: est });
    const second = decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(24, 90), candidateEstimate: est, outstandingReservations: est });
    expect(first.admit).toBe(true);
    expect(second.admit).toBe(false);
  });

  it('seeds are floors: max(measured median, seed); a session seed is per hour', () => {
    expect(ANTIGRAVITY_SEED_ESTIMATES).toEqual({
      reviewer: { fiveHourPct: 1, weeklyPct: 0.25 },
      job: { fiveHourPct: 3, weeklyPct: 0.75 },
      session: { fiveHourPct: 2, weeklyPct: 0.5 },
    });
    expect(laneEstimate('job')).toEqual({ fiveHourPct: 3, weeklyPct: 0.75 });
    expect(laneEstimate('job', { fiveHourPct: 1, weeklyPct: 2 })).toEqual({ fiveHourPct: 3, weeklyPct: 2 });
    expect(laneEstimate('session', null, 3)).toEqual({ fiveHourPct: 6, weeklyPct: 1.5 });
    expect(laneEstimate('reviewer', { fiveHourPct: Number.NaN })).toEqual({ fiveHourPct: 1, weeklyPct: 0.25 });
  });
});

describe('decideAntigravityAdmission — no blind floor (unmeasured)', () => {
  it.each(LANES)('%s: a missing reading admits and is booked unmeasured', (lane) => {
    expect(decideAntigravityAdmission({ lane, nowMs: NOW, reading: null })).toEqual({ admit: true, basis: 'unmeasured' });
  });

  it.each(LANES)('%s: a stale reading (older than 90 min) admits as unmeasured, even a low one', (lane) => {
    expect(decideAntigravityAdmission({ lane, nowMs: NOW, reading: fresh(5, 5, 91) })).toEqual({ admit: true, basis: 'unmeasured' });
  });

  it('a reading from the future is not trusted as evidence', () => {
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(5, 5, -30) })).toEqual({ admit: true, basis: 'unmeasured' });
  });

  it('repeated blind reviewer passes are all admitted (the per-five-hour floor is gone)', () => {
    for (let i = 0; i < 5; i++) {
      expect(decideAntigravityAdmission({ lane: 'reviewer', nowMs: NOW + i, reading: null, blindPassesInWindow: i }).admit).toBe(true);
    }
  });
});

describe('decideAntigravityAdmission — known evidence first', () => {
  it.each(LANES)('%s: a known window below threshold refuses even when the other is unknown', (lane) => {
    expect(decideAntigravityAdmission({ lane, nowMs: NOW, reading: fresh(10, null) })).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(decideAntigravityAdmission({ lane, nowMs: NOW, reading: fresh(null, 10) })).toEqual({ admit: false, reason: 'quota-reserve' });
  });

  it.each(LANES)('%s: known windows that permit + one unknown → admitted, unmeasured', (lane) => {
    expect(decideAntigravityAdmission({ lane, nowMs: NOW, reading: fresh(80, null) })).toEqual({ admit: true, basis: 'unmeasured' });
  });
});

describe('decideAntigravityAdmission — the exhaustion wall', () => {
  const wall = { wallUntilMs: NOW + 3_600_000, wallSetAtMs: NOW - 30 * 60_000 };

  it.each(LANES)('%s: a wall refuses with no reading, and with a reading older than the wall', (lane) => {
    expect(decideAntigravityAdmission({ lane, nowMs: NOW, reading: null, ...wall })).toEqual({ admit: false, reason: 'walled' });
    expect(decideAntigravityAdmission({ lane, nowMs: NOW, reading: fresh(90, 90, 40), ...wall })).toEqual({ admit: false, reason: 'walled' });
  });

  it('a reading measured after the wall that shows room lifts it early; one without room still refuses', () => {
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(80, 80, 5), ...wall })).toEqual({ admit: true, basis: 'reading' });
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: fresh(5, 80, 5), ...wall })).toEqual({ admit: false, reason: 'quota-reserve' });
  });

  it('an expired wall no longer refuses', () => {
    expect(decideAntigravityAdmission({ lane: 'job', nowMs: NOW, reading: null, wallUntilMs: NOW - 1, wallSetAtMs: NOW - 10 })).toEqual({ admit: true, basis: 'unmeasured' });
  });
});

describe('quotaGroupForModel', () => {
  it('a Claude or GPT model inside agy draws on claude-gpt; Gemini or unnamed on gemini', () => {
    expect(quotaGroupForModel('claude-sonnet-4-6')).toBe('claude-gpt');
    expect(quotaGroupForModel('Claude Opus 4.6 (Thinking)')).toBe('claude-gpt');
    expect(quotaGroupForModel('gpt-oss-120b')).toBe('claude-gpt');
    expect(quotaGroupForModel('gemini-3-pro')).toBe('gemini');
    expect(quotaGroupForModel('gemini-3-flash')).toBe('gemini');
    expect(quotaGroupForModel(undefined)).toBe('gemini');
    expect(quotaGroupForModel('')).toBe('gemini');
  });
});
