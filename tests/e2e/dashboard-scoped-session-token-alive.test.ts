// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 E2E "feature is alive" test for docs/specs/dashboard-scoped-session-token.md (SEC-002b).
 * Boots the REAL AgentServer on the production init path and proves the scoped-session feature is
 * actually wired into POST /dashboard/unlock + the session lifecycle routes (not merely present):
 *  - with the feature enabled, unlock returns a dst_ scoped token the middleware accepts;
 *  - a credential route demands the step-up; the step-up endpoint mints a proof;
 *  - with the feature dark (default), unlock returns the master token (rollback/back-compat).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

function mockSM() { return { listRunningSessions: () => [], getSession: () => null } as any; }
const AUTH = 'e2e-master-sec002b';
const PIN = '135791';

function boot(tmpDir: string, enabled: boolean, pool: Record<string, unknown> = {}): express.Express {
  const stateDir = path.join(tmpDir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 4042, projectName: 'e2e' }));
  const config: InstarConfig = {
    projectName: 'e2e', projectDir: tmpDir, stateDir, port: 4042, authToken: AUTH, dashboardPin: PIN,
    security: { dashboardScopedToken: { enabled } },
    sessions: { projectName: 'test', tmuxPath: '/usr/bin/tmux', claudePath: '/usr/bin/echo', projectDir: tmpDir, maxSessions: 3, protectedSessions: [], completionPatterns: [] },
    scheduler: { jobsFile: '', enabled: false, maxParallelJobs: 2, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
    users: [], messaging: [], monitoring: { quotaTracking: false, memoryMonitoring: false, healthCheckIntervalMs: 30000 },
  } as InstarConfig;
  return new AgentServer({ config, sessionManager: mockSM(), state: new StateManager(stateDir), ...pool } as any).getApp();
}

describe('dashboard scoped session token — E2E lifecycle (feature is alive)', () => {
  let tmpDir: string;
  beforeAll(() => { tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scoped-token-e2e-')); });
  afterAll(() => { SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/dashboard-scoped-session-token-alive.test.ts' }); });

  it('ENABLED: the production boot path serves unlock with a scoped dst_ token + a working step-up', async () => {
    const app = boot(path.join(tmpDir, 'on'), true);
    const r = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    expect(r.status).toBe(200);
    expect(r.body.token.startsWith('dst_')).toBe(true);
    expect((await request(app).get('/jobs').set('Authorization', 'Bearer ' + r.body.token)).status).toBe(200);
    const denied = await request(app).post('/credentials/swap').set('Authorization', 'Bearer ' + r.body.token).send({});
    expect(denied.status).toBe(403);
    expect((await request(app).post('/dashboard/session/step-up').send({ pin: PIN })).status).toBe(200);
  });

  it('DARK default: the production boot path serves the master token (rollback)', async () => {
    const app = boot(path.join(tmpDir, 'off'), false);
    const r = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    expect(r.status).toBe(200);
    expect(r.body.token).toBe(AUTH);
  });

  it('counts one legacy open for an unlocked browser and ignores ordinary refreshes', async () => {
    const dir = path.join(tmpDir, 'legacy-count');
    const app = boot(dir, true);
    const unlocked = await request(app).post('/dashboard/unlock').send({ pin: PIN });
    const poll = () => request(app).get('/sessions?scope=pool')
      .set('Authorization', 'Bearer ' + unlocked.body.token).set('Sec-Fetch-Site', 'same-origin');
    expect((await poll().set('X-Instar-Legacy-Open', '1')).status).toBe(200);
    await poll();
    const file = path.join(dir, '.instar', 'local', 'legacy-dashboard-days.json');
    const daily = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    expect(Object.values(daily).reduce<number>((sum, n) => sum + Number(n), 0)).toBe(1);
  });

  it('without the signed mesh the legacy openings of another machine are missing, and it never sees the token', async () => {
    const seen: string[] = [];
    const other = http.createServer((req, res) => { seen.push(`${req.url} ${req.headers.authorization ?? ''}`); res.setHeader('content-type', 'application/json'); res.end('{"days":{}}'); });
    await new Promise<void>((resolve) => { other.listen(0, '127.0.0.1', resolve); });
    try {
      const url = `http://127.0.0.1:${(other.address() as AddressInfo).port}`;
      const app = boot(path.join(tmpDir, 'legacy-pool'), true, { meshSelfId: 'local', listPoolMachines: () => [{ machineId: 'peer', lastKnownUrl: url }] });
      const r = await request(app).get('/pool?legacyDays=1&scope=pool').set('Authorization', 'Bearer ' + AUTH);
      expect(r.body).toEqual({ days: null, missing: ['peer'] });
      expect(seen).toEqual([]);
    } finally { await new Promise<void>((resolve) => { other.close(() => resolve()); }); }
  });
});
