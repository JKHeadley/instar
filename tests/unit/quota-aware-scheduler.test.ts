/**
 * Unit tests for QuotaAwareScheduler (P1.3). Fully hermetic: pure selection +
 * swap orchestration with an injected refreshFn (no sessions, no network).
 * Covers the use-before-reset ordering, eligibility filtering, and — the
 * load-bearing one — the continuity guarantee: a session at a quota wall is
 * resumed on another account, never left dead.
 */

import { describe, it, expect } from 'vitest';
import {
  selectAccount,
  scoreAccount,
  accountAtPressure,
  QuotaAwareScheduler,
} from '../../src/core/QuotaAwareScheduler.js';
import type { SubscriptionAccount, AccountQuotaSnapshot } from '../../src/core/SubscriptionPool.js';

const NOW = Date.parse('2026-06-07T00:00:00Z');

function acct(
  id: string,
  util: number | null,
  resetsAt: string | null,
  status: SubscriptionAccount['status'] = 'active',
): SubscriptionAccount {
  const lastQuota: AccountQuotaSnapshot | null =
    util === null
      ? null
      : { sevenDay: { utilizationPct: util, resetsAt: resetsAt ?? '' }, source: 'oauth-usage-endpoint-fallback' };
  return {
    id,
    nickname: id,
    provider: 'anthropic',
    framework: 'claude-code',
    configHome: `/h/.claude-${id}`,
    status,
    lastQuota,
    enrolledAt: '2026-06-01T00:00:00Z',
    version: 1,
  };
}

function codexAcct(id: string, util: number): SubscriptionAccount {
  return {
    ...acct(id, util, '2026-06-08T00:00:00Z'),
    provider: 'openai',
    framework: 'codex-cli',
    configHome: `/h/.codex-${id}`,
    lastQuota: { sevenDay: { utilizationPct: util, resetsAt: '2026-06-08T00:00:00Z' }, source: 'codex-rollout' },
  };
}

describe('QuotaAwareScheduler — selection', () => {
  it('use-before-reset: among equal headroom, the sooner reset wins', () => {
    const soon = acct('soon', 40, '2026-06-07T06:00:00Z'); // resets in 6h
    const late = acct('late', 40, '2026-06-12T00:00:00Z'); // resets in 5d
    const pick = selectAccount([late, soon], { nowMs: NOW });
    expect(pick?.id).toBe('soon');
    expect(scoreAccount(soon, NOW)).toBeGreaterThan(scoreAccount(late, NOW));
  });

  it('use-before-reset: among equal reset, more headroom wins', () => {
    const empty = acct('empty', 10, '2026-06-07T12:00:00Z');
    const full = acct('full', 80, '2026-06-07T12:00:00Z');
    expect(selectAccount([full, empty], { nowMs: NOW })?.id).toBe('empty');
  });

  it('excludes accounts over the soft threshold', () => {
    const hot = acct('hot', 95, '2026-06-07T12:00:00Z');
    const cool = acct('cool', 50, '2026-06-12T00:00:00Z');
    expect(selectAccount([hot, cool], { nowMs: NOW, softThresholdPct: 90 })?.id).toBe('cool');
    // hot alone → none eligible
    expect(selectAccount([hot], { nowMs: NOW, softThresholdPct: 90 })).toBeNull();
  });

  it('excludes ineligible statuses (rate-limited / needs-reauth / disabled)', () => {
    const rl = acct('rl', 10, '2026-06-07T12:00:00Z', 'rate-limited');
    const na = acct('na', 10, '2026-06-07T12:00:00Z', 'needs-reauth');
    const off = acct('off', 10, '2026-06-07T12:00:00Z', 'disabled');
    expect(selectAccount([rl, na, off], { nowMs: NOW })).toBeNull();
  });

  it('a freshly-enrolled account with no quota data is still selectable', () => {
    const fresh = acct('fresh', null, null);
    expect(selectAccount([fresh], { nowMs: NOW })?.id).toBe('fresh');
  });

  it('honors excludeId (reactive swap never re-picks the exhausted account)', () => {
    const a = acct('a', 20, '2026-06-07T06:00:00Z');
    const b = acct('b', 30, '2026-06-08T00:00:00Z');
    expect(selectAccount([a, b], { nowMs: NOW }, 'a')?.id).toBe('b');
  });

  it('framework-safe selection never crosses Codex and Claude accounts in either direction', () => {
    const claude = acct('claude', 1, '2026-06-07T01:00:00Z');
    const codex = codexAcct('codex', 2);
    expect(selectAccount([claude, codex], { nowMs: NOW, framework: 'codex-cli' })?.id).toBe('codex');
    expect(selectAccount([codex, claude], { nowMs: NOW, framework: 'claude-code' })?.id).toBe('claude');
  });

  it('pure-Claude selection is byte-for-byte unchanged when its framework is supplied', () => {
    const accounts = [acct('a', 60, '2026-06-08T00:00:00Z'), acct('b', 20, '2026-06-07T06:00:00Z')];
    expect(selectAccount(accounts, { nowMs: NOW, framework: 'claude-code' }))
      .toEqual(selectAccount(accounts, { nowMs: NOW }));
  });

  it('accountAtPressure reflects the soft threshold', () => {
    expect(accountAtPressure(acct('x', 92, 'r'), 90)).toBe(true);
    expect(accountAtPressure(acct('x', 88, 'r'), 90)).toBe(false);
  });
});

describe('QuotaAwareScheduler — the continuity guarantee', () => {
  it('reactive swap derives the source framework and refuses a cross-framework alternate', async () => {
    const accounts = [codexAcct('codex-hot', 96), acct('claude-cool', 1, '2026-06-07T01:00:00Z')];
    const sched = new QuotaAwareScheduler({ listAccounts: () => accounts, refreshFn: async () => true });
    const result = await sched.onQuotaPressure({ sessionName: 'codex-session', exhaustedAccountId: 'codex-hot', nowMs: NOW });
    expect(result).toEqual({ swapped: false, toAccountId: null, reason: 'no-eligible-alternate' });
  });

  it('fails closed when neither the session nor exhausted account identifies a framework', async () => {
    const sched = new QuotaAwareScheduler({
      listAccounts: () => [acct('claude', 1, '2026-06-07T01:00:00Z'), codexAcct('codex', 1)],
      refreshFn: async () => true,
    });
    expect(await sched.onQuotaPressure({ sessionName: 'unknown', exhaustedAccountId: 'missing', nowMs: NOW }))
      .toEqual({ swapped: false, toAccountId: null, reason: 'source-framework-unknown' });
  });
  it('swaps a quota-walled session to another account and resumes it', async () => {
    const accounts = [acct('a', 96, '2026-06-12T00:00:00Z'), acct('b', 20, '2026-06-08T00:00:00Z')];
    const refreshed: any[] = [];
    const sched = new QuotaAwareScheduler({
      listAccounts: () => accounts,
      refreshFn: async (o) => { refreshed.push(o); return true; },
    });
    const r = await sched.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r).toEqual({ swapped: true, toAccountId: 'b', reason: 'swapped-and-resumed' });
    // The session was resumed under account b's config home (the swap mechanism).
    expect(refreshed).toHaveLength(1);
    expect(refreshed[0]).toMatchObject({ sessionName: 'sess-1', configHome: '/h/.claude-b', accountId: 'b' });
  });

  it('NO eligible alternate → signals onNoAlternate, does NOT die, no refresh', async () => {
    const accounts = [acct('a', 96, '2026-06-12T00:00:00Z')]; // only the exhausted one
    let noAlt: [string, string] | null = null;
    let refreshCalls = 0;
    const sched = new QuotaAwareScheduler({
      listAccounts: () => accounts,
      refreshFn: async () => { refreshCalls++; return true; },
      onNoAlternate: (s, id) => { noAlt = [s, id]; },
    });
    const r = await sched.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r.swapped).toBe(false);
    expect(r.reason).toBe('no-eligible-alternate');
    expect(noAlt).toEqual(['sess-1', 'a']);
    expect(refreshCalls).toBe(0); // never tried to restart with nowhere to go
  });

  it('refresh failure is reported honestly (not a false success)', async () => {
    const accounts = [acct('a', 96, '2026-06-12T00:00:00Z'), acct('b', 20, '2026-06-08T00:00:00Z')];
    const sched = new QuotaAwareScheduler({
      listAccounts: () => accounts,
      refreshFn: async () => false,
    });
    const r = await sched.onQuotaPressure({ sessionName: 'sess-1', exhaustedAccountId: 'a', nowMs: NOW });
    expect(r).toEqual({ swapped: false, toAccountId: 'b', reason: 'refresh-failed' });
  });

  it('placeNewSession picks the optimal account for a fresh session', () => {
    const accounts = [acct('a', 70, '2026-06-12T00:00:00Z'), acct('b', 70, '2026-06-07T06:00:00Z')];
    const sched = new QuotaAwareScheduler({ listAccounts: () => accounts, refreshFn: async () => true });
    expect(sched.placeNewSession(NOW, 'claude-code')?.id).toBe('b'); // sooner reset, same headroom
  });

  // ── round-9 (lessons): a PERMANENTLY-unknown-quota account must not
  // out-rank an account that has a real reading. grok-build has no usage
  // command at all, so `lastQuota` stays null forever and headroom scoring
  // reads it as 100% empty — the framework scoping is what stops that from
  // becoming "the unreadable account always wins".
  it('an unobservable-quota grok account never wins a claude-code placement', () => {
    const claude = acct('claude-hot', 85, '2026-06-12T00:00:00Z'); // real reading, nearly full
    const grok: SubscriptionAccount = {
      ...acct('grok-unknown', null, null),
      framework: 'grok-build',
      provider: 'xai',
      configHome: '/h/.grok',
    };
    const sched = new QuotaAwareScheduler({
      listAccounts: () => [claude, grok],
      refreshFn: async () => true,
    });
    // Scored purely on headroom the grok account looks emptiest — selection
    // must still be framework-scoped.
    expect(sched.placeNewSession(NOW, 'claude-code')?.id).toBe('claude-hot');
    expect(sched.placeNewSession(NOW, 'grok-build')?.id).toBe('grok-unknown');
  });
});

// Either-window pressure (the gap surfaced in live testing 2026-06-07): an
// account is "at pressure" when EITHER the 5-hour OR the weekly window crosses
// the threshold — the 5-hour limit blocks independently of the weekly.
function acct2(
  id: string,
  fiveHourPct: number,
  weeklyPct: number,
  resetsAt = '2026-06-12T00:00:00Z',
): SubscriptionAccount {
  return {
    id, nickname: id, provider: 'anthropic', framework: 'claude-code',
    configHome: `/h/.claude-${id}`, status: 'active',
    lastQuota: {
      fiveHour: { utilizationPct: fiveHourPct, resetsAt },
      sevenDay: { utilizationPct: weeklyPct, resetsAt },
      source: 'oauth-usage-endpoint-fallback',
    },
    enrolledAt: '2026-06-01T00:00:00Z', version: 1,
  };
}

describe('QuotaAwareScheduler — either-window pressure', () => {
  it('at pressure when the 5-HOUR window is maxed even if weekly has room', () => {
    expect(accountAtPressure(acct2('x', 95, 40), 90)).toBe(true);
  });
  it('at pressure when the WEEKLY window is maxed even if 5-hour has room', () => {
    expect(accountAtPressure(acct2('x', 10, 95), 90)).toBe(true);
  });
  it('NOT at pressure when BOTH windows are below the threshold', () => {
    expect(accountAtPressure(acct2('x', 80, 88), 90)).toBe(false);
  });
  it('selection excludes an account maxed on 5-hour, picks the one with room on both', () => {
    const hot = acct2('hot', 95, 40);   // 5h maxed
    const cool = acct2('cool', 30, 50); // both fine
    expect(selectAccount([hot, cool], { nowMs: NOW, softThresholdPct: 90 })?.id).toBe('cool');
    expect(selectAccount([hot], { nowMs: NOW, softThresholdPct: 90 })).toBeNull();
  });
});

// CMT-3221: a banked reset credit expiring first is the earlier use-by date for urgency.
describe('QuotaAwareScheduler — banked reset credit urgency', () => {
  it('urgency follows the credit expiry when it is the earliest date', () => {
    const late = acct('late', 40, '2026-06-12T00:00:00Z'); // resets in 5d
    const banked: SubscriptionAccount = {
      ...late,
      id: 'banked',
      lastQuota: { ...late.lastQuota!, resetCredits: { available: 1, expiresAt: ['2026-06-07T06:00:00.000Z'] } }, // expires in 6h
    };
    const soon = acct('soon', 40, '2026-06-07T06:00:00Z'); // resets in 6h
    expect(scoreAccount(banked, NOW)).toBeGreaterThan(scoreAccount(late, NOW));
    expect(scoreAccount(banked, NOW)).toBeCloseTo(scoreAccount(soon, NOW));
    // An expired credit adds nothing.
    const expired: SubscriptionAccount = {
      ...late,
      lastQuota: { ...late.lastQuota!, resetCredits: { available: 1, expiresAt: ['2026-06-06T00:00:00.000Z'] } },
    };
    expect(scoreAccount(expired, NOW)).toBe(scoreAccount(late, NOW));
  });
});
