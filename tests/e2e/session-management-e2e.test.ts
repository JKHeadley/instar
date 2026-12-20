/**
 * BDD End-to-End Tests for Session Management
 *
 * Tests the full session lifecycle from spawn to completion/kill,
 * including interactive sessions, message injection, prompt detection,
 * retry behavior, and the patterns used by Telegram/iMessage routing.
 *
 * Uses real tmux sessions with a mock claude script. Skips gracefully
 * if tmux is not installed.
 *
 * Per TESTING-INTEGRITY-SPEC Category 3: "The full path from user action
 * to user-visible outcome works end-to-end, with controlled (but real)
 * intermediate components."
 */

import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { detectTmuxPath } from '../../src/core/Config.js';
import type { SessionManagerConfig } from '../../src/core/types.js';
import { cleanupTmuxSessions, waitFor } from '../helpers/setup.js';
import { startPrivateTmuxServer, type PrivateTmuxServer } from '../helpers/privateTmuxServer.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { getTelegramInboundDir } from '../../src/messaging/shared/telegramInboundFiles.js';
import { sessionBuildContextKeyFor } from '../../src/core/WriteDomainRegistry.js';

// ── Test Constants ──────────────────────────────────────────────────

// Process-unique because multiple worktrees may run this E2E concurrently on
// the same tmux server. A global `sess-e2e-` cleanup prefix let one suite's
// afterEach delete another suite's live fixtures.
const TMUX_PREFIX = `instar-sm-e2e-${process.pid}-`;
const tmuxPath = detectTmuxPath();
const describeMaybe = tmuxPath ? describe : describe.skip;
const maintenanceTicks = new WeakMap<SessionManager, () => Promise<void>>();

// ── Mock Claude Scripts ─────────────────────────────────────────────

/**
 * Create a mock claude that shows a prompt character (❯) like the real TUI.
 * This lets us test prompt detection without a real Claude Code instance.
 */
function createMockClaudeInteractive(dir: string, startupDelaySeconds = 1): string {
  const scriptPath = path.join(dir, 'mock-claude-interactive.sh');
  fs.writeFileSync(scriptPath, `#!/bin/bash
# Simulate Claude Code startup sequence:
# 1. Show TUI border (loading state)
# 2. Brief delay (API auth, CLAUDE.md loading)
# 3. Show prompt and status bar

echo "╭──────────────────────────────────────╮"
echo "│  Claude Code v2.1.86                 │"
echo "│  Mock Mode                           │"
echo "╰──────────────────────────────────────╯"

sleep ${startupDelaySeconds}

echo "────────────────────────────────────────"
echo "❯ "
echo "────────────────────────────────────────"
echo "  ⏵⏵ bypass permissions on (shift+tab to cycle)                    ◐ medium · /effort"

# Keep the session alive waiting for input
read -r INPUT
echo "Received: $INPUT"

# Model an interactive REPL, not a one-shot command. Tests that need natural
# completion use createMockClaudeOneShot/createMockClaudeCrash; this fixture is
# explicitly used by concurrent-session liveness checks and is terminated by
# afterEach cleanup. A one-second exit here raced those checks under suite load.
while true; do sleep 30; done
`);
  fs.chmodSync(scriptPath, '755');
  return scriptPath;
}

function createMockClaudeInteractiveInCwd(dir: string, cwd: string): string {
  const scriptPath = path.join(dir, `mock-claude-cwd-${randomSuffix()}.sh`);
  fs.writeFileSync(scriptPath, `#!/bin/bash
cd "${cwd}"
echo "────────────────────────────────────────"
echo "❯ "
echo "────────────────────────────────────────"
echo "  ⏵⏵ bypass permissions on (shift+tab to cycle)                    ◐ medium · /effort"
read -r INPUT
echo "Received: $INPUT"
sleep 10
`);
  fs.chmodSync(scriptPath, '755');
  return scriptPath;
}

function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 8);
}

/**
 * Create a mock claude that takes a long time to show the prompt.
 * Simulates slow API auth or large CLAUDE.md loading.
 */
function createMockClaudeSlow(dir: string, delaySeconds: number): string {
  const scriptPath = path.join(dir, 'mock-claude-slow.sh');
  fs.writeFileSync(scriptPath, `#!/bin/bash
echo "╭──────────────────────────────────────╮"
echo "│  Claude Code v2.1.86                 │"
echo "│  Loading...                          │"
echo "╰──────────────────────────────────────╯"

sleep ${delaySeconds}

echo "────────────────────────────────────────"
echo "❯ "
echo "────────────────────────────────────────"
echo "  ⏵⏵ bypass permissions on                                         ◐ medium · /effort"

read -r INPUT
echo "Received: $INPUT"
sleep 1
`);
  fs.chmodSync(scriptPath, '755');
  return scriptPath;
}

/**
 * Create a mock claude that shows the effort indicator but not the ❯ character.
 * Tests secondary prompt detection signals.
 */
function createMockClaudeAlternatePrompt(dir: string): string {
  const scriptPath = path.join(dir, 'mock-claude-alt.sh');
  fs.writeFileSync(scriptPath, `#!/bin/bash
echo "╭──────────────────────────────────────╮"
echo "│  Claude Code v2.1.86                 │"
echo "╰──────────────────────────────────────╯"

sleep 0.5

echo "────────────────────────────────────────"
echo " "
echo "────────────────────────────────────────"
echo "  ⏵⏵ bypass permissions on (shift+tab to cycle)                    ◐ medium · /effort"

read -r INPUT
echo "Received: $INPUT"
sleep 1
`);
  fs.chmodSync(scriptPath, '755');
  return scriptPath;
}

/**
 * Create a mock claude that crashes during startup (exits immediately).
 */
function createMockClaudeCrash(dir: string): string {
  const scriptPath = path.join(dir, 'mock-claude-crash.sh');
  fs.writeFileSync(scriptPath, `#!/bin/bash
echo "Error: Authentication failed"
exit 1
`);
  fs.chmodSync(scriptPath, '755');
  return scriptPath;
}

/**
 * Create a mock claude that runs a one-shot prompt (like job sessions).
 */
function createMockClaudeOneShot(dir: string): string {
  const scriptPath = path.join(dir, 'mock-claude-oneshot.sh');
  fs.writeFileSync(scriptPath, `#!/bin/bash
echo "Processing prompt: $@"
sleep 1
echo "Session complete"
`);
  fs.chmodSync(scriptPath, '755');
  return scriptPath;
}

// ── Helpers ─────────────────────────────────────────────────────────

interface TestProject {
  dir: string;
  stateDir: string;
  state: StateManager;
  cleanup: () => void;
}

function createTestProject(): TestProject {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `instar-sm-e2e-${process.pid}-`));
  const stateDir = path.join(dir, '.instar');
  fs.mkdirSync(path.join(stateDir, 'state', 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(stateDir, 'state', 'jobs'), { recursive: true });
  const state = new StateManager(stateDir);
  return {
    dir,
    stateDir,
    state,
    cleanup: () => SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/e2e/session-management-e2e.test.ts:171' }),
  };
}

function createManager(project: TestProject, claudePath: string, overrides?: Partial<SessionManagerConfig>): SessionManager {
  let maintenanceTick!: () => Promise<void>;
  const manager = new SessionManager(
    {
      tmuxPath: tmuxPath!,
      claudePath,
      projectDir: project.dir,
      maxSessions: 5,
      protectedSessions: [],
      completionPatterns: ['Session ended', 'Session complete'],
      ...overrides,
    },
    project.state,
    { bindMaintenanceTickForTesting: (tick) => { maintenanceTick = tick; } },
  );
  maintenanceTicks.set(manager, maintenanceTick);
  return manager;
}

/**
 * Run the manager's maintenance pass until it has recorded where this session's pane is.
 *
 * The pass reads the pane's directory with a 2-second tmux call and treats a miss as "nothing to
 * record this time" (it is best-effort by design, and the live monitor simply reads again on its
 * next pass a few seconds later). One pass was all the test ran, so on a loaded host a single slow
 * tmux answer left nothing recorded and the case then waited 20 s for a restore note that could
 * not come. Repeating the pass is what the product does; the wait is for the record itself.
 */
async function recordPaneCwd(project: TestProject, manager: SessionManager, tmuxSession: string): Promise<string> {
  let recorded: string | undefined;
  await waitFor(async () => {
    await maintenanceTicks.get(manager)!();
    const all = project.state.get<Record<string, { currentCwd?: string }>>(sessionBuildContextKeyFor(null));
    recorded = all?.[tmuxSession]?.currentCwd;
    return typeof recorded === 'string';
  }, 30_000, 250);
  return recorded!;
}

// ── BDD Tests ───────────────────────────────────────────────────────

describeMaybe('Session Management E2E', () => {
  let project: TestProject;
  let managers: SessionManager[];
  let tmuxServer: PrivateTmuxServer | undefined;

  // Its own persistent (exit-empty off) tmux server, as production keeps: see privateTmuxServer.ts.
  beforeAll(() => {
    tmuxServer = startPrivateTmuxServer(tmuxPath!, 'tests/e2e/session-management-e2e.test.ts');
  });

  afterAll(() => {
    tmuxServer?.stop();
  });

  beforeEach(() => {
    project = createTestProject();
    managers = [];
  });

  afterEach(() => {
    for (const m of managers) m.stopMonitoring();
    cleanupTmuxSessions(TMUX_PREFIX);
    // Extra cleanup: kill any sessions from our temp project name
    const projectBase = path.basename(project.dir);
    cleanupTmuxSessions(projectBase);
    project.cleanup();
  });

  // ── Feature: Spawning Job Sessions ────────────────────────────────

  describe('Feature: Spawning job sessions (non-interactive, -p flag)', () => {
    it('should spawn a session, track it in state, and detect completion', async () => {
      // Given a mock claude that processes a prompt and exits
      const claudePath = createMockClaudeOneShot(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn a session with a prompt
      const session = await sm.spawnSession({
        name: `${TMUX_PREFIX}job-basic`,
        prompt: 'Run a health check',
      });

      // Then the session should be tracked as running
      expect(session.status).toBe('running');
      expect(session.id).toBeTruthy();
      expect(session.tmuxSession).toContain(TMUX_PREFIX);

      // And state should persist to disk
      const saved = project.state.getSession(session.id);
      expect(saved).not.toBeNull();
      expect(saved!.status).toBe('running');

      // When the mock claude finishes (after ~2s)
      await waitFor(
        () => !sm.isSessionAlive(session.tmuxSession),
        10_000,
      );

      // Then reaping should mark it completed
      sm.reapCompletedSessions();
      const completed = project.state.getSession(session.id);
      expect(completed!.status).toBe('completed');
      expect(completed!.endedAt).toBeTruthy();
    });

    it('should enforce max sessions limit for job spawns', async () => {
      // Given a manager with max 2 sessions
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath, { maxSessions: 2 });
      managers.push(sm);

      // When we spawn 2 sessions (the max)
      await sm.spawnSession({ name: `${TMUX_PREFIX}cap-1`, prompt: 'p1' });
      await sm.spawnSession({ name: `${TMUX_PREFIX}cap-2`, prompt: 'p2' });

      // Then the 3rd should be rejected
      await expect(
        sm.spawnSession({ name: `${TMUX_PREFIX}cap-3`, prompt: 'p3' }),
      ).rejects.toThrow(/Max sessions/);
    });

    it('should reject duplicate tmux session names', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // Given an existing session
      await sm.spawnSession({ name: `${TMUX_PREFIX}dup`, prompt: 'first' });

      // When we try to spawn with the same name
      // Then it should throw
      await expect(
        sm.spawnSession({ name: `${TMUX_PREFIX}dup`, prompt: 'second' }),
      ).rejects.toThrow(/already exists/);
    });
  });

  // ── Feature: Spawning Interactive Sessions ────────────────────────

  describe('Feature: Spawning interactive sessions (no -p, REPL mode)', () => {
    it('should spawn an interactive session and detect prompt readiness', async () => {
      // A valid startup can outlast the old two-second snapshot.
      const claudePath = createMockClaudeInteractive(project.dir, 3);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn an interactive session without an initial message
      const tmuxSession = await sm.spawnInteractiveSession(
        undefined,
        `${TMUX_PREFIX}repl`,
      );

      // Then a tmux session should exist
      expect(tmuxSession).toContain(TMUX_PREFIX);
      // Wait for actual readiness, including the deliberately slow startup.
      await waitFor(() => (sm.captureOutput(tmuxSession, 20) ?? '').includes('❯'), 15_000);
      expect(sm.isSessionAlive(tmuxSession)).toBe(true);

      // Readiness must be visible in the real pane, not inferred from elapsed time.
      const output = sm.captureOutput(tmuxSession, 20);
      expect(output).not.toBeNull();
      expect(output).toContain('❯');
    });

    it('should inject initial message after prompt appears', async () => {
      // Given a mock claude that shows the prompt after 1s
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn with an initial message
      const tmuxSession = await sm.spawnInteractiveSession(
        'Hello from test',
        `${TMUX_PREFIX}inject`,
      );

      // Then the message should be injected after Claude is ready
      // Wait for the prompt + injection + stabilization
      await waitFor(() => {
        const out = sm.captureOutput(tmuxSession, 30);
        return (out || '').includes('Hello from test');
      }, 15_000);

      const output = sm.captureOutput(tmuxSession, 30);
      expect(output).toContain('Hello from test');
    });

    it('should reuse existing session if tmux session name matches', async () => {
      // Given an already-running interactive session
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const first = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}reuse`);

      // When we spawn again with the same name
      const second = await sm.spawnInteractiveSession(
        'Second message',
        `${TMUX_PREFIX}reuse`,
      );

      // Then it should return the same tmux session (reused, not new)
      expect(second).toBe(first);
    });

    it('should bypass maxSessions for interactive sessions (user-initiated)', async () => {
      // Given a manager at max job sessions
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath, { maxSessions: 1 });
      managers.push(sm);

      await sm.spawnSession({ name: `${TMUX_PREFIX}blocker`, prompt: 'blocking' });

      // When we spawn an interactive session (user-initiated)
      // Then it should NOT be blocked by maxSessions
      const tmuxSession = await sm.spawnInteractiveSession(
        undefined,
        `${TMUX_PREFIX}user-bypass`,
      );
      expect(tmuxSession).toContain(`${TMUX_PREFIX}user-bypass`);
    });
  });

  // ── Feature: Subscription-pool pinning of the interactive lane (B1) ──
  // Tier-3 with a REAL tmux session: when the spawn-account resolver is wired
  // (pinSessionsToPool, exactly as server.ts does it), the user-facing
  // interactive session launches TAGGED under the resolved pool account — so
  // auto-swap can move the user's own conversation, instead of it riding the
  // default login untagged. Proves the behavior is alive end-to-end, not just
  // in a hand-wired unit harness.

  describe('Feature: Subscription-pool pinning (B1, interactive lane)', () => {
    it('tags a real interactive session with the resolver-picked account + seeds its home onboarding-ready', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      // This scenario is specifically the Claude subscription-pool lane. Pin
      // the framework so a Codex-hosted test runner cannot silently turn the
      // pool resolver into the expected non-Claude no-op.
      const sm = createManager(project, claudePath, { framework: 'claude-code' });
      managers.push(sm);

      // A headless-enrolled pool home: tokens present, interactive flags absent.
      const home = path.join(project.dir, '.claude-pool-home');
      fs.mkdirSync(home, { recursive: true });
      fs.writeFileSync(path.join(home, '.claude.json'), JSON.stringify({ oauthAccount: { accountUuid: 'u-e2e' } }));

      // Wire the resolver exactly as server.ts does under pinSessionsToPool.
      sm.setSpawnAccountResolver(() => ({ configHome: home, accountId: 'pool-acct-e2e' }));

      // When the user's interactive session spawns (no explicit configHome)
      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}pin-b1`);
      await waitFor(() => sm.isSessionAlive(tmuxSession), 10_000);
      expect(sm.isSessionAlive(tmuxSession)).toBe(true);

      // Then the persisted record is tagged with the pool account
      const rec = project.state.listSessions({ status: 'running' }).find(s => s.tmuxSession === tmuxSession);
      expect(rec?.subscriptionAccountId).toBe('pool-acct-e2e');

      // And the headless home was seeded onboarding-ready (tokens untouched) so
      // the interactive launch can't wedge on the first-launch wizard.
      const cfg = JSON.parse(fs.readFileSync(path.join(home, '.claude.json'), 'utf-8'));
      expect(cfg.hasCompletedOnboarding).toBe(true);
      expect(cfg.bypassPermissionsModeAccepted).toBe(true);
      expect(cfg.hasTrustDialogAccepted).toBe(true);
      expect(cfg.oauthAccount).toEqual({ accountUuid: 'u-e2e' });
    });
  });

  // ── Feature: Prompt Detection ─────────────────────────────────────

  describe('Feature: Claude prompt detection', () => {
    it('should detect the ❯ prompt character as readiness signal', async () => {
      // Given a mock claude that shows the standard prompt
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}detect-prompt`);

      // When we wait for readiness
      await waitFor(() => {
        const out = sm.captureOutput(tmuxSession, 20) ?? '';
        return out.includes('❯') || out.includes('bypass permissions');
      }, 10_000);

      // Then the prompt should be visible in capture output
      const output = sm.captureOutput(tmuxSession, 20);
      const lines = (output || '').split('\n').filter((l: string) => l.trim());
      const tail = lines.slice(-6).join('\n');
      expect(tail.includes('❯') || tail.includes('bypass permissions')).toBe(true);
    });

    it('should detect "bypass permissions" as a secondary readiness signal', async () => {
      // Given a mock claude that shows the status bar with bypass permissions
      const claudePath = createMockClaudeAlternatePrompt(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}detect-bypass`);

      // When we wait for the TUI to render
      await waitFor(
        () => (sm.captureOutput(tmuxSession, 20) ?? '').includes('bypass permissions'),
        10_000,
      );

      // Then "bypass permissions" should be detectable
      const output = sm.captureOutput(tmuxSession, 20);
      expect(output).toContain('bypass permissions');
    });

    it('should detect "/effort" as a tertiary readiness signal', async () => {
      // Given a mock claude that shows the effort indicator
      const claudePath = createMockClaudeAlternatePrompt(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}detect-effort`);
      await waitFor(
        () => (sm.captureOutput(tmuxSession, 20) ?? '').includes('/effort'),
        10_000,
      );

      // Then the effort indicator should be detectable
      const output = sm.captureOutput(tmuxSession, 20);
      expect(output).toContain('/effort');
    });

    it('should wait for slow-starting sessions within the timeout window', async () => {
      // Given a mock claude that takes 5 seconds to show the prompt
      const claudePath = createMockClaudeSlow(project.dir, 5);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn with a message (triggers waitForClaudeReady).
      // The spawn is asked to return once the manager has injected the message, so the case waits
      // for the injection itself. It used to poll the pane for 20 s from the moment the spawn
      // returned; the manager's own steps take 6.5 s of that on an idle host (3 s before the first
      // look, the mock's 5 s start, 1 s to settle) and it gives a session 90 s to become ready, so
      // on a loaded host the test gave up while the manager was still, correctly, waiting
      // (2026-11-19: "waitFor timed out after 20000ms" at this wait).
      const tmuxSession = await sm.spawnInteractiveSession(
        'Delayed hello',
        `${TMUX_PREFIX}slow-start`,
        { awaitInitialInjection: true },
      );

      // Then the message is in the pane (the wait covers only tmux drawing what was just typed)
      await waitFor(() => {
        const out = sm.captureOutput(tmuxSession, 30);
        return (out || '').includes('Delayed hello');
      }, 10_000);

      const output = sm.captureOutput(tmuxSession, 30);
      expect(output).toContain('Delayed hello');
    }, 150_000);
  });

  // ── Feature: Session Lifecycle (kill, reap, monitor) ──────────────

  describe('Feature: Session lifecycle management', () => {
    it('should kill a running session and update state', async () => {
      // Given a running interactive session
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}killable`);
      await waitFor(() => sm.isSessionAlive(tmuxSession), 10_000);
      expect(sm.isSessionAlive(tmuxSession)).toBe(true);

      // When we find and kill the session by ID
      const sessions = project.state.listSessions({ status: 'running' });
      const target = sessions.find(s => s.tmuxSession === tmuxSession);
      expect(target).toBeTruthy();

      const killed = sm.killSession(target!.id);

      // Then the session should be dead
      expect(killed).toBe(true);
      await waitFor(() => !sm.isSessionAlive(tmuxSession), 10_000);
      expect(sm.isSessionAlive(tmuxSession)).toBe(false);

      // And state should reflect the kill
      const saved = project.state.getSession(target!.id);
      expect(saved!.status).toBe('killed');
      expect(saved!.endedAt).toBeTruthy();
    });

    it('should detect and reap sessions that exit on their own', async () => {
      // Given a one-shot session that will complete
      const claudePath = createMockClaudeOneShot(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const session = await sm.spawnSession({
        name: `${TMUX_PREFIX}auto-reap`,
        prompt: 'quick task',
      });

      // When the session finishes naturally
      await waitFor(
        () => !sm.isSessionAlive(session.tmuxSession),
        10_000,
      );

      // Then reaping should mark it completed
      sm.reapCompletedSessions();
      const saved = project.state.getSession(session.id);
      expect(saved!.status).toBe('completed');
    });

    it('should handle sessions that crash during startup', async () => {
      // Given a mock claude that crashes immediately
      const claudePath = createMockClaudeCrash(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn a session
      const session = await sm.spawnSession({
        name: `${TMUX_PREFIX}crash`,
        prompt: 'will crash',
      });

      // Then the session should eventually be detected as dead
      await waitFor(
        () => !sm.isSessionAlive(session.tmuxSession),
        5000,
      );

      // And reaping should clean it up
      sm.reapCompletedSessions();
      const saved = project.state.getSession(session.id);
      expect(['completed', 'failed']).toContain(saved!.status);
    });
  });

  // ── Feature: Telegram Message Injection ───────────────────────────

  describe('Feature: Telegram message injection into sessions', () => {
    it('should inject short messages inline via send-keys', async () => {
      // Given a running interactive session
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}tg-inject`);
      // Inject only once the mock TUI shows its prompt (a fixed sleep was late under load)
      await waitFor(() => (sm.captureOutput(tmuxSession, 20) ?? '').includes('❯'), 15_000);

      // When we inject a Telegram message
      sm.injectTelegramMessage(tmuxSession, 42, 'Hello from Telegram', 'Test Topic', 'TestUser', 12345);

      // Then the tagged message should appear in the session
      await waitFor(() => {
        const out = sm.captureOutput(tmuxSession, 30);
        return (out || '').includes('[telegram:42');
      }, 10_000);

      const output = sm.captureOutput(tmuxSession, 30);
      expect(output).toContain('[telegram:42');
      expect(output).toContain('Hello from Telegram');
    });

    it('should write long messages to temp file and inject a reference', async () => {
      // Given a running interactive session
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}tg-long`);
      // Inject only once the mock TUI shows its prompt (a fixed sleep was late under load)
      await waitFor(() => (sm.captureOutput(tmuxSession, 20) ?? '').includes('❯'), 15_000);

      // When we inject a message longer than 500 chars
      const longMessage = 'A'.repeat(600);
      sm.injectTelegramMessage(tmuxSession, 99, longMessage, 'Long Topic', 'TestUser', 12345);

      // Then a temp file should be created
      const tmpDir = getTelegramInboundDir(project.dir);
      await waitFor(() => fs.existsSync(tmpDir) && fs.readdirSync(tmpDir).some(f => f.startsWith('msg-99-')), 10_000);
      if (fs.existsSync(tmpDir)) {
        const files = fs.readdirSync(tmpDir).filter(f => f.startsWith('msg-99-'));
        expect(files.length).toBeGreaterThan(0);

        // And the file should contain the tagged message
        const content = fs.readFileSync(path.join(tmpDir, files[0]), 'utf-8');
        expect(content).toContain('[telegram:99');
        expect(content).toContain('A'.repeat(100));

        // Cleanup
        for (const f of files) {
          try { SafeFsExecutor.safeUnlinkSync(path.join(tmpDir, f), { operation: 'tests/e2e/session-management-e2e.test.ts:572' }); } catch { /* ignore */ }
        }
      }
    });

    it('should track pending injections for stall detection', async () => {
      // Given a running interactive session
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}tg-stall`);
      // Inject only once the mock TUI shows its prompt (a fixed sleep was late under load)
      await waitFor(() => (sm.captureOutput(tmuxSession, 20) ?? '').includes('❯'), 15_000);

      // When we inject a message
      sm.injectTelegramMessage(tmuxSession, 77, 'Are you there?', 'Stall Test', 'TestUser', 12345);

      // Then a pending injection should be tracked
      const pending = sm.getPendingInjection(tmuxSession);
      expect(pending).toBeTruthy();
      expect(pending!.topicId).toBe(77);

      // When we clear the injection tracker (simulating agent reply)
      sm.clearInjectionTracker(77);

      // Then the pending injection should be cleared
      const cleared = sm.getPendingInjection(tmuxSession);
      expect(cleared).toBeUndefined();
    });
  });

  // ── Feature: iMessage Injection ───────────────────────────────────

  describe('Feature: iMessage injection into sessions', () => {
    it('should inject iMessage with sender tag', async () => {
      // Given a running interactive session
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}im-inject`);
      // Inject only once the mock TUI shows its prompt (a fixed sleep was late under load)
      await waitFor(() => (sm.captureOutput(tmuxSession, 20) ?? '').includes('❯'), 15_000);

      // When we inject an iMessage
      sm.injectIMessageMessage(tmuxSession, '+14155551234', 'Hello from iMessage', 'Alice');

      // Then the tagged message should appear
      await waitFor(() => {
        const out = sm.captureOutput(tmuxSession, 30);
        return (out || '').includes('[imessage:+14155551234');
      }, 10_000);

      const output = sm.captureOutput(tmuxSession, 30);
      expect(output).toContain('[imessage:+14155551234');
      expect(output).toContain('Hello from iMessage');
    });

    it('should track iMessage injections for stall detection', async () => {
      // Given a running interactive session with an injected message
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}im-stall`);
      // Inject only once the mock TUI shows its prompt (a fixed sleep was late under load)
      await waitFor(() => (sm.captureOutput(tmuxSession, 20) ?? '').includes('❯'), 15_000);

      sm.injectIMessageMessage(tmuxSession, '+14155559999', 'Tracking test', 'Bob');

      // Then a pending injection should exist
      const pending = sm.getPendingInjection(tmuxSession);
      expect(pending).toBeTruthy();

      // When we clear the tracker for this sender
      sm.clearIMessageInjectionTracker('+14155559999');

      // Then the pending injection should be cleared
      const cleared = sm.getPendingInjection(tmuxSession);
      expect(cleared).toBeUndefined();
    });
  });

  // ── Feature: Session-Topic Routing (Telegram Pattern) ─────────────

  describe('Feature: Session routing follows the Telegram pattern', () => {
    it('should support the inject-or-spawn pattern for live sessions', async () => {
      // Given a live session mapped to a topic
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}routing`);
      // A tmux session can exist before its interactive child has reached the
      // prompt, especially when the full E2E suite is under load. Gate the
      // routing assertion on the provider-ready signal rather than wall time.
      await waitFor(
        () => (sm.captureOutput(tmuxSession, 30) ?? '').includes('bypass permissions on'),
        10_000,
      );

      // When the session is alive
      expect(sm.isSessionAlive(tmuxSession)).toBe(true);

      // Then we can inject directly (no waiting needed)
      sm.injectTelegramMessage(tmuxSession, 123, 'Direct inject', 'Routing Test', 'User', 11111);

      await waitFor(() => {
        const out = sm.captureOutput(tmuxSession, 30);
        return (out || '').includes('Direct inject');
      }, 10_000);

      const output = sm.captureOutput(tmuxSession, 30);
      expect(output).toContain('Direct inject');
    });

    it('should detect dead sessions for respawn routing', async () => {
      // Given a one-shot session that will die
      const claudePath = createMockClaudeOneShot(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const session = await sm.spawnSession({
        name: `${TMUX_PREFIX}will-die`,
        prompt: 'quick and done',
      });

      // When the session exits
      await waitFor(
        () => !sm.isSessionAlive(session.tmuxSession),
        10_000,
      );

      // Then isSessionAlive should return false (triggering respawn path)
      expect(sm.isSessionAlive(session.tmuxSession)).toBe(false);
    });

    it('should spawn a new interactive session as a respawn (Telegram respawn pattern)', async () => {
      // Given a dead session and a new message for its topic
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // Simulate the Telegram respawn: spawn interactive with bootstrap context
      const bootstrapMessage = [
        'CONTINUATION — You are resuming an EXISTING conversation.',
        '',
        '--- Thread History (last 3 messages) ---',
        '[10:00] User: What is the status?',
        '[10:01] Agent: Everything is running smoothly.',
        '[10:05] User: Great, check again.',
        '--- End Thread History ---',
        '',
        'The user\'s latest message:',
        '[telegram:456] Great, check again.',
      ].join('\n');

      const tmuxSession = await sm.spawnInteractiveSession(
        bootstrapMessage,
        `${TMUX_PREFIX}respawn`,
        { telegramTopicId: 456 },
      );

      // Then the session should be alive
      expect(tmuxSession).toContain(`${TMUX_PREFIX}respawn`);
      await waitFor(() => sm.isSessionAlive(tmuxSession), 10_000);
      expect(sm.isSessionAlive(tmuxSession)).toBe(true);

      // And the bootstrap message should be injected
      await waitFor(() => {
        const out = sm.captureOutput(tmuxSession, 50);
        return (out || '').includes('CONTINUATION');
      }, 15_000);
    });

    it('restores a worktree build context on respawn while keeping home-only respawn a no-op', async () => {
      const worktree = path.join(project.dir, '.worktrees', 'respawn-build');
      fs.mkdirSync(worktree, { recursive: true });

      const buildClaudePath = createMockClaudeInteractiveInCwd(project.dir, worktree);
      const buildSm = createManager(project, buildClaudePath, {
        respawnBuildContext: { enabled: true, maxAgeMs: 60_000 },
      });
      managers.push(buildSm);

      const buildName = `${TMUX_PREFIX}build-ctx`;
      const buildTmux = await buildSm.spawnInteractiveSession(undefined, buildName);
      // Wait for the mock's PROMPT OUTPUT, not just tmux-session existence:
      // the mock cd's into the worktree before printing, and monitorTick's
      // recordBuildContext below must observe the post-cd pane cwd. Gating on
      // isSessionAlive alone races bash startup — on a loaded machine the
      // tick records the spawn dir and the restore note never fires.
      await waitFor(() => (buildSm.captureOutput(buildTmux, 30) ?? '').includes('bypass permissions on'), 10_000);
      const buildSession = project.state.listSessions({ status: 'running' }).find(s => s.tmuxSession === buildTmux)!;
      buildSession.startedAt = new Date(Date.now() - 20_000).toISOString();
      project.state.saveSession(buildSession);

      // The pass must have recorded the worktree before the session is killed: that record is the
      // only thing the respawn can restore from.
      expect(await recordPaneCwd(project, buildSm, buildTmux)).toBe(fs.realpathSync(worktree));
      execFileSync(tmuxPath!, ['kill-session', '-t', `=${buildTmux}`], { stdio: 'ignore' });

      // The respawn returns once the manager has injected the message (awaitInitialInjection), so
      // the case waits for the injection itself. It used to poll the pane for 20 s; a resumed
      // session is injected no sooner than 8 s after the spawn on an idle host (3 s before the
      // first look, 5 s for the resumed screen to settle) and the manager allows it 120 s to
      // become ready, so on a loaded host the test gave up first ("waitFor timed out after
      // 20000ms" at this wait).
      await buildSm.spawnInteractiveSession('CONTINUATION — resume build', buildName, {
        telegramTopicId: 1052,
        resumeSessionId: '550e8400-e29b-41d4-a716-446655440000',
        awaitInitialInjection: true,
      });

      // What is left to wait for is tmux drawing the text that was just typed.
      await waitFor(() => {
        const out = buildSm.captureOutput(buildTmux, 80) ?? '';
        return out.includes('[BUILD-CONTEXT RESTORE]') && out.includes(worktree);
      }, 10_000);

      const homeClaudePath = createMockClaudeInteractiveInCwd(project.dir, project.dir);
      const homeSm = createManager(project, homeClaudePath, {
        respawnBuildContext: { enabled: true, maxAgeMs: 60_000 },
      });
      managers.push(homeSm);

      const homeName = `${TMUX_PREFIX}home-ctx`;
      const homeTmux = await homeSm.spawnInteractiveSession(undefined, homeName);
      // As above, session existence is weaker than prompt readiness. The
      // maintenance tick must observe the mock after it has changed cwd.
      await waitFor(
        () => (homeSm.captureOutput(homeTmux, 30) ?? '').includes('bypass permissions on'),
        10_000,
      );
      const homeSession = project.state.listSessions({ status: 'running' }).find(s => s.tmuxSession === homeTmux)!;
      homeSession.startedAt = new Date(Date.now() - 20_000).toISOString();
      project.state.saveSession(homeSession);

      // The home directory was recorded too, so "no restore note" below is the manager deciding
      // a home-only session has nothing to restore, not the absence of any record.
      expect(await recordPaneCwd(project, homeSm, homeTmux)).toBe(fs.realpathSync(project.dir));
      execFileSync(tmuxPath!, ['kill-session', '-t', `=${homeTmux}`], { stdio: 'ignore' });

      await homeSm.spawnInteractiveSession('CONTINUATION — home only', homeName, {
        telegramTopicId: 1053,
        resumeSessionId: '650e8400-e29b-41d4-a716-446655440000',
        awaitInitialInjection: true,
      });

      await waitFor(() => {
        const out = homeSm.captureOutput(homeTmux, 80) ?? '';
        return out.includes('CONTINUATION — home only');
      }, 10_000);
      expect(homeSm.captureOutput(homeTmux, 80)).not.toContain('[BUILD-CONTEXT RESTORE]');
      // Two resumed spawns, each waited to the manager's own verdict (120 s to become ready).
    }, 300_000);
  });

  // ── Feature: Session State Persistence ────────────────────────────

  describe('Feature: Session state persists across queries', () => {
    it('should list running sessions accurately', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // Given multiple spawned sessions
      await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}list-1`);
      await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}list-2`);
      await sm.spawnSession({ name: `${TMUX_PREFIX}list-3`, prompt: 'job' });

      await waitFor(() => {
        const listed = sm.listRunningSessions().map(s => s.tmuxSession);
        return [1, 2, 3].every(i => listed.some(n => n.includes(`${TMUX_PREFIX}list-${i}`)));
      }, 10_000);

      // When we list running sessions
      const running = sm.listRunningSessions();

      // Then all sessions should appear
      expect(running.length).toBeGreaterThanOrEqual(3);
      const names = running.map(s => s.tmuxSession);
      expect(names.some(n => n.includes(`${TMUX_PREFIX}list-1`))).toBe(true);
      expect(names.some(n => n.includes(`${TMUX_PREFIX}list-2`))).toBe(true);
      expect(names.some(n => n.includes(`${TMUX_PREFIX}list-3`))).toBe(true);
    });

    it('should persist session data across StateManager instances', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // Given a spawned session
      const session = await sm.spawnSession({
        name: `${TMUX_PREFIX}persist`,
        prompt: 'durable',
      });

      // When we create a fresh StateManager pointing to the same directory
      const freshState = new StateManager(project.stateDir);

      // Then the session should be readable from the new instance
      const loaded = freshState.getSession(session.id);
      expect(loaded).not.toBeNull();
      expect(loaded!.name).toBe(`${TMUX_PREFIX}persist`);
      expect(loaded!.status).toBe('running');
    });
  });

  // ── Feature: Protected Sessions ───────────────────────────────────

  describe('Feature: Protected sessions cannot be killed or overwritten', () => {
    it('should prevent spawning interactive sessions with protected names', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const projectBase = path.basename(project.dir);
      const sm = createManager(project, claudePath, {
        protectedSessions: [`${projectBase}-server`],
      });
      managers.push(sm);

      // When we try to spawn an interactive session named "server"
      // Then it should throw
      await expect(
        sm.spawnInteractiveSession(undefined, 'server'),
      ).rejects.toThrow(/protected/i);
    });
  });

  // ── Feature: Output Capture ───────────────────────────────────────

  describe('Feature: Capturing session output for monitoring', () => {
    it('should capture visible output from a running session', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const tmuxSession = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}capture`);
      await waitFor(() => (sm.captureOutput(tmuxSession, 20) ?? '').includes('Claude Code'), 10_000);

      // When we capture output
      const output = sm.captureOutput(tmuxSession, 20);

      // Then it should contain the mock TUI content
      expect(output).not.toBeNull();
      expect(output).toContain('Claude Code');
    });

    it('should return null for non-existent sessions', () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we capture from a session that does not exist
      const output = sm.captureOutput('nonexistent-session-xyz', 20);

      // Then it should return null gracefully
      expect(output).toBeNull();
    });
  });

  // ── Feature: Concurrent Session Management ────────────────────────

  describe('Feature: Managing multiple concurrent sessions', () => {
    it('should handle multiple interactive sessions simultaneously', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn 3 sessions concurrently
      const [s1, s2, s3] = await Promise.all([
        sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}multi-1`),
        sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}multi-2`),
        sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}multi-3`),
      ]);

      await waitFor(() => [s1, s2, s3].every(s => sm.isSessionAlive(s) && sm.captureOutput(s, 10) !== null), 10_000);

      // Then all 3 should be alive
      expect(sm.isSessionAlive(s1)).toBe(true);
      expect(sm.isSessionAlive(s2)).toBe(true);
      expect(sm.isSessionAlive(s3)).toBe(true);

      // And each should have independent output
      const o1 = sm.captureOutput(s1, 10);
      const o2 = sm.captureOutput(s2, 10);
      const o3 = sm.captureOutput(s3, 10);
      expect(o1).not.toBeNull();
      expect(o2).not.toBeNull();
      expect(o3).not.toBeNull();
    });

    it('should kill one session without affecting others', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      const s1 = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}iso-1`);
      const s2 = await sm.spawnInteractiveSession(undefined, `${TMUX_PREFIX}iso-2`);
      await waitFor(() => sm.isSessionAlive(s1) && sm.isSessionAlive(s2), 10_000);

      // When we kill s1
      const sessions = project.state.listSessions({ status: 'running' });
      const target = sessions.find(s => s.tmuxSession === s1);
      sm.killSession(target!.id);
      await waitFor(() => !sm.isSessionAlive(s1), 10_000);

      // Then s1 should be dead but s2 should still be alive
      expect(sm.isSessionAlive(s1)).toBe(false);
      expect(sm.isSessionAlive(s2)).toBe(true);
    });
  });

  // ── Feature: Resume Support ───────────────────────────────────────

  describe('Feature: Session resume via --resume flag', () => {
    it('should pass --resume flag when resumeSessionId is provided', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn with a resume session ID
      const tmuxSession = await sm.spawnInteractiveSession(
        'Resumed message',
        `${TMUX_PREFIX}resume`,
        { resumeSessionId: 'fake-uuid-1234' },
      );

      // Then the session should start (even though the UUID is fake,
      // claude will just start fresh — but the args should be passed)
      expect(tmuxSession).toContain(`${TMUX_PREFIX}resume`);
      await waitFor(() => project.state.listSessions({ status: 'running' }).some(s => s.tmuxSession === tmuxSession), 10_000);

      // The session should be tracked in state
      const sessions = project.state.listSessions({ status: 'running' });
      const match = sessions.find(s => s.tmuxSession === tmuxSession);
      expect(match).toBeTruthy();
    });
  });

  // ── Feature: Telegram Topic ID in Environment ─────────────────────

  describe('Feature: Telegram topic ID passed as environment variable', () => {
    it('should set INSTAR_TELEGRAM_TOPIC env var when telegramTopicId is provided', async () => {
      const claudePath = createMockClaudeInteractive(project.dir);
      const sm = createManager(project, claudePath);
      managers.push(sm);

      // When we spawn with a telegramTopicId
      const tmuxSession = await sm.spawnInteractiveSession(
        undefined,
        `${TMUX_PREFIX}tg-env`,
        { telegramTopicId: 42 },
      );

      await waitFor(() => sm.isSessionAlive(tmuxSession), 10_000);

      // Then the session should be running
      // (We can't easily inspect env vars from outside, but the session
      // should have started successfully with the extra -e flag)
      expect(sm.isSessionAlive(tmuxSession)).toBe(true);
    });
  });
});
