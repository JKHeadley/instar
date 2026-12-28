/**
 * Notifications page: a tap on a tile says something true and leads to its section.
 * Runs the shipped page in jsdom; every answer is made up here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Answer = { status?: number; body: unknown };
type Node = { textContent: string | null; hidden: boolean; click(): void; checked: boolean; dispatchEvent(e: unknown): boolean; querySelector(q: string): Node | null; querySelectorAll(q: string): Iterable<Node> & { length: number } };

let dom: JSDOM;
let main: Node;
let calls: string[];
let scrolled: string[];
let choices: Answer;
let notices: Answer;
let render: (main: Node) => Promise<void>;

const CHOICES = { enabled: true, dryRun: false, categories: [{ id: 'garden', description: 'Garden updates', push: true }], jobs: [] };
const FEED = { unread: 1, items: [{ id: 'made-up-1', machineId: 'machine-a', category: 'garden', text: 'The seeds arrived.', count: 1, updatedAt: '2026-12-25T10:00:00.000Z' }], unavailable: [] };
const SWITCHES = 'Use the switches to choose which reports you want pushed to you.';

beforeEach(async () => {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/', pretendToBeVisual: true });
  for (const [k, v] of Object.entries({ window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage })) vi.stubGlobal(k, v);
  main = dom.window.document.querySelector('main') as unknown as Node;
  calls = []; scrolled = []; choices = { body: CHOICES }; notices = { body: FEED };
  Object.assign(dom.window.Element.prototype, { scrollIntoView(this: Node) { scrolled.push(this.querySelector('h2')!.textContent!); } });
  vi.stubGlobal('fetch', async (url: string, options: { method?: string } = {}) => {
    if (url.startsWith('/notifications/')) calls.push(`${options.method ?? 'GET'} ${url}`);
    const a: Answer = url.includes('/selectivity') ? choices : url.includes('/quiet') ? notices : { status: 404, body: {} };
    return { ok: (a.status ?? 200) === 200, status: a.status ?? 200, json: async () => a.body };
  });
  vi.resetModules();
  // @ts-expect-error — plain browser module
  ({ renderNotifications: render } = await import('../../dashboard/console/notifications.js'));
});
afterEach(() => { dom.window.close(); vi.unstubAllGlobals(); });

const tile = (key: string) => main.querySelector(`[data-glance-tile="${key}"]`);
const opened = () => main.querySelector('.glance-drilldown')!;
const said = () => [...opened().querySelectorAll('.glance-drill-body > *')].map((n) => n.textContent);

describe('the tiles of the Notifications page', () => {
  it('unread notices: the number for all machines, and the page moves to the notices', async () => {
    await render(main);
    tile('notices')!.click();
    expect(said()).toEqual(['1 unread notice across the machines that answered.']);
    expect(scrolled).toEqual(['1 unread notices']);
  });

  it('more unread notices than this page shows: no word about where they stand', async () => {
    notices = { body: { ...FEED, unread: 3, hasMore: true, nextCursors: { 'machine-a': 'made-up' } } };
    await render(main);
    tile('notices')!.click();
    expect(said()).toEqual(['3 unread notices across the machines that answered.']);
  });

  it('no unread notice, and a machine did not answer: both are said', async () => {
    notices = { body: { unread: 0, items: [], unavailable: ['machine-b'] } };
    await render(main);
    tile('notices')!.click();
    expect(said()).toEqual(['No unread notices from the machines that answered.', 'Some machines did not answer. Their notices are unknown until they return.', 'See machines']);
  });

  it('push choices: leads to the switches, with no second copy of them and nothing read again', async () => {
    await render(main);
    const before = [...calls];
    tile('preferences')!.click();
    expect(said()).toEqual([SWITCHES]);
    expect(scrolled).toEqual(['Choose what reaches you']);
    expect(opened().querySelectorAll('input')).toHaveLength(0);
    expect(opened().querySelectorAll('button')).toHaveLength(1); // Back
    expect(calls).toEqual(before);
  });

  it('a switch that is changed but not saved: nothing is claimed about it', async () => {
    await render(main);
    const choice = main.querySelector('[aria-label="Push garden updates"]')!;
    choice.checked = false;
    choice.dispatchEvent(new dom.window.Event('change')); // the PIN is asked for now
    tile('preferences')!.click();
    expect(said()).toEqual([SWITCHES]);
    expect(calls.filter((c) => !c.startsWith('GET'))).toEqual([]);
  });

  it('no switches, and a machine whose jobs are missing: both are said', async () => {
    choices = { body: { ...CHOICES, categories: [], jobsUnavailable: ['machine-b'] } };
    await render(main);
    tile('preferences')!.click();
    expect(said()).toEqual(['No push choices are listed here.', 'Some machines did not answer. Their jobs are not listed until they return.', 'See machines']);
  });

  it.each([['notices', 'preferences', '1 unread notice across the machines that answered.'], ['preferences', 'notices', SWITCHES]])('only the %s were read: that tile alone, and it speaks', async (there, missing, words) => {
    if (missing === 'notices') notices = { status: 503, body: { error: 'made up' } }; else choices = { status: 503, body: { error: 'made up' } };
    await render(main);
    expect(tile(missing)).toBeNull();
    tile(there)!.click();
    expect(said()).toEqual([words]);
  });

  it('"Back" and a second tap close it', async () => {
    await render(main);
    tile('notices')!.click();
    expect(opened().hidden).toBe(false);
    opened().querySelector('.glance-drill-back')!.click();
    expect(opened().hidden).toBe(true);
    tile('preferences')!.click();
    tile('preferences')!.click();
    expect(opened().hidden).toBe(true);
  });
});
