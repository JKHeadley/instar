/**
 * Tier-1 tests for the GreenPrAutoMerger orchestrator (green-pr-automerge R1–R11).
 * Fake deps exercise every gate on both sides: lease, single-flight busy-skip,
 * dual-latch disabled, warm-up observe-only, identity contract (4 states),
 * code-owner (constitution) routing, dry-run inertness, merge success/failure, the
 * timeout invariant boot refusal, and B10 unconfirmed-merge.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  GreenPrAutoMerger,
  ORPHAN_UNRESOLVED_LINE,
  freshState,
  type GreenPrAutoMergerDeps,
  type GreenPrState,
  type MergeRunResult,
  type MergeAttempt,
  type CodeOwnedPathsVerdict,
  type IndependentReviewVerdict,
} from '../../src/monitoring/GreenPrAutoMerger.js';
import type { PrSummary } from '../../src/monitoring/greenPrLogic.js';

const pr = (over: Partial<PrSummary> = {}): PrSummary => ({
  number: 100, title: 'feat: x', labels: [], isDraft: false,
  headRefName: 'echo/feature', headRefOid: 'sha100', mergeable: 'MERGEABLE', statusRollup: 'SUCCESS', ...over,
});

type RefetchResult = Awaited<ReturnType<GreenPrAutoMergerDeps['refetchPr']>>;

interface Harness {
  deps: GreenPrAutoMergerDeps;
  state: GreenPrState;
  audits: Record<string, unknown>[];
  runCalls: MergeAttempt[];
  attentionLines: string[][];
  disarmCalls: number[];
}

function harness(over: Partial<{
  lease: boolean;
  epoch: number;
  prs: PrSummary[];
  gateAllowed: boolean;
  ghLogin: string | null;
  codeOwnedFor: (n: number) => CodeOwnedPathsVerdict;
  reviewFor: (n: number, flagged: string[]) => IndependentReviewVerdict;
  runResult: MergeRunResult;
  refetchState: string;
  /** Full control of refetchPr per PR (overrides refetchState when set). */
  refetch: (n: number) => RefetchResult;
  /** Per-PR confirmed-disabled result for disarmArmedEpisodes (default true). */
  disarmResult: (n: number) => boolean;
  now: () => number;
}> = {}): Harness {
  const state = freshState();
  const audits: Record<string, unknown>[] = [];
  const runCalls: MergeAttempt[] = [];
  const attentionLines: string[][] = [];
  const disarmCalls: number[] = [];
  let t = 1_000_000;
  const nowFn = over.now ?? (() => (t += 1000));
  const deps: GreenPrAutoMergerDeps = {
    holdsLease: () => over.lease ?? true,
    leaseEpoch: () => over.epoch ?? 1,
    listOpenPrs: async () => over.prs ?? [pr()],
    codeOwnedPaths: async (p) => (over.codeOwnedFor ? over.codeOwnedFor(p.number) : { touches: false, files: [], unverifiable: false }),
    ...(over.reviewFor ? { independentReviewAtHead: async (p: PrSummary, f: string[]) => over.reviewFor!(p.number, f) } : {}),
    refetchPr: async (n) => (over.refetch ? over.refetch(n) : { title: 'feat: x', labels: [], isDraft: false, headRefOid: 'sha100', state: over.refetchState ?? 'OPEN' }),
    disarmArmedEpisodes: async (n) => { disarmCalls.push(n); return over.disarmResult ? over.disarmResult(n) : true; },
    resolveGhLogin: async () => (over.ghLogin === undefined ? 'echo-bot' : over.ghLogin),
    holdEligible: async () => ({ ok: true }),
    applyHoldMarker: async () => true,
    runner: {
      probeContract: async () => ({ ok: true, version: 2 }),
      run: async (a) => { runCalls.push(a); return over.runResult ?? { outcome: 'merged', confirmedMerged: true }; },
      reapOrphan: async () => ({ reaped: false }),
    },
    latches: { isMergeAllowed: () => ({ allowed: over.gateAllowed ?? true, reason: (over.gateAllowed ?? true) ? 'allowed' : 'rollback', activeLatchIds: {} }) },
    postAttentionAggregate: async (lines) => { attentionLines.push(lines); },
    audit: (e) => audits.push(e),
    loadState: () => state,
    saveState: () => { /* in-place */ },
    now: nowFn,
  };
  return { deps, state, audits, runCalls, attentionLines, disarmCalls };
}

const cfg = { agentNamespace: 'echo', repo: 'JKHeadley/instar', enabled: true, expectedGhLogin: 'echo-bot' };

describe('GreenPrAutoMerger — gates', () => {
  it('does not act when not the lease holder', async () => {
    const h = harness({ lease: false });
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toBe('not-lease-holder');
    expect(h.runCalls.length).toBe(0);
  });

  it('does not act when the dual-latch gate is closed', async () => {
    const h = harness({ gateAllowed: false });
    // Need a non-warmup tick: prime lastActingEpoch.
    h.state.lastActingEpoch = 1;
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toMatch(/disabled:rollback/);
    expect(h.runCalls.length).toBe(0);
  });

  it('the first tick of a tenure is warm-up (observe-only)', async () => {
    const h = harness();
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toBe('warm-up');
    expect(h.runCalls.length).toBe(0);
    expect(h.audits.some(a => a.event === 'tick-warm-up')).toBe(true);
  });
});

describe('GreenPrAutoMerger — acting (post warm-up)', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('clears gave-up episodes only after a direct closed or merged result', async () => {
    const h = harness({ prs: [pr()], refetch: (number) => {
      if (number === 104) return null;
      return {
        title: 'feat: x', labels: [], isDraft: false, headRefOid: 'abc',
        state: number === 101 ? 'CLOSED' : number === 102 ? 'MERGED' : 'OPEN',
      };
    } });
    for (const number of [100, 101, 102, 103, 104]) {
      h.state.episodes[number] = {
        pr: number, headRefOid: 'sha100', attempts: 3, rearmEpisodes: 0,
        state: 'gave-up', lastOutcome: 'refused:body-checks',
      } as GreenPrState['episodes'][number];
    }
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(Object.keys(h.state.episodes)).toEqual(['100', '103', '104']);
    expect(h.audits.filter((event) => event.event === 'gave-up-episode-cleared').map((event) => event.pr))
      .toEqual([101, 102]);
    expect(h.runCalls).toEqual([]);
  });

  it('merges the oldest eligible candidate and reaps the episode', async () => {
    const h = harness({ prs: [pr({ number: 200 }), pr({ number: 100 })] });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(true);
    expect(h.runCalls.length).toBe(1);
    expect(h.runCalls[0].pr).toBe(100); // oldest first
    expect(h.state.episodes[100]).toBeUndefined(); // reaped on success
  });

  it('a stop set after the tick passed its gate still stops the merge (checked again right before the merge step)', async () => {
    const h = harness({ prs: [pr({ number: 100 })] });
    prime(h);
    let calls = 0;
    // Open at the tick's gate, closed by the time act() reaches the merge step (a concurrent halt).
    h.deps.latches = { isMergeAllowed: () => (++calls === 1
      ? { allowed: true, reason: 'allowed', activeLatchIds: {} }
      : { allowed: false, reason: 'rollback', activeLatchIds: {} }) } as never;
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(false);
    expect(h.runCalls).toEqual([]);
    expect(h.audits.some(a => a.event === 'skipped:halted-before-merge' && a.pr === 100)).toBe(true);
  });

  it('an arm that completes after a stop landed is disarmed at once', async () => {
    let stopped = false;
    const h = harness({ prs: [pr({ number: 100 })], runResult: { outcome: 'armed', confirmedMerged: false, armedHead: 'sha100' } as never });
    prime(h);
    h.deps.latches = { isMergeAllowed: () => ({ allowed: !stopped, reason: stopped ? 'rollback' : 'allowed', activeLatchIds: {} }) } as never;
    const run = h.deps.runner.run;
    h.deps.runner.run = async (a) => { const r = await run(a); stopped = true; return r; };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.disarmCalls).toEqual([100]);
    expect(h.audits.some(a => a.event === 'disarmed-after-halt' && a.pr === 100)).toBe(true);
    expect(h.audits.some(a => a.event === 'armed' && a.pr === 100)).toBe(true);
    expect(h.state.episodes[100]).toBeDefined();
    expect(h.state.episodes[100]?.armedAt).toBeUndefined();
  });

  it('a late arm that cannot be disarmed is audited and named in an attention line', async () => {
    let stopped = false;
    const h = harness({ prs: [pr({ number: 100 })], runResult: { outcome: 'armed', confirmedMerged: false, armedHead: 'sha100' } as never, disarmResult: () => false });
    prime(h);
    h.deps.latches = { isMergeAllowed: () => ({ allowed: !stopped, reason: stopped ? 'rollback' : 'allowed', activeLatchIds: {} }) } as never;
    const run = h.deps.runner.run;
    h.deps.runner.run = async (a) => { const r = await run(a); stopped = true; return r; };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.audits.some(a => a.event === 'disarm-failed' && a.pr === 100 && a.reason === 'armed-after-halt')).toBe(true);
    expect(h.attentionLines.flat().some(l => /#100 was armed while merging was being stopped/.test(l))).toBe(true);
  });

  it('queued CI does not spend the watcher merge ladder', async () => {
    const h = harness({ runResult: { outcome: 'deferred:checks-pending', confirmedMerged: false } });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]).toMatchObject({ state: 'active', attempts: 0, lastOutcome: 'deferred:checks-pending' });
    expect(h.attentionLines).toHaveLength(0);
  });

  it('a partial green rollup awaiting Actions passes the turn to a younger ready PR', async () => {
    const h = harness({
      prs: [pr({ number: 100, headRefOid: 'sha100' }), pr({ number: 200, headRefOid: 'sha200' })],
      refetch: (n) => ({ title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN' }),
    });
    h.deps.runner.run = async (attempt) => {
      h.runCalls.push(attempt);
      return attempt.pr === 100
        ? { outcome: 'deferred:checks-pending', confirmedMerged: false }
        : { outcome: 'merged', confirmedMerged: true };
    };
    prime(h);
    const result = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(result.acted).toBe(true);
    expect(h.runCalls.map((call) => call.pr)).toEqual([100, 200]);
    expect(h.state.episodes[100]).toMatchObject({ state: 'active', attempts: 0, lastOutcome: 'deferred:checks-pending' });
    expect(h.state.episodes[100]?.nextEligibleAt).toBeGreaterThan(1_000_000);
  });

  it('an older PR refused for a red main passes the turn to a newer PR verified on the current main head', async () => {
    const h = harness({
      prs: [pr({ number: 100, headRefOid: 'sha100' }), pr({ number: 200, headRefOid: 'sha200' })],
      refetch: (n) => ({ title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN' }),
    });
    h.deps.runner.run = async (attempt) => {
      h.runCalls.push(attempt);
      return attempt.pr === 100
        ? { outcome: 'refused:main-red', confirmedMerged: false }
        : { outcome: 'merged', confirmedMerged: true };
    };
    prime(h);
    const result = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(result.acted).toBe(true);
    expect(h.runCalls.map((call) => call.pr)).toEqual([100, 200]);
    expect(h.state.episodes[100]).toMatchObject({ state: 'active', attempts: 0, lastOutcome: 'refused:main-red' });
    expect(h.attentionLines).toHaveLength(0);
  });

  it('an oldest PR whose episode gave up does not block the next one (2026-11-02 head-of-line stall)', async () => {
    const h = harness({
      prs: [pr({ number: 100, headRefOid: 'sha100' }), pr({ number: 200, headRefOid: 'sha200' })],
      refetch: (n) => ({ title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN' }),
    });
    prime(h);
    h.state.episodes[100] = { pr: 100, headRefOid: 'sha100', attempts: 3, rearmEpisodes: 0, state: 'gave-up', lastOutcome: 'refused:body-checks' } as GreenPrState['episodes'][number];
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(true);
    expect(h.runCalls.map((c) => c.pr)).toEqual([200]);
    expect(h.audits.some((a) => a.event === 'skipped:episode' && a.pr === 100)).toBe(true);
  });

  it('an oldest PR still backing off before a retry passes the turn too', async () => {
    const h = harness({
      prs: [pr({ number: 100, headRefOid: 'sha100' }), pr({ number: 200, headRefOid: 'sha200' })],
      refetch: (n) => ({ title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN' }),
    });
    prime(h);
    h.state.episodes[100] = { pr: 100, headRefOid: 'sha100', attempts: 1, rearmEpisodes: 0, state: 'active', lastOutcome: 'refused:verify-failed', nextEligibleAt: Number.MAX_SAFE_INTEGER } as GreenPrState['episodes'][number];
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.runCalls.map((c) => c.pr)).toEqual([200]);
  });

  it('a real attempt on the oldest still ends the tick (one merge attempt per tick)', async () => {
    const h = harness({
      prs: [pr({ number: 100, headRefOid: 'sha100' }), pr({ number: 200, headRefOid: 'sha200' })],
      refetch: (n) => ({ title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN' }),
      runResult: { outcome: 'refused:body-checks', confirmedMerged: false },
    });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.runCalls.map((c) => c.pr)).toEqual([100]);
  });

  it('a verified PR whose mergeability reads UNKNOWN is read directly so GitHub computes it (2026-11-02)', async () => {
    const refetched: number[] = [];
    const h = harness({
      prs: [pr({ number: 100, mergeable: 'UNKNOWN' }), pr({ number: 200, mergeable: 'CONFLICTING' }), pr({ number: 300, mergeable: 'UNKNOWN', statusRollup: 'PENDING' })],
      refetch: (n) => { refetched.push(n); return { title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN' }; },
    });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(refetched).toEqual([100]); // UNKNOWN + green is nudged; a real conflict or unfinished checks are not
    expect(h.audits.some((a) => a.event === 'waiting' && a.class === 'mergeability-unknown' && a.pr === 100)).toBe(true);
    expect(h.runCalls).toHaveLength(0);
  });

  it('dry-run observes but never spawns', async () => {
    const h = harness();
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, { ...cfg, dryRun: true }).tick();
    expect(r.reason).toBe('dry-run');
    expect(h.runCalls.length).toBe(0);
    expect(h.audits.some(a => a.event === 'would-merge')).toBe(true);
  });

  it('a PR touching a CODEOWNERS-owned file waits for the code-owner review and never merges before it', async () => {
    const h = harness({ codeOwnedFor: () => ({ touches: true, files: ['docs/STANDARDS-REGISTRY.md'], unverifiable: false }) });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(false);
    expect(h.runCalls.length).toBe(0);
    expect(h.attentionLines.flat().some(l => /docs\/STANDARDS-REGISTRY\.md — it waits for your code-owner review/.test(l))).toBe(true);
    expect(h.state.snapshot.entries.some(e => e.kind === 'code-owner-review')).toBe(true);
    expect(h.audits.some(a => a.event === 'waiting' && a.class === 'code-owner-review')).toBe(true);
  });

  it('a CODEOWNERS-owned PR merges once GitHub reports the code-owner review APPROVED', async () => {
    const h = harness({
      prs: [pr({ reviewDecision: 'APPROVED' })],
      codeOwnedFor: () => ({ touches: true, files: ['docs/STANDARDS-REGISTRY.md'], unverifiable: false }),
    });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(true);
    expect(h.runCalls.length).toBe(1);
  });

  it('a protected-path (non-constitution) PR is NOT routed to the operator: with a concurring review at its head it merges', async () => {
    // e.g. scripts/safe-merge.mjs or the watcher's own source: CODEOWNERS does not own them.
    const seen: string[][] = [];
    const h = harness({
      codeOwnedFor: () => ({ touches: false, files: [], protectedFiles: ['scripts/safe-merge.mjs'], unverifiable: false }),
      reviewFor: (_n, f) => { seen.push(f); return { ok: true, unverifiable: false }; },
    });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(true);
    expect(seen).toEqual([['scripts/safe-merge.mjs']]);
    expect(h.attentionLines.flat().some(l => /protected paths|manual review|approv/.test(l))).toBe(false);
  });

  it('on the actions floor a protected-path PR without the independent review waits — still not routed to the operator', async () => {
    for (const reviewFor of [() => ({ ok: false, unverifiable: false, problem: 'no-trace-in-pr' }), undefined]) {
      const h = harness({
        codeOwnedFor: () => ({ touches: false, files: [], protectedFiles: ['src/monitoring/GreenPrAutoMerger.ts'], unverifiable: false }),
        ...(reviewFor ? { reviewFor } : {}),
      });
      prime(h);
      const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
      expect(r.acted).toBe(false);
      expect(h.runCalls.length).toBe(0);
      expect(h.audits.some(a => a.class === 'needs-independent-review')).toBe(true);
      expect(h.attentionLines.flat().length).toBe(0);
    }
  });

  it('unreadable code ownership waits (never merges on a guess) and routes nothing', async () => {
    const h = harness({ codeOwnedFor: () => ({ touches: false, files: [], unverifiable: true }) });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.runCalls.length).toBe(0);
    expect(r.acted).toBe(false);
    expect(h.audits.some(a => a.class === 'code-owners-unverifiable')).toBe(true);
  });

  it('a held PR is excluded', async () => {
    const h = harness({ prs: [pr({ labels: ['hold'] })] });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toBe('no-candidate');
    expect(h.runCalls.length).toBe(0);
  });

  it('surfaces authored PRs when none use the configured namespace', async () => {
    const h = harness({ prs: [pr({ number: 100, headRefName: 'agent/one' }), pr({ number: 101, headRefName: 'fix/two' })] });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toBe('namespace-mismatch');
    expect(h.state.namespaceMismatch).toMatchObject({ namespace: 'echo', openPrCount: 2 });
    expect(h.audits.some((a) => a.event === 'namespace-mismatch')).toBe(true);
    expect(h.attentionLines.flat().some((line) => /branch-namespace-mismatch/.test(line))).toBe(true);
  });

  it('clears the live mismatch when a namespaced PR appears', async () => {
    const h = harness({ prs: [pr({ number: 100, headRefName: 'echo/one', labels: ['hold'] })] });
    prime(h);
    h.state.namespaceMismatch = {
      firstSeenAt: 1,
      lastSeenAt: 1,
      namespace: 'echo',
      openPrCount: 1,
      sampleBranches: ['agent/old'],
      fingerprint: 'old',
    };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.namespaceMismatch).toBeUndefined();
    expect(h.audits.some((a) => a.event === 'namespace-mismatch-recovered')).toBe(true);
  });
});

describe('GreenPrAutoMerger — identity contract (R4)', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('skips when expectedGhLogin is unset', async () => {
    const h = harness();
    prime(h);
    await new GreenPrAutoMerger(h.deps, { ...cfg, expectedGhLogin: '' }).tick();
    expect(h.audits.some(a => a.event === 'skipped:identity-unconfigured')).toBe(true);
    expect(h.runCalls.length).toBe(0);
  });
  it('skips when the resolved login mismatches', async () => {
    const h = harness({ ghLogin: 'someone-else' });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.audits.some(a => a.event === 'skipped:identity-mismatch')).toBe(true);
  });
  it('skips when the login cannot be resolved', async () => {
    const h = harness({ ghLogin: null });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.audits.some(a => a.event === 'skipped:identity-unresolved')).toBe(true);
  });
});

describe('GreenPrAutoMerger — outcomes', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('a merged-by-other refetch is a success-noop, not a ladder failure', async () => {
    const h = harness({ refetchState: 'MERGED' });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.runCalls.length).toBe(0);
    expect(h.state.episodes[100]?.state).toBe('gave-up'); // terminal noop
    expect(h.state.episodes[100]?.lastOutcome).toBe('merged-by-other');
  });

  it('a refusal audit row carries safe-merge\'s reason codes and the head they were judged on', async () => {
    const h = harness({ runResult: { outcome: 'refused:verify-record-unmeasurable', confirmedMerged: false, reasons: ['main-health-unreadable'] } });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    const row = h.audits.find(a => a.event === 'refused:verify-record-unmeasurable');
    expect(row?.reasons).toEqual(['main-health-unreadable']);
    // bound to the head the refusal was judged on
    expect(row?.reasonsHead).toBe('sha100');
  });

  it('a refusal without reasons keeps today\'s audit row (no reasons key)', async () => {
    const h = harness({ runResult: { outcome: 'refused:verify-record-unmeasurable', confirmedMerged: false } });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    const row = h.audits.find(a => a.event === 'refused:verify-record-unmeasurable');
    expect(row).toBeDefined();
    expect('reasons' in (row as object)).toBe(false);
    expect('reasonsHead' in (row as object)).toBe(false);
  });

  it('a failed read costs no attempt and sets no wait, so a second offer straight after it merges (#4925)', async () => {
    const h = harness({});
    const answers = [
      { outcome: 'refused:verify-record-unmeasurable', confirmedMerged: false, reasons: ['record-read-failed'], detail: 'unclassified-read-error' },
      { outcome: 'merged', confirmedMerged: true },
    ];
    h.deps.runner.run = async (attempt) => { h.runCalls.push(attempt); return answers.shift()!; };
    prime(h);
    const m = new GreenPrAutoMerger(h.deps, cfg);
    expect((await m.tick()).acted).toBe(false);
    expect(h.state.episodes[100]).toMatchObject({ state: 'active', attempts: 0, failedReads: { head: 'sha100', count: 1 } });
    expect((await m.tick()).acted).toBe(true); // same clock: no backoff in the way
    expect(h.runCalls).toHaveLength(2);
  });

  it('the same refusal with a definite answer, or no category, still counts as an attempt', async () => {
    for (const detail of ['http-status:403', undefined]) {
      const h = harness({ runResult: { outcome: 'refused:verify-record-unmeasurable', confirmedMerged: false, ...(detail ? { detail } : {}) } });
      prime(h);
      await new GreenPrAutoMerger(h.deps, cfg).tick();
      expect(h.state.episodes[100]).toMatchObject({ attempts: 1 });
      expect(h.state.episodes[100]?.failedReads).toBeUndefined();
    }
  });

  it('B10: an unconfirmed "merged" is reclassified as error, not success', async () => {
    const h = harness({ runResult: { outcome: 'merged', confirmedMerged: false } });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(false);
    expect(h.audits.some(a => a.event === 'error:merge-unconfirmed')).toBe(true);
  });

  it('a failed merge step leaves one journal line: category, elapsed time and attempt number', async () => {
    const h = harness({ runResult: { outcome: 'refused:contexts-unverifiable', confirmedMerged: false, failureCategory: 'network-timeout', elapsedMs: 31_000 } });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.audits.filter(a => a.event === 'merge-step-failed')).toEqual([
      { kind: 'green-pr-automerge', event: 'merge-step-failed', pr: 100, outcome: 'refused:contexts-unverifiable', category: 'network-timeout', elapsedMs: 31_000, attempt: h.state.episodes[100]?.attempts ?? null },
    ]);
  });

  it('a thrown runner leaves a fixed error:runner label, never the thrown text', async () => {
    const h = harness({});
    h.deps.runner.run = async () => { throw new Error('PRIVATE-MARKER-7f3a secret text from a thrown runner'); };
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    const rows = h.audits.filter(a => a.event === 'merge-step-failed');
    expect(rows).toEqual([expect.objectContaining({ pr: 100, outcome: 'error:runner', category: 'unclassified' })]);
    expect(JSON.stringify(rows)).not.toContain('PRIVATE-MARKER');
  });

  it('a throwing audit sink on the merge-step line never turns the attempt into error:post-run', async () => {
    const h = harness({ runResult: { outcome: 'refused:verify-record-unmeasurable', confirmedMerged: false, failureCategory: 'policy', elapsedMs: 5 } });
    const sink = h.deps.audit;
    h.deps.audit = (e) => { if (e.event === 'merge-step-failed') throw new Error('disk full'); sink(e); };
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    // The attempt's own refusal line is still written, and no post-run error replaces it.
    expect(h.audits.some(a => a.event === 'refused:verify-record-unmeasurable')).toBe(true);
    expect(h.audits.some(a => a.event === 'post-run-error')).toBe(false);
  });

  it('a merged or armed attempt leaves no merge-step-failed line', async () => {
    for (const outcome of ['merged', 'armed']) {
      const h = harness({ runResult: { outcome, confirmedMerged: outcome === 'merged' } });
      prime(h);
      await new GreenPrAutoMerger(h.deps, cfg).tick();
      expect(h.audits.some(a => a.event === 'merge-step-failed')).toBe(false);
    }
  });

  it('a deadline-killed attempt feeds the deadline-kill breaker counter', async () => {
    const h = harness({ runResult: { outcome: 'refused:checks-timeout', confirmedMerged: false, deadlineKilled: true } });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.breaker.consecutiveDeadlineKills).toBe(1);
  });
});

// ── mergerunner-auto-arm-handoff ──────────────────────────────────────────

describe('GreenPrAutoMerger — armed accounting + B10 (Blocker B)', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('an armed result passes through act() UNCHANGED into the armed branch (acted:true, reason:acted), NOT rewritten to error:merge-unconfirmed', async () => {
    const h = harness({ runResult: { outcome: 'armed', confirmedMerged: false, armedHead: 'sha100' } });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(true);
    expect(r.reason).toBe('acted');
    // Episode is alive + armed, NOT errored. The B10 merged-mirror misimpl would
    // have produced error:merge-unconfirmed — forbid that here.
    expect(h.audits.some(a => a.event === 'error:merge-unconfirmed')).toBe(false);
    expect(h.audits.some(a => a.event === 'armed')).toBe(true);
    const ep = h.state.episodes[100];
    expect(ep?.state).toBe('active');
    expect(ep?.armedAt).toBeTruthy();
    expect(ep?.armedHead).toBe('sha100');
    expect(ep?.lastOutcome).toBe('armed');
  });

  it('an armed episode is reaped only by reconciliation, never the act path', async () => {
    const h = harness({ runResult: { outcome: 'armed', confirmedMerged: false, armedHead: 'sha100' } });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]).toBeDefined(); // NOT reaped on arm
  });
});

describe('GreenPrAutoMerger — gather skip-already-armed (Blocker 2/4)', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('skips a PR with a LOCAL armedAt episode (never re-arms)', async () => {
    // refetch returns still-OPEN + armed so reconciliation (which runs FIRST)
    // leaves the episode armed; then gather skips it on the local-episode belt.
    const h = harness({
      prs: [pr({ number: 100 })],
      refetch: () => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'OPEN', autoMergeRequest: { expectedHeadOid: 'sha100' } }),
    });
    prime(h);
    h.state.episodes[100] = { pr: 100, headRefOid: 'sha100', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 5, armedHead: 'sha100' };
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toBe('no-candidate');
    expect(h.runCalls.length).toBe(0);
    expect(h.audits.some(a => a.event === 'skipped:already-armed' && a.source === 'local-episode')).toBe(true);
  });

  it('skips a PR that GitHub reports autoMergeArmed even with NO local episode (lease-move belt)', async () => {
    const h = harness({ prs: [pr({ number: 100, autoMergeArmed: true })] });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toBe('no-candidate');
    expect(h.runCalls.length).toBe(0);
    expect(h.audits.some(a => a.event === 'skipped:already-armed' && a.source === 'github')).toBe(true);
  });
});

describe('GreenPrAutoMerger — armed-episode reconciliation', () => {
  function armedHarness(refetch: (n: number) => RefetchResult, opts: { now?: () => number } = {}) {
    // No candidates so the tick is acting (post warm-up) and reconciliation runs.
    const h = harness({ prs: [], refetch, now: opts.now });
    h.state.lastActingEpoch = 1; // post warm-up
    h.state.episodes[100] = { pr: 100, headRefOid: 'sha100', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 1000, armedHead: 'sha100' };
    return h;
  }

  it('MERGED with final head === armedHead reaps + records merged (no false-fire)', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'MERGED', mergeCommitOid: 'squashBase', autoMergeRequest: null }));
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]).toBeUndefined(); // reaped
    expect(h.audits.some(a => a.event === 'merged' && a.viaArmed === true)).toBe(true);
    expect(h.audits.some(a => a.event === 'merged-at-unexpected-head')).toBe(false);
  });

  it('MERGED via clean squash (mergeCommitOid ≠ head) does NOT false-fire merged-at-unexpected-head', async () => {
    // The squash base commit oid is DIFFERENT from the head; the detector compares
    // the PR final head, which matches armedHead → clean merge.
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'MERGED', mergeCommitOid: 'totallyDifferentSquashCommit', autoMergeRequest: null }));
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.audits.some(a => a.event === 'merged-at-unexpected-head')).toBe(false);
    expect(h.audits.some(a => a.event === 'merged')).toBe(true);
    expect(h.state.episodes[100]).toBeUndefined();
  });

  it('MERGED at a genuinely unexpected final head reaps + audits merged-at-unexpected-head + attention', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'DIFFERENTHEAD', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: null }));
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]).toBeUndefined(); // STILL reaped
    expect(h.audits.some(a => a.event === 'merged-at-unexpected-head')).toBe(true);
    expect(h.attentionLines.flat().some(l => /did not arm/.test(l))).toBe(true);
  });

  // Fleet rung (2026-12-16): the harm metric halts merging by itself.
  it('MERGED at an unexpected head sets ONE rollback stop and disarms every other armed PR', async () => {
    const h = armedHarness((n) => (n === 100
      ? { title: 'x', labels: [], isDraft: false, headRefOid: 'DIFFERENTHEAD', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: null }
      : { title: 'x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN', autoMergeRequest: { expectedHeadOid: `sha${n}` } }));
    h.state.episodes[101] = { pr: 101, headRefOid: 'sha101', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 1000, armedHead: 'sha101' };
    h.state.episodes[102] = { pr: 102, headRefOid: 'sha102', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 1000, armedHead: 'sha102' };
    const halts: string[] = [];
    h.deps.haltMerging = (reason) => { halts.push(reason); return `m:${halts.length}`; };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(halts).toEqual(['merged-at-unexpected-head: PR #100']);
    expect(h.audits.some(a => a.event === 'halted-on-unexpected-head' && a.pr === 100 && a.latchId === 'm:1')).toBe(true);
    expect(h.disarmCalls.sort()).toEqual([101, 102]);
    expect(h.state.episodes[101]?.armedAt).toBeUndefined();
    expect(h.state.episodes[102]?.armedAt).toBeUndefined();
    // The two disarmed PRs are not re-read as unexpected merges in the same pass.
    expect(h.audits.filter(a => a.event === 'merged-at-unexpected-head').length).toBe(1);
    expect(h.attentionLines.flat().some(l => /stopped until the operator re-enables/.test(l))).toBe(true);
  });

  it('a halt ends the SAME tick: an eligible candidate is neither armed nor merged', async () => {
    const h = harness({
      prs: [pr({ number: 200, headRefName: 'echo/other', headRefOid: 'sha200' })],
      refetch: (n) => (n === 100
        ? { title: 'x', labels: [], isDraft: false, headRefOid: 'DIFFERENTHEAD', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: null }
        : { title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN', autoMergeRequest: null }),
    });
    h.state.lastActingEpoch = 1; // post warm-up: without the halt this tick would act on #200
    h.state.episodes[100] = { pr: 100, headRefOid: 'sha100', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 1000, armedHead: 'sha100' };
    h.deps.haltMerging = () => 'm:1';
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.reason).toBe('disabled:rollback');
    expect(h.runCalls.length).toBe(0);
  });

  it('control: the same tick WITHOUT an unexpected merge does act on the candidate', async () => {
    // Same candidate and refetch as the halt case above, minus the unexpected merge. The refetch
    // must report the listed head (sha200): the harness default answers sha100, which the
    // merger correctly reads as a moved head and skips.
    const h = harness({
      prs: [pr({ number: 200, headRefName: 'echo/other', headRefOid: 'sha200' })],
      refetch: (n) => ({ title: 'feat: x', labels: [], isDraft: false, headRefOid: `sha${n}`, state: 'OPEN', autoMergeRequest: null }),
    });
    h.state.lastActingEpoch = 1;
    h.deps.haltMerging = () => 'm:1';
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.audits.some(a => a.event === 'skipped:head-moved')).toBe(false);
    expect(h.runCalls.length).toBe(1);
  });

  it('two unexpected-head merges in one pass set only ONE rollback stop', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'DIFFERENTHEAD', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: null }));
    h.state.episodes[101] = { pr: 101, headRefOid: 'sha101', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 1000, armedHead: 'sha101' };
    // Disarm of 101 fails, so it stays armed and is read as merged in the same pass.
    h.deps.disarmArmedEpisodes = async () => false;
    const halts: string[] = [];
    h.deps.haltMerging = (reason) => { halts.push(reason); return 'm:1'; };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(halts.length).toBe(1);
    expect(h.audits.filter(a => a.event === 'merged-at-unexpected-head').length).toBe(2);
    expect(h.audits.some(a => a.event === 'disarm-failed' && a.pr === 101)).toBe(true);
    // The stop's attention line names the PR it could not disarm.
    expect(h.attentionLines.flat().some(l => /could not disarm #101/.test(l))).toBe(true);
  });

  it('in dry-run an unexpected head writes no stop and disarms nothing (dry-run stays inert)', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'DIFFERENTHEAD', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: null }));
    h.state.episodes[101] = { pr: 101, headRefOid: 'sha101', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 1000, armedHead: 'sha101' };
    const halts: string[] = [];
    h.deps.haltMerging = (reason) => { halts.push(reason); return 'm:1'; };
    await new GreenPrAutoMerger(h.deps, { ...cfg, dryRun: true }).tick();
    expect(halts).toEqual([]);
    expect(h.disarmCalls).toEqual([]);
    expect(h.audits.some(a => a.event === 'would-halt-on-unexpected-head' && a.pr === 100)).toBe(true);
    expect(h.state.episodes[100]).toBeUndefined();
    const line = h.attentionLines.flat().find(l => /did not arm/.test(l)) ?? '';
    expect(line).not.toBe('');
    expect(line).not.toMatch(/stopped/);
  });

  it('a clean merge never halts', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: null }));
    const halts: string[] = [];
    h.deps.haltMerging = (reason) => { halts.push(reason); return 'm:1'; };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(halts).toEqual([]);
    expect(h.disarmCalls).toEqual([]);
  });

  it('a throwing halt fails closed: audited, tick loop stopped, start() refused until restart', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'DIFFERENTHEAD', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: null }));
    h.deps.haltMerging = () => { throw new Error('latch store unwritable'); };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.start();
    expect(w.guardStatus().enabled).toBe(true);
    expect(await w.tick()).toEqual({ acted: false, reason: 'disabled:halt-failed' });
    expect(h.audits.some(a => a.event === 'halt-failed' && a.pr === 100)).toBe(true);
    expect(h.audits.some(a => a.event === 'halted-on-unexpected-head')).toBe(false);
    // The operator is told the truth: no stop was written, so a restart resumes merging.
    expect(h.attentionLines.flat().some(l => /could NOT be written/.test(l) && /set the stop by hand/.test(l))).toBe(true);
    expect(w.guardStatus().enabled).toBe(false);
    w.start();
    expect(w.guardStatus().enabled).toBe(false);
    // The manual /tick path is fenced too.
    expect(await w.tick({ manual: true })).toEqual({ acted: false, reason: 'disabled:halt-failed' });
    w.stop();
    expect(h.state.episodes[100]).toBeUndefined();
    expect(h.attentionLines.flat().some(l => /did not arm/.test(l))).toBe(true);
  });

  it('uses autoMergeRequest.expectedHeadOid as the comparison operand when present', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'movedHead', state: 'MERGED', mergeCommitOid: 'sq', autoMergeRequest: { expectedHeadOid: 'sha100' } }));
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    // expectedHeadOid === armedHead → clean, despite headRefOid having moved.
    expect(h.audits.some(a => a.event === 'merged-at-unexpected-head')).toBe(false);
    expect(h.audits.some(a => a.event === 'merged')).toBe(true);
  });

  it('CLOSED reaps + records closed-by-other', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'CLOSED', autoMergeRequest: null }));
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]).toBeUndefined();
    expect(h.audits.some(a => a.event === 'closed-by-other' && a.viaArmed === true)).toBe(true);
  });

  it('still-OPEN + armed holds the episode (steady state, no ladder/breaker)', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'OPEN', autoMergeRequest: { expectedHeadOid: 'sha100' } }));
    const before = { ...h.state.breaker };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.armedAt).toBe(1000); // unchanged
    expect(h.state.breaker.consecutiveTickFailures).toBe(before.consecutiveTickFailures);
  });

  it('OPEN with autoMergeRequest ABSENT (disarmed) clears armedAt for re-evaluation', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'OPEN', autoMergeRequest: null }));
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    const ep = h.state.episodes[100];
    expect(ep).toBeDefined();
    expect(ep?.armedAt).toBeUndefined();
    expect(ep?.armedHead).toBeUndefined();
    expect(h.audits.some(a => a.event === 'armed-cleared' && a.reason === 'disarmed')).toBe(true);
  });

  it('OPEN but head moved past armedHead clears armedAt', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'newHead', state: 'OPEN', autoMergeRequest: { expectedHeadOid: 'newHead' } }));
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.armedAt).toBeUndefined();
    expect(h.audits.some(a => a.event === 'armed-cleared' && a.reason === 'head-moved')).toBe(true);
  });

  it('read-failure / UNKNOWN is fail-open: leaves armed, no ladder, no breaker', async () => {
    const h = armedHarness(() => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'UNKNOWN', autoMergeRequest: null }));
    const before = h.state.breaker.consecutiveTickFailures;
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.armedAt).toBe(1000); // STILL armed
    expect(h.state.breaker.consecutiveTickFailures).toBe(before); // no breaker feed
    expect(h.audits.some(a => a.event === 'armed-reconcile-read-failed')).toBe(true);
  });

  it('a thrown refetch is also fail-open (leaves armed)', async () => {
    const h = armedHarness(() => { throw new Error('gh down'); });
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.armedAt).toBe(1000);
  });

  it('past the 24h ceiling transitions to armed-overdue, KEEPS reconciling, re-raises deduped', async () => {
    let now = 1000;
    const h = armedHarness(
      () => ({ title: 'x', labels: [], isDraft: false, headRefOid: 'sha100', state: 'OPEN', autoMergeRequest: { expectedHeadOid: 'sha100' } }),
      { now: () => now },
    );
    // First tick: still inside the ceiling → not overdue.
    now = 1000 + 1000;
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.overdue).toBeUndefined();
    // Advance past 24h → overdue + attention.
    now = 1000 + 86_400_000 + 1;
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.overdue).toBe(true);
    expect(h.state.episodes[100]?.armedAt).toBe(1000); // NEVER cleared by the ceiling
    expect(h.attentionLines.flat().some(l => /armed >24h/.test(l))).toBe(true);
    const raises = h.attentionLines.flat().filter(l => /armed >24h/.test(l)).length;
    // A second immediate tick within the re-raise cadence does NOT re-raise.
    now = now + 1000;
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.overdue).toBe(true);
    expect(h.attentionLines.flat().filter(l => /armed >24h/.test(l)).length).toBe(raises);
  });
});

describe('GreenPrAutoMerger — disarm reach (Blocker 3)', () => {
  it('disarmAllArmed disables every armed episode and, on all-confirmed, clears armedAt + raises the disarmed line', async () => {
    const h = harness();
    h.state.episodes[10] = { pr: 10, headRefOid: 'a', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 5, armedHead: 'a' };
    h.state.episodes[20] = { pr: 20, headRefOid: 'b', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 5, armedHead: 'b' };
    h.state.episodes[30] = { pr: 30, headRefOid: 'c', attempts: 0, rearmEpisodes: 0, state: 'active' }; // NOT armed
    const res = await new GreenPrAutoMerger(h.deps, cfg).disarmAllArmed('rollback');
    expect(res.disarmed.sort()).toEqual([10, 20]);
    expect(res.failed).toEqual([]);
    expect(h.disarmCalls.sort()).toEqual([10, 20]); // never touches the unarmed #30
    expect(h.state.episodes[10]?.armedAt).toBeUndefined();
    expect(h.state.episodes[20]?.armedAt).toBeUndefined();
    expect(h.attentionLines.flat().some(l => /Disarmed auto-merge on PR #10, #20/.test(l))).toBe(true);
  });

  it('honest failure (Blocker 3b): a per-PR --disable-auto FAILURE leaves armedAt set + a DISTINCT failed line, never collapsed', async () => {
    const h = harness({ disarmResult: (n) => n !== 20 }); // #20 fails to disable
    h.state.episodes[10] = { pr: 10, headRefOid: 'a', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 5, armedHead: 'a' };
    h.state.episodes[20] = { pr: 20, headRefOid: 'b', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 5, armedHead: 'b' };
    const res = await new GreenPrAutoMerger(h.deps, cfg).disarmAllArmed('rollback');
    expect(res.disarmed).toEqual([10]);
    expect(res.failed).toEqual([20]);
    expect(h.state.episodes[10]?.armedAt).toBeUndefined(); // confirmed → cleared
    expect(h.state.episodes[20]?.armedAt).toBe(5);          // failed → LEFT set
    const lines = h.attentionLines.flat();
    expect(lines.some(l => /Disarmed auto-merge on PR #10/.test(l) && !/#20/.test(l))).toBe(true);
    expect(lines.some(l => /Could NOT disable auto-merge on PR #20/.test(l))).toBe(true);
  });

  it('a per-PR HOLD on an armed episode --disable-autos it; an honest non-2xx on disable failure', async () => {
    const okH = harness();
    okH.state.episodes[42] = { pr: 42, headRefOid: 'h', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 5, armedHead: 'h' };
    const okRes = await new GreenPrAutoMerger(okH.deps, cfg).applyHold(42, 'wait');
    expect(okRes.ok).toBe(true);
    expect(okH.disarmCalls).toContain(42);
    expect(okH.state.episodes[42]?.armedAt).toBeUndefined();

    const failH = harness({ disarmResult: () => false });
    failH.state.episodes[42] = { pr: 42, headRefOid: 'h', attempts: 0, rearmEpisodes: 0, state: 'active', armedAt: 5, armedHead: 'h' };
    const failRes = await new GreenPrAutoMerger(failH.deps, cfg).applyHold(42, 'wait');
    expect(failRes.ok).toBe(false);
    expect(failRes.status).toBe(502);
    expect(failRes.detail).toMatch(/could not disable the in-flight auto-merge/);
    expect(failH.state.episodes[42]?.armedAt).toBe(5); // NOT cleared on failure
  });

  it('applyHold returns the exact prefix it added, and none when the title was already held', async () => {
    const h = harness();
    h.deps.applyHoldMarker = async () => '[HOLD: wait] ';
    expect(await new GreenPrAutoMerger(h.deps, cfg).applyHold(42, 'wait')).toEqual({ ok: true, pr: 42, marker: '[HOLD: wait] ' });
    h.deps.applyHoldMarker = async () => true; // already held: nothing added
    expect(await new GreenPrAutoMerger(h.deps, cfg).applyHold(42, 'wait')).toEqual({ ok: true, pr: 42 });
  });

  it('removeHold removes exactly the given marker, reports a title without it as absent, and says when it cannot remove', async () => {
    const h = harness();
    const calls: Array<{ pr: number; marker: string }> = [];
    let answer: 'removed' | 'absent' | 'failed' = 'removed';
    h.deps.removeHoldMarker = async (pr, marker) => { calls.push({ pr, marker }); return answer; };
    const m = new GreenPrAutoMerger(h.deps, cfg);
    expect(await m.removeHold(42, '[HOLD: wait] ')).toEqual({ ok: true, result: 'removed' });
    expect(calls).toEqual([{ pr: 42, marker: '[HOLD: wait] ' }]);
    answer = 'absent';
    expect(await m.removeHold(42, '[HOLD: wait] ')).toEqual({ ok: true, result: 'absent' });
    answer = 'failed';
    expect(await m.removeHold(42, '[HOLD: wait] ')).toMatchObject({ ok: false, result: 'failed' });
    delete h.deps.removeHoldMarker;
    expect(await new GreenPrAutoMerger(h.deps, cfg).removeHold(42, '[HOLD: wait] ')).toMatchObject({ ok: false, result: 'unavailable' });
  });
});

describe('GreenPrAutoMerger — a failed hold says why (7 Dec 2026, #3956)', () => {
  it('returns the failing step and its locally written label in the 502 detail, still refusing', async () => {
    const h = harness();
    (h.deps as { applyHoldMarker: unknown }).applyHoldMarker = async () => ({ applied: false, step: 'edit-title', detail: 'exit 1: HTTP 502 (GitHub server error)' });
    const res = await new GreenPrAutoMerger(h.deps, cfg).applyHold(42, 'wait');
    expect(res).toMatchObject({ ok: false, status: 502, pr: 42 });
    expect(res.detail).toBe('gh failed to apply the hold marker (edit-title: exit 1: HTTP 502 (GitHub server error))');
  });

  it('an exception never puts its message in the detail (#4405 carrier review)', async () => {
    const h = harness();
    const secret = 'hunter' + '22';
    (h.deps as { applyHoldMarker: unknown }).applyHoldMarker = async () => { throw new Error('gh exited: password: ' + secret); };
    const res = await new GreenPrAutoMerger(h.deps, cfg).applyHold(42, 'wait');
    expect(res).toMatchObject({ ok: false, status: 502, pr: 42, detail: 'unexpected error while applying the hold' });
    expect(JSON.stringify(res)).not.toContain(secret);
  });

  it('a marker string is still success, so a failure object is the only new refusal', async () => {
    const h = harness();
    (h.deps as { applyHoldMarker: unknown }).applyHoldMarker = async () => '[HOLD: wait] ';
    expect(await new GreenPrAutoMerger(h.deps, cfg).applyHold(42, 'wait')).toEqual({ ok: true, pr: 42, marker: '[HOLD: wait] ' });
  });

  it('a plain false keeps the old message', async () => {
    const h = harness();
    (h.deps as { applyHoldMarker: unknown }).applyHoldMarker = async () => false;
    const res = await new GreenPrAutoMerger(h.deps, cfg).applyHold(42, 'wait');
    expect(res).toMatchObject({ ok: false, status: 502, detail: 'gh failed to apply the hold marker' });
  });
});

describe('GreenPrAutoMerger — unconfirmed-arm ceiling (Blocker D)', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('repeated error:auto-arm-unconfirmed on the SAME head advances the counter, surfaces ONE line at the ceiling, no ladder', async () => {
    const merger = (h: Harness) => new GreenPrAutoMerger(h.deps, cfg);
    // 3 consecutive unconfirmed arms on sha100 → counter 1,2,3; the line fires at 3.
    let h = harness({ runResult: { outcome: 'error:auto-arm-unconfirmed', confirmedMerged: false } });
    prime(h);
    await merger(h).tick();
    expect(h.state.episodes[100]?.unconfirmedArmAttempts).toEqual({ head: 'sha100', count: 1 });
    expect(h.state.episodes[100]?.attempts).toBe(0); // NOT a ladder attempt
    expect(h.attentionLines.flat().some(l => /cannot confirm it stuck/.test(l))).toBe(false);

    await merger(h).tick();
    expect(h.state.episodes[100]?.unconfirmedArmAttempts?.count).toBe(2);
    await merger(h).tick();
    expect(h.state.episodes[100]?.unconfirmedArmAttempts?.count).toBe(3);
    expect(h.attentionLines.flat().some(l => /cannot confirm it stuck \(3 attempts\)/.test(l))).toBe(true);
    expect(h.state.episodes[100]?.attempts).toBe(0); // STILL not a ladder attempt
    void h;
  });

  it('a head change resets the counter to 1', async () => {
    const h = harness({ runResult: { outcome: 'error:auto-arm-unconfirmed', confirmedMerged: false } });
    prime(h);
    h.state.episodes[100] = { pr: 100, headRefOid: 'sha100', attempts: 0, rearmEpisodes: 0, state: 'active', unconfirmedArmAttempts: { head: 'oldHead', count: 2 } };
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.unconfirmedArmAttempts).toEqual({ head: 'sha100', count: 1 });
  });
});

describe('GreenPrAutoMerger — auto-merge-unavailable terminal-non-ladder', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('records the refusal + raises ONE attention line, never advancing the ladder', async () => {
    const h = harness({ runResult: { outcome: 'refused:auto-arm-unavailable', confirmedMerged: false } });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(false);
    expect(h.state.episodes[100]?.attempts).toBe(0); // NOT a ladder attempt
    expect(h.state.episodes[100]?.lastOutcome).toBe('refused:auto-arm-unavailable');
    expect(h.audits.some(a => a.event === 'auto-merge-unavailable')).toBe(true);
    expect(h.attentionLines.flat().some(l => /Allow auto-merge.*disabled/.test(l))).toBe(true);
  });

  it("approval-required (the repo's own rule wants a human) records ONE attention line with the direct review link and NEVER advances the ladder (2026-08-22, PR #1963)", async () => {
    const h = harness({ runResult: { outcome: 'refused:approval-required', confirmedMerged: false } });
    prime(h);
    const r = await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(r.acted).toBe(false);
    expect(h.state.episodes[100]?.attempts).toBe(0); // retrying cannot produce an approval
    expect(h.state.episodes[100]?.lastOutcome).toBe('refused:approval-required');
    expect(h.audits.some(a => a.event === 'approval-required')).toBe(true);
    const line = h.attentionLines.flat().find(l => /approval/.test(l));
    expect(line).toBeDefined();
    // The operator's next step must be ONE click: the Files-tab review URL, not "ask Echo to request it".
    expect(line).toMatch(new RegExp(`https://github\\.com/${cfg.repo.replace('/', '\\/')}/pull/100/files`));
    expect(line).toMatch(/already requested/);
  });

  it('a generic refused:auto-arm-error:* takes the normal backoff ladder', async () => {
    const h = harness({ runResult: { outcome: 'refused:auto-arm-error:merge-command-failed', confirmedMerged: false } });
    prime(h);
    await new GreenPrAutoMerger(h.deps, cfg).tick();
    expect(h.state.episodes[100]?.attempts).toBe(1); // normal ladder advance
    expect(h.state.episodes[100]?.nextEligibleAt).toBeTruthy(); // backoff set
  });
});

describe('GreenPrAutoMerger — unresolved merge-attempt orphan (ACT-141)', () => {
  const prime = (h: Harness) => { h.state.lastActingEpoch = 1; };

  it('skipped:orphan-unresolved never advances the ladder or the breaker, and posts its attention line ONCE across ticks', async () => {
    const h = harness({ runResult: { outcome: 'skipped:orphan-unresolved', confirmedMerged: false } });
    prime(h);
    const m = new GreenPrAutoMerger(h.deps, cfg);
    const r1 = await m.tick();
    await m.tick();
    await m.tick();
    expect(r1.acted).toBe(false);
    expect(h.runCalls.length).toBe(3); // re-tried each tick (resumes by itself once the orphan exits)
    expect(h.state.episodes[100]?.attempts).toBe(0);
    expect(h.state.episodes[100]?.state).toBe('active');
    expect(h.state.episodes[100]?.nextEligibleAt).toBeUndefined();
    expect(h.state.episodes[100]?.lastOutcome).toBe('skipped:orphan-unresolved');
    expect(h.state.breaker.consecutiveDeadlineKills ?? 0).toBe(0);
    expect(h.attentionLines.length).toBe(1);
    expect(h.attentionLines[0]).toContain(ORPHAN_UNRESOLVED_LINE);
  });

  it('the paused line is dropped once a later attempt runs', async () => {
    let outcome: MergeRunResult = { outcome: 'skipped:orphan-unresolved', confirmedMerged: false };
    const h = harness();
    h.deps.runner.run = async () => outcome;
    prime(h);
    const m = new GreenPrAutoMerger(h.deps, cfg);
    await m.tick();
    expect(h.state.attentionLines).toContain(ORPHAN_UNRESOLVED_LINE);
    outcome = { outcome: 'refused:red-checks', confirmedMerged: false };
    await m.tick();
    expect(h.state.attentionLines ?? []).not.toContain(ORPHAN_UNRESOLVED_LINE);
  });

  it('clearing the paused line RE-POSTS the aggregate (the operator stops seeing it)', async () => {
    let outcome: MergeRunResult = { outcome: 'skipped:orphan-unresolved', confirmedMerged: false };
    const h = harness();
    h.deps.runner.run = async () => outcome;
    prime(h);
    const m = new GreenPrAutoMerger(h.deps, cfg);
    await m.tick();
    expect(h.attentionLines.at(-1)).toContain(ORPHAN_UNRESOLVED_LINE);
    outcome = { outcome: 'refused:red-checks', confirmedMerged: false };
    await m.tick();
    expect(h.attentionLines.at(-1)).not.toContain(ORPHAN_UNRESOLVED_LINE);
  });

  it('a successful warm-up reap clears and re-posts the paused line', async () => {
    const h = harness();
    h.state.attentionLines = [ORPHAN_UNRESOLVED_LINE];
    h.deps.runner.reapOrphan = async () => ({ reaped: true, outcome: 'reaped-open' });
    await new GreenPrAutoMerger(h.deps, cfg).tick(); // warm-up tick
    expect(h.state.attentionLines).not.toContain(ORPHAN_UNRESOLVED_LINE);
    expect(h.attentionLines.at(-1)).not.toContain(ORPHAN_UNRESOLVED_LINE);
  });

  it('a presumed-foreign record (warm-up or start of run) is audited orphan-presumed-foreign', async () => {
    const h = harness({ runResult: { outcome: 'refused:red-checks', confirmedMerged: false, priorRecord: 'orphan-presumed-foreign' } });
    h.deps.runner.reapOrphan = async () => ({ reaped: true, outcome: 'orphan-presumed-foreign' });
    const m = new GreenPrAutoMerger(h.deps, cfg);
    await m.tick(); // warm-up
    expect(h.audits.filter(a => a.event === 'orphan-presumed-foreign').length).toBe(1);
    prime(h);
    await m.tick(); // acting tick — run() resolved a prior record
    expect(h.audits.filter(a => a.event === 'orphan-presumed-foreign').length).toBe(2);
  });

  it('a kept (incomplete) warm-up reap is audited orphan-reap-incomplete, not orphan-reaped', async () => {
    const h = harness();
    h.deps.runner.reapOrphan = async () => ({ reaped: false, outcome: 'orphan-reap-incomplete' });
    await new GreenPrAutoMerger(h.deps, cfg).tick(); // warm-up tick
    expect(h.audits.some(a => a.event === 'orphan-reap-incomplete')).toBe(true);
    expect(h.audits.some(a => a.event === 'orphan-reaped')).toBe(false);
  });
});

describe('GreenPrAutoMerger — boot invariant', () => {
  it('refuses to start when the timeout invariant is inverted (admin path)', () => {
    const h = harness();
    // The 25-min mergeTimeoutMs invariant is scoped to mergeStrategy:'admin'
    // (mergerunner-auto-arm-handoff §armTimeoutMs). On the admin path:
    // busySkip 2 × tick 600000 = 1.2M < mergeTimeout 1.5M + grace 60k → inverted.
    const m = new GreenPrAutoMerger(h.deps, { ...cfg, mergeStrategy: 'admin', busySkipBreakerThreshold: 2 });
    expect(m.invariantOk).toBe(false);
    m.start();
    expect(h.audits.some(a => a.event === 'boot-refused-invariant')).toBe(true);
  });

  it('the auto path checks the invariant against the SHORT armTimeoutMs, so the same combo is fine', () => {
    const h = harness();
    // Same busySkip 2 × tick 600000 = 1.2M, but the auto path needs only
    // armTimeoutMs(60k) + grace(60k) = 120k — well under budget → not inverted.
    const m = new GreenPrAutoMerger(h.deps, { ...cfg, busySkipBreakerThreshold: 2 });
    expect(m.invariantOk).toBe(true);
  });

  it('makes an empty expected GitHub login a loud configuration refusal', () => {
    const h = harness();
    const m = new GreenPrAutoMerger(h.deps, { ...cfg, expectedGhLogin: '' });
    expect(m.configurationView()).toMatchObject({
      ok: false,
      identityConfigured: false,
      agentNamespace: 'echo',
    });
    m.start();
    expect(h.audits.some((a) => a.event === 'boot-refused-configuration')).toBe(true);
  });
});

describe('GreenPrAutoMerger — guard posture runtime', () => {
  it('reads not-running and no tick before start; running with a tick time after a tick', async () => {
    let t = 5_000;
    const h = harness({ prs: [], now: () => t });
    h.state.lastActingEpoch = 1;
    const m = new GreenPrAutoMerger(h.deps, cfg);
    expect(m.guardStatus()).toEqual({ enabled: false, dryRun: false });
    m.start();
    try {
      t = 9_000;
      await m.tick();
      expect(m.guardStatus()).toEqual({ enabled: true, dryRun: false, lastTickAt: 9_000 });
    } finally {
      m.stop();
    }
    expect(m.guardStatus().enabled).toBe(false);
  });

  it('falls back to the persisted lastTickAt before the first in-process tick', () => {
    const h = harness({ prs: [] });
    h.state.lastTickAt = 1234;
    expect(new GreenPrAutoMerger(h.deps, { ...cfg, dryRun: true }).guardStatus()).toEqual({ enabled: false, dryRun: true, lastTickAt: 1234 });
  });

  it('a config without expectedGhLogin is refused as exactly one configuration issue (the boot path reads it as unarmed)', () => {
    const h = harness({ prs: [] });
    const m = new GreenPrAutoMerger(h.deps, { ...cfg, expectedGhLogin: '' });
    expect(m.configurationOk).toBe(false);
    expect(m.configurationIssues).toEqual(['expectedGhLogin is empty']);
  });
});
