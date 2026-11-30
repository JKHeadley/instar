/**
 * DriftProfiler — names the JavaScript that keeps the event loop frozen.
 *
 * Why: agent servers on several Macs freeze for 8-64 s at low CPU, inside timer callbacks
 * doing synchronous child spawns (`SyncProcessRunner::Spawn`) and synchronous fs calls.
 * SleepWakeDetector sees each gap as timer drift, and native samples show the C++ frames,
 * but neither names the JavaScript. Two ways to name it are ruled out:
 *   - a loopback inspector port (any local account could attach to it), and
 *   - V8's CPU profiler, even in-process: it samples with SIGPROF, and profiling the live
 *     server crashed it (onnxruntime SME2 + SIGPROF; see BootSlowCallbackAttributor).
 *
 * How: reuse the boot attributor's async_hooks method (no signals, no sampler, no port).
 * When told a drift of at least `thresholdSeconds` happened, start ONE fresh
 * BootSlowCallbackAttributor for a bounded window (default 60 s). It times every callback
 * and keeps each one over `thresholdMs` (default 1 s) with the stack that SCHEDULED it,
 * which names the timer, immediate or I/O request whose callback held the loop. The
 * freezes recur every few seconds on an affected machine, so the window after one drift
 * catches the next ones. At the end of the window it is stopped and one JSON line is
 * appended to `<projectDir>/logs/drift-profiles.jsonl`, trimmed to the last `maxLines`.
 *
 * What a line holds: per slow callback its resource type, how long it held the loop, when,
 * and its scheduling stack with file paths shortened to the part after `/dist/` or `/src/`.
 * Function names, short paths and line numbers only: never arguments, values or file contents.
 *
 * Signal only: it never restarts, blocks, kills or alerts anything. One window at a time,
 * a cooldown between windows, bounded reports and bytes, and every error is caught (logged
 * once). Dev-gated (monitoring.driftProfiler.enabled): live on development agents, dark on
 * the fleet.
 */

import fs from 'node:fs';
import path from 'node:path';

import { featureEvidence } from './FeatureEvidenceLog.js';
import { BootSlowCallbackAttributor, type BootSlowCallbackOptions, type SlowCallback } from './BootSlowCallbackAttributor.js';
import { resolveDevAgentGate } from '../core/devAgentGate.js';
import type { InstarConfig } from '../core/types.js';

export const DRIFT_PROFILES_FILE = 'logs/drift-profiles.jsonl';
export const DRIFT_PROFILER_FEATURE_ID = 'monitoring.driftProfiler';

/** The part of an attributor this class uses (injectable for tests). */
export interface SlowCallbackWindow {
  start(): unknown;
  stop(): SlowCallback[];
}

export interface DriftSlowCallback {
  type: string;
  ms: number;
  /** ms since the window started. */
  atMs: number;
  /** 0 = its own scheduling stack; 1 = inherited from its chain; -1 = unknown. */
  hops: number;
  /** The scheduling stack, paths shortened; null when unknown. */
  scheduledAt: string | null;
}

export interface DriftProfileSummary {
  timestamp: string;
  driftSeconds: number;
  windowMs: number;
  thresholdMs: number;
  slowCallbacks: DriftSlowCallback[];
  /** Present (true) when entries were dropped to fit `maxLineBytes`. */
  truncated?: boolean;
}

export interface DriftProfilerOptions {
  projectDir: string;
  /** A drift at or above this many seconds opens a window (default 5). */
  thresholdSeconds?: number;
  /** How long one window watches, ms (default 60 000). */
  windowMs?: number;
  /** A callback held at least this long is kept, ms (default 1000). */
  thresholdMs?: number;
  /** Minimum gap between the START of two windows, ms (default 600 000). */
  cooldownMs?: number;
  /** Slow callbacks kept per window (default 25). */
  maxReports?: number;
  /** Summary lines kept in the file (default 200). */
  maxLines?: number;
  /** Byte cap for one summary line (default 16 384, never below 256). */
  maxLineBytes?: number;
  /** Window factory (tests inject a fake). Default: a fresh BootSlowCallbackAttributor. */
  windowFactory?: (opts: BootSlowCallbackOptions) => SlowCallbackWindow;
  /** Waits out the window (tests resolve it at once). */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Log sink for the single error line (default console.warn). */
  warn?: (msg: string) => void;
  /** Evidence sink (default the shared feature-evidence log). */
  recordEvidence?: (kind: 'fired' | 'error', reason: string, context: Record<string, number | string>) => void;
}

const MAX_STACK_CHARS = 1200;

/** Shorten every absolute path in a stack to the part after `/dist/` or `/src/`, else its last two segments. */
export function shortenStack(stack: string | null): string | null {
  if (!stack) return null;
  const out = stack.replace(/(?:file:\/\/)?\/[^\s():]+/g, (p) => {
    const m = p.match(/\/(?:dist|src)\/(.+)$/);
    if (m) return m[1];
    const parts = p.split('/').filter(Boolean);
    return parts.slice(-2).join('/');
  });
  return out.length > MAX_STACK_CHARS ? out.slice(0, MAX_STACK_CHARS) : out;
}

/** One JSON line within `maxLineBytes`: drop the shortest callbacks first, then mark truncated. */
export function serializeBounded(summary: DriftProfileSummary, maxLineBytes: number): string {
  const s: DriftProfileSummary = { ...summary, slowCallbacks: [...summary.slowCallbacks].sort((a, b) => b.ms - a.ms) };
  let line = JSON.stringify(s);
  while (Buffer.byteLength(line, 'utf-8') > maxLineBytes && s.slowCallbacks.length > 0) {
    s.slowCallbacks.pop();
    s.truncated = true;
    line = JSON.stringify(s);
  }
  return line;
}

export class DriftProfiler {
  private readonly file: string;
  private readonly thresholdSeconds: number;
  private readonly windowMs: number;
  private readonly thresholdMs: number;
  private readonly cooldownMs: number;
  private readonly maxReports: number;
  private readonly maxLines: number;
  private readonly maxLineBytes: number;
  private readonly windowFactory: (opts: BootSlowCallbackOptions) => SlowCallbackWindow;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly warn: (msg: string) => void;
  private readonly recordEvidence: NonNullable<DriftProfilerOptions['recordEvidence']>;
  private running: Promise<void> | null = null;
  private lastStartAtMs: number | null = null;
  private errorLogged = false;
  private profilesWritten = 0;
  private errors = 0;

  constructor(opts: DriftProfilerOptions) {
    this.file = path.join(opts.projectDir, DRIFT_PROFILES_FILE);
    this.thresholdSeconds = opts.thresholdSeconds ?? 5;
    this.windowMs = opts.windowMs ?? 60_000;
    this.thresholdMs = opts.thresholdMs ?? 1_000;
    this.cooldownMs = opts.cooldownMs ?? 600_000;
    this.maxReports = Math.max(1, opts.maxReports ?? 25);
    this.maxLines = Math.max(1, opts.maxLines ?? 200);
    this.maxLineBytes = Math.max(256, opts.maxLineBytes ?? 16_384);
    this.windowFactory = opts.windowFactory ?? ((o) => new BootSlowCallbackAttributor(o));
    this.sleep = opts.sleep ?? ((ms) => new Promise<void>((resolve) => { const t = setTimeout(resolve, ms); t.unref?.(); }));
    this.now = opts.now ?? Date.now;
    this.warn = opts.warn ?? ((m) => console.warn(m));
    this.recordEvidence = opts.recordEvidence ?? ((kind, reason, context) => {
      featureEvidence.record(DRIFT_PROFILER_FEATURE_ID, { kind, reason, context });
    });
  }

  /**
   * A drift of `driftSeconds` happened. Opens a window when the drift is at or above the
   * threshold, none is open, and the cooldown has passed. Never throws. Returns the open
   * window's promise when one was started (tests await it), else null.
   */
  onDrift(driftSeconds: number): Promise<void> | null {
    try {
      if (!Number.isFinite(driftSeconds) || driftSeconds < this.thresholdSeconds) return null;
      if (this.running) return null;
      const now = this.now();
      if (this.lastStartAtMs !== null && now - this.lastStartAtMs < this.cooldownMs) return null;
      this.lastStartAtMs = now;
      this.running = this.watchOnce(driftSeconds).finally(() => { this.running = null; });
      return this.running;
    } catch (err) { // @silent-fallback-ok: signal-only profiler; a fault is logged once and never reaches the detector
      this.noteError('on-drift', err);
      return null;
    }
  }

  isRunning(): boolean { return this.running !== null; }

  getStats(): { profilesWritten: number; errors: number; running: boolean; lastStartAtMs: number | null } {
    return { profilesWritten: this.profilesWritten, errors: this.errors, running: this.running !== null, lastStartAtMs: this.lastStartAtMs };
  }

  private async watchOnce(driftSeconds: number): Promise<void> {
    let window: SlowCallbackWindow | null = null;
    try {
      window = this.windowFactory({
        windowMs: this.windowMs,
        thresholdMs: this.thresholdMs,
        maxReports: this.maxReports,
        // The window is ended by this class (below), so the attributor's own end timer is disarmed,
        // and its per-callback log lines stay out of the server log: the summary line carries them.
        setTimer: () => ({}),
        log: () => {},
      });
      const startedAt = this.now();
      window.start();
      await this.sleep(this.windowMs);
      const reports = window.stop();
      window = null;
      const summary: DriftProfileSummary = {
        timestamp: new Date(this.now()).toISOString(),
        driftSeconds,
        windowMs: Math.max(0, this.now() - startedAt),
        thresholdMs: this.thresholdMs,
        slowCallbacks: reports.map((r) => ({ type: r.type, ms: r.ms, atMs: r.atMs, hops: r.hops, scheduledAt: shortenStack(r.scheduledAt) })),
      };
      await this.append(serializeBounded(summary, this.maxLineBytes));
      this.profilesWritten += 1;
      this.recordEvidence('fired', 'drift-window-written', { driftSeconds, slowCallbacks: summary.slowCallbacks.length });
    } catch (err) { // @silent-fallback-ok: signal-only profiler; the error is logged once and recorded as evidence
      this.noteError('window', err);
    } finally {
      if (window) {
        try { window.stop(); } catch { /* @silent-fallback-ok: stopping an already-stopped window is harmless */ }
      }
    }
  }

  private async append(line: string): Promise<void> {
    await fs.promises.mkdir(path.dirname(this.file), { recursive: true });
    await fs.promises.appendFile(this.file, line + '\n', 'utf-8');
    // Bounded file: keep the last maxLines lines (at most maxLines × maxLineBytes bytes, read once per window).
    const text = await fs.promises.readFile(this.file, 'utf-8');
    const lines = text.split('\n').filter((l) => l.length > 0);
    if (lines.length > this.maxLines) {
      const tmp = `${this.file}.tmp`;
      await fs.promises.writeFile(tmp, lines.slice(-this.maxLines).join('\n') + '\n', 'utf-8');
      await fs.promises.rename(tmp, this.file);
    }
  }

  private noteError(where: string, err: unknown): void {
    this.errors += 1;
    const msg = err instanceof Error ? err.message : String(err);
    if (!this.errorLogged) {
      this.errorLogged = true;
      this.warn(`[DriftProfiler] ${where} failed (signal only, further errors are not logged): ${msg.slice(0, 200)}`);
    }
    try {
      this.recordEvidence('error', `${where}-failed`, { message: msg.slice(0, 200) });
    } catch { /* @silent-fallback-ok: evidence is best-effort and never reaches the caller */ }
  }
}

/** The part of SleepWakeDetector the wiring needs (its additive `drift` event). */
export interface DriftSource {
  on(event: 'drift', listener: (e: { seconds: number }) => void): unknown;
}

/**
 * Server wiring: when `monitoring.driftProfiler.enabled` resolves on (through the
 * developmentAgent gate — live on a dev agent, dark on the fleet), build a DriftProfiler
 * and feed it every `drift` the detector emits. Lives here, not inline in server.ts, so the
 * server's start function stays under TypeScript's control-flow analysis size limit.
 * Never throws; returns the profiler, or null when off or when wiring failed.
 */
export function wireDriftProfiler(
  detector: DriftSource,
  config: Pick<InstarConfig, 'projectDir' | 'monitoring' | 'developmentAgent'>,
  log: { info: (m: string) => void; error: (m: string) => void } = { info: (m) => console.log(m), error: (m) => console.error(m) },
): DriftProfiler | null {
  try {
    const cfg = config.monitoring?.driftProfiler;
    if (!resolveDevAgentGate(cfg?.enabled, config)) return null;
    const profiler = new DriftProfiler({
      projectDir: config.projectDir,
      thresholdSeconds: cfg?.thresholdSeconds,
      windowMs: cfg?.windowMs,
      thresholdMs: cfg?.thresholdMs,
      cooldownMs: cfg?.cooldownMs,
      maxReports: cfg?.maxReports,
      maxLines: cfg?.maxLines,
      maxLineBytes: cfg?.maxLineBytes,
    });
    detector.on('drift', (e) => { profiler.onDrift(e.seconds); });
    log.info('  DriftProfiler enabled (names slow callbacks after an event-loop drift via async_hooks, signal only)');
    return profiler;
  } catch (err) { // @silent-fallback-ok: wiring a signal-only profiler must never stop the server booting
    log.error(`  DriftProfiler wiring failed (non-fatal): ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}
