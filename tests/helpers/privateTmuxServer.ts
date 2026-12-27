import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll } from 'vitest';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { UNIX_SOCKET_PATH_MAX } from './shortTmuxSocket.js';

/**
 * A private, persistent tmux server for one test file.
 *
 * Harm it removes: in production SessionManager runs ensureCleanTmuxServer before every new-session,
 * which leaves the server at `exit-empty off`, so it cannot exit when its last session ends. Tests
 * turn that check into a no-op (tests/vitest-setup.ts), so a file that spawns real sessions started
 * the lane's shared default server with tmux's default, `exit-empty on`. When a case's last session
 * ended (afterEach killSession, or the mock claude exiting), the server exited, and the next case's
 * new-session could reach it while it was still exiting: "server exited unexpectedly" (5 main-check
 * failures since 12 Dec that then passed alone).
 *
 * start() points TMUX_TMPDIR at a new folder (so every tmux call this file makes, SessionManager's
 * included, uses this server and no other file's), starts the server with exit-empty off the way
 * production does, and reads the option back. stop() ends only this server, by its socket path, and
 * puts TMUX_TMPDIR and TMUX back, even when it throws. If kill-server fails, the server counts as gone
 * only when its socket file is missing; otherwise stop() keeps the folder (Local Verify's leftover
 * reaper finds the socket there) and throws, so a server that may still run is reported, never taken
 * for gone.
 */
export interface PrivateTmuxServer {
  /** The server's socket, `<dir>/tmux-<uid>/default`. */
  socket: string;
  stop(): void;
}

export function startPrivateTmuxServer(tmuxPath: string, operation: string): PrivateTmuxServer {
  const saved = { TMUX_TMPDIR: process.env.TMUX_TMPDIR, TMUX: process.env.TMUX };
  // Inside the runner's own tmux folder when it set one, so Local Verify's leftover reaper still finds it.
  const root = saved.TMUX_TMPDIR && saved.TMUX_TMPDIR.trim() ? saved.TMUX_TMPDIR : os.tmpdir();
  const dir = fs.mkdtempSync(path.join(root, 'p-'));
  const socket = path.join(dir, `tmux-${process.getuid!()}`, 'default');
  const restore = () => {
    for (const k of ['TMUX_TMPDIR', 'TMUX'] as const) {
      if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
    }
  };
  if (Buffer.byteLength(socket) > UNIX_SOCKET_PATH_MAX) {
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation });
    throw new Error(`private tmux socket too long: ${Buffer.byteLength(socket)} bytes over the ${UNIX_SOCKET_PATH_MAX}-byte limit (${socket})`);
  }
  process.env.TMUX_TMPDIR = dir;
  delete process.env.TMUX; // it would win over TMUX_TMPDIR
  /** The socket file is gone (lstat ENOENT). Anything else, a hung server included, is not proof the server ended. */
  const socketGone = (): boolean => {
    try {
      fs.lstatSync(socket);
      return false;
    } catch (err) {
      return (err as NodeJS.ErrnoException)?.code === 'ENOENT';
    }
  };
  const stop = () => {
    let unproven = false;
    let killError = '';
    try {
      try {
        execFileSync(tmuxPath, ['-S', socket, 'kill-server'], { stdio: 'ignore', timeout: 10_000, killSignal: 'SIGKILL' });
      } catch (err) {
        killError = String((err as Error)?.message ?? err);
        unproven = !socketGone(); // no socket file: the server was already gone
      }
    } finally {
      restore();
      if (!unproven) SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation });
    }
    if (unproven) throw new Error(`private tmux server at ${socket} may still be running: kill-server failed (${killError}) and its socket is still there; its folder is kept for the leftover reaper`);
  };
  try {
    execFileSync(tmuxPath, ['start-server', ';', 'set-option', '-g', 'exit-empty', 'off'], { stdio: 'ignore', timeout: 10_000, killSignal: 'SIGKILL' });
    const exitEmpty = execFileSync(tmuxPath, ['-S', socket, 'show-options', '-gv', 'exit-empty'], { encoding: 'utf-8', timeout: 10_000, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    if (exitEmpty !== 'off') throw new Error(`private tmux server reads exit-empty=${JSON.stringify(exitEmpty)}, not off`);
  } catch (err) {
    try {
      stop();
    } catch (stopErr) {
      throw new AggregateError([err, stopErr], 'private tmux server did not start, and its cleanup failed');
    }
    throw err;
  }
  return { socket, stop };
}

/** One line per test file that starts real sessions: its own server from before the first case until after the last. */
export function usePrivateTmuxServer(tmuxPath: string | null | undefined | false, operation: string): void {
  if (!tmuxPath) return; // no tmux on this machine: such files skip their cases
  let server: PrivateTmuxServer | undefined;
  beforeAll(() => { server = startPrivateTmuxServer(tmuxPath, operation); });
  afterAll(() => { server?.stop(); });
}
