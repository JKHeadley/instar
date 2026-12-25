/**
 * The weekly-pace skip in pickInternalCallAccount applies to Codex only (Identity hold on
 * #4400, 2026-12-07). The rule was earned on Codex accounts; applied to every framework it
 * also reordered Claude internal calls (sentinels, gates, the fold resolver), which pick from
 * the same shared function. Claude keeps exactly the room-then-reset order it had before.
 */
import { describe, expect, it } from 'vitest';
import { pickInternalCallAccount, weeklyPaceWouldWall } from '../../src/core/SubscriptionPool.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const HOUR = 3_600_000;
// Mon 7 Dec 2026 09:53 PST, the same instant as the Codex pace incident.
const NOW = Date.parse('2026-12-07T17:53:00Z');
const SOON_RESET = '2026-12-10T07:33:00Z'; // ~61.7 h of 168 left
const LATER_RESET = '2026-12-10T09:00:00Z'; // more than one hour later: outside the near-reset group

function acct(id: string, framework: 'claude-code' | 'codex-cli', weekPct: number, resetsAt: string): SubscriptionAccount {
  return {
    id,
    nickname: id,
    email: `${id}@example.com`,
    provider: framework === 'claude-code' ? 'anthropic' : 'openai',
    framework,
    configHome: `/slots/${id}`,
    status: 'active',
    enrolledAt: '2026-08-01T00:00:00Z',
    version: 1,
    lastQuota: { measuredAt: new Date(NOW).toISOString(), sevenDay: { utilizationPct: weekPct, resetsAt } },
  } as SubscriptionAccount;
}

describe('pickInternalCallAccount: the pace skip is Codex-only', () => {
  it('fixture sanity: the soonest-reset account is on pace to wall, the other is not', () => {
    expect(weeklyPaceWouldWall(acct('a', 'claude-code', 70, SOON_RESET), NOW)).toBe(true);
    expect(weeklyPaceWouldWall(acct('b', 'claude-code', 41, LATER_RESET), NOW)).toBe(false);
  });

  it('THE POINT: Claude keeps its reset-first order even when that account is on pace to wall', () => {
    const onPace = acct('claude-soon', 'claude-code', 70, SOON_RESET);
    const roomy = acct('claude-later', 'claude-code', 41, LATER_RESET);
    expect(pickInternalCallAccount([onPace, roomy], 'claude-code', NOW)?.accountId).toBe('claude-soon');
    // Input order does not matter: the same pick either way round.
    expect(pickInternalCallAccount([roomy, onPace], 'claude-code', NOW)?.accountId).toBe('claude-soon');
  });

  it('Claude accounts with the same reset keep the room order (most room first)', () => {
    // Same reset instant: the reset comparator ties, so room decides.
    const full = acct('claude-full', 'claude-code', 80, SOON_RESET);
    const roomy = acct('claude-roomy', 'claude-code', 20, SOON_RESET);
    expect(pickInternalCallAccount([full, roomy], 'claude-code', NOW)?.accountId).toBe('claude-roomy');
  });

  it('Codex control: the same shape still skips the on-pace account', () => {
    const onPace = acct('codex-soon', 'codex-cli', 70, SOON_RESET);
    const roomy = acct('codex-later', 'codex-cli', 41, LATER_RESET);
    expect(pickInternalCallAccount([onPace, roomy], 'codex-cli', NOW)?.accountId).toBe('codex-later');
  });

  it('Codex control: when every account is on pace, order is unchanged', () => {
    const a = acct('codex-a', 'codex-cli', 70, SOON_RESET);
    const b = acct('codex-b', 'codex-cli', 72, LATER_RESET);
    expect(pickInternalCallAccount([a, b], 'codex-cli', NOW)?.accountId).toBe('codex-a');
  });

  it('a mixed pool is filtered by framework first: Claude calls never see Codex accounts', () => {
    const codex = acct('codex-roomy', 'codex-cli', 5, new Date(NOW + 100 * HOUR).toISOString());
    const claude = acct('claude-soon', 'claude-code', 70, SOON_RESET);
    expect(pickInternalCallAccount([codex, claude], 'claude-code', NOW)?.accountId).toBe('claude-soon');
  });
});
