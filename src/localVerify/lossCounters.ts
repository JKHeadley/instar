/**
 * Governed by: Observable Intelligence; Signal vs. Authority.
 *
 * Test-line loss counters for one Pacific day, computed from the Local Verify audit log
 * (`logs/local-verify.jsonl` and its rotated files). Read-only: nothing here writes, gates or
 * changes a run. Served by GET /local-verify/losses (lossCountersRoutes.ts).
 *
 *   A1 handoffs        for each result on the faster machine (a `record` line with source 'peer'):
 *                      minutes from that result to the next admission there (`peer-dispatch-accepted`
 *                      with a PR). A pass is timed from its landing (the `merge-handoff-result` line
 *                      with outcome 'merged' for the same PR), a failure from its result line. With no
 *                      admission yet, the gap runs to `now` and is marked open.
 *   A3 mainChecks      full main-line checks: `timer` = distinct heads with a `main-local-corroboration`
 *                      line (owed by the refresh-age timer); `audits` = distinct heads with a
 *                      `main-equal-tree-credit-declined` line, reason 'squash-audit-inputs-unproved'.
 *                      Whether a check was planned is not in the log, so it is not counted here.
 *   A4 passesNotMerged passing runs of a change (a `record` line, outcome 'success', PR > 0) with no
 *                      'merged' hand-off result for that PR within 10 minutes. A pass younger than
 *                      10 minutes is `pending`, not counted.
 *   A5 repeatedMoved   a pass of a change that the same change on the same head passed again later,
 *                      where the first hand-off after the earlier pass says main had moved
 *                      ('merge-handoff-stale-base' with recordedBase != currentMainHead, or a result
 *                      containing 'base-moved'). The earlier pass is counted, on the day it finished.
 *
 * Every count is on the Pacific day of its event. `coverage.complete` is false when the oldest
 * line read is later than the start of that day (the rotated files no longer reach it): a partial
 * count is never shown as a full one.
 */
import fs from 'node:fs';
import path from 'node:path';

export const LOSS_COUNTERS_LIMITS = {
  /** Rotated files read at most (the live file plus .1 .. .N). */
  maxRotatedFiles: 4,
  /** A pass with no landing within this many minutes counts for A4. */
  passToMergeMinutes: 10,
} as const;

export interface LossLine {
  ts?: unknown; event?: unknown; pr?: unknown; source?: unknown; outcome?: unknown; result?: unknown;
  reason?: unknown; headSha?: unknown; recordedBase?: unknown; currentMainHead?: unknown;
}

export interface LossCounters {
  day: string;
  coverage: { oldestLine: string | null; complete: boolean; readError: string | null };
  a1: { handoffs: Array<{ at: string; pr: number; failed: boolean; minutes: number; open: boolean }>; lastMinutes: number | null };
  a3: { timer: number; audits: number; total: number };
  a4: { passes: number; notMergedWithin10: number; pending: number; prs: number[] };
  a5: { repeated: number; repeatedMainMoved: number };
}

const PT = 'America/Los_Angeles';
const DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: PT, year: 'numeric', month: '2-digit', day: '2-digit' });

/** The Pacific calendar day (YYYY-MM-DD) of an instant. */
export function pacificDay(ms: number): string {
  return DAY_FMT.format(new Date(ms));
}

/** The first instant of a Pacific day, found by stepping back from the day's UTC noon (DST-safe). */
export function pacificDayStartMs(day: string): number {
  const noon = Date.parse(`${day}T12:00:00Z`);
  let lo = noon - 36 * 3600_000;
  let hi = noon;
  // Binary search for the first ms whose Pacific day is `day`.
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (pacificDay(mid) < day) lo = mid; else hi = mid;
  }
  return hi;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) ? v : null);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const ms = (v: unknown): number => (typeof v === 'string' ? Date.parse(v) : NaN);

/** Pure: compute the four counters for `day` from audit lines in file order. */
export function computeLossCounters(lines: LossLine[], day: string, nowMs: number, oldestLine: string | null = null, readError: string | null = null): LossCounters {
  const onDay = (t: number) => Number.isFinite(t) && pacificDay(t) === day;
  const merged = new Map<number, number[]>(); // pr -> merged landing times
  const accepted: number[] = [];
  for (const e of lines) {
    const t = ms(e.ts);
    if (!Number.isFinite(t)) continue;
    if (e.event === 'merge-handoff-result' && e.outcome === 'merged' && num(e.pr)) {
      const a = merged.get(num(e.pr)!) ?? []; a.push(t); merged.set(num(e.pr)!, a);
    } else if (e.event === 'peer-dispatch-accepted' && num(e.pr)) {
      accepted.push(t);
    }
  }
  accepted.sort((x, y) => x - y);
  const firstMergeAtOrAfter = (pr: number, t: number) => (merged.get(pr) ?? []).filter((x) => x >= t).sort((x, y) => x - y)[0];

  // A1
  const handoffs: LossCounters['a1']['handoffs'] = [];
  // A3
  const timerHeads = new Set<string>();
  const auditHeads = new Set<string>();
  // A4
  let passes = 0, notMerged = 0, pending = 0;
  const notMergedPrs: number[] = [];
  // A5: (pr|head) -> pass times; first hand-off cause after each pass
  const passTimes = new Map<string, number[]>();
  const lastPass = new Map<number, string>(); // pr -> key|time of its latest pass
  const causeAfter = new Map<string, 'moved' | 'other'>();

  for (const e of lines) {
    const t = ms(e.ts);
    if (!Number.isFinite(t)) continue;
    const pr = num(e.pr);
    if (e.event === 'record' && pr) {
      const failed = e.outcome !== 'success';
      if (e.source === 'peer' && onDay(t)) {
        const t0 = failed ? t : (firstMergeAtOrAfter(pr, t) ?? t);
        const next = accepted.find((x) => x > t0);
        handoffs.push({
          at: new Date(t0).toISOString(), pr, failed,
          minutes: Math.round((((next ?? nowMs) - t0) / 60_000) * 10) / 10,
          open: next === undefined,
        });
      }
      if (!failed) {
        if (onDay(t)) {
          passes++;
          const m = firstMergeAtOrAfter(pr, t);
          const limit = LOSS_COUNTERS_LIMITS.passToMergeMinutes * 60_000;
          if (m !== undefined && m - t <= limit) { /* landed in time */ }
          else if (nowMs - t < limit) pending++;
          else { notMerged++; notMergedPrs.push(pr); }
        }
        const head = str(e.headSha).slice(0, 12);
        if (head) {
          const key = `${pr}|${head}`;
          const a = passTimes.get(key) ?? []; a.push(t); passTimes.set(key, a);
          lastPass.set(pr, `${key}|${t}`);
        }
      }
    } else if ((e.event === 'merge-handoff-stale-base' || e.event === 'merge-handoff-result') && pr && lastPass.has(pr)) {
      const k = lastPass.get(pr)!;
      if (!causeAfter.has(k)) {
        const res = str(e.outcome) || str(e.result) || str(e.reason);
        const moved = (e.event === 'merge-handoff-stale-base' && e.recordedBase !== e.currentMainHead) || res.includes('base-moved');
        causeAfter.set(k, moved ? 'moved' : 'other');
      }
    } else if (e.event === 'main-local-corroboration' && onDay(t) && str(e.headSha)) {
      timerHeads.add(str(e.headSha));
    } else if (e.event === 'main-equal-tree-credit-declined' && e.reason === 'squash-audit-inputs-unproved' && onDay(t) && str(e.headSha)) {
      auditHeads.add(str(e.headSha));
    }
  }

  let repeated = 0, repeatedMoved = 0;
  for (const [key, times] of passTimes) {
    const sorted = [...times].sort((x, y) => x - y);
    for (let i = 0; i < sorted.length - 1; i++) {
      if (!onDay(sorted[i])) continue;
      repeated++;
      if (causeAfter.get(`${key}|${sorted[i]}`) === 'moved') repeatedMoved++;
    }
  }

  const dayStart = pacificDayStartMs(day);
  return {
    day,
    coverage: { oldestLine, complete: readError === null && oldestLine !== null && ms(oldestLine) < dayStart, readError },
    a1: { handoffs, lastMinutes: handoffs.length ? handoffs[handoffs.length - 1].minutes : null },
    a3: { timer: timerHeads.size, audits: auditHeads.size, total: timerHeads.size + auditHeads.size },
    a4: { passes, notMergedWithin10: notMerged, pending, prs: notMergedPrs },
    a5: { repeated, repeatedMainMoved: repeatedMoved },
  };
}

/**
 * Read the audit log oldest first: rotated files (.N .. .1) then the live file, stopping at the
 * first rotated file whose newest line is before `fromMs` (older files cannot hold the day).
 * A missing live file is an empty log; any other read failure is reported, never read as zero.
 */
export function readLossLines(stateDir: string, fromMs: number): { lines: LossLine[]; oldestLine: string | null; readError: string | null } {
  const live = path.join(stateDir, 'logs', 'local-verify.jsonl');
  const files: string[] = [];
  for (let i = 1; i <= LOSS_COUNTERS_LIMITS.maxRotatedFiles; i++) {
    const p = `${live}.${i}`;
    if (!fs.existsSync(p)) break;
    // A rotated file last written before the day cannot hold it, and nothing older can either; the
    // newer file then starts before the day, so coverage still reads complete.
    let mtime = 0;
    try { mtime = fs.statSync(p).mtimeMs; } catch { break; } // @silent-fallback-ok — an unreadable rotated file ends the walk; coverage then says incomplete
    if (mtime < fromMs) break;
    files.unshift(p);
  }
  files.push(live);
  const lines: LossLine[] = [];
  let oldestLine: string | null = null;
  for (const f of files) {
    let text: string;
    try { text = fs.readFileSync(f, 'utf8'); } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') continue;
      return { lines, oldestLine, readError: 'audit-log-unreadable' };
    }
    for (const raw of text.split('\n')) {
      if (!raw) continue;
      let o: LossLine;
      try { o = JSON.parse(raw) as LossLine; } catch { continue; } // @silent-fallback-ok — a torn line
      if (oldestLine === null && typeof o.ts === 'string' && o.ts.startsWith('20')) oldestLine = o.ts;
      lines.push(o);
    }
  }
  return { lines, oldestLine, readError: null };
}
