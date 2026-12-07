// safe-fs-allow: production-wiring fixtures use isolated state directories.
/**
 * E2E test — account-move continuity (docs/specs/account-move-continuity-repair.md §4/§5).
 *
 * Tests the PRODUCTION path as far as it can be built in-process:
 *   1. server.ts creates the store as `new SwapContinuityStore({ stateDir: config.stateDir })`
 *      and hands it to AgentServer as `swapContinuityStore` (asserted on the source, since the
 *      full boot needs Telegram/Slack and a tmux server).
 *   2. A real AgentServer built with that store answers GET /subscription-pool/swap-continuity
 *      with 200 (not 503); without it, 503 `swap-continuity-unavailable` (the dark path).
 *   3. POST /subscription-pool/swap through the real AgentServer and a real QuotaAwareScheduler
 *      reaches the refresh primitive as `interactive-refresh` with server-computed wall evidence,
 *      and reports a continuity refusal as nothing moved.
 *   4. The record survives a server restart (a new store over the same stateDir).
 *
 * Not covered here: the spec's "a swap of a fixture Codex session in a non-default home leaves
 * the source running" needs the real SessionRefresh + SessionManager + tmux; that is the
 * live user-channel proof's job.
 */
import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { InitiativeTracker } from '../../src/core/InitiativeTracker.js';
import { SubscriptionPool } from '../../src/core/SubscriptionPool.js';
import { QuotaAwareScheduler } from '../../src/core/QuotaAwareScheduler.js';
import { SwapContinuityStore } from '../../src/core/SwapContinuityStore.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => { while (cleanups.length) await cleanups.pop()!(); });

type RefreshIntent = { sessionName: string; accountId: string; callerClass?: string; sourceCannotServe?: { kind: string } };

function boot(opts: { wired: boolean; refreshResult?: unknown; stateDir?: string }) {
  let stateDir = opts.stateDir;
  let dir: string;
  if (!stateDir) {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'move-continuity-alive-'));
    cleanups.push(() => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'account-move continuity e2e cleanup' }));
    stateDir = path.join(dir, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
  } else {
    dir = path.dirname(stateDir);
  }
  const state = new StateManager(stateDir);
  const pool = new SubscriptionPool({ stateDir });
  const now = Date.now();
  const add = (id: string, util: number) => {
    const home = path.join(dir, id); fs.mkdirSync(home, { recursive: true });
    if (!pool.get(id)) pool.addFixture({ id, nickname: id, email: `${id}@example.test`, framework: 'claude-code', provider: 'anthropic', configHome: home });
    pool.update(id, { lastQuota: { measuredAt: new Date(now).toISOString(), windowsListed: ['sevenDay'],
      sevenDay: { utilizationPct: util, resetsAt: new Date(now + 48 * 3_600_000).toISOString() } } } as never);
  };
  add('walled', 100);
  add('roomy', 10);
  const intents: RefreshIntent[] = [];
  const scheduler = new QuotaAwareScheduler({ listAccounts: () => pool.list(), refreshFn: (async (intent: RefreshIntent) => {
    intents.push(intent);
    return opts.refreshResult ?? { ok: false, code: 'placement-failed:no-resume-id' };
  }) as never });
  // Same construction as src/commands/server.ts.
  const store = opts.wired ? new SwapContinuityStore({ stateDir }) : undefined;
  const sessionManager = createMockSessionManager() as any; sessionManager.on = () => undefined;
  const config = { projectName: 'move-continuity-alive', projectDir: dir, stateDir, port: 0, authToken: 'fixture', developmentAgent: true,
    sessions: { claudePath: '/usr/bin/echo', maxSessions: 5, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
    scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {} } as unknown as InstarConfig;
  const server = new AgentServer({ config, sessionManager, state, initiativeTracker: new InitiativeTracker(stateDir),
    subscriptionPool: pool, quotaAwareScheduler: scheduler, ...(store ? { swapContinuityStore: store } : {}) });
  cleanups.push(async () => { store?.close(); await server.stop(); });
  const app = server.getApp();
  return {
    stateDir, store, intents,
    readRecord: () => request(app).get('/subscription-pool/swap-continuity').set('Authorization', 'Bearer fixture'),
    swap: (body: Record<string, unknown>) => request(app).post('/subscription-pool/swap').set('Authorization', 'Bearer fixture').send(body),
  };
}

describe('account-move continuity — production path', () => {
  it('server.ts constructs the store from config.stateDir and passes it to AgentServer', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/commands/server.ts'), 'utf-8');
    expect(src).toContain('new SwapContinuityStore({ stateDir: config.stateDir })');
    expect(src).toContain('swapContinuityStore: _swapContinuityStore ?? undefined');
    const agentServer = fs.readFileSync(path.join(ROOT, 'src/server/AgentServer.ts'), 'utf-8');
    expect(agentServer).toContain('swapContinuityStore: options.swapContinuityStore ?? null');
  });

  it('FEATURE ALIVE: GET /subscription-pool/swap-continuity answers 200 when the store is wired', async () => {
    const x = boot({ wired: true });
    const r = await x.readRecord();
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ rows: [], counts: { pending: 0, resumed: 0, fresh: 0, unknown: 0, unconfirmed: 0 }, refusals: {}, evictedPending: 0 });
  });

  it('the dark path: without the store the route answers 503 swap-continuity-unavailable', async () => {
    const x = boot({ wired: false });
    const r = await x.readRecord();
    expect(r.status).toBe(503);
    expect(r.body.code).toBe('swap-continuity-unavailable');
  });

  it('FEATURE ALIVE: a plain swap reaches the refresh primitive as interactive-refresh with server-side wall evidence; a refusal moves nothing', async () => {
    const x = boot({ wired: true });
    const r = await x.swap({ sessionName: 'echo-topic', exhaustedAccountId: 'walled', sourceCannotServe: { kind: 'login-expired', observedAt: new Date().toISOString() } });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ enabled: true, swapped: false, toAccountId: 'roomy', reason: 'placement-failed:no-resume-id' });
    expect(r.body.outcome).toBeUndefined(); // a refusal, not a wait
    expect(x.intents).toHaveLength(1);
    expect(x.intents[0]).toMatchObject({ sessionName: 'echo-topic', accountId: 'roomy', callerClass: 'interactive-refresh' });
    expect(x.intents[0].sourceCannotServe?.kind).toBe('usage-wall');
  });

  it('a busy-at-stop refusal is reported as a wait (deferred), and a resumed move as swapped-and-resumed', async () => {
    const busy = boot({ wired: true, refreshResult: { ok: false, code: 'placement-failed:busy-at-stop' } });
    const b = await busy.swap({ sessionName: 'echo-topic', exhaustedAccountId: 'walled' });
    expect(b.body).toMatchObject({ swapped: false, reason: 'placement-failed:busy-at-stop', outcome: 'deferred' });

    const ok = boot({ wired: true, refreshResult: { ok: true, continuity: 'resumed' } });
    const o = await ok.swap({ sessionName: 'echo-topic', exhaustedAccountId: 'walled' });
    expect(o.body).toMatchObject({ swapped: true, toAccountId: 'roomy', reason: 'swapped-and-resumed', continuity: 'resumed' });

    const legacy = boot({ wired: true, refreshResult: true });
    const l = await legacy.swap({ sessionName: 'echo-topic', exhaustedAccountId: 'walled' });
    expect(l.body).toMatchObject({ swapped: true, reason: 'swapped-unknown', continuity: 'unknown' });
  });

  it('the record survives a restart: rows written by one server are served by the next', async () => {
    const first = boot({ wired: true });
    first.store!.record({ key: '777', sessionName: 'echo-moved', framework: 'codex-cli', resumeId: null, sourceAccountId: 'walled',
      landedAccountId: 'roomy', preStopSize: null, preStopSha256: null, movedAt: new Date().toISOString(), state: 'fresh' });
    first.store!.noteRefusal('deferred:no-wall-evidence');
    first.store!.close();
    const second = boot({ wired: true, stateDir: first.stateDir });
    const r = await second.readRecord();
    expect(r.status).toBe(200);
    expect(r.body.rows).toHaveLength(1);
    expect(r.body.rows[0]).toMatchObject({ key: '777', displayedState: 'fresh', sourceAccountId: 'walled', landedAccountId: 'roomy' });
    expect(r.body.counts.fresh).toBe(1);
    expect(r.body.refusals).toEqual({ 'deferred:no-wall-evidence': 1 });
  });
});
