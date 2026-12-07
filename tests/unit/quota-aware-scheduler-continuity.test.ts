/**
 * Account-move continuity §3/§4 at the QuotaAwareScheduler funnel
 * (docs/specs/account-move-continuity-repair.md): the continuity state shapes
 * the swap reason, a pre-stop refusal or deferral never writes reactive ledger
 * rows, waits read as `outcome: 'deferred'`, and the server-side evidence and
 * the stranded flag pass through to the refresh.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  QuotaAwareScheduler,
  isContinuityRefusal,
  isContinuityWait,
  type RefreshFn,
  type QuotaSwapAntiThrashHooks,
} from '../../src/core/QuotaAwareScheduler.js';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';
import type { SourceCannotServe } from '../../src/core/moveContinuity.js';

const NOW = Date.parse('2026-06-07T00:00:00Z');

function acct(id: string, util: number): SubscriptionAccount {
  const lastQuota: AccountQuotaSnapshot = {
    sevenDay: { utilizationPct: util, resetsAt: '2026-06-08T00:00:00Z' },
    source: 'oauth-usage-endpoint-fallback',
  };
  return {
    id,
    nickname: id,
    email: `${id}@example.com`,
    provider: 'anthropic',
    framework: 'claude-code',
    configHome: `/h/.claude-${id}`,
    status: 'active',
    lastQuota,
    enrolledAt: '2026-06-01T00:00:00Z',
    version: 1,
  };
}

const ACCOUNTS = () => [acct('a', 96), acct('b', 20)];

function hooks() {
  const h = {
    readingValid: vi.fn(() => true),
    getKnobs: vi.fn(() => ({ thresholdPct: 90, targetHeadroomPct: 10, minImprovementPct: 5 })),
    resolveEffectiveAccountId: vi.fn(async () => 'a'),
    onReactiveExecuted: vi.fn(),
    onReactiveFailed: vi.fn(),
    onReactiveRateCapRefusal: vi.fn(),
  } satisfies QuotaSwapAntiThrashHooks;
  return h;
}

function sched(refresh: Awaited<ReturnType<RefreshFn>>) {
  const at = hooks();
  const refreshFn = vi.fn<RefreshFn>(async () => refresh);
  const s = new QuotaAwareScheduler({ listAccounts: ACCOUNTS, refreshFn, antiThrash: at });
  return { s, at, refreshFn };
}

const reactive = (s: QuotaAwareScheduler, extra: Partial<Parameters<QuotaAwareScheduler['onQuotaPressure']>[0]> = {}) =>
  s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW, ...extra });

describe('QuotaAwareScheduler continuity — the swap reason follows the continuity state', () => {
  it("only 'resumed' yields swapped-and-resumed", async () => {
    const { s, at } = sched({ ok: true, continuity: 'resumed' });
    const r = await reactive(s);
    expect(r).toEqual({ swapped: true, toAccountId: 'b', reason: 'swapped-and-resumed', continuity: 'resumed' });
    expect(at.onReactiveExecuted).toHaveBeenCalledTimes(1);
  });

  it.each(['pending', 'fresh', 'unknown'] as const)("'%s' → swapped-%s, still swapped:true", async (state) => {
    const { s, at } = sched({ ok: true, continuity: state });
    const r = await reactive(s);
    expect(r).toEqual({ swapped: true, toAccountId: 'b', reason: `swapped-${state}`, continuity: state });
    expect(at.onReactiveExecuted).toHaveBeenCalledTimes(1);
  });

  it('legacy boolean true → swapped-unknown', async () => {
    const { s } = sched(true);
    expect(await reactive(s)).toEqual({ swapped: true, toAccountId: 'b', reason: 'swapped-unknown', continuity: 'unknown' });
  });

  it('an object result without continuity → swapped-unknown', async () => {
    const { s } = sched({ ok: true });
    expect(await reactive(s)).toMatchObject({ swapped: true, reason: 'swapped-unknown', continuity: 'unknown' });
  });
});

describe('QuotaAwareScheduler continuity — refusals and waits write no reactive rows', () => {
  it.each(['deferred:no-wall-evidence', 'placement-failed:busy-at-stop'])(
    "'%s' → outcome 'deferred', onReactiveFailed NOT called",
    async (code) => {
      const { s, at } = sched({ ok: false, code });
      const r = await reactive(s);
      expect(r).toEqual({ swapped: false, toAccountId: 'b', reason: code, outcome: 'deferred' });
      expect(at.onReactiveFailed).not.toHaveBeenCalled();
      expect(at.onReactiveRateCapRefusal).not.toHaveBeenCalled();
      expect(at.onReactiveExecuted).not.toHaveBeenCalled();
    },
  );

  it("'placement-failed:no-session-id' → no outcome field, no reactive rows", async () => {
    const { s, at } = sched({ ok: false, code: 'placement-failed:no-session-id' });
    const r = await reactive(s);
    expect(r).toEqual({ swapped: false, toAccountId: 'b', reason: 'placement-failed:no-session-id' });
    expect(r).not.toHaveProperty('outcome');
    expect(at.onReactiveFailed).not.toHaveBeenCalled();
  });

  it('an ordinary refresh failure still writes the reactive failed row (the boundary)', async () => {
    const { s, at } = sched({ ok: false, code: 'refresh-failed' });
    const r = await reactive(s);
    expect(r).toEqual({ swapped: false, toAccountId: 'b', reason: 'refresh-failed' });
    expect(at.onReactiveFailed).toHaveBeenCalledTimes(1);
    expect(at.onReactiveFailed.mock.calls[0][0]).toMatchObject({ session: 'sess-1', from: 'a', to: 'b', errorClass: 'refresh-failed' });
  });

  it('isContinuityRefusal / isContinuityWait classify on both sides', () => {
    expect(isContinuityRefusal('placement-failed:no-session-id')).toBe(true);
    expect(isContinuityRefusal('deferred:no-wall-evidence')).toBe(true);
    expect(isContinuityRefusal('session-busy')).toBe(false);
    expect(isContinuityRefusal(undefined)).toBe(false);
    expect(isContinuityWait('deferred:no-wall-evidence')).toBe(true);
    expect(isContinuityWait('placement-failed:busy-at-stop')).toBe(true);
    expect(isContinuityWait('placement-failed:no-session-id')).toBe(false);
    expect(isContinuityWait('rate_limited')).toBe(false);
  });
});

describe('QuotaAwareScheduler continuity — which moves write reactive rows', () => {
  it("callerClass 'interactive-refresh' writes no reactive rows on success or failure", async () => {
    const ok = sched({ ok: true, continuity: 'pending' });
    expect(await reactive(ok.s, { callerClass: 'interactive-refresh' })).toMatchObject({ swapped: true, reason: 'swapped-pending' });
    expect(ok.at.onReactiveExecuted).not.toHaveBeenCalled();
    expect(ok.refreshFn.mock.calls[0][0].callerClass).toBe('interactive-refresh');

    const bad = sched({ ok: false, code: 'refresh-failed' });
    await reactive(bad.s, { callerClass: 'interactive-refresh' });
    expect(bad.at.onReactiveFailed).not.toHaveBeenCalled();
  });

  it('an explicit targetAccountId (even with callerClass reactive-swap) writes no reactive rows', async () => {
    const ok = sched({ ok: true, continuity: 'pending' });
    const r = await reactive(ok.s, { targetAccountId: 'b', callerClass: 'reactive-swap' });
    expect(r).toMatchObject({ swapped: true, toAccountId: 'b' });
    expect(ok.refreshFn).toHaveBeenCalledTimes(1);
    expect(ok.at.onReactiveExecuted).not.toHaveBeenCalled();

    const bad = sched({ ok: false, code: 'refresh-failed' });
    await reactive(bad.s, { targetAccountId: 'b', callerClass: 'reactive-swap' });
    expect(bad.refreshFn).toHaveBeenCalledTimes(1);
    expect(bad.at.onReactiveFailed).not.toHaveBeenCalled();
  });

  it('a true reactive move (no target, reactive class) writes the executed row', async () => {
    const { s, at } = sched({ ok: true, continuity: 'pending' });
    await reactive(s, { callerClass: 'reactive-swap' });
    expect(at.onReactiveExecuted).toHaveBeenCalledWith({ session: 'sess-1', from: 'a', to: 'b', nowMs: NOW });
  });
});

describe('QuotaAwareScheduler continuity — pass-through to the refresh', () => {
  it('sourceCannotServe and strandedEligible reach refreshFn', async () => {
    const ev: SourceCannotServe = { kind: 'usage-wall', observedAt: '2026-06-06T23:59:00.000Z' };
    const { s, refreshFn } = sched({ ok: true, continuity: 'pending' });
    await reactive(s, { sourceCannotServe: ev, strandedEligible: true });
    expect(refreshFn.mock.calls[0][0]).toMatchObject({
      sessionName: 'sess-1', accountId: 'b', callerClass: 'reactive-swap', sourceCannotServe: ev, strandedEligible: true,
    });
  });

  it('absent evidence and an unset stranded flag are not passed at all', async () => {
    const { s, refreshFn } = sched({ ok: true, continuity: 'pending' });
    await reactive(s);
    const arg = refreshFn.mock.calls[0][0];
    expect(arg).not.toHaveProperty('sourceCannotServe');
    expect(arg).not.toHaveProperty('strandedEligible');
  });

  it('strandedEligible:false is not passed (only true is)', async () => {
    const { s, refreshFn } = sched({ ok: true, continuity: 'pending' });
    await reactive(s, { strandedEligible: false });
    expect(refreshFn.mock.calls[0][0]).not.toHaveProperty('strandedEligible');
  });
});
