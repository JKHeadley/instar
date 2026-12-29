/**
 * swap-verify-resume — an account swap may say "resumed" only after the
 * restarted session is alive and answering; a resume that does not come up is
 * restored (old account with resume, else fresh) and reported honestly.
 *
 * Live harm (Studio, 11 Dec 2026): a swap answered swapped-and-resumed, the
 * resumed CLI exited 20 s later, and nothing restarted it for 43 minutes.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  QuotaAwareScheduler,
  RESUME_FAILED_NOT_RESTORED,
  RESUME_FAILED_RESTORED_OLD_ACCOUNT,
  RESUME_FAILED_STARTED_FRESH,
  RESUME_FAILED_SUPERSEDED,
  RESUME_SECOND_TRY_KEPT,
  type ResumeCheckFn,
} from '../../src/core/QuotaAwareScheduler.js';
import { checkResumedSession } from '../../src/core/resumedSessionCheck.js';
import { SessionRefresh } from '../../src/core/SessionRefresh.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';
import type { SessionManager } from '../../src/core/SessionManager.js';
import type { StateManager } from '../../src/core/StateManager.js';
import type { TelegramAdapter } from '../../src/messaging/TelegramAdapter.js';
import type { TopicResumeMap } from '../../src/core/TopicResumeMap.js';

const NOW = Date.parse('2026-06-07T00:00:00Z');

function acct(id: string, util: number, framework: SubscriptionAccount['framework'] = 'claude-code'): SubscriptionAccount {
  return {
    id,
    nickname: id,
    provider: framework === 'codex-cli' ? 'openai' : 'anthropic',
    framework,
    configHome: `/h/.claude-${id}`,
    status: 'active',
    lastQuota: { measuredAt: new Date(NOW).toISOString(), windowsListed: ['sevenDay'], sevenDay: { utilizationPct: util, resetsAt: '2026-06-08T00:00:00Z' }, source: 'oauth-usage-endpoint-fallback' } as SubscriptionAccount['lastQuota'],
    enrolledAt: '2026-06-01T00:00:00Z',
    version: 1,
  };
}

type RefreshCall = { sessionName: string; accountId: string; configHome: string; restore?: true; fresh?: boolean; callerClass?: string };

function sched(opts: {
  accounts: SubscriptionAccount[];
  checks: Array<{ ok: true; evidence: string } | { ok: false; detail: string }>;
  refresh?: (o: RefreshCall) => Promise<boolean | { ok: boolean; code?: string; newSessionName?: string; conversationCarried?: boolean }>;
  onReactiveFailed?: (a: unknown) => void;
  onReactiveExecuted?: (a: unknown) => void;
}) {
  const calls: RefreshCall[] = [];
  const checked: string[] = [];
  const checkResumed: ResumeCheckFn = async (name) => {
    checked.push(name);
    const next = opts.checks.shift();
    if (!next) throw new Error('unexpected check');
    return next;
  };
  const s = new QuotaAwareScheduler({
    listAccounts: () => opts.accounts,
    refreshFn: async (o) => { calls.push(o as RefreshCall); return opts.refresh ? opts.refresh(o as RefreshCall) : true; },
    checkResumed,
    antiThrash: {
      readingValid: () => true,
      getKnobs: () => ({ thresholdPct: 90, targetHeadroomPct: 10, minImprovementPct: 5 }),
      resolveEffectiveAccountId: async () => null,
      onReactiveFailed: opts.onReactiveFailed,
      onReactiveExecuted: opts.onReactiveExecuted,
    },
  });
  return { s, calls, checked };
}

describe('swap-verify-resume — QuotaAwareScheduler', () => {
  it('resumed session alive and answering → swapped-and-resumed (and only then)', async () => {
    const executed = vi.fn();
    const { s, calls, checked } = sched({
      accounts: [acct('a', 96), acct('b', 20)],
      checks: [{ ok: true, evidence: 'answering' }],
      refresh: async () => ({ ok: true, newSessionName: 'sess-1' }),
      onReactiveExecuted: executed,
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r).toEqual({ swapped: true, toAccountId: 'b', reason: 'swapped-and-resumed', resumeCheck: 'answering' });
    expect(calls).toHaveLength(1);
    expect(checked).toEqual(['sess-1']);
    expect(executed).toHaveBeenCalledTimes(1);
  });

  it('resumed session exits during settle, old account still eligible → restored on the old account with resume', async () => {
    const failed = vi.fn();
    const executed = vi.fn();
    // Repair swap off a healthy account: the source stays eligible.
    const { s, calls } = sched({
      accounts: [acct('a', 30), acct('b', 20)],
      checks: [{ ok: false, detail: 'exited' }, { ok: true, evidence: 'ready-prompt' }],
      onReactiveFailed: failed,
      onReactiveExecuted: executed,
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW, repairTargetAccountId: 'b' });
    expect(r).toEqual({ swapped: false, toAccountId: 'a', reason: RESUME_FAILED_RESTORED_OLD_ACCOUNT, resumeCheck: 'exited; restore: ready-prompt' });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ sessionName: 'sess-1', accountId: 'a', configHome: '/h/.claude-a', restore: true, callerClass: 'recovery' });
    expect(calls[1].fresh).toBeUndefined();
    expect(executed).not.toHaveBeenCalled();
  });

  it('old account walled (ineligible) → fresh start on an eligible account, never --resume, honest reason + failed ledger row', async () => {
    const failed = vi.fn();
    const executed = vi.fn();
    const { s, calls } = sched({
      accounts: [acct('a', 96), acct('b', 20)],
      checks: [{ ok: false, detail: 'exited' }, { ok: true, evidence: 'answering' }],
      onReactiveFailed: failed,
      onReactiveExecuted: executed,
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r.swapped).toBe(false);
    expect(r.reason).toBe(RESUME_FAILED_STARTED_FRESH);
    expect(r.toAccountId).toBe('b');
    expect(calls[1]).toMatchObject({ accountId: 'b', restore: true, fresh: true });
    expect(executed).not.toHaveBeenCalled();
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ session: 'sess-1', from: 'a', to: 'b', errorClass: RESUME_FAILED_STARTED_FRESH }));
  });

  // The account left is full and the conversation file was seen in the new one.
  const there = { accounts: [acct('a', 96), acct('b', 20)], refresh: async () => ({ ok: true, conversationCarried: true }) };
  const move = { sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW };

  it('old account full, conversation in the new one → a second resume there keeps it, no fresh start', async () => {
    const failed = vi.fn();
    const executed = vi.fn();
    const { s, calls } = sched({
      ...there, checks: [{ ok: false, detail: 'exited' }, { ok: true, evidence: 'ready-prompt' }],
      onReactiveFailed: failed, onReactiveExecuted: executed,
    });
    expect(await s.onQuotaPressure(move)).toEqual({
      swapped: true, toAccountId: 'b', reason: RESUME_SECOND_TRY_KEPT, resumeCheck: 'exited; second try: ready-prompt',
    });
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ accountId: 'b', configHome: '/h/.claude-b', restore: true, callerClass: 'recovery' });
    expect(calls[1].fresh).toBeUndefined();
    expect(executed).toHaveBeenCalledTimes(1);
    expect(failed).not.toHaveBeenCalled();
  });

  it('the second resume fails too → one fresh start, then no more', async () => {
    const { s, calls } = sched({
      ...there, checks: [{ ok: false, detail: 'exited' }, { ok: false, detail: 'never-ready' }, { ok: false, detail: 'exited' }],
    });
    const r = await s.onQuotaPressure(move);
    expect(r).toMatchObject({ swapped: false, reason: RESUME_FAILED_NOT_RESTORED });
    expect(r.resumeCheck).toContain('exited; second try: never-ready');
    expect(calls.map((c) => c.fresh === true)).toEqual([false, false, true]);
  });

  it('a live session takes over before the second resume → nothing else is started', async () => {
    const { s, calls } = sched({
      ...there, checks: [{ ok: false, detail: 'exited' }],
      refresh: async (o) => (o.restore ? { ok: false, code: 'superseded' } : { ok: true, conversationCarried: true }),
    });
    expect((await s.onQuotaPressure(move)).reason).toBe(RESUME_FAILED_SUPERSEDED);
    expect(calls).toHaveLength(2);
  });

  it('restore itself fails → resume-failed-not-restored, never success', async () => {
    const { s } = sched({
      accounts: [acct('a', 96), acct('b', 20)],
      checks: [{ ok: false, detail: 'never-ready' }],
      refresh: async (o) => (o.restore ? { ok: false, code: 'not_telegram_bound' } : true),
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r).toEqual({ swapped: false, toAccountId: null, reason: RESUME_FAILED_NOT_RESTORED, resumeCheck: 'never-ready; restore: not_telegram_bound' });
  });

  it('a live successor already took over → superseded, never success', async () => {
    const { s, calls } = sched({
      accounts: [acct('a', 96), acct('b', 20)],
      checks: [{ ok: false, detail: 'exited' }],
      refresh: async (o) => (o.restore ? { ok: false, code: 'superseded' } : true),
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r).toEqual({ swapped: false, toAccountId: null, reason: RESUME_FAILED_SUPERSEDED, resumeCheck: 'exited; restore: superseded' });
    expect(calls).toHaveLength(2);
  });

  it('restored session also fails its check → not-restored', async () => {
    const { s } = sched({
      accounts: [acct('a', 96), acct('b', 20)],
      checks: [{ ok: false, detail: 'exited' }, { ok: false, detail: 'exited' }],
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r.swapped).toBe(false);
    expect(r.reason).toBe(RESUME_FAILED_NOT_RESTORED);
    expect(r.resumeCheck).toBe('exited; restore: restart-did-not-come-up: exited');
  });

  it('a check that throws is not proof of life → restore path, not success', async () => {
    const calls: RefreshCall[] = [];
    let n = 0;
    const s = new QuotaAwareScheduler({
      listAccounts: () => [acct('a', 96), acct('b', 20)],
      refreshFn: async (o) => { calls.push(o as RefreshCall); return true; },
      checkResumed: async () => { if (n++ === 0) throw new Error('tmux gone'); return { ok: true, evidence: 'answering' }; },
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r.swapped).toBe(false);
    expect(r.reason).toBe(RESUME_FAILED_STARTED_FRESH);
    expect(r.resumeCheck).toContain('check-failed: tmux gone');
  });

  it('no check wired → today\'s behavior unchanged', async () => {
    const s = new QuotaAwareScheduler({ listAccounts: () => [acct('a', 96), acct('b', 20)], refreshFn: async () => true });
    expect(await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW }))
      .toEqual({ swapped: true, toAccountId: 'b', reason: 'swapped-and-resumed' });
  });

  it('a non-Claude framework is not checked (its pane signals differ)', async () => {
    const check = vi.fn();
    const s = new QuotaAwareScheduler({
      listAccounts: () => [acct('a', 96, 'codex-cli'), acct('b', 20, 'codex-cli')],
      refreshFn: async () => true,
      checkResumed: check as unknown as ResumeCheckFn,
    });
    const r = await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r.swapped).toBe(true);
    expect(check).not.toHaveBeenCalled();
  });
});

describe('swap-verify-resume — checkResumedSession', () => {
  const READY = 'some output\n❯ \n  ⏵⏵ bypass permissions on (shift+tab to cycle)';
  const WORKING = 'Thinking…\n  esc to interrupt';
  function clock() {
    let t = 0;
    return { now: () => t, sleep: async (ms: number) => { t += ms; } };
  }

  it('alive and answering past the settle window → ok (answering)', async () => {
    const c = clock();
    const v = await checkResumedSession({ alive: async () => true, pane: () => WORKING }, { ...c, settleMs: 30_000, maxWaitMs: 60_000, pollMs: 3_000 });
    expect(v).toEqual({ ok: true, evidence: 'answering' });
    expect(c.now()).toBeGreaterThanOrEqual(30_000);
  });

  it('alive at the ready prompt past the settle window → ok (ready-prompt)', async () => {
    const c = clock();
    const v = await checkResumedSession({ alive: async () => true, pane: () => READY }, { ...c, settleMs: 30_000, maxWaitMs: 60_000, pollMs: 3_000 });
    expect(v).toEqual({ ok: true, evidence: 'ready-prompt' });
  });

  it('draws its prompt, then exits at 20 s (the incident) → exited, never ok', async () => {
    const c = clock();
    const v = await checkResumedSession(
      { alive: async () => c.now() < 20_000, pane: () => READY },
      { ...c, settleMs: 45_000, maxWaitMs: 90_000, pollMs: 3_000 },
    );
    expect(v).toEqual({ ok: false, detail: 'exited' });
    expect(c.now()).toBe(22_000); // first seen ended at 21 s, and still at the two looks after it
  });

  it('not alive three times within about a second → exited, with the words of the last look', async () => {
    const c = clock();
    const looks: number[] = [];
    const v = await checkResumedSession(
      { alive: async () => { looks.push(c.now()); return false; }, pane: () => null, ended: async () => `pane ended with status 1 at ${c.now()}` }, c,
    );
    expect(v).toEqual({ ok: false, detail: 'exited', reading: 'pane ended with status 1 at 1000' });
    expect(looks).toEqual([0, 500, 1000]);
    const { s, calls } = sched({ accounts: [acct('a', 96), acct('b', 20)], checks: [v, { ok: true, evidence: 'ready-prompt' }], refresh: async () => ({ ok: true, conversationCarried: true }) });
    expect((await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW })).reason).toBe(RESUME_SECOND_TRY_KEPT);
    expect(calls).toHaveLength(2);
  });

  it.each([[[false, true]], [[false, false, true]], [[false, 'indeterminate']]] as Array<[Array<boolean | 'indeterminate'>]>)(
    'only slow to appear (%j, then alive and ready) → ok, not called ended', async (first) => {
      const looks = [...first];
      const ended = vi.fn(async () => 'pane open');
      const v = await checkResumedSession({ alive: async () => looks.shift() ?? true, pane: () => READY, ended }, clock());
      expect(v).toEqual({ ok: true, evidence: 'ready-prompt' });
      expect(ended).not.toHaveBeenCalled();
      const { s, calls } = sched({ accounts: [acct('a', 96), acct('b', 20)], checks: [v], refresh: async () => ({ ok: true, conversationCarried: true }) });
      expect((await s.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW })).reason).toBe('swapped-and-resumed');
      expect(calls).toHaveLength(1); // no second start beside the first
    });

  it('alive but never ready within the bound → never-ready (bounded)', async () => {
    const c = clock();
    const v = await checkResumedSession({ alive: async () => true, pane: () => 'loading…' }, { ...c, settleMs: 30_000, maxWaitMs: 60_000, pollMs: 3_000 });
    expect(v).toEqual({ ok: false, detail: 'never-ready' });
    expect(c.now()).toBeLessThanOrEqual(63_000);
  });

  it('liveness never readable → liveness-unknown, not success', async () => {
    const c = clock();
    const v = await checkResumedSession({ alive: async () => 'indeterminate', pane: () => READY }, { ...c, settleMs: 30_000, maxWaitMs: 60_000, pollMs: 3_000 });
    expect(v).toEqual({ ok: false, detail: 'liveness-unknown' });
  });
});

describe('swap-verify-resume — SessionRefresh.restoreAfterFailedResume', () => {
  function deps(opts: { topicId: number | null; records: Array<Record<string, unknown>>; unbound?: boolean; tmuxExists?: boolean; alive?: (name: string) => boolean; topicHolder?: string | null }) {
    const respawner = vi.fn(async (name: string) => name);
    const unboundRespawner = vi.fn(async (prior: { tmuxSession: string }) => prior.tmuxSession);
    const topicResumeMap = { save: vi.fn(), remove: vi.fn(), findUuidForSession: vi.fn() };
    const sessionManager = {
      killSession: vi.fn(() => true),
      isSessionAlive: vi.fn((name: string) => opts.alive?.(name) ?? false),
      isSessionAliveNonBlocking: vi.fn(async (name: string) => opts.alive?.(name) ?? false),
      tmuxSessionExists: vi.fn(() => opts.tmuxExists === true),
    };
    const state = {
      listSessions: vi.fn((f?: { status?: string }) => opts.records.filter((r) => !f?.status || r.status === f.status)),
    };
    const refresh = new SessionRefresh({
      sessionManager: sessionManager as unknown as SessionManager,
      state: state as unknown as StateManager,
      telegram: { getTopicForSession: vi.fn(() => opts.topicId), getSessionForTopic: vi.fn(() => opts.topicHolder ?? null) } as unknown as TelegramAdapter,
      topicResumeMap: topicResumeMap as unknown as TopicResumeMap,
      respawner,
      ...(opts.unbound ? { unboundRespawner: unboundRespawner as never } : {}),
    });
    return { refresh, respawner, unboundRespawner, topicResumeMap, sessionManager, records: opts.records };
  }

  it('restarts a dead topic session (no running record) fresh: resume entry dropped, respawned on the given account', async () => {
    const d = deps({ topicId: 42, records: [{ id: 's1', tmuxSession: 'echo-x', status: 'failed', startedAt: '2026-12-11T08:00:00Z' }] });
    const r = await d.refresh.restoreAfterFailedResume({ sessionName: 'echo-x', configHome: '/h/b', accountId: 'b', fresh: true });
    expect(r.ok).toBe(true);
    expect(d.topicResumeMap.remove).toHaveBeenCalledWith(42);
    expect(d.respawner).toHaveBeenCalledWith('echo-x', 42, undefined, { configHome: '/h/b', accountId: 'b' });
    expect(d.sessionManager.killSession).not.toHaveBeenCalled();
  });

  it('stops a wedged remnant before restarting it', async () => {
    const d = deps({ topicId: 42, records: [{ id: 's1', tmuxSession: 'echo-x', status: 'running', startedAt: '2026-12-11T08:00:00Z' }] });
    await d.refresh.restoreAfterFailedResume({ sessionName: 'echo-x', configHome: '/h/b', accountId: 'b', fresh: true });
    expect(d.sessionManager.killSession).toHaveBeenCalledWith('s1');
  });

  it('a second resume that hangs is its own session, not a successor: the fresh start after it stops it', async () => {
    const d = deps({ topicId: 42, alive: () => true, records: [{ id: 's0', tmuxSession: 'echo-x', status: 'failed', claudeSessionId: 'c-1', startedAt: '2026-12-11T07:00:00Z' }] });
    d.respawner.mockImplementation(async (name: string) => {
      d.records.splice(0, d.records.length, { id: `s${d.respawner.mock.calls.length}`, tmuxSession: name, status: 'running', claudeSessionId: 'c-1', startedAt: '2026-12-11T08:00:00Z' });
      return name;
    });
    const again = { sessionName: 'echo-x', configHome: '/h/b', accountId: 'b' };
    expect((await d.refresh.restoreAfterFailedResume(again)).ok).toBe(true);
    expect((await d.refresh.restoreAfterFailedResume({ ...again, fresh: true })).ok).toBe(true);
    expect(d.sessionManager.killSession).toHaveBeenCalledWith('s1');
    expect(d.respawner).toHaveBeenCalledTimes(2);
  });

  it('a live successor under the same name → superseded: nothing stopped, nothing respawned', async () => {
    const d = deps({ topicId: 42, alive: () => true, records: [{ id: 's2', tmuxSession: 'echo-x', status: 'running', startedAt: '2026-12-11T08:01:00Z' }] });
    const r = await d.refresh.restoreAfterFailedResume({ sessionName: 'echo-x', configHome: '/h/b', accountId: 'b', fresh: true });
    expect(r).toMatchObject({ ok: false, code: 'superseded' });
    expect(d.sessionManager.killSession).not.toHaveBeenCalled();
    expect(d.respawner).not.toHaveBeenCalled();
    expect(d.topicResumeMap.remove).not.toHaveBeenCalled();
  });

  it('a live successor now holding the topic under another name → superseded, nothing stopped or respawned', async () => {
    const d = deps({
      topicId: 42, topicHolder: 'echo-x-2', alive: (n) => n === 'echo-x-2',
      records: [{ id: 's1', tmuxSession: 'echo-x', status: 'failed', startedAt: '2026-12-11T08:00:00Z' }],
    });
    const r = await d.refresh.restoreAfterFailedResume({ sessionName: 'echo-x', configHome: '/h/b', accountId: 'b', fresh: true });
    expect(r).toMatchObject({ ok: false, code: 'superseded' });
    expect(d.sessionManager.killSession).not.toHaveBeenCalled();
    expect(d.respawner).not.toHaveBeenCalled();
  });

  it('refuses a fresh start of an unbound session (it would be empty) — honest, nothing spawned', async () => {
    const d = deps({ topicId: null, unbound: true, records: [{ id: 's1', tmuxSession: 'echo-disk-steward', status: 'failed', claudeSessionId: 'u-1', startedAt: '2026-12-11T08:00:00Z' }] });
    const r = await d.refresh.restoreAfterFailedResume({ sessionName: 'echo-disk-steward', configHome: '/h/a', accountId: 'a', fresh: true });
    expect(r.ok).toBe(false);
    expect(d.unboundRespawner).not.toHaveBeenCalled();
  });
});

describe('the move route outlasts the resume check (review HARM: generic 30 s cut-off 408d every Claude move)', () => {
  it('POST /subscription-pool/swap gets a timeout covering three checks plus respawn', async () => {
    const { buildRequestTimeoutOverrides, resolveRequestTimeout, SUBSCRIPTION_SWAP_ROUTE_MS } = await import('../../src/server/middleware.js');
    const { RESUME_CHECK_MAX_WAIT_MS } = await import('../../src/core/resumedSessionCheck.js');
    const o = buildRequestTimeoutOverrides();
    expect(o['/subscription-pool/swap']).toBe(SUBSCRIPTION_SWAP_ROUTE_MS);
    expect(SUBSCRIPTION_SWAP_ROUTE_MS).toBeGreaterThan(3 * RESUME_CHECK_MAX_WAIT_MS);
    expect(resolveRequestTimeout('/subscription-pool/swap', 30_000, o, 'POST')).toBe(SUBSCRIPTION_SWAP_ROUTE_MS);
  });
  it('a sibling route keeps the default', async () => {
    const { buildRequestTimeoutOverrides, resolveRequestTimeout } = await import('../../src/server/middleware.js');
    expect(resolveRequestTimeout('/subscription-pool/swap-history', 30_000, buildRequestTimeoutOverrides(), 'POST')).toBe(30_000);
  });
});
