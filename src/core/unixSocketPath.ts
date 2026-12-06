/**
 * Unix socket paths that always fit the operating system's limit.
 *
 * A Unix socket address holds at most 104 bytes on macOS and the BSDs (108 on Linux),
 * counting the terminating NUL; the limit used here follows the platform.
 * including the terminating NUL. A socket under a deep agent state directory or a deep
 * TMPDIR goes over it, and `listen()` then fails with EINVAL (found 5 Dec 2026: a 113-byte
 * path made an E2E run red). This module gives every socket one deterministic path:
 *
 * - When `<dir>/<name>` fits, that is the path, exactly as before.
 * - When it does not, the path is `<short root>/instar-<uid>/<hash>-<name>`, where the hash
 *   is taken from the full intended path, with the folder resolved through symlinks. The server and every client compute the same
 *   address from the same (dir, name), so nothing has to be stored or passed around.
 *
 * The short folder is shared by every agent of this user on this machine, so it must be
 * private: `ensureUnixSocketDir()` creates it mode 0700 and refuses a folder that is a
 * symlink, belongs to another user, or is open to group or others. Only the code that
 * LISTENS calls it; readers that only check whether a socket exists use the pure
 * `unixSocketPath()` and create nothing.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Longest usable path in bytes: the 104-byte macOS/BSD field minus the NUL. */
export const UNIX_SOCKET_PATH_MAX_BYTES = 103;
/** Linux's field is 108 bytes, so 107 usable; paths that fit there keep working unchanged. */
export const UNIX_SOCKET_PATH_MAX_BYTES_LINUX = 107;

function platformMaxBytes(platform: NodeJS.Platform): number {
  return platform === 'linux' ? UNIX_SOCKET_PATH_MAX_BYTES_LINUX : UNIX_SOCKET_PATH_MAX_BYTES;
}

/**
 * One spelling per folder. The server, the listener daemon and the status readers may
 * reach the same state dir through a symlink or /tmp vs /private/tmp; both the fit check
 * and the hash must see the same string, or the two sides pick different addresses.
 */
function canonicalDir(dir: string): string {
  try {
    return fs.realpathSync(dir);
  } catch { /* @silent-fallback-ok — the dir does not exist yet; resolve() is the only spelling available */ }
  return path.resolve(dir);
}

export interface UnixSocketPathOptions {
  /** Root for the short folder. Default: `/tmp` resolved through symlinks, else the OS temp dir. */
  shortRoot?: string;
  /** User id that names and owns the short folder. Default: the current process's. */
  uid?: number;
  /** Byte limit, for tests. Default: 107 on Linux, 103 elsewhere. */
  maxBytes?: number;
  /** Platform, for tests. Default: process.platform. */
  platform?: NodeJS.Platform;
}

function defaultShortRoot(): string {
  try {
    if (fs.statSync('/tmp').isDirectory()) return fs.realpathSync('/tmp');
  } catch { /* @silent-fallback-ok — no /tmp: the OS temp dir is the only other root */ }
  return os.tmpdir();
}

function currentUid(): number {
  return typeof process.getuid === 'function' ? process.getuid() : 0;
}

/** The short folder that holds over-long sockets for this user. */
export function unixSocketShortDir(opts: UnixSocketPathOptions = {}): string {
  return path.join(opts.shortRoot ?? defaultShortRoot(), `instar-${opts.uid ?? currentUid()}`);
}

/**
 * The address for socket `name` that belongs in `dir`. Reads the folder's real path but creates nothing.
 * Windows named pipes are a different namespace, so the plain join is returned there.
 */
export function unixSocketPath(dir: string, name: string, opts: UnixSocketPathOptions = {}): string {
  const platform = opts.platform ?? process.platform;
  if (platform === 'win32') return path.join(path.resolve(dir), name);
  const full = path.join(canonicalDir(dir), name);
  const max = opts.maxBytes ?? platformMaxBytes(platform);
  if (Buffer.byteLength(full) <= max) return full;
  const hash = crypto.createHash('sha256').update(full).digest('hex').slice(0, 16);
  const short = path.join(unixSocketShortDir(opts), `${hash}-${name}`);
  if (Buffer.byteLength(short) <= max) return short;
  // The name itself is too long for the short folder: keep only the hash and the extension.
  const fallback = path.join(unixSocketShortDir(opts), `${hash}${path.extname(name)}`);
  if (Buffer.byteLength(fallback) <= max) return fallback;
  throw new Error(`unix socket path cannot fit ${max} bytes even under ${unixSocketShortDir(opts)}: ${full}`);
}

/**
 * Make sure the folder of `socketPath` is safe to listen in. For a path in the shared
 * short folder this creates the folder (0700) and checks it; for any other path it only
 * creates the parent the caller already expected (recursive mkdir), as callers did before.
 */
export function ensureUnixSocketDir(socketPath: string, opts: UnixSocketPathOptions = {}): void {
  const dir = path.dirname(socketPath);
  const shortDir = unixSocketShortDir(opts);
  if (dir !== shortDir) {
    fs.mkdirSync(dir, { recursive: true });
    return;
  }
  try {
    fs.mkdirSync(dir, { mode: 0o700 });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
  }
  const st = fs.lstatSync(dir);
  const uid = opts.uid ?? currentUid();
  if (!st.isDirectory() || st.isSymbolicLink()) {
    throw new Error(`unix socket folder is not a plain directory: ${dir}`);
  }
  if (st.uid !== uid) {
    throw new Error(`unix socket folder belongs to uid ${st.uid}, not ${uid}: ${dir}`);
  }
  if ((st.mode & 0o077) !== 0) {
    throw new Error(`unix socket folder is open to other users (mode ${(st.mode & 0o777).toString(8)}): ${dir}`);
  }
}
