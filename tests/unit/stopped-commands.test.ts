/**
 * A person's stop ends the commands of the stopped session, and nothing else.
 *
 * Seen 28 December: after "stop" the session was gone in about a second, and the command it had
 * started ran on, while the person read "Session terminated." The first block drives the decision
 * over an invented process table; every number in it is made up and no signal leaves the test. The
 * second block starts its own two small programs and ends them for real, so that the reading of
 * `ps` (and of /proc on Linux) is proven on the machine the test runs on.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { SessionManager } from '../../src/core/SessionManager.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SessionWatchdog } from '../../src/monitoring/SessionWatchdog.js';
import {
  commandsLeftSentence, endNotedCommands, noteCommands, noteFromRows, rememberCommands, type ProcessRow,
} from '../../src/core/stoppedCommands.js';
import { writeStandInScript } from '../helpers/standInScript.js';

const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
afterEach(() => { Object.defineProperty(process, 'platform', platform); });

// 700 a user service, 710 the tmux server, 720 our server, 800 the pane.
const SERVICE = 700, TMUX = 710, SERVER = 720, PANE = 800;
const row = (pid: number, ppid: number, name = 'bash', at = pid): ProcessRow =>
  ({ pid, ppid, zombie: false, start: `s${at}`, startedMs: at * 1000, name });

function machine(...more: ProcessRow[]) {
  // The invented rows carry their start themselves; on Linux it would be read from /proc.
  Object.defineProperty(process, 'platform', { ...platform, value: 'darwin' });
  const rows = new Map([row(SERVICE, 1, 'service'), row(TMUX, SERVICE, 'tmux'), row(SERVER, 1, 'node'), row(PANE, TMUX, 'codex'), ...more].map((r) => [r.pid, r]));
  const sent: string[] = [];
  const stubborn = new Set<number>();
  /** What the kernel does: the children of an ended program get another parent. */
  const end = (pid: number, adopter = 1) => {
    rows.delete(pid);
    for (const r of rows.values()) if (r.ppid === pid) rows.set(r.pid, { ...r, ppid: adopter });
  };
  return {
    rows, sent, stubborn, end,
    note: (session = '') => noteFromRows(rows, PANE, TMUX, SERVER, session),
    deps: {
      politeMs: 30, hardMs: 30,
      read: async (pids?: number[]) => new Map([...rows].filter(([pid]) => !pids || pids.includes(pid))),
      signal: (pid: number, signal: string) => { sent.push(`${pid} ${signal}`); if (signal === 'SIGKILL' || !stubborn.has(pid)) end(pid); },
    },
  };
}

describe('which programs a stop ends', () => {
  it('ends the commands that outlive the session, politely, and hard only where that was not enough', async () => {
    const m = machine(row(810, PANE), row(811, 810, 'sleep'), row(820, PANE, 'make'));
    m.stubborn.add(820);
    const note = m.note();
    m.end(PANE);
    expect(await endNotedCommands(note, m.deps)).toEqual({ state: 'ended' });
    expect(m.sent).toEqual(['810 SIGTERM', '820 SIGTERM', '811 SIGTERM', '820 SIGKILL']);
  });

  it('never touches the pane, tmux, our server and what hangs below it, or another session', async () => {
    const m = machine(row(830, TMUX, 'claude'), row(831, 830, 'make'), row(721, SERVER, 'node'));
    m.rows.set(SERVER, row(SERVER, PANE, 'node')); // a trial server started from inside the session
    const note = m.note()!;
    expect([...note.noted.keys()]).toEqual([PANE]);
    for (const pid of [0, 1, PANE, TMUX, SERVER, -810]) note.noted.set(pid, row(pid, 1));
    for (const pid of [0, 1, -810]) m.rows.set(pid, row(pid, 1));
    await endNotedCommands(note, m.deps);
    expect(m.sent).toEqual([]);
  });

  it('a number that belongs to another program by now is left alone', async () => {
    const m = machine(row(810, PANE));
    const note = m.note();
    m.end(PANE);
    m.rows.set(810, row(810, 1, 'other', 9000));
    expect(await endNotedCommands(note, m.deps)).toEqual({ state: 'ended' });
    expect(m.sent).toEqual([]);
  });

  it('accepts as new parent only 1 or an ancestor of the pane, as under a Linux user service', async () => {
    for (const [adopter, sent] of [[SERVICE, ['810 SIGTERM']], [SERVER, []]] as const) {
      const m = machine(row(810, PANE, 'make'));
      const note = m.note();
      m.end(PANE, adopter);
      const left = await endNotedCommands(note, m.deps);
      expect(m.sent).toEqual(sent);
      expect(left).toEqual(sent.length ? { state: 'ended' } : { state: 'running', names: ['make'] });
    }
  });

  it('a program that cut itself loose earlier goes on and is named', async () => {
    const m = machine(row(840, 1, 'preview'), row(841, 1, 'stranger'));
    rememberCommands('demo-loose', [{ pid: 840, elapsedMs: 0, command: '/invented/bin/preview --secret-word' }], 840_000);
    const left = await endNotedCommands(m.note('demo-loose'), { ...m.deps, read: async (p) => { m.end(PANE); return m.deps.read(p); } });
    expect(left).toEqual({ state: 'running', names: ['preview'] });
    expect(m.sent).toEqual([]);
    expect(commandsLeftSentence(left)).toBe('The session has ended, but something it started is still running: preview.');
  });

  it('the watchdog remembers what it saw below a session, so that a stop can name it later', async () => {
    const m = machine(row(840, 1, 'preview'));
    vi.spyOn(Date, 'now').mockReturnValue(841_000);
    try {
      const watchdog = new SessionWatchdog({
        stateDir: '/tmp/demo-stopped-commands', sessions: { tmuxPath: 'tmux' }, monitoring: { watchdog: { enabled: true, stuckCommandSec: 180, pollIntervalMs: 30_000 } },
      } as never, {
        listRunningSessions: () => [{ id: 'demo-watched', tmuxSession: 'demo' }], captureOutput: () => null, sendKey: () => true, isSessionAlive: () => true,
      } as never, {} as never);
      const look = watchdog as unknown as Record<string, unknown> & { checkSession(name: string): Promise<void> };
      look.getClaudePid = async () => PANE;
      look.getChildProcesses = async () => [{ pid: 840, command: '/invented/preview --port 1', elapsedMs: 1000 }];
      await look.checkSession('demo');
      expect(m.note('demo-watched')!.loose.map((r) => r.name)).toEqual(['preview']);
      expect(m.note('demo-other')!.loose).toEqual([]);
    } finally { vi.restoreAllMocks(); }
  });

  it('a command started after the look is named, never signalled', async () => {
    const m = machine(row(810, PANE));
    m.stubborn.add(810);
    const note = m.note();
    m.end(PANE);
    m.rows.set(850, row(850, 810, 'copy'));
    expect(await endNotedCommands(note, m.deps)).toEqual({ state: 'running', names: ['copy'] });
    expect(m.sent).toEqual(['810 SIGTERM', '810 SIGKILL']);
  });

  it('without a readable list nothing is signalled and nothing is claimed', async () => {
    const m = machine(row(810, PANE));
    expect(await endNotedCommands(null, m.deps)).toEqual({ state: 'unknown' });
    expect(await endNotedCommands(m.note(), { ...m.deps, read: async () => null })).toEqual({ state: 'unknown' });
    expect(m.sent).toEqual([]);
    expect(commandsLeftSentence({ state: 'unknown' })).toMatch(/could not check/);
    expect(commandsLeftSentence({ state: 'ended' })).toBeNull();
  });
});

describe('with real programs of this test', () => {
  let dir: string | undefined, pane: ChildProcess | undefined;
  const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  let command = 0;
  afterEach(() => {
    pane?.kill('SIGKILL');
    if (command && alive(command)) process.kill(command, 'SIGKILL');
    if (dir) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/stopped-commands.test.ts' });
  });

  /** A pane whose command has a process group of its own, as Codex starts them, and a stand-in for tmux. */
  async function start() {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stopped-commands-'));
    const pidFile = path.join(dir, 'command');
    pane = spawn(process.execPath, ['-e', `
      const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true, stdio: 'ignore' });
      require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid));
      setInterval(() => {}, 1000);`], { stdio: 'ignore' });
    await vi.waitFor(() => { command = Number(fs.readFileSync(pidFile, 'utf8')); expect(command).toBeGreaterThan(1); }, { timeout: 20_000 });
    const tmux = path.join(dir, 'tmux');
    writeStandInScript(tmux, `#!/bin/sh\n[ "$1" = list-panes ] && echo "${pane.pid} ${process.ppid}"\n[ "$1" = kill-session ] && kill -9 ${pane.pid}\nexit 0\n`);
    // No note means that the machine did not answer within the limit, so the test asks again until it has.
    const note = await vi.waitFor(() => {
      const read = noteCommands(tmux, 'demo', 'demo-id');
      if (!read) throw new Error('the process table could not be read yet');
      return read;
    }, { timeout: 20_000 });
    return { tmux, note };
  }

  it('reads the tree from the pane and ends the command that outlives it', async () => {
    const { note } = await start();
    expect([...note.noted.keys()]).toEqual([pane!.pid, command]);
    pane!.kill('SIGKILL');
    expect(await endNotedCommands(note)).toEqual({ state: 'ended' });
    expect(alive(command)).toBe(false);
  }, 60_000);

  it.each([[true, false], [false, true]])('killSession with endCommands=%s: the command lives on: %s', async (endCommands, livesOn) => {
    const { tmux: tmuxPath } = await start();
    fs.mkdirSync(path.join(dir!, 'state'));
    const state = new StateManager(path.join(dir!, 'state'));
    state.saveSession({ id: 'demo-id', name: 'demo', status: 'running', tmuxSession: 'demo', startedAt: '2030-01-01T00:00:00.000Z' });
    const manager = new SessionManager({
      tmuxPath, claudePath: '/invented/claude', projectDir: dir!, maxSessions: 1, protectedSessions: [], completionPatterns: [], framework: 'claude-code',
    }, state);
    expect(endCommands ? manager.killSessionByTmuxName('demo', { endCommands }) : manager.killSession('demo-id')).toBe(true);
    const ended = await manager.commandsAfterStop('demo');
    expect(ended).toEqual(endCommands ? { state: 'ended' } : null);
    expect(await manager.commandsAfterStop('demo-id')).toEqual(ended);
    expect(alive(command)).toBe(livesOn);
    manager.stopMonitoring();
  }, 60_000);
});
