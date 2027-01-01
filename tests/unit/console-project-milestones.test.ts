/**
 * Target and forecast of each open milestone on an opened project of the Work page. The forecast is free text a session
 * wrote: a date is shown only when one stands there, the whole text is one tap away, and only the owner's PIN opens it.
 * All milestones are invented.
 */
// @ts-nocheck — the console modules are browser-native ESM (.js), no types.
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const CONSOLE = path.resolve(__dirname, '../../dashboard/console');
const KEY = 'telegram:77';
const noon = (day: string) => `${day}T12:00:00`; // local time, so the day is the same in every time zone
const node = (over = {}) => ({ nodeId: 'n', title: 'Paint the boat', status: 'active', target: noon('2026-12-29'), forecast: 'Dec 30-31, when the varnish is dry', ...over });
const full = (nodes, over = {}) => ({ view: 'full', complete: true, momentum: { nodes }, ...over });
const neutral = (n = 1) => ({ view: 'neutral', complete: true, momentum: { nodes: Array.from({ length: n }, (_, i) => ({ nodeId: `n${i}`, status: 'active', target: noon('2026-12-29') })) } });
const model = () => import(path.join(CONSOLE, 'projects-model.js'));

describe('what the row says of a forecast', () => {
  const check = async (want: Record<string, string>) => { const { forecastLine } = await model(); expect(Object.fromEntries(Object.keys(want).map((t) => [t, forecastLine?.(t)]))).toEqual(want); };
  it('names one plain date or one plain range', async () => {
    await check({ 'Dec 30': 'Forecast Dec 30', '2026-12-30': 'Forecast Dec 30', [noon('2026-12-30')]: 'Forecast Dec 30', '29 December, if the review is quick': 'Forecast Dec 29', 'Ready by December 30th, 2026. Two are left': 'Forecast Dec 30',
      'Dec 30-31': 'Forecast Dec 30-31', 'Dec 30 to 31': 'Forecast Dec 30-31', 'Dec 30 until 31': 'Forecast Dec 30-31', '2026-12-30 to 2026-12-31': 'Forecast Dec 30-31', 'Dec 30 to Jan 2': 'Forecast Dec 30 to Jan 2' });
  });
  it('points to the sentence when dates stand there in any other way', async () => {
    await check(Object.fromEntries(['not before Dec 30', 'Dec 30 at the earliest', 'from Dec 30', 'after Dec 30', 'April 31', '2026-13-40', '2026-02-29', 'Dec 30 and Jan 4', 'Dec 30 and 31', 'Dec 30 or 31', '30-31 December', 'Dec 31 to 30', 'Dec 30 to early January',
      'Dec 12 the review, then Jan 5 the launch', 'Dec 1, Dec 5, Dec 9', 'moved from Dec 30 to Jan 4'].map((t) => [t, 'See forecast'])));
  });
  it('says that there is none when none stands there, and never works one out', async () => {
    await check(Object.fromEntries(['', 'in three days', 'next week', 'tonight', 'Dec 2026', 'it may 5 times fail', 'version 1.3.27'].map((t) => [t, 'Forecast: No date recorded'])));
  });
});

describe('the milestones of an opened project', () => {
  let answers; let asked; let kept;
  beforeEach(() => {
    vi.resetModules();
    const w = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/dashboard/console/#/work/board', pretendToBeVisual: true }).window;
    for (const k of ['document', 'location', 'history', 'HTMLElement', 'Node', 'CSS', 'MutationObserver', 'getSelection', 'requestAnimationFrame', 'cancelAnimationFrame']) if (k in w) globalThis[k] = w[k];
    Object.assign(globalThis, { window: w, localStorage: w.localStorage });
    w.localStorage.setItem('instar_token', 'plain');
    asked = []; kept = 'proof-1'; answers = { owner: full([node()]), plain: neutral(), status: 200 };
    globalThis.fetch = vi.fn(async (url, o = {}) => {
      const u = String(url);
      if (u === '/dashboard/unlock-check') return { ok: true, status: 200, json: async () => ({ accepted: true }) };
      if (u === '/dashboard/unlock') return { ok: true, status: 200, json: async () => ({ operatorSessionToken: kept, operatorSessionExpiresAt: new Date(Date.now() + 600_000).toISOString() }) };
      if (u.endsWith('?review=1')) {
        answers.reviewUrl = u;
        if (answers.refuse) throw Error('offline');
        return { ok: true, json: async () => answers.review ?? {} };
      }
      asked.push([u, o.headers]);
      if (answers.offline) throw new Error('offline');
      return { ok: answers.status === 200, status: answers.status, json: async () => (o.headers['X-Instar-Operator-Session'] === kept ? answers.owner : answers.plain) };
    });
  });
  /** One project row, opened by the person; `unlocked`: the PIN was typed in this page before. */
  let ui;
  const fold = (s, open) => { const row = s.querySelector('.project-row'); row.open = open; row.dispatchEvent(new window.Event('toggle')); };
  async function opened(unlocked = true, lastsMs = 600_000) {
    ui = await import(path.join(CONSOLE, 'ui.js'));
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    if (unlocked) ui.rememberOperatorSession({ operatorSessionToken: kept, operatorSessionExpiresAt: new Date(Date.now() + lastsMs).toISOString() });
    const s = projectsSection({ couldNotCheck: [], projects: [{ key: KEY, title: 'Boats', state: 'moving', stateWords: 'Moving', done: answers.done, ...answers.project }] });
    document.body.replaceChildren(s);
    expect(asked).toEqual([]); // A closed row asks for nothing.
    fold(s, true);
    await vi.waitFor(() => expect(asked.length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 0));
    return s;
  }
  const lines = (s) => [...s.querySelectorAll('.project-milestones li')].map((li) => [li.querySelector('span').textContent, li.querySelector('.project-dates > span').textContent, li.querySelector('summary')?.textContent ?? li.querySelector('.project-dates > span:last-child').textContent]);

  it('keeps the detail visible and folds a long shared step behind a tap', async () => {
    let release;
    answers.review = new Promise(r => { release = r; });
    const s = await opened();
    expect(answers.reviewUrl).toBe('/work/projects/' + encodeURIComponent(KEY) + '/momentum?review=1');
    expect(lines(s)[0][0]).toBe('Paint the boat');
    expect(s.textContent).not.toContain("couldn't be read");
    const words = 'A'.repeat(600);
    release({ source: 'shared', words, lastAssessmentAt: Date.parse(noon('2025-02-01')) });
    await vi.waitFor(() => expect(s.querySelector('.project-review summary')?.textContent).toContain('Shared step'));
    const review = s.querySelector('.project-review');
    expect(review.querySelector('summary').textContent.length).toBeLessThan(150);
    expect(review.querySelector('details').open).toBe(false);
    expect(review.querySelector('p').textContent).toBe(words);
    expect(review.textContent).toContain('Reviewed');
  });

  it('waits for the detail body even when the review rejects first', async () => {
    let release;
    answers.owner = new Promise(r => { release = r; });
    answers.refuse = true;
    const s = await opened();
    expect(s.textContent).not.toContain("couldn't be read");
    release(full([node()]));
    await vi.waitFor(() => expect(s.textContent).toContain("couldn't be read"));
  });

  it('discards a late review on lock and shows no words on the neutral redraw', async () => {
    let release;
    answers.review = new Promise(r => { release = r; });
    const s = await opened();
    expect(answers.reviewUrl).toContain('?review=1');
    ui.forgetOperatorSession();
    release({ source: 'native', words: 'Secret sail plan' });
    await vi.waitFor(() => expect(words(s)).toBe(LOCKED));
    expect(s.textContent).not.toContain('Secret sail plan');
  });

  it.each([
    ['absent', {}, 'not known'],
    ['missing', { source: 'missing' }, 'No next step recorded'],
    ['unreadable', { source: 'unreadable' }, "couldn't be read"],
    ['shared', { source: 'shared', words: 'Rig' }, 'Review time unknown'],
    ['native', { source: 'native', words: 'Rig', lastAssessmentAt: Date.parse(noon('2025-02-01')) }, 'Checked automatically'],
  ])('keeps review states distinct for %s', async (_kind, review, label) => {
    answers.review = review;
    const s = await opened();
    expect(s.querySelector('.project-review')?.textContent).toContain(label);
  });

  const delay = (ageMs, holdReason) => ({ conversationKey: KEY, continuation: { stalls: { open: [{ ageMs, holdReason }] } } });

  it('shows the recorded wait and a known reason only inside the opened project', async () => {
    answers.owner = full([], delay(90 * 60_000, 'background-hold'));
    const s = await opened();
    expect(s.querySelector('.project-body .project-delay')?.textContent).toBe('This project has been waiting for 1 hour and 30 minutes. Background work needs to finish.');
    expect(s.querySelector('summary').textContent).not.toContain('Waiting for');
    fold(s, false);
    expect(s.querySelector('.project-delay')).toBeNull();
  });

  it('shows only elapsed time for an unrecognized reason and never prints the raw value', async () => {
    answers.owner = full([node()], delay(61_000, '<private>'));
    const s = await opened();
    expect(s.querySelector('.project-delay')?.textContent).toBe('This project has been waiting for 1 minute.');
    expect(s.textContent).not.toContain('<private>');
  });

  it('counts whole days and remaining hours from the first day without minutes', async () => {
    answers.owner = full([node()], delay((74 * 60 + 59) * 60_000, 'none'));
    const s = await opened();
    expect(s.querySelector('.project-delay')?.textContent).toBe('This project has been waiting for 3 days and 2 hours.');
  });

  it('preserves a pause without adding a second explanation', async () => {
    answers.project = { state: 'paused', paused: { at: noon('2027-01-01'), quote: 'Hold until spring' } };
    answers.owner = full([node()], delay(61_000, 'background-hold'));
    const s = await opened();
    expect(s.textContent).toContain('Hold until spring');
    expect(s.querySelector('.project-delay')).toBeNull();
  });

  it.each([
    ['missing measurement', { conversationKey: KEY, continuation: { stalls: null } }],
    ['incomplete reading', { complete: false, ...delay(99_000, 'held') }],
    ['invalid age', delay(-1, 'held')],
  ])('marks the current wait as unknown for %s', async (_, extra) => {
    answers.owner = full([node()], extra);
    const s = await opened();
    expect(s.querySelector('.project-delay')?.textContent).toBe('The current wait could not be checked.');
  });

  it('does not attach the delay of another project or display an empty wait list', async () => {
    for (const extra of [{ ...delay(99_000, 'held'), conversationKey: 'telegram:88' },
      { conversationKey: KEY, continuation: { stalls: { open: [] } } }]) {
      asked = [];
      answers.owner = full([node()], extra);
      const s = await opened();
      expect(s.querySelector('.project-delay')).toBeNull();
      vi.resetModules();
    }
  });

  it.each(['server error', 'network failure'])('reports an unreadable wait after a %s', async failure => {
    answers.status = 500;
    answers.offline = failure === 'network failure';
    const s = await opened();
    expect(s.querySelector('.project-delay')?.textContent).toBe('The current wait could not be checked.');
  });

  it('adds no hint for a denied project or when delay tracking is off', async () => {
    for (const status of [401, 403, 503, 200]) {
      asked = [];
      answers.status = status;
      answers.owner = status === 503 ? { error: 'project-momentum-off' } : full([node()], { conversationKey: KEY });
      const s = await opened();
      expect(s.querySelector('.project-delay')).toBeNull();
      vi.resetModules();
    }
  });

  it('shows no delay details in the locked view', async () => {
    answers.plain = { ...neutral(), ...delay(90_000, 'held') };
    const s = await opened(false);
    expect(s.querySelector('.project-delay')).toBeNull();
  });

  it('target and forecast stand side by side, the soonest first, and one tap shows the whole forecast as text', async () => {
    answers.owner = full([node({ title: 'Launch <b>it</b>', target: noon('2027-01-05'), forecast: '<img src=x> next week' }), node(), node({ title: 'Buy wood', status: 'done' }), node({ title: 'Sell it', status: 'dropped' }), node({ title: 'Name it', target: 'soon', forecast: '' }), node({ title: 'Test it', target: noon('2027-01-09'), forecast: 'not before Jan 9' })]);
    const s = await opened();
    expect(asked).toEqual([[`/work/projects/${encodeURIComponent(KEY)}/momentum`, { Authorization: 'Bearer plain', 'X-Instar-Operator-Session': 'proof-1' }]]);
    expect(lines(s)).toEqual([
      ['Paint the boat', 'Target Dec 29', 'Forecast Dec 30-31'],
      ['Launch <b>it</b>', 'Target Jan 5', 'Forecast: No date recorded'],
      ['Test it', 'Target Jan 9', 'See forecast'],
      ['Name it', 'No target recorded', 'Forecast: No date recorded']]);
    const [a, b] = s.querySelectorAll('.project-milestones details');
    expect([a.open, a.querySelector('p').textContent, b.querySelector('p').textContent]).toEqual([false, 'Dec 30-31, when the varnish is dry', '<img src=x> next week']);
    expect(s.querySelector('.project-milestones img, .project-milestones b')).toBeNull();
  });

  it('without the PIN it names the next target and offers to unlock; only that tap asks, and then the forecasts stand there', async () => {
    answers.plain = neutral(2);
    const s = await opened(false);
    const box = s.querySelector('.project-milestones');
    expect(box.querySelector('.need-sub').textContent).toBe('2 open milestones. Next target Dec 29.');
    expect([box.querySelector('button').textContent, document.querySelector('.pin-input')]).toEqual(['Forecast: unlock to see', null]);
    box.querySelector('button').click();
    await vi.waitFor(() => expect(document.querySelector('.pin-input')).not.toBeNull());
    document.querySelector('.pin-input').value = 'invented';
    document.querySelector('.pin-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(lines(s)).toEqual([['Paint the boat', 'Target Dec 29', 'Forecast Dec 30-31']]));
  });

  it('folds the original request below its correction and keeps the milestone visible across refresh', async () => {
    answers.owner = full([node()], { writtenChoice: { chosenAt: noon('2026-01-02'), choice: 'Paint deck', correction: 'Hull instead',
      goal: 'Launch', mappedTo: 'Boat', proposedChecks: ['Dry', 'Sealed'] } });
    const s = await opened();
    const choice = s.querySelector('.project-choice');
    expect(choice.open).toBe(false);
    expect(choice.querySelector('summary').textContent).toContain('Has a correction');
    expect(choice.nextElementSibling.textContent).toContain('Paint the boat');
    choice.open = true;
    choice.dispatchEvent(new window.Event('toggle'));
    expect([...choice.querySelectorAll('strong, p')].map(n => n.textContent)).toEqual([
      'Your correction', 'Hull instead', 'Original request', 'Paint deck', 'Your goal', 'Launch',
      'Our interpretation', 'Boat', 'Our proposed completion checks', 'Dry', 'Sealed']);
    const { projectsSection } = await import(path.join(CONSOLE, 'projects.js'));
    document.body.replaceChildren(projectsSection({ couldNotCheck: [], projects: [{ key: KEY, title: 'Boats', state: 'moving', stateWords: 'Moving' }] }));
    await vi.waitFor(() => expect(asked.length).toBeGreaterThan(1));
    expect(document.querySelector('.project-choice').open).toBe(true);
  });

  it('nothing is added when there are no open milestones, when it is switched off, or when it cannot be read', async () => {
    for (const [status, owner] of [[200, full([])], [200, full([node({ status: 'done' })])], [503, {}], [403, {}], [500, {}]]) {
      asked = []; Object.assign(answers, { status, owner });
      const s = await opened();
      expect(s.querySelector('.project-milestones').childNodes.length).toBe(0);
      vi.resetModules();
    }
  });

  it('shows the project result independently of a linked check and clears both on lock', async () => {
    answers.done = { total: 1, items: [{ id: 'dry', text: 'Hull is dry', state: 'pass' }] };
    answers.owner = full([
      node({ result: '  Both oars fit  ' }),
      node({ result: '<b>Paint covers the hull</b>', doneItemId: 'dry' }),
      node({ result: '   ' }), node(),
    ]);
    const s = await opened();
    const box = s.querySelector('.project-milestones');
    expect([...box.querySelectorAll('li')].map(row =>
      [...row.querySelectorAll('.milestone-result, .milestone-condition')].map(line => line.textContent)
    )).toEqual([
      ['Done when · Set by the project · Both oars fit'],
      ['Done when · Set by the project · <b>Paint covers the hull</b>', 'Check passed · Hull is dry'],
      [], [],
    ]);
    expect(box.querySelector('b')).toBeNull();
    expect(box.querySelector('.milestone-result button, .milestone-result[aria-expanded]')).toBeNull();
    ui.forgetOperatorSession();
    expect(box.innerHTML).toBe('');
    await vi.waitFor(() => expect(words(s)).toBe(LOCKED));
  });

  it('shows only the linked check as plain text and drops it on lock', async () => {
    answers.done = { total: 2, items: [{ id: 'private-id', text: '<b>Hull is dry</b>', state: 'fail' }, { id: 'other', text: 'Other task', state: 'pass' }] };
    answers.owner = full([node({ doneItemId: 'private-id' }), node({ doneItemId: 'missing' })]);
    const s = await opened();
    expect([...s.querySelectorAll('.milestone-condition')].map(el => el.textContent)).toEqual(['Done when · <b>Hull is dry</b>']);
    expect(s.querySelector('.project-milestones').innerHTML).not.toMatch(/private-id|<b>|Other task/);
    ui.forgetOperatorSession();
    expect(s.querySelector('.milestone-condition')).toBeNull();
  });

  it('reads the current check on a redraw and never guesses at a duplicate or an incomplete view', async () => {
    const { projectsView, milestonesView, milestoneCheck } = await model();
    const source = full([node({ doneItemId: 'link' })]);
    const old = milestonesView(source).rows[0];
    const row = (items, over = {}) => projectsView({ projects: [{ key: KEY, done: { total: items.length, items } }], ...over }).active[0];
    const item = { id: 'link', text: 'Hull is dry', state: 'pass' };
    expect(old.checkId).toBe('link');
    expect(milestoneCheck(row([item]), old).mark).toBe('pass');
    expect(milestoneCheck(row([{ ...item, text: 'Ready', state: 'unknown' }]), old)).toMatchObject({ text: 'Ready', mark: 'unknown' });
    expect(milestoneCheck(row([item, item]), old)).toBeNull();
    expect(milestoneCheck(row([item], { couldNotCheck: ['projects'] }), old)).toBeNull();
    expect(milestoneCheck(row([item]), milestonesView({ ...source, complete: false }).rows[0])).toBeNull();
    expect(milestonesView({ ...source, view: 'neutral' }).rows).toBeUndefined();
  });

  const LOCKED = '1 open milestone. Next target Dec 29.Forecast: unlock to see';
  const words = (s) => s.querySelector('.project-milestones').textContent;

  it('a lock and the end of the unlock take the forecasts off the page at once', async () => {
    let s = await opened();
    expect(words(s)).toContain('when the varnish is dry');
    ui.forgetOperatorSession();
    expect(words(s)).toBe('');
    await vi.waitFor(() => expect(words(s)).toBe(LOCKED));
    asked = []; vi.resetModules();
    s = await opened(true, 6_000); // the page counts an unlock as over five seconds before its end
    expect(words(s)).toContain('when the varnish is dry');
    await vi.waitFor(() => expect(words(s)).toBe(LOCKED), { timeout: 3_000 });
  });

  it('a closed row keeps nothing, and opening it again reads again', async () => {
    const s = await opened();
    fold(s, false);
    expect([words(s), asked.length]).toEqual(['', 1]);
    fold(s, true);
    expect(words(s)).toBe('');
    await vi.waitFor(() => expect(words(s)).toContain('Forecast Dec 30-31'));
    expect(asked.length).toBe(2);
  });

  it('an answer that comes after the lock or after closing is thrown away', async () => {
    answers.owner = full([node({ result: 'Both oars fit' })]);
    answers.plain.momentum.nodes[0].result = 'Must stay hidden';
    const real = globalThis.fetch; let let_go; const gate = new Promise((r) => { let_go = r; });
    globalThis.fetch = vi.fn(async (url, o) => { const r = await real(url, o); if (o?.headers?.['X-Instar-Operator-Session']) await gate; return r; });
    const s = await opened();
    ui.forgetOperatorSession();
    await vi.waitFor(() => expect(words(s)).toBe(LOCKED));
    const locked = s.querySelector('.project-milestones').innerHTML;
    let_go(); await new Promise((r) => setTimeout(r, 0));
    expect(words(s)).toBe(LOCKED);
    expect(s.querySelector('.project-milestones').innerHTML).toBe(locked);
    fold(s, false); fold(s, true); fold(s, false);
    await new Promise((r) => setTimeout(r, 0));
    expect(words(s)).toBe('');
  });

  it('the view of the short-lived dashboard sign-in does not hang on the PIN', async () => {
    answers.plain = full([node()]);
    const s = await opened(false);
    ui.forgetOperatorSession();
    expect([words(s).includes('Forecast Dec 30-31'), asked.length]).toEqual([true, 1]);
  });

  it('says when not every machine could be read', async () => {
    answers.owner = full([node()], { complete: false });
    expect((await opened()).querySelector('.project-milestones').textContent).toContain('Not every machine could be read, so this may not be everything.');
  });
});

it('keeps the written choice, our interpretation and our checks behind the milestone unlock', async () => {
  const { milestonesView } = await model();
  const writtenChoice = { chosenAt: noon('2026-01-02'), choice: '1, 2', goal: 'Paint it', mappedTo: 'Boat', proposedChecks: ['Dry paint'] };
  expect(milestonesView({ ...neutral(), writtenChoice })).not.toHaveProperty('picked');
  expect(milestonesView(full([node()], { writtenChoice })).picked).toEqual([
    [expect.stringMatching(/^Chosen by you on /)], ['Original request', '1, 2'], ['Your goal', 'Paint it'], ['Our interpretation', 'Boat'], ['Our proposed completion checks', 'Dry paint'],
  ]);
});
