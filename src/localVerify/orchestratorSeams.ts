/**
 * Preflight uses the same installed process and filesystem seams as the full verify.
 * Real seams for the local-verify orchestrator. Used only inside the
 * `runVerifyMain` child process (never on the server's event loop), so the
 * synchronous git funnel blocks nothing that matters.
 *
 * - git: every call goes through SafeGitExecutor with the `localVerifyCloneOk`
 *   carve-out anchored to THIS agent's verifyRoot, with GIT_DIR / GIT_WORK_TREE /
 *   GIT_CEILING_DIRECTORIES pinned so git never searches upward for a repository.
 * - fs deletes: SafeFsExecutor, and only inside THIS agent's verifyRoot or the
 *   run's own `lv-` temp directories (refused anywhere else, before the funnel).
 * - processes: plain spawn in the child's own process group (the service started
 *   the child detached); a deadline or a fail-fast stop = SIGTERM then SIGKILL to the
 *   process AND its descendants, and the wait for its pipes is bounded once it has exited.
 */

import { TRAIN_COMMIT_ENV } from './trainGit.js';
import { loopbackProxy } from './borrowedLaneFlow.js';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { BoundedUnitProcessOutput } from './unitProcessOutput.js';
import { SafeGitExecutor, isLocalVerifyClonePath } from '../core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { getHostTestRunnerSemaphore, TestRunnerCapacityTimeoutError, TestRunnerStormCeilingError } from '../core/hostTestRunnerSemaphore.js';
import { fileURLToPath } from 'node:url';
import type { ExecResult, GitCallOpts, GitResult, OrchestratorSeams, RunDegradation } from './orchestrator.js';
import { runtimeImportGraph, testSideRuntimeReach, testsReaching } from './runtimeImportGraph.js';
import { reapLeftovers, realReapDeps } from './leftoverReaper.js';
import { registryServerPid, sampleHostNow } from './runLoadSample.js';
import { runTempPrefix } from './runTempName.js';

/** The trusted unhandled-errors reporter installed next to this module (dist), or null. */
export function installedUnhandledErrorsReporter(): string | null {
  const f = path.join(path.dirname(fileURLToPath(import.meta.url)), 'unhandledErrorsReporter.js');
  return fs.existsSync(f) ? f : null;
}

const OUTPUT_TAIL = 64 * 1024;
const KILL_GRACE_MS = 5_000;
const TEMP_PREFIX = 'lv-';

/**
 * Where per-run temp folders go: `/tmp` when it exists (POSIX), else the OS temp dir.
 * macOS's per-user temp dir is ~50 characters deep, and tests that open a Unix socket
 * under TMPDIR then exceed the 104-character socket-path limit (`listen EINVAL`):
 * found on the first full real runs, where four socket tests failed only under the
 * verifier.
 */
export function localVerifyTempRoot(): string {
  try {
    if (process.platform !== 'win32' && fs.statSync('/tmp').isDirectory()) return fs.realpathSync('/tmp');
  } catch { /* @silent-fallback-ok — no /tmp: the OS temp dir is the only option */ }
  return os.tmpdir();
}

/** True when `target` is one of the run's own temp directories (`<tmpdir>/lv-…`). */
export function isLocalVerifyTempPath(target: string, tmpRoot = localVerifyTempRoot()): boolean {
  const real = (p: string) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  const root = real(tmpRoot);
  const t = real(target);
  const rel = path.relative(root, t);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
  return rel.split(path.sep)[0].startsWith(TEMP_PREFIX);
}

/**
 * Owner marker inside every lane temp folder (`lv-tmp-…`): the temp root is shared by every
 * agent on the machine, so the orphan sweep removes only folders whose marker names THIS
 * agent's verifyRoot. A failed write leaves the folder unmarked, which the sweep keeps.
 */
export const TEMP_OWNER_FILE = '.lv-owner';

export function markTempOwner(dir: string, verifyRoot: string): void {
  try {
    fs.writeFileSync(path.join(dir, TEMP_OWNER_FILE), path.resolve(verifyRoot), { mode: 0o600, flag: 'wx' });
  } catch { /* @silent-fallback-ok — unmarked ⇒ the sweep never removes it */ }
}

/**
 * Whether a run child carrying `--attempt-token <token…>` is in the process view: true, false, or
 * null when the view could not be read (the sweep then keeps the folder).
 */
export function runTokenAlive(tokenPrefix: string, view: ProcessView | null): boolean | null {
  if (view === null) return null;
  const needle = `--attempt-token ${tokenPrefix}`;
  return view.cmds.split('\n').some((c) => c.includes(needle));
}

/** True only when the marker is a regular file (never through a symlink) naming `verifyRoot`. */
export function tempOwnedBy(dir: string, verifyRoot: string): boolean {
  const r = readRegularBounded(path.join(dir, TEMP_OWNER_FILE), 4096);
  if (!('data' in r)) return false;
  return Buffer.from(r.data).toString('utf-8') === path.resolve(verifyRoot);
}

/** Recursive delete, refused outside THIS agent's verifyRoot and the run's own temp dirs. */
export async function removeScopedTree(target: string, verifyRoot: string): Promise<void> {
  const inRoot = isLocalVerifyClonePath(target, verifyRoot);
  if (!inRoot && !isLocalVerifyTempPath(target)) {
    throw new Error(`local-verify refuses to delete outside ${verifyRoot} or its temp dirs: ${target}`);
  }
  await SafeFsExecutor.safeRm(target, {
    recursive: true, force: true, operation: 'local-verify:remove-tree',
    ...(inRoot ? { localVerifyScopeOk: { verifyRoot } } : {}),
  });
}

function tail(s: string): string {
  return s.length > OUTPUT_TAIL ? s.slice(s.length - OUTPUT_TAIL) : s;
}

export function realGit(args: string[], opts: GitCallOpts, verifyRoot: string): Promise<GitResult> {
  try {
    const stdout = SafeGitExecutor.run(args, {
      cwd: opts.cwd, operation: opts.operation, timeout: opts.timeoutMs,
      ...(opts.trainCommit === true && args[0] === 'commit-tree' ? { env: TRAIN_COMMIT_ENV } : {}),
      localVerifyCloneOk: { verifyRoot, gitDir: opts.gitDir, ...(opts.workTree ? { workTree: opts.workTree } : {}) },
      maxBuffer: 256 * 1024 * 1024,
    });
    return Promise.resolve({ status: 0, stdout, stderr: '', timedOut: false });
  } catch (e) {
    const err = e as { status?: number | null; stdout?: string | Buffer; stderr?: string | Buffer; code?: string; signal?: string; message?: string };
    const timedOut = err.code === 'ETIMEDOUT' || (err.signal === 'SIGTERM' && err.status == null);
    return Promise.resolve({
      status: typeof err.status === 'number' ? err.status : null,
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? err.message ?? ''),
      timedOut,
    });
  }
}

/**
 * One `ps` snapshot: pid → { ppid, start }. `start` is the process's identity for the SIGKILL
 * re-check: its start time (`lstart`, whole seconds) plus its command name (`comm`). Both macOS
 * and Linux allocate pids sequentially up to a large maximum before wrapping, so a pid reused
 * within the same second is already implausible; requiring the same command as well closes it.
 */
export function psSnapshot(psOutput?: string): Map<number, { ppid: number; start: string }> | null {
  let text = psOutput;
  if (text === undefined) {
    try { text = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,lstart=,comm='], { encoding: 'utf-8', timeout: 5_000 }); } catch { return null; } // @silent-fallback-ok: no ps ⇒ only the direct child is signalled (the bounded close still ends the wait)
  }
  const out = new Map<number, { ppid: number; start: string }>();
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s*(.*)$/);
    if (m) out.set(Number(m[1]), { ppid: Number(m[2]), start: m[3].trim().replace(/\s+/g, ' ') });
  }
  return out;
}

/**
 * Every live descendant of `pid` with its start time, from one snapshot. Taken BEFORE the
 * parent is signalled: once it dies its children are re-parented and the link is lost.
 */
export function descendantPids(pid: number, snap: Map<number, { ppid: number; start: string }> | null = psSnapshot()): Array<{ pid: number; start: string }> {
  if (!snap) return [];
  const kids = new Map<number, number[]>();
  for (const [c, { ppid }] of snap) {
    const list = kids.get(ppid) ?? [];
    list.push(c);
    kids.set(ppid, list);
  }
  const out: Array<{ pid: number; start: string }> = [];
  const seen = new Set<number>();
  const stack = [...(kids.get(pid) ?? [])];
  while (stack.length) {
    const c = stack.pop()!;
    if (seen.has(c)) continue;
    seen.add(c);
    out.push({ pid: c, start: snap.get(c)!.start });
    stack.push(...(kids.get(c) ?? []));
  }
  return out;
}

/** After the child has exited, wait at most this long for its pipes to close (a descendant may hold them). */
const CLOSE_AFTER_EXIT_MS = 5_000;
/** Bound on one `ps` read of the isolated group. */
const GROUP_READ_PS_TIMEOUT_MS = 5_000;

/** A synchronous child call ended by its own `timeout` option (node reports code ETIMEDOUT), not by failing. */
export function killedByOwnTimeout(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === 'ETIMEDOUT';
}

/** One final observation budget. Never recheck a worker we have actually seen. */
export function confirmGroupEmpty(
  read: (timeoutMs: number) => number[] | null,
  now = () => performance.now(),
): 'empty' | 'live' | 'unknown' {
  const deadline = now() + GROUP_READ_PS_TIMEOUT_MS;
  let members = read(GROUP_READ_PS_TIMEOUT_MS);
  if (members === null) {
    const remaining = Math.floor(deadline - now());
    if (remaining < 1) return 'unknown'; // zero disables the subprocess timeout
    members = read(remaining);
  }
  if (members === null) return 'unknown';
  if (members.length > 0) return 'live';
  return now() < deadline ? 'empty' : 'unknown';
}

export function realExec(
  command: string,
  args: string[],
  opts: { cwd: string; env: NodeJS.ProcessEnv; deadlineMs: number; moreTimeMs?: () => number; onPid?: (pid: number) => void; signal?: AbortSignal; isolatedGroup?: boolean; captureUnitOutput?: boolean },
): Promise<ExecResult> {
  return new Promise((resolve) => {
    if (opts.signal?.aborted) { resolve({ status: null, signal: null, stdout: '', stderr: '', deadlineKilled: false, aborted: true, pid: null }); return; }
    // Keep preflight children in the verifier's own detached group. The service's
    // cancellation and boot orphan sweep must reach them even if this process dies.
    const child = spawn(command, args, { cwd: opts.cwd, env: opts.env, stdio: ['ignore', 'pipe', 'pipe'] });
    if (child.pid && opts.onPid) opts.onPid(child.pid);
    let stdout = '';
    let stderr = '';
    let deadlineKilled = false;
    let aborted = false;
    let settled = false;
    let exited = false;
    let quiescent = !opts.isolatedGroup;
    const unitStdout = opts.captureUnitOutput ? new BoundedUnitProcessOutput() : null;
    const unitStderr = opts.captureUnitOutput ? new BoundedUnitProcessOutput() : null;
    child.stdout?.on('data', (d: Buffer) => { stdout = tail(stdout + d.toString()); unitStdout?.append(d); });
    child.stderr?.on('data', (d: Buffer) => { stderr = tail(stderr + d.toString()); unitStderr?.append(d); });
    let hard: NodeJS.Timeout | undefined;
    let closeWait: NodeJS.Timeout | undefined;
    const signalTree = (pids: number[], sig: NodeJS.Signals) => {
      for (const p of pids) { try { process.kill(p, sig); } catch { /* @silent-fallback-ok: already gone */ } }
    };
    // runVerifyMain is the leader of its service-created process group. A failed
    // `ps` or a non-leader caller is unknown, never permission to start full lanes.
    // The last group read was ended by its own ps timeout: an unknown group, not a live one.
    let groupReadDeadlineKilled = false;
    let groupReadUnknown = false;
    let groupLeftover = '';
    const groupMembers = (timeout = GROUP_READ_PS_TIMEOUT_MS, purpose: 'cleanup' | 'confirm' = 'cleanup'): number[] | null => {
      if (!opts.isolatedGroup) return [];
      groupReadDeadlineKilled = false;
      try {
        const output = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,pgid=,comm='], { encoding: 'utf-8', timeout });
        const lines = output.split('\n').filter((line) => line.trim());
        const rows = lines.map((line) => line.trim().match(/^(\d+)\s+(\d+)\s+(\d+)\s+(.+)$/)).filter((m): m is RegExpMatchArray => !!m);
        const leader = rows.some((m) => Number(m[1]) === process.pid && Number(m[3]) === process.pid);
        const left = rows.filter((m) => Number(m[3]) === process.pid && Number(m[1]) !== process.pid
          // The listing's own `ps`. macOS prints a name in brackets when it cannot read that process's arguments.
          && !(Number(m[2]) === process.pid && ['ps', '(ps)'].includes(path.basename(m[4]))));
        groupLeftover = left.map((m) => path.basename(m[4])).join(', ').slice(0, 200);
        const members = left.map((m) => Number(m[1]));
        // Preserve cleanup's original leader requirement and signal targets.
        if (purpose === 'cleanup') return leader ? members : null;
        // A partial listing can disprove emptiness, but can never prove it.
        if (members.length > 0) return members;
        return leader && rows.length === lines.length ? [] : null;
      } catch (err) { groupReadDeadlineKilled = killedByOwnTimeout(err); return null; }
    };
    const groupAlive = () => { const members = groupMembers(); return members === null || members.length > 0; };
    const signalGroup = (sig: NodeJS.Signals) => {
      const members = groupMembers();
      if (members) signalTree(members, sig);
      else if (child.pid) signalTree([child.pid], sig);
    };
    // Stop the child AND its descendants (vitest workers, test subprocesses): a descendant that
    // survives the parent would otherwise hold the pipes open and the wait would never end.
    // The SIGKILL escalation is NOT cancelled when the process settles: closing the parent's
    // pipes says nothing about a descendant that ignored SIGTERM with its own stdio.
    // Once the process has exited its pid may be reused and its descendants are re-parented,
    // so nothing is signalled by pid then (the service's process-group sweep at the end of the
    // run still reaches them); only the bounded wait below applies.
    // The SIGKILL goes only to a pid whose start time is unchanged since the snapshot, so a pid
    // the system reused during the grace period is signalled only if the replacement also has the
    // same start second and command (not credible with sequential pid allocation).
    const stop = () => {
      if (exited || !child.pid) { armCloseWait(); return; }
      if (opts.isolatedGroup) {
        signalGroup('SIGTERM');
        hard = setTimeout(() => signalGroup('SIGKILL'), KILL_GRACE_MS);
        hard.unref?.();
        return;
      }
      const before = descendantPids(child.pid);
      signalTree([child.pid, ...before.map((d) => d.pid)], 'SIGTERM');
      hard = setTimeout(() => {
        const now = psSnapshot();
        if (!now) { if (!exited) signalTree([child.pid!], 'SIGKILL'); return; }
        const same = (d: { pid: number; start: string }) => now.get(d.pid)?.start === d.start;
        const later = exited ? [] : descendantPids(child.pid!, now);
        signalTree([...(exited ? [] : [child.pid!]), ...before.filter(same).map((d) => d.pid), ...later.map((d) => d.pid)], 'SIGKILL');
      }, KILL_GRACE_MS);
      hard.unref?.();
    };
    // After a stop, once the process has exited, wait at most CLOSE_AFTER_EXIT_MS for its pipes.
    const armCloseWait = () => {
      if (closeWait || settled || !exited) return;
      closeWait = setTimeout(() => {
        child.stdout?.destroy();
        child.stderr?.destroy();
        done(exitStatus, exitSignal);
      }, CLOSE_AFTER_EXIT_MS);
    };
    let exitStatus: number | null = null;
    let exitSignal: string | null = null;
    const atDeadline = () => {
      if (aborted) return;
      let more = 0;
      // A program that has ended gets no more time: stop() then ends the wait for what still holds its output open.
      if (!exited) try { more = opts.moreTimeMs?.() ?? 0; } catch { /* @silent-fallback-ok: no answer is no more time */ }
      if (more > 0) { timer = setTimeout(atDeadline, more); return; }
      deadlineKilled = true;
      stop();
    };
    let timer = setTimeout(atDeadline, Math.max(1, opts.deadlineMs));
    // Stopped by the run (a sibling lane already failed): the same stop as a deadline.
    const onAbort = () => {
      if (deadlineKilled || aborted) return;
      aborted = true;
      stop();
    };
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    const done = (status: number | null, signal: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (closeWait) clearTimeout(closeWait);
      opts.signal?.removeEventListener('abort', onAbort);
      const unitOutput = unitStdout && unitStderr && (status !== 0 || signal)
        ? { stdout: unitStdout.snapshot(), stderr: unitStderr.snapshot() }
        : undefined;
      resolve({ status, signal, stdout, stderr, deadlineKilled, ...(unitOutput ? { unitOutput } : {}), ...(aborted ? { aborted: true } : {}), pid: child.pid ?? null, ...(opts.isolatedGroup ? { quiescent } : {}), ...(groupReadUnknown ? { groupReadUnknown: true as const } : {}), ...(opts.isolatedGroup && !quiescent && groupReadDeadlineKilled ? { groupReadDeadlineKilled: true as const } : {}), ...(opts.isolatedGroup && !quiescent && !groupReadUnknown && groupLeftover ? { groupLeftover } : {}) });
    };
    child.on('close', (status, signal) => {
      if (!opts.isolatedGroup) { done(status ?? null, signal ?? null); return; }
      // Closing the direct child's pipes does not prove its workers exited. The
      // verifier's own group is the service's cancellation scope and must be empty
      // (apart from this process) before admitting a full-suite lane.
      void (async () => {
        if (hard) clearTimeout(hard);
        if (groupAlive()) signalGroup('SIGTERM');
        const until = Date.now() + KILL_GRACE_MS;
        while (groupAlive() && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
        if (groupAlive()) signalGroup('SIGKILL');
        const waitUntilGone = async () => {
          const killUntil = Date.now() + CLOSE_AFTER_EXIT_MS;
          while (groupAlive() && Date.now() < killUntil) await new Promise((r) => setTimeout(r, 100));
        };
        await waitUntilGone();
        const look = () => confirmGroupEmpty((timeout) => groupMembers(timeout, 'confirm'));
        let finalGroup = look();
        // A worker the reads above missed (one just starting or ending under load) is killed and
        // the group is looked at once more. It is never only waited for, and there is no third look.
        // Only pids from a listing that shows us as the leader are signalled.
        if (finalGroup === 'live') {
          signalTree(groupMembers() ?? [], 'SIGKILL');
          await waitUntilGone();
          finalGroup = look();
        }
        groupReadUnknown = finalGroup === 'unknown';
        quiescent = finalGroup === 'empty';
        done(status ?? null, signal ?? null);
      })();
    });
    child.on('exit', (status, signal) => {
      exited = true;
      exitStatus = status ?? null;
      exitSignal = signal ?? null;
      if (aborted || deadlineKilled) armCloseWait();
    });
    child.on('error', (e) => { stderr = tail(stderr + String(e.message)); done(null, null); });
  });
}

/**
 * Reads at most `maxBytes` of a regular file. Opened with O_NOFOLLOW (a symlink is refused) and
 * O_NONBLOCK (a FIFO or device never stalls the open), then checked on the open descriptor, so
 * what is read is what was checked. Reads up to `maxBytes + 1` bytes: one more byte means the file
 * is over the limit, however its size changed since it was written. Returns the raw bytes (not
 * decoded text), so what is kept is byte-identical to the source.
 */
export function readRegularBounded(p: string, maxBytes: number): { data: Uint8Array; bytes: number } | { skipped: 'over' | 'not-regular' | 'unreadable' } {
  let fd: number | null = null;
  try {
    fd = fs.openSync(p, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK | fs.constants.O_NOCTTY);
    if (!fs.fstatSync(fd).isFile()) return { skipped: 'not-regular' };
    const limit = Math.max(0, Math.floor(maxBytes));
    const buf = Buffer.alloc(limit + 1);
    let total = 0;
    while (total < buf.length) {
      const n = fs.readSync(fd, buf, total, buf.length - total, null);
      if (n === 0) break;
      total += n;
    }
    if (total > limit) return { skipped: 'over' };
    // The bytes exactly as read: never decoded, so a cut-off character or binary content is kept byte for byte.
    const data = Buffer.from(buf.subarray(0, total));
    return { data, bytes: data.byteLength };
  } catch {
    return { skipped: 'unreadable' }; // @silent-fallback-ok: the caller names every skipped report in its log event
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch { /* @silent-fallback-ok: closing a read-only descriptor */ } }
  }
}

/** `verifyRoot` is `<agentHome>/.worktrees/.verify` of the agent running the verify. */
export function realSeams(log: (event: Record<string, unknown>) => void, verifyRoot: string, opts?: { onDegrade?: (event: RunDegradation) => void; attemptToken?: string }): OrchestratorSeams {
  const lanePrefix = runTempPrefix(opts?.attemptToken);
  return {
    git: (args, opts) => realGit(args, opts, verifyRoot),
    exec: realExec,
    keepUnitTranscripts: async (input) => {
      const directory = path.join(verifyRoot, 'unit-failure-diagnostics');
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      const state = fs.lstatSync(directory);
      if (!state.isDirectory() || (process.platform !== 'win32' && (state.mode & 0o077) !== 0)) {
        throw new Error('Unit diagnostic directory is not private');
      }
      const name = `${String(input.startedAtMs).padStart(13, '0')}-${randomUUID()}.json`;
      const target = path.join(directory, name);
      fs.writeFileSync(target, JSON.stringify({ version: 1, ...input }) + '\n', { mode: 0o600, flag: 'wx' });
      try {
        const prior = fs.readdirSync(directory, { withFileTypes: true })
          .filter((entry) => entry.name !== name && entry.isFile() && /^\d{13}-[a-f0-9-]{36}\.json$/.test(entry.name))
          .map((entry) => entry.name).sort();
        for (const expired of prior.slice(0, -7)) {
          await removeScopedTree(path.join(directory, expired), verifyRoot);
        }
      } catch {
        log({ event: 'unit-transcript-retention-failed' });
      }
      return target;
    },
    fs: {
      exists: (p) => fs.existsSync(p),
      mkdirp: (p) => { fs.mkdirSync(p, { recursive: true }); },
      writeFile: (p, data, options) => { fs.writeFileSync(p, data, options); },
      readFile: (p) => { try { return fs.readFileSync(p, 'utf-8'); } catch { return null; } },
      size: (p) => { try { const st = fs.statSync(p); return st.isFile() ? st.size : null; } catch { return null; } }, // @silent-fallback-ok: absent or unreadable ⇒ no history
      mkdtemp: (prefix) => {
        // A lane temp folder is named for this run (runTempPrefix), so the sweep can remove it once the run is gone.
        const asked = prefix.startsWith(TEMP_PREFIX) ? prefix : TEMP_PREFIX + prefix;
        const full = asked === 'lv-tmp-' ? lanePrefix : asked;
        const dir = fs.mkdtempSync(path.join(localVerifyTempRoot(), full));
        if (full.startsWith('lv-tmp-')) markTempOwner(dir, verifyRoot);
        return dir;
      },
      readRegularBounded: (p, maxBytes) => readRegularBounded(p, maxBytes),
      removeTree: (p) => removeScopedTree(p, verifyRoot),
      // Directories only: a stray file in runs/ (a .DS_Store) is not a checkout to keep and list.
      list: (p) => { try { return fs.readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { return null; } }, // @silent-fallback-ok: unreadable ⇒ nothing to sweep
      realpath: (p) => { try { return fs.realpathSync(p); } catch { return null; } }, // @silent-fallback-ok: unresolvable ⇒ compare the literal path
      tempRoot: () => localVerifyTempRoot(),
      ownsTemp: (dir) => tempOwnedBy(dir, verifyRoot),
      dirMtimeMs: (p) => { try { const st = fs.lstatSync(p); return st.isDirectory() ? st.mtimeMs : null; } catch { return null; } }, // @silent-fallback-ok: unreadable ⇒ kept
      // One process view for the whole sweep: the scans (lsof, ps) are taken once and reused
      // for every candidate within the next 10 s, not once per candidate.
      inUse: (dir) => runCheckoutInUse(dir, processView()),
      runsAlive: () => { const view = readProcessView(); return (tokenPrefix) => runTokenAlive(tokenPrefix, view); },
      // Read fresh: the attempt sweep asks again just before each removal.
      inUseNow: (dir) => runCheckoutInUse(dir, readProcessView()),
      treeSize: (dir) => {
        try {
          const out = execFileSync('du', ['-sk', dir], { encoding: 'utf-8', timeout: 15_000, stdio: ['ignore', 'pipe', 'ignore'] });
          const kib = parseInt(out.split(/\s/)[0], 10);
          return Number.isFinite(kib) ? kib * 1024 : null;
        } catch { return null; } // @silent-fallback-ok: unreadable ⇒ listed without a size
      },
    },
    // The run child owns no DegradationReporter (a second process writing the server's
    // degradations.json would race it, and the server never reads that file): the event
    // goes to the run log here and, through onDegrade, into the result the server reads.
    degrade: (event) => { log({ event: 'degradation', ...event }); opts?.onDegrade?.(event); },
    // The borrowed helper's loopback proxy on this machine's own server (spec local-verify-borrowed-slices-count.md, F).
    borrowedProxy: (b) => loopbackProxy(b.port, b.token),
    now: () => Date.now(),
    sleep: (ms) => new Promise((r) => { setTimeout(r, ms); }),
    foreignSuiteHolders: (ours) => {
      try {
        return getHostTestRunnerSemaphore().status({ includeRecentEvents: false }).liveHolders
          .filter((h) => !ours.has(h.pid) && h.pid !== process.pid)
          .map((h) => ({ pid: h.pid }));
      } catch {
        // @silent-fallback-ok: an unreadable holders file is "no observation"; the bound is watch-only.
        return [];
      }
    },
    holdSuiteSlot: () => holdSuiteSlot(log),
    holdPairedSlot: (tag) => holdSuiteSlot(log, tag),
    log,
    importGraph: (files) => runtimeImportGraph(files),
    testsReaching: (runDir, tests, sources) => testsReaching(runDir, tests, sources),
    runtimeReach: (runDir, rel, changed) => testSideRuntimeReach(runDir, rel, changed),
    unhandledErrorsReporter: installedUnhandledErrorsReporter,
    reapLeftovers: (prefixes, o) => reapLeftovers(realReapDeps(), prefixes, o),
    // The server pid comes from the machine agent registry: this child is not the server and,
    // under the performance-cores launchd job, not the server's child (process.ppid is launchd).
    sampleHost: async (agentHome) => {
      let cpuLoad1: number | null = null;
      try { const l = os.loadavg()[0]; cpuLoad1 = Number.isFinite(l) ? l : null; } catch { /* @silent-fallback-ok: no load average reads as unknown */ }
      return { ...(await sampleHostNow({ serverPid: () => registryServerPid(agentHome) })), cpuLoad1 };
    },
  };
}

/** One already-running ordinary suite may finish before the verifier's lane phase. */
const SUITE_SLOT_ACQUIRE_MS = 45 * 60_000;

/**
 * One full-suite slot for a verify's lane phase, held by the verify child process
 * (runVerifyMain). The lanes are its children, so the bound's ancestry check nests each
 * lane's own request under this slot; if the verify process dies, the slot is reclaimed
 * with it (dead pid).
 * Busy (another suite holds it) or an internal error of the bound ⇒ 'busy': the verify
 * re-queues without counting an attempt. A fail-open admit (the bound cannot confirm a
 * host-local disk) ⇒ null: the lanes run, and their own requests fail open the same way.
 */
async function holdSuiteSlot(log: (event: Record<string, unknown>) => void, verifySlot?: string): Promise<(() => void) | 'busy' | null> {
  const sem = getHostTestRunnerSemaphore();
  const priorityKey = `local-verify-child:${process.pid}`;
  let lastRenewedAt = 0;
  const renewPriority = (): void => {
    if (Date.now() - lastRenewedAt < 30_000) return;
    try {
      sem.setMergeGatePriority(priorityKey, true);
      lastRenewedAt = Date.now();
    } catch (e) {
      log({ event: 'suite-priority-error', detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
    }
  };
  renewPriority();
  try {
    const out = await sem.acquire({
      lane: 'suite', runClass: 'background', priority: 'merge-gate',
      ...(verifySlot === undefined ? { budgetMs: SUITE_SLOT_ACQUIRE_MS } : { verifySlot, budgetMs: 0 }),
      onWaitTick: renewPriority,
    });
    if (out.kind !== 'acquired') {
      log({ event: 'suite-slot', outcome: 'fail-open-admit', cause: out.cause });
      return verifySlot === undefined ? null : 'busy';
    }
    log({ event: 'suite-slot', outcome: 'acquired', wouldBlock: out.wouldBlock });
    let released = false;
    return () => {
      if (released) return;
      released = true;
      try { sem.release(out.id); } catch (e) {
        // @silent-fallback-ok: a failed release is reclaimed by the bound (dead pid / TTL); logged.
        log({ event: 'suite-slot', outcome: 'release-failed', detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
      }
    };
  } catch (e) {
    if (e instanceof TestRunnerCapacityTimeoutError || e instanceof TestRunnerStormCeilingError) {
      log({ event: 'suite-slot', outcome: 'busy' });
      return 'busy';
    }
    // An internal error of the bound: re-queue rather than run four lane processes that
    // would each wait for the same cap-1 slot (a false failure). The starved signal covers
    // a bound that keeps failing.
    log({ event: 'suite-slot', outcome: 'error', detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
    return 'busy';
  } finally {
    try { sem.setMergeGatePriority(priorityKey, false); } catch (e) {
      log({ event: 'suite-priority-error', detail: e instanceof Error ? e.message.slice(0, 200) : String(e) });
    }
  }
}

/**
 * Whether a running process uses a run checkout: its working folder is inside
 * it (lsof) or its command line names it (ps). null when either cannot be read,
 * which the orphan sweep treats as in use (disk-steward §5).
 */
export interface ProcessView {
  /** `lsof -w -d cwd -Fn` output: one `n<path>` line per process working folder. */
  cwds: string;
  /** `ps -axww -o command=` output: one command line per process. */
  cmds: string;
}

/** The running processes' working folders and command lines; null when either cannot be read. */
export function readProcessView(): ProcessView | null {
  try {
    const cwds = execFileSync('lsof', ['-w', '-d', 'cwd', '-Fn'], { encoding: 'utf-8', timeout: 15_000, maxBuffer: 32 * 1024 * 1024 });
    const cmds = execFileSync('ps', ['-axww', '-o', 'command='], { encoding: 'utf-8', timeout: 15_000, maxBuffer: 64 * 1024 * 1024 });
    return { cwds, cmds };
  } catch {
    return null; // @silent-fallback-ok — no process view ⇒ the sweep keeps every checkout
  }
}

const PROCESS_VIEW_TTL_MS = 10_000;
let cachedProcessView: { at: number; view: ProcessView | null } | null = null;
/** The process view, read at most once per 10 s so one sweep scans once for all its candidates. */
function processView(): ProcessView | null {
  if (!cachedProcessView || Date.now() - cachedProcessView.at > PROCESS_VIEW_TTL_MS) cachedProcessView = { at: Date.now(), view: readProcessView() };
  return cachedProcessView.view;
}

export function runCheckoutInUse(dir: string, view: ProcessView | null = readProcessView()): boolean | null {
  if (view === null) return null;
  let real = dir;
  try { real = fs.realpathSync(dir); } catch { /* @silent-fallback-ok: compare the literal path */ }
  for (const line of view.cwds.split('\n')) {
    if (line.charCodeAt(0) !== 110) continue;
    const p = line.slice(1);
    if (p === real || p.startsWith(real + path.sep) || p === dir || p.startsWith(dir + path.sep)) return true;
  }
  for (const c of view.cmds.split('\n')) {
    if (c.includes(real + path.sep) || c.includes(dir + path.sep) || c.endsWith(real) || c.endsWith(dir)) return true;
  }
  return false;
}
