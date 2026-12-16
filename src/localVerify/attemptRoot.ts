/**
 * A private root for one verify attempt (opt-in, dormant until a caller passes an attempt id).
 *
 * Today two runs on the same head share `<verifyRoot>/runs/<sha12>` and `reports/<sha12>`, so a
 * second run removes the first run's checkout and reports. With an attempt id, every path the run
 * writes moves under `<verifyRoot>/attempts/<id>/`, which the attempt claims exclusively before it
 * touches anything:
 *
 *   1. `<verifyRoot>` and `<verifyRoot>/attempts` must be real directories (never symlinks).
 *   2. `attempts/<id>.used` is created with O_EXCL. It is never removed, so an id is used once,
 *      even after a successful attempt's root is gone.
 *   3. `attempts/<id>` is created without `recursive`, so an existing folder is refused.
 *   4. The root's device and inode are kept. Before any removal the run checks the root is still
 *      that directory, still at that place, and that the target lies strictly inside it.
 *
 * A claim that fails throws before the run's set-up and cleanup, so a losing duplicate never
 * cleans up the winner's files. The verify root itself stays the executor boundary: nothing here
 * changes SafeFsExecutor or SafeGitExecutor.
 */
import fs from 'node:fs';
import path from 'node:path';

/** A trusted attempt id: lower-case hex, 16 to 64 characters; no separators, no dots. */
export const ATTEMPT_ID_RE = /^[0-9a-f]{16,64}$/;
export const ATTEMPTS_DIR = 'attempts';
export const USED_SUFFIX = '.used';

export class AttemptClaimRefused extends Error {
  constructor(readonly reason: string) {
    super(`local-verify attempt claim refused: ${reason}`);
    this.name = 'AttemptClaimRefused';
  }
}

export interface AttemptClaim {
  id: string;
  root: string;
  dev: string;
  ino: string;
}

export function attemptRootPath(verifyRoot: string, attemptId: string): string {
  if (typeof attemptId !== 'string' || !ATTEMPT_ID_RE.test(attemptId)) throw new AttemptClaimRefused('bad-attempt-id');
  return path.join(verifyRoot, ATTEMPTS_DIR, attemptId);
}

/** lstat that must find a real directory; anything else (absent, a symlink, a file) is refused. */
function realDir(p: string, what: string): fs.BigIntStats {
  let st: fs.BigIntStats;
  try { st = fs.lstatSync(p, { bigint: true }); } catch { throw new AttemptClaimRefused(`${what}-missing`); }
  if (st.isSymbolicLink()) throw new AttemptClaimRefused(`${what}-symlink`);
  if (!st.isDirectory()) throw new AttemptClaimRefused(`${what}-not-a-directory`);
  return st;
}

function mkdirOnce(p: string): boolean {
  try { fs.mkdirSync(p, { mode: 0o700 }); return true; } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw e;
  }
}

/**
 * Claim the attempt's private root. Throws AttemptClaimRefused on a bad id, a reused id, an
 * existing root, or a symlink or non-directory at `<verifyRoot>` or `<verifyRoot>/attempts`.
 */
export function claimAttempt(verifyRoot: string, attemptId: string): AttemptClaim {
  const root = attemptRootPath(verifyRoot, attemptId);
  const attempts = path.dirname(root);
  fs.mkdirSync(path.dirname(verifyRoot), { recursive: true });
  mkdirOnce(verifyRoot);
  realDir(verifyRoot, 'verify-root');
  mkdirOnce(attempts);
  realDir(attempts, 'attempts-dir');
  // The used-id marker first: it outlives the root, so a finished id can never be claimed again.
  let fd: number;
  try { fd = fs.openSync(path.join(attempts, `${attemptId}${USED_SUFFIX}`), fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600); } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new AttemptClaimRefused('attempt-id-reused');
    throw e;
  }
  try { fs.writeSync(fd, `${process.pid} ${new Date().toISOString()}\n`); } finally { fs.closeSync(fd); }
  if (!mkdirOnce(root)) throw new AttemptClaimRefused('attempt-root-exists');
  const st = realDir(root, 'attempt-root');
  return { id: attemptId, root, dev: String(st.dev), ino: String(st.ino) };
}

function lexists(p: string): boolean {
  try { fs.lstatSync(p); return true; } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw new AttemptClaimRefused('target-unresolvable');
  }
}

/** The real path of an existing folder (used for a temp folder this run just made). */
export function realPathOf(p: string): string {
  return fs.realpathSync(p);
}

/**
 * true when `target` resolves (links followed, a dangling link refused) to `realDir` or strictly
 * inside it. Any resolution error gives false.
 */
export function resolvesWithin(realDir: string, target: string): boolean {
  try {
    const t = realOrAncestor(target);
    return t === realDir || t.startsWith(realDir + path.sep);
  } catch { // @silent-fallback-ok: an unresolvable target is outside; the caller refuses it
    return false;
  }
}

/** The realpath of `p`, or of its nearest existing ancestor with the rest appended. */
function realOrAncestor(p: string): string {
  let cur = path.resolve(p);
  const rest: string[] = [];
  for (;;) {
    try { return path.join(fs.realpathSync(cur), ...rest); } catch (e) {
      // Only a genuinely missing tail walks up to its ancestor; any other error fails closed.
      const code = (e as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') throw new AttemptClaimRefused('target-unresolvable');
      // ENOENT also comes from a dangling link; a name that exists is never treated as missing.
      if (lexists(cur)) throw new AttemptClaimRefused('target-dangling-link');
      const parent = path.dirname(cur);
      if (parent === cur) return path.join(cur, ...rest);
      rest.unshift(path.basename(cur));
      cur = parent;
    }
  }
}

/**
 * null when `target` may be removed by this attempt: the claimed root is still the same real
 * directory at `<verifyRoot>/attempts/<id>` (no symlink at any level from the verify root down),
 * and `target` resolves to the root or strictly inside it. Otherwise the reason it may not.
 */
export function attemptOwns(verifyRoot: string, claim: AttemptClaim, target: string): string | null {
  try {
    realDir(verifyRoot, 'verify-root');
    realDir(path.dirname(claim.root), 'attempts-dir');
    const st = realDir(claim.root, 'attempt-root');
    if (String(st.dev) !== claim.dev || String(st.ino) !== claim.ino) return 'attempt-root-identity-differs';
  } catch (e) { // @silent-fallback-ok: a named reason; the caller removes nothing on any reason
    return e instanceof AttemptClaimRefused ? e.reason : 'attempt-root-unreadable';
  }
  try {
    const realRoot = fs.realpathSync(claim.root);
    if (realRoot !== path.join(fs.realpathSync(verifyRoot), ATTEMPTS_DIR, claim.id)) return 'attempt-root-moved';
    const t = realOrAncestor(target);
    if (t !== realRoot && !t.startsWith(realRoot + path.sep)) return 'target-outside-attempt-root';
    return null;
  } catch (e) { // @silent-fallback-ok: a named reason; the caller removes nothing on any reason
    return e instanceof AttemptClaimRefused ? e.reason : 'target-unresolvable';
  }
}

/** What the attempt sweep needs from its caller; every removal goes through `removeTree`. */
export interface AttemptSweepDeps {
  /** Whether a running process uses `dir` (may reuse a recent process view); null when unreadable (kept). */
  inUse(dir: string): boolean | null;
  /** The same, from a process view read now; asked again just before each removal. */
  inUseNow(dir: string): boolean | null;
  /** Whether the process that claimed a root is still running. */
  pidAlive(pid: number): boolean;
  removeTree(dir: string): Promise<void>;
  log(event: Record<string, unknown>): void;
  treeSize?(dir: string): number | null;
}

export interface AttemptSweepResult {
  removed: string[];
  kept: Array<{ dir: string; reason: string }>;
  skipped?: string;
}

/** The highest process id any supported system hands out (Linux PID_MAX_LIMIT; macOS stays far below). */
export const MAX_PID = 4_194_304;

/**
 * Signal 0 sends nothing; it only asks whether the process exists. Only ESRCH proves it is gone;
 * any other answer (EPERM, an invalid pid, anything unexpected) counts as running, so the root is kept.
 */
export function processAlive(pid: number): boolean {
  if (!Number.isSafeInteger(pid) || pid < 1 || pid > MAX_PID) return true;
  try { process.kill(pid, 0); return true; } catch (e) { // @silent-fallback-ok: only ESRCH reads as gone; every other error keeps the root
    return (e as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/** The exact line claimAttempt writes: the pid, one space, an ISO time, a newline. */
const MARKER_RE = /^([1-9]\d{0,6}) (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z)\n$/;

/**
 * The claiming process id from `attempts/<id>.used`, with the marker's device and inode, or null.
 * Opened without following a link and without blocking (a FIFO cannot stall the sweep); only a
 * regular file holding exactly the claim's line, with a pid in range, is accepted.
 */
function ownerOf(attempts: string, id: string): { pid: number; dev: bigint; ino: bigint; ctimeNs: bigint; birthtimeNs: bigint } | null {
  let fd: number;
  try {
    fd = fs.openSync(path.join(attempts, `${id}${USED_SUFFIX}`), fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  } catch { // @silent-fallback-ok: an unreadable marker means the owner is unknown, and the root is kept
    return null;
  }
  try {
    const st = fs.fstatSync(fd, { bigint: true });
    if (!st.isFile() || st.size > 64n) return null;
    const buf = Buffer.alloc(65);
    const n = fs.readSync(fd, buf, 0, 65, 0);
    const m = MARKER_RE.exec(buf.subarray(0, n).toString('utf8'));
    if (!m) return null;
    // A correctly shaped but impossible time (month 13, 31 February) is not the claim's line.
    const t = new Date(m[2]);
    if (Number.isNaN(t.getTime()) || t.toISOString() !== m[2]) return null;
    const pid = Number(m[1]);
    if (!Number.isSafeInteger(pid) || pid < 1 || pid > MAX_PID) return null;
    return { pid, dev: st.dev, ino: st.ino, ctimeNs: st.ctimeNs, birthtimeNs: st.birthtimeNs };
  } finally { fs.closeSync(fd); }
}

/**
 * Remove the roots of attempts that are over, keeping the newest `keep` of them (their checkout,
 * failure evidence and raw reports are what a person reads after a failure).
 *
 * A root is a candidate only when it is a real directory named by a trusted id, at its own real
 * place under `<verifyRoot>/attempts`, and has its used-id marker. It is over only when the
 * process named in its marker is not running AND no running process uses the folder. Anything
 * else (no marker, an unreadable marker, a running owner, a folder in use or unreadable use) is
 * kept and listed. Just before removal the root's device, inode and real place are checked again.
 * Used-id markers are never removed, so an id stays used. `ownId` (the sweeping attempt) is never
 * a candidate. Never throws.
 */
export async function sweepAttemptRoots(verifyRoot: string, ownId: string | null, keep: number, deps: AttemptSweepDeps): Promise<AttemptSweepResult> {
  const removed: string[] = [];
  const kept: AttemptSweepResult['kept'] = [];
  const attempts = path.join(verifyRoot, ATTEMPTS_DIR);
  try {
    try { realDir(verifyRoot, 'verify-root'); realDir(attempts, 'attempts-dir'); } catch (e) {
      const reason = e instanceof AttemptClaimRefused ? e.reason : 'attempts-unreadable';
      if (reason !== 'attempts-dir-missing') deps.log({ event: 'attempt-sweep-skipped', reason });
      return { removed, kept, skipped: reason };
    }
    const realAttempts = fs.realpathSync(attempts);
    const over: Array<{ dir: string; id: string; dev: bigint; ino: bigint; ctimeNs: bigint; birthtimeNs: bigint; mtimeMs: number; owner: NonNullable<ReturnType<typeof ownerOf>> }> = [];
    for (const name of fs.readdirSync(attempts)) {
      if (!ATTEMPT_ID_RE.test(name) || name === ownId) continue;
      const dir = path.join(attempts, name);
      let st: fs.BigIntStats;
      try { st = realDir(dir, 'attempt-root'); } catch { kept.push({ dir, reason: 'not-a-real-directory' }); continue; }
      const owner = ownerOf(attempts, name);
      if (owner === null) { kept.push({ dir, reason: 'owner-unknown' }); continue; }
      if (deps.pidAlive(owner.pid)) { kept.push({ dir, reason: 'owner-running' }); continue; }
      const use = deps.inUse(dir);
      if (use !== false) { kept.push({ dir, reason: use === null ? 'use-unreadable' : 'in-use' }); continue; }
      over.push({ dir, id: name, dev: st.dev, ino: st.ino, ctimeNs: st.ctimeNs, birthtimeNs: st.birthtimeNs, mtimeMs: Number(st.mtimeMs), owner });
    }
    over.sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const [i, r] of over.entries()) {
      if (i < keep) { kept.push({ dir: r.dir, reason: 'newest-kept' }); continue; }
      // Earlier removals take time, so the folder's use is read again now, from a fresh process
      // view. That scan can itself take seconds, so it comes FIRST and the short identity and
      // owner checks follow it, immediately before the removal.
      const useNow = deps.inUseNow(r.dir);
      if (useNow !== false) { kept.push({ dir: r.dir, reason: useNow === null ? 'use-unreadable' : 'in-use' }); continue; }
      let still = false;
      try {
        const st = realDir(r.dir, 'attempt-root');
        // dev+ino alone cannot see a replacement on Linux: ext4/tmpfs hand a just-freed inode number
        // straight back, so a folder removed and recreated under the same name keeps both. Its change
        // and birth times do move, so they are compared too (a finished root that changed is kept).
        still = st.dev === r.dev && st.ino === r.ino && st.ctimeNs === r.ctimeNs && st.birthtimeNs === r.birthtimeNs && fs.realpathSync(r.dir) === path.join(realAttempts, r.id);
      } catch { still = false; } // @silent-fallback-ok: a root that changed or vanished is kept, never removed
      if (!still) { kept.push({ dir: r.dir, reason: 'changed-before-removal' }); continue; }
      const owner = ownerOf(attempts, r.id);
      if (owner === null || owner.pid !== r.owner.pid || owner.dev !== r.owner.dev || owner.ino !== r.owner.ino || owner.ctimeNs !== r.owner.ctimeNs || owner.birthtimeNs !== r.owner.birthtimeNs) { kept.push({ dir: r.dir, reason: 'owner-changed-before-removal' }); continue; }
      if (deps.pidAlive(owner.pid)) { kept.push({ dir: r.dir, reason: 'owner-running' }); continue; }
      try { await deps.removeTree(r.dir); } catch (e) {
        deps.log({ event: 'attempt-sweep-remove-failed', dir: r.dir, detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
      }
      if (fs.existsSync(r.dir)) kept.push({ dir: r.dir, reason: 'remove-failed' });
      else removed.push(r.dir);
    }
    deps.log({
      event: 'attempt-sweep', removed: removed.length, kept: kept.length,
      keptEntries: kept.slice(0, 20).map((k) => ({ ...k, bytes: deps.treeSize?.(k.dir) ?? null })),
    });
  } catch (e) { // @silent-fallback-ok: logged; a failed sweep removes nothing more and the run goes on
    deps.log({ event: 'attempt-sweep-failed', detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
  }
  return { removed, kept };
}
