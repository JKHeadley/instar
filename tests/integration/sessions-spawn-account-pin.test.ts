// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Integration — POST /sessions/spawn with `accountId` launches on exactly that pool account
 * (sessionSpawnAccountPin.ts). Full HTTP route pipeline; only the session manager is the shared
 * mock, wrapped to record the options the route passes to spawnSession.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createRoutes } from '../../src/server/routes.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { createMockSessionManager } from '../helpers/setup.js';

describe('POST /sessions/spawn — accountId pins the launch account', () => {
  let tmpDir: string;
  let calls: any[];

  const accounts = [
    { id: 'gearfinity3d', framework: 'claude-code', configHome: '/h/.claude-gear', status: 'active' },
    { id: 'signed-out', framework: 'claude-code', configHome: '/h/.claude-out', status: 'needs-reauth' },
    { id: 'codex-amrch', framework: 'codex-cli', configHome: '/h/.codex-amrch', status: 'active' },
  ];

  function app(withPool: boolean): express.Express {
    const a = express();
    a.use(express.json());
    const sm: any = createMockSessionManager();
    const orig = sm.spawnSession.bind(sm);
    sm.spawnSession = async (opts: any) => { calls.push(opts); return orig(opts); };
    const ctx: any = {
      config: { authToken: 'test', stateDir: tmpDir, port: 0 },
      sessionManager: sm,
      startTime: new Date(),
      subscriptionPool: withPool ? { list: () => accounts } : undefined,
    };
    a.use(createRoutes(ctx));
    return a;
  }

  const spawn = (a: express.Express, body: Record<string, unknown>) =>
    request(a).post('/sessions/spawn').set('Authorization', 'Bearer test').send({ name: 'ladder-helper', prompt: 'go', ...body });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spawn-account-pin-'));
    fs.mkdirSync(path.join(tmpDir, 'state'), { recursive: true });
    calls = [];
  });

  afterEach(() => {
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/sessions-spawn-account-pin.test.ts' });
  });

  it('a named active account reaches spawnSession as accountPin with its own framework', async () => {
    const res = await spawn(app(true), { accountId: 'gearfinity3d' });
    expect(res.status).toBe(201);
    expect(calls).toHaveLength(1);
    expect(calls[0].accountPin).toEqual({ accountId: 'gearfinity3d', configHome: '/h/.claude-gear' });
    expect(calls[0].framework).toBe('claude-code');
  });

  it('without accountId the route passes no pin (unchanged behaviour)', async () => {
    const res = await spawn(app(true), {});
    expect(res.status).toBe(201);
    expect(calls[0].accountPin).toBeUndefined();
  });

  it('an account that needs sign-in is refused and nothing is spawned', async () => {
    const res = await spawn(app(true), { accountId: 'signed-out' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('account-not-usable');
    expect(calls).toHaveLength(0);
  });

  it('a mismatched framework is refused and nothing is spawned', async () => {
    const res = await spawn(app(true), { accountId: 'codex-amrch', framework: 'claude-code' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('account-framework-mismatch');
    expect(calls).toHaveLength(0);
  });

  it('a codex account with no framework on a claude-default agent is refused (model and ultracode were checked for claude-code)', async () => {
    const res = await spawn(app(true), { accountId: 'codex-amrch' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('account-framework-mismatch');
    expect(calls).toHaveLength(0);
  });

  it('a codex account with framework codex-cli is pinned', async () => {
    const res = await spawn(app(true), { accountId: 'codex-amrch', framework: 'codex-cli' });
    expect(res.status).toBe(201);
    expect(calls[0].accountPin).toEqual({ accountId: 'codex-amrch', configHome: '/h/.codex-amrch' });
    expect(calls[0].framework).toBe('codex-cli');
  });

  it('an unknown account is refused, never swapped for another', async () => {
    const res = await spawn(app(true), { accountId: 'nobody' });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('account-not-found');
    expect(calls).toHaveLength(0);
  });

  it('with no pool wired a named account is refused with 503', async () => {
    const res = await spawn(app(false), { accountId: 'gearfinity3d' });
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('account-pool-unavailable');
    expect(calls).toHaveLength(0);
  });
});
