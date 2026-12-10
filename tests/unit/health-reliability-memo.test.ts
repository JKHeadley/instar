/**
 * /health is asked about every 3 s and its 24-hour reliability read is a synchronous SQLite
 * query, so the route keeps the last answer for 15 s. Real FeatureMetricsLedger behind the real
 * route; the route's clock (performance.now) is moved by hand, no real waiting.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { FeatureMetricsLedger } from '../../src/monitoring/FeatureMetricsLedger.js';

let ledger: FeatureMetricsLedger | null = null;

function appWith(metricsLedger: FeatureMetricsLedger): express.Express {
  const ctx = {
    config: { projectName: 'test', projectDir: '/tmp', stateDir: '/tmp/.instar', port: 0, sessions: {} as any, scheduler: {} as any } as any,
    sessionManager: { listRunningSessions: () => [], getCachedRunningSessions: () => ({ count: 0, sessions: [] }) } as any,
    state: { getJobState: () => null, getSession: () => null } as any,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, discoveryEvaluator: null,
    tokenLedger: null, featureMetricsLedger: metricsLedger, completionClaimVerifier: null,
    startTime: new Date(),
  } as unknown as RouteContext;
  const app = express();
  app.use(express.json());
  app.use('/', createRoutes(ctx));
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
  ledger?.close();
  ledger = null;
});

describe('/health reliability read is kept for 15 s', () => {
  it('asks the ledger once inside the window and again after it, with the new rows', async () => {
    let nowMs = 1_000_000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const reliability = vi.spyOn(ledger, 'reliability');
    const app = appWith(ledger);

    const first = await request(app).get('/health');
    expect(first.body.llmReliability.status).toBe('ok');

    for (let i = 0; i < 20; i++) ledger.record({ feature: 'MemoFailingGate', outcome: 'error' });
    nowMs += 14_000;
    const inside = await request(app).get('/health');
    expect(inside.status).toBe(200);
    expect(inside.body.llmReliability.status).toBe('ok');
    expect(reliability).toHaveBeenCalledTimes(1);

    nowMs += 1_000;
    const after = await request(app).get('/health');
    expect(reliability).toHaveBeenCalledTimes(2);
    expect(after.body.status).toBe('degraded');
    expect(after.body.llmReliability.components[0]).toMatchObject({ feature: 'MemoFailingGate', errors: 20, realCalls: 20 });
  });

  it('does not keep a failed read: the next call asks again', async () => {
    ledger = new FeatureMetricsLedger({ dbPath: ':memory:' });
    const reliability = vi.spyOn(ledger, 'reliability')
      .mockImplementationOnce(() => { throw new Error('db busy'); });
    const app = appWith(ledger);

    const failed = await request(app).get('/health');
    expect(failed.body.llmReliability).toEqual({ status: 'unavailable', components: [], reason: 'feature metrics query failed' });
    const next = await request(app).get('/health');
    expect(next.body.llmReliability.status).toBe('ok');
    expect(reliability).toHaveBeenCalledTimes(2);
  });
});
