/**
 * A vitest reporter the verifier adds to every lane and isolation re-run (trusted side: it
 * is loaded from the installed server's own dist by absolute path, never from the PR).
 *
 * vitest's JSON reporter does not include unhandled errors, and vitest exits 1 for both a
 * failed test and an unhandled error, so the exit code alone cannot say which happened.
 * This reporter writes the unhandled-error count (and the first few messages, bounded) to
 * the file named by LOCAL_VERIFY_UNHANDLED_ERRORS_FILE, so the orchestrator never lets an
 * isolation re-run hide an unhandled error (spec Throughput budget, flaky files).
 */

import fs from 'node:fs';

export interface UnhandledErrorsFile {
  v: 1;
  unhandledErrors: number;
  messages: string[];
}

/**
 * The cause each red file's JSON report entry leaves out, written to its own sidecar file next to the
 * errors file (`<errors file>` + FILE_CAUSES_SUFFIX) so it can never change how the errors file is
 * read. vitest's JSON reporter carries only the FILE's own first error, so a hook that fails inside a
 * `describe` (the suite fails, every test passed) or an unhandled error raised while a file ran gives
 * a red file with no message (2026-12-12 main checks: feedback-execute-lifecycle and
 * job-launch-lifecycle, "file-level failure ... 7 passed", cause unknown). One entry per file, first
 * line only, bounded. Forensics only: it never feeds a verdict.
 */
export interface FileCausesFile {
  v: 1;
  fileCauses: FileCause[];
  /** False when a cause was left out (over the entry cap, or a path over the length cap): a file
   *  missing from `fileCauses` is then unknown, not causeless. */
  complete: boolean;
}

export const FILE_CAUSES_SUFFIX = '.causes.json';

export interface FileCause {
  /** The test file as vitest named it (absolute filepath, or root-relative for an unhandled error). */
  file: string;
  /** e.g. `hook or suite error in "describe name": Error: boom` or `Unhandled Rejection: TypeError: x`. */
  cause: string;
}

export const FILE_CAUSES_MAX = 10;
const CAUSE_CHARS = 240;
const CAUSE_PATH_CHARS = 300;

interface ErrorLike { name?: unknown; message?: unknown; type?: unknown; VITEST_TEST_PATH?: unknown }
interface SuiteLike { type?: string; name?: unknown; filepath?: unknown; mode?: string; result?: { state?: string; errors?: unknown[] }; tasks?: SuiteLike[] }

/** `Name: first non-empty line of the message`, bounded. */
function errorHead(e: unknown): string {
  const x = (e && typeof e === 'object' ? e : { message: e }) as ErrorLike;
  const line = String(x.message ?? '').split('\n').map((l) => l.trim()).find(Boolean) ?? '(empty message)';
  const name = typeof x.name === 'string' && x.name && !line.startsWith(x.name) ? `${x.name}: ` : '';
  return `${name}${line}`;
}

/** The first suite (the file itself included) that holds its own error: a failed hook or suite body. */
function firstSuiteError(task: SuiteLike, depth = 0): { suite: string; error: unknown } | null {
  if (depth > 50) return null;
  const errs = task.result?.errors;
  if (Array.isArray(errs) && errs.length > 0) return { suite: depth === 0 ? '(file level)' : String(task.name ?? ''), error: errs[0] };
  for (const t of task.tasks ?? []) {
    if (t?.type !== 'suite') continue;
    const found = firstSuiteError(t, depth + 1);
    if (found) return found;
  }
  return null;
}

function hasFailedTest(task: SuiteLike, depth = 0): boolean {
  if (depth > 50) return false;
  return (task.tasks ?? []).some((t) => t?.type === 'suite' ? hasFailedTest(t, depth + 1) : t?.result?.state === 'fail');
}

/**
 * One cause per red file with no failed test, and per file an unhandled error was tied to. A real
 * cause wins over the placeholder: a suite or hook error first, then an unhandled error vitest
 * attributed to the file, and only then 'no error on the file or any suite'. Bounded in entries
 * and cause length. A path over the length cap is left out, never truncated (a cut path would name
 * no file, or the wrong one). `seen.complete` turns false when anything is left out.
 */
export function fileCausesOf(files: unknown, errors: unknown[], seen: { complete: boolean } = { complete: true }): FileCause[] {
  const causes = new Map<string, string>();
  const bound = (s: string, n: number) => s.length > n ? `${s.slice(0, n - 1)}…` : s;
  const add = (file: string, cause: string) => {
    if (causes.has(file)) return;
    if (file.length > CAUSE_PATH_CHARS || causes.size >= FILE_CAUSES_MAX) { seen.complete = false; return; }
    causes.set(file, bound(cause, CAUSE_CHARS));
  };
  const silent: string[] = [];
  for (const f of Array.isArray(files) ? files as SuiteLike[] : []) {
    if (!f || typeof f.filepath !== 'string' || f.result?.state !== 'fail' || hasFailedTest(f)) continue;
    const found = firstSuiteError(f);
    if (found) add(f.filepath, `hook or suite error in ${JSON.stringify(found.suite)}: ${errorHead(found.error)}`);
    else silent.push(f.filepath);
  }
  for (const e of errors) {
    const x = (e && typeof e === 'object' ? e : {}) as ErrorLike;
    if (typeof x.VITEST_TEST_PATH !== 'string' || !x.VITEST_TEST_PATH) continue;
    add(x.VITEST_TEST_PATH, `${typeof x.type === 'string' && x.type ? x.type : 'Unhandled error'}: ${errorHead(e)}`);
  }
  for (const file of silent) {
    if (![...causes.keys()].some((k) => k === file || file.endsWith(`/${k}`))) add(file, 'no error on the file or any suite');
  }
  return [...causes].map(([file, cause]) => ({ file, cause }));
}

/**
 * In-flight progress (deadline forensics, throughput brainstorm 2026-11-12 E2): when a lane
 * hits its deadline the JSON report is never written, so nobody could say which test files
 * were still running at the kill (13 of 15 deadline errors in 24 h, all unexplained). The
 * reporter keeps a small, throttled snapshot of the files that started and have not finished
 * in LOCAL_VERIFY_PROGRESS_FILE. Metadata only: it never feeds a verdict.
 */
export interface ProgressFile {
  v: 1;
  writtenAt: number;
  finishedFiles: number;
  /** Oldest first, at most PROGRESS_MAX_FILES. */
  running: Array<{ file: string; startedAt: number }>;
}

export const PROGRESS_MAX_FILES = 10;
const PROGRESS_EVERY_MS = 5_000;

interface TaskLike { type?: string; filepath?: string; file?: { filepath?: string }; result?: { state?: string } }

export default class LocalVerifyUnhandledErrorsReporter {
  private ctx: { state?: { idMap?: Map<string, TaskLike> } } | null = null;
  private readonly started = new Map<string, number>();
  private readonly finished = new Set<string>();
  private lastWrite = 0;

  onInit(ctx: unknown): void {
    this.ctx = (ctx ?? null) as typeof this.ctx;
  }

  onTaskUpdate(packs: unknown[] = []): void {
    const out = process.env.LOCAL_VERIFY_PROGRESS_FILE;
    if (!out) return;
    const idMap = this.ctx?.state?.idMap;
    const now = Date.now();
    for (const pack of packs) {
      const [id, result] = (Array.isArray(pack) ? pack : []) as [unknown, { state?: string } | undefined];
      const task = typeof id === 'string' ? idMap?.get(id) : undefined;
      const file = task?.filepath ?? task?.file?.filepath;
      if (!file || this.finished.has(file)) continue;
      if (!this.started.has(file)) this.started.set(file, now);
      // The file task itself reaching a terminal state ends the file.
      const isFileTask = typeof task?.filepath === 'string';
      const state = result?.state ?? task?.result?.state;
      if (isFileTask && (state === 'pass' || state === 'fail' || state === 'skip' || state === 'todo')) {
        this.finished.add(file);
        this.started.delete(file);
      }
    }
    if (now - this.lastWrite >= PROGRESS_EVERY_MS) this.writeProgress(out, now);
  }

  private writeProgress(out: string, now: number): void {
    this.lastWrite = now;
    const body: ProgressFile = {
      v: 1,
      writtenAt: now,
      finishedFiles: this.finished.size,
      running: [...this.started.entries()].sort((a, b) => a[1] - b[1]).slice(0, PROGRESS_MAX_FILES)
        .map(([file, startedAt]) => ({ file, startedAt })),
    };
    try {
      fs.writeFileSync(`${out}.tmp`, JSON.stringify(body));
      fs.renameSync(`${out}.tmp`, out);
    } catch { /* @silent-fallback-ok: forensics only; a missed snapshot never affects a verdict */ }
  }

  onFinished(files?: unknown, errors: unknown[] = []): void {
    // The process's tests are over: write one last progress snapshot outside the throttle, with
    // nothing running and every started file counted as finished. Without it a completion inside
    // the 5-second throttle leaves a snapshot that still lists finished files as running, and a
    // reader that judges progress from these files (a helper's attempt past its review point,
    // docs/specs/local-verify-peer-works-through-restart.md E) would size its stall window on
    // them. A process that is killed never gets here, and its snapshot stays as the forensics want it.
    const progress = process.env.LOCAL_VERIFY_PROGRESS_FILE;
    if (progress) {
      for (const file of this.started.keys()) this.finished.add(file);
      this.started.clear();
      this.writeProgress(progress, Date.now());
    }
    const out = process.env.LOCAL_VERIFY_UNHANDLED_ERRORS_FILE;
    if (!out) return;
    const body: UnhandledErrorsFile = {
      v: 1,
      unhandledErrors: errors.length,
      messages: errors.slice(0, 5).map((e) => String((e as { message?: unknown })?.message ?? e).slice(0, 400)),
    };
    fs.writeFileSync(out, JSON.stringify(body));
    // The causes go to their own file, so the errors file above is byte-for-byte what it was.
    try {
      const seen = { complete: true };
      const fileCauses = fileCausesOf(files, errors, seen);
      const causes: FileCausesFile = { v: 1, fileCauses, complete: seen.complete };
      fs.writeFileSync(`${out}${FILE_CAUSES_SUFFIX}`, JSON.stringify(causes));
    } catch { /* @silent-fallback-ok: forensics only; a missing causes file reads as unknown */ }
  }
}

/** Parse the file the reporter wrote; null when absent or unreadable (unknown ⇒ never re-run). */
export function readUnhandledErrors(text: string | null, requireEmptyMessagesForZero = false): number | null {
  if (text === null) return null;
  try {
    const o = JSON.parse(text) as Partial<UnhandledErrorsFile>;
    if (requireEmptyMessagesForZero && o.unhandledErrors === 0
      && (!Array.isArray(o.messages) || o.messages.length !== 0)) return null;
    return o.v === 1 && Number.isInteger(o.unhandledErrors) && (o.unhandledErrors as number) >= 0 ? (o.unhandledErrors as number) : null;
  } catch {
    return null;
  }
}

/**
 * The per-file causes the reporter wrote to its causes file, keyed by root-relative path (first cause
 * per file wins), and whether that list is complete; null when the file is absent, unreadable or too
 * large (the reporter's view is then unknown).
 */
export function readFileCauses(text: string | null, root: string): { causes: Map<string, string>; complete: boolean } | null {
  if (text === null || text.length > 64 * 1024) return null;
  try {
    const o = JSON.parse(text) as Partial<FileCausesFile> | null;
    if (o?.v !== 1 || !Array.isArray(o.fileCauses)) return null;
    const prefix = root.endsWith('/') ? root : `${root}/`;
    const causes = new Map<string, string>();
    for (const c of o.fileCauses.slice(0, FILE_CAUSES_MAX)) {
      if (typeof c?.file !== 'string' || typeof c?.cause !== 'string') continue;
      const file = c.file.startsWith(prefix) ? c.file.slice(prefix.length) : c.file;
      if (!causes.has(file)) causes.set(file, c.cause.slice(0, CAUSE_CHARS));
    }
    return { causes, complete: o.complete === true && o.fileCauses.length <= FILE_CAUSES_MAX };
  } catch { // @silent-fallback-ok: an unparseable causes file reads as unknown (null); forensics only, never a verdict
    return null;
  }
}

/**
 * The vitest worker RPC timeouts that say only that the main process answered a worker late
 * under load: the task-update report, and the snapshot-saved report every test file sends at its
 * end (Studio main 6c03b98f, 12 Dec 2026: the unit lane exited 1 with zero failed tests and only
 * 'Timeout calling "snapshotSaved"'; it replaces the stale pull request #3929).
 */
export const WORKER_RPC_TIMEOUT_MESSAGES: ReadonlySet<string> = new Set([
  '[vitest-worker]: Timeout calling "onTaskUpdate"',
  '[vitest-worker]: Timeout calling "snapshotSaved"',
]);

/** The count when every recorded error is one of the worker RPC timeouts above (complete list), or null. */
export function readTaskUpdateTimeouts(text: string | null): number | null {
  if (text === null || text.length > 16 * 1024) return null;
  try {
    const report = JSON.parse(text) as Partial<UnhandledErrorsFile> | null;
    if (report?.v !== 1 || !Array.isArray(report.messages) || report.messages.length === 0 || report.messages.length > 5
        || report.messages.length !== report.unhandledErrors) return null;
    return report.messages.every(message => typeof message === 'string' && WORKER_RPC_TIMEOUT_MESSAGES.has(message))
      ? report.messages.length
      : null;
  } catch {
    return null;
  }
}

/** How long ago a test file or a single case last reported; null when the snapshot is absent or malformed. */
export function progressQuietMs(text: string | null, now: number): number | null {
  try {
    const o = JSON.parse(text ?? 'null') as Partial<ProgressFile> | null;
    return o?.v === 1 && typeof o.writtenAt === 'number' && Number.isFinite(o.writtenAt) ? Math.max(0, now - o.writtenAt) : null;
  } catch { return null; } // @silent-fallback-ok: unreadable is no sign of progress
}

/** Parse a progress snapshot; null when absent or malformed. File paths are made relative to `root`. */
export function readProgress(text: string | null, root: string, now: number): { finishedFiles: number; running: Array<{ file: string; seconds: number }> } | null {
  if (text === null) return null;
  try {
    const o = JSON.parse(text) as Partial<ProgressFile>;
    if (o.v !== 1 || !Array.isArray(o.running) || !Number.isInteger(o.finishedFiles)) return null;
    const prefix = root.endsWith('/') ? root : `${root}/`;
    return {
      finishedFiles: o.finishedFiles as number,
      running: o.running.slice(0, PROGRESS_MAX_FILES)
        .filter((r): r is { file: string; startedAt: number } => typeof r?.file === 'string' && typeof r?.startedAt === 'number')
        .map((r) => ({ file: (r.file.startsWith(prefix) ? r.file.slice(prefix.length) : r.file).slice(0, 200), seconds: Math.max(0, Math.round((now - r.startedAt) / 1000)) })),
    };
  } catch {
    return null;
  }
}
