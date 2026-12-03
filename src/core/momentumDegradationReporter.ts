/**
 * Project Momentum's guarded, rate-limited front for DegradationReporter.
 *
 * DegradationReporter.report() does not dedupe: every call warns, persists, and may file feedback.
 * Momentum's failure paths can sit inside per-pass or per-project loops, so this front reports each
 * (feature, key) at most once per window. It also swallows any throw from the reporter, because
 * reporting a degradation must never change the caller's own control flow.
 */
import { DegradationReporter, type DegradationEvent } from '../monitoring/DegradationReporter.js';

type ReportInput = Omit<DegradationEvent, 'timestamp' | 'reported' | 'alerted'>;

/** One report per feature and key per hour. */
export const MOMENTUM_DEGRADATION_WINDOW_MS = 60 * 60 * 1000;
const MAX_KEYS = 2000;
const lastReportedAt = new Map<string, number>();

export const momentumDegradationReporter = {
  /** Report unless the same feature and key was reported within the window. Returns whether it reported. */
  report(input: ReportInput, dedupeKey = '', now: number = Date.now()): boolean {
    const key = `${input.feature}\u0000${dedupeKey}`;
    const prev = lastReportedAt.get(key);
    if (prev !== undefined && now - prev < MOMENTUM_DEGRADATION_WINDOW_MS) return false;
    if (lastReportedAt.size >= MAX_KEYS) lastReportedAt.clear();
    lastReportedAt.set(key, now);
    try {
      DegradationReporter.getInstance().report(input);
    } catch {
      // @silent-fallback-ok — a failure inside the reporter must never change the Momentum caller's behaviour.
    }
    return true;
  },
  /** Test seam: forget every remembered report. */
  resetForTests(): void { lastReportedAt.clear(); },
};
