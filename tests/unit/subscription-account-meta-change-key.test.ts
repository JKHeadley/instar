import { describe, it, expect } from 'vitest';
import { accountMetaChangeKey } from '../../src/core/SubscriptionAccountMetaReplicatedStore.js';

const account = (over: Record<string, unknown> = {}, quota: Record<string, unknown> = {}) => (({
  id: 'acct-1',
  nickname: 'One',
  provider: 'anthropic',
  framework: 'claude-code',
  status: 'active',
  lastQuota: {
    fiveHour: { utilizationPct: 40, resetsAt: '2026-12-09T05:00:00.000Z' },
    sevenDay: { utilizationPct: 12, resetsAt: '2026-12-14T00:00:00.000Z' },
    source: 'oauth',
    measuredAt: '2026-12-08T23:00:00.000Z',
    ...quota,
  },
  ...over,
}) as Parameters<typeof accountMetaChangeKey>[0]);

describe('accountMetaChangeKey', () => {
  it('is the same when only the reading time differs', () => {
    expect(accountMetaChangeKey(account({}, { measuredAt: '2026-12-08T23:15:00.000Z' })))
      .toBe(accountMetaChangeKey(account()));
  });

  it('differs when a percentage, a reset time or the status changes', () => {
    const base = accountMetaChangeKey(account());
    expect(accountMetaChangeKey(account({}, { fiveHour: { utilizationPct: 41, resetsAt: '2026-12-09T05:00:00.000Z' } }))).not.toBe(base);
    expect(accountMetaChangeKey(account({}, { fiveHour: { utilizationPct: 40, resetsAt: '2026-12-09T10:00:00.000Z' } }))).not.toBe(base);
    expect(accountMetaChangeKey(account({ status: 'needs-reauth' }))).not.toBe(base);
  });

  it('handles an account with no quota reading', () => {
    expect(accountMetaChangeKey(account({ lastQuota: undefined })))
      .toBe(accountMetaChangeKey(account({ lastQuota: undefined })));
  });
});
