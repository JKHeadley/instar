/**
 * BlockingIntervalLog — freeze diagnosis (docs/specs/lease-git-off-event-loop.md §2.1).
 *
 * The server runs on one JavaScript thread. A synchronous git or tmux call blocks it completely, and a
 * process waiting on a subprocess burns almost no CPU, so SleepWakeDetector cannot tell a blocked thread
 * from a sleeping host. The in-flight marker cannot help either: the detector's interval only runs after
 * the blocking call has returned and cleared it. This module records each completed synchronous
 * subprocess call, and the detector logs, next to its unchanged verdict, how much of a gap overlapped
 * instrumented calls and which callers they were.
 *
 * SIGNAL ONLY. Nothing here changes a verdict, a recovery, the marker, its mirror or the supervisor.
 * On by default in the server (`monitoring.blockingDiagnosis`); when off, every entry point is a cheap no-op, and it is
 * only ever switched on by the server process, so CLI commands print nothing new.
 */

import { performance } from 'node:perf_hooks';
import { noteSpan } from './eventLoopSpans.js';

export type BlockingKind = 'git-network' | 'git-local' | 'tmux' | 'other';

export interface BlockingEntry {
  kind: BlockingKind;
  label: string;
  startMono: number;
  endMono: number;
  startWall: number;
  outcome: 'ok' | 'error';
}

export interface BlockingSnapshot {
  /** Monotonic length of the window since the previous snapshot (ms). */
  windowMs: number;
  /** Total blocking time and count per kind+label inside the window. */
  totals: Array<{ kind: BlockingKind; label: string; ms: number; count: number }>;
  /** Named calls over the threshold, in order. */
  entries: BlockingEntry[];
  /** Entries dropped because the ring filled inside the window. */
  lostEntries: number;
  /** True when the process started inside the window, so the window cannot be fully accounted for. */
  startedInWindow: boolean;
}

/** Calls at or above this are kept as named, timed entries; shorter calls still count in the totals. */
export const NAMED_ENTRY_MIN_MS = 1000;
/** Upper bound on named entries kept between two detector ticks. */
export const RING_CAPACITY = 256;
/** A synchronous local git call logs an end line only above this. */
export const LOCAL_LINE_MIN_MS = 2000;
/** Below this covered fraction the diagnosis says the gap is mostly unattributed. */
export const UNATTRIBUTED_FRACTION = 0.5;

const NETWORK_VERBS: ReadonlySet<string> = new Set(['fetch', 'pull', 'push', 'ls-remote', 'clone']);

let enabled = false;
let monoNow: () => number = () => performance.now();
let wallNow: () => number = () => Date.now();
let logLine: (line: string) => void = (line) => console.log(line);
let processStartMono = monoNow();

let windowStartMono = monoNow();
let entries: BlockingEntry[] = [];
let lostEntries = 0;
const totals = new Map<string, { kind: BlockingKind; label: string; ms: number; count: number }>();

/** Switched on once by the server at boot from the dev gate. Default off (CLI and tests stay silent). */
export function configureBlockingIntervalLog(opts: { enabled: boolean; log?: (line: string) => void }): void {
  enabled = opts.enabled;
  if (opts.log) logLine = opts.log;
  windowStartMono = monoNow();
}

export function isBlockingIntervalLogEnabled(): boolean {
  return enabled;
}

/** Classify a git verb as a network or local call. */
export function gitKind(verb: string): BlockingKind {
  return NETWORK_VERBS.has(verb) ? 'git-network' : 'git-local';
}

const labelStack: string[] = [];

/**
 * Run fn with a caller label that every recorded call inside it carries (for example `lease.casWrite`
 * or `registry-sync.push`). GitSyncManager passes one operation string for every call, so this is how
 * a lease write is told apart from a registry push. Synchronous only, which is all it needs to cover.
 */
export function withBlockingLabel<T>(label: string, fn: () => T): T {
  if (!enabled) return fn();
  labelStack.push(label);
  try {
    return fn();
  } finally {
    labelStack.pop();
  }
}

/** Mark the start of a synchronous call. Returns a token for blockingEnd, or null when disabled. */
export function blockingStart(kind: BlockingKind, label: string): { kind: BlockingKind; label: string; startMono: number; startWall: number } | null {
  if (!enabled) return null;
  try {
    const caller = labelStack.length > 0 ? `${labelStack[labelStack.length - 1]}:` : '';
    const t = { kind, label: `${caller}${label}`, startMono: monoNow(), startWall: wallNow() };
    if (kind === 'git-network') {
      // Written before the blocking call, so a call the supervisor kills mid-way still leaves it.
      logLine(`[blocking] start ${kind} ${t.label}`);
    }
    return t;
  } catch {
    // @silent-fallback-ok — the diagnosis must never alter the call path it observes.
    return null;
  }
}

/** Record the end of a synchronous call started with blockingStart. */
export function blockingEnd(token: ReturnType<typeof blockingStart>, outcome: 'ok' | 'error'): void {
  if (!token) return;
  try {
    recordEnd(token, outcome);
  } catch {
    // @silent-fallback-ok — the diagnosis must never alter the git/tmux call path it observes.
  }
}

function recordEnd(token: NonNullable<ReturnType<typeof blockingStart>>, outcome: 'ok' | 'error'): void {
  const endMono = monoNow();
  const ms = endMono - token.startMono;
  noteSpan(`program ${token.kind}:${token.label}`, ms);
  const key = `${token.kind}\u0000${token.label}`;
  const t = totals.get(key);
  if (t) { t.ms += ms; t.count += 1; } else totals.set(key, { kind: token.kind, label: token.label, ms, count: 1 });
  if (ms >= NAMED_ENTRY_MIN_MS) {
    if (entries.length < RING_CAPACITY) {
      entries.push({ kind: token.kind, label: token.label, startMono: token.startMono, endMono, startWall: token.startWall, outcome });
    } else {
      lostEntries += 1;
    }
  }
  if (token.kind === 'git-network' || (token.kind === 'git-local' && ms > LOCAL_LINE_MIN_MS)) {
    logLine(`[blocking] end ${token.kind} ${token.label} ${Math.round(ms)}ms ${outcome}`);
  }
}

/** Run a synchronous function and record it. */
export function recordBlocking<T>(kind: BlockingKind, label: string, fn: () => T): T {
  const token = blockingStart(kind, label);
  try {
    const r = fn();
    blockingEnd(token, 'ok');
    return r;
  } catch (err) {
    blockingEnd(token, 'error');
    throw err;
  }
}

/** Take everything recorded since the previous snapshot and start a new window. */
export function takeBlockingSnapshot(): BlockingSnapshot {
  const now = monoNow();
  const snap: BlockingSnapshot = {
    windowMs: now - windowStartMono,
    totals: [...totals.values()].sort((a, b) => b.ms - a.ms),
    entries,
    lostEntries,
    startedInWindow: processStartMono > windowStartMono,
  };
  windowStartMono = now;
  entries = [];
  lostEntries = 0;
  totals.clear();
  return snap;
}

/** One diagnosis line for a gap, to log next to the detector's existing verdict. Never a verdict itself. */
export function formatBlockingDiagnosis(snap: BlockingSnapshot): string {
  if (snap.startedInWindow) return '[blocking] gap diagnosis: blocking-interval: unknown (process started inside the gap)';
  const blockedMs = snap.totals.reduce((sum, t) => sum + t.ms, 0);
  const fraction = snap.windowMs > 0 ? Math.min(1, blockedMs / snap.windowMs) : 0;
  const pct = Math.round(fraction * 100);
  const callers = snap.totals.slice(0, 6).map((t) => `${t.kind}:${t.label} ${Math.round(t.ms)}ms×${t.count}`).join(', ');
  const named = snap.entries.slice(-6).map((e) => `${e.kind}:${e.label} ${Math.round(e.endMono - e.startMono)}ms@${new Date(e.startWall).toISOString()}`).join(', ');
  const parts = [
    `[blocking] gap diagnosis: ${Math.round(blockedMs)}ms of ${Math.round(snap.windowMs)}ms overlapped instrumented synchronous calls (${pct}%; overlap, not proof of cause)`,
    callers ? `callers: ${callers}` : 'callers: none',
  ];
  if (named) parts.push(`long calls: ${named}`);
  if (snap.lostEntries > 0) parts.push(`${snap.lostEntries} long-call entries dropped (ring full; totals complete)`);
  if (fraction < UNATTRIBUTED_FRACTION) parts.push('unattributed (CPU starvation, suspend, or synchronous work outside subprocess calls)');
  return parts.join('; ');
}

/** Test hooks. */
export function __setBlockingClocks(mono: () => number, wall: () => number): void {
  monoNow = mono;
  wallNow = wall;
  processStartMono = mono() - 1; // the process started before any window the test opens
  windowStartMono = mono();
}
/** Test hook: pretend the process started now, inside the current window. */
export function __markProcessStartNow(): void {
  processStartMono = monoNow() + 0.5;
}
export function __resetBlockingIntervalLog(): void {
  enabled = false;
  monoNow = () => performance.now();
  wallNow = () => Date.now();
  logLine = (line) => console.log(line);
  windowStartMono = monoNow();
  entries = [];
  lostEntries = 0;
  totals.clear();
  labelStack.length = 0;
}
