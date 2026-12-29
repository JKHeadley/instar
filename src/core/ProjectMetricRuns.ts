/**
 * Days or weeks in a row: many finish lines need a goal held for a while ("14 days in a row"), not reached once.
 *
 * Pure, and made from the readings the server already keeps; there is no second counter anybody could set. A day is a
 * calendar day where the server runs and counts with its WORST value. A week comes from the reader's own `periods`,
 * because only the project knows when its week ends. A period nobody measured breaks the run and is called "not
 * measured", never "missed": the run starts again after it. A period that is not over yet is never counted.
 */
import { atLeast, type MetricReading, type ProjectMetric } from './ProjectMetrics.js';

export type RunUnit = 'day' | 'week';
/** `with`: other numbers of the same project that must hold in the same period. `steps`: milestone id -> how many periods in a row its value needs; without it the goal itself needs `count`. */
export interface RunRule { count: number; unit: RunUnit; with?: string[]; steps?: Record<string, number> }
/** One finished period as a reader reports it. `missed`: the known part alone already breaks the goal. */
export interface Period { end: string; value: number | null; cases: number; why?: string; missed?: true }
export interface RunBreak { end: string; id: string; value: number | null; why?: string }
export interface Run { n: number; count: number; unit: RunUnit; /** The last day of the first period that completed the run, else null. */ done: string | null; lastBreak: RunBreak | null }
export interface RunMetric { metric: ProjectMetric; readings: ReadonlyArray<MetricReading & { periods?: Period[] }> }

const DAY = 86_400_000;
const LENGTH: Record<RunUnit, number> = { day: 1, week: 7 };
const isDay = (s: unknown): s is string => typeof s === 'string' && new Date(Date.parse(s) || 0).toISOString().slice(0, 10) === s;
const plus = (day: string, n: number): string => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const two = (n: number) => String(n).padStart(2, '0');
/** The calendar day a source time belongs to, here. One at midnight closes the day before. */
export const dayOf = (at: number): string => { const d = new Date(at - 1); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };

/** The finished periods a reader printed, oldest first. A malformed entry is left out, so its period reads as not measured. */
export function parsePeriods(raw: unknown): Period[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const by = new Map<string, Period>();
  for (const p of raw.slice(-60) as Array<Record<string, unknown> | null>) {
    if (!p || !isDay(p.end)) continue;
    const value = typeof p.value === 'number' && Number.isFinite(p.value) ? p.value : null;
    by.set(p.end, { end: p.end, value, cases: typeof p.cases === 'number' && Number.isFinite(p.cases) ? p.cases : 0, ...(typeof p.why === 'string' && p.why ? { why: p.why.slice(0, 200) } : {}), ...(p.missed === true ? { missed: true as const } : {}) });
  }
  return by.size ? [...by.values()].sort((a, b) => (a.end < b.end ? -1 : 1)) : undefined;
}

/** How many periods in a row a step needs: the number the rule names for it, else the whole row for the goal itself. A value on the way needs none. */
export function rowFor(m: ProjectMetric, node: string): number | undefined {
  const step = m.steps?.[node];
  return m.inARow && step !== undefined ? m.inARow.steps?.[node] ?? (atLeast(m, step, m.target) ? m.inARow.count : undefined) : undefined;
}

/** What one number says about each finished period. */
function periodsOf({ metric: m, readings }: RunMetric, unit: RunUnit, today: string): Map<string, Period> {
  const out = new Map<string, Period>();
  if (unit === 'day') {
    for (const r of readings) {
      if (!Number.isFinite(r.at) || r.value === null || !Number.isFinite(r.value) || !(r.cases >= m.minCases)) continue;
      const end = dayOf(r.at); const had = out.get(end);
      if (!had || atLeast(m, had.value as number, r.value)) out.set(end, { end, value: r.value, cases: r.cases });
    }
  }
  // The reader's own periods win: the newest line that has any.
  for (const p of [...readings].reverse().find((r) => r.periods?.length)?.periods ?? []) out.set(p.end, p);
  for (const end of out.keys()) if (end >= today) out.delete(end);
  return out;
}

type Said = 'good' | 'missed' | 'unknown';
const say = (m: ProjectMetric, p: Period | undefined, goal: number): Said => (!p ? 'unknown' : p.missed ? 'missed' : p.value === null || !(p.cases >= m.minCases) ? 'unknown' : atLeast(m, p.value, goal) ? 'good' : 'missed');

/** `goal`: the value that must hold for the number itself; the others hold their own target. Null while the rule cannot be read. */
export function judgeRun(all: ReadonlyArray<RunMetric>, id: string, rule: RunRule, now: number, goal?: number): Run | null {
  const own = all.find((x) => x.metric.id === id);
  const others = (rule.with ?? []).map((w) => all.find((x) => x.metric.id === w));
  if (!own || others.some((x) => !x)) return null;
  const today = dayOf(now + 1); const step = LENGTH[rule.unit];
  const parts = [own, ...(others as RunMetric[])].map((x) => ({ m: x.metric, goal: x === own ? goal ?? x.metric.target : x.metric.target, seen: periodsOf(x, rule.unit, today) }));
  const ends = [...parts[0].seen.keys()].sort();
  const run: Run = { n: 0, count: rule.count, unit: rule.unit, done: null, lastBreak: null };
  if (!ends.length) return run;
  const last = ends[ends.length - 1];
  const stop = (end: string, x: { m: ProjectMetric; seen: Map<string, Period> }, value: number | null) => { const why = x.seen.get(end)?.why; run.n = 0; run.lastBreak = { end, id: x.m.id, value, ...(why ? { why } : {}) }; };
  const known = new Set(ends);
  // A finished period may still be waiting for its reading; two of them without one are a gap.
  const waiting = (end: string) => plus(end, 2 * step) >= today;
  for (let end = ends[0]; end <= last; end = plus(end, step)) {
    const said = parts.map((x) => say(x.m, x.seen.get(end), x.goal));
    const missed = said.indexOf('missed'); const unknown = said.indexOf('unknown');
    if (missed >= 0) stop(end, parts[missed], parts[missed].seen.get(end)!.value);
    else if (unknown >= 0 && end === last && waiting(end)) { /* neither counted nor broken yet */ }
    else if (unknown >= 0) stop(end, parts[unknown], null);
    else if (++run.n === rule.count) run.done ??= end;
    known.delete(end);
  }
  // A week that ends on another day than the ones before belongs to no row.
  if (known.size) stop([...known].sort().pop()!, parts[0], null);
  if (run.n && !waiting(last)) stop(plus(last, step), parts[0], null);
  return run;
}

/** What is wrong with a rule, in plain words. */
export function checkRun(defs: ReadonlyArray<ProjectMetric>, m: ProjectMetric): string[] {
  const r = m.inARow as RunRule | undefined;
  if (r === undefined) return [];
  const ids = new Set(defs.map((d) => d.id));
  const good = r && typeof r === 'object' && Number.isInteger(r.count) && r.count >= 2 && r.count <= 60 && (r.unit === 'day' || r.unit === 'week') && (r.with === undefined || (Array.isArray(r.with) && r.with.every((w) => ids.has(w) && w !== m.id)))
    && Object.entries(r.steps ?? {}).every(([node, n]) => Object.hasOwn(m.steps ?? {}, node) && Number.isInteger(n) && n >= 1 && n <= 60);
  return good ? [] : [`${m.id}: inARow is like {"count":14,"unit":"day"}, 2 to 60 days or weeks, with other numbers of this project under "with".`];
}
