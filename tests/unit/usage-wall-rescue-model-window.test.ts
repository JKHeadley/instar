/**
 * usage-wall-rescue — the Fable model window (11 Dec 2026).
 *
 * The Chief of Staff (a Fable session) stopped at "You've hit your Fable limit"
 * on sagemind-adriana, whose reading was weekly 82% but fable 100%. The rescue's
 * check counted only the 5-hour and weekly windows, read "the account has room"
 * (source-not-walled) at 14:25 and 14:37, and left the session stopped until the
 * Fable reset, about 22 hours away. It was moved by hand at 14:39.
 *
 * Both sides of the boundary (Chief 3c7b2ff1): a full Fable window corroborates
 * the wall for a session running Fable; it does NOT for a session on another
 * model, so a Sonnet or Opus session is never moved for a Fable wall.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  UsageWallRescue,
  wallUtilization,
  WALL_NOTICE_MOVING,
  type UsageWallRescueDeps,
} from '../../src/core/UsageWallRescue.js';
import type { SubscriptionAccount } from '../../src/core/SubscriptionPool.js';

const NOW = Date.parse('2026-12-11T22:30:00Z');
const FRESH = new Date(NOW - 5 * 60_000).toISOString();

function acct(id: string, weekly: number, fable?: number, extra: Record<string, unknown> = {}): SubscriptionAccount {
  return {
    id,
    nickname: id,
    email: `${id}@example.com`,
    provider: 'anthropic',
    framework: 'claude-code',
    configHome: `/h/.claude-${id}`,
    status: 'active',
    lastQuota: {
      sevenDay: { utilizationPct: weekly, resetsAt: '2026-12-12T20:59:59Z' },
      ...(fable === undefined ? {} : { fable: { utilizationPct: fable, resetsAt: '2026-12-12T20:59:59Z' } }),
      measuredAt: FRESH,
      ...extra,
    },
  } as SubscriptionAccount;
}

function makeRescue(model: string | null, source: SubscriptionAccount) {
  const accounts = [source, acct('roomy', 10, 5), acct('mid', 40, 30)];
  const swap = vi.fn(async (a: { exhaustedAccountId: string }) => ({
    swapped: true,
    toAccountId: accounts.find((x) => x.id !== a.exhaustedAccountId)!.id,
    reason: 'swapped-and-resumed',
  }));
  const deps: UsageWallRescueDeps = {
    notifyUser: () => true,
    readConfig: () => ({ wallRescue: { enabled: true } }),
    listAccounts: () => accounts,
    getSession: (n) => (n === 's1' ? { subscriptionAccountId: source.id, framework: 'claude-code', model } : undefined),
    configHomeForSession: () => undefined,
    resolveDefaultAccountId: async () => null,
    swap,
    now: () => NOW,
  } as UsageWallRescueDeps;
  return { rescue: new UsageWallRescue(deps), swap };
}

describe('wall rescue counts the Fable window only for a Fable session', () => {
  it('a Fable session walled on a full Fable window with weekly under the line is moved (the 11 Dec case)', async () => {
    const { rescue, swap } = makeRescue('claude-fable-5-2', acct('adriana', 82, 100));
    expect(await rescue.onUsageWall('s1')).toBe('swapped');
    expect(swap).toHaveBeenCalledTimes(1);
    expect(swap.mock.calls[0][0]).toMatchObject({ exhaustedAccountId: 'adriana' });
  });

  it('a Sonnet session on the same account is NOT moved for the Fable window', async () => {
    const { rescue, swap } = makeRescue('claude-sonnet-5-5', acct('adriana', 82, 100));
    expect(await rescue.onUsageWall('s1')).toBe('source-not-walled');
    expect(swap).not.toHaveBeenCalled();
  });

  it('an Opus session on the same account is NOT moved for the Fable window', async () => {
    const { rescue, swap } = makeRescue('claude-opus-5-5', acct('adriana', 82, 100));
    expect(await rescue.onUsageWall('s1')).toBe('source-not-walled');
    expect(swap).not.toHaveBeenCalled();
  });

  it('a session with no recorded model keeps the old reading (weekly only)', async () => {
    const { rescue, swap } = makeRescue(null, acct('adriana', 82, 100));
    expect(await rescue.onUsageWall('s1')).toBe('source-not-walled');
    expect(swap).not.toHaveBeenCalled();
  });

  it('a Fable session whose Fable window has room is still held (the banner is not corroborated)', async () => {
    const { rescue, swap } = makeRescue('claude-fable-5-2', acct('adriana', 82, 40));
    expect(await rescue.onUsageWall('s1')).toBe('source-not-walled');
    expect(swap).not.toHaveBeenCalled();
  });

  it('a Fable reading the poller could not measure (fableUnknown) is never counted', async () => {
    const { rescue, swap } = makeRescue('claude-fable-5-2', acct('adriana', 82, 100, { fableUnknown: true }));
    expect(await rescue.onUsageWall('s1')).toBe('source-not-walled');
    expect(swap).not.toHaveBeenCalled();
  });

  it('a full weekly window still corroborates for every model, as before', async () => {
    const { rescue, swap } = makeRescue('claude-sonnet-5-5', acct('adriana', 100, 10));
    expect(await rescue.onUsageWall('s1')).toBe('swapped');
    expect(swap).toHaveBeenCalledTimes(1);
  });

  it('the standby wording agrees with the move: "being moved" for Fable, nothing for Sonnet', () => {
    expect(makeRescue('claude-fable-5-2', acct('adriana', 82, 100)).rescue.describeWall('s1')).toBe(WALL_NOTICE_MOVING);
    expect(makeRescue('claude-sonnet-5-5', acct('adriana', 82, 100)).rescue.describeWall('s1')).toBeNull();
  });
});

describe('wallUtilization', () => {
  it('takes the Fable window into the max only for a Fable model', () => {
    const a = acct('adriana', 82, 100);
    expect(wallUtilization(a, 'claude-fable-5-2')).toBe(100);
    expect(wallUtilization(a, 'claude-sonnet-5-5')).toBe(82);
    expect(wallUtilization(a, null)).toBe(82);
    expect(wallUtilization(a)).toBe(82);
    expect(wallUtilization(acct('x', 82), 'claude-fable-5-2')).toBe(82);
  });
});
