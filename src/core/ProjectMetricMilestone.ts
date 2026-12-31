/**
 * A milestone that a measured number reaches (check type `metric-reached`, spec `<metricId>#<definitionHash>`).
 *
 * The value a milestone needs stands in the project's metrics file, outside the milestone's own acceptance hash. The
 * definition hash in the spec closes that gap: a changed goal, reader or counter-number no longer matches, and the
 * milestone stays open until the session writes the new hash and the judge accepts the check again.
 */
import crypto from 'node:crypto';
import { atLeast, judgeMetric, type MetricReading, type ProjectMetric } from './ProjectMetrics.js';
import { judgeRun, rowFor, type Period } from './ProjectMetricRuns.js';
import type { SourceReading } from './MomentumWaitCheck.js';

/** `program`: the fingerprint of the reader program as it stands now; a reading made by an earlier version is no evidence. */
export interface MilestoneMetric { metric: ProjectMetric & { reader: { program: string; args?: string[] } | null }; readings: ReadonlyArray<MetricReading & { reader: string; recordedAt: number; periods?: Period[] }>; program: string | null }

const SPEC = /^([a-z0-9-]{1,40})#([a-f0-9]{16})$/;
export function parseMetricSpec(spec: string): { metricId: string; hash: string } | null { const m = SPEC.exec(spec.trim()); return m ? { metricId: m[1], hash: m[2] } : null; }

const rules = (m: MilestoneMetric['metric']) => [m.id, m.role, m.kind, m.unit, m.better, m.target, m.freshForMinutes, m.minCases, Object.entries(m.steps ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)), m.reader ? [m.reader.program, m.reader.args ?? []] : null, ...(m.goalFrom === undefined ? [] : [m.goalFrom]), ...(m.inARow === undefined ? [] : [['in a row', m.inARow.count, m.inARow.unit, m.inARow.with ?? [], Object.entries(m.inARow.steps ?? {}).sort(([a], [b]) => (a < b ? -1 : 1))]]), ...(m.counts === undefined ? [] : [['counts', m.counts]])];
/** Everything that decides whether the number is reached: its own rules and every counter-number's. Names are left out. */
export function definitionHash(all: ReadonlyArray<MilestoneMetric['metric']>, metricId: string): string | null {
  const own = all.find((m) => m.id === metricId);
  if (!own) return null;
  const counters = all.filter((m) => m.role === 'counter' && m.id !== metricId).sort((a, b) => (a.id < b.id ? -1 : 1));
  return crypto.createHash('sha256').update(JSON.stringify([rules(own), counters.map(rules)])).digest('hex').slice(0, 16);
}

/** What this check would prove, independent of whether the newest reading passes. */
export function milestoneRule(all: ReadonlyArray<MilestoneMetric['metric']>, nodeId: string, spec: string): string | null {
  const want = parseMetricSpec(spec);
  if (!want || definitionHash(all, want.metricId) !== want.hash) return null;
  const own = all.find(m => m.id === want.metricId);
  if (!own?.steps || !Object.hasOwn(own.steps, nodeId)) return null;
  const step = own.steps[nodeId];
  const counters = all.filter(m => m.role === 'counter' && m !== own);
  if (!Number.isFinite(step) || [own, ...counters].some(m => 'goalFrom' in m && m.goalFrom !== undefined)) return null;
  const describe = (m: MilestoneMetric['metric'], value: number) =>
    `${m.name}, ${value} ${m.unit} or ${m.better === 'down' ? 'less' : 'more'}, at least ${m.minCases} cases, no older than ${m.freshForMinutes} minutes${m.counts === undefined ? '' : `, counted only when: ${m.counts.trim().replace(/\.$/, '')}`}`;
  const times = rowFor(own, nodeId);
  return [`${describe(own, step)}${times ? `, held for ${times} ${own.inARow!.unit}${times === 1 ? '' : 's'} in a row` : ''}`, ...counters.map(m => describe(m, m.target))].join('. Also ');
}

/**
 * Is the milestone reached now? `reached` needs all of: the same definition, a value for this milestone, a fresh usable
 * newest reading at or past it, every counter-number fresh and green, and all of them read by the programs as they stand now. `not-reached` is no result (like an open pull
 * request); everything that can't be told is couldn't-check with its reason.
 */
export function readMilestone(all: ReadonlyArray<MilestoneMetric>, nodeId: string, spec: string, now: number): SourceReading {
  const want = parseMetricSpec(spec);
  if (!want) return { ok: false, reason: 'metric-spec-invalid' };
  const own = all.find((m) => m.metric.id === want.metricId);
  if (!own) return { ok: false, reason: 'metric-unknown' };
  if (definitionHash(all.map((m) => m.metric), want.metricId) !== want.hash) return { ok: false, reason: 'metric-definition-changed' };
  const step = Object.hasOwn(own.metric.steps ?? {}, nodeId) ? own.metric.steps![nodeId] : undefined;
  if (typeof step !== 'number' || !Number.isFinite(step)) return { ok: false, reason: 'metric-no-value-for-milestone' };
  const counters = all.filter((m) => m.metric.role === 'counter' && m !== own);
  for (const m of [own, ...counters]) {
    const v = judgeMetric(m.metric, m.readings, now, null);
    if (v.colour === 'grey') return { ok: false, reason: `metric-${v.why}:${m.metric.id}` };
    if (m.readings[m.readings.length - 1].reader !== m.program) return { ok: false, reason: `metric-program-changed:${m.metric.id}` };
  }
  const newest = own.readings[own.readings.length - 1];
  // A step that needs several periods in a row is not reached by one good value.
  const rule = own.metric.inARow; const times = rowFor(own.metric, nodeId);
  const held = !times || (judgeRun(all, own.metric.id, { ...rule!, count: times }, now, step)?.n ?? 0) >= times;
  const reached = held && atLeast(own.metric, newest.value as number, step) && counters.every((m) => judgeMetric(m.metric, m.readings, now, null).colour === 'green');
  const seen = [own, ...counters].map((m) => { const r = m.readings[m.readings.length - 1]; return [m.metric.id, r.recordedAt, r.at, r.value, r.cases, r.reader]; });
  return { ok: true, state: reached ? 'reached' : 'not-reached', eventAt: newest.at, fingerprint: crypto.createHash('sha256').update(JSON.stringify([nodeId, step, want.hash, seen, ...(times ? [own.readings[own.readings.length - 1].periods ?? null] : [])])).digest('hex') };
}
