/**
 * One more try inside the run, for a limited time (`monitoring.localVerify.laneShards.oneRetryUntil`, a time
 * at most 48 hours ahead when it is set).
 *
 * The repeat alone of a failed test file exists already; it is refused for a file whose imports reach the
 * change. Until that time such a file may have it too, if at most two cases failed in the whole run and the
 * change does not edit the test file. It gets 60 seconds, and every failed case has to pass by name. If the
 * failed cases can be picked by name, only they run, once, and not their whole file after them. A case that
 * was saved this way before is not saved again.
 *
 * Every try, and every red file that got none, is one line in ONE_RETRY_FILE.
 */
import type { FileCounts } from './laneReport.js';

export const ONE_RETRY_FILE = 'one-retry.jsonl';
export const ONE_RETRY_MS = 60_000;
export const ONE_RETRY_CASES = 2;
const LONGEST_MS = 48 * 60 * 60_000;

export interface OneRetryRow {
  at: string; pr: number; head: string; file: string; cases: string[]; firstError: string; ownFile: boolean;
  /** Whether the repeat would have been allowed without this trial. */
  oldRule: boolean;
  /** Seconds of the repeat; null when there was none. */
  seconds: number | null;
  /** `passed`, or how the repeat ended, or why there was none. */
  result: string;
}

/** On until the named time. A time further ahead than 48 hours is no trial and counts as off. */
export function oneRetryOn(until: unknown, now: number): boolean {
  const t = typeof until === 'string' ? Date.parse(until) : NaN;
  return Number.isFinite(t) && now < t && t - now <= LONGEST_MS;
}

/** The earlier lines, or null when the file is there and cannot be read whole. */
export function readOneRetryRows(there: boolean, text: string | null): OneRetryRow[] | null {
  if (!there) return [];
  if (text === null) return null;
  try {
    const rows = text.split('\n').filter(Boolean).map((l) => JSON.parse(l) as OneRetryRow);
    return rows.every((r) => typeof r?.file === 'string' && typeof r.at === 'string' && Array.isArray(r.cases)) ? rows : null;
  } catch { return null; /* @silent-fallback-ok: the caller gives no try and says so */ }
}

/** Why a file whose imports reach the change gets no repeat, or null when it may have one. */
export function oneRetryRefusal(file: string, c: FileCounts | undefined, failedInRun: number, before: readonly OneRetryRow[] | null, now: number): string | null {
  const names = (c?.failedTests ?? []).map((t) => t.name);
  if (!c || names.length === 0 || names.length !== c.failed || c.fileLevelFailure === true) return 'error outside a test';
  if (failedInRun > ONE_RETRY_CASES) return 'more than two cases';
  if (before === null) return 'earlier tries unreadable';
  const saved = before.some((r) => !r.oldRule && r.result === 'passed' && r.file === file && now - Date.parse(r.at) <= LONGEST_MS && r.cases.some((n) => names.includes(n)));
  return saved ? 'same case saved before' : null;
}

export function oneRetryRow(r: Omit<OneRetryRow, 'cases' | 'firstError'>, c: FileCounts | undefined): OneRetryRow {
  return { ...r, cases: (c?.failedTests ?? []).map((t) => t.name).slice(0, 5), firstError: (c?.failedTests?.[0]?.line ?? c?.message ?? '').split('\n')[0].slice(0, 300) };
}
