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

async function open() {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/development?s=pace' });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => {};
  const reads = [];
  const answerOf = ({ status, body }) => ({ ok: status < 400, status, json: async () => body });
  for (const [k, v] of Object.entries({
    window: w, document: w.document, location: w.location, history: w.history, localStorage: w.localStorage, Node: w.Node, HTMLElement: w.HTMLElement,
    requestAnimationFrame: (f) => setTimeout(f, 0),
    fetch: (url) => {
      const days = /^\/throughput\/series\?days=(\d+)$/.exec(url)?.[1];
      if (!days) return Promise.resolve(answerOf({ status: 404, body: {} }));
      return new Promise((resolve) => { reads.push({ days: Number(days), resolve }); });
    },
  })) vi.stubGlobal(k, v);
  vi.resetModules();
  const { renderDevelopment } = await import('../../dashboard/console/development.js');
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const page = {
    main: w.document.querySelector('main'),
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
  expect(page.fold()).toBe(`Pace: reading the last ${days} days…`);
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

  it('a refresh that began after the choice is newer than it', async () => {
    const p = await open();
    await p.tap(7);
    await p.startRefresh();
    expect(p.asked()).toEqual([14, 7, 7]);
    await p.answer(3, series(7, 2));
    shows(p, 7, 14);
    await p.answer(2, failure);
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
