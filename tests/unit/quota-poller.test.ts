/**
 * Unit tests for QuotaPoller (P1.2 of the Subscription & Auth Standard).
 * Fully hermetic: injected fetch + injected token resolver → zero credentials,
 * zero network. Real SubscriptionPool over a temp dir. Covers the usage-shape
 * mapper (both sides), pollAccount lifecycle, pollAll persistence, burn rate,
 * and the deterministic branch of the default token resolver.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defaultCredentialStore } from '../../src/core/OAuthRefresher.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  QuotaPoller,
  mapUsageResponse,
  defaultTokenResolver,
  type FetchImpl,
} from '../../src/core/QuotaPoller.js';

// The real /api/oauth/usage shape, verified live 2026-06-06.
const LIVE_USAGE_BODY = {
  five_hour: { utilization: 10, resets_at: '2026-06-07T00:20:00Z' },
  seven_day: { utilization: 71, resets_at: '2026-06-12T18:59:59Z' },
  seven_day_sonnet: { utilization: 4, resets_at: '2026-06-12T19:00:00Z' },
  seven_day_opus: null,
  extra_usage: { is_enabled: true, monthly_limit: 20000, used_credits: 0 },
};

function okFetch(body: unknown): FetchImpl {
  return async () => ({ ok: true, status: 200, json: async () => body });
}
function statusFetch(status: number): FetchImpl {
  return async () => ({ ok: false, status, json: async () => ({}) });
}
function throwFetch(): FetchImpl {
  return async () => {
    throw new Error('network down');
  };
}

const ACCT = {
  id: 'claude-1',
  nickname: 'primary',
  email: 'primary@example.test',
  provider: 'anthropic' as const,
  framework: 'claude-code' as const,
  configHome: '/home/x/.claude-primary',
};

describe('QuotaPoller', () => {
  let dir: string;
  let pool: SubscriptionPool;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qpoll-'));
    pool = new SubscriptionPool({ stateDir: dir });
  });
  afterEach(() => {
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/quota-poller.test.ts:cleanup' }); } catch { /* @silent-fallback-ok: best-effort temp cleanup */ }
  });

  // ── mapUsageResponse: real shape, both sides ──────────────────────
  it('maps the real usage response shape', () => {
    const snap = mapUsageResponse(LIVE_USAGE_BODY, 'oauth-usage-endpoint-fallback', '2026-06-07T05:00:00Z');
    expect(snap.fiveHour).toEqual({ utilizationPct: 10, resetsAt: '2026-06-07T00:20:00Z' });
    expect(snap.sevenDay).toEqual({ utilizationPct: 71, resetsAt: '2026-06-12T18:59:59Z' });
    expect(snap.perModel?.sonnet).toBe(4);
    expect(snap.perModel?.opus ?? null).toBeNull();
    expect(snap.extraUsage).toEqual({ isEnabled: true, usedCredits: 0, monthlyLimit: 20000 });
    expect(snap.source).toBe('oauth-usage-endpoint-fallback');
    expect(snap.measuredAt).toBe('2026-06-07T05:00:00Z');
  });

  it('tolerates a sparse usage response (missing windows)', () => {
    const snap = mapUsageResponse({ five_hour: { utilization: 2, resets_at: 'x' } }, 'oauth-usage-endpoint-fallback', 't');
    expect(snap.fiveHour?.utilizationPct).toBe(2);
    expect(snap.sevenDay).toBeUndefined();
    expect(snap.extraUsage).toBeUndefined();
  });

  // ── Fable 5: the scoped weekly limit (verified live 2026-07-11) ────
  it('extracts Fable 5 weekly usage from the limits[] scoped entry', () => {
    const snap = mapUsageResponse(
      {
        seven_day: { utilization: 21, resets_at: '2026-07-18T15:59:59Z' },
        limits: [
          { kind: 'weekly_all', group: 'weekly', percent: 21, scope: null, is_active: false },
          {
            kind: 'weekly_scoped',
            group: 'weekly',
            percent: 36,
            resets_at: '2026-07-18T15:59:59Z',
            scope: { model: { id: null, display_name: 'Fable' }, surface: null },
            is_active: true,
          },
        ],
      },
      'oauth-usage-endpoint-fallback',
      't',
    );
    expect(snap.fable).toEqual({ utilizationPct: 36, resetsAt: '2026-07-18T15:59:59Z' });
  });

  it('reads a maxed-out Fable 5 window at 100%', () => {
    const snap = mapUsageResponse(
      {
        limits: [
          {
            kind: 'weekly_scoped',
            group: 'weekly',
            percent: 100,
            resets_at: '2026-07-15T01:59:59Z',
            scope: { model: { id: null, display_name: 'Fable' }, surface: null },
            is_active: true,
          },
        ],
      },
      'oauth-usage-endpoint-fallback',
      't',
    );
    expect(snap.fable?.utilizationPct).toBe(100);
  });

  it('leaves fable undefined when no Fable-scoped limit is present', () => {
    // A non-Fable scoped weekly limit must NOT be mistaken for Fable.
    const snap = mapUsageResponse(
      {
        seven_day: { utilization: 8, resets_at: 'x' },
        limits: [
          { kind: 'weekly_all', group: 'weekly', percent: 8, scope: null, is_active: true },
          {
            kind: 'weekly_scoped',
            group: 'weekly',
            percent: 50,
            scope: { model: { id: null, display_name: 'Opus' }, surface: null },
            is_active: false,
          },
        ],
      },
      'oauth-usage-endpoint-fallback',
      't',
    );
    expect(snap.fable).toBeUndefined();
  });

  it('leaves fable undefined when limits is absent entirely', () => {
    const snap = mapUsageResponse(LIVE_USAGE_BODY, 'oauth-usage-endpoint-fallback', 't');
    expect(snap.fable).toBeUndefined();
  });

  // ── pollAccount lifecycle ─────────────────────────────────────────
  it('pollAccount returns a snapshot on a clean read', async () => {
    const p = new QuotaPoller({ pool, fetchImpl: okFetch(LIVE_USAGE_BODY), tokenResolver: () => 'sk-ant-oat01-x' });
    pool.addFixture({ ...ACCT });
    const snap = await p.pollAccount(pool.get('claude-1')!);
    expect(snap?.sevenDay?.utilizationPct).toBe(71);
  });

  it('attributes quota to live token identity, marks drift, and caches the oracle probe', async () => {
    pool.addFixture({ ...ACCT, email: 'expected@example.test' });
    pool.addFixture({
      id: 'claude-2', nickname: 'actual', provider: 'anthropic', framework: 'claude-code',
      configHome: '/home/x/.claude-actual', email: 'actual@example.test',
    });
    let probes = 0;
    const p = new QuotaPoller({
      pool,
      fetchImpl: okFetch(LIVE_USAGE_BODY),
      tokenResolver: () => 'sk-ant-oat01-x',
      resolveSlotIdentity: async () => { probes++; return { accountId: 'claude-2', email: 'actual@example.test' }; },
    });

    await p.pollAll();
    expect(pool.get('claude-1')?.identityDrifted).toBe(true);
    expect(pool.get('claude-1')?.identityDrift?.actualAccountId).toBe('claude-2');
    expect(pool.get('claude-2')?.lastQuota?.sevenDay?.utilizationPct).toBe(71);
    await p.pollAccount(pool.get('claude-1')!);
    expect(probes).toBe(2); // one probe per distinct slot; second claude-1 read is cached
  });

  it('self-closes drift and its residual callback on the first matching identity poll', async () => {
    pool.addFixture({ ...ACCT, email: 'expected@example.test' });
    pool.update(ACCT.id, {
      identityDrifted: true,
      identityDrift: {
        expectedAccountId: ACCT.id, actualAccountId: 'other', slot: ACCT.configHome,
        detectedAt: '2026-01-01T00:00:00.000Z', lastConfirmedAt: '2026-01-01T00:00:00.000Z',
        repairState: 'owner-relogin-required',
      },
    });
    const restored: Array<[string, string]> = [];
    const p = new QuotaPoller({
      pool, fetchImpl: okFetch(LIVE_USAGE_BODY), tokenResolver: () => 'sk-ant-oat01-x',
      resolveSlotIdentity: async () => ({ accountId: ACCT.id, email: 'expected@example.test' }),
      onIdentityRestored: (id, attentionId) => { restored.push([id, attentionId]); },
    });
    await p.pollAccount(pool.get(ACCT.id)!);
    expect(pool.get(ACCT.id)?.identityDrifted).toBe(false);
    expect(pool.get(ACCT.id)?.identityDrift).toBeUndefined();
    expect(restored).toEqual([[ACCT.id, `credential-identity-drift-${ACCT.id}-2026-01-01T00:00:00.000Z`]]);
  });

  it('invalidates cached pre-repair identity so the immediate poll observes the repaired tenant', async () => {
    pool.addFixture({ ...ACCT });
    pool.addFixture({ ...ACCT, id: 'claude-2', configHome: '/home/x/.claude-2' });
    let live = 'claude-2';
    let probes = 0;
    const p = new QuotaPoller({
      pool, fetchImpl: okFetch(LIVE_USAGE_BODY), tokenResolver: () => 'sk-ant-oat01-x',
      resolveSlotIdentity: async () => { probes++; return { accountId: live }; },
    });
    await p.pollAccount(pool.get(ACCT.id)!);
    expect(pool.get(ACCT.id)?.identityDrifted).toBe(true);
    live = ACCT.id;
    p.invalidateIdentityCache([ACCT.configHome]);
    await p.pollAccount(pool.get(ACCT.id)!);
    expect(probes).toBe(2);
    expect(pool.get(ACCT.id)?.identityDrifted).toBe(false);
  });

  it('pollAccount returns null when the token is unresolvable', async () => {
    const p = new QuotaPoller({ pool, fetchImpl: okFetch(LIVE_USAGE_BODY), tokenResolver: () => null });
    pool.addFixture({ ...ACCT });
    expect(await p.pollAccount(pool.get('claude-1')!)).toBeNull();
  });

  it('pollAccount surfaces an unparseable credential blob as needs-reauth', async () => {
    const warnings: string[] = [];
    const p = new QuotaPoller({
      pool,
      fetchImpl: okFetch(LIVE_USAGE_BODY),
      tokenResolver: () => ({ reauthNeeded: true, reason: 'unparseable-credential-blob' }),
      logger: { log: () => {}, warn: (message) => warnings.push(message) },
    });
    pool.addFixture({ ...ACCT });

    expect(await p.pollAccount(pool.get('claude-1')!)).toBeNull();
    expect(pool.get('claude-1')!.status).toBe('needs-reauth');
    expect(warnings).toContain(
      '[QuotaPoller] account claude-1 → needs-reauth (unparseable-credential-blob)',
    );
  });

  it('records credential absence without changing pool status or creating repair authority', async () => {
    const observations: unknown[] = [];
    const p = new QuotaPoller({
      pool,
      tokenResolver: () => ({ observationOnly: true, reason: 'credential-absent-or-unreadable' }),
      loginObservationSink: (input) => observations.push(input),
    });
    pool.addFixture({ ...ACCT, status: 'active' });
    expect(await p.pollAccount(pool.get('claude-1')!)).toBeNull();
    expect(pool.get('claude-1')!.status).toBe('active');
    expect(observations).toMatchObject([{
      accountId: 'claude-1',
      outcome: { kind: 'observation-absence', causeClass: 'credential-absent-or-unreadable' },
    }]);
  });

  describe('429 on the first usage read', () => {
    const now = 2_000_000;
    const expired = now - 100;
    const renewed = { ok: true, accessToken: 'fixture-new', expiresAt: now + 100, rotated: true } as const;
    const config = () => ({ stateDir: dir, machineId: 'm_local' });
    const stored = (expiresAt?: number) => JSON.stringify({ claudeAiOauth: { accessToken: 'sk-ant-oat-fixture', expiresAt } });

    beforeEach(() => {
      pool = new SubscriptionPool(config());
      pool.addFixture({ ...ACCT, status: 'active' });
      vi.spyOn(defaultCredentialStore as Required<typeof defaultCredentialStore>, 'readAsync').mockResolvedValue(stored(expired));
    });
    afterEach(() => { vi.restoreAllMocks(); });

    it('saves the attempt before renewing, using the same credential read, then reads usage once more', async () => {
      const fetchImpl = vi.fn(okFetch(LIVE_USAGE_BODY)).mockImplementationOnce(statusFetch(429));
      const refresher = vi.fn(async () => {
        expect(new SubscriptionPool(config()).get(ACCT.id)?.last429RefreshExpiry).toBe(expired);
        return renewed;
      });
      const poller = new QuotaPoller({ pool, now: () => now, fetchImpl, refresher });
      expect((await poller.pollAccount(pool.get(ACCT.id)!))?.sevenDay?.utilizationPct).toBe(71);
      expect(defaultCredentialStore.readAsync).toHaveBeenCalledTimes(1);
      expect(refresher).toHaveBeenCalledTimes(1);
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });

    it('leaves another 429 unavailable, including after restart, until a new expiry', async () => {
      const fetchImpl = vi.fn(statusFetch(429));
      const refresher = vi.fn(async () => renewed);
      const start = () => new QuotaPoller({ pool, now: () => now, fetchImpl, refresher });
      const first = start();
      expect(await first.pollAccount(pool.get(ACCT.id)!)).toBeNull();
      expect(first.loginCheck(ACCT.id)).toBe('unavailable');
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      pool = new SubscriptionPool(config());
      const restarted = start();
      expect(await restarted.pollAccount(pool.get(ACCT.id)!)).toBeNull();
      expect(refresher).toHaveBeenCalledTimes(1);
      vi.mocked(defaultCredentialStore.readAsync!).mockResolvedValue(stored(expired + 1));
      await restarted.pollAccount(pool.get(ACCT.id)!);
      expect(refresher).toHaveBeenCalledTimes(2);
      // An older read arriving late must not reopen either expiry.
      vi.mocked(defaultCredentialStore.readAsync!).mockResolvedValue(stored(expired));
      await restarted.pollAccount(pool.get(ACCT.id)!);
      expect(refresher).toHaveBeenCalledTimes(2);
      expect(pool.get(ACCT.id)?.last429RefreshExpiry).toBe(expired + 1);
    });

    it('admits only one exchange for concurrent reads of the same account', async () => {
      const refresher = vi.fn(async () => renewed);
      const poller = new QuotaPoller({ pool, now: () => now, fetchImpl: statusFetch(429), refresher });
      const account = pool.get(ACCT.id)!;
      await Promise.all([poller.pollAccount(account), poller.pollAccount(account)]);
      expect(refresher).toHaveBeenCalledTimes(1);
    });

    it.each([undefined, 0, -1, now, now + 1])('leaves a 429 alone without a proven past expiry (%s)', async expiry => {
      vi.mocked(defaultCredentialStore.readAsync!).mockResolvedValue(stored(expiry));
      const refresher = vi.fn(async () => renewed);
      const poller = new QuotaPoller({ pool, now: () => now, fetchImpl: statusFetch(429), refresher });
      expect(await poller.pollAccount(pool.get(ACCT.id)!)).toBeNull();
      expect(refresher).not.toHaveBeenCalled();
      expect(poller.loginCheck(ACCT.id)).toBe('unavailable');
    });

    it('does not renew if the attempt cannot be saved', async () => {
      const refresher = vi.fn(async () => renewed);
      const poller = new QuotaPoller({ pool, now: () => now, fetchImpl: statusFetch(429), refresher });
      const save = vi.spyOn(pool, 'update').mockImplementationOnce(() => { throw new Error('disk full'); });
      expect(await poller.pollAccount(pool.get(ACCT.id)!)).toBeNull();
      expect(save).toHaveBeenCalledTimes(1);
      expect(refresher).not.toHaveBeenCalled();
      expect(pool.get(ACCT.id)?.last429RefreshExpiry).toBeUndefined();
    });

    it.each([
      { ok: false, reason: 'exchange-failed', status: 400 },
      { ok: false, reason: 'exchange-failed', status: 401 },
      { ok: false, reason: 'no-refresh-token' },
    ] as const)('asks for a new sign-in when the renewal is really refused (%o)', async refused => {
      const poller = new QuotaPoller({ pool, now: () => now, fetchImpl: statusFetch(429), refresher: async () => refused });
      await poller.pollAccount(pool.get(ACCT.id)!);
      expect(pool.get(ACCT.id)?.status).toBe('needs-reauth');
    });

    it.each([
      { ok: false, reason: 'exchange-failed', status: 429 },
      { ok: false, reason: 'exchange-failed', status: 503 },
      { ok: false, reason: 'exchange-failed' },
    ] as const)('keeps the account in use when the renewal itself is throttled or unreachable (%o)', async failed => {
      const refresher = vi.fn(async () => failed);
      const poller = new QuotaPoller({ pool, now: () => now, fetchImpl: statusFetch(429), refresher });
      expect(await poller.pollAccount(pool.get(ACCT.id)!)).toBeNull();
      expect(refresher).toHaveBeenCalledTimes(1);
      expect(pool.get(ACCT.id)?.status).toBe('active');
      expect(poller.loginCheck(ACCT.id)).toBe('unavailable');
    });
  });

  it('pollAccount flags needs-reauth on a 401 when the refresh token is dead', async () => {
    // 401 AND the refresher reports no usable refresh token → genuine re-auth.
    const p = new QuotaPoller({
      pool,
      fetchImpl: statusFetch(401),
      tokenResolver: () => 'sk-ant-oat01-x',
      refresher: async () => ({ ok: false, reason: 'no-refresh-token' }),
    });
    pool.addFixture({ ...ACCT });
    const snap = await p.pollAccount(pool.get('claude-1')!);
    expect(snap).toBeNull();
    expect(pool.get('claude-1')!.status).toBe('needs-reauth');
  });

  it('pollAccount refreshes silently and recovers on a 401 with a live refresh token', async () => {
    // First usage read 401 (access token expired), then 200 after the refresh.
    let calls = 0;
    const fetchImpl: FetchImpl = async () => {
      calls += 1;
      return calls === 1
        ? { ok: false, status: 401, json: async () => ({}) }
        : { ok: true, status: 200, json: async () => LIVE_USAGE_BODY };
    };
    const p = new QuotaPoller({
      pool,
      fetchImpl,
      tokenResolver: () => 'sk-ant-oat01-EXPIRED',
      refresher: async () => ({ ok: true, accessToken: 'sk-ant-oat01-FRESH', expiresAt: 9e12, rotated: true }),
    });
    pool.addFixture({ ...ACCT, status: 'active' });
    const snap = await p.pollAccount(pool.get('claude-1')!);
    expect(snap?.sevenDay?.utilizationPct).toBe(71); // recovered: got the usage
    expect(pool.get('claude-1')!.status).toBe('active'); // NOT needs-reauth
    expect(pool.get('claude-1')!.lastRefreshAt).toBeTruthy(); // visibility stamp set
    expect(calls).toBe(2); // one failed read + one successful retry
  });

  it('pollAccount marks needs-reauth when the usage read still 401s after a refresh', async () => {
    const p = new QuotaPoller({
      pool,
      fetchImpl: statusFetch(401), // always 401, even with a fresh token
      tokenResolver: () => 'sk-ant-oat01-x',
      refresher: async () => ({ ok: true, accessToken: 'sk-ant-oat01-FRESH', expiresAt: 9e12, rotated: false }),
    });
    pool.addFixture({ ...ACCT });
    expect(await p.pollAccount(pool.get('claude-1')!)).toBeNull();
    expect(pool.get('claude-1')!.status).toBe('needs-reauth');
  });

  it('pollAccount returns null on a network error (no status change)', async () => {
    const p = new QuotaPoller({ pool, fetchImpl: throwFetch(), tokenResolver: () => 'sk-ant-oat01-x' });
    pool.addFixture({ ...ACCT, status: 'active' });
    expect(await p.pollAccount(pool.get('claude-1')!)).toBeNull();
    expect(pool.get('claude-1')!.status).toBe('active');
  });

  // ── pollAll persistence + filtering ───────────────────────────────
  it('pollAll persists Claude and Codex quota, while skipping disabled accounts', async () => {
    const p = new QuotaPoller({
      pool,
      fetchImpl: okFetch(LIVE_USAGE_BODY),
      tokenResolver: () => 'sk-ant-oat01-x',
      now: () => Date.parse('2026-06-07T05:00:00Z'),
      codexUsageReader: async () => ({
        source: 'codex-rollout', rolloutPath: '/rollout.jsonl', threadId: 't',
        capturedAt: '2026-06-07T05:00:00Z', model: 'gpt-5', planType: 'pro', rateLimitReachedType: null,
        primary: { usedPercent: 37, remainingPercent: 63, windowMinutes: 300, resetsAt: 1780837200, resetsAtIso: '2026-06-07T13:00:00.000Z', resetsInSeconds: 1 },
        secondary: { usedPercent: 64, remainingPercent: 36, windowMinutes: 10080, resetsAt: 1781269200, resetsAtIso: '2026-06-12T13:00:00.000Z', resetsInSeconds: 1 },
      }),
    });
    pool.addFixture({ ...ACCT, id: 'claude-1' });
    pool.addFixture({ ...ACCT, id: 'codex-1', provider: 'openai', framework: 'codex-cli' });
    pool.addFixture({ ...ACCT, id: 'claude-off', status: 'disabled' }); // skipped (disabled)
    const res = await p.pollAll();
    expect(res.polled).toBe(2);
    expect(pool.get('claude-1')!.lastQuota?.sevenDay?.utilizationPct).toBe(71);
    expect(pool.get('codex-1')!.lastQuota).toMatchObject({
      source: 'codex-rollout',
      fiveHour: { utilizationPct: 37 },
      sevenDay: { utilizationPct: 64 },
    });
    expect(pool.get('claude-off')!.lastQuota ?? null).toBeNull();
  });

  // REGRESSION (live capture from a pro account, 2026-08-19): codex reported the
  // WEEKLY window under `primary` with `secondary: null`. The positional mapping filed
  // 20% of a seven-day allowance as `fiveHour`, so every swap/placement consumer read a
  // multi-day wall as one that clears in hours.
  it('files a WEEKLY window arriving under `primary` as sevenDay, not fiveHour', async () => {
    const p = new QuotaPoller({
      pool,
      now: () => Date.parse('2026-08-19T17:17:00Z'),
      codexUsageReader: async () => ({
        source: 'codex-rollout', rolloutPath: '/rollout.jsonl', threadId: 't',
        capturedAt: '2026-08-19T17:17:35.377Z', model: 'gpt-5.4-mini', planType: 'pro', rateLimitReachedType: null,
        primary: { usedPercent: 20, remainingPercent: 80, windowMinutes: 10080, resetsAt: 1787196626, resetsAtIso: '2026-08-20T03:30:26.000Z', resetsInSeconds: 36596 },
        secondary: null,
      }),
    });
    pool.addFixture({ ...ACCT, id: 'codex-weekly-first', provider: 'openai', framework: 'codex-cli' });
    await p.pollAll();
    const q = pool.get('codex-weekly-first')!.lastQuota!;
    expect(q.sevenDay?.utilizationPct).toBe(20);
    expect(q.fiveHour).toBeUndefined();
  });

  // ── Live-first codex read (zero-spend app-server path) ──────────────────
  const liveSnap = (used: number) => ({
    source: 'codex-app-server' as const, rolloutPath: '', threadId: null,
    capturedAt: '2026-09-20T18:00:00.000Z', model: null, planType: 'pro', rateLimitReachedType: null,
    primary: { usedPercent: used, remainingPercent: 100 - used, windowMinutes: 10080, resetsAt: 1790000000, resetsAtIso: '2026-09-21T22:13:20.000Z', resetsInSeconds: 1 },
    secondary: null,
  });
  const rolloutSnap = (used: number) => ({
    source: 'codex-rollout' as const, rolloutPath: '/rollout.jsonl', threadId: 't',
    capturedAt: '2026-09-14T15:00:00.000Z', model: null, planType: 'pro', rateLimitReachedType: null,
    primary: { usedPercent: used, remainingPercent: 100 - used, windowMinutes: 10080, resetsAt: 1790000000, resetsAtIso: '2026-09-21T22:13:20.000Z', resetsInSeconds: 1 },
    secondary: null,
  });

  it('prefers the live app-server read over the rollout tail, and records its provenance', async () => {
    let rolloutCalls = 0;
    const p = new QuotaPoller({
      pool,
      now: () => Date.parse('2026-09-20T18:00:00Z'),
      codexLiveUsageReader: async () => liveSnap(100),
      codexUsageReader: async () => { rolloutCalls++; return rolloutSnap(86); },
    });
    pool.addFixture({ ...ACCT, id: 'codex-live', provider: 'openai', framework: 'codex-cli' });
    await p.pollAll();
    const q = pool.get('codex-live')!.lastQuota!;
    // The WALLED account's live 100% wins over the stale rollout 86% — the
    // exact case the live path exists for (a walled account writes no rollout).
    expect(q.sevenDay?.utilizationPct).toBe(100);
    expect(q.source).toBe('codex-app-server');
    expect(q.measuredAt).toBe('2026-09-20T18:00:00.000Z');
    expect(rolloutCalls).toBe(0); // no wasted disk scan when live answers
  });

  it('falls back to the rollout tail when the live read returns null OR throws', async () => {
    const cases: Array<[string, () => Promise<never>]> = [
      ['codex-fallback-null', (async () => null) as never],
      ['codex-fallback-throw', (async () => { throw new Error('spawn failed'); }) as never],
    ];
    for (const [id, liveReader] of cases) {
      const p = new QuotaPoller({
        pool,
        now: () => Date.parse('2026-09-20T18:00:00Z'),
        codexLiveUsageReader: liveReader,
        codexUsageReader: async () => rolloutSnap(86),
      });
      pool.addFixture({ ...ACCT, id, provider: 'openai', framework: 'codex-cli' });
      await p.pollAll();
      const q = pool.get(id)!.lastQuota!;
      expect(q.sevenDay?.utilizationPct).toBe(86);
      expect(q.source).toBe('codex-rollout');
    }
  });

  it('codexLiveUsageReader: null disables the live path entirely (rollout-only rollback lever)', async () => {
    const p = new QuotaPoller({
      pool,
      now: () => Date.parse('2026-09-20T18:00:00Z'),
      codexLiveUsageReader: null,
      codexUsageReader: async () => rolloutSnap(42),
    });
    pool.addFixture({ ...ACCT, id: 'codex-live-off', provider: 'openai', framework: 'codex-cli' });
    await p.pollAll();
    expect(pool.get('codex-live-off')!.lastQuota!.sevenDay?.utilizationPct).toBe(42);
    expect(pool.get('codex-live-off')!.lastQuota!.source).toBe('codex-rollout');
  });

  // An entitlement/credits-only codex account answers the poll but reports no
  // usage window at all. That must reach the dashboard as its OWN state — a
  // blank card reading "No quota reading yet" implies a poll is still pending,
  // when no future poll can ever produce a number for this account.
  it('marks a windowless (entitlement-only) codex reading as noQuotaWindow', async () => {
    const p = new QuotaPoller({
      pool,
      now: () => Date.parse('2026-09-20T18:00:00Z'),
      codexUsageReader: async () => ({
        source: 'codex-rollout', rolloutPath: '/rollout.jsonl', threadId: 't',
        capturedAt: '2026-09-20T17:59:00.000Z', model: null, planType: null, rateLimitReachedType: null,
        primary: null,
        secondary: null,
        windowsUnavailable: true,
      }),
    });
    pool.addFixture({ ...ACCT, id: 'codex-entitlement', provider: 'openai', framework: 'codex-cli' });
    await p.pollAll();
    const q = pool.get('codex-entitlement')!.lastQuota!;
    expect(q.noQuotaWindow).toBe(true);
    expect(q.fiveHour).toBeUndefined();
    expect(q.sevenDay).toBeUndefined();
    expect(q.measuredAt).toBe('2026-09-20T17:59:00.000Z');
  });

  // The other side of that boundary: a reader that simply found nothing carries
  // no flag, so "nothing to read" never masquerades as "reports no window".
  it('does NOT mark noQuotaWindow when a codex reading has windows', async () => {
    const p = new QuotaPoller({
      pool,
      now: () => Date.parse('2026-09-20T18:00:00Z'),
      codexUsageReader: async () => ({
        source: 'codex-rollout', rolloutPath: '/rollout.jsonl', threadId: 't',
        capturedAt: '2026-09-20T17:59:00.000Z', model: null, planType: 'prolite', rateLimitReachedType: null,
        primary: { usedPercent: 86, remainingPercent: 14, windowMinutes: 10080, resetsAt: 1790000000, resetsAtIso: '2026-09-21T22:13:20.000Z', resetsInSeconds: 1 },
        secondary: null,
      }),
    });
    pool.addFixture({ ...ACCT, id: 'codex-windowed', provider: 'openai', framework: 'codex-cli' });
    await p.pollAll();
    const q = pool.get('codex-windowed')!.lastQuota!;
    expect(q.noQuotaWindow).toBeUndefined();
    expect(q.sevenDay?.utilizationPct).toBe(86);
  });

  it('normalizes a Codex window to fresh 0% after its known reset passes', async () => {
    const now = Date.parse('2026-06-08T00:00:00Z');
    const p = new QuotaPoller({
      pool,
      now: () => now,
      codexUsageReader: async () => ({
        source: 'codex-rollout', rolloutPath: '/old.jsonl', threadId: 't', capturedAt: '2026-06-07T00:00:00Z',
        model: 'gpt-5', planType: 'pro', rateLimitReachedType: null,
        primary: { usedPercent: 99, remainingPercent: 1, windowMinutes: 300, resetsAt: 1, resetsAtIso: '2026-06-07T05:00:00Z', resetsInSeconds: 0 },
        secondary: { usedPercent: 40, remainingPercent: 60, windowMinutes: 10080, resetsAt: 2, resetsAtIso: '2026-06-12T00:00:00Z', resetsInSeconds: 1 },
      }),
    });
    pool.addFixture({ ...ACCT, id: 'codex-reset', provider: 'openai', framework: 'codex-cli' });
    await p.pollAll();
    expect(pool.get('codex-reset')!.lastQuota).toMatchObject({
      fiveHour: { utilizationPct: 0, resetsAt: '' },
      sevenDay: { utilizationPct: 40 },
      measuredAt: '2026-06-07T00:00:00Z',
    });
  });

  it('pollAll restores a needs-reauth account to active on a clean read', async () => {
    const p = new QuotaPoller({ pool, fetchImpl: okFetch(LIVE_USAGE_BODY), tokenResolver: () => 'sk-ant-oat01-x' });
    pool.addFixture({ ...ACCT, status: 'needs-reauth' });
    await p.pollAll();
    expect(pool.get('claude-1')!.status).toBe('active');
  });

  it('restores a rate-limited account after its exhausted window resets and a fresh read has headroom', async () => {
    const now = Date.parse('2026-11-07T10:00:00Z');
    pool.addFixture({ ...ACCT, status: 'rate-limited' });
    pool.update(ACCT.id, { lastQuota: {
      fiveHour: { utilizationPct: 100, resetsAt: '2026-11-07T09:00:00Z' },
      sevenDay: { utilizationPct: 4, resetsAt: '2026-11-14T00:00:00Z' },
    } });
    const p = new QuotaPoller({
      pool, now: () => now, tokenResolver: () => 'sk-ant-oat01-x',
      fetchImpl: okFetch({
        five_hour: { utilization: 2, resets_at: '2026-11-07T14:00:00Z' },
        seven_day: { utilization: 4, resets_at: '2026-11-14T00:00:00Z' },
      }),
    });
    await p.pollAll();
    expect(pool.get(ACCT.id)?.status).toBe('active');
  });

  it.each([
    ['still exhausted', { five_hour: { utilization: 100, resets_at: '2026-11-07T14:00:00Z' }, seven_day: { utilization: 4, resets_at: '2026-11-14T00:00:00Z' } }, '2026-11-07T09:00:00Z'],
    ['reset still pending', { five_hour: { utilization: 2, resets_at: '2026-11-07T14:00:00Z' }, seven_day: { utilization: 4, resets_at: '2026-11-14T00:00:00Z' } }, '2026-11-07T11:00:00Z'],
    ['short window absent', { seven_day: { utilization: 4, resets_at: '2026-11-14T00:00:00Z' } }, '2026-11-07T09:00:00Z'],
    ['short utilization absent', { five_hour: { resets_at: '2026-11-07T14:00:00Z' }, seven_day: { utilization: 4, resets_at: '2026-11-14T00:00:00Z' } }, '2026-11-07T09:00:00Z'],
  ])('keeps a rate-limited account held when %s', async (_case, body, priorReset) => {
    pool.addFixture({ ...ACCT, status: 'rate-limited' });
    pool.update(ACCT.id, { lastQuota: { fiveHour: { utilizationPct: 100, resetsAt: priorReset } } });
    const p = new QuotaPoller({
      pool, now: () => Date.parse('2026-11-07T10:00:00Z'),
      fetchImpl: okFetch(body), tokenResolver: () => 'sk-ant-oat01-x',
    });
    await p.pollAll();
    expect(pool.get(ACCT.id)?.status).toBe('rate-limited');
  });

  it('does not use a rollout fallback without a short window to restore a rate-limited account', async () => {
    pool.addFixture({ ...ACCT, id: 'codex-limited', provider: 'openai', framework: 'codex-cli', status: 'rate-limited' });
    const p = new QuotaPoller({ pool, now: () => Date.parse('2026-11-07T10:00:00Z'), codexUsageReader: async () => ({
      source: 'codex-rollout', rolloutPath: '/rollout.jsonl', threadId: 't',
      capturedAt: '2026-11-07T09:59:00Z', model: null, planType: 'pro', rateLimitReachedType: null,
      primary: { usedPercent: 4, remainingPercent: 96, windowMinutes: 10080, resetsAt: 0, resetsAtIso: '2026-11-14T00:00:00Z', resetsInSeconds: 1 },
      secondary: null,
    }) });
    await p.pollAll();
    expect(pool.get('codex-limited')?.status).toBe('rate-limited');
  });

  it.each(['disabled', 'warming'] as const)('does not clear %s on a healthy quota read', async (status) => {
    pool.addFixture({ ...ACCT, status });
    const p = new QuotaPoller({ pool, fetchImpl: okFetch(LIVE_USAGE_BODY), tokenResolver: () => 'sk-ant-oat01-x' });
    await p.pollAll();
    expect(pool.get(ACCT.id)?.status).toBe(status);
  });

  // ── burn rate ─────────────────────────────────────────────────────
  it('burnRate is null until two distinct reads, then is measured %/hr', async () => {
    // Two reads one hour apart: 7-day 71 -> 73 = +2 pts/hr.
    let body = { ...LIVE_USAGE_BODY };
    let clock = Date.parse('2026-06-07T05:00:00Z');
    const fetchImpl: FetchImpl = async () => ({ ok: true, status: 200, json: async () => body });
    const p = new QuotaPoller({ pool, fetchImpl, tokenResolver: () => 'sk-ant-oat01-x' });
    pool.addFixture({ ...ACCT });

    // Manually drive two reads with controlled measuredAt via mapUsageResponse paths:
    // first read
    await p.pollAccount(pool.get('claude-1')!);
    expect(p.burnRate('claude-1')).toBeNull(); // only one sample

    // second read, mutate body + advance: simulate by polling again after a tick.
    body = { ...LIVE_USAGE_BODY, seven_day: { utilization: 73, resets_at: '2026-06-12T18:59:59Z' } };
    // ensure a distinct measuredAt (real clock advances ms between calls)
    await new Promise((r) => setTimeout(r, 5));
    await p.pollAccount(pool.get('claude-1')!);
    const br = p.burnRate('claude-1');
    expect(br).not.toBeNull();
    // span is tiny (~ms) so the rate is large; we assert direction + sign, not magnitude.
    expect(br!.sevenDayPctPerHour!).toBeGreaterThan(0);
    void clock;
  });

  // ── default token resolver: deterministic branch ──────────────────
  // defaultTokenResolver is ASYNC (the keychain read runs off the event loop), so these await it.
  it('defaultTokenResolver returns null for non-anthropic / non-claude-code accounts', async () => {
    expect(await defaultTokenResolver({ ...ACCT, provider: 'openai', framework: 'codex-cli', status: 'active', enrolledAt: '', version: 1 })).toBeNull();
    expect(await defaultTokenResolver({ ...ACCT, framework: 'pi-cli', status: 'active', enrolledAt: '', version: 1 })).toBeNull();
  });

  it('defaultTokenResolver classifies a non-oauth token without returning the token (file path, non-darwin only)', async () => {
    if (process.platform === 'darwin') return; // keychain path not hermetically testable
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'chome-'));
    fs.writeFileSync(path.join(home, '.credentials.json'), JSON.stringify({ claudeAiOauth: { accessToken: 'not-an-oauth-token' } }));
    const tok = await defaultTokenResolver({ ...ACCT, configHome: home, status: 'active', enrolledAt: '', version: 1 });
    expect(tok).toEqual({ observationOnly: true, reason: 'credential-token-shape-invalid' });
    try { SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/unit/quota-poller.test.ts:home-cleanup' }); } catch { /* @silent-fallback-ok */ }
  });
});
