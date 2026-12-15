/**
 * Tier 2: the caller record through the REAL AgentServer pipeline. A request with the agent
 * token reaches the production authMiddleware, the server's own AuthCallerRecord notes it, and
 * stop() flushes a row to <stateDir>/logs/auth-callers.jsonl, with the route class read from the
 * server's own registered routes and never the token.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'auth-caller-wiring-token-7d1e';
let tmp = '';
let stateDir = '';
let server: AgentServer;

describe('auth caller record: production wiring', () => {
  beforeAll(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'auth-caller-wiring-'));
    stateDir = path.join(tmp, '.instar');
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, 'config.json'), '{}');
    const config = { projectName: 'acw', projectDir: tmp, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 1, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, monitoring: {} } as unknown as InstarConfig;
    server = new AgentServer({ config, sessionManager: { listRunningSessions: () => [], getSession: () => null } as never, state: new StateManager(stateDir) });
    await server.start();
  });
  afterAll(async () => {
    SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'auth-caller-wiring-test' });
  });

  it('records accepted and refused agent-token calls, by registered route class, without the token', async () => {
    expect(server.authCallerRecord).toBeDefined();
    const app = server.getApp();
    expect((await request(app).get('/telegram/system-topics').set({ Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'acw' })).status).not.toBe(401);
    expect((await request(app).get('/telegram/system-topics').set({ Authorization: 'Bearer wrong-one', 'X-Instar-AgentId': 'acw' })).status).toBe(403);
    expect((await request(app).get('/some-private-word/abc').set({ Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'acw' })).status).not.toBe(403);
    await server.stop();
    const file = path.join(stateDir, 'logs', 'auth-callers.jsonl');
    const text = fs.readFileSync(file, 'utf-8');
    expect(text).not.toContain(AUTH);
    expect(text).not.toContain('some-private-word');
    const rows = text.trim().split('\n').map((l) => JSON.parse(l));
    expect(rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ outcome: 'accepted', routeClass: '/telegram', credential: 'agent-token', count: 1 }),
      expect.objectContaining({ outcome: 'wrong-token', routeClass: '/telegram', count: 1 }),
      expect.objectContaining({ outcome: 'accepted', routeClass: 'other', count: 1 }),
    ]));
    expect(fs.statSync(file).mode & 0o777).toBe(0o600);
  });
});
