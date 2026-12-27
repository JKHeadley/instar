// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * Plans page: a plan untouched for two weeks that waits on the person is not counted among the new ones, but the page
 * must not say that nothing is waiting. The number, the sentence and the line about older plans have to agree, and that
 * line opens a list with the plan in it. A list that a chosen state has emptied says so.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const load = () => import('../../dashboard/console/plans.js');
beforeAll(async () => { await load(); }, 60_000);

let dom: JSDOM;
afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

const DAY = 86400000;
const plan = (name, status, days) => ({ id: name.toLowerCase(), title: `Example plan ${name}`, kind: 'task', status, updatedAt: new Date(Date.now() - days * DAY).toISOString() });
const old = plan('O', 'awaiting-user', 21);
const fresh = plan('F', 'awaiting-user', 1);
const moving = plan('M', 'active', 1);
const failed = { ok: false, reason: 'the server answered 500' };

async function open(...items) { return openWith({}, ...items); }
async function openWith(answers, ...items) {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/plans' });
  const w = dom.window;
  w.scrollTo = () => {};
  for (const [k, v] of Object.entries({ window: w, document: w.document, location: w.location, history: w.history, requestAnimationFrame: (f) => setTimeout(f, 0) })) vi.stubGlobal(k, v);
  vi.resetModules(); // the choice lives in the module, as it does for one visit
  const { renderPlans } = await load();
  const main = w.document.querySelector('main');
  const table = { '/initiatives': { ok: true, data: { items } }, '/initiatives/digest': { ok: true, data: { items: [] } }, '/projects': { ok: true, data: { items: [] } },
    '/blockers?view=worked&limit=500': { ok: true, data: { entries: [] } }, '/autonomous/throughput-floor': { ok: true, data: { runs: [] } }, ...answers };
  const text = (at) => main.querySelector(at)?.textContent ?? null;
  const page = {
    read: () => renderPlans(main, { get: async (path) => table[path] || failed, post: async () => failed }),
    click: (at) => main.querySelector(at).click(),
    rows: (id) => [...main.querySelectorAll(`#sec-${id} .row-title`)].map((r) => r.textContent.replace('Example plan ', '')).sort(),
    needs: () => ({ headline: text('.page-title'), fact: [text('.fact .fact-n'), text('.fact .fact-label')], count: text('#sec-needsYou .list-count'), empty: text('#sec-needsYou .empty-line'), older: text('.older-line') }),
    text,
  };
  await page.read();
  return page;
}

describe('Plans: an older plan is still waiting', () => {
  it('only an older one: the numbers name it, and nothing says that nothing is waiting', async () => {
    const p = await open(old, moving);
    expect(p.needs()).toEqual({ headline: '1 plan in flight.', fact: ['0', 'need you, 1 older'], count: '0 + 1 older', empty: 'Nothing newer is waiting on you.', older: '+1 older, still waiting on you ›' });
  });

  it('a new one and an older one: both are named, and the headline counts the new one', async () => {
    const p = await open(old, fresh, moving);
    expect(p.needs()).toEqual({ headline: '2 plans in flight. 1 needs you.', fact: ['1', 'needs you, 1 older'], count: '1 + 1 older', empty: null, older: '+1 older, still waiting on you ›' });
    expect(p.rows('needsYou')).toEqual(['F']);
  });

  it('its line opens the older plans also while a state is chosen that hides them', async () => {
    const p = await open(old, moving, plan('H', 'halted', 1));
    p.click('[data-focus-key="chip:status:halted"]');
    expect(p.rows('older')).toEqual([]);
    p.click('.older-line');
    await vi.waitFor(() => expect(location.hash).toBe('#/work/plans?s=older'), { timeout: 10_000, interval: 10 });
    await p.read(); // the console draws the page anew when the address changes
    expect(p.rows('older')).toEqual(['O']);
    expect(dom.window.document.querySelector('#sec-older .list-rows').hidden).toBe(false);
  });

  it('the same line once more, at the same address and with a state chosen again: the older plan is listed at once', async () => {
    const p = await open(old, moving, plan('H', 'halted', 1));
    location.hash = '#/work/plans?s=older';
    p.click('[data-focus-key="chip:status:halted"]');
    p.click('.older-line');
    expect(p.rows('older')).toEqual(['O']);
  });
});

describe('Plans: a chosen state hides an idle and an older plan', () => {
  const lists = (p) => ['idle', 'older'].map((id) => p.text(`#sec-${id} .empty-line`));

  it('both lists say what is chosen, not that there is nothing', async () => {
    const p = await open(moving, plan('I', 'active', 10), plan('Q', 'active', 21), plan('H', 'halted', 1), plan('P', 'paused', 1));
    expect([p.rows('idle'), p.rows('older')]).toEqual([['I'], ['Q']]);
    p.click('[data-focus-key="chip:status:halted"]');
    expect(lists(p)).toEqual(['No idle plan is halted.', 'No older plan is halted.']);
    p.click('[data-focus-key="chip:status:paused"]');
    expect(lists(p)).toEqual(['No idle plan is paused.', 'No older plan is paused.']);
  });

  it('without a choice the words are the ones of before', async () => {
    expect(lists(await open(moving))).toEqual(['Nothing idle.', 'Nothing untouched for two weeks.']);
  });
});

describe('Plans: what stays', () => {
  it('only a new one waits', async () => {
    const p = await open(fresh, moving);
    expect(p.needs()).toEqual({ headline: '2 plans in flight. 1 needs you.', fact: ['1', 'needs you'], count: '1', empty: null, older: null });
  });

  it('nothing waits, with and without an older plan that waits on nobody', async () => {
    const calm = { headline: '1 plan in flight.', fact: ['0', 'need you'], count: '0', empty: 'Nothing is waiting on you.', older: null };
    expect((await open(moving)).needs()).toEqual(calm);
    const p = await open(moving, plan('Q', 'active', 21));
    expect(p.needs()).toEqual(calm);
    expect(p.rows('older')).toEqual(['Q']);
  });
});

describe('Plans: flags nobody has looked at', () => {
  const flag = (i) => ({ id: `F-${i}`, state: 'candidate', origin: 'deferral-detector', detectedText: `Example words ${i}`, createdAt: new Date().toISOString() });
  const flags = (from, n) => ({ ok: true, data: { total: 1060, entries: Array.from({ length: n }, (_, i) => flag(from + i)) } });

  it('are one closed line with their true number; a tap reads fifty, the next tap the rest', async () => {
    const rest = flags(50, 10); rest.data.total = 60;
    const last = { ok: false }; // the second read fails once, then answers
    const p = await openWith({
      '/blockers?view=worked&limit=500': { ok: true, data: { entries: [], total: 0, untouched: 1060 } },
      '/blockers?view=untouched&limit=50&offset=0': flags(0, 50), '/blockers?view=untouched&limit=50&offset=50': last,
    }, moving);
    const body = () => dom.window.document.querySelector('#sec-untouched .list-rows');
    expect([p.text('#sec-untouched .list-count'), body()?.hidden, p.rows('untouched').length]).toEqual(['1,060', true, 0]);
    p.click('#sec-untouched .list-head');
    await vi.waitFor(() => expect(p.rows('untouched')).toHaveLength(50), { timeout: 10_000, interval: 10 });
    expect(body().textContent).not.toContain('Example words');
    p.click('#sec-untouched .show-more:not([hidden])');
    // It names the way that works, right above the button and not above the fifty rows.
    await vi.waitFor(() => expect(body().querySelector('.show-more:not([hidden])').previousElementSibling.textContent).toBe('Couldn’t read more just now. Try again.'), { timeout: 10_000, interval: 10 });
    expect([body().querySelector('.empty-line').hidden, p.rows('untouched').length]).toEqual([false, 50]);
    Object.assign(last, rest);
    p.click('#sec-untouched .show-more:not([hidden])');
    await vi.waitFor(() => expect(p.rows('untouched')).toHaveLength(60), { timeout: 10_000, interval: 10 });
    expect(body().querySelector('.empty-line').hidden).toBe(true);
    expect(dom.window.document.querySelector('#sec-untouched .show-more:not([hidden])')).toBeNull();
  });
});
