// safe-fs-allow: test file — tmpdir fixtures only.

/**
 * Tier-2 integration: PATCH /config over the real routes pipeline (createRoutes behind the real
 * authMiddleware) refuses every spelling of the Antigravity binary-path setting, the same way it
 * refuses the canonical `sessions.frameworkBinaryPaths`. A refusal writes nothing to the config
 * file and changes nothing in the running config. An ordinary session setting still applies.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const AUTH = 'lever-fence-int-token';
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

let tmp: string;
let configPath: string;
let ctx: RouteContext;
let app: express.Express;

const START = { projectName: 'lever-fence', sessions: { maxSessions: 2 } };

function makeCtx(): RouteContext {
  return {
    config: {
      projectName: 'lever-fence',
      projectDir: tmp,
      stateDir: path.join(tmp, '.instar'),
      port: 0,
      authToken: AUTH,
      sessions: { maxSessions: 2 },
      scheduler: {},
    },
    sessionManager: { listRunningSessions: () => [] },
    state: { getJobState: () => null, getSession: () => null, listSessions: () => [] },
    scheduler: null,
    telegram: null,
    relationships: null,
    feedback: null,
    dispatches: null,
    updateChecker: null,
    autoUpdater: null,
    autoDispatcher: null,
    quotaTracker: null,
    publisher: null,
    viewer: null,
    tunnel: null,
    evolution: null,
    watchdog: null,
    triageNurse: null,
    topicMemory: null,
    startTime: new Date(),
  } as unknown as RouteContext;
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lever-fence-route-'));
  fs.mkdirSync(path.join(tmp, '.instar'), { recursive: true });
  configPath = path.join(tmp, '.instar', 'config.json');
  fs.writeFileSync(configPath, JSON.stringify(START, null, 2));
  ctx = makeCtx();
  app = express();
  app.use(express.json());
  app.use(authMiddleware(AUTH));
  app.use('/', createRoutes(ctx));
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/integration/config-patch-session-lever-fence.test.ts' });
});

const fileConfig = () => JSON.parse(fs.readFileSync(configPath, 'utf-8'));
const runtimeSessions = () => (ctx.config as unknown as { sessions: Record<string, unknown> }).sessions;

describe('PATCH /config: the Antigravity binary-path setting is operator-only', () => {
  it('CONTROL: the canonical frameworkBinaryPaths entry is refused', async () => {
    const r = await request(app).patch('/config').set(auth())
      .send({ sessions: { frameworkBinaryPaths: { 'antigravity-cli': '/tmp/not-agy' } } });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/not patchable via the API/);
  });

  it('sessions.antigravityCliPath is refused, and nothing is written or applied', async () => {
    const before = fs.readFileSync(configPath, 'utf-8');
    const r = await request(app).patch('/config').set(auth())
      .send({ sessions: { antigravityCliPath: '/tmp/not-agy' } });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/sessions\.antigravityCliPath/);
    expect(fs.readFileSync(configPath, 'utf-8')).toBe(before);
    expect(runtimeSessions()).not.toHaveProperty('antigravityCliPath');
  });

  it('a mixed patch is refused whole: the ordinary key beside it is not applied either', async () => {
    const r = await request(app).patch('/config').set(auth())
      .send({ sessions: { maxSessions: 5, antigravityCliPath: '/tmp/not-agy' } });
    expect(r.status).toBe(400);
    expect(fileConfig().sessions).toEqual({ maxSessions: 2 });
    expect(runtimeSessions().maxSessions).toBe(2);
  });

  it('the top-level spelling is refused too', async () => {
    const r = await request(app).patch('/config').set(auth()).send({ antigravityCliPath: '/tmp/not-agy' });
    expect(r.status).toBe(400);
    expect(fileConfig()).not.toHaveProperty('antigravityCliPath');
  });

  it('CONTROL: an ordinary session setting still applies', async () => {
    const r = await request(app).patch('/config').set(auth()).send({ sessions: { maxSessions: 3 } });
    expect(r.status).toBe(200);
    expect(fileConfig().sessions.maxSessions).toBe(3);
  });
});
