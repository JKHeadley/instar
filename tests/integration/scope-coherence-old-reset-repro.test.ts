/**
 * Session-start reset against an authenticated server — the old hook and the new one
 * (docs/specs/scope-coherence-per-session.md, Problem statement and Tests).
 *
 * 1. Reproduction: the reset block exactly as origin/main 8a913a6197 rendered it
 *    (tests/fixtures/scope-coherence-main-8a913a6197-session-start-reset.sh), run
 *    against a real AgentServer with an auth token. A front layer records the status
 *    the server actually answered. Expected from the source: 401, because the old hook
 *    sends no Authorization header and the middleware has no exemption. If a run shows
 *    otherwise this fails, and the problem statement is corrected to what the run shows.
 *    Only the status is asserted: the old hook targeted the old shared record, which no
 *    longer exists, so the state after the call says nothing about the old behaviour.
 * 2. The WHOLE generated session-start hook (PostUpdateMigrator.getSessionStartHook),
 *    run end to end with hook input on stdin: with the env token, and with only a
 *    config-file token (a hand-started session). In both the reset is accepted and
 *    resets only its own session. A worktree session (CLAUDE_PROJECT_DIR without
 *    config.json) resets too, reading port and token from the agent home.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import express from 'express';
import type { Server } from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { AgentServer } from '../../src/server/AgentServer.js';
import { createMockSessionManager } from '../helpers/setup.js';
import { StateManager } from '../../src/core/StateManager.js';
import { PostUpdateMigrator } from '../../src/core/PostUpdateMigrator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

const FIXTURE = path.join(process.cwd(), 'tests', 'fixtures', 'scope-coherence-main-8a913a6197-session-start-reset.sh');

/** Async spawn with stdin and a hard timeout. */
function run(cmd: string, args: string[], opts: { input?: string; env: NodeJS.ProcessEnv; timeoutMs: number }): Promise<{ code: number | null; stdout: string }> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { env: opts.env });
    let stdout = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', () => { /* ignore */ });
    const timer = setTimeout(() => child.kill('SIGKILL'), opts.timeoutMs);
    child.on('exit', (code) => { clearTimeout(timer); resolve({ code, stdout }); });
    child.stdin.end(opts.input ?? '');
  });
}

describe('session-start reset against an authenticated server', () => {
  let tmpDir: string;
  let stateDir: string;
  let server: AgentServer;
  let outer: Server;
  let port: number;
  let hookPath: string;
  const seen: Array<{ method: string; path: string; status: number; auth: boolean; body: unknown }> = [];
  const AUTH = 'repro-auth-token';
  const authH = { Authorization: `Bearer ${AUTH}` };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-repro-'));
    stateDir = path.join(tmpDir, '.instar');
    for (const d of ['state/sessions', 'state/jobs', 'logs', 'hooks/instar']) fs.mkdirSync(path.join(stateDir, d), { recursive: true });
    const config: InstarConfig = {
      projectName: 'scope-repro', projectDir: tmpDir, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 5000, version: '0.9.11',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 },
      messaging: [], monitoring: {}, updates: {}, users: [],
    };
    server = new AgentServer({ config, sessionManager: createMockSessionManager() as any, state: new StateManager(stateDir) });
    await server.start();

    // Record every status the server actually answers, in front of the real app.
    const front = express();
    front.use(express.json());
    front.use((req, res, next) => {
      const body = req.body;
      res.on('finish', () => seen.push({ method: req.method, path: req.path, status: res.statusCode, auth: !!req.headers.authorization, body }));
      next();
    });
    front.use(server.getApp());
    outer = front.listen(0);
    await new Promise<void>((r) => outer.once('listening', () => r()));
    port = (outer.address() as { port: number }).port;
    // Compact JSON on purpose: the generated hook's own config fallback greps "authToken":"…".
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ port, authToken: AUTH, projectName: 'scope-repro' }));

    const migrator = new PostUpdateMigrator({ projectDir: tmpDir, stateDir, port, hasTelegram: false, projectName: 'scope-repro' });
    hookPath = path.join(stateDir, 'hooks', 'instar', 'session-start.sh');
    fs.writeFileSync(hookPath, migrator.getHookContent('session-start'), { mode: 0o755 });
  });

  afterAll(async () => {
    outer.closeAllConnections();
    await new Promise<void>((r) => outer.close(() => r()));
    await server.stop();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/integration/scope-coherence-old-reset-repro.test.ts' });
  });

  const baseEnv = (extra: Record<string, string>): NodeJS.ProcessEnv => ({
    ...process.env, CLAUDE_PROJECT_DIR: tmpDir, INSTAR_AGENT_HOME: '', INSTAR_SESSION_ID: '', INSTAR_FRAMEWORK: 'claude-code', ...extra,
  });
  const resetsSince = (n: number) => seen.slice(n).filter((s) => s.path === '/scope-coherence/reset');

  async function seed(sessionId: string, n: number): Promise<void> {
    for (let i = 0; i < n; i++) {
      await request(server.getApp()).post('/scope-coherence/record').set(authH).send({ sessionId, toolName: 'Edit', toolInput: { file_path: `src/s${i}.ts` } });
    }
  }
  const depth = async (sessionId: string) =>
    (await request(server.getApp()).get('/scope-coherence').query({ sessionId }).set(authH)).body.implementationDepth;

  it('reproduction: the main-branch hook\'s reset is refused with 401 (no Authorization header)', async () => {
    const mark = seen.length;
    const r = await run('bash', [FIXTURE], { env: baseEnv({ INSTAR_AUTH_TOKEN: '' }), timeoutMs: 20000 });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('Instar server: RUNNING');
    const resets = resetsSince(mark);
    expect(resets).toHaveLength(1);
    expect(resets[0]).toMatchObject({ method: 'POST', auth: false, status: 401 });
  });

  it('the whole generated session-start hook, with the env token, resets only its own session on startup', async () => {
    await seed('gen-env', 4);
    await seed('bystander', 2);
    const mark = seen.length;
    const r = await run('bash', [hookPath], {
      input: JSON.stringify({ source: 'startup', session_id: 'gen-env' }),
      env: baseEnv({ INSTAR_AUTH_TOKEN: AUTH }), timeoutMs: 60000,
    });
    expect(r.code).toBe(0);
    const resets = resetsSince(mark);
    expect(resets).toHaveLength(1);
    expect(resets[0]).toMatchObject({ status: 200, auth: true, body: { sessionId: 'gen-env' } });
    expect(await depth('gen-env')).toBe(0);
    expect(await depth('bystander')).toBe(2);
  });

  it('the whole generated session-start hook with only a config-file token (hand-started session): the reset is accepted', async () => {
    await seed('gen-config', 3);
    const mark = seen.length;
    const r = await run('bash', [hookPath], {
      input: JSON.stringify({ source: 'clear', session_id: 'gen-config' }),
      env: baseEnv({ INSTAR_AUTH_TOKEN: '' }), timeoutMs: 60000,
    });
    expect(r.code).toBe(0);
    const resets = resetsSince(mark);
    expect(resets).toHaveLength(1);
    expect(resets[0]).toMatchObject({ status: 200, auth: true, body: { sessionId: 'gen-config' } });
    expect(await depth('gen-config')).toBe(0);
  });

  it('the whole generated session-start hook resets in a worktree session (CLAUDE_PROJECT_DIR has no config.json)', async () => {
    await seed('gen-worktree', 3);
    const worktree = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-repro-wt-'));
    try {
      const mark = seen.length;
      const r = await run('bash', [hookPath], {
        input: JSON.stringify({ source: 'startup', session_id: 'gen-worktree' }),
        // Port and token both come from the agent home's config via $CB_CONFIG_FILE.
        env: baseEnv({ CLAUDE_PROJECT_DIR: worktree, INSTAR_AGENT_HOME: tmpDir, INSTAR_AUTH_TOKEN: '' }), timeoutMs: 60000,
      });
      expect(r.code).toBe(0);
      expect(fs.existsSync(path.join(worktree, '.instar', 'config.json'))).toBe(false);
      const resets = resetsSince(mark);
      expect(resets).toHaveLength(1);
      expect(resets[0]).toMatchObject({ status: 200, auth: true, body: { sessionId: 'gen-worktree' } });
      expect(await depth('gen-worktree')).toBe(0);
    } finally {
      SafeFsExecutor.safeRmSync(worktree, { recursive: true, force: true, operation: 'tests/integration/scope-coherence-old-reset-repro.test.ts:worktree' });
    }
  });

  it('the whole generated session-start hook does not reset on resume', async () => {
    await seed('gen-resume', 2);
    const mark = seen.length;
    await run('bash', [hookPath], {
      input: JSON.stringify({ source: 'resume', session_id: 'gen-resume' }),
      env: baseEnv({ INSTAR_AUTH_TOKEN: AUTH }), timeoutMs: 60000,
    });
    expect(resetsSince(mark)).toHaveLength(0);
    expect(await depth('gen-resume')).toBe(2);
  });
});
