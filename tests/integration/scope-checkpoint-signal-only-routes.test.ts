/**
 * Integration — the scope routes keep their shapes once the reminder moves to the collector
 * (docs/specs/scope-checkpoint-signal-only.md §6, §9, Tests/Integration): a qualifying collector
 * event records the cooldown that GET /scope-coherence/check and GET ?sessionId= read, and after a
 * reset both routes ignore the checkpoint from the old epoch.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { createTempProject, createMockSessionManager } from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { InstarConfig } from '../../src/core/types.js';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';

describe('scope routes after the signal-only change', () => {
  let project: TempProject;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let collector: string;
  const AUTH_TOKEN = 'test-auth-scope-signal';
  const auth = () => ({ Authorization: `Bearer ${AUTH_TOKEN}` });

  beforeAll(async () => {
    project = createTempProject();
    const mockSM: MockSessionManager = createMockSessionManager();
    const config: InstarConfig = {
      projectName: 'scope-signal-routes', projectDir: project.dir, stateDir: project.stateDir, port: 0,
      authToken: AUTH_TOKEN, requestTimeoutMs: 5000, version: '0.9.11',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, users: [],
    };
    server = new AgentServer({ config, sessionManager: mockSM as any, state: project.state });
    await server.start();
    app = server.getApp();
    // Generated against a closed port so the active-job lookup never reaches a real local server.
    const m = new PostUpdateMigrator({ projectDir: project.dir, stateDir: project.stateDir, port: 9, hasTelegram: false, projectName: 'scope-signal-routes' }) as unknown as { getHookContent(n: string): string };
    collector = path.join(project.dir, 'scope-coherence-collector.js');
    fs.writeFileSync(collector, m.getHookContent('scope-coherence-collector'), { mode: 0o755 });
  });

  afterAll(async () => {
    await server.stop();
    project.cleanup();
  });

  const localDir = () => path.join(project.stateDir, 'state', 'scope-coherence', 'local');
  const seed = (sid: string, depth: number) => {
    fs.mkdirSync(localDir(), { recursive: true });
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    fs.writeFileSync(path.join(localDir(), `${sessionKey(sid)}.json`), JSON.stringify({
      version: 2, implementationDepth: depth, lastScopeCheck: null, sessionDocsRead: [], lastImplementationTool: null,
      sessionStart: old, lastActivity: old, resetAt: null,
    }));
  };
  const runCollector = (sid: string): Promise<string> => new Promise((resolve) => {
    const c = spawn('node', [collector], { env: { ...process.env, CLAUDE_PROJECT_DIR: project.dir, INSTAR_AGENT_HOME: '', INSTAR_SESSION_ID: '', TERM_PROGRAM: 'iTerm.app' } });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.on('exit', () => resolve(out));
    c.stdin.end(JSON.stringify({ session_id: sid, tool_name: 'Edit', tool_input: { file_path: 'src/x.ts' } }));
  });

  it('an eligible snapshot reads trigger:true; after a qualifying collector event it reads cooldown with the expected depth', async () => {
    seed('snap', 24);
    const before = await request(app).get('/scope-coherence/check').query({ sessionId: 'snap' }).set(auth());
    expect(before.status).toBe(200);
    expect(before.body.trigger).toBe(true);
    const out = await runCollector('snap');
    expect(JSON.parse(out).hookSpecificOutput.additionalContext).toContain('SCOPE COHERENCE CHECK');
    const after = await request(app).get('/scope-coherence/check').query({ sessionId: 'snap' }).set(auth());
    expect(after.status).toBe(200);
    expect(after.body).toMatchObject({ trigger: false, skipReason: 'cooldown', depth: 25 });
  });

  it('GET ?sessionId= returns the collector-written lastCheckpointPrompt', async () => {
    const cp = JSON.parse(fs.readFileSync(path.join(localDir(), `${sessionKey('snap')}.checkpoint.json`), 'utf-8'));
    const res = await request(app).get('/scope-coherence').query({ sessionId: 'snap' }).set(auth());
    expect(res.status).toBe(200);
    expect(res.body.lastCheckpointPrompt).toBe(cp.lastCheckpointPrompt);
    expect(res.body.checkpointsDismissed).toBe(0);
  });

  it('after a reset, both routes ignore the checkpoint from the old epoch', async () => {
    seed('ep', 24);
    await runCollector('ep');
    const cpPath = path.join(localDir(), `${sessionKey('ep')}.checkpoint.json`);
    const oldCp = JSON.parse(fs.readFileSync(cpPath, 'utf-8'));
    const reset = await request(app).post('/scope-coherence/reset').set(auth()).send({ sessionId: 'ep' });
    expect(reset.status).toBe(200);
    // A late old-epoch writer republishes its checkpoint after the reset.
    fs.writeFileSync(cpPath, JSON.stringify({ ...oldCp, lastCheckpointPrompt: new Date().toISOString() }));
    // Bring the session back over the threshold inside the new epoch.
    const countPath = path.join(localDir(), `${sessionKey('ep')}.json`);
    const s = JSON.parse(fs.readFileSync(countPath, 'utf-8'));
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    fs.writeFileSync(countPath, JSON.stringify({ ...s, implementationDepth: 30, sessionStart: old }));
    const detail = await request(app).get('/scope-coherence').query({ sessionId: 'ep' }).set(auth());
    expect(detail.body.lastCheckpointPrompt).toBeNull();
    const check = await request(app).get('/scope-coherence/check').query({ sessionId: 'ep' }).set(auth());
    expect(check.body.trigger).toBe(true);
  });
});
