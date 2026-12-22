/**
 * Tier-1 tests for greenPrLogic — the pure decision helpers
 * (green-pr-automerge-enforcement). Both sides of every boundary.
 */

import { describe, it, expect } from 'vitest';
import {
  holdReasonOf,
  classifyCandidate,
  headInNamespace,
  selectOldest,
  debounceHoldRelease,
  applyOutcome,
  FREE_FAILED_READS,
  isTransientReadDetail,
  maybeRearm,
  episodeEligible,
  freshBreaker,
  feedBreaker,
  breakerBlocking,
  validateTimeoutInvariant,
  type PrSummary,
  type Episode,
  type BreakerConfig,
} from '../../src/monitoring/greenPrLogic.js';
import { HANDOFF_READ_RETRY } from '../../src/localVerify/handoffReadRetry.js';

const basePr = (over: Partial<PrSummary> = {}): PrSummary => ({
  number: 100,
  title: 'feat: a thing',
  labels: [],
  isDraft: false,
  headRefName: 'echo/feature',
  headRefOid: 'abc123',
  mergeable: 'MERGEABLE',
  statusRollup: 'SUCCESS',
  ...over,
});

describe('holdReasonOf', () => {
  it('returns null for a normal PR', () => {
    expect(holdReasonOf(basePr())).toBeNull();
  });
  it('detects draft', () => {
    expect(holdReasonOf(basePr({ isDraft: true }))).toBe('draft');
  });
  it('detects a [HOLD title prefix case-insensitively and trims leading whitespace', () => {
    expect(holdReasonOf(basePr({ title: '[HOLD] later' }))).toBe('hold-title');
    expect(holdReasonOf(basePr({ title: '  [hold: stopping] x' }))).toBe('hold-title');
  });
  it('detects hold / do-not-merge labels case-insensitively', () => {
    expect(holdReasonOf(basePr({ labels: ['HOLD'] }))).toBe('hold-label');
    expect(holdReasonOf(basePr({ labels: ['Do-Not-Merge'] }))).toBe('hold-label');
  });
});

describe('headInNamespace', () => {
  it('accepts the agent prefix and rejects others', () => {
    expect(headInNamespace('echo/feature', 'echo')).toBe(true);
    expect(headInNamespace('echo/feature', 'echo/')).toBe(true);
    expect(headInNamespace('someoneelse/feature', 'echo')).toBe(false);
    expect(headInNamespace('echo-impostor/x', 'echo')).toBe(false); // prefix must be echo/
  });
});

describe('classifyCandidate', () => {
  it('accepts a clean green agent PR', () => {
    expect(classifyCandidate(basePr(), 'echo')).toEqual({ eligible: true });
  });
  it('skips a non-namespace branch', () => {
    expect(classifyCandidate(basePr({ headRefName: 'dawn/x' }), 'echo').skip).toBe('not-agent-namespace');
  });
  it('skips a held PR', () => {
    const v = classifyCandidate(basePr({ labels: ['hold'] }), 'echo');
    expect(v.skip).toBe('held');
    expect(v.hold).toBe('hold-label');
  });
  it('skips a conflicting PR', () => {
    expect(classifyCandidate(basePr({ mergeable: 'CONFLICTING' }), 'echo').skip).toBe('not-mergeable');
  });
  it('skips a stacked PR (base is a feature branch) on both floors — ACT-053', () => {
    expect(classifyCandidate(basePr({ baseRefName: 'feat/a2a-inbound-id-ledger' }), 'echo').skip).toBe('non-main-base');
    expect(classifyCandidate(basePr({ baseRefName: 'feat/x' }), 'echo', { floor: 'local', hasRecord: true }).skip).toBe('non-main-base');
  });
  it('a main base, or an absent one (legacy projection), is not treated as stacked', () => {
    expect(classifyCandidate(basePr({ baseRefName: 'main' }), 'echo')).toEqual({ eligible: true });
    expect(classifyCandidate(basePr({ baseRefName: undefined }), 'echo')).toEqual({ eligible: true });
  });
  it('skips an unsettled / red PR', () => {
    expect(classifyCandidate(basePr({ statusRollup: 'PENDING' }), 'echo').skip).toBe('not-settled-green');
    expect(classifyCandidate(basePr({ statusRollup: 'FAILURE' }), 'echo').skip).toBe('not-settled-green');
    // Zero GitHub Actions checks is its own, named skip — never green.
    expect(classifyCandidate(basePr({ statusRollup: 'NO_CHECKS' }), 'echo').skip).toBe('no-checks-ran');
  });
});

describe('selectOldest', () => {
  it('returns the lowest PR number', () => {
    const got = selectOldest([basePr({ number: 50 }), basePr({ number: 12 }), basePr({ number: 88 })]);
    expect(got?.number).toBe(12);
  });
  it('returns null for an empty set', () => {
    expect(selectOldest([])).toBeNull();
  });
});

describe('debounceHoldRelease', () => {
  const TICK = 600_000;
  it('keeps a still-held PR ineligible and zeroes the absence counter', () => {
    const r = debounceHoldRelease({ absentTicks: 1, firstHeldAt: 0 }, true, 1000, 2, TICK);
    expect(r.resumeEligible).toBe(false);
    expect(r.mem?.absentTicks).toBe(0);
  });
  it('requires BOTH enough absent ticks AND elapsed time before resuming', () => {
    // First absence: 1 tick, time not elapsed → observing
    let r = debounceHoldRelease({ absentTicks: 0, firstHeldAt: 0 }, false, 1000, 2, TICK);
    expect(r.transition).toBe('observing-release');
    expect(r.resumeEligible).toBe(false);
    // Second absence but elapsed time still short → still observing (tick met, time not)
    r = debounceHoldRelease({ absentTicks: 1, firstHeldAt: 1000 }, false, 2000, 2, TICK);
    expect(r.resumeEligible).toBe(false);
    // Second absence AND elapsed → released
    r = debounceHoldRelease({ absentTicks: 1, firstHeldAt: 0 }, false, TICK + 1, 2, TICK);
    expect(r.transition).toBe('released');
    expect(r.resumeEligible).toBe(true);
  });
  it('a never-held PR is immediately eligible', () => {
    const r = debounceHoldRelease(undefined, false, 1000, 2, TICK);
    expect(r.resumeEligible).toBe(true);
    expect(r.transition).toBe('not-held');
  });
});

describe('applyOutcome — failure ladder', () => {
  const cfg = { maxAttempts: 3, maxRearmEpisodes: 3, backoffBaseMs: 1000 };
  const ep0: Episode = { pr: 1, headRefOid: 'h', attempts: 0, rearmEpisodes: 0, state: 'active' };

  it('a merged outcome is terminal and never feeds the breaker', () => {
    const r = applyOutcome(ep0, 'merged', 0, cfg);
    expect(r.terminal).toBe(true);
    expect(r.feedsBreaker).toBe(false);
  });
  it('already-merged / closed are success-noops', () => {
    expect(applyOutcome(ep0, 'already-merged', 0, cfg).feedsBreaker).toBe(false);
    expect(applyOutcome(ep0, 'closed-by-other', 0, cfg).feedsBreaker).toBe(false);
  });
  it('a refusal advances attempts with backoff and feeds the breaker', () => {
    const r = applyOutcome(ep0, 'refused:red-checks', 1000, cfg);
    expect(r.ep.attempts).toBe(1);
    expect(r.feedsBreaker).toBe(true);
    expect(r.ep.nextEligibleAt).toBe(1000 + 1000);
  });
  it('gives up at maxAttempts', () => {
    let ep = ep0;
    for (let i = 0; i < 3; i++) ep = applyOutcome(ep, 'error:x', i * 10, cfg).ep;
    expect(ep.state).toBe('gave-up');
  });
  it('a main-red refusal waits and retries without using up the PR\'s attempts', () => {
    let ep = ep0;
    for (let i = 0; i < 10; i++) {
      const r = applyOutcome(ep, 'refused:main-red', i * 5000, cfg);
      expect(r.feedsBreaker).toBe(false);
      expect(r.terminal).toBe(false);
      ep = r.ep;
    }
    expect(ep.attempts).toBe(0);
    expect(ep.state).toBe('active');
    expect(ep.lastOutcome).toBe('refused:main-red');
    expect(ep.nextEligibleAt).toBe(45_000 + 1000);
  });
  it('the first failed reads on a head cost no attempt and set no wait; more take the ordinary ladder to its end', () => {
    // One offer plus every re-offer the verifier may make: a full round never gives a passing PR up.
    expect(FREE_FAILED_READS).toBe(1 + HANDOFF_READ_RETRY.budgetPerHead);
    let ep: Episode = { ...ep0, nextEligibleAt: 5 };
    for (let i = 1; i <= FREE_FAILED_READS; i++) {
      const r = applyOutcome(ep, 'refused:verify-record-unmeasurable', i * 10, cfg, { failedRead: true });
      expect(r).toMatchObject({ terminal: false, feedsBreaker: false, ep: { attempts: 0, state: 'active', failedReads: { count: i } } });
      expect(episodeEligible(r.ep, i * 10)).toBe(true);
      ep = r.ep;
    }
    const over = applyOutcome(ep, 'refused:verify-record-unmeasurable', 1000, cfg, { failedRead: true });
    expect(over.ep).toMatchObject({ attempts: 1, nextEligibleAt: 2000 });
    ep = over.ep;
    for (let i = 0; i < 2; i++) ep = applyOutcome(ep, 'refused:verify-record-unmeasurable', 9000, cfg, { failedRead: true }).ep;
    expect(ep.state).toBe('gave-up'); // a read that keeps failing still ends and still alerts
  });
  it('a new head gets a new allowance, and a real refusal between failed reads still counts', () => {
    const old = applyOutcome({ ...ep0, failedReads: { head: 'old', count: 9 } }, 'error:pr-unreadable', 0, cfg, { failedRead: true, armedHead: 'new' });
    expect(old.ep.failedReads).toEqual({ head: 'new', count: 1 });
    expect(old.ep.attempts).toBe(0);
    expect(applyOutcome(old.ep, 'refused:verify-failed', 1, cfg).ep.attempts).toBe(1);
  });
  it('only a read that failed in passing is a failed read', () => {
    for (const yes of ['unclassified-read-error', 'network:ETIMEDOUT', 'http-status:429', 'http-status:503']) expect(isTransientReadDetail(yes)).toBe(true);
    for (const no of [undefined, '', 'http-status:403', 'http-status:404', 'http-status:200']) expect(isTransientReadDetail(no)).toBe(false);
  });
  it('a real refusal after main-red spells still counts', () => {
    const afterRed = applyOutcome(ep0, 'refused:main-red', 0, cfg).ep;
    const r = applyOutcome(afterRed, 'refused:verify-failed', 2000, cfg);
    expect(r.ep.attempts).toBe(1);
    expect(r.feedsBreaker).toBe(true);
  });
});

describe('applyOutcome — armed branch (mergerunner-auto-arm-handoff)', () => {
  const cfg = { maxAttempts: 3, maxRearmEpisodes: 3, backoffBaseMs: 1000 };
  const ep0: Episode = { pr: 1, headRefOid: 'h', attempts: 2, rearmEpisodes: 0, state: 'active', nextEligibleAt: 9999 };

  it('armed is terminal:false, feedsBreaker:false with the EXACT field-state pinned', () => {
    const r = applyOutcome(ep0, 'armed', 5000, cfg, { armedHead: 'armedSha' });
    expect(r.terminal).toBe(false);
    expect(r.feedsBreaker).toBe(false);
    expect(r.ep.state).toBe('active');          // NOT gave-up
    expect(r.ep.attempts).toBe(2);              // UNCHANGED (not a ladder attempt)
    expect(r.ep.nextEligibleAt).toBeUndefined(); // CLEARED (no backoff)
    expect(r.ep.armedAt).toBe(5000);
    expect(r.ep.armedHead).toBe('armedSha');
    expect(r.ep.lastOutcome).toBe('armed');
    expect(r.ep.lastAttemptAt).toBe(5000);
  });

  it('armed defaults armedHead to the episode head when not supplied', () => {
    const r = applyOutcome(ep0, 'armed', 5000, cfg);
    expect(r.ep.armedHead).toBe('h');
  });

  it('a clean arm clears any prior confirm-gap counter', () => {
    const epWithGap: Episode = { ...ep0, unconfirmedArmAttempts: { head: 'h', count: 2 } };
    const r = applyOutcome(epWithGap, 'armed', 5000, cfg, { armedHead: 'h' });
    expect(r.ep.unconfirmedArmAttempts).toBeUndefined();
  });
});

describe('applyOutcome — non-ladder confirm-gap classes (Blocker D)', () => {
  const cfg = { maxAttempts: 3, maxRearmEpisodes: 3, backoffBaseMs: 1000 };
  const ep0: Episode = { pr: 1, headRefOid: 'h', attempts: 2, rearmEpisodes: 0, state: 'active' };

  for (const slug of ['error:auto-arm-unconfirmed', 'error:auto-confirm-unreadable']) {
    it(`${slug} does NOT advance the ladder or feed the breaker`, () => {
      const r = applyOutcome(ep0, slug, 5000, cfg, { armedHead: 'h' });
      expect(r.terminal).toBe(false);
      expect(r.feedsBreaker).toBe(false);
      expect(r.ep.attempts).toBe(2); // UNCHANGED
      expect(r.ep.state).toBe('active');
      expect(r.ep.lastOutcome).toBe(slug);
      expect(r.ep.unconfirmedArmAttempts).toEqual({ head: 'h', count: 1 });
    });
  }

  it('advances the head-keyed counter on the SAME head and resets on a head change', () => {
    let r = applyOutcome(ep0, 'error:auto-arm-unconfirmed', 1, cfg, { armedHead: 'h1' });
    expect(r.ep.unconfirmedArmAttempts).toEqual({ head: 'h1', count: 1 });
    r = applyOutcome(r.ep, 'error:auto-arm-unconfirmed', 2, cfg, { armedHead: 'h1' });
    expect(r.ep.unconfirmedArmAttempts).toEqual({ head: 'h1', count: 2 });
    // A genuine new push (head change) resets the counter to 1.
    r = applyOutcome(r.ep, 'error:auto-arm-unconfirmed', 3, cfg, { armedHead: 'h2' });
    expect(r.ep.unconfirmedArmAttempts).toEqual({ head: 'h2', count: 1 });
  });
});

describe('maybeRearm', () => {
  const cfg = { maxAttempts: 3, maxRearmEpisodes: 2, backoffBaseMs: 1000 };
  it('re-arms a gave-up episode on a new head sha', () => {
    const ep: Episode = { pr: 1, headRefOid: 'old', attempts: 3, rearmEpisodes: 0, state: 'gave-up' };
    const re = maybeRearm(ep, 'new', cfg);
    expect(re?.state).toBe('active');
    expect(re?.attempts).toBe(0);
    expect(re?.rearmEpisodes).toBe(1);
  });
  it('does not re-arm on the same head', () => {
    const ep: Episode = { pr: 1, headRefOid: 'same', attempts: 3, rearmEpisodes: 0, state: 'gave-up' };
    expect(maybeRearm(ep, 'same', cfg)?.state).toBe('gave-up');
  });
  it('returns null when re-arm episodes are exhausted', () => {
    const ep: Episode = { pr: 1, headRefOid: 'old', attempts: 3, rearmEpisodes: 2, state: 'gave-up' };
    expect(maybeRearm(ep, 'new', cfg)).toBeNull();
  });
});

describe('episodeEligible', () => {
  it('a fresh PR (no episode) is eligible', () => {
    expect(episodeEligible(undefined, 0)).toBe(true);
  });
  it('a gave-up episode is not eligible', () => {
    expect(episodeEligible({ pr: 1, headRefOid: 'h', attempts: 3, rearmEpisodes: 0, state: 'gave-up' }, 0)).toBe(false);
  });
  it('honors the backoff window', () => {
    const ep: Episode = { pr: 1, headRefOid: 'h', attempts: 1, rearmEpisodes: 0, state: 'active', nextEligibleAt: 5000 };
    expect(episodeEligible(ep, 4000)).toBe(false);
    expect(episodeEligible(ep, 6000)).toBe(true);
  });
});

describe('circuit breaker', () => {
  const cfg: BreakerConfig = { busySkipBreakerThreshold: 3, deadlineKillBreakerThreshold: 3, breakerThreshold: 3, breakerCooldownMs: 60_000 };

  it('opens after N consecutive busy-skips', () => {
    let b = freshBreaker();
    for (let i = 0; i < 3; i++) b = feedBreaker(b, 'busy-skip', i, cfg);
    expect(b.open).toBe(true);
  });
  it('opens after N consecutive deadline-kills (separate counter)', () => {
    let b = freshBreaker();
    for (let i = 0; i < 3; i++) b = feedBreaker(b, 'deadline-kill', i, cfg);
    expect(b.open).toBe(true);
  });
  it('reset clears all counters and closes the breaker', () => {
    let b = freshBreaker();
    b = feedBreaker(b, 'busy-skip', 0, cfg);
    b = feedBreaker(b, 'reset', 0, cfg);
    expect(b.consecutiveBusySkips).toBe(0);
    expect(b.open).toBe(false);
  });
  it('blocks while open within cooldown, frees after cooldown', () => {
    let b = freshBreaker();
    for (let i = 0; i < 3; i++) b = feedBreaker(b, 'tick-failed', 1000, cfg);
    expect(breakerBlocking(b, 1000, cfg.breakerCooldownMs)).toBe(true);
    expect(breakerBlocking(b, 1000 + 60_001, cfg.breakerCooldownMs)).toBe(false);
  });
});

describe('validateTimeoutInvariant (B24)', () => {
  it('accepts a sane combination', () => {
    expect(validateTimeoutInvariant(3, 600_000, 1_500_000, 60_000).ok).toBe(true);
  });
  it('rejects a combination where the busy-skip budget cannot outlast a merge', () => {
    const r = validateTimeoutInvariant(2, 600_000, 1_500_000, 60_000);
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/must exceed/);
  });
});

describe('classifyCandidate — local floor (local-verify-merge-authority §3)', () => {
  it('local + a record → eligible even while the Actions rollup is PENDING', () => {
    expect(classifyCandidate(basePr({ statusRollup: 'PENDING' }), 'echo', { floor: 'local', hasRecord: true })).toEqual({ eligible: true });
  });
  it('local + no record → no-verify-record even when the rollup is SUCCESS', () => {
    expect(classifyCandidate(basePr(), 'echo', { floor: 'local', hasRecord: false }).skip).toBe('no-verify-record');
    expect(classifyCandidate(basePr(), 'echo', { floor: 'local' }).skip).toBe('no-verify-record');
  });
  it('local keeps the namespace filter, holds and mergeability', () => {
    expect(classifyCandidate(basePr({ headRefName: 'dawn/x' }), 'echo', { floor: 'local', hasRecord: true }).skip).toBe('not-agent-namespace');
    expect(classifyCandidate(basePr({ labels: ['hold'] }), 'echo', { floor: 'local', hasRecord: true }).skip).toBe('held');
    expect(classifyCandidate(basePr({ mergeable: 'CONFLICTING' }), 'echo', { floor: 'local', hasRecord: true }).skip).toBe('not-mergeable');
  });
  it('actions floor ignores hasRecord and still needs a SUCCESS rollup', () => {
    expect(classifyCandidate(basePr({ statusRollup: 'PENDING' }), 'echo', { floor: 'actions', hasRecord: true }).skip).toBe('not-settled-green');
    expect(classifyCandidate(basePr(), 'echo', { floor: 'actions', hasRecord: false })).toEqual({ eligible: true });
  });
});
