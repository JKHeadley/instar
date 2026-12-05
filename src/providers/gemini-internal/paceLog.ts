/**
 * The internal Gemini door's pacing record (round-9 D97).
 *
 * Every pacer shed is recorded with its LANE (to this local log and, through
 * the provider's `onShed`, to the usage ledger), and every Google 429 is
 * counted. The weekly line states both. Tuning: when the last 7 days had sheds
 * but ZERO Google 429s, the targets were too cautious, so the agent raises them
 * (by 25%) with a logged reason; any 429 in the window means no raise. A raise
 * happens at most once per 7 days and stops at 4x the shipped defaults (a
 * runaway guard the agent may lift with its own logged reason). Days are the
 * America/Los_Angeles dates (Google's free-tier day).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { LlmLane } from '../../monitoring/LlmQueue.js';

export const GEMINI_PACE_LOG_RELATIVE = 'state/gemini-internal-pace-log.json';
export const GEMINI_TARGETS_RELATIVE = 'state/gemini-internal-targets.json';
export const GEMINI_TARGET_RAISE_FACTOR = 1.25;
export const GEMINI_TARGET_CEILING_FACTOR = 4;
const WEEK_DAYS = 7;
const DAY_MS = 86_400_000;

export interface PaceDay { background: number; interactive: number; google429: number }
interface PaceFile { version: 1; days: Record<string, PaceDay> }
export interface GeminiTargets { perMinute: number; perDay: number; raisedAt: string; reason: string }

export function pacificDay(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

function readJson(file: string): unknown {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return undefined; } // @silent-fallback-ok — absent = empty log
}
function writeAtomic(file: string, value: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export class GeminiPaceLog {
  private readonly file: string;
  private readonly targetsFile: string;
  private readonly now: () => number;

  constructor(stateDir: string, now: () => number = Date.now) {
    this.file = path.join(stateDir, ...GEMINI_PACE_LOG_RELATIVE.split('/'));
    this.targetsFile = path.join(stateDir, ...GEMINI_TARGETS_RELATIVE.split('/'));
    this.now = now;
  }

  private load(): PaceFile {
    const raw = readJson(this.file) as PaceFile | undefined;
    return raw && raw.version === 1 && raw.days && typeof raw.days === 'object' ? raw : { version: 1, days: {} };
  }

  private bump(field: keyof PaceDay): void {
    const f = this.load();
    const key = pacificDay(this.now());
    const d = f.days[key] ?? { background: 0, interactive: 0, google429: 0 };
    d[field] += 1;
    f.days[key] = d;
    // keep 30 days
    const cutoff = pacificDay(this.now() - 30 * DAY_MS);
    for (const k of Object.keys(f.days)) if (k < cutoff) delete f.days[k];
    writeAtomic(this.file, f);
  }

  recordShed(lane: LlmLane): void { this.bump(lane === 'interactive' ? 'interactive' : 'background'); }
  record429(): void { this.bump('google429'); }

  /** The last 7 Pacific days, today included. */
  week(): { sheds: number; background: number; interactive: number; google429: number; days: number } {
    const f = this.load();
    const keys = new Set(Array.from({ length: WEEK_DAYS }, (_, i) => pacificDay(this.now() - i * DAY_MS)));
    const out = { sheds: 0, background: 0, interactive: 0, google429: 0, days: WEEK_DAYS };
    for (const [k, d] of Object.entries(f.days)) {
      if (!keys.has(k)) continue;
      out.background += d.background; out.interactive += d.interactive; out.google429 += d.google429;
    }
    out.sheds = out.background + out.interactive;
    return out;
  }

  /** The weekly line, in plain words. */
  weeklyLine(): string {
    const w = this.week();
    if (w.sheds === 0 && w.google429 === 0) return 'Free Gemini key: every quick check this week fit within its pace.';
    return `Free Gemini key: ${w.sheds} quick check${w.sheds === 1 ? '' : 's'} this week used simple rules instead because of pacing (${w.background} background, ${w.interactive} owner-facing), and Google asked it to slow down ${w.google429} time${w.google429 === 1 ? '' : 's'}.`;
  }

  readTargets(): GeminiTargets | null {
    const t = readJson(this.targetsFile) as GeminiTargets | undefined;
    return t && Number.isFinite(t.perMinute) && t.perMinute > 0 && Number.isFinite(t.perDay) && t.perDay > 0 ? t : null;
  }

  /**
   * D97 tuning, run with the weekly line. Returns the new targets when raised
   * (persisted, with the reason logged), else null.
   */
  tune(current: { perMinute: number; perDay: number }, defaults: { perMinute: number; perDay: number }, log: (line: string) => void = () => undefined): GeminiTargets | null {
    const w = this.week();
    if (w.sheds === 0 || w.google429 > 0) return null;
    const prior = this.readTargets();
    if (prior && this.now() - Date.parse(prior.raisedAt) < WEEK_DAYS * DAY_MS) return null;
    const perMinute = Math.min(Math.ceil(current.perMinute * GEMINI_TARGET_RAISE_FACTOR), defaults.perMinute * GEMINI_TARGET_CEILING_FACTOR);
    const perDay = Math.min(Math.ceil(current.perDay * GEMINI_TARGET_RAISE_FACTOR), defaults.perDay * GEMINI_TARGET_CEILING_FACTOR);
    if (perMinute <= current.perMinute && perDay <= current.perDay) {
      log(`[gemini-internal] pacing targets are at the ${GEMINI_TARGET_CEILING_FACTOR}x runaway ceiling; not raised (${w.sheds} sheds, 0 Google 429s this week)`);
      return null;
    }
    const reason = `${w.sheds} pacing sheds and zero Google 429s in the last 7 days: the targets were more cautious than Google needed`;
    const next: GeminiTargets = { perMinute, perDay, raisedAt: new Date(this.now()).toISOString(), reason };
    writeAtomic(this.targetsFile, next);
    log(`[gemini-internal] pacing targets raised to ${perMinute}/min and ${perDay}/day: ${reason}`);
    return next;
  }
}

/** The usage-ledger row for one shed (server wiring: UsageLedger.enqueueInvocation). */
export function shedLedgerInvocation(e: { lane: LlmLane; reason: string; at: number }): {
  feature: string; framework: string; model: null; startedAt: number; endedAt: number; outcome: 'error'; usage: null; jobSlug: null; runId: null;
} {
  return { feature: `gemini-internal-shed:${e.lane}:${e.reason}`, framework: 'gemini-api-internal', model: null, startedAt: e.at, endedAt: e.at, outcome: 'error', usage: null, jobSlug: null, runId: null };
}
