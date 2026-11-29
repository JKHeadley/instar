/**
 * E2E — the scope reminder as a signal (docs/specs/scope-checkpoint-signal-only.md).
 *
 * From the production initialization path (AgentServer, as server.ts builds it): a session's
 * qualifying 20th edit, after 5 minutes, yields the reminder in the GENERATED collector's output as
 * PostToolUse added context; a following Stop through the GENERATED checkpoint is allowed with empty
 * output; and the live check route then reports the recorded cooldown.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { StateManager } from '../../src/core/StateManager.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { refreshHooksAndSettings } from '../../src/commands/init.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { sessionKey } from '../../src/core/scopeCoherenceRules.js';
import type { InstarConfig } from '../../src/core/types.js';

describe('Scope reminder as a signal — E2E lifecycle', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let app: ReturnType<AgentServer['getApp']>;
  let collector: string;
  let checkpoint: string;
  const AUTH_TOKEN = 'test-e2e-scope-signal';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-signal-e2e-'));
    stateDir = path.join(tmpDir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'hooks', 'logs']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    const config: InstarConfig = {
      projectName: 'test-scope-signal-e2e', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH_TOKEN,
      requestTimeoutMs: 5000, version: '0.9.11',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, users: [],
    };
    server = new AgentServer({ config, sessionManager: createMockSessionManager() as any, state: new StateManager(stateDir) });
    await server.start();
    app = server.getApp();
    // The collector's active-job lookup targets this live server.
    const addr = (server as unknown as { server?: http.Server }).server?.address();
    const port = addr && typeof addr === 'object' ? addr.port : 9;
    // Install the scripts the way a fresh agent gets them (init's hook installer), reading this port from config.json.
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port, projectName: 'test-scope-signal-e2e', enabledFrameworks: ['claude-code'] }));
    fs.mkdirSync(path.join(tmpDir, '.claude'), { recursive: true });
    refreshHooksAndSettings(tmpDir, stateDir);
    collector = path.join(stateDir, 'hooks', 'instar', 'scope-coherence-collector.js');
    checkpoint = path.join(stateDir, 'hooks', 'instar', 'scope-coherence-checkpoint.js');
    expect(fs.readFileSync(checkpoint, 'utf-8')).toContain(PostUpdateMigrator.SCOPE_CHECKPOINT_NOOP_MARKER);
    expect(fs.readFileSync(collector, 'utf-8')).toContain(`localhost:${port}/context/active-job`);
  });

  afterAll(async () => {
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/e2e/scope-checkpoint-signal-only-lifecycle.test.ts:afterAll' });
  });

  const env = () => ({ ...process.env, CLAUDE_PROJECT_DIR: tmpDir, INSTAR_AGENT_HOME: '', INSTAR_SESSION_ID: '', TERM_PROGRAM: 'iTerm.app' });
  // Async: the hook may call this process's own server, so a blocking spawn would deadlock.
  const run = (file: string, input: Record<string, unknown>): Promise<{ code: number; out: string }> => new Promise((resolve) => {
    const c = spawn('node', [file], { env: env() });
    let out = '';
    c.stdout.on('data', (d) => { out += d; });
    c.on('exit', (code) => resolve({ code: code ?? -1, out }));
    c.stdin.end(JSON.stringify(input));
  });
  const edit = (sid: string, i: number) => run(collector, { session_id: sid, tool_name: 'Edit', tool_input: { file_path: `src/f${i}.ts` } });

  it('the qualifying 20th edit after 5 minutes yields the reminder as added context; a following Stop is allowed with empty output', async () => {
    const sid = 'e2e-deep';
    for (let i = 1; i <= 19; i++) {
      const r = await edit(sid, i);
      expect(r.code).toBe(0);
      expect(r.out).toBe(''); // the session is under 5 minutes old: no reminder
    }
    const countFile = path.join(stateDir, 'state', 'scope-coherence', 'local', `${sessionKey(sid)}.json`);
    const s = JSON.parse(fs.readFileSync(countFile, 'utf-8'));
    s.sessionStart = new Date(Date.now() - 6 * 60_000).toISOString();
    fs.writeFileSync(countFile, JSON.stringify(s));

    const twentieth = await edit(sid, 20);
    expect(twentieth.code).toBe(0);
    const j = JSON.parse(twentieth.out);
    expect(j.decision).toBeUndefined();
    expect(j.hookSpecificOutput.hookEventName).toBe('PostToolUse');
    expect(j.hookSpecificOutput.additionalContext).toContain('SCOPE COHERENCE CHECK');
    expect(j.hookSpecificOutput.additionalContext).toContain('implementation depth is 20');

    const stop = await run(checkpoint, { hook_event_name: 'Stop', session_id: sid, stop_hook_active: false });
    expect(stop.code).toBe(0);
    expect(stop.out).toBe('');

    const check = await request(app).get('/scope-coherence/check').query({ sessionId: sid }).set({ Authorization: `Bearer ${AUTH_TOKEN}` });
    expect(check.status).toBe(200);
    expect(check.body).toMatchObject({ trigger: false, skipReason: 'cooldown', depth: 20 });
  });
});
