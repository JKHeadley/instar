// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * "Show older corrections": after a failed load a good retry shows what it loaded. The failed answer used to stay in
 * the list of pages, so every page read after it stayed hidden and the button could go away with nothing shown.
 * The shipped page is driven by its own button; the case says how the server answers each press.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

const record = (n) => ({ id: `c${n}`, kind: 'user-preference', status: 'resolved', learning: `Example ${n}`, occurrenceCount: 1, detectedAt: `2026-12-0${n}T10:00:00Z` });
const failed = { ok: false, status: 500, reason: 'the server answered 500', data: null };
const missing = { ok: false, status: 404, reason: 'the server answered 404', data: null };

/** The shipped page over a made-up ledger of one correction a page. */
async function open(pages) {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/settings/learned' });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => {};
  for (const [k, v] of Object.entries({ window: w, document: w.document, location: w.location, history: w.history, localStorage: w.localStorage, Node: w.Node, HTMLElement: w.HTMLElement, requestAnimationFrame: (f) => setTimeout(f, 0) })) vi.stubGlobal(k, v);
  vi.resetModules();
  const { renderLearned } = await import('../../dashboard/console/learned.js');
  const asked = [];
  let fails = false;
  const get = async (url) => {
    if (!url.startsWith('/corrections?')) return missing;
    const before = new URLSearchParams(url.split('?')[1]).get('before');
    if (before) asked.push(before);
    if (before && fails) return failed;
    const n = before ? Number(before.slice(5)) : 1;
    return { ok: true, status: 200, data: { records: [record(n)], nextBefore: n < pages ? `page-${n + 1}` : null, totalRecords: pages } };
  };
  const main = w.document.querySelector('main');
  await renderLearned(main, { get, post: vi.fn() });
  const button = () => main.querySelector('#sec-earlier [data-older]');
  return {
    asked,
    button,
    press: async (how = 'works') => {
      const pressed = button();
      fails = how === 'fails';
      pressed.click();
      // The page draws itself again after every answer, with a new button or without one.
      await vi.waitFor(() => expect(button()).not.toBe(pressed), { timeout: 5000, interval: 5 });
    },
    rows: () => [...main.querySelectorAll('#sec-earlier .row-title')].map((t) => t.textContent),
    text: () => main.querySelector('#sec-earlier').textContent,
  };
}

describe('older corrections after a failed load', () => {
  it('the last page: a good retry shows it, and the failure goes', async () => {
    const p = await open(2);
    await p.press('fails');
    expect(p.text()).toContain('Couldn’t load older corrections: the server answered 500.');
    expect(p.rows()).toHaveLength(1);
    await p.press();
    expect(p.asked).toEqual(['page-2', 'page-2']);
    expect(p.rows()).toHaveLength(2);
    expect(p.text()).not.toContain('Couldn’t load');
    expect(p.button()).toBeNull();
  });

  it('with another page behind it: the retry shows its own page and the next press the one after', async () => {
    const p = await open(3);
    await p.press('fails');
    await p.press();
    expect(p.rows()).toHaveLength(2);
    expect(p.text()).not.toContain('Couldn’t load');
    expect(p.text()).toContain('Showing the newest 2 of 3 recorded.');
    await p.press();
    expect(p.asked).toEqual(['page-2', 'page-2', 'page-3']);
    expect(p.rows()).toHaveLength(3);
    expect(p.button()).toBeNull();
  });

  it('several failures ask for the same page until it works, then go on once', async () => {
    const p = await open(3);
    for (let i = 0; i < 3; i += 1) {
      await p.press('fails');
      expect(p.rows()).toHaveLength(1);
      expect(p.text()).toContain('Couldn’t load older corrections');
    }
    await p.press();
    expect(p.rows()).toHaveLength(2);
    expect(p.text()).not.toContain('Couldn’t load');
    await p.press();
    expect(p.asked).toEqual(['page-2', 'page-2', 'page-2', 'page-2', 'page-3']);
    expect(p.rows()).toHaveLength(3);
  });

  it('a later page that fails keeps the earlier ones, and its retry adds to them', async () => {
    const p = await open(3);
    await p.press();
    await p.press('fails');
    expect(p.rows()).toHaveLength(2);
    expect(p.text()).toContain('Couldn’t load older corrections');
    await p.press();
    expect(p.asked).toEqual(['page-2', 'page-3', 'page-3']);
    expect(p.rows()).toHaveLength(3);
    expect(p.text()).not.toContain('Couldn’t load');
  });

  it('without a failure each press shows one more page', async () => {
    const p = await open(3);
    await p.press();
    expect(p.rows()).toHaveLength(2);
    await p.press();
    expect(p.rows()).toHaveLength(3);
    expect(p.asked).toEqual(['page-2', 'page-3']);
    expect(p.button()).toBeNull();
  });
});
