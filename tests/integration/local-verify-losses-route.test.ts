// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-2 integration test for GET /local-verify/losses over the real HTTP pipeline (supertest +
 * createRoutes on a temp state dir, real audit-log lines, a rotated file included).
 *  - wiring: the route is registered by createRoutes and reads the real log (a line written after
 *    the routes were built is counted);
 *  - a rotated file that reaches into the day is read, and coverage says complete;
 *  - a bad day answers 400; no log answers 200 with zeros and coverage incomplete (never a silent full zero).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'local-verify-losses-route.test.ts' }); });

function app(stateDir: string): express.Express {
  const ctx = {
    config: { projectName: 'echo', projectDir: path.dirname(stateDir), stateDir, port: 0, monitoring: {} } as never,
    sessionManager: { listRunningSessions: () => [] } as never,
    state: { getJobState: () => null, getSession: () => null } as never,
    scheduler: null, telegram: null, relationships: null, feedback: null, dispatches: null,
    updateChecker: null, autoUpdater: null, autoDispatcher: null, quotaTracker: null,
    publisher: null, viewer: null, tunnel: null, evolution: null, watchdog: null,
    triageNurse: null, topicMemory: null, feedbackAnomalyDetector: null, discoveryEvaluator: null,
    greenPrAutoMerger: null, guardLatchStore: null, liveConfig: null,
    startTime: new Date(),
  } as unknown as RouteContext;
  const a = express();
  a.use(express.json());
  a.use(createRoutes(ctx));
  return a;
}

function tmpState(): string {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lvlosses-int-')));
  dirs.push(d);
  fs.mkdirSync(path.join(d, 'logs'), { recursive: true });
  return d;
}

const line = (o: Record<string, unknown>) => JSON.stringify(o) + '\n';

describe('GET /local-verify/losses', () => {
  it('reads the rotated file and the live log, counting a line written after the routes were built', async () => {
    const sd = tmpState();
    const log = path.join(sd, 'logs', 'local-verify.jsonl');
    fs.writeFileSync(`${log}.1`, line({ ts: '2026-12-13T07:00:00.000Z', event: 'boot' })
      + line({ ts: '2026-12-13T18:00:00.000Z', event: 'record', pr: 1, outcome: 'success' }));
    const a = app(sd);
    fs.writeFileSync(log, line({ ts: '2026-12-13T19:00:00.000Z', event: 'main-local-corroboration', headSha: 'h1' }));
    const r = await request(a).get('/local-verify/losses?day=2026-12-13');
    expect(r.status).toBe(200);
    expect(r.body.day).toBe('2026-12-13');
    expect(r.body.coverage.complete).toBe(true);
    expect(r.body.a4).toMatchObject({ passes: 1, notMergedWithin10: 1, prs: [1] });
    expect(r.body.a3).toEqual({ timer: 1, audits: 0, total: 1 });
  });

  it('answers 400 for a bad day', async () => {
    const r = await request(app(tmpState())).get('/local-verify/losses?day=13-12-2026');
    expect(r.status).toBe(400);
  });

  it('with no log answers zeros and says coverage is incomplete', async () => {
    const r = await request(app(tmpState())).get('/local-verify/losses?day=2026-12-13');
    expect(r.status).toBe(200);
    expect(r.body.coverage).toEqual({ oldestLine: null, complete: false, readError: null });
    expect(r.body.a4.passes).toBe(0);
  });
});
