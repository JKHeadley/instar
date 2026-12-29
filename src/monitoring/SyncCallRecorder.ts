/**
 * SyncCallRecorder — names the synchronous child processes that freeze the event loop.
 *
 * Why: agent servers on the Studio, the M5 and the Laptop freeze for 8-64 s at low CPU. The
 * Laptop's native samples show the main thread inside `SyncProcessRunner::Spawn` under timer
 * callbacks, and the Studio's supervisor saw a synchronous-op marker in flight at a restart, but
 * nothing names WHICH child or WHICH caller. Only about a quarter of the server's synchronous
 * spawn call sites go through withSyncOp (118 of 473 in src/), so labelling them one by one
 * would miss most. A CPU profiler is ruled out (SIGPROF + onnxruntime crashed the live server),
 * and an async_hooks window measured 2.3-2.8x slower on a busy loop (Engine, 2026-11-29).
 *
 * How: wrap `child_process.execFileSync`, `spawnSync` and `execSync` once, at server boot, and
 * publish the wrappers to every ES-module importer with `module.syncBuiltinESMExports()` (Node
 * keeps a builtin's named ESM exports in step with its CommonJS object only when told to). The
 * wrapper adds two monotonic clock reads to each call. Only a call that took at least
 * `thresholdMs` (default 250) is recorded, and only then is a stack captured to name the caller.
 *
 * Also timed (24 Dec 2026: the log explained a tenth of the Studio's frozen seconds; a native look showed file questions and
 * program starts): the `fs.*Sync` calls in WRAPPED_FS and `ChildProcess.prototype.spawn`, the start of every asynchronous child.
 * Many short calls freeze the loop as well as one long one, so every five minutes one `sum` line adds all of these calls up
 * per caller; of the calls under 1 ms, too many to name each, about one in 200 names its caller (`shortTop`). The line of a freeze names the largest sums inside it (noteBlockingCall). Calls Node makes itself without the public function (a path resolved inside `realpathSync`) stay unseen.
 *
 * Also timed (25 Dec 2026: 85 of 103 frozen seconds lay in no recorded call, and in half of them the main thread was stuck inside the
 * system): the database calls in WRAPPED_SQL. better-sqlite3 answers in the calling thread, and every database of the process shares
 * the same two prototypes. A line says `sqlRun` and who called, never the query, a value or the file.
 * Unseen: opening a database (a constructor), and `iterate`, whose time is spread over the caller's loop.
 *
 * What a record holds: the function (`execFileSync`/`spawnSync`/`execSync`), the program name
 * ONLY when it is in a fixed list of programs this code starts (else 'other'; every execSync shell
 * string is 'sh'), the duration, and the caller's function name, file basename and line. Never
 * arguments, the command line, paths, the environment or output.
 *
 * Bounds: at most `maxRecordsPerMinute` records written per minute of each kind (child process, timedSync), so
 * one cannot crowd out the other; at most `maxPending` lines of each kind waiting behind a slow or hung append (drops
 * are counted, and each record carries the process's count so far); lines appended asynchronously to
 * `logs/sync-calls.jsonl`, which holds at most `maxBytes`; a full one is renamed to `.1`, replacing the last, and if
 * that fails nothing is appended, so the two files stay bounded and are never read back. `installSyncCallRecorder` writes one start line, a record carries the process's
 * fault count once there is one, and the first failed append warns: an empty log is not read as "no slow call". Signal only: it never
 * changes a call's arguments, result, errors or timing beyond the two clock reads, and any fault in
 * recording is swallowed and counted. Always on; `monitoring.syncCallRecorder.enabled: false`
 * switches it off at the next boot.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { noteBlockingCall } from '../core/eventLoopSpans.js';
import { sharedRecorder, setSharedRecorder } from './timedSync.js';
import type { SyncFsName, FsCallback, FsPathCategory } from './timedSync.js';

export { timedSync, measureSyncFs } from './timedSync.js';

export const SYNC_CALLS_FILE = 'logs/sync-calls.jsonl';

type SyncFnName = 'execFileSync' | 'spawnSync' | 'execSync';
const WRAPPED: SyncFnName[] = ['execFileSync', 'spawnSync', 'execSync'];
/** The synchronous file calls timed on the real `node:fs`; a line names the function and the caller, never the path. */
const WRAPPED_FS = [
  'accessSync', 'appendFileSync', 'closeSync', 'copyFileSync', 'existsSync', 'fdatasyncSync', 'fstatSync', 'fsyncSync', 'lstatSync', 'mkdirSync',
  'openSync', 'readdirSync', 'readFileSync', 'readSync', 'realpathSync', 'renameSync', 'statSync', 'unlinkSync', 'writeFileSync', 'writeSync',
] as const;
type FsFnName = (typeof WRAPPED_FS)[number];
/** better-sqlite3's calls that work in the calling thread: on a statement, and on the database itself. */
const WRAPPED_SQL = { statement: { run: 'sqlRun', get: 'sqlGet', all: 'sqlAll' }, database: { prepare: 'sqlPrepare', exec: 'sqlExec', pragma: 'sqlPragma', close: 'sqlClose' } } as const;
type SqlFnName = 'sqlRun' | 'sqlGet' | 'sqlAll' | 'sqlPrepare' | 'sqlExec' | 'sqlPragma' | 'sqlClose';
type WrappedName = SyncFnName | 'spawn' | FsFnName | SqlFnName;
type AnyFn = (...a: unknown[]) => unknown;

/** Calls of this and more are summed per caller; naming a caller takes some microseconds, so of the shorter ones about every SHORT_STEP-th is named. */
const SUM_MIN_MS = 1;
/** The mean step between two named short calls of one function; each step is random, so a loop of fixed length cannot always meet the same caller. */
const SHORT_STEP = 200;
/** How the line of a freeze names a function's short calls; made once, because they come by the thousand. */
const SHORT_NAME: Partial<Record<WrappedName, string>> = {};
const SUM_EVERY_MS = 5 * 60_000;
const SUM_TOP = 20;
const SUM_MAX_CALLERS = 500;
interface CallSum { calls: number; ms: number }
type CallerSum = CallSum & { fn: string; at: string };

export interface SyncCallRecord {
  /** When the line was made: the end of the call. Its start is `ms` earlier. */
  at: string;
  /** The process that made it: two servers can share the log during a handover. */
  pid: number;
  /** The wrapped child_process or fs function; 'fs' for a `timedSync` site (then `cmd` is its label); 'recorder' for the start line; 'sum' for the summary. */
  fn: WrappedName | 'fs' | SyncFsName | 'recorder' | 'sum';
  cmd: string;
  /** `measureSyncFs` only: the named callback, the path category and the path's last two segments, arbitrary names redacted. */
  callback?: FsCallback;
  pathCategory?: FsPathCategory;
  pathTail?: string[];
  ms: number;
  caller: { fn: string; file: string; line: number } | null;
  /** Records dropped in this process so far: a per-minute cap, the waiting ceiling, a log that cannot be rotated or written. */
  dropped?: number;
  /** `sum` only: the callers with the most time since the last summary; `rest`: the other callers; `short`: the calls under 1 ms, per function;
   * `shortTop`: their callers with the most time, ESTIMATED from the named ones (each counts SHORT_STEP times). */
  sinceMs?: number;
  top?: CallerSum[];
  rest?: CallSum;
  short?: Record<string, CallSum>;
  shortTop?: CallerSum[];
  /** Recording faults in this process so far (a throwing clock or writer, a failed append). */
  faults?: number;
}

export interface SyncCallRecorderOptions {
  projectDir: string;
  thresholdMs?: number;
  maxRecordsPerMinute?: number;
  /** The log's size limit in bytes; a full log becomes the one previous file, `<log>.1`. */
  maxBytes?: number;
  /** Lines of each kind waiting for an append; more are dropped and counted. */
  maxPending?: number;
  now?: () => number;
  /** Monotonic clock in ms (default performance.now). */
  clock?: () => number;
  /** 0 up to 1, for the step between two named short calls (default Math.random). */
  random?: () => number;
  /** Line sink (tests). Default: async append to logs/sync-calls.jsonl with rotation. */
  write?: (line: string) => void;
}

const MAX_NAME = 80;
/** `measureSyncFs` records a check strictly over this, whatever the configured threshold. */
const SLOW_FS_THRESHOLD_MS = 250;

/** A console that throws must never reach the write chain (an unhandled rejection ends the server) or the boot. */
function warnSafely(text: string): void {
  try { console.warn(`[sync-call-recorder] ${text}`); } catch { /* @silent-fallback-ok: there is nowhere left to say it */ }
}

/**
 * A function name as written in source. A name made at run time (a computed key, a defined `name`) can hold anything,
 * so a name of another shape, over 80 characters, or with five digits in a row or 24 characters of hex, is written as '(other)'.
 */
const FN_NAME = /^(?:new |get |set )?(?:[A-Za-z_$][\w$]*|<anonymous>)(?:\.(?:(?:get |set )?#?[A-Za-z_$][\w$]*|<anonymous>|<computed>|<instance_members_initializer>)){0,4}(?: \[as [A-Za-z_$][\w$]*\])?$/;
function safeFnName(name: string): string {
  if (!name) return '(anonymous)';
  return name.length <= MAX_NAME && FN_NAME.test(name) && !/\d{5}|[0-9a-fA-F]{24}/.test(name) ? name : '(other)';
}

/**
 * The ONLY program names ever written: the programs this codebase's synchronous calls really
 * start (from the literal and path-variable first arguments of its execFileSync/spawnSync calls).
 * Anything else is written as 'other', and every shell string (execSync) as 'sh'. There is no
 * parsing of command lines at all, so nothing in a command (an argument, an option value, an
 * environment assignment, a token) can ever reach the log. The caller's function and line
 * already name the call site.
 */
export const KNOWN_PROGRAMS: ReadonlySet<string> = new Set([
  'asdf', 'bash', 'brew', 'bw', 'claude', 'cmd.exe', 'codesign', 'codex', 'cp', 'curl', 'defaults', 'df', 'du',
  'find', 'gemini', 'gh', 'git', 'ioreg', 'kill', 'launchctl', 'loginctl', 'lsof', 'node', 'npm', 'npx',
  'osascript', 'otool', 'plutil', 'pmset', 'powershell.exe', 'ps', 'python3', 'rm', 'secret-tool', 'security',
  'sh', 'sleep', 'sqlite3', 'ssh', 'ssh-keygen', 'sshd', 'sudo', 'sw_vers', 'sysctl', 'systemctl', 'tailscale',
  'tmux', 'top', 'vm_stat', 'which', 'wmic', 'wslpath', 'xattr', 'xcode-select', 'zstd',
]);

/** 'sh' for a shell string; the program's basename only if it is in KNOWN_PROGRAMS; else 'other'. */
export function commandBasename(fn: SyncFnName, first: unknown): string {
  if (fn === 'execSync') return 'sh';
  if (typeof first !== 'string') return 'other';
  const base = first.split(/[\\/]/).filter(Boolean).pop() ?? '';
  return KNOWN_PROGRAMS.has(base) ? base : 'other';
}

/**
 * The first stack frame outside this file and Node's internals: function, file basename, line.
 * With `label`, frames of the labelled function itself, in its own file, are passed over (a site wrapped inside its own method would
 * otherwise only repeat its label), unless there is no other frame.
 */
export function callerFrom(stack: string | undefined, label?: string): SyncCallRecord['caller'] {
  const own = label?.split('.').pop();
  let ownFrame: SyncCallRecord['caller'] = null;
  for (const frame of appFrames(stack)) {
    if (own && (frame.fn === own || frame.fn.endsWith(`.${own}`)) && (!ownFrame || ownFrame.file === frame.file)) { ownFrame ??= frame; continue; }
    return frame;
  }
  return ownFrame;
}

type Frame = NonNullable<SyncCallRecord['caller']>;
const frameText = (f: Frame): string => `${f.fn} ${f.file}:${f.line}`;

/** The frames outside this file, Node's internals and better-sqlite3's own files, innermost first. */
function* appFrames(stack: string | undefined): Generator<Frame> {
  for (const raw of stack?.split('\n').slice(1) ?? []) {
    const line = raw.trim();
    if (!line.startsWith('at ') || line.includes('node:') || /[\\/]better-sqlite3[\\/]/.test(line)) continue; // its transaction() calls BEGIN and COMMIT itself
    const m = line.match(/^at (?:async )?(.*?) \((.*):(\d+):\d+\)$/) ?? line.match(/^at (?:async )?()(.*):(\d+):\d+$/);
    if (!m) continue;
    const file = (m[2] ?? '').split(/[\\/]/).filter(Boolean).pop() ?? '';
    if (/^(?:SyncCallRecorder|timedSync)\.(?:ts|js)$/.test(file)) continue; // this module's and timedSync's own frames
    yield { fn: safeFnName(m[1] ?? ''), file: /^[A-Za-z][\w.-]{0,75}\.(?:[cm]?[jt]s|tsx)$/.test(file) && !/\d{5}/.test(file) ? file : '(other)', line: Number(m[3]) };
  }
}

/**
 * The caller as a sum names it. Dozens of places read a terminal through one helper around `withSyncOp`, so the first frame is the same for
 * all of them (25 Dec 2026: 1,176 calls in five minutes, nobody could see whose): then the helper is named with who asked it.
 * The same for three small helpers that many places share; one asked by another of them is named with the first caller outside the three.
 */
export function sumCallerFrom(stack: string | undefined): string {
  const frames = appFrames(stack);
  const first = frames.next().value;
  if (!first) return '(unknown)';
  const leaf = /(?:^|\.)(?:loadIdentity|assertGraphLocalPath|readAllSessionsCached)$/;
  const second = frames.next().value;
  const wrapped = second && /(?:^|\.)withSyncOp$/.test(second.fn);
  const helper = wrapped ? frames.next().value : first;
  if (!helper) return frameText(first);
  const listed = leaf.test(helper.fn);
  if (!wrapped && !listed) return frameText(first);
  let asker = wrapped ? frames.next().value : second;
  while (listed && asker && leaf.test(asker.fn)) asker = frames.next().value;
  return asker ? `${frameText(helper)} for ${frameText(asker)}` : frameText(helper);
}

// Only literal product components are safe to reproduce. Anything caller-derived
// (accounts, volume names, workspace slugs, transcript IDs) retains its position
// but never its text, including when it happens to contain a recognized suffix.
const SAFE_FS_TAIL = new Set([
  '.instar', 'registry.json', 'port-registry.json', 'registry.json.lock',
  'sessions', 'state', 'archive', 'dead-letter',
]);
function fsPathTail(file: string): string[] {
  return file.split(/[\\/]/).filter(Boolean).slice(-2)
    .map(part => SAFE_FS_TAIL.has(part) ? part : '[redacted]');
}

/** Set on every wrapper function, shared by every loaded copy of this module (two bundles, dist plus src). */
const WRAPPED_MARK = Symbol.for('instar.syncCallRecorder.wrapped');

/** The registered recorder; an object under the shared key whose properties throw counts as none, and an install replaces it. */
function registered(): ReturnType<typeof sharedRecorder> {
  try { return sharedRecorder(); } catch { return null; } // @silent-fallback-ok: see above
}

/** Only a fixed-shape name is ever written as a label; anything else (a path, a message) is 'other'. */
const LABEL = /^[A-Za-z][A-Za-z0-9_]{0,39}(?:\.[A-Za-z][A-Za-z0-9_]{0,39}){0,2}$/;

export class SyncCallRecorder {
  private readonly thresholdMs: number;
  private readonly maxPerMinute: number;
  private readonly maxBytes: number;
  private readonly now: () => number;
  private readonly clock: () => number;
  private readonly random: () => number;
  /** Takes a line; calls `done` once, when it has been appended or given up. */
  private readonly write: (line: string, kind: 'child' | 'timed', done: () => void) => void;
  private readonly file: string;
  private readonly maxPending: number;
  private readonly window = { child: { start: 0, count: 0, pending: 0 }, timed: { start: 0, count: 0, pending: 0 } };
  private readonly warned = new Set<string>();
  private dropped = 0;
  private writes = 0;
  private faults = 0;
  private originals: Array<{ on: Record<string, unknown>; name: string; orig: AnyFn }> = [];
  private target: Record<string, unknown> | null = null;
  /**
   * True inside a wrapped call and while it is being recorded: Node's own functions call each other through the public object
   * (`writeFileSync` calls `openSync`), and a stack formatter may itself read a file. Only the outermost call counts.
   */
  private inside = false;
  private sums = SyncCallRecorder.emptySums(0);
  /** Per function: how many short calls until the next one is named. */
  private readonly untilNamed: Partial<Record<WrappedName, number>> = {};
  private static emptySums(since: number): { since: number; by: Map<string, CallerSum>; rest: CallSum; short: Record<string, CallSum>; shortBy: Map<string, CallerSum> } {
    return { since, by: new Map(), rest: { calls: 0, ms: 0 }, short: {}, shortBy: new Map() };
  }

  constructor(opts: SyncCallRecorderOptions) {
    this.thresholdMs = opts.thresholdMs ?? 250;
    this.maxPerMinute = Math.max(1, opts.maxRecordsPerMinute ?? 60);
    this.maxBytes = Math.max(1, opts.maxBytes ?? 512 * 1024);
    this.maxPending = Math.max(1, opts.maxPending ?? 200);
    this.now = opts.now ?? Date.now;
    this.clock = opts.clock ?? (() => performance.now());
    this.random = opts.random ?? Math.random;
    this.file = path.join(opts.projectDir, SYNC_CALLS_FILE);
    this.write = opts.write ? ((line, _kind, done) => { opts.write!(line); done(); }) : ((line, _kind, done) => this.appendAsync(line, done));
  }

  /** Wrap the functions on `target` and `fsTarget` (default: the real child_process and fs modules). Idempotent. */
  install(target?: Record<string, unknown>, fsTarget?: Record<string, unknown>): this {
    if (this.target) return this;
    // Process-wide guard: the real module is wrapped at most once, whichever instance asks, so a
    // second startServer in one process never stacks wrappers or records each call twice.
    if (!target && registered()) return this;
    const req = createRequire(import.meta.url);
    // First, so that loading the database module is not recorded and does not use up the first minute's lines.
    if (!target) this.wrapSqlite(req);
    const cp = (target ?? req('node:child_process')) as Record<string, unknown>;
    const program = (name: SyncFnName) => (args: unknown[]) => commandBasename(name, args[0]);
    for (const name of WRAPPED) this.replace(cp, name, name, program(name));
    // Every spawn, exec, execFile and fork starts its program here, in the calling thread.
    const proto = (cp.ChildProcess as { prototype?: Record<string, unknown> } | undefined)?.prototype;
    if (proto) this.replace(proto, 'spawn', 'spawn', args => commandBasename('spawnSync', (args[0] as { file?: unknown } | undefined)?.file));
    const files = fsTarget ?? (target ? undefined : req('node:fs') as Record<string, unknown>);
    if (files) for (const name of WRAPPED_FS) this.replace(files, name, name, () => 'fs');
    this.target = cp;
    if (!target) {
      setSharedRecorder(this);
      try { (req('node:module') as { syncBuiltinESMExports?: () => void }).syncBuiltinESMExports?.(); } catch { this.faults += 1; } // @silent-fallback-ok: without the sync only CommonJS callers are measured; never stops the server
    }
    return this;
  }

  /** One empty database in memory is opened to reach the prototype all statements share, and closed again. */
  private wrapSqlite(req: ReturnType<typeof createRequire>): void {
    try {
      const Database = req('better-sqlite3') as { new (file: string): { prepare(sql: string): object; close(): void }; prototype: Record<string, unknown> };
      const db = new Database(':memory:');
      let statement: Record<string, unknown>;
      try { statement = Object.getPrototypeOf(db.prepare('SELECT 1')) as Record<string, unknown>; } finally { db.close(); }
      for (const [key, name] of Object.entries(WRAPPED_SQL.statement)) this.replace(statement, key, name, () => 'sql');
      for (const [key, name] of Object.entries(WRAPPED_SQL.database)) this.replace(Database.prototype, key, name, () => 'sql');
    } catch { this.faults += 1; } // @silent-fallback-ok: counted on every record; without the module only the other calls are measured, never stops the server
  }

  /** Restore the originals (tests). */
  uninstall(): void {
    if (!this.target) return;
    for (const o of this.originals.splice(0)) o.on[o.name] = o.orig;
    if (registered() === this) {
      setSharedRecorder(null);
      try { (createRequire(import.meta.url)('node:module') as { syncBuiltinESMExports?: () => void }).syncBuiltinESMExports?.(); } catch { this.faults += 1; } // @silent-fallback-ok: test-only restore
    }
    this.target = null;
  }

  /** `pending`: places still held by a line whose write has not settled (read-only). */
  stats(): { writes: number; dropped: number; faults: number; pending: number } {
    return { writes: this.writes, dropped: this.dropped, faults: this.faults, pending: this.window.child.pending + this.window.timed.pending };
  }

  /** The monotonic start. A clock that throws must never stop the measured work. */
  startTimed(): number {
    try { return this.clock(); } catch { this.faults += 1; return Number.NaN; } // @silent-fallback-ok: the call runs unmeasured
  }

  /** `timedSync`'s end. */
  endTimed(label: string, t0: number): void {
    this.finish('fs', () => (LABEL.test(label) ? label : 'other'), t0, label);
  }

  /** Never throws: it runs in a finally, where a throw would replace the call's own result. */
  private finish(fn: SyncCallRecord['fn'], cmd: () => string, t0: number, label?: string): void {
    try {
      const ms = this.clock() - t0;
      if (!(ms >= this.thresholdMs)) return;
      this.emit(fn, cmd, ms, label);
    } catch { this.faults += 1; } // @silent-fallback-ok: recording is signal only and must never affect the measured call
  }

  /** One line per process, so a log with no slow call can be told from a recorder that is not there. */
  writeStart(): void {
    try { this.write(JSON.stringify({ at: new Date(this.now()).toISOString(), pid: process.pid, fn: 'recorder', cmd: 'start', ms: 0, caller: null, ...(this.faults > 0 ? { faults: this.faults } : {}) } satisfies SyncCallRecord), 'child', () => {}); } catch { this.faults += 1; } // @silent-fallback-ok: counted; recording never affects the server
  }

  private replace(on: Record<string, unknown>, key: string, name: WrappedName, cmd: (args: unknown[]) => string): void {
    const orig = on[key] as AnyFn | undefined;
    // Not there, or already wrapped by another copy of this module.
    if (typeof orig !== 'function' || (orig as unknown as Record<symbol, unknown>)[WRAPPED_MARK]) return;
    this.originals.push({ on, name: key, orig });
    on[key] = this.wrap(name, orig, cmd);
  }

  private wrap(name: WrappedName, orig: AnyFn, cmd: (args: unknown[]) => string): AnyFn {
    const self = this;
    const wrapped = function (this: unknown, ...args: unknown[]): unknown {
      if (self.inside) return orig.apply(this, args);
      const t0 = self.startTimed();
      self.inside = true;
      try {
        return orig.apply(this, args);
      } finally {
        self.finishWrapped(name, () => cmd(args), t0);
        self.inside = false;
      }
    };
    // Everything the original carries stays on the wrapper: its name, and `realpathSync.native`.
    Object.defineProperties(wrapped, Object.getOwnPropertyDescriptors(orig));
    Object.defineProperty(wrapped, WRAPPED_MARK, { value: true });
    return wrapped;
  }

  /** The end of a wrapped call: one line of its own at the threshold, then into the sums. Never throws. */
  private finishWrapped(name: WrappedName, cmd: () => string, t0: number): void {
    try {
      const ms = this.clock() - t0;
      if (ms >= this.thresholdMs) this.emit(name, cmd, ms);
      if (ms >= 0) this.addToSums(name, ms);
    } catch { this.faults += 1; } // @silent-fallback-ok: recording is signal only and must never affect the measured call
  }

  private addToSums(name: WrappedName, ms: number): void {
    const now = this.now();
    if (!this.sums.since) this.sums.since = now;
    let into: CallSum;
    if (ms < SUM_MIN_MS) {
      into = this.sums.short[name] ??= { calls: 0, ms: 0 };
      const left = (this.untilNamed[name] ?? this.nextStep()) - 1;
      this.untilNamed[name] = left > 0 ? left : this.nextStep();
      const named = left > 0 ? undefined : this.callerSum(this.sums.shortBy, name);
      if (named) { named.calls += SHORT_STEP; named.ms += ms * SHORT_STEP; }
      noteBlockingCall(SHORT_NAME[name] ??= `${name} under 1 ms each`, ms, named?.at);
    } else {
      const caller = this.callerSum(this.sums.by, name);
      noteBlockingCall(`${name} ${caller?.at ?? '(other callers)'}`, ms);
      into = caller ?? this.sums.rest;
    }
    into.calls += 1;
    into.ms += ms;
    if (now - this.sums.since >= SUM_EVERY_MS) this.writeSums(now);
  }

  /** 1 up to 2 * SHORT_STEP - 1, SHORT_STEP on average. */
  private nextStep(): number { return 1 + Math.floor(this.random() * (2 * SHORT_STEP - 1)); }

  /** The sum of the caller of the call being recorded; undefined when the map is full and does not have it. */
  private callerSum(sums: Map<string, CallerSum>, name: WrappedName): CallerSum | undefined {
    let stack: unknown;
    try { stack = new Error().stack; } catch { /* @silent-fallback-ok: a throwing stack formatter leaves the caller unknown */ }
    const at = sumCallerFrom(typeof stack === 'string' ? stack : undefined);
    const key = `${name} ${at}`;
    let sum = sums.get(key);
    if (!sum && sums.size < SUM_MAX_CALLERS) sums.set(key, sum = { fn: name, at, calls: 0, ms: 0 });
    return sum;
  }

  /** One line for the last five minutes or more, written by the first call after them. */
  private writeSums(now: number): void {
    const { since, by, rest, short, shortBy } = this.sums;
    this.sums = SyncCallRecorder.emptySums(now);
    const all = [...by.values()].sort((a, b) => b.ms - a.ms);
    for (const c of all.splice(SUM_TOP)) { rest.calls += c.calls; rest.ms += c.ms; }
    const whole = <T extends CallSum>(c: T): T => ({ ...c, ms: Math.round(c.ms) });
    const rec: SyncCallRecord = {
      at: new Date(now).toISOString(), pid: process.pid, fn: 'sum', cmd: 'sum', caller: null,
      ms: Math.round([...all, rest, ...Object.values(short)].reduce((n, c) => n + c.ms, 0)), sinceMs: now - since, top: all.map(whole), rest: whole(rest),
      short: Object.fromEntries(Object.entries(short).map(([k, c]) => [k, whole(c)])),
      shortTop: [...shortBy.values()].sort((a, b) => b.ms - a.ms).slice(0, SUM_TOP).map(whole),
    };
    this.write(JSON.stringify(rec), 'timed', () => {});
  }

  /** `measureSyncFs`'s body: a check strictly over 250 ms is one 'timed' line with its callback, category and redacted path tail. */
  measureFs<T>(callback: FsCallback, pathCategory: FsPathCategory, fn: SyncFsName, file: string, operation: () => T): T {
    const t0 = this.startTimed();
    try {
      return operation();
    } finally {
      try {
        const ms = this.clock() - t0;
        if (ms > SLOW_FS_THRESHOLD_MS) this.emit(fn, () => 'fs', ms, undefined, { callback, pathCategory, pathTail: fsPathTail(String(file)) });
      } catch { this.faults += 1; } // @silent-fallback-ok: recording is signal only and must never affect the measured call
    }
  }

  /** Never throws: a recording fault is counted, and the call's own result or error stands. */
  private emit(fn: SyncCallRecord['fn'], cmd: () => string, ms: number, label?: string,
    fsScope?: { callback: FsCallback; pathCategory: FsPathCategory; pathTail: string[] }): void {
    try {
      const now = this.now();
      const kind = fn === 'spawn' || (WRAPPED as string[]).includes(fn) ? 'child' : 'timed';
      const w = this.window[kind];
      if (now - w.start >= 60_000) { w.start = now; w.count = 0; }
      if (w.count >= this.maxPerMinute) { this.dropped += 1; return; }
      if (w.pending >= this.maxPending) { this.dropped += 1; return; }
      // The place is taken before the stack is formatted: a formatter is code, and may itself reach a recorded call.
      w.count += 1;
      w.pending += 1;
      let handed = false;
      try {
        // Only for a line that is kept: formatting a stack is the dear part.
        let stack: unknown;
        try { stack = new Error().stack; } catch { this.faults += 1; } // @silent-fallback-ok: counted; a throwing stack formatter leaves the caller unnamed
        if (stack !== undefined && typeof stack !== 'string') { this.faults += 1; stack = undefined; }
        const rec: SyncCallRecord = { at: new Date(now).toISOString(), pid: process.pid, fn, cmd: cmd(), ms: Math.round(ms), caller: callerFrom(stack as string | undefined, label) };
        if (fsScope) Object.assign(rec, fsScope);
        if (this.dropped > 0) rec.dropped = this.dropped;
        if (this.faults > 0) rec.faults = this.faults;
        this.write(JSON.stringify(rec), kind, () => { w.pending -= 1; });
        handed = true;
      } finally {
        if (!handed) { w.pending -= 1; this.dropped += 1; }
      }
    } catch { this.faults += 1; } // @silent-fallback-ok: recording is signal only and must never affect the measured call
  }

  /** Writes run one after another (a rename and an append never overlap within this process). */
  private chain: Promise<void> = Promise.resolve();

  private appendAsync(line: string, done: () => void): void {
    this.writes += 1;
    this.chain = this.chain.then(async () => {
      const text = line + '\n';
      await fs.promises.mkdir(path.dirname(this.file), { recursive: true });
      let size = 0;
      try { size = (await fs.promises.stat(this.file)).size; } catch (err) { if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err; } // @silent-fallback-ok: no log yet
      if (size > 0 && size + Buffer.byteLength(text) > this.maxBytes) {
        try { await fs.promises.rename(this.file, `${this.file}.1`); } catch (err) {
          // @silent-fallback-ok: counted and said once. A log that cannot be rotated is not appended to; another server's rename (ENOENT) is fine.
          if ((err as NodeJS.ErrnoException).code !== 'ENOENT') { this.dropped += 1; this.fault('rotate', err); return; }
        }
      }
      await fs.promises.appendFile(this.file, text, 'utf-8');
    }).catch((err: unknown) => { this.dropped += 1; this.fault('write', err); }).finally(done); // @silent-fallback-ok: a failed log write is counted, never thrown into the caller; the chain continues
  }

  private fault(doing: 'write' | 'rotate', err: unknown): void {
    this.faults += 1;
    if (this.warned.has(doing)) return;
    this.warned.add(doing);
    warnSafely(`cannot ${doing} ${SYNC_CALLS_FILE} (${(err as NodeJS.ErrnoException)?.code ?? 'error'}); an empty or old log does not mean there was no slow call`);
  }
}

/** Server wiring: on unless `monitoring.syncCallRecorder.enabled` is explicitly false. Never throws. */
export function installSyncCallRecorder(config: { projectDir: string; monitoring?: { syncCallRecorder?: { enabled?: boolean; thresholdMs?: number } } }): SyncCallRecorder | null {
  try {
    const cfg = config.monitoring?.syncCallRecorder;
    if (cfg?.enabled === false) return null;
    const existing = registered() as SyncCallRecorder | null; // only a recorder registers itself
    if (existing) return existing;
    const rec = new SyncCallRecorder({ projectDir: config.projectDir, thresholdMs: cfg?.thresholdMs }).install();
    rec.writeStart();
    return rec;
  } catch (err) {
    // @silent-fallback-ok: a diagnostic that cannot install must never stop the server booting; said once
    warnSafely(`not installed: ${err instanceof Error ? err.message : 'error'}`);
    return null;
  }
}
