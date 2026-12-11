// safe-fs-allow: isolated HTTP fixture cleanup uses SafeFsExecutor.
/**
 * POST /subscription-pool/swap writes one kind:'manual' row to state/swap-ledger.jsonl
 * for every manual move, through the real SwapLedger writer.
 * Regression for 11 Dec 2026 (Studio): a manual move of echo-disk-steward stopped the
 * session and left no ledger row, so audits of swap-killed sessions could only give a floor.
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
import { QuotaAwareScheduler } from '../../src/core/QuotaAwareScheduler.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'manual swap ledger HTTP cleanup' }); });

const ALLOWED = new Set(['ts', 'kind', 'decision', 'session', 'machineId', 'from', 'to', 'resultReason']);

function fixture(refresh: () => Promise<unknown>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'swap-manual-ledger-')); dirs.push(dir);
  const state = new StateManager(dir);
  const pool = new SubscriptionPool({ stateDir: dir });
  const now = Date.now();
  for (const [id, util] of [['sagemind-adriana', 20], ['sagemind-echo', 10]] as const) {
    const home = path.join(dir, id); fs.mkdirSync(home);
    pool.addFixture({ id, nickname: id, email: `${id}@example.test`, framework: 'claude-code', provider: 'anthropic', configHome: home });
    pool.update(id, { lastQuota: { measuredAt: new Date(now).toISOString(), windowsListed: ['sevenDay'],
      sevenDay: { utilizationPct: util, resetsAt: new Date(now + 120 * 3_600_000).toISOString() } } });
  }
  const scheduler = new QuotaAwareScheduler({ listAccounts: () => pool.list(), refreshFn: refresh as never });
  const running = [{ tmuxSession: 'echo-disk-steward', framework: 'claude-code', subscriptionAccountId: 'sagemind-adriana', status: 'running' }];
  const app = express(); app.use(express.json());
  app.use(createRoutes({ config: { authToken: 'fixture', stateDir: dir, projectDir: dir, sessions: {}, subscriptionPool: {} }, startTime: new Date(), state,
    subscriptionPool: pool, quotaAwareScheduler: scheduler, meshSelfId: 'studio', sessionManager: { listRunningSessions: () => running } } as any));
  const swap = (body: Record<string, unknown>) => request(app).post('/subscription-pool/swap').set('Authorization', 'Bearer fixture')
    .send({ sessionName: 'echo-disk-steward', exhaustedAccountId: 'sagemind-adriana', ...body });
  const rows = () => {
    const p = path.join(dir, 'state', 'swap-ledger.jsonl');
    return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  };
  return { swap, rows };
}

describe('POST /subscription-pool/swap — manual moves leave a ledger row', () => {
  it('a completed move writes exactly one manual swapped row with session, from, to and reason', async () => {
    const x = fixture(async () => ({ ok: true }));
    const r = await x.swap({ targetAccountId: 'sagemind-echo' });
    expect(r.body).toMatchObject({ swapped: true, toAccountId: 'sagemind-echo' });
    const rows = x.rows();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'manual', decision: 'swapped', session: 'echo-disk-steward', machineId: 'studio',
      from: 'sagemind-adriana', to: 'sagemind-echo', resultReason: 'swapped-and-resumed' });
    for (const key of Object.keys(rows[0])) expect(ALLOWED.has(key)).toBe(true);
  });

  it('a refused move (target is the source) writes one manual refused row; the session was never touched', async () => {
    let calls = 0;
    const x = fixture(async () => { calls += 1; return { ok: true }; });
    await x.swap({ targetAccountId: 'sagemind-adriana' });
    expect(calls).toBe(0);
    expect(x.rows()).toEqual([expect.objectContaining({ kind: 'manual', decision: 'refused', resultReason: 'repair-target-is-source' })]);
  });

  it('a refresh that reports failure writes one manual failed row with the result reason as returned', async () => {
    const x = fixture(async () => ({ ok: false, code: 'resume-failed-restored-old-account' }));
    const r = await x.swap({ targetAccountId: 'sagemind-echo' });
    expect(r.body.swapped).toBe(false);
    expect(x.rows()).toEqual([expect.objectContaining({ kind: 'manual', decision: 'failed', from: 'sagemind-adriana', to: 'sagemind-echo',
      resultReason: 'resume-failed-restored-old-account' })]);
  });

  it('a thrown swap writes one failed row with only the error class name, never the message', async () => {
    const x = fixture(async () => { throw new TypeError('secret-looking message text'); });
    const r = await x.swap({ targetAccountId: 'sagemind-echo' });
    expect(r.status).toBe(500);
    const rows = x.rows();
    expect(rows).toEqual([expect.objectContaining({ kind: 'manual', decision: 'failed', resultReason: 'TypeError' })]);
    expect(JSON.stringify(rows)).not.toContain('secret-looking');
  });

  it('a request rejected for its shape writes no row (nothing was attempted)', async () => {
    const x = fixture(async () => ({ ok: true }));
    expect((await x.swap({ targetAccountId: 7 })).status).toBe(400);
    expect(x.rows()).toHaveLength(0);
  });
});
