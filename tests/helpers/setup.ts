/**
 * Shared test utilities for instar tests.
 *
 * Provides temp project creation, mock session managers,
 * mock claude scripts, and async polling helpers.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { detectTmuxPath } from '../../src/core/Config.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { Session, SessionManagerConfig, JobDefinition } from '../../src/core/types.js';
import type { IntelligenceFramework } from '../../src/core/intelligenceProviderFactory.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { testLoadScale, waitDeadlineMs } from './loadScale.js';

// ── Temp Project ──────────────────────────────────────────────────

export interface TempProject {
  dir: string;
  stateDir: string;
  state: StateManager;
  cleanup: () => void;
}

export function createTempProject(): TempProject {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-test-'));
  const stateDir = path.join(dir, '.instar');

  // Create instar directory structure
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'logs'), { recursive: true });

  const state = new StateManager(stateDir);

  return {
    dir,
    stateDir,
    state,
    cleanup: () => {
      // A SessionManager names its tmux sessions `<basename(projectDir)>-…`, and
      // mkdtemp makes that basename unique, so this removes exactly the sessions
      // this project spawned — nothing else on the host. Callers that cleaned up
      // by their own name prefix leaked these (`instar-test-*-job-fast-test-*`).
      cleanupTmuxSessions(`${path.basename(dir)}-`);
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/helpers/setup.ts:40' });
    },
  };
}

// ── Mock Session Manager ──────────────────────────────────────────

export interface MockSessionManager {
  spawnSession: (opts: {
    name: string;
    prompt: string;
    model?: string;
    jobSlug?: string;
    triggeredBy?: string;
    framework?: IntelligenceFramework;
    ultracode?: boolean;
  }) => Promise<Session>;
  isSessionAlive: (tmuxSession: string) => boolean;
  listRunningSessions: () => Session[];
  getCachedRunningSessions: () => { count: number; sessions: Session[] };
  killSession: (sessionId: string) => boolean;
  captureOutput: (tmuxSession: string, lines?: number) => string | null;
  sendInput: (tmuxSession: string, input: string) => boolean;
  on: (event: string, listener: (...args: unknown[]) => void) => MockSessionManager;
  getProtectedSessions: () => string[];

  // Test controls
  _sessions: Session[];
  _aliveSet: Set<string>;
  _spawnCount: number;
  _lastSpawnArgs: { name: string; prompt: string; model?: string; jobSlug?: string; triggeredBy?: string; framework?: IntelligenceFramework; ultracode?: boolean; maxDurationMinutes?: number } | null;
}

export function createMockSessionManager(): MockSessionManager {
  const mock: MockSessionManager = {
    _sessions: [],
    _aliveSet: new Set(),
    _spawnCount: 0,
    _lastSpawnArgs: null,

    spawnSession: async (opts) => {
      mock._spawnCount++;
      mock._lastSpawnArgs = opts;
      const session: Session = {
        id: `mock-${Date.now().toString(36)}-${mock._spawnCount}`,
        name: opts.name,
        status: 'running',
        tmuxSession: `test-${opts.name}`,
        startedAt: new Date().toISOString(),
        jobSlug: opts.jobSlug,
        triggeredBy: opts.triggeredBy,
        model: opts.model,
        prompt: opts.prompt,
      };
      mock._sessions.push(session);
      mock._aliveSet.add(session.tmuxSession);
      return session;
    },

    isSessionAlive: (tmuxSession: string) => mock._aliveSet.has(tmuxSession),

    listRunningSessions: () => mock._sessions.filter(s => s.status === 'running'),

    getCachedRunningSessions: () => {
      const running = mock._sessions.filter(s => s.status === 'running');
      return { count: running.length, sessions: running };
    },

    killSession: (sessionId: string) => {
      const session = mock._sessions.find(s => s.id === sessionId);
      if (!session) return false;
      session.status = 'killed';
      session.endedAt = new Date().toISOString();
      mock._aliveSet.delete(session.tmuxSession);
      return true;
    },

    captureOutput: () => 'mock output',

    sendInput: (tmuxSession: string) => mock._aliveSet.has(tmuxSession),

    on: () => mock,

    getProtectedSessions: () => [],
  };

  return mock;
}

// ── Mock Claude Script ────────────────────────────────────────────

/**
 * Create a shell script that mimics claude CLI — echoes the prompt and exits.
 * Returns the path to the script.
 */
export function createMockClaude(dir: string): string {
  const scriptPath = path.join(dir, 'mock-claude.sh');
  const argvLogPath = path.join(dir, 'mock-claude-argv.log');
  fs.writeFileSync(scriptPath, `#!/bin/bash
printf '%s\\n' "$@" >> ${JSON.stringify(argvLogPath)}
# CMT-169: headless prompts arrive on stdin from a private file, not in argv. Log a prompt
# delivered that way too, but only when stdin is a regular file, so the mock never blocks
# on a terminal (interactive panes) or on a pipe that stays open.
if [ -f /dev/fd/0 ]; then cat >> ${JSON.stringify(argvLogPath)}; printf '\\n' >> ${JSON.stringify(argvLogPath)}; fi
echo "Mock Claude session started"
echo "Prompt: $@"
# Sleep briefly to simulate work, then exit
sleep 2
echo "Session ended"
`);
  fs.chmodSync(scriptPath, '755');
  return scriptPath;
}

// ── Sample Jobs ───────────────────────────────────────────────────

export function createSampleJobsFile(dir: string, jobs?: JobDefinition[]): string {
  const filePath = path.join(dir, 'jobs.json');
  const defaultJobs: JobDefinition[] = jobs ?? [
    {
      slug: 'health-check',
      name: 'Health Check',
      description: 'Run a quick health check',
      schedule: '0 */4 * * *',
      priority: 'high',
      expectedDurationMinutes: 2,
      model: 'haiku',
      enabled: true,
      execute: { type: 'skill', value: 'scan' },
      tags: ['monitoring'],
    },
    {
      slug: 'email-check',
      name: 'Email Check',
      description: 'Check for new emails',
      schedule: '0 */2 * * *',
      priority: 'medium',
      expectedDurationMinutes: 5,
      model: 'sonnet',
      enabled: true,
      execute: { type: 'prompt', value: 'Check for new emails and respond' },
    },
    {
      slug: 'disabled-job',
      name: 'Disabled Job',
      description: 'This one is off',
      schedule: '0 0 * * *',
      priority: 'low',
      expectedDurationMinutes: 10,
      model: 'opus',
      enabled: false,
      execute: { type: 'script', value: './scripts/heavy-task.sh' },
    },
  ];

  fs.writeFileSync(filePath, JSON.stringify(defaultJobs, null, 2));
  return filePath;
}

// ── Async Helpers ─────────────────────────────────────────────────

/**
 * Poll a condition until it returns true or timeout.
 *
 * The timeout (default 5000 ms) is stretched by INSTAR_TEST_LOAD_SCALE
 * (tests/helpers/loadScale.ts) and capped below the runner's test timeout,
 * never below the caller's own value: a condition that is merely slow on a
 * loaded machine no longer fails the test early.
 */
export async function waitFor(
  condition: () => boolean | Promise<boolean>,
  timeoutMs: number = 5000,
  intervalMs: number = 100,
): Promise<void> {
  const deadlineMs = waitDeadlineMs(timeoutMs);
  const start = Date.now();
  while (Date.now() - start < deadlineMs) {
    if (await condition()) return;
    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`waitFor timed out after ${deadlineMs}ms (asked ${timeoutMs}ms, load scale ${testLoadScale()})`);
}

// ── Tmux Cleanup ──────────────────────────────────────────────────

/**
 * Kill any tmux sessions matching a prefix, and wait until their programs are gone.
 *
 * `tmux kill-session` returns while the killed program may still be running. The mock
 * claude first creates its argv log at its own start, so a program killed that early could
 * add the log to the project folder while cleanup() was deleting it. fs.rmSync lists a
 * folder once and then retries only the final rmdir, so its ten retries all failed on that
 * one new file (ENOTEMPTY).
 */
export function cleanupTmuxSessions(prefix: string): void {
  const pids: number[] = [];
  try {
    const tmux = detectTmuxPath() ?? 'tmux';
    const output = execFileSync(tmux, ['list-panes', '-a', '-F', '#{pane_pid} #{session_name}'], { encoding: 'utf-8' });
    const sessions = new Set<string>();
    for (const line of output.trim().split('\n')) {
      const gap = line.indexOf(' ');
      const session = line.slice(gap + 1);
      if (!session.startsWith(prefix)) continue;
      pids.push(Number(line.slice(0, gap)));
      sessions.add(session);
    }
    for (const session of sessions) {
      try {
        execFileSync(tmux, ['kill-session', '-t', `=${session}`]);
      } catch { /* already dead */ }
    }
  } catch {
    // No tmux server running — fine
  }
  // At most 500 waits of 10 ms. Counted, not timed: a test may have replaced the clock.
  for (let i = 0; i < 500 && pids.some(processGroupExists); i++) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
  }
}

/** A tmux pane's program leads its own process group, so this covers its children too. */
export function processGroupExists(pid: number): boolean {
  try {
    process.kill(-pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}
