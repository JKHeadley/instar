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
 * What a record holds: the function (`execFileSync`/`spawnSync`/`execSync`), the program name
 * ONLY when it is in a fixed list of programs this code starts (else 'other'; every execSync shell
 * string is 'sh'), the duration, and the caller's function name, file basename and line. Never
 * arguments, the command line, the environment or output. Named filesystem
 * checks share the sink and rate limit. They record the callback, path category,
 * and last two segments with arbitrary names redacted, and use a fixed >250 ms
 * threshold independent of the child-process threshold.
 *
 * Bounds: at most `maxRecordsPerMinute` records written per minute (the rest are counted, and the
 * count rides on the next record), lines appended asynchronously to `logs/sync-calls.jsonl`, and
 * the file trimmed to the last `maxLines` lines every `trimEvery` writes. Signal only: it never
 * changes a call's arguments, result, errors or timing beyond the two clock reads, and any fault in
 * recording is swallowed and counted. Always on; `monitoring.syncCallRecorder.enabled: false`
 * switches it off at the next boot.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export const SYNC_CALLS_FILE = 'logs/sync-calls.jsonl';

type SyncFnName = 'execFileSync' | 'spawnSync' | 'execSync';
type SyncFsName = 'existsSync' | 'statSync';
type FsCallback = 'resume-heartbeat' | 'agent-registry-heartbeat' | 'session-monitor' | 'message-store-housekeeping';
type FsPathCategory = 'transcript' | 'host-registry' | 'session-state' | 'message-retention';
const WRAPPED: SyncFnName[] = ['execFileSync', 'spawnSync', 'execSync'];

export interface SyncCallRecord {
  at: string;
  fn: SyncFnName | SyncFsName;
  cmd: string;
  callback?: FsCallback;
  pathCategory?: FsPathCategory;
  pathTail?: string[];
  ms: number;
  caller: { fn: string; file: string; line: number } | null;
  /** Records dropped by the per-minute cap since the previous written record. */
  dropped?: number;
}

export interface SyncCallRecorderOptions {
  projectDir: string;
  thresholdMs?: number;
  maxRecordsPerMinute?: number;
  maxLines?: number;
  trimEvery?: number;
  now?: () => number;
  /** Monotonic clock in ms (default performance.now). */
  clock?: () => number;
  /** Line sink (tests). Default: async append to logs/sync-calls.jsonl with trimming. */
  write?: (line: string) => void;
}

const MAX_NAME = 80;
const SLOW_FS_THRESHOLD_MS = 250;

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

/** The first stack frame outside this file and Node's internals: function, file basename, line. */
export function callerFrom(stack: string | undefined): SyncCallRecord['caller'] {
  if (!stack) return null;
  for (const raw of stack.split('\n').slice(1)) {
    const line = raw.trim();
    if (!line.startsWith('at ') || line.includes('node:')) continue;
    const m = line.match(/^at (?:async )?(.*?) \((.*):(\d+):\d+\)$/) ?? line.match(/^at (?:async )?()(.*):(\d+):\d+$/);
    if (!m) continue;
    const file = (m[2] ?? '').split(/[\\/]/).filter(Boolean).pop() ?? '';
    if (/^SyncCallRecorder\.(?:ts|js)$/.test(file)) continue; // this module's own wrapper frame
    return { fn: (m[1] || '(anonymous)').slice(0, MAX_NAME), file: file.slice(0, MAX_NAME), line: Number(m[3]) };
  }
  return null;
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

/** Time only named filesystem checks; preserve the return value and exceptions. */
export function measureSyncFs<T>(
  callback: FsCallback,
  pathCategory: FsPathCategory,
  fn: SyncFsName,
  file: string,
  operation: () => T,
): T {
  return realModuleRecorder ? realModuleRecorder.measureFs(callback, pathCategory, fn, file, operation) : operation();
}

/** Set on every wrapper function, shared by every loaded copy of this module (two bundles, dist plus src). */
const WRAPPED_MARK = Symbol.for('instar.syncCallRecorder.wrapped');

/** The one recorder wrapping the REAL child_process module in this process (module-level guard). */
let realModuleRecorder: SyncCallRecorder | null = null;

export class SyncCallRecorder {
  private readonly thresholdMs: number;
  private readonly maxPerMinute: number;
  private readonly maxLines: number;
  private readonly trimEvery: number;
  private readonly now: () => number;
  private readonly clock: () => number;
  private readonly write: (line: string) => void;
  private readonly file: string;
  private minuteStart = 0;
  private inMinute = 0;
  private dropped = 0;
  private writes = 0;
  private faults = 0;
  private originals: Partial<Record<SyncFnName, (...a: unknown[]) => unknown>> = {};
  private target: Record<string, unknown> | null = null;

  constructor(opts: SyncCallRecorderOptions) {
    this.thresholdMs = opts.thresholdMs ?? 250;
    this.maxPerMinute = Math.max(1, opts.maxRecordsPerMinute ?? 60);
    this.maxLines = Math.max(1, opts.maxLines ?? 500);
    this.trimEvery = Math.max(1, opts.trimEvery ?? 100);
    this.now = opts.now ?? Date.now;
    this.clock = opts.clock ?? (() => performance.now());
    this.file = path.join(opts.projectDir, SYNC_CALLS_FILE);
    this.write = opts.write ?? ((line) => this.appendAsync(line));
  }

  /** Wrap the three functions on `target` (default: the real child_process module). Idempotent. */
  install(target?: Record<string, unknown>): this {
    if (this.target) return this;
    // Process-wide guard: the real module is wrapped at most once, whichever instance asks, so a
    // second startServer in one process never stacks wrappers or records each call twice.
    if (!target && realModuleRecorder) return this;
    const req = createRequire(import.meta.url);
    const cp = (target ?? req('node:child_process')) as Record<string, unknown>;
    for (const name of WRAPPED) {
      const orig = cp[name];
      if (typeof orig !== 'function') continue;
      if ((orig as unknown as Record<symbol, unknown>)[WRAPPED_MARK]) continue; // already wrapped by another copy of this module
      this.originals[name] = orig as (...a: unknown[]) => unknown;
      cp[name] = this.wrap(name, orig as (...a: unknown[]) => unknown);
    }
    this.target = cp;
    if (!target) {
      realModuleRecorder = this;
      try { (req('node:module') as { syncBuiltinESMExports?: () => void }).syncBuiltinESMExports?.(); } catch { this.faults += 1; } // @silent-fallback-ok: without the sync only CommonJS callers are measured; never stops the server
    }
    return this;
  }

  /** Restore the originals (tests). */
  uninstall(): void {
    if (!this.target) return;
    for (const name of WRAPPED) if (this.originals[name]) this.target[name] = this.originals[name];
    if (realModuleRecorder === this) {
      realModuleRecorder = null;
      try { (createRequire(import.meta.url)('node:module') as { syncBuiltinESMExports?: () => void }).syncBuiltinESMExports?.(); } catch { this.faults += 1; } // @silent-fallback-ok: test-only restore
    }
    this.target = null;
  }

  stats(): { writes: number; dropped: number; faults: number } {
    return { writes: this.writes, dropped: this.dropped, faults: this.faults };
  }

  private wrap(name: SyncFnName, orig: (...a: unknown[]) => unknown): (...a: unknown[]) => unknown {
    const self = this;
    const wrapped = function (this: unknown, ...args: unknown[]): unknown {
      const t0 = self.clock();
      try {
        return orig.apply(this, args);
      } finally {
        const ms = self.clock() - t0;
        if (ms >= self.thresholdMs) {
          let stack: string | undefined;
          try { stack = new Error().stack; } catch { stack = undefined; } // @silent-fallback-ok: a throwing stack formatter must never replace the call's own result
          self.record(name, args[0], ms, stack);
        }
      }
    };
    Object.defineProperty(wrapped, 'name', { value: orig.name });
    Object.defineProperty(wrapped, WRAPPED_MARK, { value: true });
    return wrapped;
  }

  measureFs<T>(callback: FsCallback, pathCategory: FsPathCategory, fn: SyncFsName, file: string, operation: () => T): T {
    const t0 = this.clock();
    try {
      return operation();
    } finally {
      const ms = this.clock() - t0;
      if (ms > SLOW_FS_THRESHOLD_MS) this.record(fn, file, ms, undefined, { callback, pathCategory });
    }
  }

  /** Never throws: a recording fault is counted, and the call's own result or error stands. */
  private record(fn: SyncFnName | SyncFsName, first: unknown, ms: number, stack: string | undefined,
    fsScope?: { callback: FsCallback; pathCategory: FsPathCategory }): void {
    try {
      const now = this.now();
      if (now - this.minuteStart >= 60_000) { this.minuteStart = now; this.inMinute = 0; }
      if (this.inMinute >= this.maxPerMinute) { this.dropped += 1; return; }
      this.inMinute += 1;
      const rec: SyncCallRecord = { at: new Date(now).toISOString(), fn,
        cmd: fn === 'existsSync' || fn === 'statSync' ? 'fs' : commandBasename(fn, first),
        ms: Math.round(ms), caller: callerFrom(stack) };
      if (fsScope && typeof first === 'string') {
        rec.callback = fsScope.callback;
        rec.pathCategory = fsScope.pathCategory;
        rec.pathTail = fsPathTail(first);
      }
      if (this.dropped > 0) { rec.dropped = this.dropped; this.dropped = 0; }
      this.write(JSON.stringify(rec));
    } catch { this.faults += 1; } // @silent-fallback-ok: recording is signal only and must never affect the measured call
  }

  /** Writes run one after another (appends and trims never overlap, so no line is lost to a trim). */
  private chain: Promise<void> = Promise.resolve();

  private appendAsync(line: string): void {
    this.writes += 1;
    const trim = this.writes % this.trimEvery === 0;
    this.chain = this.chain.then(async () => {
      await fs.promises.mkdir(path.dirname(this.file), { recursive: true });
      await fs.promises.appendFile(this.file, line + '\n', 'utf-8');
      if (trim) {
        const lines = (await fs.promises.readFile(this.file, 'utf-8')).split('\n').filter((l) => l.length > 0);
        if (lines.length > this.maxLines) {
          const tmp = `${this.file}.tmp`;
          await fs.promises.writeFile(tmp, lines.slice(-this.maxLines).join('\n') + '\n', 'utf-8');
          await fs.promises.rename(tmp, this.file);
        }
      }
    }).catch(() => { this.faults += 1; }); // @silent-fallback-ok: a failed log write is counted, never thrown into the caller; the chain continues
  }
}

/** Server wiring: on unless `monitoring.syncCallRecorder.enabled` is explicitly false. Never throws. */
export function installSyncCallRecorder(config: { projectDir: string; monitoring?: { syncCallRecorder?: { enabled?: boolean; thresholdMs?: number } } }): SyncCallRecorder | null {
  try {
    const cfg = config.monitoring?.syncCallRecorder;
    if (cfg?.enabled === false) return null;
    if (realModuleRecorder) return realModuleRecorder;
    return new SyncCallRecorder({ projectDir: config.projectDir, thresholdMs: cfg?.thresholdMs }).install();
  } catch { return null; } // @silent-fallback-ok: a diagnostic that cannot install must never stop the server booting
}
