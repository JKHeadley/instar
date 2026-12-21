/**
 * Tier-1 tests for the watcher side of current-base-read-retry (#4661, 12 Dec 2026): a
 * current-main hand-off (`proof: 'current-base'`) names each failed read on its own instead of
 * `stacked-base-unreadable`, distinguishes a verified absent or ineligible PR from a failed or
 * malformed read, keeps a moved main distinct from an unreadable one, re-checks the floor after
 * its reads, and never spawns a merge on any of them. A stacked or unlabeled proof keeps its
 * exact old answers. Both sides of every rule.
 */

import { describe, it, expect } from 'vitest';
import {
  GreenPrAutoMerger,
  currentBaseHandoffRefusal,
  freshState,
  type GreenPrAutoMergerDeps,
  type LocalVerifyHook,
  type MergeAttempt,
} from '../../src/monitoring/GreenPrAutoMerger.js';
import type { PrSummary } from '../../src/monitoring/greenPrLogic.js';

const MAIN = 'a'.repeat(40);
const HEAD = 'e'.repeat(40);
const PR = 4661;
const cfg = { agentNamespace: 'echo', repo: 'JKHeadley/instar', enabled: true, expectedGhLogin: 'echo-bot', mergeStrategy: 'auto' as const };

const target = (over: Partial<PrSummary> = {}): PrSummary => ({
  number: PR, title: 'fix: x', labels: [], isDraft: false, headRefName: 'echo/x', headRefOid: HEAD,
  baseRefName: 'main', baseRefOid: MAIN, mergeable: 'MERGEABLE', statusRollup: 'SUCCESS', authorLogin: 'echo-bot', isCrossRepository: false, ...over,
});

function harness(over: { handoffRead?: () => Promise<PrSummary | null>; main?: () => Promise<string | null>; floor?: () => 'local' | 'actions' | null } = {}) {
  const state = freshState();
  state.lastActingEpoch = 1;
  const audits: Record<string, unknown>[] = [];
  const runCalls: MergeAttempt[] = [];
  const deps: GreenPrAutoMergerDeps = {
    holdsLease: () => true,
    leaseEpoch: () => 1,
    listOpenPrs: async () => { throw new Error('discovery must not run for an exact hand-off'); },
    refetchHandoffPr: over.handoffRead ?? (async () => target()),
    readMainHead: over.main ?? (async () => MAIN),
    rulesetReviewPolicy: async () => ({ reviewsRequired: false, lastPushApprovalRequired: false }),
    codeOwnedPaths: async () => ({ touches: false, files: [], unverifiable: false }),
    refetchPr: async () => ({ title: 'fix: x', labels: [], isDraft: false, headRefOid: HEAD, baseRefName: 'main', baseRefOid: MAIN, state: 'OPEN' }),
    disarmArmedEpisodes: async () => true,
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
    now: () => 10_000_000,
  };
  const w = new GreenPrAutoMerger(deps, cfg);
  const lv: LocalVerifyHook = {
    effectiveFloor: over.floor ?? (() => 'local'),
    mainHealth: () => 'healthy',
    hasRecord: (p, h, b) => p === PR && h === HEAD && b === 'main',
    requestVerify: async () => ({ ok: true }),
  };
  w.attachLocalVerify(lv);
  return { w, deps, audits, runCalls };
}

const handoff = (proof?: 'current-base' | 'stacked') => ({ handoff: { pr: PR, head: HEAD, expectedBaseSha: MAIN, ...(proof ? { proof } : {}) } });

describe('currentBaseHandoffRefusal (pure)', () => {
  it('names each case, and passes only an exact open PR to main on the expected live main', () => {
    expect(currentBaseHandoffRefusal(null, PR, MAIN, MAIN)).toBe('current-base-pr-absent');
    expect(currentBaseHandoffRefusal(target({ number: 1 }), PR, MAIN, MAIN)).toBe('current-base-pr-unreadable');
    expect(currentBaseHandoffRefusal(target({ headRefOid: '' }), PR, MAIN, MAIN)).toBe('current-base-pr-unreadable');
    expect(currentBaseHandoffRefusal(target({ baseRefName: 'release' }), PR, MAIN, MAIN)).toBe('current-base-pr-not-main');
    expect(currentBaseHandoffRefusal(target(), PR, MAIN, null)).toBe('current-base-main-unreadable');
    expect(currentBaseHandoffRefusal(target(), PR, MAIN, 'not-a-sha')).toBe('current-base-main-unreadable');
    expect(currentBaseHandoffRefusal(target(), PR, MAIN, 'b'.repeat(40))).toBe('current-base-moved');
    expect(currentBaseHandoffRefusal(target(), PR, MAIN, MAIN)).toBeNull();
  });
});

describe('a current-main hand-off names the read that failed (#4661)', () => {
  it('the live main read answering nothing is current-base-main-unreadable, not stacked-base-unreadable; nothing is spawned', async () => {
    const h = harness({ main: async () => null });
    expect(await h.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'current-base-main-unreadable' });
    expect(h.runCalls).toHaveLength(0);
    expect(h.audits.filter((a) => a.event === 'current-base-handoff-refused').map((a) => a.reason)).toEqual(['current-base-main-unreadable']);
  });

  it('a thrown live main read is also an unreadable main (not a failed PR read)', async () => {
    const h = harness({ main: async () => { throw new Error('HTTP 502'); } });
    expect(await h.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'current-base-main-unreadable' });
    expect(h.runCalls).toHaveLength(0);
  });

  it('a thrown exact PR read is handoff-read-failed (transient); a verified absent PR is current-base-pr-absent (not transient)', async () => {
    const thrown = harness({ handoffRead: async () => { throw new Error('handoff PR read failed'); } });
    expect(await thrown.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'handoff-read-failed' });
    const absent = harness({ handoffRead: async () => null });
    expect(await absent.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'current-base-pr-absent' });
    expect(thrown.runCalls).toHaveLength(0);
    expect(absent.runCalls).toHaveLength(0);
  });

  it('a malformed PR row is current-base-pr-unreadable', async () => {
    const h = harness({ handoffRead: async () => target({ number: 9 }) });
    expect(await h.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'current-base-pr-unreadable' });
  });

  it('a moved main is current-base-moved, distinct from unreadable', async () => {
    const h = harness({ main: async () => 'b'.repeat(40) });
    expect(await h.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'current-base-moved' });
    expect(h.runCalls).toHaveLength(0);
  });

  it('a floor that fell to actions while the reads were awaited refuses as floor-actions before any attempt', async () => {
    let calls = 0;
    // Local at the top of the tick, actions once the reads have returned (settings read failed meanwhile).
    const h = harness({ floor: () => (++calls <= 1 ? 'local' : 'actions') });
    expect(await h.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'floor-actions' });
    expect(h.audits.some((a) => a.event === 'handoff-skipped' && a.during === 'handoff-read')).toBe(true);
    expect(h.runCalls).toHaveLength(0);
  });

  it('the act-time reads keep the same names: an unreadable main there is current-base-main-unreadable, a thrown PR re-read is handoff-read-failed', async () => {
    let reads = 0;
    const late = harness({ main: async () => (++reads === 1 ? MAIN : null) });
    expect(await late.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'current-base-main-unreadable' });
    expect(late.audits.some((a) => a.event === 'current-base-handoff-refused' && a.stage === 'pre-act')).toBe(true);
    const thrown = harness();
    thrown.deps.refetchPr = async () => { throw new Error('gh pr view failed'); };
    expect(await thrown.w.tick(handoff('current-base'))).toEqual({ acted: false, reason: 'handoff-read-failed' });
    expect(late.runCalls).toHaveLength(0);
    expect(thrown.runCalls).toHaveLength(0);
  });

  it('a healthy current-main hand-off still merges through every gate with its pinned base', async () => {
    const h = harness();
    expect(await h.w.tick(handoff('current-base'))).toEqual({ acted: true, reason: 'merged' });
    expect(h.runCalls).toEqual([expect.objectContaining({ pr: PR, headRefOid: HEAD, expectedBaseSha: MAIN, strategy: 'sync' })]);
  });
});

describe('stacked and unlabeled proofs keep their exact old answers', () => {
  it.each([undefined, 'stacked' as const])('proof %s: unreadable main is stacked-base-unreadable, moved main is stacked-base-moved', async (proof) => {
    const unreadable = harness({ main: async () => null });
    expect(await unreadable.w.tick(handoff(proof))).toEqual({ acted: false, reason: 'stacked-base-unreadable' });
    const moved = harness({ main: async () => 'b'.repeat(40) });
    expect(await moved.w.tick(handoff(proof))).toEqual({ acted: false, reason: 'stacked-base-moved' });
    const thrown = harness({ main: async () => { throw new Error('boom'); } });
    expect(await thrown.w.tick(handoff(proof))).toEqual({ acted: false, reason: 'handoff-read-failed' });
  });
});

describe('a thrown pre-attempt PR read is a named failed read on every proof (B38)', () => {
  // refetchPr now throws for a failed gh command instead of answering "vanished". Off the current-main path
  // act() used to rethrow it, and the routine tick has no catch, so the throw would reach the process as an
  // unhandled rejection. It is now a skip with a reason, never a rejection and never "vanished".
  it.each([undefined, 'stacked' as const])('proof %s: resolves handoff-read-failed, audited pre-act-read-failed, nothing run', async (proof) => {
    const h = harness();
    h.deps.refetchPr = async () => { throw new Error('refetchPr: gh pr view failed: rate limited'); };
    await expect(h.w.tick(handoff(proof))).resolves.toEqual({ acted: false, reason: 'handoff-read-failed' });
    expect(h.audits).toContainEqual(expect.objectContaining({ event: 'pre-act-read-failed', pr: PR, reason: 'handoff-read-failed', stage: 'pre-act' }));
    expect(h.audits.some((a) => a.event === 'skipped:vanished')).toBe(false);
    expect(h.runCalls).toHaveLength(0);
  });

  it('a routine tick (no hand-off) with a throwing refetchPr resolves instead of rejecting, the path that would have restarted the server', async () => {
    const h = harness();
    h.deps.listOpenPrs = async () => [target()];
    h.deps.refetchPr = async () => { throw new Error('refetchPr: gh pr view failed: HTTP 401'); };
    await expect(h.w.tick()).resolves.toEqual({ acted: false, reason: 'skipped' });
    expect(h.audits).toContainEqual(expect.objectContaining({ event: 'pre-act-read-failed', pr: PR, reason: 'handoff-read-failed', stage: 'pre-act' }));
    expect(h.audits.some((a) => a.event === 'skipped:vanished')).toBe(false);
    expect(h.runCalls).toHaveLength(0);
  });
});

it.each([undefined, 'c'.repeat(40)])('settle observation retains verified main with advisory value %s', async oid => {
  const calls = [];
  const seen: unknown[] = [];
  for (const enabled of [false, true]) {
    const h = harness();
    const refetch = h.deps.refetchPr;
    h.deps.refetchPr = async n => ({ ...await refetch(n), baseRefOid: oid });
    if (enabled) h.w.setWriteObserver(write => { seen.push(write); return status => { seen.push(status); }; });
    expect(await h.w.tick(handoff('current-base'))).toEqual({ acted: true, reason: 'merged' });
    expect(h.runCalls).toHaveLength(1);
    expect(h.audits.filter(a => a.event === 'merge-attempted')).toEqual([expect.objectContaining({
      via: 'hand-off', floor: 'local', proof: 'current-base', expectedBaseSha: MAIN, head: HEAD,
    })]);
    calls.push(h.runCalls);
  }
  expect(calls[0]).toEqual(calls[1]);
  expect(seen).toEqual([expect.objectContaining({ writer: 'handoff', expectedMain: MAIN, advisoryMain: oid ?? null }), 'confirmed']);
});
