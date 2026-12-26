/**
 * A Codex session is seen working through the rollout in its LIVE account home.
 *
 * 25 Dec 2026: running Codex sessions wrote under an account home, while the
 * age gate and the idle clock looked only in ~/.codex: always "not active", and every
 * such search opened every day folder. Real folders and the real lookup here; only the
 * terminal program is answered in-process.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const tmux = vi.hoisted(() => ({ live: new Set<string>(), codexHome: '', homeReads: 0 }));

vi.mock('node:child_process', () => {
  const target = (args: string[]) => (args[args.indexOf('-t') + 1] ?? '').replace(/^=/, '').replace(/:$/, '');
  const handle = (args?: string[]): string => {
    if (!args) return '';
    if (args[0] === 'has-session') {
      if (!tmux.live.has(target(args))) throw new Error('no session');
      return '';
    }
    if (args[0] === 'kill-session') { tmux.live.delete(target(args)); return ''; }
    if (args[0] === 'capture-pane') return 'shift+tab to cycle\n'; // idle at the prompt
    if (args[0] === 'display-message') return 'node||node';
    if (args[0] === 'show-environment' && args[3] === 'CODEX_HOME') {
      tmux.homeReads++;
      return tmux.codexHome ? `CODEX_HOME=${tmux.codexHome}\n` : '-CODEX_HOME\n';
    }
    return ''; // no pane process, so no child process counts as work
  };
  // Plain functions: restoring all mocks after a case would empty a vi.fn, and the next case would wait for ever.
  return {
    execFileSync: (_cmd: string, args?: string[]) => handle(args),
    execFile: (_cmd: string, args: string[], opts: unknown, cb?: (e: Error | null, r: { stdout: string }) => void) => {
      const done = typeof opts === 'function' ? opts as typeof cb : cb;
      try { done?.(null, { stdout: handle(args) }); } catch (e) { done?.(e as Error, { stdout: '' }); }
    },
  };
});

import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { pendingRolloutLookup, resetRolloutLookupState, rolloutLookupStats } from '../../src/providers/adapters/openai-codex/observability/sessionPaths.js';
import type { Session } from '../../src/core/types.js';

/** A thread id like Codex makes them: its first digits are the time it was made. */
function threadId(tail: string): string {
  const hex = Date.now().toString(16).padStart(12, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8)}-7abc-8def-${tail.padStart(12, '0')}`;
}

function writeRollout(codexHome: string, id: string, ageMs = 0): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, '0');
  const day = path.join(codexHome, 'sessions', String(now.getFullYear()), two(now.getMonth() + 1), two(now.getDate()));
  fs.mkdirSync(day, { recursive: true });
  const file = path.join(day, `rollout-${now.toISOString().slice(0, 19).replace(/:/g, '-')}-${id}.jsonl`);
  fs.writeFileSync(file, '{"type":"event_msg"}\n');
  const at = new Date(Date.now() - ageMs);
  fs.utimesSync(file, at, at);
  return file;
}

describe('SessionManager — a Codex session in an account home', () => {
  let dir: string;
  let accountHome: string;
  let state: StateManager;
  let manager: SessionManager;
  let tick: () => Promise<void>;
  const id = threadId('1');

  const session = (over: Partial<Session> = {}): Session => ({
    id: 'codex-1', name: 'codex-1', status: 'running', tmuxSession: 'proj-codex-1', framework: 'codex-cli', claudeSessionId: id,
    startedAt: new Date(Date.now() - 10 * 60 * 60_000).toISOString(), maxDurationMinutes: 60, cwd: dir, ...over,
  } as Session);

  /** One whole monitoring round over a session far past its age limit, idle at the prompt. */
  async function roundPastAgeLimit(): Promise<string | undefined> {
    const s = session();
    state.saveSession(s);
    tmux.live.add(s.tmuxSession);
    await tick();
    return state.getSession(s.id)?.status;
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-codex-home-'));
    accountHome = path.join(dir, 'account-home');
    fs.mkdirSync(path.join(accountHome, 'sessions'), { recursive: true });
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
    tmux.live.clear();
    tmux.codexHome = accountHome;
    tmux.homeReads = 0;
    resetRolloutLookupState();
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    state = new StateManager(path.join(dir, 'state'));
    manager = new SessionManager({
      tmuxPath: '/usr/bin/tmux', claudePath: '/usr/local/bin/claude', projectName: 'proj', projectDir: dir,
      maxSessions: 5, protectedSessions: [], completionPatterns: [],
      idlePromptKillMinutes: 100_000, // only the age gate can close here
    }, state, { bindMaintenanceTickForTesting: (t) => { tick = t; } });
  });

  afterEach(async () => {
    manager.stopMonitoring();
    for (const home of [accountHome, path.join(dir, '.codex')]) await pendingRolloutLookup(id, home);
    vi.restoreAllMocks();
    resetRolloutLookupState();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/session-manager-codex-account-home.test.ts' });
  });

  it('keeps a session past its age limit while its rollout in the account home grows', async () => {
    writeRollout(accountHome, id);
    expect(await roundPastAgeLimit()).toBe('running');
    expect(tmux.live.has('proj-codex-1')).toBe(true);
  });

  it('still closes a session past its age limit when its rollout has gone quiet', async () => {
    writeRollout(accountHome, id, 30 * 60_000);
    expect(await roundPastAgeLimit()).toBe('killed');
    expect(tmux.live.has('proj-codex-1')).toBe(false);
  });

  it('gives the idle clock the real time of the last write', () => {
    const file = writeRollout(accountHome, id, 5 * 60_000);
    expect(manager.transcriptMtimeMs(session())).toBe(fs.statSync(file).mtimeMs);
  });

  it('answers "no evidence" for a missing rollout: no other home is searched and no folder is opened twice', () => {
    writeRollout(accountHome, threadId('2'));
    writeRollout(path.join(dir, '.codex'), id); // another account's home must not answer
    expect(manager.isTranscriptRecentlyActive(session(), 120_000)).toBe(false);
    const first = rolloutLookupStats();
    expect(first.hintedPartitionReads).toBeGreaterThan(0);
    expect(manager.isTranscriptRecentlyActive(session(), 120_000)).toBe(false);
    const second = rolloutLookupStats();
    expect(second.hintedPartitionReads + second.syncDirectoryReads).toBe(first.hintedPartitionReads + first.syncDirectoryReads);
  });

  it('still finds the rollout in the normal home when the session has no account home', () => {
    tmux.codexHome = '';
    writeRollout(path.join(dir, '.codex'), id);
    expect(manager.isTranscriptRecentlyActive(session(), 120_000)).toBe(true);
  });

  it('asks nothing for a session without a saved conversation id', () => {
    const s = session({ claudeSessionId: undefined });
    expect(manager.isTranscriptRecentlyActive(s, 120_000)).toBe(false);
    expect(manager.transcriptMtimeMs(s)).toBeNull();
    expect(tmux.homeReads).toBe(0);
  });
});
