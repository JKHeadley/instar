import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import {
  _resetHostSpawnSemaphoreForTest, configureHostSpawnSemaphore, getHostSpawnSemaphore,
} from '../../src/core/hostSpawnSemaphore.js';
import { _resetSpawnPollersForTest } from '../../src/core/SpawnCapIntelligenceProvider.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

/**
 * docs/specs/host-wide-spawn-cap.md D1.2 / D3 — the operator-ceiling acceptance matrix, row by
 * row, over the real routes; and the lock-free `/spawn-limiter` host view.
 */

const GiB = 1024 ** 3;
let home: string;
let realHomedir: typeof os.homedir;
let operatorSessionValid = false;

function ctx(): RouteContext {
  return {
    config: { projectName: 'echo', port: 0, version: '1.3.2147', stateDir: path.join(home, 'state') },
    verifyDashboardOperatorSession: (token: string | undefined) => operatorSessionValid && token === 'pin-ok',
    sessionManager: { listRunningSessions: () => [] } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null,
    tokenLedger: null, featureMetricsLedger: null, resourceLedger: null,
    startTime: new Date(),
  } as unknown as RouteContext;
}

function app(): express.Express {
  const a = express();
  a.use(express.json());
  a.use('/', createRoutes(ctx()));
  return a;
}

function configure(cap: number, totalMem = 16 * GiB) {
  configureHostSpawnSemaphore({
    maxConcurrent: cap, acquireMs: 1000, waitersMax: 8,
    interactivePriority: { enabled: true, ri: 2, rb: 2 },
    sharedCap: { agentId: 'echo', instarVersion: '1.3.2147', totalMemBytes: totalMem, heartbeatMs: 60_000 },
  });
  getHostSpawnSemaphore().declare();
}

beforeEach(() => {
  _resetHostSpawnSemaphoreForTest();
  _resetSpawnPollersForTest();
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-ceiling-'));
  fs.mkdirSync(path.join(home, '.instar'), { recursive: true });
  realHomedir = os.homedir;
  (os as unknown as { homedir: () => string }).homedir = () => home;
  operatorSessionValid = false;
});
afterEach(() => {
  (os as unknown as { homedir: () => string }).homedir = realHomedir;
  _resetHostSpawnSemaphoreForTest();
  _resetSpawnPollersForTest();
  SafeFsExecutor.safeRmSync(home, { recursive: true, force: true, operation: 'tests/integration/spawn-limiter-ceiling.test.ts:afterEach' });
});

describe('GET /spawn-limiter — host view (D3)', () => {
  it('reports the effective cap, its source, the own cap, the ceiling and the reservation, lock-free', async () => {
    configure(8); // 16 GB host → ceiling 20
    const res = await request(app()).get('/spawn-limiter');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ cap: 8, effectiveCap: 8, ownCap: 8, effectiveCapSource: 'declarations', ceiling: 20, hostCeiling: 20, ceilingScope: 'per-user-home', operatorCeiling: null });
    expect(res.body.reservation).toEqual({ ri: 2, rb: 2, state: 'full' });
    expect(res.body.certified).toBe(true);
    expect(res.body.undeclaredHolderPids).toEqual([]);
    expect(res.body.declarations).toBe(1);
    expect(fs.existsSync(path.join(home, '.instar', 'host-spawn-caps.json'))).toBe(true);
  });
});

describe('PATCH /spawn-limiter — the operator-ceiling acceptance matrix (D1.2)', () => {
  it('a bearer on loopback with the agent header may LOWER the ceiling, labelled by: agent', async () => {
    configure(8);
    const res = await request(app()).patch('/spawn-limiter').set('X-Instar-AgentId', 'echo').send({ operatorCeiling: 10 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, operatorCeiling: 10, by: 'agent', effectiveCeiling: 10 });
    const view = await request(app()).get('/spawn-limiter');
    expect(view.body.ceiling).toBe(10);
    expect(view.body.ceilingSource).toBe('operator-ceiling');
    expect(view.body.operatorCeiling).toMatchObject({ value: 10, by: 'agent', agentId: 'echo' });
  });

  it('a bearer without the verified agent header is refused 403', async () => {
    configure(8);
    const res = await request(app()).patch('/spawn-limiter').send({ operatorCeiling: 10 });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('agent_id_header_required');
  });

  it('a bearer through the tunnel (forwarding header) is refused 403', async () => {
    configure(8);
    const res = await request(app()).patch('/spawn-limiter').set('X-Instar-AgentId', 'echo').set('X-Forwarded-For', '203.0.113.9').send({ operatorCeiling: 10 });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('operator-session-required');
  });

  it('a bearer can never raise: not below the current effective ceiling → 403, clearing → 403', async () => {
    configure(8);
    await request(app()).patch('/spawn-limiter').set('X-Instar-AgentId', 'echo').send({ operatorCeiling: 10 });
    const up = await request(app()).patch('/spawn-limiter').set('X-Instar-AgentId', 'echo').send({ operatorCeiling: 12 });
    expect(up.status).toBe(403);
    expect(up.body.error).toBe('not-lower');
    const clear = await request(app()).patch('/spawn-limiter').set('X-Instar-AgentId', 'echo').send({ operatorCeiling: null });
    expect(clear.status).toBe(403);
    expect((await request(app()).get('/spawn-limiter')).body.ceiling).toBe(10);
  });

  it('the operator session may lower from any origin AND clear (raising the host back)', async () => {
    configure(8);
    operatorSessionValid = true;
    const lower = await request(app()).patch('/spawn-limiter').set('X-Instar-Operator-Session', 'pin-ok').set('X-Forwarded-For', '203.0.113.9').send({ operatorCeiling: 6 });
    expect(lower.status).toBe(200);
    expect(lower.body).toMatchObject({ ok: true, operatorCeiling: 6, by: 'operator' });
    expect((await request(app()).get('/spawn-limiter')).body.effectiveCap).toBe(6); // the operator's number wins over the declared 8
    const clear = await request(app()).patch('/spawn-limiter').set('X-Instar-Operator-Session', 'pin-ok').send({ operatorCeiling: null });
    expect(clear.status).toBe(200);
    expect((await request(app()).get('/spawn-limiter')).body).toMatchObject({ ceiling: 20, effectiveCap: 8, operatorCeiling: null });
  });

  it('a value outside [4, hostCeiling] is 400 whoever asks; a ceiling below ri+rb+1 is accepted and the reserves clamp to it', async () => {
    configure(8);
    operatorSessionValid = true;
    for (const bad of [0, 1, 3, 21, 'x', 4.5]) {
      const r = await request(app()).patch('/spawn-limiter').set('X-Instar-Operator-Session', 'pin-ok').send({ operatorCeiling: bad });
      expect(r.status, `value ${String(bad)}`).toBe(400);
    }
    const r = await request(app()).patch('/spawn-limiter').set('X-Instar-Operator-Session', 'pin-ok').send({ operatorCeiling: 4 });
    expect(r.status).toBe(200);
    const view = (await request(app()).get('/spawn-limiter')).body;
    expect(view.effectiveCap).toBe(4);
    expect(view.reservation).toEqual({ ri: 2, rb: 0, state: 'full' });
  });
});

describe('/capabilities carries the live spawn section (D3)', () => {
  it('the spawnLimiter capability reports the same numbers as /spawn-limiter', async () => {
    const { spawnLimiterCapabilitySummary, spawnLimiterView } = await import('../../src/server/spawnLimiterView.js');
    const route = spawnLimiterView();
    const cap = spawnLimiterCapabilitySummary();
    expect(cap.endpoints).toEqual(['GET /spawn-limiter', 'PATCH /spawn-limiter']);
    expect(cap.effectiveCap).toBe(route.effectiveCap);
    expect(cap.effectiveCapSource).toBe(route.effectiveCapSource);
    expect(cap.certified).toBe(route.certified);
    expect(cap.reservation).toEqual(route.reservation);
  });
});
