import { describe, it, expect } from 'vitest';
import { checkRun, dayOf, judgeRun, parsePeriods, type Period, type RunRule } from '../../src/core/ProjectMetricRuns.js';
import { definitionHash, milestoneRule, readMilestone } from '../../src/core/ProjectMetricMilestone.js';
import { checkDefinitions, judgeProject, type ProjectMetric } from '../../src/core/ProjectMetrics.js';

const m = (o: Partial<ProjectMetric> = {}): ProjectMetric => ({ id: 'late', name: 'Late gates', role: 'result', kind: 'climb', unit: '%', better: 'down', target: 5, freshForMinutes: 2880, minCases: 1, ...o });
const noon = (d: number) => new Date(2026, 11, d, 12).getTime();
/** One reading at noon of each December day; null leaves the day out. */
const days = (from: number, values: Array<number | null>) => values.flatMap((value, i) => (value === null ? [] : [{ at: noon(from + i), value, cases: 5 }]));
const D14: RunRule = { count: 3, unit: 'day' };
const run = (readings: any[], today: number, rule = D14, more: any[] = []) => judgeRun([{ metric: m(), readings }, ...more], 'late', rule, noon(today));

describe('days in a row', () => {
  it('counts finished days only, today never, and says when the row was complete', () => {
    expect(run(days(10, [4, 5, 1]), 12)).toMatchObject({ n: 2, done: null, lastBreak: null });
    expect(run(days(10, [4, 5, 1]), 13)).toMatchObject({ n: 3, done: '2026-12-12' });
    expect(run([], 13)).toEqual({ n: 0, count: 3, unit: 'day', done: null, lastBreak: null });
  });
  it('a day counts with its worst value, and a count at midnight belongs to the day before', () => {
    expect(run([...days(10, [4, 4]), { at: noon(11) + 3_600_000, value: 9, cases: 5 }], 12)).toMatchObject({ n: 0, lastBreak: { end: '2026-12-11', id: 'late', value: 9 } });
    expect(dayOf(new Date(2026, 11, 12).getTime())).toBe('2026-12-11');
    expect(dayOf(new Date(2026, 11, 12, 0, 1).getTime())).toBe('2026-12-12');
  });
  it('a day nobody measured breaks the row and is never called missed; the newest one may still be waiting', () => {
    expect(run(days(10, [4, null, 4, 4]), 14)).toMatchObject({ n: 2, lastBreak: { end: '2026-12-11', value: null } });
    expect(run(days(10, [4, 4]), 13)).toMatchObject({ n: 2, lastBreak: null });
    expect(run(days(10, [4, 4]), 14)).toMatchObject({ n: 0, lastBreak: { end: '2026-12-12', value: null } });
    // Too few cases is no measurement.
    expect(run([...days(10, [4]), { at: noon(11), value: 1, cases: 0 }, ...days(12, [4])], 13)).toMatchObject({ n: 1, lastBreak: { end: '2026-12-11', value: null } });
  });
  it('other numbers named by the rule must hold on the same day, each at its own goal', () => {
    const gaps = m({ id: 'gaps', name: 'Gaps', target: 0 }); const rule = { ...D14, with: ['gaps'] };
    expect(run(days(10, [4, 4, 4]), 13, rule, [{ metric: gaps, readings: days(10, [0, 2, 0]) }])).toMatchObject({ n: 1, lastBreak: { end: '2026-12-11', id: 'gaps', value: 2 } });
    // The other one's newest day is still on its way: neither counted nor broken.
    expect(run(days(10, [4, 4, 4]), 13, rule, [{ metric: gaps, readings: days(10, [0, 0]) }])).toMatchObject({ n: 2, lastBreak: null });
    expect(run(days(10, [4]), 13, { ...D14, with: ['gone'] })).toBeNull();
  });
});

describe('weeks in a row', () => {
  const W: RunRule = { count: 2, unit: 'week' };
  const weeks = (...p: Period[]) => [{ at: noon(1), value: 1, cases: 5, periods: p }];
  const w = (end: string, value: number | null, o = {}): Period => ({ end, value, cases: 5, ...o });
  it('come from the reader and keep its own week; a week known to be missed breaks the row without a value', () => {
    expect(run(weeks(w('2026-12-04', 3), w('2026-12-11', 5)), 14, W)).toMatchObject({ n: 2, done: '2026-12-11' });
    expect(run(weeks(w('2026-12-04', 3), w('2026-12-11', null, { missed: true, why: 'three known' }), w('2026-12-18', 2)), 20, W)).toMatchObject({ n: 1, lastBreak: { end: '2026-12-11', value: null, why: 'three known' } });
    expect(run(weeks(w('2026-12-04', 3), w('2026-12-18', 2)), 20, W)).toMatchObject({ n: 1, lastBreak: { end: '2026-12-11', value: null } });
    // A week that is not over, and one that ends on another weekday, never lengthen the row.
    expect(run(weeks(w('2026-12-11', 3), w('2026-12-18', 2)), 18, W)).toMatchObject({ n: 1 });
    expect(run(weeks(w('2026-12-04', 3), w('2026-12-09', 2)), 12, W)!.n).toBe(0);
  });
  it('a malformed list never becomes a held week', () => {
    expect(parsePeriods('x')).toBeUndefined(); expect(parsePeriods([null, { end: 'soon', value: 1 }, { end: '2027-02-29', value: 1 }])).toBeUndefined();
    expect(parsePeriods([{ end: '2026-12-11', value: '3' }, { end: '2026-12-04', value: 1, cases: 2, missed: 'yes' }])).toEqual([{ end: '2026-12-04', value: 1, cases: 2 }, { end: '2026-12-11', value: null, cases: 0 }]);
  });
  it('a milestone that needs two weeks is not reached by one, and its check changes with the rule', () => {
    const steps = { one: 0, two: 0 }; const inARow = { count: 2, unit: 'week' as const, steps: { one: 1, two: 2 } };
    const own = { ...m({ target: 0, steps, inARow }), reader: null };
    const at = (node: string, p: Period[]) => readMilestone([{ metric: own, program: 'v', readings: [{ at: noon(19), value: 0, cases: 5, reader: 'v', recordedAt: noon(19), periods: p }] }], node, `late#${definitionHash([own], 'late')}`, noon(19));
    const one = [w('2026-12-18', 0)]; const both = [w('2026-12-11', 0), ...one];
    expect([at('one', one), at('two', one), at('two', both)].map((r: any) => r.state)).toEqual(['reached', 'not-reached', 'reached']);
    expect(milestoneRule([own], 'two', `late#${definitionHash([own], 'late')}`)).toContain('held for 2 weeks in a row');
    expect(definitionHash([{ ...own, inARow: { ...inARow, steps: { one: 1, two: 1 } } }], 'late')).not.toBe(definitionHash([own], 'late'));
  });
});

describe('a goal that must be held is not reached by one good day', () => {
  const own = { ...m({ steps: { goal: 5, half: 40 }, inARow: { count: 2, unit: 'day' } }), reader: null };
  it('a milestone on the goal itself needs the whole row, one on the way needs none', () => {
    const spec = `late#${definitionHash([own], 'late')}`;
    const at = (node: string, values: number[]) => readMilestone([{ metric: own, program: 'v', readings: days(10, values).map((r) => ({ ...r, reader: 'v', recordedAt: r.at })) }], node, spec, noon(9 + values.length) + 3_600_000) as any;
    expect([at('goal', [90, 4]), at('goal', [90, 4, 4]), at('goal', [90, 4, 4, 4]), at('half', [90, 4])].map((r) => r.state)).toEqual(['not-reached', 'not-reached', 'reached', 'reached']);
    expect(milestoneRule([own], 'goal', spec)).toContain('held for 2 days in a row'); expect(milestoneRule([own], 'half', spec)).not.toContain('in a row');
  });
  it('after its due day it is green only with the whole row', () => {
    const gaps = m({ id: 'gaps', name: 'Gaps', role: 'counter', kind: 'hold', target: 0 });
    const colour = (values: number[], due: number) => { const today = 9 + values.length; return judgeProject([{ metric: own, readings: days(10, values), due: noon(today + due) }, { metric: gaps, readings: days(10, values.map(() => 0)), due: null }], noon(today)).colour; };
    expect([colour([90, 4], 1), colour([90, 4], -1), colour([90, 4, 4, 4], -1)]).toEqual(['green', 'amber', 'green']);
  });
});

it('refuses a rule that says nothing or names numbers and steps that do not exist', () => {
  const missing = m({ id: 'gaps', name: 'Gaps', role: 'counter', kind: 'hold', target: 0 });
  const ok = (inARow: any) => checkRun([m(), missing], m({ steps: { a: 5 }, inARow }));
  for (const r of [{ count: 14, unit: 'day' }, { count: 2, unit: 'week', with: ['gaps'], steps: { a: 1 } }]) expect(ok(r)).toEqual([]);
  for (const r of [null, { count: 1, unit: 'day' }, { count: 14, unit: 'moon' }, { count: 14, unit: 'day', with: ['late'] }, { count: 14, unit: 'day', with: ['x'] }, { count: 2, unit: 'day', steps: { b: 1 } }]) expect(ok(r)).toHaveLength(1);
  expect(checkDefinitions([m({ inARow: { count: 14, unit: 'moon' } as any }), missing])).toEqual([expect.stringContaining('inARow')]);
});
