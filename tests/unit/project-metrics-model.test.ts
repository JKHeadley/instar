import { describe, it, expect } from 'vitest';
import { JSDOM } from 'jsdom';
// @ts-expect-error — a dashboard module without types
import { alerts, amountText, beside, breakText, casesText, colourOf, confirmedText, emptyText, facts, firstText, goalText, groups, headline, inOrder, measuredValue, missingText, nextText, projectIn, purposeOf, runText, sentence, soonText, startText, takenText, trend, underText, verdictWords } from '../../dashboard/console/project-metrics-model.js';

const NOW = Date.UTC(2026, 11, 28, 20); const DAY = 86_400_000;
const m = (o: any = {}) => ({ id: 'a', name: 'Gate opening', role: 'result', kind: 'climb', unit: 'ms', better: 'down', target: 300, due: NOW + DAY, days: [], steps: [], ...o, verdict: { colour: 'amber', why: 'too-early', value: 2400, measuredAt: NOW, progress: 0, estimate: null, ...o.verdict } });

describe('what the metrics page says', () => {
  it('numbers and goals read without knowing the unit or the good direction', () => {
    expect([amountText(2400, 'ms'), amountText(80, 'ms'), amountText(67, '%'), amountText(null, '%')]).toEqual(['2.4 s', '80 ms', '67%', '–']);
    expect([goalText(m()), goalText(m({ unit: '%', target: 0 })), goalText(m({ better: 'up', unit: 'changes', target: 350 })), goalText(m({ better: 'up', unit: 'GB', target: 60 }))]).toEqual(['300 ms or less', '0%', '350 or more', '60 GB or more']);
  });
  it('rounding never moves a value onto or across its goal', () => {
    const at = (value: number, o: any = {}) => measuredValue(m({ ...o, verdict: { value } }));
    expect([at(250), at(299), at(300), at(301)]).toEqual(['250 ms', '299 ms', '300 ms', '301 ms']);
    expect([at(1003, { target: 1000 }), at(98.96, { unit: '%', target: 99 }), at(99, { unit: '%', target: 99 })]).toEqual(['1003 ms', '98.96%', '99%']);
  });
  it('a number whose goal follows later says so and never shows its placeholder', () => {
    const f = m({ goalFrom: '2026-12-30', target: 0, verdict: { colour: 'grey', why: 'goal-follows' } });
    expect([verdictWords(f, NOW), facts(f)]).toEqual(['Goal will be set Dec 30', []]);
    // The day itself still counts; from the next one on, the page says that the goal is overdue.
    expect([verdictWords(f, new Date(2026, 11, 30, 23).getTime()), verdictWords(f, new Date(2026, 11, 31, 1).getTime())]).toEqual(['Goal will be set Dec 30', 'Goal was due Dec 30']);
    expect(verdictWords(m({ goalFrom: '2026-12-30', verdict: { colour: 'grey', why: 'stale' } }), NOW)).toBe('Not measured since Dec 28');
  });
  it('says in the project\'s words that a complete count found none', () => {
    expect(verdictWords(m({ goalFrom: '2027-01-31', noneText: 'None seen yet', verdict: { colour: 'grey', why: 'none-yet', value: null } }), NOW)).toBe('None seen yet');
  });
  it('says under the picture how many cases there were, and who counted by hand', () => {
    expect(underText).toBeTypeOf('function');
    expect(underText(m({ cases: 1, countedBy: 'Ada', confirmed: 'no', caseName: ['walk', 'walks'] }))).toBe('Ada counted this by hand on Dec 28 · 1 walk');
    expect(underText(m({ cases: 1200, leftOut: 2, confirmed: 'no' }))).toMatch(/^Measured .* · 1,200 cases, 2 left out · measurement method awaits independent review$/);
    expect(underText(m({ confirmed: 'yes' }))).toMatch(/^Measured [^·]*$/);
  });
  it('quotes the owner with the day, and never puts what we wrote into quotation marks', () => {
    expect(purposeOf).toBeTypeOf('function');
    expect(purposeOf({ purpose: { words: 'The gate should open at once', date: new Date(2026, 11, 2, 12).toISOString(), goal: 'Under 300 ms.', goalYours: 'Under one second.' } })).toEqual({ line: '“The gate should open at once”', by: 'You, Dec 2', goals: [['Goal you set', 'Under one second.'], ['Goal, proposed by us', 'Under 300 ms.']] });
    expect(purposeOf({ purpose: { serves: 'It serves the harvest', date: new Date(2026, 11, 2, 12).toISOString() } })).toEqual({ line: 'It serves the harvest', by: null, goals: [] });
    expect(purposeOf({})).toEqual({ line: null, by: null, goals: [] });
  });
  it('names the next step and its day once, and says when a day is missing', () => {
    expect(nextText).toBeTypeOf('function');
    const next = (words: string, due: string | null) => nextText({ next: { words, due } });
    const due = new Date(2027, 0, 4, 20).toISOString();
    expect([next('Plant the hedge', due), next('Plant the hedge, January 4 at 8 PM', due)]).toEqual(['Next: Plant the hedge, January 4', 'Next: Plant the hedge, January 4 at 8 PM']);
    expect([next('Paint the gate', null), next('Paint the gate, no day yet', null)]).toEqual(['Next: Paint the gate, no day yet', 'Next: Paint the gate, no day yet']);
    // Another date in the words is not the day of the step, and January 14 does not name January 1.
    expect([next('Review the December 28 report', due), next('Review the December 28 report', null)]).toEqual(['Next: Review the December 28 report, January 4', 'Next: Review the December 28 report, no day yet']);
    expect(next('Order seeds for January 14', new Date(2027, 0, 1, 12).toISOString())).toBe('Next: Order seeds for January 14, January 1');
    expect(next('Plant the hedge, January 4', '2027-01-04T23:59:00-08:00')).toBe('Next: Plant the hedge, January 4');
    expect([nextText({}), nextText({ next: { words: '', due } })]).toEqual([null, null]);
  });
  it('says when a dated step passed unreached, and that nobody knows when the number is not fresh', () => {
    const at = (steps: any[], verdict: any = {}, now = NOW) => alerts({ state: 'ok', metrics: [m({ steps, verdict })] }, now);
    const missed = { nodeId: 'n1', value: 1000, due: NOW - 2 * DAY, reachedAt: null };
    expect(at([missed])).toEqual([{ colour: 'red', text: 'Gate opening: 1.0 s due Dec 26, now 2.4 s' }]);
    // Old or missing readings: unknown, never "missed".
    for (const verdict of [{ colour: 'grey', why: 'stale' }, { colour: 'grey', why: 'never-measured', value: null }]) expect(at([missed], verdict)).toEqual([{ colour: 'grey', text: 'Gate opening: 1.0 s due Dec 26, not known if reached' }]);
    // Not yet due, without a day, reached, or already past it and only waiting for its confirmation.
    for (const o of [{ due: NOW + DAY }, { due: null }, { reachedAt: '2026-12-25T10:00:00Z' }, { value: 2400 }]) expect(at([{ ...missed, ...o }])).toEqual([]);
    // A step the value is already past must not hide a later one that was missed.
    const two = (a: number, b: number) => [{ ...missed, value: a, due: NOW - 8 * DAY }, { ...missed, nodeId: 'n2', value: b }];
    expect(at(two(420, 350), { value: 400 })).toEqual([{ colour: 'red', text: 'Gate opening: 350 ms due Dec 26, now 400 ms' }]);
    expect(alerts({ state: 'ok', metrics: [m({ unit: 'trees', better: 'up', target: 80, steps: two(40, 60), verdict: { value: 52 } })] }, NOW)).toEqual([{ colour: 'red', text: 'Gate opening: 60 trees due Dec 26, now 52 trees' }]);
    // Just beside the step, rounding never shows the step's own value.
    expect(at([missed], { value: 1040 })[0].text).toBe('Gate opening: 1.0 s due Dec 26, now 1040 ms');
    // Of several, the one that was due first.
    expect(at([{ ...missed, value: 500, due: NOW - DAY }, missed])).toHaveLength(1);
    expect(at([{ ...missed, value: 500, due: NOW - DAY }, missed])[0].text).toContain('1.0 s due');
  });
  it('a goal that must be held shows where the row stands, and never that it is reached before', () => {
    const run = { n: 4, count: 14, unit: 'day', done: null, lastBreak: { end: '2026-12-24', id: 'a', value: 450 } };
    const at = (r: any) => verdictWords(m({ run: r, verdict: { value: 250, why: 'at-target' } }));
    expect([at(run), at({ ...run, n: 1, count: 2, unit: 'week' }), at({ ...run, done: '2026-12-27' }), at(null)]).toEqual(['Day 4 of 14 in a row', 'Week 1 of 2 in a row', 'Goal reached', 'Goal reached']);
    const last = (r: any) => facts(m({ run: r, verdict: { value: 250, why: 'at-target' } })).at(-1).value;
    expect([last(run), last({ ...run, done: '2026-12-27' }), last(null)]).toEqual(['Within target', 'Reached', 'Reached']);
    expect(runText({ ...run, n: 20 })).toBe('Day 14 of 14 in a row');
    expect(breakText(m({ run }))).toBe('Row started again after Dec 24: 450 ms, goal 300 ms or less');
    const other = m({ id: 'b', name: 'Missed plants', unit: '%', target: 0 });
    expect(breakText(m({ run: { ...run, unit: 'week', lastBreak: { end: '2026-12-25', id: 'b', value: null, why: 'no list' } } }), [m(), other])).toBe('Row started again after the week to Dec 25: Missed plants, not measured (no list)');
    expect(breakText(m({ run: { ...run, lastBreak: null } }))).toBeNull();
  });
  it('names the day a midnight count belongs to, and never calls it today', () => {
    const now = new Date(2026, 11, 28, 12, 40).getTime();
    expect([takenText(new Date(2026, 11, 28).getTime(), now), takenText(new Date(2026, 11, 27).getTime(), now), takenText(null, now)]).toEqual(['Counted through Dec 27', 'Counted through Dec 26', null]);
    expect(takenText(new Date(2026, 11, 28, 12, 33).getTime(), now)).toMatch(/^Measured today 12:33/);
    expect(takenText(new Date(2026, 11, 28, 0, 1).getTime(), now)).toMatch(/^Measured today 12:01/);
    expect(takenText(new Date(2026, 11, 28, 0, 0, 30).getTime(), now)).toMatch(/^Measured today 12:00/); // half a minute into the day is its own time
  });
  it('counts every project in exactly one group, and one without numbers never as off its goal', () => {
    const p = (colour: string, state = 'ok') => ({ colour, state });
    const all = [p('green'), p('red'), p('red'), p('grey'), p('grey', 'definition-refused'), p('grey', 'not-answering'), p('grey', 'not-measured-yet')];
    expect(groups(all).map((g: any) => [g.id, g.n])).toEqual([['green', 1], ['red', 2], ['grey', 3], ['none', 1]]);
    expect(groups(all).reduce((s: number, g: any) => s + g.n, 0)).toBe(all.length);
    expect(groups([])).toEqual([]);
  });
  it('says when the first number comes, only while there is none', () => {
    const none = { value: null, why: 'never-measured', colour: 'grey' };
    expect([firstText(m({ firstOn: '2027-01-02', verdict: none })), firstText(m({ verdict: none })), firstText(m({ firstOn: '2027-01-02' })), firstText(m({ firstOn: 'soon', verdict: none })), firstText(m({ firstOn: '2027-02-29', verdict: none })), ...['2027-02-28-old', '2027-2-1', 20270201].map((firstOn) => firstText(m({ firstOn, verdict: none })))]).toEqual(['First number on Jan 2', null, null, null, null, null, null, null]);
    expect(headline({ state: 'ok', colour: 'grey', decidedBy: 'a', metrics: [m({ verdict: none })] })).toEqual({ words: 'Not measured yet', colour: 'grey', lead: null });
  });
  it('names the day of the deciding result while another number leads the page', () => {
    expect(soonText).toBeTypeOf('function');
    const none = { value: null, why: 'never-measured', colour: 'grey' };
    const page = (first: any, state = 'ok') => soonText({ state, colour: 'grey', decidedBy: 'a', metrics: [m({ id: 'a', role: 'result', ...first }), m({ id: 'b', role: 'result', firstOn: '2027-01-09' })] });
    expect([page({ firstOn: '2027-01-02', verdict: none }), page({ verdict: none }), page({ firstOn: '2027-01-02' }), page({ firstOn: '2027-01-02', verdict: none }, 'pending')]).toEqual(['First number on Jan 2', null, null, null]);
  });
  it('says behind the tap why a number is missing, with the words of its project', () => {
    expect(missingText).toBeTypeOf('function');
    const none = { value: null, colour: 'grey' }; const note = 'The garden has no gauge yet.';
    expect([missingText(m({ measurable: false, note, verdict: none })), missingText(m({ measurable: true, verdict: none })), missingText(m({ measurable: true, cases: 9, minCases: 10, note, verdict: { ...none, why: 'too-few-cases' } }))]).toEqual(['No program measures this yet. The garden has no gauge yet.', 'Never measured so far.', 'Too few cases for a number yet: 9 of 10. The garden has no gauge yet.']);
  });
  it('names the days of the start', () => {
    expect(startText).toBeTypeOf('function');
    const startFrom = { value: 12, from: '2026-12-11', to: '2026-12-17', source: 'the gate book' };
    expect([startText(m({ startFrom, verdict: { start: 3200, startedAt: null } })), startText(m({ verdict: { start: 3200, startedAt: NOW } })), startText(m({ verdict: { start: 3200 } })), startText(m({ verdict: { start: null } }))]).toEqual([', started at 3.2 s in the days from Dec 11 to Dec 17', ', started at 3.2 s on Dec 28', ', started at 3.2 s', '']);
  });
  it('shows on the page the day of the missing number, and behind the tap why it is missing', async () => {
    // @ts-expect-error — a dashboard module without types
    const { projectPage } = await import('../../dashboard/console/project-metrics.js');
    const before = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', { value: new JSDOM('').window.document, configurable: true });
    try {
      const garden = { title: 'Garden', state: 'ok', colour: 'grey', decidedBy: 'a', picture: 'band', metrics: [
        m({ id: 'a', name: 'Beds watered', measurable: true, cases: 9, minCases: 10, firstOn: '2027-01-02', verdict: { value: null, measuredAt: null, colour: 'grey', why: 'too-few-cases' } }),
        m({ id: 'b', name: 'Gate opening', measurable: true, freshForMinutes: 60 }),
        m({ id: 'c', name: 'Ripe pears', role: 'cause', measurable: true, freshForMinutes: 60, goalFrom: '2027-01-31', noneText: 'None seen yet', cases: 12, verdict: { value: null, colour: 'grey', why: 'none-yet' } }),
      ] };
      const page = projectPage(garden) as Element;
      expect([...page.querySelectorAll('.pm-soon')].map((x) => x.textContent)).toContain('First number on Jan 2');
      const behind = [...page.querySelectorAll('details')].find((x) => x.querySelector('summary')?.textContent === 'How this is measured');
      expect(behind?.textContent).toContain('Beds watered. Too few cases for a number yet: 9 of 10.');
      expect([...page.querySelectorAll('.pm-state')].map((x) => x.textContent)).toContain('None seen yet');
    } finally {
      if (before) Object.defineProperty(globalThis, 'document', before); else delete (globalThis as any).document;
    }
  });
  it('says of a project without a list of numbers only what is known', () => {
    expect(['not-measured-yet', 'definition-refused', 'not-answering'].map((state) => emptyText({ state, metrics: [] }))).toEqual(['This project has not named its numbers yet.', 'This project has no measured number yet.', 'The machine that measures this doesn’t answer.']);
  });
  it('names the cases of a number, one and several, and says nothing when there are none', () => {
    const c = (cases: any, o = {}) => casesText(m({ cases, caseName: ['walk', 'walks'], ...o }));
    expect([c(1), c(33, { leftOut: 2 }), c(null)]).toEqual(['1 walk', '33 walks, 2 left out', null]);
  });
  it('puts the numbers marked for the top beside the leading one, never the leading one twice', () => {
    expect(beside).toBeTypeOf('function');
    const a = m({ first: true }); const b = m({ id: 'b', first: true }); expect(beside({ metrics: [a, b, m({ id: 'c' })] }, a)).toEqual([b]);
  });
  it('a check that fails or was not measured is said beside the result', () => {
    const c = m({ role: 'counter', kind: 'hold', unit: '%', target: 0, name: 'Missed plants', sentence: '{value} of plants were missed', verdict: { value: 60, colour: 'red', why: 'missed-goal' } });
    expect(alerts({ state: 'ok', metrics: [m(), c] })).toEqual([{ colour: 'red', text: '60% of plants were missed' }]);
    expect(alerts({ state: 'ok', metrics: [{ ...c, verdict: { value: null, colour: 'grey', why: 'never-measured' } }] })[0].text).toBe('Missed plants: not measured yet');
    expect(alerts({ state: 'ok', metrics: [{ ...c, verdict: { value: 0, colour: 'green', why: 'at-target' } }] })).toEqual([]);
    expect(sentence(m())).toBe('Gate opening: 2.4 s');
  });
  it('an unknown colour is grey, and a number on the way never speaks for the project', () => {
    expect([colourOf('green'), colourOf('blue'), colourOf(undefined)]).toEqual(['green', 'grey', 'grey']);
    const none = m({ verdict: { value: null, why: 'never-measured', colour: 'grey' } }); const cause = m({ id: 'c', role: 'cause', verdict: { why: 'at-target', colour: 'green' } });
const page = (colour: string, decidedBy: string | null, metrics: any[]) => ({ state: 'ok', colour, decidedBy, metrics });
    expect(headline(page('grey', 'a', [none, cause]))).toEqual({ words: 'Gate opening: not measured yet', colour: 'grey', lead: cause });
    expect(headline(page('amber', 'a', [cause, m()]))).toMatchObject({ words: 'Too early to say', colour: 'amber', lead: { role: 'result' } });
    expect(headline({ state: 'definition-refused', colour: 'grey', decidedBy: null, metrics: [] })).toMatchObject({ words: 'Not measured yet', lead: null });
    // Two results: the words belong to the one the colour comes from, on the page and in the overview.
    const reached = m({ id: 'one', verdict: { value: 250, why: 'at-target', colour: 'green' } }); const worse = m({ id: 'two', verdict: { value: 4000, why: 'worse-than-start', colour: 'red' } });
    expect(headline(page('red', 'two', [reached, worse]))).toEqual({ words: 'Getting worse', colour: 'red', lead: worse });
    expect(headline(page('grey', 'a', [reached, none]))).toEqual({ words: 'Gate opening: not measured yet', colour: 'grey', lead: reached });
    expect([{ confirmed: 'yes' }, { confirmed: 'changed' }, {}].map(confirmedText)).toEqual(['Confirmed by a second reader', 'Program changed, not confirmed again', 'Not confirmed yet']);
  });
  it('says stale, a failing check, a missing date and a late forecast', () => {
    expect(verdictWords(m({ verdict: { why: 'stale' } }))).toMatch(/^Not measured since /);
    expect(verdictWords(m({ verdict: { why: 'counter-not-green' } }))).toBe('Getting closer, but not proven yet');
    expect(facts(m({ verdict: { value: 250, why: 'counter-not-green' } })).at(-1)).toEqual({ label: 'Now', value: 'Within target' });
    const said = (colour: string) => headline({ state: 'ok', colour: 'amber', decidedBy: 'a', metrics: [m({ verdict: { value: 250, why: 'counter-not-green' } }), m({ id: 'c', role: 'counter', verdict: { colour } })] }).words;
    expect([said('red'), said('grey')]).toEqual(['Goal met, but a check fails', 'Goal met, but not proven yet']);
    expect(verdictWords(m({ kind: 'hold', verdict: { why: 'missed-goal' } }))).toBe('Above its limit');
    expect(facts(m({ due: null })).map((f: any) => f.value)).toEqual(['300 ms or less', 'No date', 'Can’t tell yet']);
    expect(facts(m({ verdict: { estimate: NOW + 3 * DAY } }))[2]).toMatchObject({ late: true });
    expect(facts(m({ kind: 'hold', better: 'up', unit: '%', target: 99, days: [{ at: 0, value: 99.4 }, { at: DAY, value: 97.8 }] })).map((f: any) => f.value)).toEqual(['99% or more', '97.8%']);
  });
  it('a trend needs two days and holds the goal inside the picture; worst projects come first, unmeasured last', () => {
    expect(trend(m({ days: [{ at: 0, value: 5 }] }), 320, 84)).toBe(null);
    const t = trend(m({ days: [{ at: 0, value: 3000 }, { at: DAY, value: 900 }] }), 320, 84)!;
    expect(t.points[0][1]).toBeLessThan(t.points[1][1]); expect(t.goalY).toBe(78);
    expect(inOrder([{ title: 'a', colour: 'grey' }, { title: 'b', colour: 'green' }, { title: 'c', colour: 'red' }]).map((p: any) => p.title)).toEqual(['c', 'b', 'a']);
    expect([projectIn('#/work/metrics?project=telegram%3A1234'), projectIn('#/work/metrics')]).toEqual(['telegram:1234', null]);
  });
});
