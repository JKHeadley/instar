import { describe, it, expect } from 'vitest';
import { parseResultRetryAt } from '../../src/monitoring/MergeRunner.js';

describe('MergeRunner carries the rate-limit reset (fix-classification §2)', () => {
  it('reads resetAt from the last result line', () => {
    const out = 'noise\nsafe-merge-result: {"result":"deferred:rate-limited","resetAt":"2026-11-28T20:00:00.000Z"}\n';
    expect(parseResultRetryAt(out)).toBe(Date.parse('2026-11-28T20:00:00.000Z'));
  });
  it('is null without a reset time or a result line', () => {
    expect(parseResultRetryAt('safe-merge-result: {"result":"deferred:rate-limited"}')).toBeNull();
    expect(parseResultRetryAt('nothing here')).toBeNull();
  });
});

import { GreenPrAutoMerger, freshState, type GreenPrAutoMergerDeps, type MergeRunResult, type MergeAttempt } from '../../src/monitoring/GreenPrAutoMerger.js';
import type { PrSummary } from '../../src/monitoring/greenPrLogic.js';

const pr = (n: number, over: Partial<PrSummary> = {}): PrSummary => ({
  number: n, title: 'feat: x', labels: [], isDraft: false, headRefName: `echo/f${n}`, headRefOid: `sha${n}`, mergeable: 'MERGEABLE', statusRollup: 'SUCCESS', ...over,
});

function harness(prs: () => PrSummary[], resultFor: (a: MergeAttempt) => MergeRunResult) {
  const state = freshState();
  const runCalls: MergeAttempt[] = [];
  const clock = { t: 1_000_000 };
  const deps: GreenPrAutoMergerDeps = {
    holdsLease: () => true,
    leaseEpoch: () => 1,
    listOpenPrs: async () => prs(),
    codeOwnedPaths: async () => ({ touches: false, files: [], unverifiable: false }),
    refetchPr: async (n) => { const p = prs().find((x) => x.number === n)!; return { title: p.title, labels: p.labels, isDraft: false, headRefOid: p.headRefOid, state: 'OPEN' }; },
    disarmArmedEpisodes: async () => true,
    resolveGhLogin: async () => 'echo-bot',
    holdEligible: async () => ({ ok: true }),
    applyHoldMarker: async () => true,
    runner: {
      probeContract: async () => ({ ok: true, version: 2 }),
      run: async (a) => { runCalls.push(a); return resultFor(a); },
      reapOrphan: async () => ({ reaped: false }),
    },
    latches: { isMergeAllowed: () => ({ allowed: true, reason: 'allowed', activeLatchIds: {} }) },
    postAttentionAggregate: async () => {},
    audit: () => {},
    loadState: () => state,
    saveState: () => {},
    now: () => clock.t,
  };
  const merger = new GreenPrAutoMerger(deps, { agentNamespace: 'echo', repo: 'JKHeadley/instar', enabled: true, expectedGhLogin: 'echo-bot' });
  return { state, runCalls, clock, tick: () => merger.tick() };
}
const MIN = 60_000;

describe('GreenPrAutoMerger: change-class outcomes (fix-classification §2)', () => {
  it('a policy refusal passes the turn on, consumes no attempt, and is re-read after 15 minutes', async () => {
    const h = harness(() => [pr(1), pr(2)], (a) => ({ outcome: a.pr === 1 ? 'refused:change-class-policy' : 'merged', confirmedMerged: a.pr !== 1 }));
    await h.tick(); // a warm-up tick may only observe
    await h.tick();
    expect(h.runCalls.map((c) => c.pr)).toContain(1);
    expect(h.runCalls.map((c) => c.pr)).toContain(2);
    const ep = h.state.episodes[1];
    expect(ep).toMatchObject({ lastOutcome: 'refused:change-class-policy', attempts: 0, state: 'active' });
    expect(ep.nextEligibleAt! - h.clock.t).toBeLessThanOrEqual(15 * MIN);
  });

  it('a label or head change re-reads a policy refusal before the 15 minutes', async () => {
    let labels: string[] = [];
    const h = harness(() => [pr(1, { labels })], () => ({ outcome: 'refused:change-class-policy', confirmedMerged: false }));
    await h.tick(); await h.tick();
    const before = h.runCalls.length;
    h.clock.t += MIN;
    await h.tick();
    expect(h.runCalls.length).toBe(before); // unchanged: still waiting
    labels = ['class-challenged'];
    await h.tick();
    expect(h.runCalls.length).toBe(before + 1); // the label change made it eligible again
  });

  it('a transient refusal backs off 5 minutes doubling to 1 hour and never gives up', async () => {
    const h = harness(() => [pr(1)], () => ({ outcome: 'refused:change-class-transient', confirmedMerged: false }));
    await h.tick(); await h.tick();
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) {
      const ep = h.state.episodes[1];
      seen.push(ep.changeClassBackoffMs!);
      h.clock.t = ep.nextEligibleAt! + 1;
      await h.tick();
    }
    expect(seen).toEqual([5 * MIN, 10 * MIN, 20 * MIN, 40 * MIN, 60 * MIN, 60 * MIN]);
    expect(h.state.episodes[1]).toMatchObject({ state: 'active', attempts: 0 });
  });

  it('a rate limit ends the tick, counts toward no PR, and holds every PR until the reset', async () => {
    const h = harness(() => [pr(1), pr(2)], (a) => (a.pr === 1 ? { outcome: 'deferred:rate-limited', confirmedMerged: false, retryAt: 1_000_000 + 20 * MIN } : { outcome: 'merged', confirmedMerged: true }));
    await h.tick(); await h.tick();
    expect(h.runCalls.map((c) => c.pr)).toEqual([1]); // the tick ended: PR 2 was not tried
    expect(h.state.rateLimitedUntil).toBe(1_000_000 + 20 * MIN);
    expect(h.state.episodes[1]?.changeClassBackoffMs).toBeUndefined();
    h.clock.t += 10 * MIN;
    await h.tick();
    expect(h.runCalls.length).toBe(1); // still before the reset
    h.clock.t = 1_000_000 + 21 * MIN;
    await h.tick();
    expect(h.runCalls.length).toBe(2);
  });

  it('a reset time beyond an hour is capped at an hour', async () => {
    const h = harness(() => [pr(1)], () => ({ outcome: 'deferred:rate-limited', confirmedMerged: false, retryAt: 1_000_000 + 5 * 60 * MIN }));
    await h.tick(); await h.tick();
    expect(h.state.rateLimitedUntil).toBe(h.clock.t + 60 * MIN);
  });
});
