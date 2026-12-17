import { describe, it, expect, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

let dirs: string[] = [];
afterEach(() => {
  for (const d of dirs) {
    try { SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/integration/current-polling.test.ts' }); } catch { /* ignore */ }
  }
  dirs = [];
});
function tmp(): string {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'poll-status-int-'));
  dirs.push(d);
  return d;
}

function minimalCtx(over: Partial<RouteContext> = {}): RouteContext {
  const stateDir = path.join(tmp(), '.instar');
  return {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0 },
    sessionManager: { listRunningSessions: () => [], getCachedRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null },
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    correctionLedger: null, coordinator: null,
    startTime: new Date(),
    ...over,
  } as unknown as RouteContext;
}

function appWith(ctx: RouteContext): express.Express {
  const a = express();
  a.use(express.json());
  a.use('/', createRoutes(ctx));
  return a;
}

describe('explicit polling detail on local health', () => {
  it('requires configured authentication and exact opt-in before reading any sample', async () => {
    const ctx = minimalCtx();
    const probe = vi.fn(() => null);
    ctx.currentPolling = probe;
    const app = appWith(ctx);
    const url = '/health?currentPolling=1';
    expect((await request(app).get(url)).body).not.toHaveProperty('currentPolling');
    ctx.config.authToken = 'fixture-secret';
    expect((await request(app).get(url)).body).not.toHaveProperty('currentPolling');
    expect((await request(app).get(url).set('Authorization', 'Bearer invalid')).body).not.toHaveProperty('currentPolling');
    for (const query of ['', '?currentPolling=true', '?currentPolling=1&currentPolling=1']) {
      const res = await request(app).get('/health' + query).set('Authorization', 'Bearer fixture-secret');
      expect(res.status).toBe(200);
      expect(res.body).not.toHaveProperty('currentPolling');
    }
    expect(probe).not.toHaveBeenCalled();
    probe.mockImplementation(() => { throw new Error('private-failure'); });
    const res = await request(app).get(url).set('Authorization', 'Bearer fixture-secret');
    expect(probe).toHaveBeenCalledOnce();
    expect(res.status).toBe(200);
    expect(res.body.currentPolling).toBeNull();
    expect(res.text).not.toContain('private-failure');
  });
});
