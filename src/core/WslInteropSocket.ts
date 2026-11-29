import fs from 'node:fs';
import path from 'node:path';

/**
 * WSL interop socket recovery.
 *
 * A WSL program can start a Windows program (cmd.exe, powershell.exe) only when
 * WSL_INTEROP names the interop socket of a live WSL init. An interactive WSL
 * shell has it; a systemd user service does not, so there every Windows call
 * exits 1 at once. This finds the live socket under /run/WSL and sets it.
 */
export type WslInteropState = 'kept' | 'set' | 'unavailable';
export interface WslInteropResult { state: WslInteropState }

const SOCKET_NAME = /^(\d+)_interop$/;
const MAX_ENTRIES = 64;

function isSocket(file: string): boolean {
  try { return fs.statSync(file).isSocket(); }
  catch { return false; /* @silent-fallback-ok — a vanished or unreadable entry is simply not a usable socket; the caller reports 'unavailable' when none is found. */ }
}

function pidAlive(pid: string, procDir: string): boolean {
  try { fs.statSync(path.join(procDir, pid)); return true; }
  catch { return false; /* @silent-fallback-ok — no /proc entry means the WSL init that owned this socket has exited, so its socket cannot carry interop. */ }
}

/** Make sure env.WSL_INTEROP names a usable interop socket. Never throws. */
export function ensureWslInteropSocket(
  env: NodeJS.ProcessEnv = process.env, dir = '/run/WSL', procDir = '/proc',
): WslInteropResult {
  const current = env.WSL_INTEROP;
  // A leftover socket from an exited WSL session is still a socket file but carries
  // no interop, so a PID-named socket is kept only while its process is alive.
  const currentPid = current ? SOCKET_NAME.exec(path.basename(current))?.[1] : undefined;
  if (current && isSocket(current) && (!currentPid || pidAlive(currentPid, procDir))) return { state: 'kept' };
  const candidates: Array<{ file: string; mtimeMs: number }> = [];
  let handle: fs.Dir | undefined;
  try {
    handle = fs.opendirSync(dir);
    for (let read = 0; read < MAX_ENTRIES; read++) {
      const entry = handle.readSync();
      if (!entry) break;
      const match = SOCKET_NAME.exec(entry.name);
      if (!match || !pidAlive(match[1], procDir)) continue;
      const file = path.join(dir, entry.name);
      try {
        const stat = fs.statSync(file);
        if (stat.isSocket()) candidates.push({ file, mtimeMs: stat.mtimeMs });
      } catch { /* @silent-fallback-ok — the entry vanished between listing and stat; skip it. */ }
    }
  } catch {
    // @silent-fallback-ok — no /run/WSL (not WSL, or WSL still booting) means no socket yet;
    // the caller gets 'unavailable' and the installer names that failure with a fixed code.
  } finally {
    try { handle?.closeSync(); } catch { /* @silent-fallback-ok — closing a read-only directory handle cannot lose data. */ }
  }
  if (candidates.length === 0) return { state: 'unavailable' };
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  env.WSL_INTEROP = candidates[0].file;
  return { state: 'set' };
}

export interface WaitForWslInteropOptions {
  env?: NodeJS.ProcessEnv;
  dir?: string;
  procDir?: string;
  timeoutMs?: number;
  intervalMs?: number;
  /** Called once, the first time the socket is missing and waiting starts. */
  onWait?: () => void;
  sleep?: (ms: number) => Promise<void>;
}

/** At WSL boot the interop socket can appear a few seconds after a systemd
 * user service starts. Check now, then once per interval, for a bounded time. */
export async function waitForWslInteropSocket(options: WaitForWslInteropOptions = {}): Promise<WslInteropResult> {
  const { env = process.env, dir = '/run/WSL', procDir = '/proc', timeoutMs = 20_000, intervalMs = 1_000 } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  let result = ensureWslInteropSocket(env, dir, procDir);
  if (result.state !== 'unavailable') return result;
  options.onWait?.();
  for (let waited = 0; waited < timeoutMs; waited += intervalMs) {
    await sleep(intervalMs);
    result = ensureWslInteropSocket(env, dir, procDir);
    if (result.state !== 'unavailable') return result;
  }
  return result;
}

/** Server boot: wait (bounded) for the interop socket, logging once while waiting
 * and once if it never appears. Never throws. */
export async function prepareWslInteropForServer(options: WaitForWslInteropOptions = {}): Promise<WslInteropResult> {
  const result = await waitForWslInteropSocket({
    onWait: () => console.log('  Waiting up to 20 s for the WSL interop socket'),
    ...options,
  });
  if (result.state === 'unavailable') console.warn('[instar] WSL interop socket not found; Windows calls from this server may fail');
  return result;
}
