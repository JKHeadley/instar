/**
 * Behavioral tests for SessionManager.
 *
 * Tests the actual class behavior (not source-code string inspection)
 * by mocking execFileSync/execFile to avoid requiring real tmux.
 *
 * Covers:
 * - spawnSession: capacity enforcement, duplicate detection, state saving
 * - killSession: protected session throw, state update
 * - reapCompletedSessions: dead sessions reaped, protected sessions skipped
 * - spawnInteractiveSession: session reuse, cap enforcement, protected check
 * - sanitizeSessionName: special characters, length limit
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ResourceAdmissionShadowReport } from '../../src/monitoring/ResourceAdmissionShadow.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

// Track mock tmux sessions at module scope so the mock and tests share state
const mockTmuxSessions = new Set<string>();
// What a mocked `codex --version` prints (the older-CLI model fallback reads it).
let mockCodexVersion = 'codex-cli 0.169.0';

// Mock child_process to avoid needing real tmux
vi.mock('node:child_process', async () => {
  const { EventEmitter } = await import('node:events');
  return {
    // The Codex version probe (codexCapabilities.refreshCodexCliVersion).
    spawn: vi.fn().mockImplementation((_cmd: string, args?: string[]) => {
      const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter; kill: () => boolean };
      child.stdout = new EventEmitter();
      child.kill = () => true;
      setImmediate(() => {
        if (args?.[0] === '--version') child.stdout.emit('data', Buffer.from(mockCodexVersion));
        child.emit('close', 0);
      });
      return child;
    }),
    execFileSync: vi.fn().mockImplementation((_cmd: string, args?: string[]) => {
      if (!args) return '';
      if (args[0] === '--version') return mockCodexVersion;

      // tmux has-session
      if (args[0] === 'has-session') {
        const target = args[2]?.replace(/^=/, '');
        if (!mockTmuxSessions.has(target)) {
          throw new Error(`session not found: ${target}`);
        }
        return '';
      }

      // tmux new-session
      if (args[0] === 'new-session') {
        const sIdx = args.indexOf('-s');
        if (sIdx >= 0 && args[sIdx + 1]) {
          mockTmuxSessions.add(args[sIdx + 1]);
        }
        return '';
      }

      // tmux kill-session
      if (args[0] === 'kill-session') {
        const target = args[2]?.replace(/^=/, '');
        mockTmuxSessions.delete(target);
        return '';
      }

      // tmux capture-pane
      if (args[0] === 'capture-pane') {
        return '';
      }

      // tmux send-keys
      if (args[0] === 'send-keys') {
        return '';
      }

      return '';
    }),
    execFile: vi.fn().mockImplementation(
      (_cmd: string, args: string[], _opts: unknown, cb?: (err: Error | null, result: { stdout: string }) => void) => {
        if (typeof _opts === 'function') {
          cb = _opts as (err: Error | null, result: { stdout: string }) => void;
        }
        if (args[0] === '--version') {
          // Node's execFile callback receives stdout as the second argument.
          if (cb) (cb as unknown as (err: Error | null, stdout: string) => void)(null, mockCodexVersion);
          return;
        }
        if (args[0] === 'has-session') {
          const target = args[2]?.replace(/^=/, '');
          if (!mockTmuxSessions.has(target)) {
            if (cb) cb(new Error(`session not found: ${target}`), { stdout: '' });
          } else {
            if (cb) cb(null, { stdout: '' });
          }
        } else if (args[0] === 'kill-session') {
          const target = args[2]?.replace(/^=/, '');
          mockTmuxSessions.delete(target);
          if (cb) cb(null, { stdout: '' });
        } else {
          if (cb) cb(null, { stdout: '' });
        }
      }
    ),
  };
});

// Import after mock
import { execFileSync } from 'node:child_process';
import { SessionManager } from '../../src/core/SessionManager.js';
import { __resetCodexCapabilityCache } from '../../src/core/codexCapabilities.js';
import { StateManager } from '../../src/core/StateManager.js';
import type { SessionManagerConfig, Session } from '../../src/core/types.js';
import { resolveFrameworkTranscriptPath } from '../../src/core/FrameworkSessionStore.js';

describe('SessionManager behavioral tests', () => {
  let tmpDir: string;
  let stateDir: string;
  let state: StateManager;
  let config: SessionManagerConfig;
  let manager: SessionManager;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-session-test-'));
    stateDir = path.join(tmpDir, 'state');
    fs.mkdirSync(stateDir, { recursive: true });

    state = new StateManager(stateDir);
    config = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir,
      maxSessions: 3,
      protectedSessions: ['my-project-server'],
      completionPatterns: ['Session complete', 'Goodbye'],
      framework: 'claude-code',
    };
    manager = new SessionManager(config, state);

    // Clear mock session tracking
    mockTmuxSessions.clear();
  });

  afterEach(() => {
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/session-manager-behavioral.test.ts:125' });
  });

  describe('spawnSession', () => {
    it('creates a session and saves to state', async () => {
      const session = await manager.spawnSession({
        name: 'test-job',
        prompt: 'Do something useful',
      });

      expect(session.id).toBeTruthy();
      expect(session.name).toBe('test-job');
      expect(session.status).toBe('running');
      expect(session.tmuxSession).toContain('test-job');
      expect(session.startedAt).toBeTruthy();
      expect(session.prompt).toBe('Do something useful');

      // Verify saved in state
      const saved = state.getSession(session.id);
      expect(saved).not.toBeNull();
      expect(saved!.name).toBe('test-job');
    });

    // ── Subscription-pool pinning (Subscription & Auth Standard) ──
    const newSessionArgs = (): string[] => {
      const call = vi.mocked(execFileSync).mock.calls.find(
        (c) => Array.isArray(c[1]) && (c[1] as string[])[0] === 'new-session',
      );
      return (call?.[1] as string[]) ?? [];
    };

    it('pins a claude-code spawn to the resolved pool account (CLAUDE_CONFIG_DIR + subscriptionAccountId)', async () => {
      manager.setSpawnAccountResolver(() => ({ configHome: '/h/.claude-echo-6', accountId: 'sagemind-adriana' }));
      vi.mocked(execFileSync).mockClear(); // isolate THIS spawn's tmux calls
      const session = await manager.spawnSession({ name: 'pin-job', prompt: 'p' });
      expect(session.subscriptionAccountId).toBe('sagemind-adriana');
      // the launched tmux session carries the account's config home
      expect(newSessionArgs()).toContain('CLAUDE_CONFIG_DIR=/h/.claude-echo-6');
      // and it's persisted, so auto-swap can read it
      expect(state.getSession(session.id)!.subscriptionAccountId).toBe('sagemind-adriana');
    });

    it('does NOT pin when no resolver is set (default config, no tag)', async () => {
      vi.mocked(execFileSync).mockClear();
      const session = await manager.spawnSession({ name: 'nopin-job', prompt: 'p' });
      expect(session.subscriptionAccountId).toBeUndefined();
      expect(newSessionArgs().some((a) => typeof a === 'string' && a.startsWith('CLAUDE_CONFIG_DIR='))).toBe(false);
    });

    it('does NOT pin when the resolver returns null (no eligible account)', async () => {
      manager.setSpawnAccountResolver(() => null);
      vi.mocked(execFileSync).mockClear();
      const session = await manager.spawnSession({ name: 'nullpin-job', prompt: 'p' });
      expect(session.subscriptionAccountId).toBeUndefined();
      expect(newSessionArgs().some((a) => typeof a === 'string' && a.startsWith('CLAUDE_CONFIG_DIR='))).toBe(false);
    });

    // ── Structural message-kind stamping (outbound-jargon-filepath-gap §2.1) ──
    it('a job spawn (jobSlug set) carries INSTAR_MESSAGE_KIND/JOB_SLUG/SENDER_CLASS env', async () => {
      vi.mocked(execFileSync).mockClear();
      await manager.spawnSession({ name: 'kind-job', prompt: 'p', jobSlug: 'evolution-overdue-check' });
      const args = newSessionArgs();
      expect(args).toContain('INSTAR_MESSAGE_KIND=automated');
      expect(args).toContain('INSTAR_JOB_SLUG=evolution-overdue-check');
      expect(args).toContain('INSTAR_SENDER_CLASS=llm-session');
    });

    // Spec feedback-inbox-vault-token §B: a job run gets its own declared-failure file.
    it('a job spawn carries INSTAR_JOB_FAILURE_FILE named by its tmux session; a non-job spawn does not', async () => {
      vi.mocked(execFileSync).mockClear();
      const session = await manager.spawnSession({ name: 'fail-file-job', prompt: 'p', jobSlug: 'feedback-factory-process' });
      const failArg = newSessionArgs().find((a) => typeof a === 'string' && a.startsWith('INSTAR_JOB_FAILURE_FILE='));
      expect(failArg).toBeDefined();
      expect(failArg).toMatch(/[\\/]state[\\/]job-declared-failures[\\/]/);
      expect(failArg!.endsWith(`${session.tmuxSession}.txt`)).toBe(true);

      vi.mocked(execFileSync).mockClear();
      await manager.spawnSession({ name: 'fail-file-plain', prompt: 'p' });
      expect(newSessionArgs().some((a) => typeof a === 'string' && a.startsWith('INSTAR_JOB_FAILURE_FILE='))).toBe(false);
    });

    it('an interactive (jobSlug-less) spawn carries NONE of the kind env vars', async () => {
      vi.mocked(execFileSync).mockClear();
      await manager.spawnSession({ name: 'kindless-job', prompt: 'p' });
      const args = newSessionArgs();
      expect(args.some((a) => typeof a === 'string' && a.startsWith('INSTAR_MESSAGE_KIND='))).toBe(false);
      expect(args.some((a) => typeof a === 'string' && a.startsWith('INSTAR_JOB_SLUG='))).toBe(false);
      expect(args.some((a) => typeof a === 'string' && a.startsWith('INSTAR_SENDER_CLASS='))).toBe(false);
    });

    it('throws when max sessions reached', async () => {
      // Spawn 3 sessions (the max)
      await manager.spawnSession({ name: 'job-1', prompt: 'p1' });
      await manager.spawnSession({ name: 'job-2', prompt: 'p2' });
      await manager.spawnSession({ name: 'job-3', prompt: 'p3' });

      // 4th should fail
      await expect(
        manager.spawnSession({ name: 'job-4', prompt: 'p4' })
      ).rejects.toThrow('Max sessions (3) reached');
    });

    it('includes model in session data when provided', async () => {
      const session = await manager.spawnSession({
        name: 'opus-job',
        prompt: 'Use opus',
        model: 'opus',
      });

      // claude-code is the default framework here; 'opus' passes through.
      expect(session.model).toBe('opus');
      expect(session.framework).toBe('claude-code');
    });

    it.each([
      ['codex-cli', undefined, 'gpt-6-astra'],
      ['claude-code', undefined, 'opus'],
      ['codex-cli', 'gpt-6-luna', 'gpt-6-luna'],
      ['codex-cli', 'balanced', 'gpt-6.2-sol'],
      // capable is gpt-6.3-astra since 2026-12-11; the mocked CLI (0.169.0) is
      // below its 0.177.1 floor, so the launch takes gpt-6.2-astra.
      ['codex-cli', 'capable', 'gpt-6.2-astra'],
    ] as const)('uses the saved default only for omitted models: %s / %s', async (framework, model, expected) => {
      config.frameworkDefaultModels = { 'codex-cli': 'gpt-6-astra', 'claude-code': 'opus' };
      vi.mocked(execFileSync).mockClear();
      const session = await manager.spawnSession({ name: 'default-model', prompt: 'Do work', framework, model });
      const argv = newSessionArgs();
      const modelFlag = framework === 'codex-cli' ? '-m' : '--model';
      expect(argv.slice(argv.indexOf(modelFlag), argv.indexOf(modelFlag) + 2)).toEqual([modelFlag, expected]);
      expect(session.model).toBe(expected);
      expect(state.getSession(session.id)?.model).toBe(expected);
    });

    it('uses the configured framework when the spawn omits framework and model', async () => {
      config.framework = 'codex-cli';
      config.frameworkDefaultModels = { 'codex-cli': 'gpt-6-astra', 'claude-code': 'opus' };
      vi.mocked(execFileSync).mockClear();
      const session = await manager.spawnSession({ name: 'configured-default', prompt: 'Do work' });
      const argv = newSessionArgs();
      expect(argv.slice(argv.indexOf('-m'), argv.indexOf('-m') + 2)).toEqual(['-m', 'gpt-6-astra']);
      expect(session.framework).toBe('codex-cli');
      expect(state.getSession(session.id)?.model).toBe('gpt-6-astra');
    });

    it('preserves launcher defaults when the selected framework has no saved model', async () => {
      config.frameworkDefaultModels = { 'claude-code': 'opus' };
      vi.mocked(execFileSync).mockClear();
      const session = await manager.spawnSession({ name: 'no-default-model', prompt: 'Do work', framework: 'codex-cli' });
      const argv = newSessionArgs();
      expect(argv.slice(argv.indexOf('-m'), argv.indexOf('-m') + 2)).toEqual(['-m', 'gpt-6.2-sol']);
      expect(session.model).toBeUndefined();
    });

    describe('older Codex CLI (below 0.166.0) takes the previous GPT-6 model', () => {
      afterEach(() => { mockCodexVersion = 'codex-cli 0.169.0'; __resetCodexCapabilityCache(); });
      it.each([
        [undefined, 'gpt-6-sol'],          // tier default balanced -> gpt-6.2-sol -> fallback
        ['balanced', 'gpt-6-sol'],
        ['capable', 'gpt-6-astra'],
        ['gpt-6.2-astra', 'gpt-6-astra'],
        ['gpt-6.3-astra', 'gpt-6-astra'],  // too old for both astra steps
        ['gpt-6.1-sol', 'gpt-6-sol'],
        ['gpt-6-luna', 'gpt-6-luna'],      // no fallback needed
      ] as const)('model %s launches as %s on CLI 0.165.0', async (model, expected) => {
        mockCodexVersion = 'codex-cli 0.165.0';
        __resetCodexCapabilityCache();
        config.frameworkDefaultModels = {};
        vi.mocked(execFileSync).mockClear();
        await manager.spawnSession({ name: `old-cli-${model ?? 'unset'}`, prompt: 'Do work', framework: 'codex-cli', model });
        const argv = newSessionArgs();
        expect(argv.slice(argv.indexOf('-m'), argv.indexOf('-m') + 2)).toEqual(['-m', expected]);
      });

      it.each([
        ['codex-cli 0.172.0', 'capable', 'gpt-6.2-astra'],
        ['codex-cli 0.172.0', 'gpt-6.3-astra', 'gpt-6.2-astra'],
        ['codex-cli 0.172.0', 'balanced', 'gpt-6.2-sol'],
        ['codex-cli 0.177.1', 'capable', 'gpt-6.3-astra'],
        ['codex-cli 0.177.3', 'gpt-6.3-astra', 'gpt-6.3-astra'],
      ] as const)('on %s, model %s launches as %s (gpt-6.3-astra needs 0.177.1)', async (versionLine, model, expected) => {
        mockCodexVersion = versionLine;
        __resetCodexCapabilityCache();
        config.frameworkDefaultModels = {};
        vi.mocked(execFileSync).mockClear();
        await manager.spawnSession({ name: `astra63-${model}`, prompt: 'Do work', framework: 'codex-cli', model });
        const argv = newSessionArgs();
        expect(argv.slice(argv.indexOf('-m'), argv.indexOf('-m') + 2)).toEqual(['-m', expected]);
      });

      it.each([
        ['codex-cli 0.172.0', 'gpt-6.2-astra'],
        ['codex-cli 0.177.3', 'gpt-6.3-astra'],
      ] as const)('a configured gpt-6.3-astra default on %s launches as %s, never refused', async (versionLine, expected) => {
        mockCodexVersion = versionLine;
        __resetCodexCapabilityCache();
        config.frameworkDefaultModels = { 'codex-cli': 'gpt-6.3-astra' };
        vi.mocked(execFileSync).mockClear();
        const session = await manager.spawnSession({ name: 'astra63-default', prompt: 'Do work', framework: 'codex-cli' });
        const argv = newSessionArgs();
        expect(argv.slice(argv.indexOf('-m'), argv.indexOf('-m') + 2)).toEqual(['-m', expected]);
        expect(session.model).toBe(expected);
      });

      it('a local-provider launch is never given a cloud model id, even on an old CLI', async () => {
        mockCodexVersion = 'codex-cli 0.165.0';
        __resetCodexCapabilityCache();
        config.frameworkDefaultModels = {};
        vi.mocked(execFileSync).mockClear();
        await manager.spawnSession({ name: 'old-cli-local', prompt: 'Do work', framework: 'codex-cli', codexLocalProvider: 'ollama' });
        const argv = newSessionArgs();
        expect(argv.some((a) => /^gpt-/.test(a))).toBe(false);
      });

      it('an unreadable CLI version also takes the older model (session launches have no retry)', async () => {
        mockCodexVersion = 'unknown';
        __resetCodexCapabilityCache();
        config.frameworkDefaultModels = {};
        vi.mocked(execFileSync).mockClear();
        await manager.spawnSession({ name: 'unknown-cli', prompt: 'Do work', framework: 'codex-cli', model: 'capable' });
        const argv = newSessionArgs();
        expect(argv.slice(argv.indexOf('-m'), argv.indexOf('-m') + 2)).toEqual(['-m', 'gpt-6-astra']);
      });
    });

    it('records the framework-RESOLVED model for a Codex session (not the raw tier)', async () => {
      // Regression for the dashboard model-badge gap: a Codex agent's session
      // showed "haiku"/"sonnet" (Claude tier aliases). It must store the real
      // gpt-5.x model so the dashboard badge is correct.
      const session = await manager.spawnSession({
        name: 'codex-job',
        prompt: 'Do work',
        model: 'haiku',           // light tier
        framework: 'codex-cli',
      });

      expect(session.framework).toBe('codex-cli');
      expect(session.model).toBe('gpt-6-luna'); // haiku → light → gpt-6-luna on Codex (since 2026-09-23)
      // And it must NOT leak the Claude tier alias onto a Codex session.
      expect(session.model).not.toBe('haiku');

      const saved = state.getSession(session.id);
      expect(saved!.model).toBe('gpt-6-luna');
      expect(saved!.framework).toBe('codex-cli');
    });

    it('records the actual Codex launch model after a model swap', async () => {
      vi.spyOn(manager as unknown as { resolveCodexLaunchModel: (framework: string, model?: string) => Promise<string | undefined> },
        'resolveCodexLaunchModel').mockResolvedValue('gpt-6-sol');
      const session = await manager.spawnSession({
        name: 'codex-swapped-job', prompt: 'Do work', model: 'gpt-6-luna', framework: 'codex-cli',
      });
      expect(session.model).toBe('gpt-6-sol');
      expect(state.getSession(session.id)?.model).toBe('gpt-6-sol');
    });

    it('includes jobSlug and triggeredBy when provided', async () => {
      const session = await manager.spawnSession({
        name: 'scheduled',
        prompt: 'Scheduled task',
        jobSlug: 'daily-check',
        triggeredBy: 'scheduler',
      });

      expect(session.jobSlug).toBe('daily-check');
      expect(session.triggeredBy).toBe('scheduler');
    });

    it('sanitizes session name in tmux session name', async () => {
      const session = await manager.spawnSession({
        name: 'my job with spaces & symbols!',
        prompt: 'test',
      });

      // Should not contain spaces or special chars
      expect(session.tmuxSession).not.toContain(' ');
      expect(session.tmuxSession).not.toContain('&');
      expect(session.tmuxSession).not.toContain('!');
    });


    it('includes maxDurationMinutes when provided', async () => {
      const session = await manager.spawnSession({
        name: 'timed',
        prompt: 'test',
        maxDurationMinutes: 30,
      });

      expect(session.maxDurationMinutes).toBe(30);
    });

    it('allows an ordinary automatic overflow when the fresh load check is good', async () => {
      config.maxSessions = 1;
      await manager.spawnSession({ name: 'counted-auto', prompt: 'p' });
      manager.setAdmissionGate(() => ({ allowed: true }), null, () => ({ allowed: true }));
      await expect(manager.spawnSession({ name: 'automatic-overflow', prompt: 'p' })).resolves.toBeDefined();
    });

    it('leaves the scheduled extra start unchanged when no load check is wired', async () => {
      config.maxSessions = 1;
      await manager.spawnSession({ name: 'counted', prompt: 'p' });
      manager.setAdmissionGate(() => ({ allowed: true }));
      await expect(manager.spawnSession({ name: 'scheduled-overflow', prompt: 'p', jobSlug: 'job', triggeredBy: 'scheduler:job' })).resolves.toBeDefined();
    });

    it('refuses ordinary automatic overflow when no load check is wired', async () => {
      config.maxSessions = 1;
      await manager.spawnSession({ name: 'counted-no-check', prompt: 'p' });
      manager.setAdmissionGate(() => ({ allowed: true }));
      await expect(manager.spawnSession({ name: 'automatic-no-check', prompt: 'p' })).rejects.toThrow();
    });

    it('refuses an ordinary automatic start at three times the session count even with good load', async () => {
      config.maxSessions = 1;
      await manager.spawnSession({ name: 'cap-one', prompt: 'p' });
      manager.setAdmissionGate(() => ({ allowed: true }), null, () => ({ allowed: true }));
      await manager.spawnSession({ name: 'cap-two', prompt: 'p' });
      await manager.spawnSession({ name: 'cap-three', prompt: 'p' });
      await expect(manager.spawnSession({ name: 'cap-four', prompt: 'p' })).rejects.toThrow();
    });

    it.each(['high', 'critical'] as const)('refuses ordinary overflow under %s memory pressure', async (pressure) => {
      config.maxSessions = 1;
      await manager.spawnSession({ name: `pressure-${pressure}-base`, prompt: 'p' });
      manager.setAdmissionGate(() => ({ allowed: true }), null, () => ({ allowed: true }));
      vi.spyOn(manager as unknown as { currentMemoryPressure: () => string }, 'currentMemoryPressure').mockReturnValue(pressure);
      await expect(manager.spawnSession({ name: `pressure-${pressure}`, prompt: 'p' })).rejects.toThrow();
    });

    it('counts concurrent automatic starts toward the three-times limit', async () => {
      config.maxSessions = 1;
      await manager.spawnSession({ name: 'concurrent-base', prompt: 'p' });
      manager.setAdmissionGate(() => ({ allowed: true }), null, () => ({ allowed: true }));
      const results = await Promise.allSettled([
        manager.spawnSession({ name: 'concurrent-a', prompt: 'p' }),
        manager.spawnSession({ name: 'concurrent-b', prompt: 'p' }),
        manager.spawnSession({ name: 'concurrent-c', prompt: 'p' }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
    });

    it('refuses an ordinary automatic start when the load decision is unknown, stale, failing or a dry-run would-refusal', async () => {
      config.maxSessions = 1;
      await manager.spawnSession({ name: 'counted', prompt: 'p' });
      for (const [i, decision] of [
        null,
        { allowed: false, reason: 'overloaded' as const },
        { allowed: true, wouldRefuse: true },
      ].entries()) {
        manager.setAdmissionGate(() => ({ allowed: true }), null, () => {
          if (decision === null) throw new Error('load check failed');
          return decision;
        });
        await expect(manager.spawnSession({ name: `automatic-${i}`, prompt: 'p' })).rejects.toThrow();
      }
    });
  });

  describe('killSession', () => {
    it('kills a session and updates state', async () => {
      const session = await manager.spawnSession({
        name: 'to-kill',
        prompt: 'temporary',
      });

      const result = manager.killSession(session.id);
      expect(result).toBe(true);

      const saved = state.getSession(session.id);
      expect(saved!.status).toBe('killed');
      expect(saved!.endedAt).toBeTruthy();
    });

    it('returns false for non-existent session ID', () => {
      const result = manager.killSession('nonexistent-uuid');
      expect(result).toBe(false);
    });

    it('emits beforeSessionKill before killing tmux session', async () => {
      const session = await manager.spawnSession({
        name: 'resume-test',
        prompt: 'test session for resume',
      });

      const events: string[] = [];
      manager.on('beforeSessionKill', (s: { name: string }) => {
        events.push(`beforeKill:${s.name}`);
      });

      manager.killSession(session.id);

      // Event should have fired with the session info
      expect(events).toEqual(['beforeKill:resume-test']);

      // Session should still be marked as killed after
      const saved = state.getSession(session.id);
      expect(saved!.status).toBe('killed');
    });

    it('does not emit beforeSessionKill for non-existent sessions', () => {
      const events: string[] = [];
      manager.on('beforeSessionKill', () => {
        events.push('fired');
      });

      manager.killSession('nonexistent-uuid');
      expect(events).toEqual([]);
    });

    it('throws when killing a protected session', () => {
      // Manually create a session with a protected tmux name
      const session = {
        id: 'protected-id',
        name: 'server',
        status: 'running' as const,
        tmuxSession: 'my-project-server', // in protectedSessions
        startedAt: new Date().toISOString(),
      };
      state.saveSession(session);

      expect(() => manager.killSession('protected-id')).toThrow('Cannot kill protected session');
    });
  });

  describe('reapCompletedSessions', () => {
    it('reaps sessions whose tmux process has died', async () => {
      const session = await manager.spawnSession({
        name: 'will-die',
        prompt: 'ephemeral',
      });

      // Simulate tmux session dying
      mockTmuxSessions.delete(session.tmuxSession);

      const reaped = manager.reapCompletedSessions();
      expect(reaped).toContain(session.id);

      const saved = state.getSession(session.id);
      expect(saved!.status).toBe('completed');
      expect(saved!.endedAt).toBeTruthy();
    });

    it('skips protected sessions even if they appear dead', () => {
      // Manually create a "running" protected session
      const session = {
        id: 'protected-id',
        name: 'server',
        status: 'running' as const,
        tmuxSession: 'my-project-server',
        startedAt: new Date().toISOString(),
      };
      state.saveSession(session);

      const reaped = manager.reapCompletedSessions();
      expect(reaped).not.toContain('protected-id');

      // Should still be "running"
      const saved = state.getSession('protected-id');
      expect(saved!.status).toBe('running');
    });

    it('returns empty array when no sessions to reap', () => {
      const reaped = manager.reapCompletedSessions();
      expect(reaped).toEqual([]);
    });
  });

  describe('spawnInteractiveSession', () => {
    it('creates session with custom name', async () => {
      const tmuxSession = await manager.spawnInteractiveSession(undefined, 'my-chat');

      expect(tmuxSession).toContain('my-chat');
    });

    it('reuses existing session if tmux session exists', async () => {
      // First spawn
      const first = await manager.spawnInteractiveSession(undefined, 'reuse-me');

      // Second spawn with same name should reuse
      const second = await manager.spawnInteractiveSession(undefined, 'reuse-me');

      expect(second).toBe(first);
    });

    describe('a topic that got another name', () => {
      const LONG = 'the-tide-tables-of-the-northern-harbour-and-the-islands';
      const other = (status: string) => ({ telegramTopicId: 7704, status });
      // The session name in the topic registry, the topic's name there, the name asked for at the start, the name the
      // session comes back under, and a session record of another topic that has the registered name.
      it.each<[string, string, string, string, string, { telegramTopicId: number; status: string }?]>([
        ['its session keeps the name', 'tide-tables', 'Helper: Tides', 'Helper: Tides', 'tide-tables'],
        ['a name longer than a new one may be stays whole', LONG, 'Helper: Tides', 'Helper: Tides', LONG],
        ['not when a live session of another topic has the name', 'tide-tables', 'Helper: Tides', 'Helper: Tides', 'helper-tides', other('running')],
        ['not when an ended session of another topic had it', 'tide-tables', 'Helper: Tides', 'Helper: Tides', 'helper-tides', other('completed')],
        ['a placeholder gives way to the proper name', 'topic-7703', 'Helper: Tides', 'Helper: Tides', 'helper-tides'],
        ['a session with a purpose of its own keeps its own name', 'tide-tables', 'Tide tables', 'setup-slack', 'setup-slack'],
        ['unchanged, with capitals and signs: as before', 'tide-tables', '🌊 Tide  Tables!', '🌊 Tide  Tables!', 'tide-tables'],
        ['unchanged, with a long name: as before', LONG.slice(0, 40), LONG, LONG, LONG.slice(0, 40)],
      ])('%s', async (_what, had, topicName, asked, comesBackAs, holder) => {
        const base = path.basename(tmpDir); const registry = path.join(stateDir, 'topic-session-registry.json');
        fs.writeFileSync(registry, JSON.stringify({ topicToSession: { 7703: `${base}-${had}` }, topicToName: { 7703: topicName } }));
        manager.setInputGuard({} as never, registry);
        if (holder) {
          state.saveSession({ id: 'other', name: 'other', tmuxSession: `${base}-${had}`, startedAt: new Date().toISOString(), ...holder } as never);
          if (holder.status === 'running') mockTmuxSessions.add(`${base}-${had}`);
        }
        expect(await manager.spawnInteractiveSession(undefined, asked, { telegramTopicId: 7703 })).toBe(`${base}-${comesBackAs}`);
      });
    });

    it('throws when protected session name is used', async () => {
      // The tmux session name includes the project dir basename
      const projectBase = path.basename(tmpDir);
      // Override protectedSessions to match what we'll generate
      config.protectedSessions = [`${projectBase}-server`];
      manager = new SessionManager(config, state);

      await expect(
        manager.spawnInteractiveSession(undefined, 'server')
      ).rejects.toThrow('Cannot interact with protected session');
    });

    it('allows interactive session in reserved slot when job slots are full', async () => {
      // Fill up all regular slots (maxSessions: 3)
      await manager.spawnSession({ name: 'job-1', prompt: 'p1' });
      await manager.spawnSession({ name: 'job-2', prompt: 'p2' });
      await manager.spawnSession({ name: 'job-3', prompt: 'p3' });

      // Interactive session should succeed — user sessions bypass maxSessions (up to 3x limit)
      // spawnInteractiveSession returns the tmux session name string
      const tmuxName = await manager.spawnInteractiveSession(undefined, 'chat');
      expect(tmuxName).toBeDefined();
      expect(tmuxName).toContain('chat');
    });

    it('records runner creation separately from count refusal and a later admission failure', async () => {
      const report = new ResourceAdmissionShadowReport('test-host', () => ({ nowMs: 0, maxSampleAgeMs: 0 }));
      manager.setShadowAdmissionReport(report);

      await manager.spawnSession({ name: 'shadow-normal', prompt: 'test' });
      await manager.spawnInteractiveSession(undefined, 'shadow-interactive');
      await manager.spawnSession({ name: 'shadow-cap-fill', prompt: 'test' });
      await expect(manager.spawnSession({ name: 'shadow-refused', prompt: 'test' })).rejects.toThrow();

      manager.setAdmissionGate(() => ({ allowed: false, reason: 'overloaded' }));
      await expect(manager.spawnInteractiveSession(undefined, 'shadow-overload')).rejects.toThrow();

      expect(report.snapshot().recent.map(({ path, countRefused, launchOutcome }) => ({
        path, countRefused, launchOutcome,
      }))).toEqual([
        { path: 'normal', countRefused: false, launchOutcome: 'runner-created' },
        { path: 'interactive', countRefused: false, launchOutcome: 'runner-created' },
        { path: 'normal', countRefused: false, launchOutcome: 'runner-created' },
        { path: 'normal', countRefused: true, launchOutcome: 'not-applicable' },
        { path: 'interactive', countRefused: false, launchOutcome: 'unresolved' },
      ]);
    });

    it('keeps both count policies binding when shadow observation throws', async () => {
      const observer = vi.fn((_observation: { path: string; count: number; limit: number; countRefused: boolean }) => {
        throw new Error('observer unavailable');
      });
      manager.setShadowAdmissionObserver(observer);
      for (let i = 0; i < 3; i++) {
        await manager.spawnSession({ name: `shadow-job-${i}`, prompt: 'test' });
      }
      await expect(manager.spawnSession({ name: 'shadow-job-overflow', prompt: 'test' })).rejects.toThrow();
      expect(observer).toHaveBeenLastCalledWith({ path: 'normal', count: 3, limit: 3, countRefused: true });

      for (let i = 0; i < 6; i++) {
        await manager.spawnInteractiveSession(undefined, `shadow-chat-${i}`);
      }
      await expect(manager.spawnInteractiveSession(undefined, 'shadow-chat-overflow')).rejects.toThrow('Absolute session limit');
      expect(observer).toHaveBeenLastCalledWith({ path: 'interactive', count: 9, limit: 9, countRefused: true });
      expect(manager.getShadowAdmissionObserverFailures()).toBe(11);
    });

    it('blocks interactive session when absolute limit is reached', async () => {
      // Fill up to absolute limit (maxSessions * 3 = 9)
      // 3 job sessions
      await manager.spawnSession({ name: 'job-1', prompt: 'p1' });
      await manager.spawnSession({ name: 'job-2', prompt: 'p2' });
      await manager.spawnSession({ name: 'job-3', prompt: 'p3' });

      // 6 interactive sessions (user sessions bypass maxSessions, up to 3x limit)
      for (let i = 1; i <= 6; i++) {
        await manager.spawnInteractiveSession(undefined, `chat-${i}`);
      }

      // 10th session should be blocked (9 = maxSessions * 3)
      await expect(
        manager.spawnInteractiveSession(undefined, 'chat-overflow')
      ).rejects.toThrow('Absolute session limit');
    });
  });

  describe('monitoring', () => {
    it('emits sessionComplete when session tmux process dies', async () => {
      const session = await manager.spawnSession({
        name: 'monitored',
        prompt: 'watch me',
      });

      // Backdate startedAt to bypass the 15s grace period in monitorTick
      session.startedAt = new Date(Date.now() - 30_000).toISOString();
      state.saveSession(session);

      // Set up event listener
      const completed = new Promise<string>((resolve) => {
        manager.on('sessionComplete', (s) => resolve(s.id));
      });

      // Kill the tmux session
      mockTmuxSessions.delete(session.tmuxSession);

      // Start monitoring with fast interval
      manager.startMonitoring(50);

      // Wait for completion event
      const completedId = await Promise.race([
        completed,
        new Promise<string>((_, reject) =>
          setTimeout(() => reject(new Error('timeout')), 5000)
        ),
      ]);

      expect(completedId).toBe(session.id);

      // Verify state updated
      const saved = state.getSession(session.id);
      expect(saved!.status).toBe('completed');
    });

    it('startMonitoring is idempotent', () => {
      manager.startMonitoring(1000);
      manager.startMonitoring(1000); // second call should be no-op
      manager.stopMonitoring();
    });

    it('stopMonitoring clears the interval', () => {
      manager.startMonitoring(1000);
      manager.stopMonitoring();
      // No error, no hanging interval
    });
  });

  describe('setClaudeSessionId (conversation-UUID bridge)', () => {
    // REGRESSION (2026-06-06 echo-api-errors incident): the bridge was
    // write-once, so a respawn/--resume rotating the conversation UUID left
    // the record pointing at a dead transcript forever — sentinel jsonl-growth
    // recovery verification could never succeed and falsely escalated healthy
    // sessions. The bridge must be last-writer-wins.
    it('first-set populates, rotation updates, identical/empty ids no-op', async () => {
      const session = await manager.spawnSession({ name: 'bridge-test', prompt: 'p' });

      // First-set (unchanged behavior)
      manager.setClaudeSessionId(session.id, 'first-uuid');
      expect(state.getSession(session.id)?.claudeSessionId).toBe('first-uuid');

      // Rotation (the fix): respawn/--resume rotates the conversation UUID
      manager.setClaudeSessionId(session.id, 'second-uuid');
      expect(state.getSession(session.id)?.claudeSessionId).toBe('second-uuid');

      // Identical id: no-op (idempotent)
      manager.setClaudeSessionId(session.id, 'second-uuid');
      expect(state.getSession(session.id)?.claudeSessionId).toBe('second-uuid');

      // Empty id: ignored, never clears the stored value
      manager.setClaudeSessionId(session.id, '');
      expect(state.getSession(session.id)?.claudeSessionId).toBe('second-uuid');
    });

    it('unknown instar session id is a safe no-op', () => {
      expect(() => manager.setClaudeSessionId('no-such-id', 'some-uuid')).not.toThrow();
    });
  });
});

/**
 * isTranscriptRecentlyActive — the age-kill transcript blind-spot fix (2026-06-13).
 *
 * A session doing MCP/tool work (e.g. driving Playwright) runs that work OUT of
 * the tmux process tree and, between tool calls, shows an idle-looking prompt
 * with no non-baseline child process — so the pane+procs activity check read it
 * as idle and the age-kill terminal-reaped it mid-work. The framework JSONL grows
 * on every turn/tool event, so a recently-modified transcript proves liveness.
 *
 * The method resolves the REAL per-framework transcript path (it does not take a
 * home/root override — that override exists only for the resolver's own tests),
 * so this test supplies a temporary session config home and writes the
 * fixture at the same resolved path production reads, then removes it after.
 */
describe('SessionManager.isTranscriptRecentlyActive', () => {
  const SESSION_UUID = 'eeeeeeee-1111-4000-8000-aaaaaaaaaaaa';
  let tmpDir: string;
  let sm: SessionManager;
  let writtenPath: string | null;

  const session = (over: Partial<Session> = {}): Session => ({
    id: 'sess-1',
    name: 'work',
    tmuxSession: 'work',
    claudeSessionId: SESSION_UUID,
    framework: 'claude-code',
    cwd: tmpDir,
    status: 'running',
    startedAt: new Date().toISOString(),
    ...over,
  } as Session);

  const writeTranscript = (mtimeMsAgo: number): void => {
    // Resolve exactly as the production method does (default home) so the file
    // we write is the file it reads.
    const p = resolveFrameworkTranscriptPath({
      framework: 'claude-code',
      sessionId: SESSION_UUID,
      projectDir: tmpDir,
      configHome: tmpDir,
    });
    expect(p).not.toBe('');
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, '{"type":"assistant"}\n');
    const whenSec = (Date.now() - mtimeMsAgo) / 1000;
    fs.utimesSync(p, whenSec, whenSec);
    writtenPath = p;
  };

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-transcript-active-'));
    const stateDir = path.join(tmpDir, 'state');
    fs.mkdirSync(stateDir, { recursive: true });
    const config: SessionManagerConfig = {
      tmuxPath: '/usr/bin/tmux',
      claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir,
      maxSessions: 3,
      protectedSessions: [],
      completionPatterns: [],
      framework: 'claude-code',
    };
    sm = new SessionManager(config, new StateManager(stateDir));
    vi.spyOn(sm, 'configHomeForSession').mockReturnValue(tmpDir);
    writtenPath = null;
    mockTmuxSessions.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    // Remove the fixture transcript + its unique encoded parent dir.
    const op = 'tests/unit/session-manager-behavioral.test.ts: isTranscriptRecentlyActive fixture cleanup';
    try {
      if (writtenPath) {
        SafeFsExecutor.safeRmSync(writtenPath, { force: true, operation: op });
        SafeFsExecutor.safeRmSync(path.dirname(writtenPath), { recursive: true, force: true, operation: op });
      }
    } catch { /* ignore */ }
    try { SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: op }); } catch { /* ignore */ }
  });

  it('returns true when the transcript was modified within the window (MCP work is live)', () => {
    writeTranscript(10_000); // 10s ago
    expect(sm.isTranscriptRecentlyActive(session(), 120_000)).toBe(true);
  });

  it('returns false when the transcript is older than the window (genuinely idle)', () => {
    writeTranscript(10 * 60_000); // 10 min ago
    expect(sm.isTranscriptRecentlyActive(session(), 120_000)).toBe(false);
  });

  it('tells when a session with a login folder of its own last wrote to its record', () => {
    writeTranscript(10 * 60_000);
    expect(sm.transcriptMtimeMs(session())).toBe(fs.statSync(writtenPath!).mtimeMs);
  });

  it('returns false with no claudeSessionId (unresolvable ⇒ not activity evidence)', () => {
    writeTranscript(1_000);
    expect(sm.isTranscriptRecentlyActive(session({ claudeSessionId: undefined }), 120_000)).toBe(false);
  });

  it('returns false when the transcript file is absent (no false-positive)', () => {
    // No writeTranscript() — the resolved path has no file ⇒ stat throws ⇒ false.
    expect(sm.isTranscriptRecentlyActive(session(), 120_000)).toBe(false);
  });

  it('safe-degrades for a non-claude framework whose transcript is unresolvable', () => {
    // codex-cli globs ~/.codex/sessions/<date>/...-<uuid>.jsonl; a never-seen UUID
    // resolves to '' (or no file) ⇒ false. The age gate then falls back to today's
    // pane/procs verdict — no regression. (Integration-reviewer finding: cross-framework
    // coverage; same safe-degradation path pi-cli takes via the resolver's default case.)
    expect(sm.isTranscriptRecentlyActive(session({ framework: 'codex-cli' }), 120_000)).toBe(false);
    expect(sm.isTranscriptRecentlyActive(session({ framework: 'pi-cli' }), 120_000)).toBe(false);
  });
});
