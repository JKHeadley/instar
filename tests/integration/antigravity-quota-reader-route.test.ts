/**
 * Integration (HTTP) — the Antigravity quota routes (antigravity parity, Helper 4).
 * POST /subscription-pool/antigravity/quota/read runs the reader over every
 * antigravity-cli pool account (each in its own profile); the snapshot lands on the
 * pool row and GET /subscription-pool/antigravity/quota reports it with the lane
 * admissions. `antigravity` is never mistaken for an account id by /:id/quota.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createRoutes } from '../../src/server/routes.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  AntigravityQuotaReader,
  resolveAntigravityProfile,
} from '../../src/providers/adapters/antigravity-cli/quotaReader.js';

const page = (email: string, gemFiveRemaining: number) =>
  `Settings ${email} Models & Usage Your plan: Google AI Pro You can upgrade ` +
  'Gemini Models Weekly Limit Remaining it will fully refresh in 6 days, 23 hours. 97% ' +
  `Five Hour Limit Remaining it will fully refresh in 4 hours, 57 minutes. ${gemFiveRemaining}% ` +
  'Claude and GPT models Weekly Limit Remaining 100%';

describe('antigravity quota routes (integration)', () => {
  let dir: string;
  let srv: import('node:http').Server;
  let url: string;
  let pool: SubscriptionPool;
  let reader: AntigravityQuotaReader;
  const reads: string[] = [];

  beforeEach(async () => {
    reads.length = 0;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-route-int-'));
    pool = new SubscriptionPool({ stateDir: dir });
    pool.addFixture({ id: 'antigravity-cli-1', nickname: 'Antigravity 1', email: 'one@example.com', provider: 'google', framework: 'antigravity-cli', configHome: path.join(dir, 'agy1') });
    pool.addFixture({ id: 'antigravity-cli-2', nickname: 'Antigravity 2', email: 'two@example.com', provider: 'google', framework: 'antigravity-cli', configHome: path.join(dir, 'agy2') });
    pool.addFixture({ id: 'claude-1', nickname: 'Claude', email: 'c@example.com', provider: 'anthropic', framework: 'claude-code', configHome: path.join(dir, 'c1') });
    const profiles = {
      resolve: (_service: string, identity?: string) => {
        const id = identity === 'one@example.com' ? 'p-one' : identity === 'two@example.com' ? 'p-two' : null;
        return id ? { profile: { id, accounts: [{ service: 'google', identity: identity! }] }, dirExists: true } : { profile: null };
      },
    };
    reader = new AntigravityQuotaReader({
      listAccounts: () => pool.list(),
      writeSnapshot: (id, snap) => { pool.update(id, { lastQuota: snap }); },
      resolveProfile: (email) => resolveAntigravityProfile(profiles, email),
      pages: {
        async readPageText(profileId) {
          reads.push(profileId);
          // Account two's Gemini five-hour window is nearly used up.
          return profileId === 'p-one' ? page('one@example.com', 80) : page('two@example.com', 10);
        },
      },
    });
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: 't', stateDir: dir, port: 0 }, startTime: new Date(), subscriptionPool: pool, antigravityQuotaReader: reader } as any));
    await new Promise<void>((r) => { srv = app.listen(0, () => r()); });
    url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  });
  afterEach(async () => {
    await new Promise<void>((r) => srv.close(() => r()));
    try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/antigravity-quota-reader-route.test.ts:cleanup' }); } catch { /* @silent-fallback-ok */ }
  });

  it('reads every antigravity account in its own profile and reports the result', async () => {
    const res = await fetch(url + '/subscription-pool/antigravity/quota/read', { method: 'POST' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.results).toEqual([
      expect.objectContaining({ accountId: 'antigravity-cli-1', ok: true }),
      expect.objectContaining({ accountId: 'antigravity-cli-2', ok: true }),
    ]);
    expect(reads).toEqual(['p-one', 'p-two']);
    expect(pool.get('antigravity-cli-1')?.lastQuota?.source).toBe('antigravity-usage-page');
    expect(pool.get('claude-1')?.lastQuota ?? null).toBeNull();
  });

  it('GET lists only antigravity accounts, with groups and per-lane admission', async () => {
    await fetch(url + '/subscription-pool/antigravity/quota/read', { method: 'POST' });
    const res = await fetch(url + '/subscription-pool/antigravity/quota');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.readerRunning).toBe(true);
    expect(body.accounts.map((a: { accountId: string }) => a.accountId)).toEqual(['antigravity-cli-1', 'antigravity-cli-2']);
    const [one, two] = body.accounts;
    expect(one.snapshot.groups['claude-gpt'].fiveHour).toEqual({ unknown: true });
    expect(one.lastRead).toEqual(expect.objectContaining({ ok: true }));
    expect(one.admission.job).toEqual({ admit: true, basis: 'reading' });
    // 10 % five-hour remaining is below the 20 % reserve: a job fails over; an interactive
    // session is admitted down to the wall (spec §6.4).
    expect(two.admission.job).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(two.admission.reviewer).toEqual({ admit: false, reason: 'quota-reserve' });
    expect(two.admission.session).toEqual({ admit: true, basis: 'reading' });
    expect(body.enrolment).toBeUndefined();
    // D3/D45/D58: what peers read — this machine's reserve, walls with their setter, outstanding.
    expect(body).toEqual(expect.objectContaining({ machineId: null, thresholds: expect.objectContaining({ minFiveHourPct: 20, minWeeklyPct: 15 }) }));
    expect(one.groups.gemini).toEqual(expect.objectContaining({ wall: null, suspect: false, suspectUntilMs: null, outstanding: { fiveHourPct: 0, weeklyPct: 0 } }));
    // The Accounts row: each home's state (existence only) and the last refusal.
    expect(one.homes).toEqual({ review: { state: 'not-signed-in' }, work: { state: 'not-signed-in' } });
    expect(one.lastRefusal).toBeNull();
    // D64: this machine's runs on the account (none yet); D66/D67: the agent-wide reserve and canary records.
    expect(one.recentRuns).toEqual([]);
    expect(one.runs).toBeUndefined();
    // D98/D105: the span this machine's history is complete for; D63: no CLI reading yet.
    expect(typeof one.historyCompleteFrom).toBe('number');
    expect(typeof one.historyCompleteThrough).toBe('number');
    expect(one.historyCompleteFrom).toBeLessThanOrEqual(one.historyCompleteThrough);
    expect(one.cliSnapshot).toBeNull();
    expect(one.lastBalanceReadAt).toBeNull();
    expect(body.agentReserve).toBeNull();
    expect(body.canaryRecords).toEqual([]);
  });

  it('D66: setting the reserve needs a reason; with no store here it answers 503', async () => {
    const post = (b: unknown) => fetch(url + '/subscription-pool/antigravity/reserve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    const { setActiveAgyAgentReserveStore, AgyAgentReserveStore } = await import('../../src/providers/adapters/antigravity-cli/agentReserve.js');
    setActiveAgyAgentReserveStore(null);
    expect((await post({ minFiveHourPct: 25, minWeeklyPct: 15, reason: 'x' })).status).toBe(503);
    setActiveAgyAgentReserveStore(new AgyAgentReserveStore({ stateDir: dir }));
    try {
      expect((await post({ minFiveHourPct: 25, minWeeklyPct: 15 })).status).toBe(400);
      expect((await post({ minFiveHourPct: 'x', minWeeklyPct: 15, reason: 'r' })).status).toBe(400);
      const ok = await post({ minFiveHourPct: 25, minWeeklyPct: 15, reason: 'mornings are the owner\'s' });
      expect(ok.status).toBe(200);
      expect((await ok.json()).reserve).toEqual(expect.objectContaining({ minFiveHourPct: 25, generation: 1 }));
      const get = await (await fetch(url + '/subscription-pool/antigravity/quota')).json();
      expect(get.agentReserve).toEqual(expect.objectContaining({ minFiveHourPct: 25, reason: "mornings are the owner's" }));
    } finally {
      setActiveAgyAgentReserveStore(null);
    }
  });

  it('D36: an on-demand read within 10 minutes of a good one returns it without reading again', async () => {
    await fetch(url + '/subscription-pool/antigravity/quota/read', { method: 'POST' });
    const before = reads.length;
    const again = await (await fetch(url + '/subscription-pool/antigravity/quota/read', { method: 'POST' })).json();
    expect(again.results.every((r: { ok: boolean }) => r.ok)).toBe(true);
    expect(reads.length).toBe(before);
  });

  it('D37: a wall notice pulls only when no peer cache runs here (no cache → nothing pulled)', async () => {
    const r = await fetch(url + '/subscription-pool/antigravity/quota/wall-notice', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ framework: 'antigravity-cli', email: 'one@example.com' }),
    });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ pulled: false });
  });

  it('the per-account quota route still serves a real account id, and `antigravity` is not one', async () => {
    await fetch(url + '/subscription-pool/antigravity/quota/read', { method: 'POST' });
    const r = await fetch(url + '/subscription-pool/antigravity-cli-1/quota');
    expect(r.status).toBe(200);
    expect((await r.json()).snapshot.source).toBe('antigravity-usage-page');
  });
});

describe('antigravity quota routes with no reader (integration)', () => {
  it('POST read is 503 with a plain code when no reader runs here', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-route-off-'));
    const pool = new SubscriptionPool({ stateDir: dir });
    const app = express();
    app.use(express.json());
    app.use(createRoutes({ config: { authToken: 't', stateDir: dir, port: 0 }, startTime: new Date(), subscriptionPool: pool, antigravityQuotaReader: null } as any));
    let srv!: import('node:http').Server;
    await new Promise<void>((r) => { srv = app.listen(0, () => r()); });
    try {
      const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
      const res = await fetch(url + '/subscription-pool/antigravity/quota/read', { method: 'POST' });
      // `antigravityQuotaReader: null` falls back to the process-registered reader; none is registered in tests.
      expect(res.status).toBe(503);
      expect((await res.json()).code).toBe('antigravity-reader-off');
      const get = await fetch(url + '/subscription-pool/antigravity/quota');
      expect((await get.json())).toEqual({ machineId: null, readerRunning: false, thresholds: expect.objectContaining({ minFiveHourPct: 20, minWeeklyPct: 15 }), agentReserve: null, canaryRecords: [], creditVerification: null, creditGrantShare: expect.objectContaining({ grantRuns: {}, spent: expect.objectContaining({ usd: 0 }) }), accounts: [] });
      // creditVerification (D117/P24) is null here: the test config names no agent (projectName).
    } finally {
      await new Promise<void>((r) => srv.close(() => r()));
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/integration/antigravity-quota-reader-route.test.ts:cleanup-off' });
    }
  });
});
