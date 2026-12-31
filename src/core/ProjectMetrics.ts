/**
 * Project metrics: what a project's number says, and in which colour.
 *
 * Pure: types, the definition check and the colour rules. No I/O. Dates come from Project Momentum's milestones;
 * readings are written by the server after it ran the reader program, never by a session.
 *
 * There is no default colour. A case no rule covers is grey, and grey never counts as good.
 */

import { checkRun, judgeRun, type RunRule } from './ProjectMetricRuns.js';

export type MetricColour = 'green' | 'amber' | 'red' | 'grey';

export interface ProjectMetric {
  id: string;
  /** Shown on the page; says what is measured. */
  name: string;
  /**
   * `result`: what the project is for. `counter`: shows when the result only looks good. `cause`: a number on the way that
   * the owner doesn't feel himself; shown, never part of the project's colour.
   */
  role: 'result' | 'counter' | 'cause';
  /** `climb`: reach the target. `hold`: a standing duty, stay at the target or better. */
  kind: 'climb' | 'hold';
  unit: string;
  /** The value in a sentence: "{value} of plants were missed". */
  sentence?: string;
  better: 'up' | 'down';
  target: number;
  /** How old the source of a reading may be. */
  freshForMinutes: number;
  /** Fewer cases than this is no measurement. */
  minCases: number;
  /** The day (YYYY-MM-DD) on which the goal is set. While it stands here `target` is no goal yet, and the number is grey. */
  goalFrom?: string;
  /** The day (YYYY-MM-DD) the first number is expected; shown only while there is none. One that is no day is not shown. */
  firstOn?: string;
  /** What the page says when the program counted its cases and what it looks for was in none of them: "None seen yet". Only for a `cause`. */
  noneText?: string;
  /** Who counted by hand, for a number whose program reads a hand count. */
  countedBy?: string;
  /** What one case is called, singular and plural: ['gate opening', 'gate openings']. */
  caseName?: [string, string];
  /** One sentence in the project's own words about what the number does not show. */
  note?: string;
  /** What one case must have to count, for whoever judges a milestone on this number: the name alone can't say it. Part of the check's hash. */
  counts?: string;
  /** The goal counts only when held for this many days or weeks in a row (src/core/ProjectMetricRuns.ts). */
  inARow?: RunRule;
  /**
   * Where the number started, from a record older than its first reading here: the first seven full days of that record
   * (fourteen for a number that covers two weeks),
   * whether they make today look better or worse. Without it the first reading is the start.
   */
  startFrom?: { value: number; from: string; to: string; source: string };
  /** Stands beside the leading number at the top of the page. */
  first?: boolean;
  /** Momentum milestone id -> the value that reaches it. */
  steps?: Record<string, number>;
  /** The day (YYYY-MM-DD) a step is due, for a step without a milestone of its own. A milestone's date always wins. */
  stepDays?: Record<string, string>;
}

export interface MetricReading {
  /** The time of the source (ms), as the program reported it. */
  at: number;
  value: number | null;
  cases: number;
  /** Why there is no value, when the program failed or says so itself. */
  why?: string;
}

export interface MetricVerdict {
  colour: MetricColour;
  why:
    | 'goal-follows' | 'none-yet' | 'never-measured' | 'unreadable' | 'stale' | 'too-few-cases'
    | 'missed-goal' | 'worse-than-start' | 'no-better-than-start' | 'moving-away'
    | 'too-early' | 'no-date' | 'too-slow' | 'counter-not-green'
    | 'at-target' | 'on-course';
  value: number | null;
  start: number | null;
  /** The day of the first reading (ms) when that is the start; null when `startFrom` names its own days. */
  startedAt: number | null;
  /** When the newest usable reading was taken; what "not measured since" names. */
  measuredAt: number | null;
  /** Share of the way from start to target, 0 to 1. Null for a level to hold or without a reading. */
  progress: number | null;
  /** When the target is reached at the present pace, or null when the pace doesn't lead there. */
  estimate: number | null;
}

const DAY = 86_400_000;
/** Below this many days with readings a trend is a guess. */
export const TREND_MIN_DAYS = 3;
const TREND_DAYS = 14;
/** Turning back is said only after a full week of readings: three days can be a weekend.
 * These are days WITH a reading, so a number read every other day waits two weeks, and one read weekly never gets this word.
 * Its absence is not "all well": such a number still turns red against its start. */
const BACK_MIN_DAYS = 7;
/** A clock may run ahead by this much; a source further in the future is unreadable. */
const FUTURE_SLACK = 5 * 60_000;
/** Changes smaller than this share of the whole way are noise, not a direction. */
const NOISE = 0.05;

const median = (v: number[]): number => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const usable = (m: ProjectMetric, r: MetricReading): boolean => typeof r.value === 'number' && Number.isFinite(r.value) && Number.isFinite(r.at) && r.cases >= m.minCases;
/** Is `a` at least as good as `b`? */
export const atLeast = (m: Pick<ProjectMetric, 'better'>, a: number, b: number): boolean => (m.better === 'up' ? a >= b : a <= b);

/** One value per day (the middle one), oldest first. */
export function dailyValues(m: ProjectMetric, readings: ReadonlyArray<MetricReading>): Array<{ day: number; value: number }> {
  const by = new Map<number, number[]>();
  for (const r of readings) if (usable(m, r)) { const d = Math.floor(r.at / DAY); by.set(d, [...(by.get(d) ?? []), r.value as number]); }
  return [...by].sort((a, b) => a[0] - b[0]).map(([day, v]) => ({ day, value: median(v) }));
}

/** Change per day over the last two weeks, positive when it moves towards the target. Null under three days. */
function pace(m: ProjectMetric, readings: ReadonlyArray<MetricReading>): number | null {
  const all = dailyValues(m, readings);
  const last = all[all.length - 1];
  const pts = last ? all.filter((p) => last.day - p.day < TREND_DAYS) : [];
  if (pts.length < TREND_MIN_DAYS) return null;
  const mx = pts.reduce((s, p) => s + p.day, 0) / pts.length;
  const my = pts.reduce((s, p) => s + p.value, 0) / pts.length;
  const slope = pts.reduce((s, p) => s + (p.day - mx) * (p.value - my), 0) / pts.reduce((s, p) => s + (p.day - mx) ** 2, 0);
  return m.better === 'up' ? slope : -slope;
}

/**
 * One number alone, first rule that fits wins. `due` is the milestone's target date (ms) from Momentum, or null.
 * `readings` stand in the order they were written. The one written last decides, also when it is unusable and whatever
 * time its source names: an older good one never hides a failed measurement, and a time in the future blocks nothing.
 */
export function judgeMetric(m: ProjectMetric, readings: ReadonlyArray<MetricReading>, now: number, due: number | null): MetricVerdict {
  const good = readings.filter((r) => usable(m, r) && r.at <= now + FUTURE_SLACK);
  const newest = readings[readings.length - 1];
  const last = good[good.length - 1] ?? null;
  const start = good.length ? m.startFrom?.value ?? good[0].value : null;
  const startedAt = m.startFrom ? null : good[0]?.at ?? null;
  const base = { value: last?.value ?? null, start, startedAt, measuredAt: last?.at ?? null, progress: null, estimate: null };
  const grey = (why: MetricVerdict['why']): MetricVerdict => ({ ...base, colour: 'grey', why });
  if (!newest) return grey('never-measured');
  // A complete count that found none is an answer; an older share is no longer true then. A reading with a reason is a failed one.
  if (m.noneText !== undefined && newest.value === null && !newest.why && newest.cases >= m.minCases && newest.at <= now + FUTURE_SLACK && now - newest.at <= m.freshForMinutes * 60_000) return { ...grey('none-yet'), value: null, measuredAt: newest.at };
  if (typeof newest.value !== 'number' || !Number.isFinite(newest.value) || !Number.isFinite(newest.at) || newest.at > now + FUTURE_SLACK) return grey('unreadable');
  if (!(newest.cases >= m.minCases)) return grey('too-few-cases');
  if (!(now - newest.at <= m.freshForMinutes * 60_000)) return grey('stale');
  if (m.goalFrom !== undefined) return grey('goal-follows');

  const value = newest.value;
  if (m.kind === 'hold') return atLeast(m, value, m.target) ? { ...base, colour: 'green', why: 'at-target' } : { ...base, colour: 'red', why: 'missed-goal' };

  const way = Math.abs(m.target - (start as number));
  const done = m.better === 'up' ? value - (start as number) : (start as number) - value;
  const progress = way === 0 ? (atLeast(m, value, m.target) ? 1 : 0) : Math.max(0, Math.min(1, done / way));
  const p = pace(m, good);
  const left = Math.abs(m.target - value);
  const reached = atLeast(m, value, m.target);
  const estimate = reached ? null : p !== null && p > 0 ? now + (left / p) * DAY : null;
  const say = (colour: MetricColour, why: MetricVerdict['why']): MetricVerdict => ({ ...base, colour, why, progress, estimate });
  if (reached) return say('green', 'at-target');
  // One day against one other day says nothing. Counted over all days, not the trend's two weeks: a weekly number has no trend.
  const daysRead = dailyValues(m, good).length;
  if (daysRead < TREND_MIN_DAYS) return say('amber', 'too-early');
  if (done < -NOISE * way) return say('red', 'worse-than-start');
  if (p === null) return say('amber', 'too-early');
  if (done <= 0) return say('red', 'no-better-than-start');
  if (p * 7 < -NOISE * way) return daysRead >= BACK_MIN_DAYS ? say('red', 'moving-away') : say('amber', 'too-early');
  if (due === null) return say('amber', 'no-date');
  if (estimate === null || estimate > due) return say('amber', 'too-slow');
  return say('green', 'on-course');
}

export interface MetricInput { metric: ProjectMetric; readings: ReadonlyArray<MetricReading>; due: number | null }

const SEVERITY: Record<MetricColour, number> = { green: 0, amber: 1, grey: 2, red: 3 };

/**
 * A project: each number, and the project's colour, which is the worst of its results. A result is green only while
 * every counter-number is green; a project without a result or without a counter-number is grey. `decidedBy` names the
 * result the colour comes from, so words and colour on the page are always the same number's.
 */
export function judgeProject(inputs: ReadonlyArray<MetricInput>, now: number): { colour: MetricColour; decidedBy: string | null; metrics: Record<string, MetricVerdict> } {
  const metrics: Record<string, MetricVerdict> = {};
  for (const i of inputs) metrics[i.metric.id] = judgeMetric(i.metric, i.readings, now, i.due);
  const counters = inputs.filter((i) => i.metric.role === 'counter');
  const results = inputs.filter((i) => i.metric.role === 'result');
  if (counters.some((i) => metrics[i.metric.id].colour !== 'green')) {
    for (const i of inputs) if (i.metric.role !== 'counter' && metrics[i.metric.id].colour === 'green') metrics[i.metric.id] = { ...metrics[i.metric.id], colour: 'amber', why: 'counter-not-green' };
  }
  // Past its due day a goal that must be held is not green before its row is complete.
  for (const i of inputs) {
    const v = metrics[i.metric.id];
    if (i.metric.inARow && i.metric.role !== 'counter' && v.colour === 'green' && i.due !== null && i.due < now && !judgeRun(inputs, i.metric.id, i.metric.inARow, now)?.done) metrics[i.metric.id] = { ...v, colour: 'amber' };
  }
  if (!results.length || !counters.length) return { colour: 'grey', decidedBy: null, metrics };
  const decidedBy = results.map((i) => i.metric.id).reduce((a, b) => (SEVERITY[metrics[b].colour] > SEVERITY[metrics[a].colour] ? b : a));
  return { colour: metrics[decidedBy].colour, decidedBy, metrics };
}

const dayOf = (s: unknown): number => { const t = typeof s === 'string' ? Date.parse(s) : NaN; return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? t : NaN; };
const startOk = (s: ProjectMetric['startFrom'] | null): boolean => !!s && typeof s === 'object' && Number.isFinite(s.value) && [7, 14].includes((dayOf(s.to) - dayOf(s.from)) / DAY + 1) && typeof s.source === 'string' && !!s.source.trim();

/** What is wrong with a project's set of numbers, in plain words. Empty: accepted. */
export function checkDefinitions(defs: ReadonlyArray<ProjectMetric>): string[] {
  const out: string[] = [];
  const results = defs.filter((d) => d.role === 'result').length;
  if (results < 1 || results > 3) out.push('A project has one to three result numbers.');
  if (!defs.some((d) => d.role === 'counter')) out.push('At least one counter-number is needed: it shows when a result only looks good.');
  if (new Set(defs.map((d) => d.id)).size !== defs.length) out.push('Two numbers have the same id.');
  for (const d of defs) {
    if (!/^[a-z0-9-]{1,40}$/.test(d.id)) out.push(`"${d.id}": an id has small letters, digits and dashes, at most 40.`);
    if (!d.name.trim() || d.name.trim().split(/\s+/).length > 7) out.push(`${d.id}: the name has one to seven words.`);
    if (d.goalFrom !== undefined && !(typeof d.goalFrom === 'string' && /^\d{4}-\d\d-\d\d$/.test(d.goalFrom) && Number.isFinite(Date.parse(d.goalFrom)))) out.push(`${d.id}: goalFrom is the day the goal is set, like 2026-01-31.`);
    if (d.caseName !== undefined && !(Array.isArray(d.caseName) && d.caseName.length === 2 && d.caseName.every((x) => typeof x === 'string' && x.trim()))) out.push(`${d.id}: caseName is one case and several, like ["walk", "walks"].`);
    if (d.note !== undefined && (typeof d.note !== 'string' || !d.note.trim() || d.note.length > 200)) out.push(`${d.id}: the note is one sentence, at most 200 characters.`);
    if (d.noneText !== undefined && (d.role !== 'cause' || typeof d.noneText !== 'string' || !d.noneText.trim())) out.push(`${d.id}: noneText is a few words, and only for a cause.`);
    if (d.countedBy !== undefined && (typeof d.countedBy !== 'string' || !d.countedBy.trim())) out.push(`${d.id}: countedBy names who counted.`);
    if (d.startFrom !== undefined && !startOk(d.startFrom)) out.push(`${d.id}: startFrom has a value, seven full days like 2026-01-01 to 2026-01-07 (fourteen for a number that covers two weeks), and its source.`);
    out.push(...checkRun(defs, d));
    if (!Number.isFinite(d.target)) out.push(`${d.id}: the target is not a number.`);
    if (!(d.freshForMinutes >= 15) || !Number.isFinite(d.freshForMinutes)) out.push(`${d.id}: a reading must count for at least 15 minutes.`);
    if (!(d.minCases >= 1) || !Number.isFinite(d.minCases)) out.push(`${d.id}: say how many cases a reading needs, at least one.`);
    if (d.counts !== undefined && (typeof d.counts !== 'string' || !d.counts.trim())) out.push(`${d.id}: counts is one sentence about what one case must have.`);
    for (const [node, on] of Object.entries(d.stepDays ?? {})) if (!Object.hasOwn(d.steps ?? {}, node) || typeof on !== 'string' || new Date(Date.parse(on) || 0).toISOString().slice(0, 10) !== on) out.push(`${d.id}: stepDays names a day like 2026-01-31 for one of its steps (${node}).`);
    for (const [node, v] of Object.entries(d.steps ?? {})) if (!Number.isFinite(v)) out.push(`${d.id}: the step ${node} has no value.`);
  }
  // The judge skips a rule longer than 2,000 characters (MomentumJudgment.ts), and that rule holds a number and all counter-numbers.
  if (defs.reduce((n, d) => n + (typeof d.counts === 'string' ? d.counts.length : 0), 0) > 1200) out.push('All counts sentences together have at most 1200 characters: the judge of a milestone reads no more.');
  return out.length ? out : provesColours(defs);
}

/** Each number is shown a missing, an old, a broken, a bad and a good value before it is accepted. */
function provesColours(defs: ReadonlyArray<ProjectMetric>): string[] {
  const out: string[] = [];
  const now = 2_000_000_000_000;
  for (const d of defs) {
    const { startFrom: _own, ...m } = d; // the rules are proved from a start made here
    if (m.goalFrom !== undefined) continue; // without a goal it is always grey
    const step = Math.max(1, Math.abs(m.target));
    const bad = m.better === 'up' ? m.target - step : m.target + step;
    const worse = m.better === 'up' ? bad - step : bad + step;
    const r = (value: number | null, at = now): MetricReading => ({ value, at, cases: m.minCases });
    const is = (rs: MetricReading[]) => judgeMetric(m, rs, now, null).colour;
    const old = now - m.freshForMinutes * 60_000 - 1;
    if (is([]) !== 'grey' || is([r(m.target, old)]) !== 'grey' || is([r(Number.NaN)]) !== 'grey' || is([r(null)]) !== 'grey') out.push(`${m.id}: a missing, old or broken value is not shown grey.`);
    if (judgeMetric(m, [r(bad, now - 2 * DAY), r(worse, now - DAY), r(worse)], now, null).colour !== 'red') out.push(`${m.id}: a bad value is not shown red.`);
    if (is([r(bad, now - 1), r(m.target)]) !== 'green') out.push(`${m.id}: a good value is not shown green.`);
  }
  return out;
}
