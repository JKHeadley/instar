// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * Development page, Pace: figures only ever stand under the window they were read for. A late answer to an older
 * choice, or a page refresh that began before the choice, used to put its figures under the newly chosen window.
 * The shipped page is driven by its own buttons; every pace answer is given by the case, in the order it wants.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

/** One made-up merge a day, so the number of merges names the window an answer belongs to. */
const series = (days, merges = 1) => ({ status: 200, body: { repo: 'example/repo', windowDays: days, generatedAt: '2026-12-25T12:00:00Z', weights: {},
  rows: Array.from({ length: days }, (_, i) => ({ day: new Date(Date.UTC(2026, 11, 25 - days + i + 1)).toISOString().slice(0, 10), authors: {}, team: { merges, medianLatencyH: 1, reworkLoops: 0, reverts: 0, medianPushIters: 1, medianLoc: 5, index: 50 } })) } });
const failure = { status: 500, body: {} };

async function open(wait = false, others = {}) {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/development?s=pace' });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => {};
  const reads = [];
  let gate = Promise.resolve();
  const answerOf = ({ status, body }) => ({ ok: status < 400, status, json: async () => body });
  for (const [k, v] of Object.entries({
    window: w, document: w.document, location: w.location, history: w.history, localStorage: w.localStorage, Node: w.Node, HTMLElement: w.HTMLElement,
    requestAnimationFrame: (f) => setTimeout(f, 0),
    fetch: (url) => {
      const days = /^\/throughput\/series\?days=(\d+)$/.exec(url)?.[1];
      if (!days) return gate.then(() => answerOf(others[url] ? { status: 200, body: others[url] } : { status: 404, body: {} }));
      return new Promise((resolve, reject) => {
        reads.push({ days: Number(days), resolve, timeout: () => reject(new w.DOMException('timeout', 'AbortError')) });
      });
    },
  })) vi.stubGlobal(k, v);
  vi.resetModules();
  const { renderDevelopment } = await import('../../dashboard/console/development.js');
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const page = {
    main: w.document.querySelector('main'),
    /** Holds every other reading of the page back until the returned function is called. */
    holdOthers: () => { let go; gate = new Promise((resolve) => { go = resolve; }); return async () => { go(); await settle(); }; },
    timeout: async () => { reads[0].timeout(); await settle(); },
    asked: () => reads.map((r) => r.days),
    /** Answers the read with this place in the order they were sent. */
    answer: async (place, value) => { reads[place - 1].resolve(answerOf(value)); await settle(); },
    /** Starts the page's own reading without waiting for its end. */
    startRefresh: async () => { void renderDevelopment(page.main, {}); await settle(); },
    tap: async (days) => { page.main.querySelector(`#sec-pace [data-focus-key="days:${days}"]`).click(); await settle(); },
    chip: () => page.main.querySelector('#sec-pace [aria-label="Window"] [aria-pressed="true"]').textContent,
    said: () => page.main.querySelector('#sec-pace .card-line').textContent,
    bars: () => page.main.querySelectorAll('#sec-pace .pace-bar').length,
    fold: () => page.main.querySelector('#sec-pace .fold-line').textContent,
    leave: () => { page.main.remove(); page.main = w.document.createElement('main'); w.document.body.append(page.main); },
  };
  await page.startRefresh();
  if (wait) return page;
  await page.answer(1, series(14));
  expect(page.said()).toBe('Last 14 days: 14 merges, 0 reverts.');
  return page;
}

const shows = (page, days, merges = days) => {
  expect(page.chip()).toBe(`${days} days`);
  expect(page.said()).toBe(`Last ${days} days: ${merges} merges, 0 reverts.`);
  expect(page.bars()).toBe(days);
};
const reading = (page, days) => {
  expect(page.chip()).toBe(`${days} days`);
  expect(page.said()).toBe(`Reading the last ${days} days…`);
  expect(page.bars()).toBe(0);
  expect(page.fold()).toBe(`reading the last ${days} days…`);
};

describe('Pace: two choices, answers in any order', () => {
  it.each([['figures', series(7)], ['a failure', failure]])('the older choice answers last with %s and changes nothing', async (_name, late) => {
    const p = await open();
    await p.tap(7);
    await p.tap(30);
    expect(p.asked()).toEqual([14, 7, 30]);
    await p.answer(3, series(30));
    shows(p, 30);
    await p.answer(2, late);
    shows(p, 30);
  });

  it('the older choice answers first: its figures never stand under the newer window', async () => {
    const p = await open();
    await p.tap(7);
    await p.tap(30);
    await p.answer(2, series(7));
    reading(p, 30);
    await p.answer(3, series(30));
    shows(p, 30);
  });

  it('back to the same window: only its newest answer counts, not an older one for the same days', async () => {
    const p = await open();
    await p.tap(7);
    await p.tap(30);
    await p.tap(7);
    expect(p.asked()).toEqual([14, 7, 30, 7]);
    await p.answer(4, series(7, 2));
    shows(p, 7, 14);
    await p.answer(2, failure);
    await p.answer(3, series(30));
    shows(p, 7, 14);
  });
});

describe('Pace: a choice while the page reads itself again', () => {
  it('a refresh that began before the choice leaves its figures alone', async () => {
    const p = await open();
    await p.startRefresh();
    await p.tap(7);
    await p.answer(3, series(7));
    shows(p, 7);
    await p.answer(2, series(14));
    shows(p, 7);
  });

  it('such a refresh ending first does not end the wait, and the choice still arrives', async () => {
    const p = await open();
    await p.startRefresh();
    await p.tap(7);
    await p.answer(2, series(14));
    reading(p, 7);
    await p.answer(3, series(7));
    shows(p, 7);
  });

  it('a refresh still waiting for the other sections does not drop the answer to the choice', async () => {
    const p = await open();
    await p.tap(7);
    const others = p.holdOthers();
    await p.startRefresh();
    await p.answer(2, series(7));
    shows(p, 7);
    await others();
    await p.answer(3, series(7, 2));
    shows(p, 7, 14);
  });

  it('a refresh during the read of the choice waits for that read, and the next one asks again', async () => {
    const p = await open();
    await p.tap(7);
    await p.startRefresh();
    expect(p.asked()).toEqual([14, 7]);
    await p.answer(2, series(7));
    shows(p, 7);
    await p.startRefresh();
    expect(p.asked()).toEqual([14, 7, 7]);
    await p.answer(3, series(7, 2));
    shows(p, 7, 14);
  });
});

describe('Pace: one choice', () => {
  it('marks the window at once, says that it is reading, and shows no older figures meanwhile', async () => {
    const p = await open();
    await p.tap(7);
    reading(p, 7);
    for (const person of ['echo', 'team']) {
      p.main.querySelector(`#sec-pace [data-focus-key="person:${person}"]`).click();
      reading(p, 7);
    }
    await p.answer(2, series(7));
    shows(p, 7);
  });

  it('an ordinary choice ends with the figures of its window', async () => {
    const p = await open();
    await p.tap(30);
    await p.answer(2, series(30));
    shows(p, 30);
    await p.tap(7);
    await p.answer(3, series(7));
    shows(p, 7);
    expect(p.asked()).toEqual([14, 30, 7]);
  });

  it('a failed read of the chosen window is said under that window', async () => {
    const p = await open();
    await p.tap(30);
    await p.answer(2, failure);
    expect(p.chip()).toBe('30 days');
    expect(p.main.querySelector('#sec-pace .card[data-state="unknown"]').textContent).toContain('the server answered 500');
  });

  it('leaving the page: a late answer draws nothing, and the next visit reads the chosen window', async () => {
    const p = await open();
    await p.tap(7);
    const left = p.main;
    p.leave();
    const before = left.innerHTML;
    await p.answer(2, series(7));
    expect(left.innerHTML).toBe(before);
    await p.startRefresh();
    expect(p.asked()).toEqual([14, 7, 7]);
    await p.answer(3, series(7, 2));
    shows(p, 7, 14);
  });
});

describe('Development while the first chart is pending', () => {
  it('shows the other sections immediately and keeps a timeout inside Pace', async () => {
    const p = await open(true);
    expect(p.main.querySelector('#sec-shipping')).toBeTruthy();
    expect(p.main.querySelector('#sec-feedback')).toBeTruthy();
    reading(p, 14);
    await p.timeout();
    expect(p.main.querySelector('#sec-feedback')).toBeTruthy();
    expect(p.main.querySelector('#sec-pace').textContent).toContain('no answer within 45 seconds');
  });

  it('a chart that never answers says so although the page refreshes meanwhile, and is asked again after that', async () => {
    const p = await open(true);
    await p.startRefresh();
    expect(p.asked()).toEqual([14]);
    reading(p, 14);
    await p.timeout();
    expect(p.main.querySelector('#sec-pace').textContent).toContain('no answer within 45 seconds');
    await p.startRefresh();
    expect(p.asked()).toEqual([14, 14]);
    await p.answer(2, series(14, 2));
    shows(p, 14, 28);
  });

  it('keeps a newer window and names a missing date without a zero bar', async () => {
    const p = await open(true);
    await p.tap(7);
    const partial = series(7);
    const missing = partial.body.rows.splice(2, 1)[0].day;
    partial.body.missingDays = [missing];
    await p.answer(2, partial);
    await p.answer(1, series(14));
    expect(p.chip()).toBe('7 days');
    expect(p.said()).toContain(missing);
    expect(p.fold()).toBe('6 of 7 days reported');
    expect(p.bars()).toBe(6);
    expect([...p.main.querySelectorAll('.pace-bar')].some(b => b.title.includes(missing))).toBe(false);
  });

  it('leaves a half-typed limit, its focus and the open form alone when the chart arrives', async () => {
    const p = await open(true, { '/feedback-factory/triage/authority/proposal': { status: 'unapproved', approveAction: 'create', blockers: [], summary: 'Example', current: null,
      proposal: { maxBatch: 50, maxTokens: 1200, maxDailySpendUsd: 5, modelFamily: 'example-model', provider: 'example' } } });
    const limits = p.main.querySelector('.need-card details.limits');
    expect(limits).toBeTruthy();
    limits.open = true;
    const field = limits.querySelector('input');
    field.focus();
    field.value = '7'; // typed, not left yet: no change event
    await p.answer(1, series(14));
    shows(p, 14);
    expect(dom.window.document.activeElement).toBe(field);
    expect(field.isConnected && field.value).toBe('7');
    expect(limits.open).toBe(true);
  });

  it('keeps the focus and an opened "More" inside Pace when a refresh brings new figures', async () => {
    const p = await open();
    p.main.querySelector('#sec-pace .more-detail').open = true;
    p.main.querySelector('#sec-pace [data-focus-key="days:14"]').focus();
    await p.startRefresh();
    expect(p.main.querySelector('#sec-pace .more-detail').open).toBe(true);
    await p.answer(2, series(14, 2));
    shows(p, 14, 28);
    expect(p.main.querySelector('#sec-pace .more-detail').open).toBe(true);
    expect(dom.window.document.activeElement.dataset.focusKey).toBe('days:14');
    p.main.querySelector('#sec-pace .more-detail').open = false;
    await p.startRefresh();
    await p.answer(3, series(14, 3));
    expect(p.main.querySelector('#sec-pace .more-detail').open).toBe(false);
  });

  it('leaves a detached first page alone when its chart arrives', async () => {
    const p = await open(true);
    reading(p, 14);
    const old = p.main;
    p.leave();
    const before = old.innerHTML;
    await p.answer(1, series(14));
    expect(old.innerHTML).toBe(before);
    expect(p.main.innerHTML).toBe('');
  });
});
