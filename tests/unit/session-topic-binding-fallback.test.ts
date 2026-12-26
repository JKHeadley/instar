import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { ReapGuard, type ReapGuardDeps } from '../../src/core/ReapGuard.js';
import type { Session } from '../../src/core/types.js';
import { resolveTopicFromSessionRecord } from '../../src/monitoring/localTopicSessions.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { structuralLongWorkActive } from '../../src/core/AutonomousSessions.js';

const mockTmuxSessions = new Set<string>();
const mockOutput = new Map<string, string>();
vi.mock('node:child_process', () => ({
  execFileSync: vi.fn().mockImplementation((_cmd: string, args?: string[]) => {
    if (!args) return '';
    if (args[0] === 'has-session') {
      const target = args[2]?.replace(/^=/, '').replace(/:$/, '');
      if (!mockTmuxSessions.has(target)) throw new Error('missing session');
    } else if (args[0] === 'new-session') {
      const index = args.indexOf('-s');
      if (index >= 0) mockTmuxSessions.add(args[index + 1]);
    } else if (args[0] === 'kill-session') {
      mockTmuxSessions.delete(args[2]?.replace(/^=/, '').replace(/:$/, ''));
    } else if (args[0] === 'capture-pane') {
      return mockOutput.get(args[args.indexOf('-t') + 1]?.replace(/^=/, '').replace(/:$/, '')) ?? '';
    } else if (args[0] === 'display-message') return 'claude||claude';
    return '';
  }),
  execFile: vi.fn().mockImplementation((_cmd: string, args: string[], _opts: unknown, cb?: (err: Error | null, result: { stdout: string }) => void) => {
    if (typeof _opts === 'function') cb = _opts as never;
    if (args[0] === 'has-session' && !mockTmuxSessions.has(args[2]?.replace(/^=/, '').replace(/:$/, ''))) cb?.(new Error('missing'), { stdout: '' });
    else if (args[0] === 'kill-session') { mockTmuxSessions.delete(args[2]?.replace(/^=/, '').replace(/:$/, '')); cb?.(null, { stdout: '' }); }
    else cb?.(null, { stdout: 'claude||claude' });
  }),
}));

function session(over: Partial<Session> = {}): Session {
  return {
    id: 's1', name: 'agent', tmuxSession: 'agent-session', status: 'running',
    startedAt: new Date(Date.now() - 60 * 60_000).toISOString(), ...over,
  } as Session;
}

function clearDeps(over: Partial<ReapGuardDeps> = {}): ReapGuardDeps {
  return {
    protectedSessions: () => [], isStandingSession: () => false, isRecoveryActive: () => false,
    hasPendingInjection: () => false, isRelayLeaseActive: () => false, topicBinding: () => null,
    recentUserMessage: () => false, activeCommitmentForTopic: () => false,
    activeSubagentCount: () => 0, buildOrAutonomousActive: () => false,
    hasActiveProcesses: () => false, mainProcessActive: () => false, ...over,
  };
}

describe('local topic binding fallback', () => {
  let manager: SessionManager;
  let state: StateManager;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-topic-fallback-'));
    state = new StateManager(path.join(tmpDir, 'state'));
    manager = new SessionManager({
      projectName: 'test', tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude',
      projectDir: tmpDir, maxSessions: 2, protectedSessions: [], completionPatterns: [],
      idlePromptKillMinutes: 1, idlePromptKillMinutesBoundToTopic: 60,
    }, state);
    mockTmuxSessions.clear();
    mockOutput.clear();
  });

  afterEach(() => {
    manager.stopMonitoring();
    SafeFsExecutor.safeRmSync(tmpDir, { recursive: true, force: true, operation: 'tests/unit/session-topic-binding-fallback.test.ts' });
  });

  it('takes the conversation number an interactive session carries itself', () => {
    expect(resolveTopicFromSessionRecord({ telegramTopicId: 7 })).toBe(7);
  });

  it('does not use a job record number as a conversation binding', () => {
    expect(resolveTopicFromSessionRecord({ telegramTopicId: 7, jobSlug: 'nightly' })).toBeNull();
    expect(resolveTopicFromSessionRecord({})).toBeNull();
  });

  it('shows the harm and repair with the real structural-long-work check', () => {
    const runDir = path.join(tmpDir, 'autonomous');
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(runDir, '42.local.md'), `---\nactive: true\nreport_topic: 42\nstarted_at: "${new Date(Date.now() - 60 * 60_000).toISOString()}"\nduration_seconds: 14400\ngoal_mode: "native"\n---\n`);
    const record = { telegramTopicId: 42 };
    const productionActive = (topicId: number | null) => structuralLongWorkActive(tmpDir, topicId);
    const unchanged = new ReapGuard(clearDeps({
      topicBinding: () => null,
      buildOrAutonomousActive: productionActive,
    }));
    expect(unchanged.blockedReason(session())).toBeNull();
    const guard = new ReapGuard(clearDeps({
      topicBinding: () => resolveTopicFromSessionRecord(record),
      buildOrAutonomousActive: productionActive,
    }));
    expect(guard.blockedReason(session())?.reason).toBe('structural-long-work');
  });

  it('closes an expired run when the active-run check is false', () => {
    const runDir = path.join(tmpDir, 'autonomous');
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(path.join(runDir, '42.local.md'), `---\nactive: true\nreport_topic: 42\nstarted_at: "${new Date(Date.now() - 2 * 60 * 60_000).toISOString()}"\nduration_seconds: 60\ngoal_mode: "native"\n---\n`);
    const record = { telegramTopicId: 42 };
    const guard = new ReapGuard(clearDeps({
      topicBinding: () => resolveTopicFromSessionRecord(record),
      buildOrAutonomousActive: (topicId) => structuralLongWorkActive(tmpDir, topicId),
    }));
    expect(guard.blockedReason(session())).toBeNull();
  });

  /** One session that has been at its prompt for five minutes; without a conversation the limit is one minute. */
  async function idleFiveMinutes() {
    const live = await manager.spawnSession({ name: 'live-run', prompt: 'p' });
    live.startedAt = new Date(Date.now() - 60 * 60_000).toISOString();
    state.saveSession(live);
    // The launch command goes through a private file, so the fake terminal never sees it start.
    mockTmuxSessions.add(live.tmuxSession);
    mockOutput.set(live.tmuxSession, 'shift+tab to cycle\n');
    (manager as unknown as { idlePromptSince: Map<string, number> }).idlePromptSince.set(live.id, Date.now() - 5 * 60_000);
    return live;
  }

  it('the real idle monitor closes the session when no conversation is found', async () => {
    const live = await idleFiveMinutes();
    manager.setTopicBindingChecker(() => null);
    expect(mockTmuxSessions.has(live.tmuxSession)).toBe(true);
    manager.startMonitoring(50);
    await vi.waitFor(() => expect(mockTmuxSessions.has(live.tmuxSession)).toBe(false), { timeout: 5000 });
  });

  it('the real idle monitor keeps the same session when its record carries the number', async () => {
    const live = await idleFiveMinutes();
    state.saveSession({ ...live, telegramTopicId: 42 });
    const binding = vi.fn((name: string) => resolveTopicFromSessionRecord(state.findSessionByTmux(name)));
    manager.setTopicBindingChecker(binding);
    manager.startMonitoring(50);
    // The monitor asks once in each pass, right before it decides: the fourth answer follows three finished decisions.
    await vi.waitFor(() => expect(binding.mock.results.filter((r) => r.value === 42).length).toBeGreaterThanOrEqual(4), { timeout: 5000 });
    expect(mockTmuxSessions.has(live.tmuxSession)).toBe(true);
  });

  it('server.ts asks the record at both places, after every adapter', () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), 'src/commands/server.ts'), 'utf8');
    const block = (start: string, end: string) => {
      const from = source.indexOf(start);
      expect(from).toBeGreaterThan(-1);
      return source.slice(from, source.indexOf(end, from));
    };
    const call = 'return resolveTopicFromSessionRecord(state.findSessionByTmux(tmuxSession));';
    const idle = block('sessionManager.setTopicBindingChecker(', '\n    });');
    expect(idle.indexOf(call)).toBeGreaterThan(idle.indexOf('if (imessageAdapter)'));
    expect(idle.indexOf('if (imessageAdapter)')).toBeGreaterThan(-1);
    const guard = block('const _resolveTopic = (tmuxSession: string)', '\n    };');
    expect(guard.indexOf(call)).toBeGreaterThan(guard.indexOf('telegram?.getTopicForSession(tmuxSession)'));
  });
});
