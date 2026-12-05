/**
 * antigravity-ai-pro-lane §6.3 — the reading-to-snapshot mapping and the
 * replicated-store validator for the new `groups` field. Both sides of each
 * boundary: a known window, an unknown window (never 0 or 100), a full window
 * with no reset time, and malformed shapes a peer must not be able to smuggle.
 */
import { describe, it, expect } from 'vitest';
import {
  parseAntigravityUsagePage,
  antigravityReadingToSnapshot,
} from '../../src/providers/adapters/antigravity-cli/usagePage.js';
import {
  subscriptionAccountMetaStoreSchema,
  projectAccountToMeta,
} from '../../src/core/SubscriptionAccountMetaReplicatedStore.js';
import { SUBSCRIPTION_FRAMEWORKS, SUBSCRIPTION_QUOTA_SOURCES } from '../../src/core/subscriptionEnums.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PAGE =
  'Settings Justin Headley owner@example.com Models & Usage Plan Your plan: Google AI Pro You can upgrade ' +
  'Gemini Models Weekly Limit Remaining You have used some of your weekly limit, it will fully refresh in 6 days, 23 hours. 99% ' +
  'Five Hour Limit Remaining You have used some of your 5-hour limit, it will fully refresh in 4 hours, 57 minutes. 99.79% ' +
  'Claude and GPT models Weekly Limit Remaining 100% Five Hour Limit Remaining 100%';
const NOW = Date.parse('2026-12-02T04:16:00.000Z');
const MEASURED = new Date(NOW).toISOString();

const ctx = { countDroppedField: () => {}, countJailReject: () => {} };
const validate = (raw: Record<string, unknown>) => subscriptionAccountMetaStoreSchema.validate(raw, ctx);

function good() {
  const r = parseAntigravityUsagePage(PAGE, 'owner@example.com', NOW);
  if (!r.ok) throw new Error('fixture did not parse');
  return r;
}

describe('enum values', () => {
  it('adds the framework and the quota source', () => {
    expect(SUBSCRIPTION_FRAMEWORKS).toContain('antigravity-cli');
    expect(SUBSCRIPTION_QUOTA_SOURCES).toContain('antigravity-usage-page');
  });
});

describe('the pool holds antigravity-cli rows (parity; downgrade safety is the forward-compatible skip)', () => {
  it('adds one, stores its page snapshot, and keeps it after a reload', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-pool-'));
    try {
      const pool = new SubscriptionPool({ stateDir: dir });
      pool.addFixture({
        id: 'antigravity-cli-1', nickname: 'agy', email: 'owner@example.com', provider: 'google',
        framework: 'antigravity-cli', configHome: path.join(dir, '.agy'),
      });
      pool.update('antigravity-cli-1', { lastQuota: antigravityReadingToSnapshot(good(), MEASURED) });
      const reloaded = new SubscriptionPool({ stateDir: dir });
      const acct = reloaded.get('antigravity-cli-1');
      expect(acct?.framework).toBe('antigravity-cli');
      expect(acct?.lastQuota?.source).toBe('antigravity-usage-page');
      expect(acct?.lastQuota?.groups?.gemini?.sevenDay).toEqual(expect.objectContaining({ utilizationPct: 1 }));
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/antigravity-quota-snapshot.test.ts:cleanup' });
    }
  });
});

describe('antigravityReadingToSnapshot', () => {
  it('maps the Gemini group onto the top-level windows as utilization', () => {
    const s = antigravityReadingToSnapshot(good(), MEASURED);
    expect(s.source).toBe('antigravity-usage-page');
    expect(s.measuredAt).toBe(MEASURED);
    expect(s.fiveHour?.utilizationPct).toBeCloseTo(0.21, 5);
    expect(s.sevenDay?.utilizationPct).toBe(1);
    expect(s.fiveHour?.resetsAt).toBe(new Date(NOW + 4 * 3_600_000 + 57 * 60_000).toISOString());
  });

  it('keeps a full window with no reset phrase in groups only, without a reset time', () => {
    const s = antigravityReadingToSnapshot(good(), MEASURED);
    expect(s.groups?.['claude-gpt']?.fiveHour).toEqual({ utilizationPct: 0 });
    expect(s.groups?.['claude-gpt']?.sevenDay).toEqual({ utilizationPct: 0 });
  });

  it('writes an unreadable window as unknown and leaves the top-level window absent, never 0 or 100', () => {
    const noFive = PAGE.replace(/Five Hour Limit Remaining You have used[^%]*99\.79%/, '');
    const r = parseAntigravityUsagePage(noFive, 'owner@example.com', NOW);
    if (!r.ok) throw new Error('fixture did not parse');
    const s = antigravityReadingToSnapshot(r, MEASURED);
    expect(s.fiveHour).toBeUndefined();
    expect(s.groups?.gemini?.fiveHour).toEqual({ unknown: true });
    expect(s.groups?.gemini?.sevenDay).toEqual(expect.objectContaining({ utilizationPct: 1 }));
  });

  it('writes a missing group as unknown windows', () => {
    const noClaude = PAGE.slice(0, PAGE.indexOf('Claude and GPT models'));
    const r = parseAntigravityUsagePage(noClaude, 'owner@example.com', NOW);
    if (!r.ok) throw new Error('fixture did not parse');
    const s = antigravityReadingToSnapshot(r, MEASURED);
    expect(s.groups?.['claude-gpt']).toEqual({ fiveHour: { unknown: true }, sevenDay: { unknown: true } });
  });
});

describe('replicated projection carrying the antigravity snapshot', () => {
  const account = (quota: unknown) => ({
    id: 'antigravity-cli-1',
    nickname: 'Antigravity (AI Pro)',
    email: 'owner@example.com',
    provider: 'google',
    framework: 'antigravity-cli',
    status: 'active',
    lastQuota: quota,
  });

  it('round-trips through its own receive-side validator', () => {
    const meta = projectAccountToMeta(account(antigravityReadingToSnapshot(good(), MEASURED)));
    const out = validate(meta);
    expect(out).not.toBeNull();
    expect((out!.quota as Record<string, unknown>).groups).toEqual(
      (meta.quota as Record<string, unknown>).groups,
    );
    expect(out!.framework).toBe('antigravity-cli');
  });

  it('accepts an unknown window', () => {
    const meta = projectAccountToMeta(account({ source: 'antigravity-usage-page', groups: { gemini: { fiveHour: { unknown: true } } } }));
    expect(validate(meta)).not.toBeNull();
  });

  it.each([
    ['an unknown group key', { other: { fiveHour: { utilizationPct: 1 } } }],
    ['an unknown window key', { gemini: { daily: { utilizationPct: 1 } } }],
    ['an extra key beside unknown', { gemini: { fiveHour: { unknown: true, utilizationPct: 5 } } }],
    ['unknown set to false', { gemini: { fiveHour: { unknown: false } } }],
    ['a percentage above 100', { gemini: { fiveHour: { utilizationPct: 140 } } }],
    ['a negative percentage', { gemini: { fiveHour: { utilizationPct: -1 } } }],
    ['a non-numeric percentage', { gemini: { fiveHour: { utilizationPct: '5' } } }],
    ['an unparseable reset time', { gemini: { fiveHour: { utilizationPct: 5, resetsAt: 'soon' } } }],
    ['a smuggled extra window field', { gemini: { fiveHour: { utilizationPct: 5, token: 'x' } } }],
    ['an array instead of an object', [] as unknown],
  ])('rejects the whole record for %s', (_label, groups) => {
    const meta = projectAccountToMeta(account({ source: 'antigravity-usage-page', groups }));
    expect(validate(meta)).toBeNull();
  });
});
