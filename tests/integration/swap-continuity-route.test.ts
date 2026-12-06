// safe-fs-allow: isolated HTTP fixture cleanup uses SafeFsExecutor.
/**
 * Account-move continuity §4/§5 (docs/specs/account-move-continuity-repair.md), HTTP:
 *  - GET /subscription-pool/swap-continuity: 503 `swap-continuity-unavailable`
 *    with no store; 200 with rows/counts from a real SwapContinuityStore; never
 *    captured by GET /subscription-pool/:id.
 *  - POST /subscription-pool/swap: classed `interactive-refresh`; any
 *    `sourceCannotServe` in the body is ignored; usage-wall evidence is
 *    computed server-side from a fresh (<30 min) reading at >=100% with a reset ahead.
 */
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRoutes } from '../../src/server/routes.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { SwapContinuityStore, UNCONFIRMED_AFTER_MS } from '../../src/core/SwapContinuityStore.js';
import { WALL_READING_MAX_AGE_MS } from '../../src/core/moveContinuityWiring.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'swap continuity route HTTP cleanup' }); });

const HOUR = 3_600_000;
const AUTH = 'Bearer fixture';

type Quota = Record<string, unknown>;

function fixture(opts: { withStore: boolean; nowMs?: number } = { withStore: true }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swap-continuity-http-')); dirs.push(dir);
  const state = new StateManager(dir);
  const pool = new SubscriptionPool({ stateDir: dir });
  const add = (id: string, lastQuota?: Quota) => {
    const home = path.join(dir, id); fs.mkdirSync(home);
    pool.addFixture({ id, nickname: id, email: `${id}@example.test`, framework: 'claude-code', provider: 'anthropic', configHome: home });
    if (lastQuota) pool.update(id, { lastQuota } as never);
  };
  let clock = opts.nowMs ?? Date.now();
  const store = opts.withStore ? new SwapContinuityStore({ stateDir: dir, now: () => clock }) : undefined;
  const calls: Array<Record<string, unknown>> = [];
  const scheduler = { onQuotaPressure: async (args: Record<string, unknown>) => { calls.push(args); return { swapped: false, reason: 'fixture-scheduler' }; } };
  const running = [{ tmuxSession: 'echo-topic', framework: 'claude-code', subscriptionAccountId: 'walled', status: 'running' }];
  const app = express(); app.use(express.json());
  app.use(createRoutes({ config: { authToken: 'fixture', stateDir: dir, projectDir: dir, sessions: {}, subscriptionPool: {} }, startTime: new Date(), state,
    subscriptionPool: pool, quotaAwareScheduler: scheduler, sessionManager: { listRunningSessions: () => running },
    ...(store ? { swapContinuityStore: store } : {}) } as any));
  return { app, dir, pool, add, store, calls, setNow: (ms: number) => { clock = ms; } };
}

describe('GET /subscription-pool/swap-continuity', () => {
  it('503 swap-continuity-unavailable when no store is wired (and is not read as an account id)', async () => {
    const x = fixture({ withStore: false });
    x.add('walled');
    const r = await request(x.app).get('/subscription-pool/swap-continuity').set('Authorization', AUTH);
    expect(r.status).toBe(503);
    expect(r.body.code).toBe('swap-continuity-unavailable');
    expect(r.body.error).not.toMatch(/account .* not found/);
  });

  it('200 with rows newest first, counts by displayed state, refusals, and account ids (never paths)', async () => {
    const now = Date.parse('2026-12-06T12:00:00.000Z');
    const x = fixture({ withStore: true, nowMs: now });
    x.add('walled');
    const store = x.store!;
    store.registerContinuityConfirmer(() => undefined);
    const base = { framework: 'claude-code', resumeId: 'ba7cbe23-6ce3-4eb1-a924-c6b2271bd0d4', sourceAccountId: 'walled', landedAccountId: 'roomy', preStopSize: 120, preStopSha256: 'ab'.repeat(32) };
    store.record({ ...base, key: '101', sessionName: 'echo-a', movedAt: new Date(now - 3 * HOUR).toISOString(), state: 'resumed' });
    store.record({ ...base, key: '102', sessionName: 'echo-b', movedAt: new Date(now - 2 * HOUR).toISOString() });
    store.record({ ...base, key: '103', sessionName: 'echo-c', movedAt: new Date(now - 24 * HOUR).toISOString() }); // quiet pending
    store.record({ ...base, key: '104', sessionName: 'echo-d', movedAt: new Date(now - 90 * 60_000).toISOString() });
    store.record({ ...base, key: '105', sessionName: 'echo-e', movedAt: new Date(now - HOUR).toISOString(), state: 'fresh', resumeId: null });
    // 102: an inbound just over an hour ago, no confirmation → unconfirmed.
    expect(store.noteInbound('102', now - UNCONFIRMED_AFTER_MS - 1)).toBe(true);
    // 104: an inbound exactly an hour ago → still pending (strictly more than an hour is required).
    expect(store.noteInbound('104', now - UNCONFIRMED_AFTER_MS)).toBe(true);
    store.noteRefusal('placement-failed:no-resume-id');
    store.noteRefusal('placement-failed:no-resume-id');
    store.noteRefusal('deferred:no-wall-evidence');

    const r = await request(x.app).get('/subscription-pool/swap-continuity').set('Authorization', AUTH);
    expect(r.status).toBe(200);
    const byKey = Object.fromEntries(r.body.rows.map((row: { key: string; displayedState: string }) => [row.key, row.displayedState]));
    expect(byKey).toEqual({ '101': 'resumed', '102': 'unconfirmed', '103': 'pending', '104': 'pending', '105': 'fresh' });
    expect(r.body.rows.map((row: { key: string }) => row.key)).toEqual(['105', '104', '102', '101', '103']);
    expect(r.body.counts).toEqual({ pending: 2, resumed: 1, fresh: 1, unknown: 0, unconfirmed: 1 });
    expect(r.body.refusals).toEqual({ 'placement-failed:no-resume-id': 2, 'deferred:no-wall-evidence': 1 });
    expect(r.body.confirmerRegistered).toBe(true);
    expect(r.body.evictedPending).toBe(0);
    expect(r.body.rows[0]).toMatchObject({ sourceAccountId: 'walled', landedAccountId: 'roomy', framework: 'claude-code' });
    expect(JSON.stringify(r.body)).not.toContain(x.dir);
  });

  it('a row written before any confirmer stays `pending` even with an old inbound (not confirmable)', async () => {
    const now = Date.parse('2026-12-06T12:00:00.000Z');
    const x = fixture({ withStore: true, nowMs: now });
    x.store!.record({ key: '201', sessionName: 'echo-x', framework: 'codex-cli', resumeId: null, sourceAccountId: 'a', landedAccountId: 'b', preStopSize: null, preStopSha256: null, movedAt: new Date(now - 5 * HOUR).toISOString() });
    x.store!.noteInbound('201', now - 4 * HOUR);
    const r = await request(x.app).get('/subscription-pool/swap-continuity').set('Authorization', AUTH);
    expect(r.status).toBe(200);
    expect(r.body.rows[0]).toMatchObject({ key: '201', confirmable: false, displayedState: 'pending' });
    expect(r.body.confirmerRegistered).toBe(false);
  });

  it('200 with an empty record, and the /:id route still serves real accounts', async () => {
    const x = fixture({ withStore: true });
    x.add('walled');
    const r = await request(x.app).get('/subscription-pool/swap-continuity').set('Authorization', AUTH);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ rows: [], counts: { pending: 0, resumed: 0, fresh: 0, unknown: 0, unconfirmed: 0 }, refusals: {} });
    expect(r.body.id).toBeUndefined();
    const acct = await request(x.app).get('/subscription-pool/walled').set('Authorization', AUTH);
    expect(acct.status).toBe(200);
    expect(acct.body.id).toBe('walled');
    const missing = await request(x.app).get('/subscription-pool/nope').set('Authorization', AUTH);
    expect(missing.status).toBe(404);
  });
});

describe('POST /subscription-pool/swap — interactive class and server-side wall evidence', () => {
  const swap = (app: express.Express, body: Record<string, unknown>) => request(app).post('/subscription-pool/swap').set('Authorization', AUTH)
    .send({ sessionName: 'echo-topic', ...body });
  const wallQuota = (now: number, o: { pct?: number; ageMs?: number; resetInMs?: number; synthesized?: boolean } = {}): Quota => ({
    measuredAt: new Date(now - (o.ageMs ?? 60_000)).toISOString(),
    ...(o.synthesized ? { measuredAtSynthesized: true } : {}),
    windowsListed: ['fiveHour'],
    fiveHour: { utilizationPct: o.pct ?? 100, resetsAt: new Date(now + (o.resetInMs ?? HOUR)).toISOString() },
  });
  const bodyEvidence = { kind: 'login-expired', observedAt: new Date().toISOString() };

  it('passes callerClass interactive-refresh and usage-wall evidence for a fresh >=100% reading', async () => {
    const x = fixture({ withStore: true });
    const now = Date.now();
    x.add('walled', wallQuota(now));
    const r = await swap(x.app, { exhaustedAccountId: 'walled' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ enabled: true, swapped: false, reason: 'fixture-scheduler' });
    expect(x.calls).toHaveLength(1);
    expect(x.calls[0]).toMatchObject({ sessionName: 'echo-topic', exhaustedAccountId: 'walled', callerClass: 'interactive-refresh', framework: 'claude-code' });
    const ev = x.calls[0].sourceCannotServe as { kind: string; observedAt: string };
    expect(ev.kind).toBe('usage-wall');
    expect(Math.abs(Date.parse(ev.observedAt) - (x.calls[0].nowMs as number))).toBe(0);
    expect(x.calls[0].repairTargetAccountId).toBeUndefined();
  });

  it('ignores sourceCannotServe in the body: no reading → no evidence', async () => {
    const x = fixture({ withStore: true });
    x.add('walled');
    await swap(x.app, { exhaustedAccountId: 'walled', sourceCannotServe: bodyEvidence });
    expect(x.calls).toHaveLength(1);
    expect(x.calls[0].callerClass).toBe('interactive-refresh');
    expect(x.calls[0]).not.toHaveProperty('sourceCannotServe');
  });

  it('ignores the body evidence and replaces it with the server-computed wall when one holds', async () => {
    const x = fixture({ withStore: true });
    x.add('walled', wallQuota(Date.now()));
    await swap(x.app, { exhaustedAccountId: 'walled', sourceCannotServe: bodyEvidence });
    expect((x.calls[0].sourceCannotServe as { kind: string }).kind).toBe('usage-wall');
  });

  it('no evidence below the limit, on a stale reading, with the reset passed, or on a synthesized time', async () => {
    const now = Date.now();
    const cases: Array<[string, Quota]> = [
      ['at-99', wallQuota(now, { pct: 99 })],
      ['stale', wallQuota(now, { ageMs: WALL_READING_MAX_AGE_MS + 60_000 })],
      ['reset-passed', wallQuota(now, { resetInMs: -60_000 })],
      ['synthesized', wallQuota(now, { synthesized: true })],
    ];
    const x = fixture({ withStore: true });
    for (const [id, q] of cases) x.add(id, q);
    x.add('fresh-at-100', wallQuota(now, { ageMs: WALL_READING_MAX_AGE_MS - 60_000 }));
    for (const [id] of cases) await swap(x.app, { exhaustedAccountId: id, sourceCannotServe: bodyEvidence });
    await swap(x.app, { exhaustedAccountId: 'fresh-at-100' });
    expect(x.calls).toHaveLength(5);
    for (let i = 0; i < 4; i++) {
      expect(x.calls[i].callerClass, cases[i][0]).toBe('interactive-refresh');
      expect(x.calls[i], cases[i][0]).not.toHaveProperty('sourceCannotServe');
    }
    expect((x.calls[4].sourceCannotServe as { kind: string }).kind).toBe('usage-wall');
  });

  it('an unknown source account passes no evidence', async () => {
    const x = fixture({ withStore: true });
    await swap(x.app, { exhaustedAccountId: 'not-in-pool', sourceCannotServe: { kind: 'usage-wall', observedAt: new Date().toISOString() } });
    expect(x.calls[0]).not.toHaveProperty('sourceCannotServe');
    expect(x.calls[0].callerClass).toBe('interactive-refresh');
  });

  it('a targeted swap is a repair: it passes repairTargetAccountId and no interactive class', async () => {
    const x = fixture({ withStore: true });
    x.add('walled');
    x.add('roomy');
    await swap(x.app, { exhaustedAccountId: 'walled', targetAccountId: 'roomy' });
    expect(x.calls[0].repairTargetAccountId).toBe('roomy');
    expect(x.calls[0]).not.toHaveProperty('callerClass');
  });
});
