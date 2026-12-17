/**
 * Spawn-path credentials (15 Dec 2026): a `tmux new-session` carries credentials in its `-e`
 * flags (INSTAR_AUTH_TOKEN, a memory-session token, CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY and others).
 * In a client's argv they are readable by every user of the machine for as long as the client runs. So the
 * whole command is written to a private file (a 0700 directory this user owns, a 0600 file opened exclusive)
 * and tmux runs `start-server ; source-file <file>`: the client argv holds only the path. tmux's config parser
 * takes a single-quoted word literally (no `$`, `~`, `#{}` or backslash handling), so each argument is single
 * quoted and a single quote inside one is written as '"'"'. The session gets exactly the environment the
 * `-e` flags set before, so readers of the session environment (SEC-107 detection, the login refresh, the
 * reply scripts' origin token) see the same values. The file is removed as soon as the client returns.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';
import { tmuxPrivateLaunchDirectOptIn } from './tmuxPrivateLaunchOptIn.js';

const FILE_RE = /^launch-[0-9a-f]{24}\.conf$/;
const STALE_MS = 60_000;

export class TmuxPrivateLaunchUnavailableError extends Error {
  readonly code = 'tmux-private-launch-unavailable';
  constructor(detail: string) {
    super(`the private tmux launch file could not be prepared (${detail}); spawn refused so credentials never go into tmux arguments`);
    this.name = 'TmuxPrivateLaunchUnavailableError';
  }
}

/** One argument as a tmux config word that the parser reads back unchanged. */
export function tmuxConfigQuote(arg: string): string {
  return `'${arg.split("'").join(`'"'"'`)}'`;
}

/** The private directory: created 0700, refused when it is not a directory this user owns that only this user can open. */
export function privateLaunchDir(base: string = os.tmpdir()): string {
  const uid = typeof process.getuid === 'function' ? process.getuid() : null;
  const dir = path.join(base, `instar-tmux-launch-${uid ?? 'user'}`);
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  } catch (err) {
    throw new TmuxPrivateLaunchUnavailableError(`cannot create the directory: ${(err as NodeJS.ErrnoException).code ?? 'error'}`);
  }
  const st = fs.lstatSync(dir);
  if (!st.isDirectory()) throw new TmuxPrivateLaunchUnavailableError('the launch path is not a directory');
  if (uid !== null && st.uid !== uid) throw new TmuxPrivateLaunchUnavailableError('the launch directory belongs to another user');
  if ((st.mode & 0o077) !== 0) throw new TmuxPrivateLaunchUnavailableError('the launch directory can be opened by other users');
  return dir;
}

/** A crash between writing and running can leave a file behind; files older than a minute are removed. */
function sweepStale(dir: string, now: number): void {
  let names: string[];
  try { names = fs.readdirSync(dir); } catch { return; } // @silent-fallback-ok: an unreadable directory has nothing to sweep; the write below still fails closed
  for (const name of names) {
    if (!FILE_RE.test(name)) continue;
    const file = path.join(dir, name);
    try {
      if (now - fs.statSync(file).mtimeMs < STALE_MS) continue;
      SafeFsExecutor.safeUnlinkSync(file, { operation: 'src/core/tmuxPrivateLaunch.ts:sweep' });
    } catch { /* @silent-fallback-ok: already gone, which is the goal */ }
  }
}

export interface TmuxPrivateLaunch {
  /** The argv to run tmux with: `start-server ; source-file <file>`. */
  argv: string[];
  /** Removes the file. Safe to call more than once. */
  cleanup(): void;
}

/**
 * True only when `execInUse` (the execFileSync the caller will run tmux with) is not node's own built-in, read
 * through process.getBuiltinModule, which vi.mock does not reach. The caller passes its own binding because a test
 * file's vi.mock reaches the caller's import but not this module when tests/vitest-setup.ts loaded it first. A
 * necessary condition only: a forwarding spy also passes it, so the explicit opt-in below is what decides.
 */
function isNotBuiltinExec(execInUse: unknown): boolean {
  if (typeof execInUse !== 'function') return false;
  const getBuiltin = (process as unknown as { getBuiltinModule?: (id: string) => { execFileSync?: unknown } }).getBuiltinModule;
  return typeof getBuiltin === 'function' && getBuiltin('node:child_process').execFileSync !== execInUse;
}

// The opt-in state lives in an import-free module so tests/vitest-setup.ts can install it without loading this
// module's dependencies (see tmuxPrivateLaunchOptIn.ts).
export { getTmuxPrivateLaunchDirectOptInForTests, setTmuxPrivateLaunchDirectOptInForTests } from './tmuxPrivateLaunchOptIn.js';

export interface PrepareOptions {
  /** Parent of the private directory (default os.tmpdir()). */
  base?: string;
  /** Clock for the stale sweep. */
  now?: number;
  /** Test seam: writes the content to the open file descriptor (default fs.writeSync until done). */
  write?: (fd: number, content: string) => void;
  /** The execFileSync the caller runs tmux with; only consulted by the test-only opt-in. */
  execInUse?: unknown;
}

/**
 * Writes all of `content`. A write that makes no progress (returns 0 or less with bytes left) throws
 * instead of looping: the tmux timeout starts only after preparation, so such a loop would never end. The
 * caller's failure path then removes the file.
 */
export function writeAll(fd: number, content: string, writeSync: (fd: number, buf: Buffer, off: number, len: number) => number = fs.writeSync): void {
  const buf = Buffer.from(content, 'utf-8');
  let off = 0;
  while (off < buf.length) {
    const n = writeSync(fd, buf, off, buf.length - off);
    if (!(n > 0)) throw Object.assign(new Error('the launch file write made no progress'), { code: 'EIO' });
    off += n;
  }
}

/** Writes `args` (a full tmux command, e.g. ['new-session', '-d', ...]) to a private file. Throws, never falls back to argv. */
export function prepareTmuxPrivateLaunch(args: string[], opts: PrepareOptions = {}): TmuxPrivateLaunch {
  const directOptIn = tmuxPrivateLaunchDirectOptIn();
  if (directOptIn && process.env.VITEST && isNotBuiltinExec(opts.execInUse) && directOptIn()) return { argv: args, cleanup: () => {} };
  const dir = privateLaunchDir(opts.base);
  sweepStale(dir, opts.now ?? Date.now());
  const file = path.join(dir, `launch-${crypto.randomBytes(12).toString('hex')}.conf`);
  let fd: number;
  try {
    fd = fs.openSync(file, 'wx', 0o600); // exclusive: an existing file is never opened, and never removed here
  } catch (err) {
    throw new TmuxPrivateLaunchUnavailableError(`cannot create the launch file: ${(err as NodeJS.ErrnoException).code ?? 'error'}`);
  }
  // From here the file is ours: any failure closes it and removes it, so no partial credential file stays behind.
  let closed = false;
  try {
    (opts.write ?? writeAll)(fd, `${args.map(tmuxConfigQuote).join(' ')}\n`);
    closed = true; // set before the call: a close that throws is never retried
    fs.closeSync(fd);
  } catch (err) {
    if (!closed) {
      try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: the close failed; the file is removed next */ }
    }
    try { SafeFsExecutor.safeUnlinkSync(file, { operation: 'src/core/tmuxPrivateLaunch.ts:failed-write' }); }
    catch { /* @silent-fallback-ok: already gone; a leftover is swept on a later launch */ }
    throw new TmuxPrivateLaunchUnavailableError(`cannot write the launch file: ${(err as NodeJS.ErrnoException).code ?? 'error'}`);
  }
  let removed = false;
  return {
    argv: ['start-server', ';', 'source-file', file],
    cleanup: () => {
      if (removed) return;
      removed = true;
      try { SafeFsExecutor.safeUnlinkSync(file, { operation: 'src/core/tmuxPrivateLaunch.ts:cleanup' }); }
      catch { /* @silent-fallback-ok: already gone, which is the goal; a leftover is swept on a later launch */ }
    },
  };
}
