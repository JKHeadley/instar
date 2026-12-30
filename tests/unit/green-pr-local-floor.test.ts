/**
 * Tier-1 tests for the green-PR watcher's local floor
 * (docs/specs/local-verify-merge-authority.md §2 "Who starts a verify", §3,
 * Rollback): record-based candidacy instead of the Actions rollup, `sync`
 * merges regardless of mergeStrategy, the one-time actions→local disarm, and
 * verify requests (5-minute head stability, oldest-ready first, none while
 * `main` is not healthy). Both sides of every rule.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  GreenPrAutoMerger,
  freshState,
  VERIFY_HEAD_STABLE_MS,
  AUTO_VERIFY_REQUESTS_PER_PASS,
  VERIFY_CYCLE_MAX,
  nextVerifySlots,
  parseVerifyCycle,
  mainOnlyUnknown,
  type GreenPrAutoMergerDeps,
  type GreenPrState,
  type LocalVerifyHook,
  type MergeAttempt,
} from '../../src/monitoring/GreenPrAutoMerger.js';
import type { PrSummary } from '../../src/monitoring/greenPrLogic.js';
import { mapPr } from '../../src/monitoring/greenPrAutomergeWiring.js';

const pr = (over: Partial<PrSummary> = {}): PrSummary => ({
  number: 100, title: 'feat: x', labels: [], isDraft: false,
  headRefName: 'echo/feature', headRefOid: 'sha100', baseRefName: 'main', mergeable: 'MERGEABLE', statusRollup: 'SUCCESS', ...over,
});

interface H {
  deps: GreenPrAutoMergerDeps;
  state: GreenPrState;
  audits: Record<string, unknown>[];
  runCalls: MergeAttempt[];
  disarmCalls: number[];
  clock: { t: number };
}

function harness(prs: PrSummary[], policy: { reviewsRequired: boolean; lastPushApprovalRequired: boolean } | 'throw' | 'absent' = { reviewsRequired: false, lastPushApprovalRequired: false }): H {
  const state = freshState();
  state.lastActingEpoch = 1; // past warm-up
  const audits: Record<string, unknown>[] = [];
  const runCalls: MergeAttempt[] = [];
  const disarmCalls: number[] = [];
  const clock = { t: 10_000_000 };
  const deps: GreenPrAutoMergerDeps = {
    holdsLease: () => true,
    leaseEpoch: () => 1,
    listOpenPrs: async () => prs,
    readMainHead: async () => 'a'.repeat(40),
    ...(policy === 'absent' ? {} : { rulesetReviewPolicy: async () => { if (policy === 'throw') throw new Error('ruleset unreadable'); return policy; } }),
    codeOwnedPaths: async () => ({ touches: false, files: [], unverifiable: false }),
    refetchPr: async (n) => {
      const p = prs.find((x) => x.number === n)!;
      return { title: p.title, labels: p.labels, isDraft: p.isDraft, headRefOid: p.headRefOid, state: 'OPEN' };
    },
    disarmArmedEpisodes: async (n) => { disarmCalls.push(n); return true; },
    resolveGhLogin: async () => 'echo-bot',
    holdEligible: async () => ({ ok: true }),
    applyHoldMarker: async () => true,
    runner: {
      probeContract: async () => ({ ok: true, version: 2 }),
      run: async (a) => { runCalls.push(a); return { outcome: 'merged', confirmedMerged: true }; },
      reapOrphan: async () => ({ reaped: false }),
    },
    latches: { isMergeAllowed: () => ({ allowed: true, reason: 'allowed', activeLatchIds: {} }) },
    postAttentionAggregate: async () => {},
    audit: (e) => audits.push(e),
    loadState: () => state,
    saveState: () => {},
    now: () => clock.t,
  };
  return { deps, state, audits, runCalls, disarmCalls, clock };
}

function hook(over: Partial<{ floor: 'local' | 'actions' | null; health: 'healthy' | 'main-suspect' | 'main-red' | null; records: Set<string>; throwFloor: boolean }> = {}) {
  const requested: number[] = [];
  const lv: LocalVerifyHook = {
    effectiveFloor: () => { if (over.throwFloor) throw new Error('boom'); return over.floor === undefined ? 'local' : over.floor; },
    mainHealth: () => (over.health === undefined ? 'healthy' : over.health),
    hasRecord: (p, h, b) => (over.records ?? new Set()).has(`${p}:${h}:${b}`),
    requestVerify: async (p) => { requested.push(p); return { ok: true, status: 'queued' }; },
  };
  return { lv, requested };
}

const cfg = { agentNamespace: 'echo', repo: 'JKHeadley/instar', enabled: true, expectedGhLogin: 'echo-bot', mergeStrategy: 'auto' as const };

describe('local floor — a flagged record without an independent review (directive 2026-10-22)', () => {
  it('refused:needs-independent-review is terminal for the head: no ladder, no attention item, no re-spawn until the head moves', async () => {
    const prs = [pr()];
    const h = harness(prs);
    const lines: string[][] = [];
    h.deps.postAttentionAggregate = async (l) => { lines.push(l); };
    h.deps.runner.run = async (a) => { h.runCalls.push(a); return { outcome: 'refused:needs-independent-review' } as never; };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['100:sha100:main', '100:sha101:main']) }).lv);
    await w.tick();
    expect(h.runCalls).toHaveLength(1);
    expect(h.state.episodes[100]).toMatchObject({ lastOutcome: 'refused:needs-independent-review', headRefOid: 'sha100', attempts: 0 });
    expect(h.audits.some((a) => a.event === 'needs-independent-review')).toBe(true);
    expect(lines.flat().some((l) => /approv|operator|review/i.test(l))).toBe(false);
    h.clock.t += 60 * 60_000;
    await w.tick();
    expect(h.runCalls).toHaveLength(1); // same head: not attempted again
    // The trace is committed: a new head (with its own record) is attempted.
    prs[0] = pr({ headRefOid: 'sha101' });
    h.deps.runner.run = async (a) => { h.runCalls.push(a); return { outcome: 'merged', confirmedMerged: true }; };
    h.clock.t += 60 * 60_000;
    await w.tick();
    expect(h.runCalls).toHaveLength(2);
    expect(h.runCalls[1]).toMatchObject({ pr: 100 });
  });
});

describe('local floor — candidacy and merge strategy', () => {
  it('merges a PR with a record even while its Actions rollup is PENDING, with strategy sync', async () => {
    const h = harness([pr({ statusRollup: 'PENDING' })]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['100:sha100:main']) }).lv);
    const r = await w.tick();
    expect(r.acted).toBe(true);
    expect(h.runCalls[0]).toMatchObject({ pr: 100, strategy: 'sync' });
  });

  it('does not merge a SUCCESS-rollup PR without a record under local', async () => {
    const h = harness([pr()]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set() }).lv);
    expect((await w.tick()).acted).toBe(false);
    expect(h.runCalls).toHaveLength(0);
  });

  it('a record for a different head or base does not count', async () => {
    const h = harness([pr()]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['100:oldsha:main', '100:sha100:dev']) }).lv);
    expect((await w.tick()).acted).toBe(false);
  });

  it('actions floor keeps today: rollup-gated, no strategy override', async () => {
    const h = harness([pr()]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ floor: 'actions' }).lv);
    expect((await w.tick()).acted).toBe(true);
    expect(h.runCalls[0].strategy).toBeUndefined();
  });

  it('an unreadable or null floor reads as actions (no local candidacy)', async () => {
    for (const lv of [hook({ floor: null, records: new Set(['100:sha100:main']) }).lv, hook({ throwFloor: true, records: new Set(['100:sha100:main']) }).lv]) {
      const h = harness([pr({ statusRollup: 'PENDING' })]);
      const w = new GreenPrAutoMerger(h.deps, cfg);
      w.attachLocalVerify(lv);
      expect(w.currentFloor()).toBe('actions');
      expect((await w.tick()).acted).toBe(false);
    }
  });

  it('no hook attached → actions floor', () => {
    const h = harness([pr()]);
    expect(new GreenPrAutoMerger(h.deps, cfg).currentFloor()).toBe('actions');
  });

  it('the namespace filter stays under local', async () => {
    const h = harness([pr({ headRefName: 'dawn/x' })]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['100:sha100:main']) }).lv);
    expect((await w.tick()).acted).toBe(false);
  });
});

describe('local floor — actions→local disarm (Rollback)', () => {
  const armed = (h: H) => { h.state.episodes[7] = { pr: 7, headRefOid: 's7', attempts: 1, rearmEpisodes: 0, state: 'active', armedAt: 1, armedHead: 's7' } as never; };

  it('disarms armed episodes exactly once on actions→local', async () => {
    const h = harness([]);
    armed(h);
    h.state.lastFloor = 'actions';
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook().lv);
    await w.tick();
    expect(h.disarmCalls).toEqual([7]);
    expect(h.state.lastFloor).toBe('local');
    armed(h); // even if something re-armed, local→local does not disarm again
    await w.tick();
    expect(h.disarmCalls).toEqual([7]);
  });

  it('postStatuses false (local-verify dry-run): logs would-disarm once, disarms nothing, and disarms for real once posting is live', async () => {
    const h = harness([]);
    armed(h);
    h.state.lastFloor = 'actions';
    const w = new GreenPrAutoMerger(h.deps, cfg);
    let posting = false;
    w.attachLocalVerify({ ...hook().lv, postStatuses: () => posting });
    await w.tick();
    await w.tick();
    expect(h.disarmCalls).toEqual([]);
    expect(h.audits.filter((a) => a.event === 'would-disarm')).toHaveLength(1);
    expect(h.state.lastFloor).toBe('actions');
    posting = true;
    await w.tick();
    expect(h.disarmCalls).toEqual([7]);
  });

  it('a never-observed floor counts as actions (first local tick disarms)', async () => {
    const h = harness([]);
    armed(h);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook().lv);
    await w.tick();
    expect(h.disarmCalls).toEqual([7]);
  });

  it('local→actions does not disarm', async () => {
    const h = harness([]);
    armed(h);
    h.state.lastFloor = 'local';
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ floor: 'actions' }).lv);
    await w.tick();
    expect(h.disarmCalls).toEqual([]);
    expect(h.state.lastFloor).toBe('actions');
  });
});

describe('verify requests (§2 "Who starts a verify")', () => {
  it('requests only after the head is unchanged for 5 minutes', async () => {
    const h = harness([pr()]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    w.attachLocalVerify(k.lv);
    await w.tick();
    expect(k.requested).toEqual([]);
    h.clock.t += VERIFY_HEAD_STABLE_MS - 1;
    await w.tick();
    expect(k.requested).toEqual([]);
    h.clock.t += 1;
    await w.tick();
    expect(k.requested).toEqual([100]);
  });

  it('a moved head restarts the 5-minute clock', async () => {
    const prs = [pr()];
    const h = harness(prs);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    w.attachLocalVerify(k.lv);
    await w.tick();
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    prs[0] = pr({ headRefOid: 'sha101' });
    await w.tick();
    expect(k.requested).toEqual([]);
  });

  it('orders oldest-ready first, tiebreak by PR number', async () => {
    const prs = [pr({ number: 300, headRefOid: 'a' }), pr({ number: 200, headRefOid: 'b' })];
    const h = harness(prs);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    w.attachLocalVerify(k.lv);
    await w.tick(); // both first seen now
    h.clock.t += 60_000;
    prs.push(pr({ number: 50, headRefOid: 'c' })); // seen later
    await w.tick();
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    await w.tick();
    expect(k.requested.slice(0, 3)).toEqual([200, 300, 50]);
  });

  it('none while main is not healthy (suspect, red, unreadable)', async () => {
    for (const health of ['main-suspect', 'main-red', null] as const) {
      const h = harness([pr()]);
      const w = new GreenPrAutoMerger(h.deps, cfg);
      const k = hook({ health });
      w.attachLocalVerify(k.lv);
      await w.tick();
      h.clock.t += VERIFY_HEAD_STABLE_MS;
      await w.tick();
      expect(k.requested).toEqual([]);
    }
  });

  it('skips PRs that already have a record, are held, draft, conflicting or out of namespace', async () => {
    const prs = [
      pr({ number: 1, headRefOid: 'r' }),
      pr({ number: 2, labels: ['hold'] }),
      pr({ number: 3, isDraft: true }),
      pr({ number: 4, mergeable: 'CONFLICTING' }),
      pr({ number: 5, headRefName: 'dawn/x' }),
      pr({ number: 6, headRefOid: 'want' }),
    ];
    const h = harness(prs);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook({ floor: 'actions', records: new Set(['1:r:main']) });
    w.attachLocalVerify(k.lv);
    await w.tick();
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    await w.tick();
    expect(k.requested).toEqual([6]);
  });

  it('requests under the actions floor and in dryRun, but not on warm-up or without a hook', async () => {
    const h = harness([pr({ statusRollup: 'PENDING' })]);
    const w = new GreenPrAutoMerger(h.deps, { ...cfg, dryRun: true });
    const k = hook({ floor: 'actions' });
    w.attachLocalVerify(k.lv);
    await w.tick();
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    h.state.lastActingEpoch = 0; // next tick is a warm-up
    await w.tick();
    expect(k.requested).toEqual([]);
    await w.tick();
    expect(k.requested).toEqual([100]);
  });

  it('a failing request is caught and audited', async () => {
    const h = harness([pr()]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    k.lv.requestVerify = async () => { throw new Error('queue down'); };
    w.attachLocalVerify(k.lv);
    await w.tick();
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    await expect(w.tick()).resolves.toBeDefined();
    expect(h.audits.some((a) => a.event === 'verify-request-failed')).toBe(true);
  });
});

describe('a new leader asks for a test by itself (28 Dec 2026: the Mini led and never asked)', () => {
  const unknown = { state: 'main-suspect', redHead: null, reason: 'boot-unknown' };

  it('a suspect main asks only when no red head is named and its state has been read', async () => {
    const asked = async (health: 'healthy' | 'main-suspect' | 'main-red' | null, mainState?: LocalVerifyHook['mainState'], over: Partial<PrSummary> = {}) => {
      const h = harness([pr(over)]);
      const w = new GreenPrAutoMerger(h.deps, cfg);
      const k = hook({ health });
      const calls: unknown[][] = [];
      k.lv.mainState = mainState;
      k.lv.requestVerify = async (...a) => { calls.push(a); return { ok: true, status: 'queued' }; };
      w.attachLocalVerify(k.lv);
      await w.tick();
      h.clock.t += VERIFY_HEAD_STABLE_MS;
      await w.tick();
      return calls;
    };
    const withHead = [[100, { head: 'sha100', base: 'main' }]];
    for (const reason of ['boot-unknown', 'watermark-other-machine', 'lease-foreign', 'lease-epoch-gap', 'unverified-too-long']) {
      expect(await asked('main-suspect', () => ({ ...unknown, reason })), reason).toEqual(withHead);
    }
    expect(await asked('main-suspect', () => ({ ...unknown, reason: 'not-loaded' }))).toEqual([]);
    expect(await asked('main-suspect', () => ({ ...unknown, redHead: 'f'.repeat(40) }))).toEqual([]);
    expect(await asked('main-suspect', () => { throw new Error('unreadable'); })).toEqual([]);
    expect(await asked('main-red', () => ({ state: 'main-red', redHead: 'f'.repeat(40), reason: 'rerun-failed' }))).toEqual([]);
    expect(await asked(null, () => unknown)).toEqual([]);
    expect(await asked('healthy', () => ({ state: 'healthy', redHead: null, reason: 'green' }))).toEqual([[100]]);
    expect(mainOnlyUnknown({ state: 'main-red', redHead: null, reason: 'boot-unknown' })).toBe(false);
    // Red under the leader before: not tested again only because this machine has no record of it.
    const red = { failingChecks: [{ name: 'instar/local-verify', completedAt: 1 }] };
    expect(await asked('main-suspect', () => unknown, red)).toEqual([]);
    expect(await asked('main-suspect', () => unknown, { failingChecks: [{ name: 'unit', completedAt: 1 }] })).toEqual(withHead);
  });

  it('a head that failed under the leader before is not asked for again (30 Dec 2026: #5709 and #5711 ran twice)', async () => {
    const on = async (answer: ((head: string) => Promise<boolean | null>) | undefined, prs = [pr()], health: 'healthy' | 'main-suspect' = 'main-suspect') => {
      const h = harness(prs);
      const reads: string[] = [];
      if (answer) h.deps.verifyFailedBefore = async (head) => { reads.push(head); return answer(head); };
      const w = new GreenPrAutoMerger(h.deps, cfg);
      const over = { health };
      const k = hook(over);
      k.lv.mainState = () => ({ ...unknown, state: over.health });
      w.attachLocalVerify(k.lv);
      await w.tick();
      h.clock.t += VERIFY_HEAD_STABLE_MS;
      await w.tick();
      return { h, w, k, reads, over };
    };
    // Success, an error, no answer: the wiring says false or null, and the test is asked for as before.
    for (const answer of [undefined, async () => false, async () => null, async () => { throw new Error('HTTP 502'); }]) {
      expect((await on(answer)).k.requested).toEqual([100]);
    }
    const x = await on(async (head) => head === 'sha100');
    await x.w.tick();
    expect(x.k.requested).toEqual([]);
    expect(x.reads).toEqual(['sha100']); // one read for three rounds
    expect(x.h.audits.filter((a) => a.event === 'verify-not-requested')).toEqual([
      expect.objectContaining({ reason: 'failed-under-the-leader-before', pr: 100, head: 'sha100' }),
    ]);
    // The leader's own check of main comes back green: that alone is no reason to test the old red again.
    x.over.health = 'healthy';
    await x.w.tick();
    expect(x.k.requested).toEqual([]);
    // A new lead reads again.
    x.over.health = 'main-suspect'; x.h.deps.leaseEpoch = () => 2; x.h.state.lastActingEpoch = 2;
    await x.w.tick();
    expect(x.reads).toEqual(['sha100', 'sha100']);
    // A machine with its own green main reads nothing.
    const own = await on(async () => true, [pr()], 'healthy');
    expect([own.reads, own.k.requested]).toEqual([[], [100]]);
    // Failed heads give their places away in the same round, and a new head of the same change is asked for.
    const many = [1, 2, 3, 4, 5].map((n) => pr({ number: n, headRefOid: `h${n}` }));
    const y = await on(async (head) => ['h1', 'h2', 'h3'].includes(head), many);
    expect(y.k.requested).toEqual([4, 5]);
    many[0] = pr({ number: 1, headRefOid: 'h1-new' });
    await y.w.tick();
    y.h.clock.t += VERIFY_HEAD_STABLE_MS;
    await y.w.tick();
    expect(y.k.requested).toContain(1);
    expect(y.k.requested).not.toContain(2);
  });

  /** A machine that has just started: the clock runs, and nobody calls tick() by hand. */
  async function started(over: Partial<PrSummary>, run: (x: { h: H; w: GreenPrAutoMerger; k: ReturnType<typeof hook>; prs: PrSummary[]; ticks: () => number }) => Promise<void>, prep?: (h: H) => void) {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 28, 14, 54, 35) });
    const prs = [pr(over)];
    const h = harness(prs);
    h.state.lastActingEpoch = 0;
    h.deps.now = () => Date.now();
    prep?.(h);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook({ health: 'main-suspect' });
    k.lv.mainState = () => unknown;
    const spy = vi.spyOn(w, 'tick');
    try {
      w.start();
      w.attachLocalVerify(k.lv);
      await run({ h, w, k, prs, ticks: () => spy.mock.calls.length });
    } finally { w.stop(); vi.useRealTimers(); }
  }
  const ago = (min: number) => new Date(Date.UTC(2026, 11, 28, 14, 54, 35) - min * 60_000).toISOString();
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  it('looks after 30 seconds, asks once a minute later, and leaves the rest to the interval', () => started({ updatedAt: ago(10) }, async ({ h, k, ticks }) => {
    await pass(29_999);
    expect(ticks()).toBe(0);
    await pass(1);
    expect(h.audits.some((a) => a.event === 'tick-warm-up')).toBe(true);
    expect(k.requested).toEqual([]);
    await pass(60_000);
    expect(k.requested).toEqual([100]);
    await pass(500_000);
    expect(ticks()).toBe(2);
  }));

  it('a head changed three minutes ago is asked for when it is five minutes old', () => started({ updatedAt: ago(3) }, async ({ k }) => {
    await pass(119_999);
    expect(k.requested).toEqual([]);
    await pass(1);
    expect(k.requested).toEqual([100]);
  }));

  it.each([['missing', undefined], ['unreadable', 'soon'], ['in the future', ago(-60)]])('a time that is %s counts from the first acting look', (_n, updatedAt) => started({ updatedAt }, async ({ k }) => {
    await pass(90_000 + VERIFY_HEAD_STABLE_MS - 1);
    expect(k.requested).toEqual([]);
    await pass(1);
    expect(k.requested).toEqual([100]);
  }));

  it('a head that moved since this machine last led counts from now, even with an old time beside it', () => started({ updatedAt: ago(10) }, async ({ k }) => {
    await pass(90_000 + VERIFY_HEAD_STABLE_MS - 1);
    expect(k.requested).toEqual([]);
  }, (h) => { h.state.headSeen = { 100: { head: 'before', firstSeenAt: 1 } }; }));

  it('a standby asks for nothing, nor does a leader that loses the lead while it looks', async () => {
    await started({ updatedAt: ago(10) }, async ({ k }) => { await pass(590_000); expect(k.requested).toEqual([]); }, (h) => { h.deps.holdsLease = () => false; });
    await started({ updatedAt: ago(10) }, async ({ h, k }) => {
      await pass(30_000);
      let lead = true;
      h.deps.holdsLease = () => lead;
      h.deps.rulesetReviewPolicy = async () => { lead = false; return { reviewsRequired: false, lastPushApprovalRequired: false }; };
      await pass(60_000);
      expect(lead).toBe(false);
      expect(k.requested).toEqual([]);
    });
  });

  it('looks again a minute later when a landing is just under way', () => started({ updatedAt: ago(10) }, async ({ h, w, k, ticks }) => {
    await pass(30_000);
    const attempt = w as unknown as { inFlight: boolean };
    attempt.inFlight = true;
    await pass(240_000);
    expect(k.requested).toEqual([]);
    // No round meanwhile: each one would count toward the breaker that pauses every landing.
    expect(ticks()).toBe(1);
    expect(h.audits.some((a) => a.event === 'tick-skipped-busy')).toBe(false);
    attempt.inFlight = false;
    await pass(60_000);
    expect(k.requested).toEqual([100]);
  }));

  it('waits while the floor is not read yet, and does nothing early without the test service', async () => {
    await started({ updatedAt: ago(10) }, async ({ k, ticks }) => {
      k.lv.effectiveFloor = () => null;
      await pass(90_000);
      expect(ticks()).toBe(0);
      k.lv.effectiveFloor = () => 'local';
      await pass(120_000);
      expect(k.requested).toEqual([100]);
    });
    await started({ updatedAt: ago(10) }, async ({ w, ticks }) => {
      w.stop();
      w.attachLocalVerify(null);
      w.start();
      await pass(599_999);
      expect(ticks()).toBe(0);
    });
  });
});

describe('mapPr carries baseRefName', () => {
  it('maps the base branch when present and omits it when absent', () => {
    expect(mapPr({ number: 1, headRefName: 'echo/x', headRefOid: 's', baseRefName: 'main' }).baseRefName).toBe('main');
    expect(mapPr({ number: 1, headRefName: 'echo/x', headRefOid: 's' }).baseRefName).toBeUndefined();
  });
});

describe('verify requests — review precheck and ready ordering', () => {
  const required = { reviewsRequired: false, lastPushApprovalRequired: true };

  it('a review-required PR that is not APPROVED gets no verify; once APPROVED it does', async () => {
    const prs = [pr({ reviewDecision: 'REVIEW_REQUIRED' })];
    const h = harness(prs, required);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    w.attachLocalVerify(k.lv);
    await w.tick();
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    await w.tick();
    expect(k.requested).toEqual([]);
    prs[0] = pr({ reviewDecision: 'APPROVED' });
    await w.tick();
    expect(k.requested).toEqual([100]);
  });

  it('an unreadable or unwired review policy requests nothing', async () => {
    for (const policy of ['throw', 'absent'] as const) {
      const h = harness([pr()], policy);
      const w = new GreenPrAutoMerger(h.deps, cfg);
      const k = hook();
      w.attachLocalVerify(k.lv);
      await w.tick();
      h.clock.t += VERIFY_HEAD_STABLE_MS;
      await w.tick();
      expect(k.requested).toEqual([]);
    }
  });

  it('no review required: ready = PR open time (oldest opened first, regardless of number)', async () => {
    const prs = [
      pr({ number: 10, headRefOid: 'x', createdAt: '2026-10-20T00:00:00Z' }),
      pr({ number: 20, headRefOid: 'y', createdAt: '2026-10-01T00:00:00Z' }),
    ];
    const h = harness(prs);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    w.attachLocalVerify(k.lv);
    await w.tick();
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    await w.tick();
    expect(k.requested).toEqual([20, 10]);
  });

  it('review required: ready = when the precheck started passing, not open time', async () => {
    const prs = [
      pr({ number: 10, headRefOid: 'x', createdAt: '2026-10-01T00:00:00Z', reviewDecision: 'REVIEW_REQUIRED' }),
      pr({ number: 20, headRefOid: 'y', createdAt: '2026-10-20T00:00:00Z', reviewDecision: 'APPROVED' }),
    ];
    const h = harness(prs, required);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    w.attachLocalVerify(k.lv);
    await w.tick();                       // #20 ready now
    h.clock.t += 60_000;
    prs[0] = { ...prs[0], reviewDecision: 'APPROVED' };
    await w.tick();                       // #10 ready a minute later
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    await w.tick();
    expect(k.requested.slice(0, 2)).toEqual([20, 10]);
  });

  it('losing the approval resets the ready time', async () => {
    const prs = [pr({ reviewDecision: 'APPROVED' })];
    const h = harness(prs, required);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ health: 'main-red' }).lv);
    await w.tick();
    expect(h.state.reviewReadySince).toBeUndefined(); // unhealthy main: nothing evaluated
    w.attachLocalVerify(hook().lv);
    await w.tick();
    const first = h.state.reviewReadySince?.[100];
    expect(first).toBe(h.clock.t);
    prs[0] = pr({ reviewDecision: 'CHANGES_REQUESTED' });
    h.clock.t += 1000;
    await w.tick();
    expect(h.state.reviewReadySince?.[100]).toBeUndefined();
    prs[0] = pr({ reviewDecision: 'APPROVED' });
    await w.tick();
    expect(h.state.reviewReadySince?.[100]).toBe(h.clock.t);
  });

  it('maps reviewDecision and createdAt from the list projection', () => {
    const m = mapPr({ number: 1, headRefName: 'echo/a', headRefOid: 's', reviewDecision: 'APPROVED', createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-02T00:00:00Z' });
    expect(m.updatedAt).toBe('2026-10-02T00:00:00Z');
    expect(m.reviewDecision).toBe('APPROVED');
    expect(m.createdAt).toBe('2026-10-01T00:00:00Z');
  });
});

describe('boot timeout invariant accounts for sync under a configured local floor', () => {
  // budget = busySkip(3) × tick(600s) = 1_800_000; sync needs mergeTimeoutMs + grace.
  const base = { ...cfg, busySkipBreakerThreshold: 3, tickIntervalMs: 600_000, armTimeoutMs: 60_000, mergeKillGraceMs: 60_000 };

  it('auto + actions floor: only the 60s arm must fit (a 30-min mergeTimeoutMs is fine)', () => {
    const w = new GreenPrAutoMerger(harness([]).deps, { ...base, mergeTimeoutMs: 1_800_000, floor: 'actions' });
    expect(w.invariantOk).toBe(true);
  });

  it('auto + local floor: the same config is flagged, because merges run sync at mergeTimeoutMs', () => {
    const w = new GreenPrAutoMerger(harness([]).deps, { ...base, mergeTimeoutMs: 1_800_000, floor: 'local' });
    expect(w.invariantOk).toBe(false);
    expect(w.invariantReason).toMatch(/mergeTimeoutMs\(1800000\)/);
  });

  it('auto + local floor with the default 25-min deadline passes', () => {
    const w = new GreenPrAutoMerger(harness([]).deps, { ...base, mergeTimeoutMs: 1_500_000, floor: 'local' });
    expect(w.invariantOk).toBe(true);
  });
});

describe('local floor — protected paths are judged by the record, not the watcher', () => {
  it('a protected-path PR with a record is attempted without the watcher reading any review (safe-merge decides)', async () => {
    const h = harness([pr()]);
    let reads = 0;
    h.deps.codeOwnedPaths = async () => ({ touches: false, files: [], protectedFiles: ['scripts/safe-merge.mjs'], unverifiable: false });
    h.deps.independentReviewAtHead = async () => { reads++; return { ok: false, unverifiable: false }; };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['100:sha100:main']) }).lv);
    expect((await w.tick()).acted).toBe(true);
    expect(reads).toBe(0);
  });
});

describe('merge line hand-off (CMT-980): tick({ handoff })', () => {
  const two = () => [pr({ number: 100, headRefOid: 'sha100' }), pr({ number: 200, headRefOid: 'sha200', headRefName: 'echo/two' })];
  const both = new Set(['100:sha100:main', '200:sha200:main']);

  it('reads an exact verified handoff outside the oldest authored listing without bypassing ordinary gates', async () => {
    const target = pr({ number: 3714, headRefOid: 'sha3714', headRefName: 'fix/busy-followup', authorLogin: 'echo-bot', isCrossRepository: false });
    const h = harness([]);
    const lookups: number[] = [];
    Object.assign(h.deps, { refetchHandoffPr: async (n: number) => { lookups.push(n); return target; } });
    h.deps.listOpenPrs = async () => { throw new Error('discovery must not be called for exact handoff'); };
    h.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid, state: 'OPEN' });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['3714:sha3714:main']) }).lv);
    expect(await w.tick({ handoff: { pr: 3714, head: 'sha3714' } })).toEqual({ acted: true, reason: 'merged' });
    expect(lookups).toEqual([3714]);
    expect(h.runCalls).toEqual([expect.objectContaining({ pr: 3714, headRefOid: 'sha3714', strategy: 'sync' })]);
  });

  it('uses live main rather than stale PR base metadata and refuses moved base or unhealthy main', async () => {
    const expectedBaseSha = 'a'.repeat(40);
    const target = pr({ number: 3715, headRefOid: 'sha3715', headRefName: 'echo/stacked-followup',
      baseRefName: 'main', baseRefOid: 'c'.repeat(40), authorLogin: 'echo-bot', isCrossRepository: false });
    const h = harness([]);
    h.deps.refetchHandoffPr = async () => target;
    h.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid,
      baseRefName: 'main', baseRefOid: expectedBaseSha, state: 'OPEN' });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['3715:sha3715:main']) }).lv);
    expect(await w.tick({ handoff: { pr: 3715, head: 'sha3715', expectedBaseSha } })).toEqual({ acted: true, reason: 'merged' });
    expect(h.runCalls[0]).toMatchObject({ expectedBaseSha });

    const moved = harness([]);
    moved.deps.refetchHandoffPr = async () => target;
    moved.deps.readMainHead = async () => 'b'.repeat(40);
    moved.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid,
      baseRefName: 'main', baseRefOid: 'b'.repeat(40), state: 'OPEN' });
    const movedWatcher = new GreenPrAutoMerger(moved.deps, cfg);
    movedWatcher.attachLocalVerify(hook({ records: new Set(['3715:sha3715:main']) }).lv);
    expect(await movedWatcher.tick({ handoff: { pr: 3715, head: 'sha3715', expectedBaseSha } })).toEqual({ acted: false, reason: 'stacked-base-moved' });
    expect(moved.runCalls).toHaveLength(0);

    const red = harness([]);
    red.deps.refetchHandoffPr = async () => target;
    red.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid,
      baseRefName: 'main', baseRefOid: 'c'.repeat(40), state: 'OPEN' });
    const redWatcher = new GreenPrAutoMerger(red.deps, cfg);
    redWatcher.attachLocalVerify(hook({ records: new Set(['3715:sha3715:main']), health: 'main-red' }).lv);
    expect(await redWatcher.tick({ handoff: { pr: 3715, head: 'sha3715', expectedBaseSha } })).toEqual({ acted: false, reason: 'main-not-healthy' });
    expect(red.runCalls).toHaveLength(0);
  });

  describe('one rule for both landing routes on an unhealthy main (2026-12-26, #5344)', () => {
    const expectedBaseSha = 'a'.repeat(40);
    const head = 'd'.repeat(40);
    const target = pr({ number: 3720, headRefOid: head, baseRefName: 'main', baseRefOid: 'c'.repeat(40), authorLogin: 'echo-bot', isCrossRepository: false });
    const routes = ['hand-off', 'tick'] as const;
    const run = async (route: (typeof routes)[number], over: Partial<LocalVerifyHook>, change: (h: H) => void = () => {}) => {
      const h = harness([target]);
      h.deps.refetchHandoffPr = async () => target;
      h.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid,
        baseRefName: 'main', baseRefOid: 'c'.repeat(40), state: 'OPEN' });
      change(h);
      const w = new GreenPrAutoMerger(h.deps, cfg);
      w.attachLocalVerify({ ...hook({ records: new Set([`3720:${head}:main`]), health: 'main-red' }).lv, ...over });
      const answer = await w.tick(route === 'tick' ? {} : { handoff: { pr: 3720, head, expectedBaseSha, proof: 'current-base' } });
      return { answer, runs: h.runCalls.length, events: h.audits.map((a) => a.event) };
    };
    // The hand-off answers with the reason; the regular round answers only acted or skipped and logs the reason.
    const landed = (route: (typeof routes)[number]) => ({ answer: { acted: true, reason: route === 'tick' ? 'acted' : 'merged' }, runs: 1 });
    const nothing = (route: (typeof routes)[number], reason: string, event: string) => ({ answer: { acted: false, reason: route === 'tick' ? 'skipped' : reason }, runs: 0,
      events: expect.arrayContaining([route === 'hand-off' && reason === 'main-not-healthy' ? 'stacked-handoff-refused' : event]) });

    it.each(routes)('%s: a repair tested on the live red main lands; a change tested on an older main starts nothing', async (route) => {
      const asked: unknown[][] = [];
      expect(await run(route, { admittedOnUnhealthyMain: (...a) => { asked.push(a); return true; } })).toMatchObject(landed(route));
      expect(asked[0]).toEqual([3720, head, 'main']);
      expect(await run(route, { admittedOnUnhealthyMain: () => false })).toMatchObject(nothing(route, 'main-not-healthy', 'skipped:main-not-healthy'));
    });

    it.each(routes)('%s: a hold in the queue stops it, on a red and on a healthy main', async (route) => {
      for (const health of ['main-red', 'healthy'] as const) {
        const held = await run(route, { mainHealth: () => health, admittedOnUnhealthyMain: () => true, isHeldByOperator: (n) => n === 3720 });
        expect(held).toMatchObject(nothing(route, 'skipped:operator-held', 'skipped:operator-held'));
      }
    });

    it.each(routes)('%s: a lease lost, or taken again at another epoch, during the last pull request read starts nothing', async (route) => {
      for (const lose of [(h: H) => { h.deps.holdsLease = () => false; }, (h: H) => { h.deps.leaseEpoch = () => 2; }]) {
        const lost = await run(route, { mainHealth: () => 'healthy' }, (h) => {
          const read = h.deps.refetchPr;
          h.deps.refetchPr = async (n) => { const row = await read(n); lose(h); return row; };
        });
        expect(lost).toMatchObject(nothing(route, 'not-lease-holder', 'skipped:lease-lost-before-merge'));
      }
    });
  });

  it('refuses when live main moves after the admission read but before the act-time read', async () => {
    const expectedBaseSha = 'a'.repeat(40);
    const target = pr({ number: 3716, headRefOid: 'sha3716', baseRefName: 'main', baseRefOid: 'c'.repeat(40),
      authorLogin: 'echo-bot', isCrossRepository: false });
    const h = harness([]);
    h.deps.refetchHandoffPr = async () => target;
    let reads = 0;
    h.deps.readMainHead = async () => ++reads === 1 ? expectedBaseSha : 'b'.repeat(40);
    h.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid,
      baseRefName: 'main', baseRefOid: target.baseRefOid, state: 'OPEN' });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['3716:sha3716:main']) }).lv);
    expect(await w.tick({ handoff: { pr: 3716, head: 'sha3716', expectedBaseSha } })).toEqual({ acted: false, reason: 'stacked-base-moved' });
    expect(reads).toBe(2);
    expect(h.runCalls).toHaveLength(0);
  });

  it.each([
    ['settled', 'MERGEABLE', 'sha3714', 2, 'merged'],
    ['still unknown', 'UNKNOWN', 'sha3714', 3, 'handoff-not-eligible:not-mergeable'],
    ['head moved', 'UNKNOWN', 'new', 2, 'handoff-not-eligible:head-moved'],
  ])('rechecks unknown exact mergeability when %s', async (_name, mergeable, headRefOid, reads, reason) => {
    const target = pr({ number: 3714, headRefOid: 'sha3714', headRefName: 'fix/busy-followup',
      authorLogin: 'echo-bot', isCrossRepository: false, mergeable: 'UNKNOWN' });
    const h = harness([]);
    let calls = 0;
    h.deps.refetchHandoffPr = async () => ++calls === 1 ? target : { ...target, mergeable, headRefOid };
    h.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid, state: 'OPEN' });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['3714:sha3714:main']) }).lv);
    expect(await w.tick({ handoff: { pr: 3714, head: 'sha3714' } })).toEqual({ acted: reason === 'merged', reason });
    expect(calls).toBe(reads);
    expect(h.runCalls).toHaveLength(reason === 'merged' ? 1 : 0);
  });

  it('does not save a failed retry under a superseded lease', async () => {
    const h = harness([]);
    let epoch = 1;
    let calls = 0;
    h.deps.leaseEpoch = () => epoch;
    h.deps.refetchHandoffPr = async () => {
      if (++calls === 1) return pr({ number: 3714, headRefOid: 'sha3714', mergeable: 'UNKNOWN' });
      epoch++;
      save.mockClear(); // Earlier setup writes occurred while the lease was still current.
      throw new Error('read interrupted during lease change');
    };
    const save = vi.spyOn(h.deps, 'saveState');
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['3714:sha3714:main']) }).lv);
    expect(await w.tick({ handoff: { pr: 3714, head: 'sha3714' } }))
      .toEqual({ acted: false, reason: 'not-lease-holder' });
    expect(calls).toBe(2);
    expect(save).not.toHaveBeenCalled();
    expect(h.runCalls).toEqual([]);
  });

  it.each([
    ['held', { labels: ['hold'] }, true, 'held'],
    ['draft', { isDraft: true }, true, 'held'],
    ['fork', { isCrossRepository: true }, true, 'not-agent-namespace'],
    ['other author', { authorLogin: 'someone-else' }, true, 'not-agent-namespace'],
    ['moved head', { headRefOid: 'new' }, true, 'head-moved'],
    ['no record', {}, false, 'no-verify-record'],
  ])('the exact lookup preserves %s refusal', async (_name, over, hasRecord, reason) => {
    const target = pr({ number: 3714, headRefOid: 'sha3714', headRefName: 'fix/busy-followup', authorLogin: 'echo-bot', isCrossRepository: false, ...over });
    const h = harness([]); h.deps.refetchHandoffPr = async () => target;
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(hasRecord ? ['3714:sha3714:main'] : []) }).lv);
    expect(await w.tick({ handoff: { pr: 3714, head: 'sha3714' } })).toEqual({ acted: false, reason: `handoff-not-eligible:${reason}` });
    expect(h.runCalls).toEqual([]);
  });

  it('an unreadable exact lookup is not replaced by another listed merge candidate', async () => {
    const h = harness(two()); h.deps.refetchHandoffPr = async () => { throw new Error('read failed'); };
    const w = new GreenPrAutoMerger(h.deps, cfg); w.attachLocalVerify(hook({ records: both }).lv);
    expect(await w.tick({ handoff: { pr: 3714, head: 'sha3714' } })).toEqual({ acted: false, reason: 'handoff-read-failed' });
    expect(h.runCalls).toEqual([]);
  });

  it.each([true, false])('an exact target read (found=%s) cannot clear unrelated discovery state or red alerts', async (found) => {
    const target = pr({ number: 3714, headRefOid: 'sha3714', headRefName: 'fix/busy-followup', authorLogin: 'echo-bot', isCrossRepository: false });
    const h = harness([]);
    h.state.snapshot = { at: 1234, entries: [{ pr: 99, headRefName: 'echo/other', headRefOid: 'other', kind: 'mergeable' }] };
    h.state.notAgentOwned = [{ pr: 88, headRefName: 'foreign', headRefOid: 'foreign', reason: 'author-mismatch', hasVerifyRecord: false, firstSeenAt: 1234 }];
    h.state.namespaceMismatch = { firstSeenAt: 1234, lastSeenAt: 1234, namespace: 'echo', openPrCount: 1, sampleBranches: ['foreign'], fingerprint: 'old' };
    h.state.redPrRaised = { 99: { at: 1234, firstFailAt: 1234, hours: 3, checks: ['unit'] } };
    h.state.lastSuccessfulListAt = 1234;
    const before = structuredClone({ snapshot: h.state.snapshot, notAgentOwned: h.state.notAgentOwned,
      namespaceMismatch: h.state.namespaceMismatch, redPrRaised: h.state.redPrRaised, lastSuccessfulListAt: h.state.lastSuccessfulListAt });
    h.deps.refetchHandoffPr = async () => found ? target : null;
    h.deps.listOpenPrs = async () => { throw new Error('no full discovery'); };
    h.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid, state: 'OPEN' });
    const w = new GreenPrAutoMerger(h.deps, cfg); w.attachLocalVerify(hook({ records: new Set(['3714:sha3714:main']) }).lv);
    expect((await w.tick({ handoff: { pr: 3714, head: 'sha3714' } })).acted).toBe(found);
    expect({ snapshot: h.state.snapshot, notAgentOwned: h.state.notAgentOwned, namespaceMismatch: h.state.namespaceMismatch,
      redPrRaised: h.state.redPrRaised, lastSuccessfulListAt: h.state.lastSuccessfulListAt }).toEqual(before);
    expect(h.audits.some((a) => a.event === 'red-pr-cleared' || a.event === 'namespace-mismatch-recovered')).toBe(false);
  });

  it('merges exactly the handed-off PR with strategy sync — not the oldest candidate — and requests no verifies', async () => {
    const h = harness(two());
    const hk = hook({ records: both });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hk.lv);
    const r = await w.tick({ handoff: { pr: 200, head: 'sha200' } });
    expect(r).toEqual({ acted: true, reason: 'merged' });
    expect(h.runCalls).toEqual([expect.objectContaining({ pr: 200, headRefOid: 'sha200', strategy: 'sync' })]);
    expect(hk.requested).toEqual([]);
    expect(h.audits.some((a) => a.event === 'handoff' && a.pr === 200)).toBe(true);
  });

  it('a hand-off for a PR with no record, a moved head, a held PR or an unlisted PR runs nothing and names why', async () => {
    const prs = [pr({ number: 100, headRefOid: 'sha100' }), pr({ number: 300, headRefOid: 'sha300', headRefName: 'echo/three', labels: ['hold'] })];
    const h = harness(prs);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['300:sha300:main']) }).lv);
    expect(await w.tick({ handoff: { pr: 100, head: 'sha100' } })).toEqual({ acted: false, reason: 'handoff-not-eligible:no-verify-record' });
    expect(await w.tick({ handoff: { pr: 100, head: 'old' } })).toEqual({ acted: false, reason: 'handoff-not-eligible:head-moved' });
    expect(await w.tick({ handoff: { pr: 300, head: 'sha300' } })).toEqual({ acted: false, reason: 'handoff-not-eligible:held' });
    expect(await w.tick({ handoff: { pr: 999, head: 'sha999' } })).toEqual({ acted: false, reason: 'handoff-not-eligible:not-listed' });
    expect(h.runCalls).toHaveLength(0);
    expect(h.audits.filter((a) => a.event === 'handoff-not-eligible').map((a) => a.reason)).toEqual(['no-verify-record', 'head-moved', 'held', 'not-listed']);
  });

  it('on the actions floor a hand-off is skipped before the PR list is even read', async () => {
    const h = harness(two());
    h.deps.listOpenPrs = async () => { throw new Error('must not list'); };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ floor: 'actions', records: both }).lv);
    expect(await w.tick({ handoff: { pr: 100, head: 'sha100' } })).toEqual({ acted: false, reason: 'floor-actions' });
    expect(h.runCalls).toHaveLength(0);
  });

  it('dryRun, the disarm latch and a non-holder refuse a hand-off exactly like a tick', async () => {
    const h = harness(two());
    const dry = new GreenPrAutoMerger(h.deps, { ...cfg, dryRun: true });
    dry.attachLocalVerify(hook({ records: both }).lv);
    expect(await dry.tick({ handoff: { pr: 100, head: 'sha100' } })).toEqual({ acted: false, reason: 'dry-run' });
    expect(h.audits.some((a) => a.event === 'would-merge' && a.handoff === true)).toBe(true);
    h.deps.latches = { isMergeAllowed: () => ({ allowed: false, reason: 'rollback', activeLatchIds: {} }) };
    const latched = new GreenPrAutoMerger(h.deps, cfg);
    latched.attachLocalVerify(hook({ records: both }).lv);
    expect(await latched.tick({ handoff: { pr: 100, head: 'sha100' } })).toEqual({ acted: false, reason: 'disabled:rollback' });
    h.deps.holdsLease = () => false;
    expect(await latched.tick({ handoff: { pr: 100, head: 'sha100' } })).toEqual({ acted: false, reason: 'not-lease-holder' });
    expect(h.runCalls).toHaveLength(0);
  });

  it('a hand-off during an attempt in flight waits for it instead of feeding the busy-skip breaker, then merges', async () => {
    const h = harness(two());
    let releaseFirst!: () => void;
    const firstDone = new Promise<void>((r) => { releaseFirst = r; });
    let calls = 0;
    h.deps.runner.run = async (a) => {
      h.runCalls.push(a);
      calls += 1;
      if (calls === 1) await firstDone;
      return { outcome: 'merged', confirmedMerged: true };
    };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: both }).lv);
    const regular = w.tick(); // picks the oldest (100) and hangs in the runner
    await new Promise((r) => setTimeout(r, 5));
    expect(h.runCalls.map((c) => c.pr)).toEqual([100]);
    const handoff = w.tick({ handoff: { pr: 200, head: 'sha200' } });
    await new Promise((r) => setTimeout(r, 5));
    expect(h.runCalls).toHaveLength(1); // still waiting
    expect(h.audits.some((a) => a.event === 'handoff-waited-in-flight' && a.pr === 200)).toBe(true);
    expect(h.audits.some((a) => a.event === 'tick-skipped-busy')).toBe(false);
    releaseFirst();
    expect(await regular).toMatchObject({ acted: true });
    expect(await handoff).toEqual({ acted: true, reason: 'merged' });
    expect(h.runCalls.map((c) => c.pr)).toEqual([100, 200]);
  });

  it('a hand-off that waited on an in-flight attempt does not overwrite that tick\'s saved episode/ladder state (load/save go through a store copy)', async () => {
    const h = harness(two());
    // A store that behaves like the real JSON file: every load is a copy of the last save.
    let stored = JSON.parse(JSON.stringify(h.state)) as GreenPrState;
    h.deps.loadState = () => JSON.parse(JSON.stringify(stored)) as GreenPrState;
    h.deps.saveState = (st) => { stored = JSON.parse(JSON.stringify(st)) as GreenPrState; };
    let releaseFirst!: () => void;
    const firstDone = new Promise<void>((r) => { releaseFirst = r; });
    let calls = 0;
    h.deps.runner.run = async (a) => {
      h.runCalls.push(a);
      calls += 1;
      if (calls === 1) { await firstDone; return { outcome: 'refused:needs-independent-review', confirmedMerged: false }; }
      return { outcome: 'merged', confirmedMerged: true };
    };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: both }).lv);
    const regular = w.tick(); // PR 100: refused for want of a review → the head is pinned in episodes[100]
    await new Promise((r) => setTimeout(r, 5));
    const handoff = w.tick({ handoff: { pr: 200, head: 'sha200' } });
    await new Promise((r) => setTimeout(r, 5));
    releaseFirst();
    await regular;
    await handoff;
    // The regular tick's pin survived the hand-off's own save.
    expect(stored.episodes[100]).toMatchObject({ lastOutcome: 'refused:needs-independent-review', headRefOid: 'sha100' });
    expect(h.runCalls.map((c) => c.pr)).toEqual([100, 200]);
    // And the pin holds: a later tick does not spawn safe-merge for PR 100's head again
    // (the static fake list still shows PR 200 open, so it is attempted again; only 100 matters here).
    h.clock.t += 60 * 60_000;
    await w.tick();
    expect(h.runCalls.map((c) => c.pr)).toEqual([100, 200, 200]);
  });

  it('two ticks past the busy check: the one that finds an attempt running spawns nothing (busy-in-act) and cannot release or drop the other\'s waiter', async () => {
    const h = harness(two());
    let stored = JSON.parse(JSON.stringify(h.state)) as GreenPrState;
    h.deps.loadState = () => JSON.parse(JSON.stringify(stored)) as GreenPrState;
    h.deps.saveState = (st) => { stored = JSON.parse(JSON.stringify(st)) as GreenPrState; };
    const gates: Array<() => void> = [];
    const prs = two();
    h.deps.listOpenPrs = () => new Promise((r) => { gates.push(() => r(prs)); });
    let releaseRun!: () => void;
    const runDone = new Promise<void>((r) => { releaseRun = r; });
    h.deps.runner.run = async (a) => { h.runCalls.push(a); if (h.runCalls.length === 1) await runDone; return { outcome: 'refused:needs-independent-review', confirmedMerged: false }; };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: both }).lv);
    const ticks = [w.tick(), w.tick()]; // both passed the top-of-tick busy check; both wait on their list
    await new Promise((r) => setTimeout(r, 5));
    expect(gates).toHaveLength(2);
    gates[0]();
    await new Promise((r) => setTimeout(r, 5)); // one tick is now in runner.run (in flight)
    expect(h.runCalls.map((c) => c.pr)).toEqual([100]);
    let waiterDone = false;
    const waiter = w.tick({ handoff: { pr: 200, head: 'sha200' } }).then((r) => { waiterDone = true; return r; });
    await new Promise((r) => setTimeout(r, 5));
    gates[1](); // the other tick reaches act() while the attempt is still running
    expect(await Promise.race(ticks)).toEqual({ acted: false, reason: 'skipped' });
    expect(h.audits.some((a) => a.event === 'skipped:busy-in-act' && a.pr === 100)).toBe(true);
    expect(h.runCalls).toHaveLength(1); // it spawned nothing
    await new Promise((r) => setTimeout(r, 10));
    expect(waiterDone).toBe(false); // its finish neither released the waiter early nor dropped the owner's release
    expect(h.audits.filter((a) => a.event === 'merge-attempted')).toHaveLength(1);
    expect(h.audits.some((a) => a.event === 'handoff-wait-timeout')).toBe(false);
    expect(gates).toHaveLength(2); // the waiter has not listed yet: it is still waiting, not merely slow
    releaseRun();
    expect(await Promise.all(ticks)).toEqual([{ acted: false, reason: 'skipped' }, { acted: false, reason: 'skipped' }]);
    for (let i = 0; i < 50 && gates.length < 3; i++) await new Promise((r) => setTimeout(r, 2));
    expect(gates).toHaveLength(3);
    expect(stored.episodes[100]).toMatchObject({ lastOutcome: 'refused:needs-independent-review' }); // pinned BEFORE the waiter lists
    gates[2](); // the waiter woke after the owner's save and now lists on its own
    expect(await waiter).toEqual({ acted: false, reason: 'refused:needs-independent-review' });
    expect(h.runCalls.map((c) => c.pr)).toEqual([100, 200]);
    expect(stored.episodes[100]).toMatchObject({ lastOutcome: 'refused:needs-independent-review' }); // and survived the waiter's save
  }, 8000);

  it('a hand-off that finds an attempt begun during its own reads answers only after that attempt has ended', async () => {
    const prs = two();
    const h = harness(prs);
    const gates: Array<() => void> = [];
    h.deps.listOpenPrs = () => new Promise((r) => { gates.push(() => r([...prs])); });
    let releaseRun!: () => void;
    const runDone = new Promise<void>((r) => { releaseRun = r; });
    h.deps.runner.run = async (a) => { h.runCalls.push(a); await runDone; prs.shift(); return { outcome: 'merged', confirmedMerged: true }; };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: both }).lv);
    const round = w.tick();
    await vi.waitFor(() => expect(gates).toHaveLength(1)); // the first list is the round's
    let answered = false;
    const handoff = w.tick({ handoff: { pr: 100, head: 'sha100' } }).then((r) => { answered = true; return r; });
    await vi.waitFor(() => expect(gates).toHaveLength(2)); // both passed the busy check
    gates[0]();
    await vi.waitFor(() => expect(h.runCalls.map((c) => c.pr)).toEqual([100])); // the round lands 100
    gates[1]();
    await vi.waitFor(() => expect(h.audits.some((a) => a.event === 'skipped:busy-in-act' && a.pr === 100)).toBe(true));
    await new Promise((r) => setTimeout(r, 20));
    expect(answered).toBe(false); // the landing still runs: the caller keeps its hold
    releaseRun();
    expect(await round).toMatchObject({ acted: true });
    await vi.waitFor(() => expect(gates).toHaveLength(3)); // it reads again, behind the landing
    gates[2]();
    expect(await handoff).toEqual({ acted: true, reason: 'merged' }); // landed, so the caller reads main again
    expect(h.runCalls).toHaveLength(1); // landed once
  });

  it.each([['the same head', 'sha100', { acted: true, reason: 'merged' }], ['another head', 'other', { acted: false }]] as const)(
    'a hand-off that waited for the round landing its change answers for %s', async (_name, head, expected) => {
      const prs = two();
      const h = harness(prs);
      let releaseRun!: () => void;
      const runDone = new Promise<void>((r) => { releaseRun = r; });
      h.deps.runner.run = async (a) => { h.runCalls.push(a); await runDone; prs.shift(); return { outcome: 'merged', confirmedMerged: true }; };
      const w = new GreenPrAutoMerger(h.deps, cfg);
      w.attachLocalVerify(hook({ records: both }).lv);
      const round = w.tick();
      await vi.waitFor(() => expect(h.runCalls.map((c) => c.pr)).toEqual([100]));
      const handoff = w.tick({ handoff: { pr: 100, head } });
      await vi.waitFor(() => expect(h.audits.some((a) => a.event === 'handoff-waited-in-flight')).toBe(true));
      releaseRun();
      await round;
      expect(await handoff).toMatchObject(expected);
      expect(h.runCalls).toHaveLength(1);
    });

  it.each(['refused:approval-required', 'refused:constitution-counterpart'] as const)('returns %s without retrying', async (outcome) => {
    const h = harness(two());
    h.deps.runner.run = async (a) => { h.runCalls.push(a); return { outcome, confirmedMerged: false }; };
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: both }).lv);
    expect(await w.tick({ handoff: { pr: 100, head: 'sha100' } })).toEqual({ acted: false, reason: outcome });
    expect(h.runCalls).toHaveLength(1);
  });

  it('a hand-off for a PR that touches a code-owned file waits for the code-owner review, like a tick', async () => {
    const h = harness(two());
    h.deps.codeOwnedPaths = async (p) => (p.number === 100 ? { touches: true, files: ['docs/STANDARDS-REGISTRY.md'], unverifiable: false } : { touches: false, files: [], unverifiable: false });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: both }).lv);
    expect(await w.tick({ handoff: { pr: 100, head: 'sha100' } })).toEqual({ acted: false, reason: 'handoff-not-eligible:code-owner-review' });
    expect(h.runCalls).toHaveLength(0);
    expect(h.audits.some((a) => a.event === 'waiting' && a.class === 'code-owner-review' && a.pr === 100)).toBe(true);
  });

  it('a code-owned PR the owner approved at this head goes on to merge, though GitHub gave no decision', async () => {
    const h = harness(two());
    h.deps.codeOwnedPaths = async (p) => (p.number === 100 ? { touches: true, files: ['docs/STANDARDS-REGISTRY.md'], unverifiable: false, ownerApproved: true } : { touches: false, files: [], unverifiable: false });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: both }).lv);
    await w.tick({ handoff: { pr: 100, head: 'sha100' } });
    expect(h.runCalls).toHaveLength(1);
    expect(h.audits.some((a) => a.class === 'code-owner-review' && a.pr === 100)).toBe(false);
  });
});

describe('verify requests — at most the budget a pass, from a finite readiness cycle (watcher paging r2, 2026-12-13 Pacific)', () => {
  const many = (n: number, from = 1) => Array.from({ length: n }, (_, i) => pr({ number: from + i, headRefOid: `sha${from + i}` }));
  const PASS = 10 * 60_000;
  async function seeded(prs: PrSummary[], answer: (p: number) => Promise<unknown> = async () => ({ ok: true, status: 'queued' })) {
    const h = harness(prs);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const k = hook();
    k.lv.requestVerify = async (p) => { k.requested.push(p); return answer(p); };
    w.attachLocalVerify(k.lv);
    await w.tick(); // first sight of every head
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    const pass = async (watcher: GreenPrAutoMerger = w): Promise<number[]> => {
      const before = k.requested.length; await watcher.tick(); h.clock.t += PASS; return k.requested.slice(before);
    };
    return { h, w, k, pass };
  }
  const without = (prs: PrSummary[], ...gone: number[]) => { for (const n of gone) { const i = prs.findIndex((p) => p.number === n); if (i >= 0) prs.splice(i, 1); } };
  const repush = (prs: PrSummary[], n: number, tag: string) => { prs[prs.findIndex((p) => p.number === n)] = pr({ number: n, headRefOid: `sha${n}-${tag}` }); };

  it('the budget is small and explicit; a cycle holds at most one complete listing', () => {
    expect(AUTO_VERIFY_REQUESTS_PER_PASS).toBe(3);
    expect(VERIFY_CYCLE_MAX).toBe(600);
  });

  it('requests at most the budget a pass in readiness order; a used-up cycle is followed by the next one in the same pass', async () => {
    const { pass, h } = await seeded(many(8));
    expect(await pass()).toEqual([1, 2, 3]);
    expect(await pass()).toEqual([4, 5, 6]);
    expect(await pass()).toEqual([7, 8, 1]);
    expect(await pass()).toEqual([2, 3, 4]);
    expect(h.audits.filter((a) => a.event === 'verify-requests-bounded')[0])
      .toMatchObject({ ready: 8, requested: 3, cycleRemaining: 5, nextCycle: 0, cycleStarted: true, budget: 3 });
  });

  it('a single ready head is still requested on every pass, and never twice in one pass', async () => {
    const { pass, h } = await seeded([pr()]);
    expect(await pass()).toEqual([100]);
    expect(await pass()).toEqual([100]);
    expect(h.audits.some((a) => a.event === 'verify-requests-bounded')).toBe(false);
    const two = await seeded(many(2));
    expect(await two.pass()).toEqual([1, 2]);
    expect(await two.pass()).toEqual([1, 2]);
  });

  it.each([
    ['refused with queue-full', async () => ({ ok: false, code: 'queue-full' })],
    ['refused as a duplicate', async () => ({ ok: true, status: 'already-queued' })],
    ['a throw', async () => { throw new Error('queue down'); }],
  ] as Array<[string, () => Promise<unknown>]>)('every slot is consumed once whatever the answer: %s', async (_name, answer) => {
    const { pass, h } = await seeded(many(7), answer);
    expect(await pass()).toEqual([1, 2, 3]);
    expect(await pass()).toEqual([4, 5, 6]);
    expect(await pass()).toEqual([7, 1, 2]);
    expect(h.state.verifyCycle?.map((c) => c.pr)).toEqual([3, 4, 5, 6, 7]);
  });

  it('sustained arrivals: later cohorts replace served heads every pass, and the continuously ready oldest head keeps getting turns', async () => {
    // Review scenario (Scaling r1 finding 1): stable #1-#6; #1 stays ready after queue-full; every
    // pass the served heads other than #1 leave and as many later heads arrive (stable one pass later).
    const prs = many(6);
    const { pass } = await seeded(prs, async (p) => (p === 1 ? { ok: false, code: 'queue-full' } : { ok: true, status: 'queued' }));
    let next = 100;
    const turnsOf1: number[] = [];
    for (let i = 0; i < 12; i++) {
      const served = await pass();
      if (served.includes(1)) turnsOf1.push(i);
      expect(served.length).toBeLessThanOrEqual(AUTO_VERIFY_REQUESTS_PER_PASS);
      expect(new Set(served).size).toBe(served.length);
      // Replace each served head (other than #1) with a later arrival: a constant-size set.
      const gone = served.filter((n) => n !== 1);
      without(prs, ...gone);
      prs.push(...many(gone.length, next)); next += gone.length;
    }
    // A moving cursor never came back to #1 here; the finite cycle returns to it every few passes.
    expect(turnsOf1[0]).toBe(0);
    expect(turnsOf1.length).toBeGreaterThanOrEqual(4);
    for (let j = 1; j < turnsOf1.length; j++) expect(turnsOf1[j] - turnsOf1[j - 1]).toBeLessThanOrEqual(3);
  });

  it('an older head refused under queue pressure is accepted in a later cycle; arrivals wait for the next snapshot', async () => {
    let full = true;
    const answers: Array<[number, string]> = [];
    const prs = many(5);
    const { pass } = await seeded(prs, async (p) => { const a = full ? 'queue-full' : 'queued'; answers.push([p, a]); return full ? { ok: false, code: 'queue-full' } : { ok: true, status: 'queued' }; });
    expect(await pass()).toEqual([1, 2, 3]);
    prs.push(...many(3, 10)); // arrive mid-cycle
    expect(await pass()).toEqual([4, 5, 1]); // #10-#12 are not stable yet: the new cycle (taken now) is #1-#5
    full = false;
    expect(await pass()).toEqual([2, 3, 4]); // #10-#12 are stable now, but wait for the next snapshot
    expect(await pass()).toEqual([5, 1, 2]);
    expect(answers.filter(([p]) => p === 1).map(([, a]) => a)).toEqual(['queue-full', 'queue-full', 'queued']);
    expect(await pass()).toEqual([3, 4, 10]);
    expect(await pass()).toEqual([11, 12, 5]);
  });

  it('head movement, disappearance and insertion behind the cursor: changed slots are skipped, the new head joins the next cycle in its place', async () => {
    const prs = many(9);
    const { pass, h } = await seeded(prs);
    expect(await pass()).toEqual([1, 2, 3]);
    repush(prs, 5, 'v2'); // head moved before its slot came up
    without(prs, 6); // gone
    prs.push(pr({ number: 20, headRefOid: 'sha20' })); // a later arrival
    expect(await pass()).toEqual([4, 7, 8]); // #5's old head and #6 are skipped without spending the budget
    expect(h.state.verifyCycle?.map((c) => c.pr)).toEqual([9]);
    // #5's new head is stable again and sorts behind the cursor (it keeps its PR's readiness); it waits for the next cycle.
    expect(await pass()).toEqual([9, 1, 2]);
    expect(await pass()).toEqual([3, 4, 5]);
    expect(h.state.verifyCycle?.find((c) => c.pr === 5)).toBeUndefined();
    expect(await pass()).toEqual([7, 8, 20]);
  });

  it('a restart continues the stored cycle where it was', async () => {
    const { pass, h } = await seeded(many(8));
    expect(await pass()).toEqual([1, 2, 3]);
    const restarted = new GreenPrAutoMerger(h.deps, cfg);
    const k2 = hook();
    const got: number[] = [];
    k2.lv.requestVerify = async (p) => { got.push(p); return { ok: true, status: 'queued' }; };
    restarted.attachLocalVerify(k2.lv);
    await restarted.tick();
    expect(got).toEqual([4, 5, 6]);
  });

  it('legacy or malformed stored state starts a fresh cycle and drops the old cursor', async () => {
    const { pass, h } = await seeded(many(5));
    (h.state as unknown as Record<string, unknown>).verifyRotation = { readyAt: 1, pr: 4 };
    (h.state as unknown as Record<string, unknown>).verifyCycle = { not: 'an array' };
    expect(await pass()).toEqual([1, 2, 3]);
    expect('verifyRotation' in h.state).toBe(false);
    expect(h.state.verifyCycle?.map((c) => c.pr)).toEqual([4, 5]);
  });

  it('parseVerifyCycle keeps only well-formed, distinct slots and never more than VERIFY_CYCLE_MAX', () => {
    expect(parseVerifyCycle([{ pr: 1, head: 'a' }, { pr: 1, head: 'b' }, null, { pr: 0, head: 'x' }, { pr: 2.5, head: 'x' }, { pr: 3, head: '' }, { pr: 4 }, { pr: 5, head: 'e' }]))
      .toEqual([{ pr: 1, head: 'a' }, { pr: 5, head: 'e' }]);
    expect(parseVerifyCycle('nope')).toEqual([]);
    const huge = Array.from({ length: VERIFY_CYCLE_MAX + 50 }, (_, i) => ({ pr: i + 1, head: `h${i + 1}` }));
    expect(parseVerifyCycle(huge)).toHaveLength(VERIFY_CYCLE_MAX);
  });

  it('nextVerifySlots: a stored slot first, then the new cycle; a head served this pass goes last and stops the pass', () => {
    const a = { number: 1, headRefOid: 'a' }, b = { number: 2, headRefOid: 'b' };
    expect(nextVerifySlots([a, b], [{ pr: 2, head: 'b' }])).toEqual({ picks: [b, a], cycle: [{ pr: 2, head: 'b' }], startedCycle: true });
    expect(nextVerifySlots([a, b], [])).toEqual({ picks: [a, b], cycle: [], startedCycle: true });
    expect(nextVerifySlots([], [{ pr: 2, head: 'b' }])).toEqual({ picks: [], cycle: [], startedCycle: true });
    const ready = Array.from({ length: VERIFY_CYCLE_MAX + 10 }, (_, i) => ({ number: i + 1, headRefOid: `h${i + 1}` }));
    const r = nextVerifySlots(ready, undefined);
    expect(r.picks.map((p) => p.number)).toEqual([1, 2, 3]);
    expect(r.cycle).toHaveLength(VERIFY_CYCLE_MAX - 3);
  });

  it('a verified later PR still merges on a pass with a full request backlog', async () => {
    const prs = many(20);
    const h = harness(prs);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    const records = new Set<string>();
    const k = hook({ records });
    w.attachLocalVerify(k.lv);
    await w.tick();
    expect(h.runCalls).toEqual([]);
    h.clock.t += VERIFY_HEAD_STABLE_MS;
    records.add('20:sha20:main'); // #20, last in readiness order, is verified while 19 heads wait
    await w.tick();
    expect(k.requested).toEqual([1, 2, 3]);
    expect(h.runCalls.map((c) => c.pr)).toEqual([20]);
  });
});

describe('first observed GitHub head', () => {
  it('reports the listed revision on a warm-up tick even when a draft cannot enter verification', async () => {
    const candidate = pr({ isDraft: true, headRefOid: 'a'.repeat(40) });
    const h = harness([candidate]);
    h.state.lastActingEpoch = -1;
    const watcher = new GreenPrAutoMerger(h.deps, cfg);
    const { lv, requested } = hook();
    const observations: Array<[number, string]> = [];
    watcher.attachLocalVerify({ ...lv, observeGithubHead: (number, head) => { observations.push([number, head]); } });
    await watcher.tick();
    expect(observations).toEqual([[candidate.number, candidate.headRefOid]]);
    expect(requested).toEqual([]);
  });
});

// Chief 130942a7 (2026-12-19): the merge-attempted line names the path, so a merge's route is read, not inferred.
describe('merge-attempted names the path that merged', () => {
  it('a routine tick: via tick, the floor and the rollup, no proof', async () => {
    const h = harness([pr()]);
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['100:sha100:main']) }).lv);
    expect((await w.tick()).acted).toBe(true);
    const lines = h.audits.filter((a) => a.event === 'merge-attempted');
    expect(lines).toEqual([expect.objectContaining({ pr: 100, head: 'sha100', via: 'tick', floor: 'local', rollup: 'SUCCESS' })]);
    expect(lines[0]).not.toHaveProperty('proof');
    expect(lines[0]).not.toHaveProperty('expectedBaseSha');
  });

  it('a Local Verify hand-off: via hand-off', async () => {
    const target = pr({ number: 3714, headRefOid: 'sha3714', headRefName: 'fix/busy-followup', authorLogin: 'echo-bot', isCrossRepository: false });
    const h = harness([]);
    Object.assign(h.deps, { refetchHandoffPr: async () => target });
    h.deps.listOpenPrs = async () => { throw new Error('discovery must not be called for exact handoff'); };
    h.deps.refetchPr = async () => ({ title: target.title, labels: [], isDraft: false, headRefOid: target.headRefOid, state: 'OPEN' });
    const w = new GreenPrAutoMerger(h.deps, cfg);
    w.attachLocalVerify(hook({ records: new Set(['3714:sha3714:main']) }).lv);
    expect(await w.tick({ handoff: { pr: 3714, head: 'sha3714' } })).toEqual({ acted: true, reason: 'merged' });
    expect(h.audits.filter((a) => a.event === 'merge-attempted')).toEqual([expect.objectContaining({ pr: 3714, head: 'sha3714', via: 'hand-off', floor: 'local' })]);
  });
});

it.each(['normal', 'throw-open', 'throw-close', 'runner-error', 'held'])('settle observation preserves a periodic tick under %s', async mode => {
  const h = harness([pr()]);
  const refetch = h.deps.refetchPr;
  h.deps.refetchPr = async n => ({ ...await refetch(n), baseRefName: 'main', baseRefOid: 'b'.repeat(40), isDraft: mode === 'held' });
  const w = new GreenPrAutoMerger(h.deps, cfg);
  w.attachLocalVerify(hook({ records: new Set(['100:sha100:main']) }).lv);
  const log: string[] = [];
  w.setWriteObserver(write => {
    log.push(write.writer);
    if (mode === 'throw-open') throw new Error('journal');
    return status => { log.push(status); if (mode === 'throw-close') throw new Error('journal'); };
  });
  const run = h.deps.runner.run;
  h.deps.runner.run = async a => {
    log.push('run');
    if (mode === 'runner-error') throw new Error('child');
    return run(a);
  };
  const tick = await w.tick();
  expect(tick.acted).toBe(!['held', 'runner-error'].includes(mode));
  expect(log).toEqual(mode === 'held' ? [] : mode === 'throw-open' ? ['periodic', 'run']
    : ['periodic', 'run', mode === 'runner-error' ? 'unknown' : 'confirmed']);
});
