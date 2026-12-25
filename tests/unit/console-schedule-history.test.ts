/**
 * Schedule page, the sheet of one job: its strip shows runs and skips together, so its
 * heading says "Runs and skips". Runs the shipped page in jsdom. All data is made up.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Answer = { ok: true; data: unknown } | { ok: false; reason: string };
const ok = (data: unknown): Answer => ({ ok: true, data });
const minsAgo = (m: number) => new Date(Date.now() - m * 60000).toISOString();
const run = (m: number) => ({ runId: `r${m}`, slug: 'garden', startedAt: minsAgo(m), durationSeconds: 60, result: 'success', trigger: 'scheduled' });
const skip = (m: number) => ({ slug: 'garden', timestamp: minsAgo(m), reason: 'quota' });
const garden = {
  slug: 'garden', name: 'Garden plan', schedule: '0 */4 * * *', priority: 'medium', enabled: true, runsOnThisMachine: true, origin: 'user',
  execute: { type: 'skill', value: 'garden' }, state: { slug: 'garden', lastRun: minsAgo(60), lastResult: 'success', nextScheduled: minsAgo(-60), consecutiveFailures: 0 },
};

let dom: JSDOM;
let runs: Answer | Promise<Answer>;
let skips: Answer;

const wait = <T,>(fn: () => T) => vi.waitFor(fn, { timeout: 10_000, interval: 10 });
/** The history is the last block of the sheet. */
const block = () => [...dom.window.document.querySelectorAll('.sheet-block')].at(-1)!;
const heading = () => block().querySelector('h3')!.textContent;
const marks = () => [...block().querySelectorAll('.run-strip .run-mark')].map((b) => b.classList[1]);
const recorded = (r: unknown[], s: unknown[]) => { runs = ok({ runs: r, total: r.length }); skips = ok({ events: s }); };

async function openSheet() {
  const main = dom.window.document.querySelector('main')!;
  const get = async (path: string): Promise<Answer> => {
    if (path === '/jobs') return ok({ jobs: [garden], queue: [] });
    if (path.startsWith('/jobs/garden/history')) return runs;
    if (path.startsWith('/skip-ledger')) return skips;
    return { ok: false, reason: 'not part of this test' };
  };
  const { renderSchedule } = await import('../../dashboard/console/schedule.js');
  await renderSchedule(main, { get, timers: { every: () => {}, after: () => {} } });
  await wait(() => expect(dom.window.document.querySelector('.sheet-block')).not.toBeNull());
}
const read = () => wait(() => expect(block().textContent).not.toContain('Loading…'));

beforeEach(() => {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/schedule?job=garden', pretendToBeVisual: true });
  dom.window.scrollTo = (() => {}) as typeof dom.window.scrollTo;
  for (const [k, value] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage, requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0) })) {
    Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  }
  vi.resetModules();
});

afterEach(() => { dom.window.close(); });

describe('the history of a job on the Schedule page', () => {
  it('only skips: the heading does not call them runs', async () => {
    recorded([], [skip(10), skip(20), skip(30)]);
    await openSheet(); await read();
    expect(marks()).toEqual(['skipped', 'skipped', 'skipped']);
    expect(heading()).toBe('Runs and skips');
  });

  it('runs and skips together', async () => {
    recorded([run(15), run(45)], [skip(30)]);
    await openSheet(); await read();
    expect(marks()).toEqual(['success', 'skipped', 'success']);
    expect(heading()).toBe('Runs and skips');
  });

  it('only runs, and a single one', async () => {
    recorded([run(15)], []);
    await openSheet(); await read();
    expect(marks()).toEqual(['success']);
    expect(heading()).toBe('Runs and skips');
  });

  it('nothing recorded: no number is claimed', async () => {
    recorded([], []);
    await openSheet(); await read();
    expect(block().textContent).toBe('Runs and skipsNo runs recorded yet.');
  });

  it('a history that cannot be read: the reason stands under the same heading', async () => {
    recorded([], []); runs = { ok: false, reason: 'the server answered 500' };
    await openSheet(); await read();
    expect(block().textContent).toContain("Couldn't read its run history: the server answered 500.");
    expect(heading()).toBe('Runs and skips');
  });

  it('while it loads the heading already is the final one', async () => {
    recorded([], []);
    let give!: (a: Answer) => void;
    runs = new Promise<Answer>((r) => { give = r; });
    await openSheet();
    expect(block().textContent).toBe('Runs and skipsLoading…');
    give(ok({ runs: [run(5)], total: 1 }));
    await read();
    expect(heading()).toBe('Runs and skips');
  });

  it('more than the strip holds: Show all names the count, and the heading fits the opened list too', async () => {
    recorded([run(1), run(2)], Array.from({ length: 23 }, (_, i) => skip(10 + i)));
    await openSheet(); await read();
    expect(marks()).toHaveLength(20);
    const show = block().querySelector('.show-more') as InstanceType<typeof dom.window.HTMLElement>;
    expect(show.textContent).toBe('Show all 25');
    show.click();
    expect(show.getAttribute('aria-expanded')).toBe('true');
    expect(block().querySelectorAll('.run-row')).toHaveLength(25);
    expect(heading()).toBe('Runs and skips');
  });

  it('each mark still says what happened when it is tapped, newest first', async () => {
    recorded([run(15)], [skip(30)]);
    await openSheet(); await read();
    const said = [...block().querySelectorAll('.run-strip .run-mark')].map((b) => { (b as InstanceType<typeof dom.window.HTMLElement>).click(); return block().querySelector('.mark-detail')!.textContent; });
    expect(said[0]).toContain('succeeded · 1 min');
    expect(said[1]).toContain('skipped (usage limit)');
  });
});
