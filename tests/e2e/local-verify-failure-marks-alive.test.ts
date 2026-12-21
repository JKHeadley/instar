// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
/**
 * Tier-3 E2E for change-caused failure marks (docs/specs/local-verify-change-caused-failure-mark.md).
 *
 * Boots the REAL AgentServer on the production init path and proves the write route is mounted behind
 * the bearer gate: 401 without it, and with it the local-verify gate's own answer (this home has no
 * instar source checkout, so the service is not configured: 503 with that reason), never 404. The
 * service-level behaviour runs in tests/integration/local-verify-failure-marks-route.test.ts.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import request from 'supertest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { InstarConfig } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

describe('change-caused failure marks — E2E (route is alive)', () => {
  let tmpDir: string;
  let server: AgentServer;
  let app: express.Express;
  const AUTH = 'test-e2e-failure-marks';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-failure-marks-e2e-'));
    const stateDir = path.join(tmpDir, '.instar');
    fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port: 0, projectName: 'e2e', agentName: 'E2E' }));
    const config: InstarConfig = {
      projectName: 'e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH,
      requestTimeoutMs: 10000, version: '0.0.0',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], updates: {},
      monitoring: { localVerify: { changeCausedMarks: true } },
    } as unknown as InstarConfig;
    server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null } as never, state: new StateManager(stateDir) });
    await server.start();
    app = server.getApp();
  });

  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/local-verify-failure-marks-alive.test.ts' });
  });

  const body = { pr: 1, headSha: 'a'.repeat(40), classification: 'CHANGE-TRIGGERED', failureRef: '0123456789abcdef' };

  it('is behind the bearer gate', async () => {
    expect((await request(app).post('/local-verify/failure-marks').send(body)).status).toBe(401);
  });

  it('is mounted: the local-verify gate answers, never 404', async () => {
    const res = await request(app).post('/local-verify/failure-marks').set({ Authorization: `Bearer ${AUTH}` }).send(body);
    expect(res.status).not.toBe(404);
    expect(res.status).toBe(503);
    expect(String(res.body.error)).toContain('local-verify not configured');
  });
});
