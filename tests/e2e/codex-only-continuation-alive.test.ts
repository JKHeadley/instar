// safe-fs-allow: test file — SafeFsExecutor removes only the per-test tmpdir.
/**
 * A new Codex-only agent, made by the real init with its shipped settings: the stop hook its registration
 * names exists, asks the running server, continues an open task list and lets an empty one end.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { initProject } from '../../src/commands/init.js';
import { AgentServer } from '../../src/server/AgentServer.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { InstarConfig } from '../../src/core/types.js';

const AUTH = 'codex-only-e2e';
const TOPIC = '4242';
const TMUX = 'made-up-codex';

describe('Codex task continuation on a new Codex-only agent (e2e)', () => {
  let root: string;
  let home: string;
  let server: AgentServer | undefined;
  let previousHome: string | undefined;
  const auth = () => ({ Authorization: `Bearer ${AUTH}`, 'X-Instar-AgentId': 'codex-only' });

  beforeAll(async () => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-only-')));
    previousHome = process.env.HOME;
    process.env.HOME = root;
    await initProject({ name: 'codex-only', standalone: true, port: 4099, framework: 'codex-cli', skipPrereqs: true });
    home = path.join(root, '.instar', 'agents', 'codex-only');
    const stateDir = path.join(home, '.instar');
    const shipped = JSON.parse(fs.readFileSync(path.join(stateDir, 'config.json'), 'utf-8'));
    const config = {
      ...shipped, projectName: 'codex-only', projectDir: home, stateDir, port: 0, authToken: AUTH, requestTimeoutMs: 10000, version: '0.0.0',
      sessions: { claudePath: '/usr/bin/echo', maxSessions: 3, protectedSessions: [], monitorIntervalMs: 5000 },
      scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], updates: {}, monitoring: { correctionLearning: shipped.monitoring?.correctionLearning },
      autonomousSessions: { codexTaskContinuation: shipped.autonomousSessions?.codexTaskContinuation },
    } as unknown as InstarConfig;
    const sessionManager = { listRunningSessions: () => [], getSession: () => null, sendInput: () => true, on: () => sessionManager };
    server = new AgentServer({ config, state: new StateManager(stateDir), sessionManager: sessionManager as never });
    await server.start();
    const port = (server as unknown as { server: { address(): { port: number } } }).server.address().port;
    fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify({ ...config, port }));
    fs.writeFileSync(path.join(stateDir, 'topic-session-registry.json'), JSON.stringify({ topicToSession: { [TOPIC]: TMUX } }));
  }, 60_000);

  afterAll(async () => {
    if (previousHome === undefined) delete process.env.HOME; else process.env.HOME = previousHome;
    await server?.stop();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/e2e/codex-only-continuation-alive.test.ts' });
  });

  /** Runs the stop command exactly as the registration names it, from another folder, as Codex does. */
  const endOfTurn = (): Promise<{ code: number | null; stdout: string }> => new Promise((resolve, reject) => {
    const hooks = JSON.parse(fs.readFileSync(path.join(home, '.codex', 'hooks.json'), 'utf-8')).hooks.Stop[0].hooks as Array<{ command: string }>;
    const command = hooks.map((h) => h.command).find((c) => c.includes('autonomous-stop-hook.sh'))!;
    const env: NodeJS.ProcessEnv = { ...process.env, INSTAR_HOOK_TMUX_SESSION: TMUX, INSTAR_HOOK_BACKOFF_DISABLE: '1' };
    delete env.CLAUDE_PROJECT_DIR;
    const child = spawn('bash', ['-c', command], { cwd: root, env, stdio: ['pipe', 'pipe', 'ignore'] });
    let stdout = '';
    child.stdout.on('data', (chunk) => { stdout += String(chunk); });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout }));
    child.stdin.end(JSON.stringify({ session_id: 'made-up-session', transcript_path: '' }));
  });

  it('has the hook it names, without a .claude folder, and ends a turn without a task list', async () => {
    expect(fs.existsSync(path.join(home, '.claude'))).toBe(false);
    expect(await endOfTurn()).toEqual({ code: 0, stdout: '' });
  }, 20_000);

  it('continues an open task list and ends once the list is done', async () => {
    const started = await request(server!.getApp()).post('/continuation/start').set(auth())
      .send({ topicId: TOPIC, sessionId: 'made-up-session', tasks: ['water the plants'] });
    expect(started.status).toBe(201);
    const open = await endOfTurn();
    expect(open.code).toBe(0);
    expect(JSON.parse(open.stdout)).toMatchObject({ decision: 'block' });
    await request(server!.getApp()).post(`/continuation/${TOPIC}/complete`).set(auth()).send({ ordinal: 1 }).expect(200);
    expect(await endOfTurn()).toEqual({ code: 0, stdout: '' });
  }, 20_000);

  it('learning from corrections answers with the shipped settings', async () => {
    const answer = await request(server!.getApp()).get('/preferences/session-context').set(auth());
    expect([answer.status, answer.body.present]).toEqual([200, false]);
  });
});
