// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * Plans page: a state chosen as a filter keeps a button only while a plan is in it. When the last such plan moved on,
 * the choice used to stay without a button: the headline counted plans, the list under it said there were none.
 * The shipped page is read again and again, as its refresh does; every read is awaited to its end.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const load = () => import('../../dashboard/console/plans.js');
beforeAll(async () => { await load(); }, 60_000);

let dom: JSDOM;
afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

const DAY = 86400000;
const plan = (name, status, days = 0) => ({ id: name.toLowerCase(), title: `Example plan ${name}`, kind: 'task', status, updatedAt: new Date(Date.now() - days * DAY).toISOString() });
const failed = { ok: false, reason: 'the server answered 500' };

async function open(...items) {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/plans' });
  const w = dom.window;
  w.scrollTo = () => {};
  for (const [k, v] of Object.entries({ window: w, document: w.document, location: w.location, history: w.history, requestAnimationFrame: (f) => setTimeout(f, 0) })) vi.stubGlobal(k, v);
  vi.resetModules(); // the choice lives in the module, as it does for one visit
  const { renderPlans } = await load();
  const main = w.document.querySelector('main');
  const names = (id) => [...main.querySelectorAll(`#sec-${id} .row-title`)].map((r) => r.textContent.replace('Example plan ', '')).sort();
  const page = {
    /** The page's own reading: the plans, and any other read that should answer differently. */
    read: async (plans, other = {}) => {
      const table = { '/initiatives': { ok: true, data: { items: plans } }, '/initiatives/digest': { ok: true, data: { items: [] } }, '/projects': { ok: true, data: { items: [] } },
        '/blockers?view=worked&limit=500': { ok: true, data: { entries: [] } }, '/autonomous/throughput-floor': { ok: true, data: { runs: [] } }, ...other };
      await renderPlans(main, { get: async (path) => table[path] || failed, post: async () => failed });
    },
    tap: (key) => main.querySelector(`[data-focus-key="chip:${key}"]`).click(),
    pressed: () => [...main.querySelectorAll('.fchip[aria-pressed="true"]')].map((c) => c.getAttribute('data-focus-key')),
    buttons: () => [...main.querySelectorAll('.fchip')].map((c) => c.getAttribute('data-focus-key')),
    names, text: () => main.textContent,
  };
  await page.read(items);
  return page;
}

describe('Plans: a chosen state that is gone', () => {
  it('the paused plan resumes: it is listed, and nothing is filtered any more', async () => {
    const p = await open(plan('A', 'paused'));
    p.tap('status:paused');
    expect(p.pressed()).toEqual(['chip:status:paused']);
    await p.read([plan('A', 'active')]);
    expect(p.names('inFlight')).toEqual(['A']);
    expect(p.buttons()).toEqual([]);
    expect(p.text()).toContain('1 plan in flight.');
    expect(p.text()).not.toContain('No plan in flight is paused.');
  });

  it('Finished: the archived plan leaves the list, and the completed one is shown again', async () => {
    const p = await open(plan('A', 'completed'), plan('B', 'archived'));
    p.tap('done:archived');
    expect(p.names('finished')).toEqual(['B']);
    await p.read([plan('A', 'completed')]);
    expect(p.names('finished')).toEqual(['A']);
    expect(p.pressed()).toEqual([]);
    expect(p.text()).not.toContain('Nothing archived.');
  });

  it('Idle and Older come back too, also while another state still has its button', async () => {
    const p = await open(plan('A', 'paused'), plan('B', 'halted'), plan('C', 'active', 10), plan('D', 'active', 20));
    p.tap('status:paused');
    expect([p.names('inFlight'), p.names('idle'), p.names('older')]).toEqual([['A'], [], []]);
    await p.read([plan('A', 'active'), plan('B', 'halted'), plan('C', 'active', 10), plan('D', 'active', 20)]);
    expect([p.names('inFlight'), p.names('idle'), p.names('older')]).toEqual([['A', 'B'], ['C'], ['D']]);
    expect([p.buttons(), p.pressed()]).toEqual([['chip:status:halted'], []]);
  });

  it('one choice goes and the other, whose button is there, stays', async () => {
    const p = await open(plan('A', 'paused'), plan('B', 'completed'), plan('C', 'archived'));
    p.tap('status:paused');
    p.tap('done:archived');
    await p.read([plan('A', 'active'), plan('B', 'completed'), plan('C', 'archived')]);
    expect(p.names('inFlight')).toEqual(['A']);
    expect(p.names('finished')).toEqual(['C']);
    expect(p.pressed()).toEqual(['chip:done:archived']);
  });

  it('it does not come back by itself when another plan pauses later', async () => {
    const p = await open(plan('A', 'paused'), plan('B', 'active'));
    p.tap('status:paused');
    await p.read([plan('A', 'active'), plan('B', 'active')]);
    await p.read([plan('A', 'active'), plan('B', 'paused')]);
    expect(p.names('inFlight')).toEqual(['A', 'B']);
    expect([p.buttons(), p.pressed()]).toEqual([['chip:status:paused'], []]);
  });

  it('it goes as well when only the reads beside the plan list fail', async () => {
    const p = await open(plan('A', 'paused'));
    p.tap('status:paused');
    await p.read([plan('A', 'active')], { '/initiatives/digest': failed, '/projects': failed, '/blockers?view=worked&limit=500': failed });
    expect(p.names('inFlight')).toEqual(['A']);
  });
});

describe('Plans: a chosen state that is still there, but has no button', () => {
  it('the only paused plan now waits for the person: it stands under Needs you, and the other plans are listed', async () => {
    const p = await open(plan('A', 'paused'), plan('B', 'active'));
    p.tap('status:paused');
    await p.read([{ ...plan('A', 'paused'), needsUser: true }, plan('B', 'active')]);
    expect(p.names('needsYou')).toEqual(['A']);
    expect(p.buttons()).toEqual([]);
    expect(p.names('inFlight')).toEqual(['B']);
  });
});

describe('Plans: a choice that stays', () => {
  const two = () => [plan('A', 'paused'), plan('B', 'active')];

  it('its button is there: kept over every refresh, until it is tapped again', async () => {
    const p = await open(...two());
    p.tap('status:paused');
    await p.read(two());
    await p.read([...two(), plan('C', 'paused')]);
    expect(p.names('inFlight')).toEqual(['A', 'C']);
    expect(p.pressed()).toEqual(['chip:status:paused']);
    p.tap('status:paused');
    expect(p.names('inFlight')).toEqual(['A', 'B', 'C']);
  });

  it.each([['fails', failed], ['answers without records', { ok: true, data: {} }]])('the plan list %s: the choice is there again with the next good answer', async (_name, answer) => {
    const p = await open(...two());
    p.tap('status:paused');
    await p.read([], { '/initiatives': answer });
    expect(p.names('inFlight')).toEqual([]);
    await p.read(two());
    expect(p.names('inFlight')).toEqual(['A']);
    expect(p.pressed()).toEqual(['chip:status:paused']);
  });

  it('only the reads beside the plan list fail', async () => {
    const p = await open(...two());
    p.tap('status:paused');
    await p.read(two(), { '/initiatives/digest': failed, '/projects': failed, '/blockers?view=worked&limit=500': failed });
    expect(p.names('inFlight')).toEqual(['A']);
    expect(p.pressed()).toEqual(['chip:status:paused']);
  });
});
