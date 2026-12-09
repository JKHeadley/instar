/**
 * Hard floors and tunable defaults (docs/specs/pr-description-route.md, "Hard floors and tunable defaults", decision A).
 * Both sides of every boundary: a valid override is used and logged once per value; an invalid one (zero, negative,
 * non-finite, a string, a fraction for a count, a ratio above 1) is ignored and the default stands; every basis row says
 * `default` or `config` and never claims to be a floor; graduation's thresholds are waivable only with a stated reason.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  bindPrDescriptionTuning, graduationCaseCoverage, graduationThresholds, openRequestCap, PR_DESCRIPTION_TUNING_BOUNDS, PR_DESCRIPTION_TUNING_DEFAULTS, resolveTuning, tuned, tuning, tuningBasis, validTuningValue,
  JOURNAL_ENTRY_BYTES, TRUST_JOURNAL_FILE_BYTES, PR_DESCRIPTION_SPLIT_MAX_BODY_BYTES,
} from '../../src/core/trustJourney/prDescriptionTuning.js';
import { DEFAULT_RETENTION, REPLICATED_RECORD_MAX_ENTRY_BYTES } from '../../src/core/CoherenceJournal.js';
import { deliveryReserve } from '../../src/core/trustJourney/prDescriptionDiff.js';
import { readbackAfterFailedRead } from '../../src/core/trustJourney/prDescriptionReadback.js';

const cfg = (tuning: Record<string, unknown>) => ({ trustJourney: { prDescription: { tuning } } });
afterEach(() => bindPrDescriptionTuning(null));

describe('tunable defaults', () => {
  it('with no config every value is its default, and every basis row says default and not a floor', () => {
    bindPrDescriptionTuning(null);
    const rows = tuningBasis();
    expect(rows.length).toBe(Object.keys(PR_DESCRIPTION_TUNING_DEFAULTS).length);
    for (const r of rows) expect(r).toEqual({ name: r.name, value: PR_DESCRIPTION_TUNING_DEFAULTS[r.name], source: 'default', floor: false });
  });
  it('the defaults the spec names', () => {
    expect(PR_DESCRIPTION_TUNING_DEFAULTS).toMatchObject({
      deliveryReserveStartMs: 3000, deliveryReserveSamples: 20, deliveryReserveHeadroom: 1.2, deliveryReserveDeadlineShare: 0.75,
      readbackGiveUpMs: 30 * 60_000, replacementSuppressCapMs: 24 * 3_600_000, baselineClaimTimeoutMs: 10 * 60_000,
      canaryMaxProbesPerDay: 12, graduationDayMinimum: 3, graduationMatchCount: 5,
    });
    // Round 14: the dead-predecessor raise, ten missed 30-second journal exchanges.
    expect(PR_DESCRIPTION_TUNING_DEFAULTS).toMatchObject({ handoverUnreachableSyncIntervals: 10, handoverSyncIntervalMs: 30_000 });
    expect(validTuningValue('handoverUnreachableSyncIntervals', 2.5)).toBe(false); // a count
  });
  it('no hard floor is tunable: approvals, writes per approval, the readback itself, the guard and the journal entry limit are absent', () => {
    const names = Object.keys(PR_DESCRIPTION_TUNING_DEFAULTS).join(' ');
    // The five floors (spec, "Hard floors"). The canary run count is a round 7 soft budget (`canaryMaxRunsPerDay`,
    // `wait` past it), so it is tunable by decision; a failing connector is stopped by the write breaker instead.
    expect(names).not.toMatch(/approval|writesPer|maxOpenRequests|guard|readbackRequired|journalEntry|maxEntryBytes/i);
    expect(PR_DESCRIPTION_TUNING_DEFAULTS.canaryWriteBreakerFailures).toBeGreaterThan(0);
  });
});

describe('overrides from trustJourney.prDescription.tuning', () => {
  it('a valid value is used, reported as config, and logged once per value', () => {
    const log: Array<{ event: string; detail: Record<string, unknown> }> = [];
    let c: Record<string, unknown> = cfg({ readbackGiveUpMs: 60 * 60_000 });
    bindPrDescriptionTuning(() => c, (event, detail) => log.push({ event, detail }));
    expect(tuning('readbackGiveUpMs')).toEqual({ name: 'readbackGiveUpMs', value: 3_600_000, source: 'config', floor: false });
    tuned('readbackGiveUpMs'); tuned('readbackGiveUpMs');
    expect(log).toEqual([{ event: 'pr-description-tuning-override', detail: { name: 'readbackGiveUpMs', value: 3_600_000, source: 'trustJourney.prDescription.tuning.readbackGiveUpMs' } }]);
    c = cfg({ readbackGiveUpMs: 2 * 3_600_000 });
    tuned('readbackGiveUpMs');
    expect(log).toHaveLength(2);
    // The override reaches the code that reads it: a failed read at 40 minutes is no longer past the give-up mark.
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 40 * 60_000, final: false }).action).toBe('retry');
    bindPrDescriptionTuning(null);
    expect(readbackAfterFailedRead({ failures: 1, dispatchedAtMs: 0, nowMs: 40 * 60_000, final: false }).action).toBe('unknown');
  });
  it('an invalid value is ignored and the default stands, with nothing logged', () => {
    const log: string[] = [];
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '5000', null, true]) {
      bindPrDescriptionTuning(() => cfg({ readbackGiveUpMs: bad }), (e) => log.push(e));
      expect(tuning('readbackGiveUpMs')).toMatchObject({ value: PR_DESCRIPTION_TUNING_DEFAULTS.readbackGiveUpMs, source: 'default' });
    }
    expect(log).toEqual([]);
    expect(validTuningValue('deliveryReserveSamples', 2.5)).toBe(false);
    expect(validTuningValue('deliveryReserveSamples', 30)).toBe(true);
    expect(validTuningValue('deliveryReserveDeadlineShare', 1.5)).toBe(false);
    expect(validTuningValue('deliveryReserveDeadlineShare', 0.5)).toBe(true);
  });
  it('a config source that throws reads as the defaults', () => {
    bindPrDescriptionTuning(() => { throw new Error('unreadable'); });
    expect(tuning('canaryMaxProbesPerDay')).toMatchObject({ value: 12, source: 'default' });
  });
  it('resolveTuning is pure over the config object', () => {
    expect(resolveTuning(cfg({ canaryMaxProbesPerDay: 4 }), 'canaryMaxProbesPerDay')).toMatchObject({ value: 4, source: 'config' });
    expect(resolveTuning({}, 'canaryMaxProbesPerDay')).toMatchObject({ value: 12, source: 'default' });
  });
  it('a tuned deadline share changes the reserve cap', () => {
    bindPrDescriptionTuning(() => cfg({ deliveryReserveDeadlineShare: 0.5 }));
    expect(deliveryReserve(Array(20).fill(5000), undefined, 4000)).toEqual({ ms: 2000, source: 'deadline-share' });
  });
});

describe('graduation thresholds (decision 18): waivable defaults, with a stated reason', () => {
  it('at or above both thresholds passes without a waiver', () => {
    expect(graduationThresholds({ daysOn: 3, matches: 5 })).toEqual({ ok: true, waived: false });
  });
  it('below either threshold fails without a reason, and passes as waived with one', () => {
    expect(graduationThresholds({ daysOn: 2, matches: 5 })).toEqual({ ok: false, below: ['fewer than 3 days with the guard on'] });
    expect(graduationThresholds({ daysOn: 3, matches: 4, waiverReason: '   ' })).toMatchObject({ ok: false });
    expect(graduationThresholds({ daysOn: 1, matches: 2, waiverReason: 'every case was exercised twice in two days' }))
      .toEqual({ ok: true, waived: true, reason: 'every case was exercised twice in two days', below: ['fewer than 3 days with the guard on', 'fewer than 5 cards approved with readback match'] });
  });
  it('the thresholds are tunable', () => {
    bindPrDescriptionTuning(() => cfg({ graduationDayMinimum: 1, graduationMatchCount: 1 }));
    expect(graduationThresholds({ daysOn: 1, matches: 1 })).toEqual({ ok: true, waived: false });
  });
});

describe('round 6/7 class fix: every non-floor number is a tunable default; ceilings only from measured budgets', () => {
  it('the former fixed ceilings are now defaults: open requests 3, canary runs 3, deferred reads 3; the split part count is gone', () => {
    expect(PR_DESCRIPTION_TUNING_DEFAULTS).toMatchObject({ openRequestCap: 3, canaryMaxRunsPerDay: 3 });
    expect('readbackDeferredReads' in PR_DESCRIPTION_TUNING_DEFAULTS).toBe(false); // round 8: no count cuts a provider-directed read
    expect(PR_DESCRIPTION_TUNING_DEFAULTS).toMatchObject({ waitingMaxCount: 51, waitingMaxBytes: 4 * 1024 * 1024, waitingWriteBreakerFailures: 5 });
    // Round 9: derived defaults stay pinned to their measured sources.
    expect(JOURNAL_ENTRY_BYTES).toBe(REPLICATED_RECORD_MAX_ENTRY_BYTES);
    expect(TRUST_JOURNAL_FILE_BYTES).toBe(DEFAULT_RETENTION['trust-grant-record'].maxFileBytes);
    expect(PR_DESCRIPTION_TUNING_DEFAULTS.waitingMaxBytes).toBe(TRUST_JOURNAL_FILE_BYTES / 2);
    expect(PR_DESCRIPTION_TUNING_DEFAULTS.waitingMaxCount * JOURNAL_ENTRY_BYTES).toBeLessThanOrEqual(PR_DESCRIPTION_TUNING_DEFAULTS.waitingMaxBytes);
    expect(PR_DESCRIPTION_TUNING_DEFAULTS.canaryPullMaxBytes).toBeGreaterThan(JOURNAL_ENTRY_BYTES); // one whole canary record always fits
    expect(PR_DESCRIPTION_TUNING_DEFAULTS).toMatchObject({ canaryWriteTrialMax: 2, reinvokeMaxAttempts: 3, chiefReissueMaxPerPass: 10 });
    // Round 10: a parts-count bound is back at the HTTP layer (blast radius), set far above round 6's 20 and overridable.
    expect(PR_DESCRIPTION_TUNING_DEFAULTS).toMatchObject({ splitMaxParts: 100, baselineHandoverMs: 2 * 60_000 });
    expect(PR_DESCRIPTION_SPLIT_MAX_BODY_BYTES).toBe(JOURNAL_ENTRY_BYTES + 4 * 1024);
    bindPrDescriptionTuning(null);
    expect(openRequestCap()).toBe(3);
  });
  it('round 7: the new budgets have their defaults', () => {
    expect(PR_DESCRIPTION_TUNING_DEFAULTS).toMatchObject({ canaryWriteBreakerFailures: 3, waitingRetryStartMs: 60_000, waitingRetryCapMs: 30 * 60_000, waitingMaxAttempts: 10, suspicionMaxPrsPerPass: 10 });
  });
  it('an override with no measured ceiling is used as configured, however large (a soft budget, not a rejection)', () => {
    bindPrDescriptionTuning(() => cfg({ openRequestCap: 500, canaryMaxRunsPerDay: 40, readbackReadBudgetMs: 1000 * 3_600_000 }));
    expect(openRequestCap()).toBe(500);
    expect(tuning('canaryMaxRunsPerDay')).toEqual({ name: 'canaryMaxRunsPerDay', value: 40, source: 'config', floor: false });
    expect(tuned('readbackReadBudgetMs')).toBe(1000 * 3_600_000);
  });
  it('the only ceiling is the measured one: concurrent reads at GitHub\'s documented 100, held and marked; at it, not marked', () => {
    expect(PR_DESCRIPTION_TUNING_BOUNDS).toEqual({ readbackMaxConcurrent: 100 });
    bindPrDescriptionTuning(() => cfg({ readbackMaxConcurrent: 500 }));
    expect(tuning('readbackMaxConcurrent')).toEqual({ name: 'readbackMaxConcurrent', value: 100, source: 'config', floor: false, heldAtBound: 100 });
    bindPrDescriptionTuning(() => cfg({ readbackMaxConcurrent: 100 }));
    expect(tuning('readbackMaxConcurrent').heldAtBound).toBeUndefined();
  });
  it('a fractional count or zero is ignored and the default stands', () => {
    bindPrDescriptionTuning(() => cfg({ openRequestCap: 3.5, canaryMaxRunsPerDay: 0 }));
    expect(openRequestCap()).toBe(3);
    expect(tuned('canaryMaxRunsPerDay')).toBe(3);
  });
  it('each module\'s named constant is the tuning default itself (one value, referenced everywhere)', async () => {
    const canary = await import('../../src/core/trustJourney/prDescriptionCanary.js');
    const account = await import('../../src/core/trustJourney/AccountPathService.js');
    const readback = await import('../../src/core/trustJourney/prDescriptionReadback.js');
    expect(canary.CANARY_MAX_RUNS_PER_DAY).toBe(PR_DESCRIPTION_TUNING_DEFAULTS.canaryMaxRunsPerDay);
    expect(canary.CANARY_MAX_PROBES_PER_DAY).toBe(PR_DESCRIPTION_TUNING_DEFAULTS.canaryMaxProbesPerDay);
    expect(account.MAX_OPEN_REQUESTS).toBe(PR_DESCRIPTION_TUNING_DEFAULTS.openRequestCap);
    expect(readback.READBACK_MAX_CONCURRENT).toBe(PR_DESCRIPTION_TUNING_DEFAULTS.readbackMaxConcurrent);
  });
});

describe('graduation case coverage: equivalent fixture evidence when an event never occurs in development', () => {
  const both = [{ reviewer: 'r1', equivalent: true, reason: 'same record shape' }, { reviewer: 'r2', equivalent: true, reason: 'same path' }];
  it('every case live passes with no fixture cases', () => {
    expect(graduationCaseCoverage(['a', 'b'], [{ case: 'a', live: { recordKey: 'k1' } }, { case: 'b', live: { recordKey: 'k2' } }])).toEqual({ ok: true, fixtureCases: [] });
  });
  it('a fixture case passes when it has a record, a reason, and both reviewers judged it equivalent', () => {
    expect(graduationCaseCoverage(['a', 'b'], [{ case: 'a', live: { recordKey: 'k1' } },
      { case: 'b', fixture: { recordKey: 'f1', neverInDevelopmentReason: 'development has no second-account connector', equivalentPerReviewer: both } }]))
      .toEqual({ ok: true, fixtureCases: ['b'] });
  });
  it('a fixture judged by one reviewer only, or with no reason, is refused', () => {
    const one = graduationCaseCoverage(['a', 'b'], [{ case: 'a', live: { recordKey: 'k1' } },
      { case: 'b', fixture: { recordKey: 'f1', neverInDevelopmentReason: 'x', equivalentPerReviewer: [both[0], { ...both[0] }] } }]);
    expect(one).toMatchObject({ ok: false, missing: ['b'], fixtureRefused: [{ case: 'b', why: 'not judged equivalent by both reviewers' }] });
    const noReason = graduationCaseCoverage(['a', 'b'], [{ case: 'a', live: { recordKey: 'k1' } },
      { case: 'b', fixture: { recordKey: 'f1', neverInDevelopmentReason: ' ', equivalentPerReviewer: both } }]);
    expect(noReason).toMatchObject({ ok: false, fixtureRefused: [{ case: 'b', why: 'no reason the event never occurs in development' }] });
  });
  it('all-fixture evidence is refused: at least one case must be live', () => {
    const r = graduationCaseCoverage(['a'], [{ case: 'a', fixture: { recordKey: 'f1', neverInDevelopmentReason: 'x', equivalentPerReviewer: both } }]);
    expect(r).toMatchObject({ ok: false, missing: ['at least one case from the development agent'] });
  });
  it('a case with no evidence at all is missing', () => {
    expect(graduationCaseCoverage(['a', 'b'], [{ case: 'a', live: { recordKey: 'k1' } }])).toMatchObject({ ok: false, missing: ['b'] });
  });
});
