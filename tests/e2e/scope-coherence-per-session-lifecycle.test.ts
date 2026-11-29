/**
 * E2E — scope-coherence counter per session (docs/specs/scope-coherence-per-session.md).
 *
 * From the production initialization path (AgentServer, as server.ts builds it):
 * two sessions' GENERATED collector hooks write into the live state directory,
 * GET /scope-coherence returns 200 listing both with independent depths, and an
 * authenticated session-start reset of one leaves the other untouched.
 * Credit: outside pull request #133 (brianjones).
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { StateManager } from '../../src/core/StateManager.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';
import type { InstarConfig } from '../../src/core/types.js';

describe('Scope coherence per session — E2E lifecycle', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let collector: string;
  const AUTH_TOKEN = 'test-e2e-scope-per-session';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-ps-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'hooks', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    const config: InstarConfig = {
      projectName: 'test-scope-ps-e2e',
      projectDir: tmpDir,
      stateDir,
      port: 0,
      authToken: AUTH_TOKEN,
      requestTimeoutMs: 5000,
      version: '0.9.11',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [],
      monitoring: {},
      updates: {},
      users: [],
    };
    server = new AgentServer({ config, sessionManager: createMockSessionManager() as any, state: new StateManager(stateDir) });
    await server.start();
    app = server.getApp();

    const migrator = new PostUpdateMigrator({ projectDir: tmpDir, stateDir, port: 4040, hasTelegram: false, projectName: 'test-scope-ps-e2e' });
    collector = path.join(tmpDir, 'scope-coherence-collector.js');
    fs.writeFileSync(collector, migrator.getHookContent('scope-coherence-collector'), { mode: 0o755 });
  });

  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/scope-coherence-per-session-lifecycle.test.ts:afterAll' });
  });

  const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });

  function runCollector(sessionId: string, toolName: string, toolInput: Record<string, unknown>): void {
    const res = spawnSync('node', [collector], {
      input: JSON.stringify({ session_id: sessionId, tool_name: toolName, tool_input: toolInput }),
      encoding: 'utf-8',
      timeout: 10000,
      env: { ...process.env, CLAUDE_PROJECT_DIR: tmpDir, INSTAR_AGENT_HOME: '', INSTAR_SESSION_ID: '' },
    });
    expect(res.status).toBe(0);
  }

  it('two sessions written by the generated hooks appear in GET /scope-coherence with independent depths', async () => {
    for (let i = 0; i < 5; i++) runCollector('sess-one', 'Edit', { file_path: `src/a${i}.ts` });
    for (let i = 0; i < 2; i++) runCollector('sess-two', 'Edit', { file_path: `src/b${i}.ts` });

    const res = await request(app).get('/scope-coherence').set(auth());
    expect(res.status).toBe(200);
    expect(res.body.resolver).toBe('local');
    const byKey = new Map(res.body.sessions.map((s: { key: string; implementationDepth: number }) => [s.key, s.implementationDepth]));
    expect(byKey.get(sessionKey('sess-one'))).toBe(5);
    expect(byKey.get(sessionKey('sess-two'))).toBe(2);
  });

  it('an authenticated session-start reset of one session leaves the other', async () => {
    const res = await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: 'sess-one' });
    expect(res.status).toBe(200);
    const one = await request(app).get('/scope-coherence').query({ sessionId: 'sess-one' }).set(auth());
    const two = await request(app).get('/scope-coherence').query({ sessionId: 'sess-two' }).set(auth());
    expect(one.body.implementationDepth).toBe(0);
    expect(one.body.resetAt).toBeTruthy();
    expect(two.body.implementationDepth).toBe(2);
  });

  it('an unauthenticated reset is refused and changes nothing (the defect the old hook hit)', async () => {
    runCollector('sess-two', 'Edit', { file_path: 'src/b9.ts' });
    const res = await request(app).post('/scope-coherence/reset').send({ sessionId: 'sess-two' });
    expect(res.status).toBe(401);
    const two = await request(app).get('/scope-coherence').query({ sessionId: 'sess-two' }).set(auth());
    expect(two.body.implementationDepth).toBe(3);
  });
});
