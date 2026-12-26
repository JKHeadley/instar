// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * Schedule page: an origin chosen as a filter ("Your jobs", "Instar defaults") keeps a button only while a job of it is
 * in the list. When the last one left, the choice stayed without a button: "No job matches." although other jobs were
 * there. The shipped page is read again and again, as its refresh does.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const load = () => import('../../dashboard/console/schedule.js');
beforeAll(async () => { await load(); }, 60_000);

let dom: JSDOM;
afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

const job = (origin, name, over = {}) => ({ slug: name.toLowerCase(), name, enabled: false, origin, ...over });
const mine = job('user', 'Mine');
const base = [job('instar', 'Beta'), job('instar', 'Alpha')];
const failed = { ok: false, reason: 'the server answered 500' };

async function open(jobs) {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/schedule' });
  const w = dom.window;
  w.scrollTo = () => {};
  for (const [k, v] of Object.entries({ window: w, document: w.document, location: w.location, history: w.history, localStorage: w.localStorage, EventSource: undefined, requestAnimationFrame: (f) => setTimeout(f, 0) })) vi.stubGlobal(k, v);
  vi.resetModules(); // the choice lives in the module, as it does for one visit
  const { renderSchedule } = await load();
  const main = w.document.querySelector('main');
  const every = () => main.querySelector('#sec-everything');
  const page = {
    /** `far` are jobs of another machine; `other` answers a read differently. */
    read: async (list, far = [], other = {}) => {
      const table = { '/jobs': { ok: true, data: { jobs: list } }, '/jobs?scope=pool': { ok: true, data: { jobs: [...list, ...far.map((j) => ({ ...j, remote: true, machineId: 'm_b' }))], pool: { peersQueried: 1 } } }, '/pool': { ok: true, data: { machines: [] } }, ...other };
      await renderSchedule(main, { get: async (path) => table[path] || failed });
    },
    tap: (key) => main.querySelector(`[data-focus-key="chip:${key}"]`).click(),
    type: (text) => { const q = main.querySelector('.search-input'); q.value = text; q.dispatchEvent(new w.Event('input')); },
    rows: () => [...every().querySelectorAll('.row-title')].map((r) => r.textContent),
    pressed: () => [...every().querySelectorAll('.fchip[aria-pressed="true"]')].map((c) => c.getAttribute('data-focus-key')),
    search: () => main.querySelector('.search-input').value,
    text: () => main.textContent,
  };
  await page.read(jobs);
  return page;
}
const DEFAULT_SORT = 'chip:sort:status';

describe('Schedule: a chosen origin that is gone', () => {
  it('the last of "Your jobs" is gone: the other jobs are listed, and nothing is chosen any more', async () => {
    const p = await open([mine, ...base]);
    p.tap('origin:user');
    expect([p.rows(), p.pressed()]).toEqual([['Mine'], ['chip:origin:user', DEFAULT_SORT]]);
    await p.read(base);
    expect([p.rows().sort(), p.pressed()]).toEqual([['Alpha', 'Beta'], [DEFAULT_SORT]]);
    expect(p.text()).not.toContain('No job matches.');
  });

  it('the last of "Instar defaults" is gone', async () => {
    const p = await open([mine, base[0]]);
    p.tap('origin:instar');
    expect(p.rows()).toEqual(['Beta']);
    await p.read([mine]);
    expect([p.rows(), p.pressed()]).toEqual([['Mine'], [DEFAULT_SORT]]);
  });

  it('the job is still there, but failing: it stands under "Needs a look", and the other jobs are listed', async () => {
    const p = await open([mine, ...base]);
    p.tap('origin:user');
    await p.read([{ ...mine, enabled: true, state: { slug: 'mine', lastRun: new Date().toISOString(), lastResult: 'failure', consecutiveFailures: 2 } }, ...base]);
    expect(dom.window.document.querySelector('#sec-needs').textContent).toContain('Mine');
    expect([p.rows().sort(), p.pressed()]).toEqual([['Alpha', 'Beta'], [DEFAULT_SORT]]);
  });

  it('it does not come back by itself when a job of that origin is there again', async () => {
    const p = await open([mine, ...base]);
    p.tap('origin:user');
    await p.read(base);
    await p.read([mine, ...base]);
    expect([p.rows().sort(), p.pressed()]).toEqual([['Alpha', 'Beta', 'Mine'], [DEFAULT_SORT]]);
  });

  it('the search text and the order stay', async () => {
    const p = await open([job('user', 'Beta of mine'), ...base, job('instar', 'Zeta')]);
    p.tap('sort:name');
    p.type('eta');
    p.tap('origin:user');
    expect(p.rows()).toEqual(['Beta of mine']);
    await p.read([job('instar', 'Zeta'), ...base]);
    expect([p.rows(), p.search(), p.pressed()]).toEqual([['Beta', 'Zeta'], 'eta', ['chip:sort:name']]);
  });

  it('its only job is on another machine, and the other machines can’t be read: the jobs of this machine are listed', async () => {
    const p = await open(base);
    await p.read(base, [mine]);
    p.tap('origin:user');
    expect(p.rows()).toEqual(['Mine']);
    await p.read(base, [], { '/jobs?scope=pool': failed });
    expect([p.rows().sort(), p.pressed()]).toEqual([['Alpha', 'Beta'], [DEFAULT_SORT]]);
  });
});

describe('Schedule: what stays', () => {
  it('an origin that is still there stays chosen', async () => {
    const p = await open([mine, ...base]);
    p.tap('origin:user');
    await p.read([mine, ...base]);
    expect([p.rows(), p.pressed()]).toEqual([['Mine'], ['chip:origin:user', DEFAULT_SORT]]);
  });

  it('the job list can’t be read: the choice is there again with the next good answer', async () => {
    const p = await open([mine, ...base]);
    p.tap('origin:user');
    await p.read([], [], { '/jobs': failed });
    expect(p.text()).toContain("Couldn't read scheduled work");
    await p.read([mine, ...base]);
    expect([p.rows(), p.pressed()]).toEqual([['Mine'], ['chip:origin:user', DEFAULT_SORT]]);
  });

  it('a search without a match stays, and says so', async () => {
    const p = await open([mine, ...base]);
    p.type('nothing like this');
    await p.read([mine, ...base]);
    expect([p.rows(), p.search()]).toEqual([[], 'nothing like this']);
    expect(p.text()).toContain('No job matches.');
  });
});
