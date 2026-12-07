/**
 * Round 2 (reviewer blocker): an account swap of an Antigravity session lands only on an
 * account the gates admit. QuotaAwareScheduler.onQuotaPressure skips targets the gate would
 * refuse (never read, closed, walled) and refuses every Antigravity swap while no admission
 * check is wired; agySwapTargetRow/agySwapTargetAdmitted are the server-side pieces.
 */
import { describe, it, expect } from 'vitest';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';
import { QuotaAwareScheduler, AGY_SWAP_GATES_NOT_READY, AGY_SWAP_TARGET_NOT_ADMITTED } from '../../src/core/QuotaAwareScheduler.js';
import { agySwapTargetRow, agySwapTargetAdmitted } from '../../src/providers/adapters/antigravity-cli/transport/agySessionPlacement.js';
import type { AntigravityQuotaGate } from '../../src/providers/adapters/antigravity-cli/quotaFailover.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const iso = (m: number) => new Date(NOW + m * 60_000).toISOString();
function agyQuota(fiveRemaining: number, weekRemaining: number): AccountQuotaSnapshot {
  return {
    source: 'antigravity-usage-page',
    measuredAt: iso(-10),
    groups: { gemini: { fiveHour: { utilizationPct: 100 - fiveRemaining, resetsAt: iso(300) }, sevenDay: { utilizationPct: 100 - weekRemaining, resetsAt: iso(7 * 24 * 60) } } },
  } as AccountQuotaSnapshot;
}
function acct(id: string, framework: SubscriptionAccount['framework'], lastQuota: AccountQuotaSnapshot | null, over: Partial<SubscriptionAccount> = {}): SubscriptionAccount {
  return {
    id, nickname: id, email: `${id}@example.com`, provider: framework === 'antigravity-cli' ? 'google' : 'anthropic',
    framework, configHome: `/homes/${id}`, status: 'active', lastQuota, enrolledAt: iso(-100000), version: 1, ...over,
  } as SubscriptionAccount;
}

describe('QuotaAwareScheduler.onQuotaPressure: Antigravity targets must be admitted', () => {
  const pool = () => [
    acct('agy-1', 'antigravity-cli', agyQuota(5, 90)),
    acct('agy-never-read', 'antigravity-cli', agyQuota(99, 99)), // best by quota, but the gate refuses it
    acct('agy-2', 'antigravity-cli', agyQuota(60, 90)),
  ];

  it('skips a target the gate would not admit and lands on an admitted one', async () => {
    const calls: string[] = [];
    const s = new QuotaAwareScheduler({
      listAccounts: pool,
      refreshFn: async (o) => { calls.push(o.accountId); return true; },
      agyTargetAdmitted: (a) => a.id !== 'agy-never-read',
    });
    const r = await s.onQuotaPressure({ sessionName: 'agy-s', exhaustedAccountId: 'agy-1', nowMs: NOW });
    expect(r).toMatchObject({ swapped: true, toAccountId: 'agy-2' });
    expect(calls).toEqual(['agy-2']);
  });

  it('every target refused (never read, closed) ⇒ no swap, nothing respawned', async () => {
    const calls: string[] = [];
    const s = new QuotaAwareScheduler({
      listAccounts: pool,
      refreshFn: async (o) => { calls.push(o.accountId); return true; },
      agyTargetAdmitted: () => false,
    });
    const r = await s.onQuotaPressure({ sessionName: 'agy-s', exhaustedAccountId: 'agy-1', nowMs: NOW });
    expect(r.swapped).toBe(false);
    expect(calls).toEqual([]);
  });

  it('a proactive explicit target the gate refuses is refused by name', async () => {
    const calls: string[] = [];
    const s = new QuotaAwareScheduler({
      listAccounts: pool,
      refreshFn: async (o) => { calls.push(o.accountId); return true; },
      agyTargetAdmitted: (a) => a.id !== 'agy-never-read',
    });
    const r = await s.onQuotaPressure({ sessionName: 'agy-s', exhaustedAccountId: 'agy-1', nowMs: NOW, targetAccountId: 'agy-never-read' });
    expect(r).toEqual({ swapped: false, toAccountId: 'agy-never-read', reason: AGY_SWAP_TARGET_NOT_ADMITTED });
    expect(calls).toEqual([]);
  });

  it('no admission check wired ⇒ an Antigravity swap is refused (never an ungated pick)', async () => {
    const calls: string[] = [];
    const s = new QuotaAwareScheduler({ listAccounts: pool, refreshFn: async (o) => { calls.push(o.accountId); return true; } });
    const r = await s.onQuotaPressure({ sessionName: 'agy-s', exhaustedAccountId: 'agy-1', nowMs: NOW });
    expect(r).toEqual({ swapped: false, toAccountId: null, reason: AGY_SWAP_GATES_NOT_READY });
    expect(calls).toEqual([]);
  });

  it('a throwing admission check is a refusal', async () => {
    const s = new QuotaAwareScheduler({
      listAccounts: pool,
      refreshFn: async () => true,
      agyTargetAdmitted: () => { throw new Error('boom'); },
    });
    const r = await s.onQuotaPressure({ sessionName: 'agy-s', exhaustedAccountId: 'agy-1', nowMs: NOW });
    expect(r.swapped).toBe(false);
  });

  it('a respawn the gates re-placed reports the account actually used (replaced, with the one asked for)', async () => {
    const executed: unknown[] = [];
    const logs: string[] = [];
    const s = new QuotaAwareScheduler({
      listAccounts: pool,
      refreshFn: async () => ({ ok: true, accountId: 'agy-3' }),
      agyTargetAdmitted: (a) => a.id !== 'agy-never-read',
      antiThrash: { onReactiveExecuted: (a: unknown) => { executed.push(a); } } as never,
      logger: { log: (m) => logs.push(m), warn: () => {} },
    });
    const r = await s.onQuotaPressure({ sessionName: 'agy-s', exhaustedAccountId: 'agy-1', nowMs: NOW });
    expect(r).toEqual({ swapped: true, toAccountId: 'agy-3', reason: 'swapped-unknown', continuity: 'unknown', replaced: true, requestedAccountId: 'agy-2' });
    expect(executed).toEqual([{ session: 'agy-s', from: 'agy-1', to: 'agy-3', nowMs: NOW }]);
    expect(logs.join('\n')).toContain('moved to agy-3 (asked for agy-2');
  });

  it('landing on the requested account reports it plainly (no replaced flag)', async () => {
    const s = new QuotaAwareScheduler({
      listAccounts: pool,
      refreshFn: async () => ({ ok: true, accountId: 'agy-2' }),
      agyTargetAdmitted: (a) => a.id !== 'agy-never-read',
    });
    expect(await s.onQuotaPressure({ sessionName: 'agy-s', exhaustedAccountId: 'agy-1', nowMs: NOW }))
      .toEqual({ swapped: true, toAccountId: 'agy-2', reason: 'swapped-unknown', continuity: 'unknown' });
  });

  it('a Claude swap is untouched by the Antigravity check', async () => {
    const calls: string[] = [];
    const s = new QuotaAwareScheduler({
      listAccounts: () => [
        acct('claude-1', 'claude-code', { measuredAt: iso(-1), fiveHour: { utilizationPct: 99, resetsAt: iso(60) } } as AccountQuotaSnapshot),
        acct('claude-2', 'claude-code', { measuredAt: iso(-1), fiveHour: { utilizationPct: 10, resetsAt: iso(60) } } as AccountQuotaSnapshot),
      ],
      refreshFn: async (o) => { calls.push(o.accountId); return true; },
    });
    const r = await s.onQuotaPressure({ sessionName: 'c-s', exhaustedAccountId: 'claude-1', nowMs: NOW });
    expect(r.swapped).toBe(true);
    expect(calls).toEqual(['claude-2']);
  });
});

describe('agySwapTargetRow', () => {
  const rows = [acct('agy-1', 'antigravity-cli', null), acct('agy-2', 'antigravity-cli', null), acct('claude-1', 'claude-code', null, { configHome: '/homes/agy-3' })];
  it('by account id when given', () => {
    expect(agySwapTargetRow(rows, { configHome: '/elsewhere', accountId: 'agy-2' })?.id).toBe('agy-2');
    expect(agySwapTargetRow(rows, { configHome: '/homes/agy-1', accountId: 'claude-1' })).toBeNull();
  });
  it('by home otherwise; a home with no Antigravity row is null', () => {
    expect(agySwapTargetRow(rows, { configHome: '/homes/agy-1' })?.id).toBe('agy-1');
    expect(agySwapTargetRow(rows, { configHome: '/homes/agy-3' })).toBeNull();
    expect(agySwapTargetRow(rows, { configHome: '/homes/stray' })).toBeNull();
  });
});

describe('agySwapTargetAdmitted', () => {
  const gateSaying = (admit: boolean, seen: unknown[] = []) => ({
    peek: (_a: unknown, run: unknown, _n: number, opts: unknown) => { seen.push({ run, opts }); return admit ? { admit: true, basis: 'reading' } : { admit: false, reason: 'never-read:interactive' }; },
  }) as unknown as AntigravityQuotaGate;
  it('a dry-run peek decides: nothing reserved or settled', () => {
    const seen: unknown[] = [];
    expect(agySwapTargetAdmitted(acct('agy-1', 'antigravity-cli', null), NOW, gateSaying(true, seen))).toBe(true);
    expect(seen).toEqual([{ run: { lane: 'session', work: { kind: 'conversation', principal: 'owner', sessionConfirmedLive: true } }, opts: { dryRun: true, silent: true, untilWall: true } }]);
  });
  it('refused by the gate, unusable, another framework, or a throwing gate ⇒ false', () => {
    expect(agySwapTargetAdmitted(acct('agy-1', 'antigravity-cli', null), NOW, gateSaying(false))).toBe(false);
    expect(agySwapTargetAdmitted(acct('agy-1', 'antigravity-cli', null, { status: 'rate-limited' }), NOW, gateSaying(true))).toBe(false);
    expect(agySwapTargetAdmitted(acct('c', 'claude-code', null), NOW, gateSaying(true))).toBe(false);
    expect(agySwapTargetAdmitted(acct('agy-1', 'antigravity-cli', null), NOW, { peek: () => { throw new Error('x'); } } as unknown as AntigravityQuotaGate)).toBe(false);
  });
});
