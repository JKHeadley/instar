import { describe, it, expect } from 'vitest';
import { judgeMetric, judgeProject, checkDefinitions, dailyValues, type ProjectMetric, type MetricReading } from '../../src/core/ProjectMetrics.js';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 29, 12);
/** Down is better: from 3000 ms to 300 ms. */
const speed: ProjectMetric = { id: 'response', name: 'Gate opening', role: 'result', kind: 'climb', unit: 'ms', better: 'down', target: 300, freshForMinutes: 120, minCases: 8 };
const missing: ProjectMetric = { id: 'missing', name: 'Missed plants', role: 'counter', kind: 'hold', unit: '%', better: 'down', target: 0, freshForMinutes: 120, minCases: 8 };
const r = (value: number | null, daysAgo = 0, cases = 10): MetricReading => ({ at: NOW - daysAgo * DAY, value, cases });
const says = (rs: MetricReading[], due: number | null = NOW + 30 * DAY, m = speed) => { const v = judgeMetric(m, rs, NOW, due); return `${v.colour} ${v.why}`; };

describe('one number', () => {
  it('is grey without a usable, fresh reading', () => {
    expect(says([])).toBe('grey never-measured');
    expect(says([r(null)])).toBe('grey unreadable');
    expect(says([r(Number.NaN)])).toBe('grey unreadable');
    expect(says([r(200, -1)])).toBe('grey unreadable'); // a source from tomorrow
    expect(says([r(200, 0, 7)])).toBe('grey too-few-cases');
    expect(says([r(200, 0, Number.NaN)])).toBe('grey too-few-cases');
    expect(says([{ ...r(200), at: NOW - 120 * 60_000 - 1 }])).toBe('grey stale');
    expect(says([{ ...r(200), at: NOW - 120 * 60_000 }])).toBe('green at-target');
  });
  it('an older good reading never hides a failed one, and the page can name when it was last measured', () => {
    const v = judgeMetric(speed, [r(200, 0.01), r(null)], NOW, null);
    expect(v).toMatchObject({ colour: 'grey', why: 'unreadable', value: 200, measuredAt: NOW - 0.01 * DAY });
  });
  it('a complete count that found none is said in its own words, and only then', () => {
    const none = { ...missing, role: 'cause' as const, noneText: 'None seen yet', goalFrom: '2027-01-31' };
    expect(judgeMetric(none, [r(4, 1), r(null)], NOW, null)).toMatchObject({ colour: 'grey', why: 'none-yet', value: null, measuredAt: NOW });
    expect(says([r(null, 0, 7)], null, none)).toBe('grey unreadable'); // too few cases to say so
    expect(says([r(null, 1)], null, none)).toBe('grey unreadable'); // old
    expect(says([{ ...r(null), why: 'the program stopped' }], null, none)).toBe('grey unreadable'); // counted its cases, then failed
    expect(says([r(null)], null, { ...none, noneText: undefined })).toBe('grey unreadable');
    expect(says([r(4)], null, none)).toBe('grey goal-follows');
    expect(checkDefinitions([speed, missing, { ...none, id: 'taps' }])).toEqual([]);
    expect(checkDefinitions([speed, { ...missing, noneText: 'None seen yet' }])).toEqual([expect.stringContaining('noneText')]);
  });
  it('the reading written last decides: a wrong future time blocks nothing, a failed run with an older time hides nothing', () => {
    expect(says([{ ...r(250), at: NOW + 400 * DAY }, r(250)])).toBe('green at-target');
    expect(says([r(250), r(null, 0.01)])).toBe('grey unreadable');
  });
  it('a level to hold is green at the level and red beside it, in both directions', () => {
    expect(says([r(0)], null, missing)).toBe('green at-target');
    expect(says([r(1)], null, missing)).toBe('red missed-goal');
    const up = { ...missing, better: 'up' as const, target: 99 };
    expect(says([r(99)], null, up)).toBe('green at-target');
    expect(says([r(98.9)], null, up)).toBe('red missed-goal');
  });
  it('the first days: neither good nor bad, and worse than the start only from the third day', () => {
    expect(says([r(3000)])).toBe('amber too-early');
    expect(says([r(3000, 1), r(2000)])).toBe('amber too-early');
    expect(says([r(3000, 1), r(3100)])).toBe('amber too-early'); // noise
    expect(says([r(3000, 1), r(3300, 0.2), r(3300, 0.1), r(3300)])).toBe('amber too-early'); // two days, four readings
    expect(says([r(3000, 2), r(3300, 1), r(3300)])).toBe('red worse-than-start');
    // Read once a week it has no trend for two weeks, and is still called worse from its third day.
    expect(says([r(3000, 14), r(3300, 7), r(3300)])).toBe('red worse-than-start');
  });
  it('starts at the first seven days of a longer record when the definition names them', () => {
    const from = (value: number) => ({ ...speed, startFrom: { value, from: '2026-01-01', to: '2026-01-07', source: 'the gate book' } });
    const days = [r(1000, 2), r(1100, 1), r(1100)];
    expect([says(days), says([r(1000, 2), r(1000, 1), r(1000)], null, from(6000)), says(days, null, from(900))]).toEqual(['red worse-than-start', 'amber no-date', 'red worse-than-start']);
    expect(says([r(1000, 2), r(1600, 1), r(2400)], null, from(6000))).toBe('amber too-early');
    expect(judgeMetric(from(6000), days, NOW, null)).toMatchObject({ start: 6000, startedAt: null });
    expect(judgeMetric(speed, days, NOW, null)).toMatchObject({ start: 1000, startedAt: days[0].at });
    expect(judgeMetric(from(6000), [], NOW, null)).toMatchObject({ start: null, colour: 'grey' });
    const said = (startFrom: any) => checkDefinitions([{ ...speed, startFrom }, missing]).length;
    const ok = from(6000).startFrom;
    expect([ok, { ...ok, to: '2026-01-14' }, { ...ok, to: '2026-01-06' }, { ...ok, to: '2026-01-13' }, { ...ok, from: '2026-1-1' }, { ...ok, value: Number.NaN }, { ...ok, source: ' ' }, null].map(said)).toEqual([0, 0, 1, 1, 1, 1, 1, 1]);
  });
  it('with a trend: standing still, turning back, too slow, no date, on course', () => {
    expect(says([r(3000, 3), r(3000, 2), r(3000, 1), r(3000)])).toBe('red no-better-than-start');
    // The start lies before the two weeks the trend looks at; within them it only gets worse.
    expect(says([r(3000, 20), r(900, 6), r(900, 5), r(1100, 4), r(1300, 2), r(1900, 1), r(2500)])).toBe('red moving-away');
    // The same way back in fewer than seven days: too early, never "getting closer".
    expect(says([r(3000, 20), r(900, 5), r(1300, 2), r(1900, 1), r(2500)])).toBe('amber too-early');
    const falling = [r(3000, 3), r(2700, 2), r(2400, 1), r(2100)]; // 300 a day: six more days
    expect(says(falling, NOW + 6.1 * DAY)).toBe('green on-course');
    expect(says(falling, NOW + 5.9 * DAY)).toBe('amber too-slow');
    expect(says(falling, null)).toBe('amber no-date');
    const v = judgeMetric(speed, falling, NOW, null);
    expect(v.progress).toBeCloseTo(1 / 3); expect((v.estimate! - NOW) / DAY).toBeCloseTo(6);
  });
  it('exactly on the target counts as reached', () => { expect(says([r(3000, 1), r(300)], null)).toBe('green at-target'); });
  it('takes the middle value of a day, so one outlier makes no trend', () => {
    expect(dailyValues(speed, [r(900, 0.2), r(1000, 0.1), r(9000)])).toEqual([{ day: Math.floor(NOW / DAY), value: 1000 }]);
  });
});

describe('a project', () => {
  const project = (result: MetricReading[], counter: MetricReading[]) => judgeProject([{ metric: speed, readings: result, due: null }, { metric: missing, readings: counter, due: null }], NOW);
  it('fast but incomplete is not good; nor when nobody knows whether it is complete', () => {
    expect(project([r(200)], [r(0)]).colour).toBe('green');
    expect(project([r(200)], [r(60)])).toMatchObject({ colour: 'amber', metrics: { response: { why: 'counter-not-green' }, missing: { colour: 'red' } } });
    expect(project([r(200)], []).colour).toBe('amber');
  });
  it('a bad counter-number never improves a bad or an unmeasured result', () => {
    expect(project([r(3000, 2), r(4000, 1), r(4000)], [r(60)]).colour).toBe('red');
    expect(project([], [r(60)]).colour).toBe('grey');
  });
  it('a cause is shown and judged, but the project stays grey while its result is unmeasured', () => {
    const cause = { ...speed, id: 'cause', role: 'cause' as const };
    const j = (c: number) => judgeProject([{ metric: speed, readings: [], due: null }, { metric: cause, readings: [r(200)], due: null }, { metric: missing, readings: [r(c)], due: null }], NOW);
    expect(j(0)).toMatchObject({ colour: 'grey', metrics: { cause: { colour: 'green' } } });
    expect(j(60).metrics.cause).toMatchObject({ colour: 'amber', why: 'counter-not-green' });
    expect(checkDefinitions([cause, missing])).toEqual([expect.stringContaining('one to three')]);
  });
  it('a number whose goal follows later is grey whatever it reads, and keeps the project grey', () => {
    const later = { ...speed, goalFrom: '2026-12-30' };
    expect(judgeMetric(later, [r(200)], NOW, null)).toMatchObject({ colour: 'grey', why: 'goal-follows', value: 200 });
    expect(judgeProject([{ metric: later, readings: [r(200)], due: null }, { metric: missing, readings: [r(0)], due: null }], NOW).colour).toBe('grey');
    expect(checkDefinitions([later, missing])).toEqual([]);
    expect(checkDefinitions([{ ...speed, firstOn: '2027-01-02' }, missing])).toEqual([]);
    expect(checkDefinitions([{ ...speed, firstOn: 'soon' }, missing])).toEqual([]); // a slip in a day never takes a project's numbers away
    expect(checkDefinitions([{ ...speed, steps: { a: 300 }, stepDays: { a: '2027-01-02' } }, missing])).toEqual([]);
    for (const stepDays of [{ a: 'soon' }, { a: '2027-02-29' }, { b: '2027-01-02' }]) expect(checkDefinitions([{ ...speed, steps: { a: 300 }, stepDays }, missing])).toEqual([expect.stringContaining('stepDays')]);
    expect(checkDefinitions([{ ...speed, goalFrom: 'soon' }, { ...missing, countedBy: ' ', caseName: ['walk'] as any }])).toEqual([expect.stringContaining('goalFrom'), expect.stringContaining('caseName'), expect.stringContaining('countedBy')]);
  });
  it('names the result its colour comes from', () => {
    const second = { ...speed, id: 'second' }; const j = (x: MetricReading[]) => judgeProject([{ metric: speed, readings: [r(200)], due: null }, { metric: second, readings: x, due: null }, { metric: missing, readings: [r(0)], due: null }], NOW);
    expect(j([r(3000, 2), r(4000, 1), r(4000)])).toMatchObject({ colour: 'red', decidedBy: 'second' }); expect(j([])).toMatchObject({ colour: 'grey', decidedBy: 'second' }); expect(j([r(200)])).toMatchObject({ colour: 'green', decidedBy: 'response' });
  });
  it('takes the worst of its results, and is grey without a counter-number or without any number', () => {
    const tap = { ...speed, id: 'tap', name: 'Second gate' };
    const both = (t: MetricReading[]) => judgeProject([{ metric: speed, readings: [r(200)], due: null }, { metric: tap, readings: t, due: null }, { metric: missing, readings: [r(0)], due: null }], NOW).colour;
    expect(both([r(250)])).toBe('green'); expect(both([])).toBe('grey'); expect(both([r(3000, 2), r(4000, 1), r(4000)])).toBe('red');
    expect(judgeProject([{ metric: speed, readings: [r(200)], due: null }], NOW).colour).toBe('grey');
    expect(judgeProject([], NOW).colour).toBe('grey');
  });
});

describe('what a project may name', () => {
  it('accepts one result with a counter-number, for every kind and direction', () => {
    expect(checkDefinitions([speed, missing])).toEqual([]);
    for (const kind of ['climb', 'hold'] as const) for (const better of ['up', 'down'] as const) for (const target of [0, 350, -5]) {
      expect(checkDefinitions([{ ...speed, kind, better, target }, missing])).toEqual([]);
    }
  });
  it('takes a name of seven words, which still reads as a headline', () => { expect(checkDefinitions([{ ...speed, name: 'Time from knock to fully open gate' }, missing])).toEqual([]); });
  it('refuses a set without a counter-number, without a result, with four results, and broken fields', () => {
    expect(checkDefinitions([speed])).toEqual([expect.stringContaining('counter-number')]);
    expect(checkDefinitions([missing])).toEqual([expect.stringContaining('one to three')]);
    expect(checkDefinitions([1, 2, 3, 4].map((n) => ({ ...speed, id: `r${n}` })).concat(missing as never))).toEqual([expect.stringContaining('one to three')]);
    expect(checkDefinitions([speed, { ...missing, id: 'response' }])).toEqual([expect.stringContaining('same id')]);
    for (const bad of [{ target: Number.NaN }, { freshForMinutes: 0 }, { freshForMinutes: Infinity }, { minCases: 0 }, { name: 'a b c d e f g h' }, { id: 'No' }, { steps: { n1: Number.NaN } }]) {
      expect(checkDefinitions([{ ...speed, ...bad }, missing]).length).toBe(1);
    }
  });
});

it('a note is one short sentence', () => {
  const said = (note: any) => checkDefinitions([{ ...speed, note }, missing]);
  expect(said('It counts what was asked, not what was meant.')).toEqual([]);
  for (const bad of ['', 'x'.repeat(201), 5]) expect(said(bad)).toEqual([expect.stringContaining('the note')]);
});

it('gives the judge at least fifteen minutes to read a measurement', () => {
  expect(checkDefinitions([{ ...speed, freshForMinutes: 14 }, missing])).toContainEqual(expect.stringContaining('15 minutes'));
  expect(checkDefinitions([{ ...speed, freshForMinutes: 15 }, missing])).toEqual([]);
});

it('reports missing or unreliable measurements before a pending goal', () => {
  const m = { ...speed, goalFrom: '2027-01-01' };
  expect(says([], null, m)).toBe('grey never-measured');
  expect(says([r(null)], null, m)).toBe('grey unreadable');
  expect(says([r(20, 0, 7)], null, m)).toBe('grey too-few-cases');
  expect(says([r(20, 1)], null, m)).toBe('grey stale');
});
