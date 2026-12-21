/**
 * A helper process inside a session keeps out of that session's conversation record.
 * A real AgentServer on a loopback port receives the hook reporter's POSTs with the
 * real route, dispatch and SessionManager binding. The process table is a fixture.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AgentServer } from '../../src/server/AgentServer.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { CLAUDE_CODE_FRAMEWORK } from '../../src/core/frameworkFacts.js';
import { HookEventReceiver } from '../../src/monitoring/HookEventReceiver.js';
import type { InstarConfig, Session } from '../../src/core/types.js';

const TOKEN = 'parent-id-e2e-token';
const INC = 'inc-parent-e2e';
const TMUX = 'parent-id-e2e';
const OWNER = '11111111-0000-4000-8000-0000000000a1';
const HELPER = '22222222-0000-4000-8000-0000000000b2';
const CLEARED = '33333333-0000-4000-8000-0000000000c3';
// 101 is the session, 103 a second claude started from its shell, 104 that helper's hook shell.
const TREE = '101 1 claude\n102 101 sh\n103 102 /bin/claude\n104 103 sh\n105 101 sh';

describe('parent conversation id through the real hook route', () => {
  let root: string;
  let server: AgentServer | null = null;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'parent-id-e2e-'));
    fs.mkdirSync(path.join(root, '.instar', 'state', 'sessions'), { recursive: true });
    fs.mkdirSync(path.join(root, '.instar', 'logs'), { recursive: true });
    fs.mkdirSync(path.join(root, 'home', 'sessions'), { recursive: true });
    fs.writeFileSync(path.join(root, '.instar', 'config.json'), JSON.stringify({ projectName: 'parent-id-e2e', port: 0, authToken: TOKEN }));
  });
  afterEach(async () => {
    if (server) await server.stop();
    server = null;
    vi.restoreAllMocks();
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/e2e/parent-conversation-id-lifecycle.test.ts:cleanup' });
  });

  it('stores a helper event but keeps the parent id, then follows the parent to a new conversation', async () => {
    const stateDir = path.join(root, '.instar');
    const home = path.join(root, 'home');
    fs.writeFileSync(path.join(home, 'sessions', '101.json'), JSON.stringify({ pid: 101, sessionId: OWNER, tmux: `${TMUX}:@0.%0`, startedAt: 101 }));
    const kill = process.kill.bind(process);
    vi.spyOn(process, 'kill').mockImplementation((pid, signal) => (signal === 0 && [101, 103].includes(pid)) || kill(pid, signal));

    const state = new StateManager(stateDir);
    state.saveSession({
      id: INC, name: TMUX, status: 'running', tmuxSession: TMUX, startedAt: new Date().toISOString(),
      framework: CLAUDE_CODE_FRAMEWORK, claudeSessionId: OWNER,
    } as Session);
    const running = () => state.listSessions({ status: 'running' });
    const current = () => running().find((s) => s.id === INC);
    const real: SessionManager = Object.assign(Object.create(SessionManager.prototype), {
      config: { projectDir: root }, state, listRunningSessions: running, getSessionById: current,
      configHomeForSession: () => home, sessionProcessTree: () => TREE,
      codexNeverStartedFlagged: new Map(), codexNeverStartedExhausted: new Map(), refusedChildIds: new Set(),
      originLifecycle: { bindNative: () => {} }, claudeSessionBoundSink: () => {},
    });
    const receiver = new HookEventReceiver({
      stateDir,
      resolveCurrentInstarSessionId: () => INC,
      isLiveInstarSession: (id) => id === INC,
    });
    server = new AgentServer({
      config: {
        projectName: 'parent-id-e2e', projectDir: root, stateDir, port: 0, authToken: TOKEN, requestTimeoutMs: 10000, version: '0.0.0',
        sessions: { claudePath: '/bin/false', maxSessions: 3, defaultMaxDurationMinutes: 30, protectedSessions: [], monitorIntervalMs: 5000 },
        scheduler: { enabled: false, jobsFile: '', maxParallelJobs: 1 }, messaging: [], monitoring: {}, updates: {},
      } as unknown as InstarConfig,
      sessionManager: {
        listRunningSessions: running, getCachedRunningSessions: () => ({ count: 0, sessions: [] }), getSession: () => null, getSessionById: current,
        setClaudeSessionId: real.setClaudeSessionId.bind(real),
      } as never,
      state, hookEventReceiver: receiver,
    });
    await server.start();
    const post = async (sessionId: string, reporterPpid: number) => {
      const res = await fetch(`http://127.0.0.1:${server!.boundPort}/hooks/events?instar_sid=${INC}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
        body: JSON.stringify({ event: 'Stop', session_id: sessionId, reporter_ppid: reporterPpid, codex_thread: false }),
      });
      expect(res.ok).toBe(true);
    };

    await post(HELPER, 104);
    expect(receiver.getSessionEvents(HELPER)).toHaveLength(1);
    expect(current()?.claudeSessionId).toBe(OWNER);

    await post(CLEARED, 105);
    expect(current()?.claudeSessionId).toBe(CLEARED);
  });
});
