// safe-fs-allow: test file — tmpdir fixtures only.

/**
 * Tier-2 integration: PATCH /config over the real routes pipeline (createRoutes behind the real
 * authMiddleware) refuses every spelling of the Antigravity binary-path setting, the same way it
 * refuses the canonical `sessions.frameworkBinaryPaths`. A refusal writes nothing to the config
 * file and changes nothing in the running config. An ordinary session setting still applies.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createRoutes, type RouteContext } from '../../src/server/routes.js';
import { authMiddleware } from '../../src/server/middleware.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { Session } from '../../src/core/types.js';
import { randomInt, randomUUID } from 'node:crypto';

const AUTH = 'lever-fence-int-token';
const auth = () => ({ Authorization: `Bearer ${AUTH}` });

let tmp: string;
let configPath: string;
let ctx: RouteContext;
let app: express.Express;

const START = { projectName: 'lever-fence', sessions: { maxSessions: 2 } };

function makeCtx(): RouteContext {
  const state = new StateManager(path.join(tmp, '.instar'));
  const sessionManager = new SessionManager({
    projectName: 'lever-fence', projectDir: tmp, maxSessions: 2, protectedSessions: [], completionPatterns: [],
    tmuxPath: '/unused/tmux', claudePath: '/unused/claude',
  }, state);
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
    sessionManager, state,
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

describe('PATCH /config changes the running session limit', () => {
  it('enforces the new limit on the next spawn by the same manager', async () => {
    const manager = ctx.sessionManager;
    const running = sessionRecord('occupied');
    vi.spyOn(manager, 'listRunningSessions').mockReturnValue([running]);
    const launch = vi.spyOn(manager as unknown as LaunchBoundary, 'spawnSessionInternal')
      .mockResolvedValue(sessionRecord('worker'));
    const options = { name: 'worker', prompt: 'Check the fixture.' };
    await manager.spawnSession(options);
    const response = await request(app).patch('/config').set(auth()).send({ sessions: { maxSessions: 1 } });
    expect(response.status).toBe(200);
    expect(response.body.appliedLive).toContain('sessions.maxSessions');
    expect(runtimeSessions().maxSessions).toBe(1);
    expect(fileConfig().sessions.maxSessions).toBe(1);
    await expect(manager.spawnSession(options)).rejects.toMatchObject({
      code: 'session-capacity-refused', running: 1, limit: 1,
    });
    expect(launch).toHaveBeenCalledTimes(1);
    vi.mocked(manager.listRunningSessions).mockReturnValue([
      running, sessionRecord('second'), sessionRecord('third'),
    ]);
    expect(manager.interactiveSpawnCapacity()).toMatchObject({ ok: false });

  });

  it.each([0, -1, 1.5, '3', null, Number.MAX_SAFE_INTEGER])('refuses invalid limit %j atomically', async value => {
    const response = await request(app).patch('/config').set(auth()).send({ sessions: { maxSessions: value } });
    expect(response.status).toBe(400);
    expect(runtimeSessions().maxSessions).toBe(2);
    expect(ctx.sessionManager.getMaxSessions()).toBe(2);
    expect(fileConfig().sessions.maxSessions).toBe(2);
  });
});

type LaunchBoundary = {
  spawnSessionInternal(options: Parameters<SessionManager['spawnSession']>[0]): Promise<Session>;
};

function sessionRecord(name: string, telegramTopicId?: number): Session {
  return {
    id: randomUUID(), name, tmuxSession: 'fixture-' + name, status: 'running',
    startedAt: new Date().toISOString(), telegramTopicId,
  };
}

describe('POST /sessions/spawn admits one live session per topic', () => {
  it('refuses a second name, accepts another topic, and replaces a dead session', async () => {
    const manager = ctx.sessionManager;
    const live = new Set<string>();
    vi.spyOn(manager, 'tmuxSessionExists').mockImplementation(name => live.has(name));
    vi.spyOn(manager, 'isSessionAlive').mockImplementation(name => live.has(name));
    // As in production: the server hands the manager the topic registry the spawn route writes, and a
    // headless session record carries NO telegramTopicId, so the guard must find it through the registry.
    (manager as unknown as { registryPath: string | null }).registryPath = path.join(tmp, '.instar', 'topic-session-registry.json');
    const launch = vi.spyOn(manager as unknown as LaunchBoundary, 'spawnSessionInternal')
      .mockImplementation(async ({ name }) => {
        const session = sessionRecord(name);
        ctx.state.saveSession(session);
        live.add(session.tmuxSession);
        return session;
      });
    const topic = randomInt(1, 1000000);
    const spawn = (name: string, topicId: number) => request(app).post('/sessions/spawn')
      .set(auth()).send({ name, topicId, prompt: 'Check the fixture.' });
    const first = await spawn('primary', topic);
    expect(first.status).toBe(201);
    const duplicate = await spawn('alternate', topic);
    expect(duplicate.status).toBe(409);
    expect(JSON.stringify(duplicate.body)).toContain(first.body.name);
    expect(launch).toHaveBeenCalledTimes(1);
    // A lane spawn is required to carry a topic and may share its orchestrator's: never refused here.
    const lane = await request(app).post('/sessions/spawn').set(auth())
      .send({ name: 'review-worker', topicId: topic, prompt: 'Check the fixture.', spawnRole: 'lane' });
    expect(lane.status).toBe(201);
    expect(launch).toHaveBeenCalledTimes(2);
    live.delete(lane.body.tmuxSession); // the fixture cap is 2: end the lane before the next start
    expect((await spawn('neighbor', topic + 1)).status).toBe(201);
    live.delete(first.body.tmuxSession);
    expect((await spawn('replacement', topic)).status).toBe(201);
    expect(launch).toHaveBeenCalledTimes(4);
  });
});
