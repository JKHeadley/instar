/**
 * Event-loop freeze attribution: the server says itself what ran.
 *
 * The event-loop gauge in WriteAdmission counts 5 s windows that held a
 * main-thread freeze over 1 s, but not what froze it, and a live profiler on
 * a running server is not allowed. This module keeps, per gauge window, the
 * single longest synchronous span that ran inside a named wrapper (a periodic
 * callback via `timedTick`, an HTTP handler via `spanMiddleware`). The gauge
 * takes it once a window; when the window froze, the freeze line names it.
 *
 * Cost per wrapped call: two `performance.now()` reads and one table entry.
 * No stack capture. Spans are also added up per name until the next beat
 * (100 ms), so a freeze made of many short steps is explained too. Observation
 * only: a wrapped callback runs exactly as before, with the same return value
 * and the same thrown error.
 *
 * An async callback is measured up to its first `await` (the part that holds
 * the loop inside this call). Work it does after an await is not attributed.
 */

import { performance, PerformanceObserver } from 'node:perf_hooks';
import type { Request, Response, NextFunction } from 'express';

let longestMs = 0;
let longestName: string | null = null;
interface Sum { count: number; ms: number; example?: string }
/** Every span since the last beat of watchFreezes, added up per name. */
const sums = new Map<string, Sum>();
/** The same for blocking calls (files, databases, started programs), added up per caller; see noteBlockingCall. */
const blockingCalls = new Map<string, Sum>();

function add(to: Map<string, Sum>, name: string, ms: number): Sum {
  let sum = to.get(name);
  if (!sum) to.set(name, sum = { count: 0, ms: 0 });
  sum.count++;
  sum.ms += ms;
  return sum;
}

/** The three largest sums, as the freeze line writes them; '' when there are none. */
function largest(of: Map<string, Sum>): string {
  return [...of].sort((a, b) => b[1].ms - a[1].ms).slice(0, 3)
    .map(([name, sum]) => `${name}${sum.example ? ` (e.g. ${sum.example})` : ''} ${sum.count}x ${Math.round(sum.ms)} ms`).join(', ');
}

/** Record a finished synchronous span: the longest of the current window, and the sum of its name. */
export function noteSpan(name: string, ms: number): void {
  if (ms > longestMs) {
    longestMs = ms;
    longestName = name;
  }
  add(sums, name, ms);
}

/**
 * Add a finished blocking call to the sums of the current stretch. SyncCallRecorder reports each one: `name` holds the
 * function and its caller, never a path, an argument or a text. Calls too short to name one by one share a name; `example` is a caller among them.
 */
export function noteBlockingCall(name: string, ms: number, example?: string): void {
  const sum = add(blockingCalls, name, ms);
  if (example) sum.example ??= example;
}

/**
 * Wrap a periodic callback so its synchronous run time is attributed to `name`.
 * Use at the registration site: `setInterval(timedTick('pool-beat', poolBeat), 30_000)`.
 */
export function timedTick<A extends unknown[], R>(name: string, fn: (...args: A) => R): (...args: A) => R {
  // A plain function, so the timer's receiver and arguments reach `fn` unchanged.
  return function (this: unknown, ...args: A): R {
    const t0 = performance.now();
    try {
      return fn.apply(this, args);
    } finally {
      noteSpan(name, performance.now() - t0);
    }
  };
}

/**
 * Express middleware: attributes the synchronous part of everything downstream
 * of it (routers and the matched handler, up to the first await) to
 * `METHOD route-pattern`. Mount it after the body parsers and auth, directly
 * before the routes. The name uses the route PATTERN (`/jobs/:slug/history`),
 * never the request URL, so no id, query string or token reaches the log; a
 * request no route matched is named `METHOD (no route)`.
 */
export function spanMiddleware(): (req: Request, res: Response, next: NextFunction) => void {
  return (req, _res, next) => {
    const t0 = performance.now();
    try {
      next();
    } finally {
      const ms = performance.now() - t0;
      const routePath: unknown = (req as { route?: { path?: unknown } }).route?.path;
      // The route pattern only: req.baseUrl is the concrete matched mount path, so a
      // parameterised router mount would put real ids into the log and /health.
      const mounted = typeof req.baseUrl === 'string' && req.baseUrl.length > 0 ? ' (mounted router)' : '';
      noteSpan(`${req.method} ${typeof routePath === 'string' ? `${routePath}${mounted}` : '(no route)'}`, ms);
    }
  };
}

/**
 * Counts each garbage-collection pause as a span, so a freeze it caused is named
 * like any other step. Node reports a pause after the step it interrupted, so it
 * may be missing from the sums of watchFreezes. Returns the function that stops it.
 */
export function watchGarbageCollection(): () => void {
  const observer = new PerformanceObserver((list) => {
    for (const pause of list.getEntries()) noteSpan('garbage collection', pause.duration);
  });
  observer.observe({ entryTypes: ['gc'] });
  return () => observer.disconnect();
}

/** The longest span since the last call, then start a new window. Called once per gauge window. */
export function takeLongestSpan(): { name: string; ms: number } | null {
  if (longestName === null) {
    longestMs = 0;
    return null;
  }
  const out = { name: longestName, ms: Math.round(longestMs) };
  longestMs = 0;
  longestName = null;
  return out;
}

const BEAT_MS = 100;
const FREEZE_FROM_MS = 1000;
let worstFreeze: { ms: number; detail: string } | null = null;

/** Processor time of the calling thread, ms; null where Node does not offer it. */
function threadCpuMs(): number | null {
  const read = (process as unknown as { threadCpuUsage?: () => { user: number; system: number } }).threadCpuUsage;
  if (!read) return null;
  const cpu = read.call(process);
  return (cpu.user + cpu.system) / 1000;
}

/**
 * Two counters of the system that part the kinds of standing still. Often interrupted: the thread wanted to
 * run and others had the processor. Memory read back: it was on disk. Both low: it waited for something.
 * They cover the stretch since the beat before (see watchFreezes) and count all threads of the process, so they are a hint, not a measure of the main thread alone.
 */
function systemCounters(): { interrupted: number; readBack: number } {
  const usage = process.resourceUsage();
  return { interrupted: usage.involuntaryContextSwitches, readBack: usage.majorPageFault };
}

/**
 * Says what a whole freeze was made of. The longest span alone explains a freeze
 * only when one step filled it; many short steps, or waiting, stay invisible.
 * A beat every 100 ms notices that the thread stood still for 1 s or more and keeps,
 * for the stretch since the beat before (the freeze and up to 100 ms ahead of it), the processor time used and the names with the largest
 * sums, of the named steps and of the blocking calls. Sums can overlap (a program started inside a request counts for both).
 * Returns the function that stops it.
 */
export function watchFreezes(): () => void {
  let lastAt = performance.now();
  let lastCpu = threadCpuMs();
  let lastSystem = systemCounters();
  const timer = setInterval(() => {
    const now = performance.now();
    const cpu = threadCpuMs();
    const system = systemCounters();
    const ms = Math.round(now - lastAt);
    if (ms >= FREEZE_FROM_MS + BEAT_MS && ms > (worstFreeze?.ms ?? 0)) {
      const computed = cpu !== null && lastCpu !== null ? `main thread computed ${Math.round(cpu - lastCpu)} ms; ` : '';
      // A running process has been interrupted at least once: a total of 0 means this system does not count.
      const counted = system.interrupted === 0 ? '' : `process interrupted ${system.interrupted - lastSystem.interrupted}x, memory read back ${system.readBack - lastSystem.readBack}x; `;
      const calls = largest(blockingCalls);
      worstFreeze = { ms, detail: `whole stretch ${ms} ms: ${computed}${counted}largest sums ${largest(sums) || 'none'}${calls ? `; blocking calls ${calls}` : ''}` };
    }
    sums.clear();
    blockingCalls.clear();
    lastAt = now;
    lastCpu = cpu;
    lastSystem = system;
  }, BEAT_MS);
  timer.unref();
  return () => clearInterval(timer);
}

/** What the longest freeze since the last call was made of, then start a new window. */
export function takeFreezeDetail(): string | null {
  const detail = worstFreeze?.detail ?? null;
  worstFreeze = null;
  return detail;
}

export interface FreezeRecord {
  /** End of the gauge window that held the freeze (ISO). */
  at: string;
  /** Longest event-loop delay in the window, ms. */
  maxMs: number;
  /** Longest wrapped synchronous span in the window; null = nothing wrapped ran over 0 ms. */
  spanName: string | null;
  spanMs: number;
  /** What the whole freeze was made of; null = not seen by the beat. */
  detail: string | null;
}

const RECENT_FREEZES_KEPT = 50;
const FREEZE_LINES_PER_HOUR = 60;
const HOUR_MS = 60 * 60 * 1000;
const SUMMARY_STEPS = 5;

/**
 * The freeze record: last 50 in memory, and a capped log line per freeze.
 * At most one line per window (one call per window) and at most 60 an hour;
 * a line says when the cap is reached. When such an hour ends, one summary line
 * gives the whole hour: freezes, their seconds, and the longest steps by seconds.
 */
export class FreezeLog {
  private readonly recent: FreezeRecord[] = [];
  private hourStartMs = 0;
  private linesThisHour = 0;
  private suppressedThisHour = 0;
  private freezeMsThisHour = 0;
  private readonly stepsThisHour = new Map<string, { count: number; ms: number }>();
  private readonly log: (line: string) => void;

  constructor(log: (line: string) => void = (line) => console.warn(line)) {
    this.log = log;
  }

  /** Call once per gauge window, freeze or not, so the hour summary is written on time. */
  sample(windowMaxMs: number, thresholdMs: number, nowMs: number, span: { name: string; ms: number } | null, detail: string | null = null): void {
    if (nowMs - this.hourStartMs >= HOUR_MS) {
      if (this.suppressedThisHour > 0) {
        this.log(`[event-loop] ${this.suppressedThisHour} more freezes in the last hour were not logged (cap ${FREEZE_LINES_PER_HOUR} lines an hour); ${this.hourTotals()}; the last ${RECENT_FREEZES_KEPT} are on /health eventLoop.recentFreezes`);
      }
      this.hourStartMs = nowMs;
      this.linesThisHour = 0;
      this.suppressedThisHour = 0;
      this.freezeMsThisHour = 0;
      this.stepsThisHour.clear();
    }
    if (windowMaxMs < thresholdMs) return;
    this.recent.push({ at: new Date(nowMs).toISOString(), maxMs: windowMaxMs, spanName: span?.name ?? null, spanMs: span?.ms ?? 0, detail });
    if (this.recent.length > RECENT_FREEZES_KEPT) this.recent.shift();
    this.freezeMsThisHour += windowMaxMs;
    if (span) {
      const step = this.stepsThisHour.get(span.name) ?? { count: 0, ms: 0 };
      this.stepsThisHour.set(span.name, { count: step.count + 1, ms: step.ms + span.ms });
    }
    if (this.linesThisHour >= FREEZE_LINES_PER_HOUR) {
      if (this.suppressedThisHour === 0) {
        this.log(`[event-loop] ${FREEZE_LINES_PER_HOUR} freezes logged this hour; further ones get no line until the hour ends, see /health eventLoop.recentFreezes`);
      }
      this.suppressedThisHour++;
      return;
    }
    this.linesThisHour++;
    this.log(`[event-loop] freeze ${windowMaxMs} ms; longest span ${span?.name ?? 'none'} ${span?.ms ?? 0} ms${detail ? `; ${detail}` : ''}`);
  }

  /** The whole hour, logged or not. Only the longest named step of each freeze is counted, with its own seconds. */
  private hourTotals(): string {
    const s = (ms: number): string => `${(ms / 1000).toFixed(1)} s`;
    const steps = [...this.stepsThisHour].sort((a, b) => b[1].ms - a[1].ms);
    const named = steps.reduce((sum, [, step]) => sum + step.ms, 0);
    const top = steps.slice(0, SUMMARY_STEPS).map(([name, step]) => `${name} ${step.count}x ${s(step.ms)}`).join(', ');
    return `whole hour ${this.linesThisHour + this.suppressedThisHour} freezes, ${s(this.freezeMsThisHour)}, ${s(named)} in the longest named step of each: ${top || 'none'}`;
  }

  recentFreezes(): FreezeRecord[] {
    return [...this.recent];
  }
}
