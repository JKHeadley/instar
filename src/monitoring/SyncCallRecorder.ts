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
 * What a record holds: the function (`execFileSync`/`spawnSync`/`execSync`), the command's
 * BASENAME only (for execSync, the basename of its first word), the duration, and the caller's
 * function name, file basename and line. Never arguments, the full command line, paths, the
 * environment or output.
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
const WRAPPED: SyncFnName[] = ['execFileSync', 'spawnSync', 'execSync'];

export interface SyncCallRecord {
  at: string;
  fn: SyncFnName;
  cmd: string;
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

/** Words that run the NEXT word as the command, skipped along with their own -options. */
const PREFIX_WORDS = new Set(['env', 'sudo', 'exec', 'nohup', 'command', 'time', 'nice']);
/** Shells whose `-c` script is looked into for its own first command. */
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash']);
/** A leading `NAME=value` environment assignment (never logged: it can hold a secret). */
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
/**
 * ALLOWLIST: only a plain program name is ever written (letters, digits, dot, underscore, plus,
 * hyphen; starting with a letter or digit; at most 64). Anything else is written as 'other', so
 * an odd input can never smuggle a value into the log.
 */
const PLAIN_NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}$/;

/** Split a shell command into words; quotes may sit inside a word (B="two words") and are removed. */
function shellWords(command: string): string[] {
  const words: string[] = [];
  const re = /(?:[^\s"']+|"[^"]*"|'[^']*')+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(command)) !== null) words.push(m[0].replace(/"([^"]*)"|'([^']*)'/g, '$1$2'));
  return words;
}

function plainBasename(word: string): string {
  if (!word || ENV_ASSIGNMENT.test(word)) return 'other';
  const base = word.split(/[\\/]/).filter(Boolean).pop() ?? '';
  return PLAIN_NAME.test(base) ? base : 'other';
}

/** The first real command word of a shell string: env assignments and prefix words (with -options) skipped. */
function firstCommandWord(words: string[]): { word: string; rest: string[] } {
  let afterPrefix = false;
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (ENV_ASSIGNMENT.test(w)) continue;
    if (afterPrefix && w.startsWith('-')) continue;
    if (PREFIX_WORDS.has(w.split(/[\\/]/).pop() ?? w)) { afterPrefix = true; continue; }
    return { word: w, rest: words.slice(i + 1) };
  }
  return { word: '', rest: [] };
}

/**
 * The command's basename, never its arguments, directory or environment, and only if it is a
 * plain program name (else 'other'). For execSync (a shell string), leading NAME=value words and
 * prefix words such as env or sudo are skipped; for `sh -c '<script>'` the script's own first
 * command is appended as `sh>git`. So `TOKEN=abc git push` records `git`, never the assignment.
 */
export function commandBasename(fn: SyncFnName, first: unknown): string {
  const s = typeof first === 'string' ? first : '';
  if (fn !== 'execSync') return plainBasename(s);
  const { word, rest } = firstCommandWord(shellWords(s.trim()));
  const base = plainBasename(word);
  if (SHELLS.has(base) && rest[0] === '-c' && typeof rest[1] === 'string') {
    const inner = plainBasename(firstCommandWord(shellWords(rest[1])).word);
    return `${base}>${inner}`;
  }
  return base;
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
    return wrapped;
  }

  /** Never throws: a recording fault is counted, and the call's own result or error stands. */
  private record(fn: SyncFnName, first: unknown, ms: number, stack: string | undefined): void {
    try {
      const now = this.now();
      if (now - this.minuteStart >= 60_000) { this.minuteStart = now; this.inMinute = 0; }
      if (this.inMinute >= this.maxPerMinute) { this.dropped += 1; return; }
      this.inMinute += 1;
      const rec: SyncCallRecord = { at: new Date(now).toISOString(), fn, cmd: commandBasename(fn, first), ms: Math.round(ms), caller: callerFrom(stack) };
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
