/**
 * Regression: an instance kills only what it can prove it started.
 *
 * 2026-09-29/30 (Mac Studio): six `claude -p` builders died with exit 137 while
 * integration tests were starting real SessionManagers in throwaway agent homes,
 * and `instar-test-*-job-fast-test-*` tmux sessions leaked from those runs. This
 * pins the ownership contract against the real tmux server, both sides of each
 * decision:
 *   - the orphan pass REAPS a session this instance spawned (proven by the
 *     INSTAR_SESSION_ID in its tmux env) while a foreign `claude`-shaped
 *     process survives — including one in a session that REUSES a name this
 *     instance once recorded;
 *   - `createTempProject().cleanup()` removes the instance's own sessions and
 *     nothing else;
 *   - a triage spawn replaces its own session under the name, never a foreign one;
 *   - PipeSessionSpawner kills its own recorded session, but not a replacement
 *     session under the same name, not a stale pid, never a process on the
 *     strength of a retained dead pane's pid, and it refuses to spawn over
 *     a pre-existing foreign `pipe-<threadId>` session.
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionManager } from '../../src/core/SessionManager.js';
import { OrphanProcessReaper } from '../../src/monitoring/OrphanProcessReaper.js';
import { PipeSessionSpawner } from '../../src/threadline/PipeSessionSpawner.js';
import { detectTmuxPath } from '../../src/core/Config.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { processStartMs } from '../../src/core/processIdentity.js';
import { createTempProject, waitFor } from '../helpers/setup.js';
import type { TempProject } from '../helpers/setup.js';
import type { InstarConfig, Session } from '../../src/core/types.js';
import { usePrivateTmuxServer } from '../helpers/privateTmuxServer.js';

const tmuxPath = detectTmuxPath();
usePrivateTmuxServer(tmuxPath, 'tests/integration/foreign-process-survives-test-instance.test.ts');
const describeMaybe = tmuxPath ? describe : describe.skip;

function tmux(...args: string[]): string {
  return execFileSync(tmuxPath!, args, { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Running and not a zombie — a killed child of this worker stays a zombie
 *  (and answers kill(pid, 0)) until reaped, so read the process state. */
function alive(pid: number): boolean {
  try {
    const stat = execFileSync('ps', ['-p', String(pid), '-o', 'stat='], { encoding: 'utf-8' }).trim();
    return stat !== '' && !stat.startsWith('Z');
  } catch { return false; }
}

function sessionExists(name: string): boolean {
  try { tmux('has-session', '-t', `=${name}`); return true; } catch { return false; }
}

/** Start a detached session; return its tmux session id and pane pid. */
function newSession(name: string, command: string): { tmuxId: string; pid: number } {
  const [tmuxId, pid] = tmux('new-session', '-d', '-P', '-F', '#{session_id} #{pane_pid}', '-s', name, command).trim().split(' ');
  return { tmuxId, pid: parseInt(pid, 10) };
}

describeMaybe('an instance kills only what it can prove it started', () => {
  let scratch: string;
  let fakeClaude: string;
  /** Exact names of every session this file creates by hand — killed in afterAll. */
  const handMade: string[] = [];
  /** Detached children this file started, with their start time (pid reuse guard). */
  const detachedPids: Array<{ pid: number; start: number | null }> = [];

  beforeAll(() => {
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'foreign-claude-'));
    // A `claude`-shaped long-running process: the reaper's process scan matches it.
    fakeClaude = path.join(scratch, 'claude');
    fs.writeFileSync(fakeClaude, '#!/bin/bash\nexec -a claude sleep 600\n', { mode: 0o755 });
  });

  afterAll(() => {
    for (const name of handMade) {
      try { tmux('kill-session', '-t', `=${name}`); } catch { /* @silent-fallback-ok — already gone */ }
    }
    for (const { pid, start } of detachedPids) {
      if (start !== null && alive(pid) && processStartMs(pid) === start) process.kill(pid, 'SIGKILL');
    }
    SafeFsExecutor.safeRmSync(scratch, { recursive: true, force: true, operation: 'tests/integration/foreign-process-survives-test-instance.test.ts' });
  });

  function foreignSession(name: string): number {
    handMade.push(name);
    const { pid } = newSession(name, `${fakeClaude} -p 'builder waiting on its test run'`);
    expect(alive(pid)).toBe(true);
    return pid;
  }

  function manager(project: TempProject, claudePath: string): SessionManager {
    return new SessionManager(
      {
        tmuxPath: tmuxPath!,
        claudePath,
        projectDir: project.dir,
        maxSessions: 3,
        protectedSessions: [],
        completionPatterns: ['Session ended'],
      },
      project.state,
    );
  }

  it('the orphan pass reaps its own orphaned session; foreign processes survive, even under a reused name', async () => {
    const project = createTempProject();
    const sm = manager(project, fakeClaude);
    const base = path.basename(project.dir);
    try {
      // Foreign #1: another agent's job session, unrelated name.
      const foreignPid = foreignSession(`${path.basename(scratch)}-job-build-${process.pid}`);
      // Foreign #2: a session under a name THIS instance once recorded
      // (a terminal record), created by someone else — no INSTAR_SESSION_ID.
      const reusedName = `${base}-job-old`;
      const reusedPid = foreignSession(reusedName);
      project.state.saveSession({
        id: 'oldrecord1', name: 'job-old', status: 'completed', tmuxSession: reusedName,
        startedAt: new Date(Date.now() - 3_600_000).toISOString(), endedAt: new Date().toISOString(),
      } as Session);

      // Own: a real spawn whose record then goes terminal while its pane lives on
      // — exactly the orphan the pass exists for.
      const own = await sm.spawnSession({ name: 'job-orphan', prompt: 'x', jobSlug: 'orphan' });
      await waitFor(() => sessionExists(own.tmuxSession), 5000);
      const ownPid = parseInt(tmux('list-panes', '-t', `=${own.tmuxSession}:`, '-F', '#{pane_pid}').trim(), 10);
      await waitFor(() => {
        try { return execFileSync('ps', ['-p', String(ownPid), '-o', 'command='], { encoding: 'utf-8' }).startsWith('claude'); } catch { return false; }
      }, 5000);
      const record = project.state.getSession(own.id)!;
      project.state.saveSession({ ...record, status: 'completed', endedAt: new Date().toISOString() });

      expect(sm.ownsLiveTmuxSession(own.tmuxSession)).toBe(true);
      expect(sm.ownsLiveTmuxSession(reusedName)).toBe(false);

      const reaper = new OrphanProcessReaper(
        { projectName: base, sessions: { tmuxPath: tmuxPath! } } as unknown as InstarConfig,
        sm,
        // -1: any age qualifies (the pass requires elapsed > max age; a fresh
        // process reads elapsed 0).
        { orphanMaxAgeMs: -1, autoKillOrphans: true, reportExternalProcesses: false },
      );
      const report = await reaper.scan();

      expect(report.orphans.map((p) => p.tmuxSession)).toEqual([own.tmuxSession]);
      expect(report.external.find((p) => p.tmuxSession === reusedName)?.reason).toMatch(/ownership unproven/);
      await waitFor(() => !alive(ownPid) && !sessionExists(own.tmuxSession), 8000);
      expect(alive(foreignPid)).toBe(true);
      expect(alive(reusedPid)).toBe(true);
      expect(sessionExists(reusedName)).toBe(true);
    } finally {
      sm.stopMonitoring();
      project.cleanup();
    }
  }, 40_000);

  it('the fixture cleanup removes its own sessions and nothing else', async () => {
    const project = createTempProject();
    const sm = manager(project, fakeClaude);
    const ownPrefix = `${path.basename(project.dir)}-`;
    let foreignPid = 0;
    try {
      foreignPid = foreignSession(`${path.basename(scratch)}-job-fast-test-${process.pid}`);
      const own = await sm.spawnSession({ name: 'job-fast-test', prompt: 'Quick test', jobSlug: 'fast-test' });
      expect(own.tmuxSession.startsWith(ownPrefix)).toBe(true);
      await waitFor(() => sessionExists(own.tmuxSession), 5000);
    } finally {
      sm.stopMonitoring();
      project.cleanup();
    }
    expect(alive(foreignPid)).toBe(true);
    const left = tmux('list-sessions', '-F', '#{session_name}').split('\n').filter((s) => s.startsWith(ownPrefix));
    expect(left).toEqual([]);
  }, 30_000);

  it('a triage spawn replaces its own session under the name, never a foreign one', async () => {
    const project = createTempProject();
    // A claudePath that is not a genuine claude binary makes triage stop right
    // after the occupied-name decision, before it would wait for a real CLI.
    const sm = manager(project, path.join(scratch, 'no-such-claude'));
    const base = path.basename(project.dir);
    try {
      const foreignName = `${base}-triage-foreign`;
      const foreignPid = foreignSession(foreignName);
      await expect(sm.spawnTriageSession('triage-foreign', { allowedTools: [], permissionMode: 'dontAsk' }))
        .rejects.toThrow(/not started by this agent/);
      expect(alive(foreignPid)).toBe(true);
      expect(sessionExists(foreignName)).toBe(true);

      // Own session under the triage name (spawned by this instance) — replaced.
      const smOwn = manager(project, fakeClaude);
      const own = await smOwn.spawnSession({ name: 'triage-own', prompt: 'x' });
      await waitFor(() => sessionExists(own.tmuxSession), 5000);
      expect(own.tmuxSession).toBe(`${base}-triage-own`);
      const err = await sm.spawnTriageSession('triage-own', { allowedTools: [], permissionMode: 'dontAsk' }).catch((e: Error) => e);
      expect(String(err)).not.toMatch(/not started by this agent/);
      expect(sessionExists(own.tmuxSession)).toBe(false);
      smOwn.stopMonitoring();
    } finally {
      sm.stopMonitoring();
      project.cleanup();
    }
  }, 30_000);

  describe('PipeSessionSpawner', () => {
    type Active = Map<string, { sessionName: string; threadId: string; pid: number; tmuxId?: string; tmuxNonce?: string; startedAt: number; timeoutTimer: ReturnType<typeof setTimeout> }>;
    const stamp = (tmuxId: string): string => {
      const nonce = crypto.randomBytes(16).toString('hex');
      tmux('set-option', '-t', tmuxId, '@instar_pipe_nonce', nonce);
      return nonce;
    };
    const record = (spawner: PipeSessionSpawner, sessionName: string, pid: number, tmuxId?: string, tmuxNonce?: string) => {
      (spawner as unknown as { activeSessions: Active }).activeSessions.set(sessionName, {
        sessionName, threadId: sessionName.slice('pipe-'.length), pid, tmuxId, tmuxNonce, startedAt: Date.now(),
        timeoutTimer: setTimeout(() => {}, 0),
      });
    };
    const spawnerIn = () => new PipeSessionSpawner({ stateDir: fs.mkdtempSync(path.join(scratch, 'pipe-')) });

    it('stamps a newly created session before tracking it', async () => {
      const stateDir = fs.mkdtempSync(path.join(scratch, 'pipe-spawn-'));
      fs.mkdirSync(path.join(stateDir, 'logs'));
      const spawner = new PipeSessionSpawner({ stateDir, binaryPath: fakeClaude });
      const threadId = `thread-stamp-${process.pid}`;
      const name = `pipe-${threadId}`;
      handMade.push(name);
      const result = await spawner.spawn({
        threadId, messageText: 'hi', fromFingerprint: 'abc', fromName: 'peer', trustLevel: 'trusted', iqsBand: 90,
      });
      expect(result.spawned).toBe(true);
      expect(tmux('show-options', '-qv', '-t', name, '@instar_pipe_nonce').trim()).toMatch(/^[a-f0-9]{32}$/);
      spawner.killAll();
      expect(sessionExists(name)).toBe(false);
    }, 15_000);

    it('kills its own recorded session (process group and tmux session)', async () => {
      const name = `pipe-own-${process.pid}`;
      handMade.push(name);
      const { tmuxId, pid } = newSession(name, 'sleep 600');
      const spawner = spawnerIn();
      record(spawner, name, pid, tmuxId, stamp(tmuxId));
      spawner.killAll();
      expect(sessionExists(name)).toBe(false);
      await waitFor(() => !alive(pid), 5000);
    });

    it('a retained dead pane (remain-on-exit): removes the owned session but signals no process', async () => {
      // tmux keeps reporting a dead pane's pid; by cleanup time the kernel may
      // have handed that pid to an unrelated process. Nothing may be signalled
      // on its strength — whatever now runs at that pid.
      const name = `pipe-deadpane-${process.pid}`;
      handMade.push(name);
      const { tmuxId, pid } = newSession(name, 'sleep 600');
      tmux('set-option', '-t', tmuxId, 'remain-on-exit', 'on');
      process.kill(pid, 'SIGKILL'); // the exact pane pid this test started
      await waitFor(() => tmux('list-panes', '-t', tmuxId, '-F', '#{pane_dead}').trim() === '1', 5000);
      // tmux 3.7c on M5 clears pane_pid for a retained dead pane; older tmux
      // keeps the stale pid. Either shape must not authorize a process signal.
      const deadPanePid = tmux('list-panes', '-t', tmuxId, '-F', '#{pane_pid}').trim();
      expect([String(pid), '']).toContain(deadPanePid);
      const spawner = spawnerIn();
      const nonce = stamp(tmuxId);
      record(spawner, name, pid, tmuxId, nonce);
      const kill = vi.spyOn(process, 'kill');
      try {
        if (deadPanePid === '') {
          // A restarted tmux server could reuse the name and id. A different
          // session nonce must leave even that exact-looking dead pane alone.
          tmux('set-option', '-t', tmuxId, '@instar_pipe_nonce', 'replacement-nonce');
          spawner.killAll();
          expect(sessionExists(name)).toBe(true);
          tmux('set-option', '-t', tmuxId, '@instar_pipe_nonce', nonce);
          record(spawner, name, pid, tmuxId, nonce);
        }
        spawner.killAll();
        expect(kill).not.toHaveBeenCalled();
      } finally {
        kill.mockRestore();
      }
      expect(sessionExists(name)).toBe(false);
    });

    it('does not kill a replacement session that reuses the name, nor its processes', () => {
      const name = `pipe-replaced-${process.pid}`;
      handMade.push(name);
      const original = newSession(name, 'sleep 600');
      const originalNonce = stamp(original.tmuxId);
      tmux('kill-session', '-t', original.tmuxId);
      const replacement = newSession(name, 'sleep 600'); // someone else's, same name
      const spawner = spawnerIn();
      record(spawner, name, original.pid, original.tmuxId, originalNonce);
      spawner.killAll();
      expect(sessionExists(name)).toBe(true);
      expect(alive(replacement.pid)).toBe(true);
    });

    it('does not group-kill a recorded pid once its pane is gone', () => {
      // A detached process is its own group leader — exactly what a reused pid
      // looks like after a pipe session's pane exited.
      const child = spawn('sleep', ['600'], { detached: true, stdio: 'ignore' });
      child.unref();
      detachedPids.push({ pid: child.pid!, start: processStartMs(child.pid!) });
      const spawner = spawnerIn();
      record(spawner, `pipe-gone-${process.pid}`, child.pid!, '$999999');
      spawner.killAll();
      expect(alive(child.pid!)).toBe(true);
    });

    it('refuses to spawn over a pre-existing foreign pipe-<threadId> session', async () => {
      const threadId = `thread-foreign-${process.pid}`;
      const foreignPid = foreignSession(`pipe-${threadId}`);
      const spawner = spawnerIn();
      const result = await spawner.spawn({
        threadId, messageText: 'hi', fromFingerprint: 'abc', fromName: 'peer', trustLevel: 'trusted', iqsBand: 90,
      });
      expect(result.spawned).toBe(false);
      expect(result.reason).toMatch(/not started by this spawner/);
      expect(alive(foreignPid)).toBe(true);
      expect(sessionExists(`pipe-${threadId}`)).toBe(true);
    });
  });
});
