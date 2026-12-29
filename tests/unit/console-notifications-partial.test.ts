/**
 * Notifications page: the choices and the notices are two reads. What one of them
 * brought is shown even when the other failed, and nothing is claimed that was not read.
 * Runs the shipped page in jsdom; every answer is made up here.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Answer = { status?: number; body?: unknown; unreadable?: boolean };
type Node = { textContent: string | null; innerHTML: string; click(): void; querySelector(q: string): Node | null; querySelectorAll(q: string): Iterable<Node> & { length: number } };
type Call = { url: string; method: string };

let dom: JSDOM;
let main: Node;
let calls: Call[];
let choices: Answer;
let notices: Answer;
let machines: Answer;
let topics: Answer;
let marking: Promise<void> | null;
let render: (main: Node, ctx?: unknown, view?: unknown) => Promise<void>;

const CHOICES = { enabled: true, dryRun: false, categories: [{ id: 'garden', description: 'Garden updates', push: false }], jobs: [] };
const ITEM = { id: 'made-up-1', machineId: 'machine-a', category: 'garden', text: 'The seeds arrived.', count: 1, updatedAt: '2026-12-25T10:00:00.000Z' };
const FEED = { unread: 1, items: [ITEM], unavailable: [] };
const down = (error: string, status = 503): Answer => ({ status, body: { error } });

beforeEach(async () => {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/', pretendToBeVisual: true });
  for (const [k, v] of Object.entries({ window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage })) vi.stubGlobal(k, v);
  main = dom.window.document.querySelector('main') as unknown as Node;
  calls = []; choices = { body: CHOICES }; notices = { body: FEED }; machines = { status: 404, body: {} }; topics = { status: 404, body: {} }; marking = null;
  vi.stubGlobal('fetch', async (url: string, options: { method?: string } = {}) => {
    const method = options.method ?? 'GET';
    calls.push({ url, method });
    if (method === 'PATCH') await marking;
    const a: Answer = method !== 'GET' ? { body: { ok: true } } : url.includes('/selectivity') ? choices : url.includes('/quiet') ? notices : url === '/pool' ? machines : url.startsWith('/telegram/topics') ? topics : { status: 404, body: {} };
    const status = a.status ?? 200;
    return { ok: status === 200, status, json: async () => { if (a.unreadable) throw new SyntaxError('made up'); return a.body; } };
  });
  vi.resetModules();
  // @ts-expect-error — plain browser module
  ({ renderNotifications: render } = await import('../../dashboard/console/notifications.js'));
});
afterEach(() => { dom.window.close(); vi.unstubAllGlobals(); });

const text = () => main.textContent!;
const cards = () => main.querySelectorAll('article.need-card').length;
const pushSwitch = () => main.querySelector('[aria-label="Push garden updates"]');
const tiles = () => main.querySelector('.glance-root')?.textContent ?? '';
const button = (words: string) => [...main.querySelectorAll('button')].find((b) => b.textContent === words);
const reads = () => calls.filter((c) => c.method === 'GET' && c.url.includes('/quiet'));

describe('the Notifications page keeps the half that arrived', () => {
  it('shows a read-only notice without an acknowledgement button', async () => {
    notices = { body: { ...FEED, unread: 0, items: [{ ...ITEM, canMarkRead: false }] } };
    await render(main);
    expect(text()).toContain(ITEM.text);
    expect(text()).not.toContain('Mark read');
    expect(text()).toContain('Unread on another computer. Mark it as read there.');
    expect(text()).toContain('Nothing new here.');
    expect(text()).toContain('1 unread on another computer.');
    expect(text()).not.toContain('No unread reports');
    notices = { body: { ...FEED, unread: 0, items: [{ ...ITEM, canMarkRead: false, read: true }] } };
    await render(main, {}, { unread: false });
    expect(text()).toContain('Read on another computer.');
    expect(text()).not.toContain('Mark it as read there.');
  });

  it('both arrive: the page as before', async () => {
    await render(main);
    expect(cards()).toBe(1);
    expect(main.querySelector('article strong')!.textContent).toBe('Garden updates');
    expect(text()).toContain('1 unread notices');
    expect(tiles()).toContain('Unread notices');
    expect(tiles()).toContain('Push choices');
    expect(pushSwitch()).not.toBeNull();
    expect(text()).toContain('Quiet by Default is enforcing on this machine.');
    expect(text()).not.toContain('Couldn’t');
  });

  it('the choices fail: the notice is shown, and no choice or mode is guessed', async () => {
    choices = down('Notification status is not available right now');
    await render(main);
    expect(cards()).toBe(1);
    expect(main.querySelector('article strong')!.textContent).toBe('Automated notice');
    expect(text()).toContain('Couldn’t read your choices. Notification status is not available right now.');
    expect(text()).toContain('1 unread notices');
    expect(tiles()).not.toContain('Push choices');
    expect(pushSwitch()).toBeNull();
    expect(text()).not.toContain('Quiet by Default');
    expect(text()).not.toContain('Observation mode');
  });

  it('the notices fail: the choices are shown, and no number is claimed', async () => {
    notices = down('Made-up reason', 500);
    await render(main);
    expect(pushSwitch()).not.toBeNull();
    expect(text()).toContain('Couldn’t read the notices. Made-up reason.');
    expect(text()).not.toMatch(/\d+ unread/);
    expect(text()).not.toContain('No unread');
    expect(tiles()).not.toContain('Unread notices');
    expect(main.querySelector('[aria-label="Only unread notices"]')).not.toBeNull();
  });

  it('an answer without its list is not an empty list', async () => {
    notices = { body: { unread: 0 } };
    await render(main);
    expect(pushSwitch()).not.toBeNull();
    expect(text()).toContain('Couldn’t read the notices. The answer had no list.');
    expect(text()).not.toContain('No unread');
  });

  it('both fail for different reasons: both are said', async () => {
    choices = down('First reason'); notices = down('Second reason', 500);
    await render(main);
    expect(text()).toContain('Couldn’t read your choices. First reason.');
    expect(text()).toContain('Couldn’t read the notices. Second reason.');
  });

  it('both fail for one reason, as when notifications are switched off: that sentence alone', async () => {
    choices = notices = down('Notification feed is not available on this machine');
    await render(main);
    expect(main.querySelector('.notifications-page')!.textContent).toBe('Notification feed is not available on this machine');
  });

  it.each([
    ['401', { status: 401, body: { error: 'Made-up sign-in reason' } }, 'Made-up sign-in reason'],
    ['403', { status: 403, body: { error: 'Made-up sign-in reason' } }, 'Made-up sign-in reason'],
    ['401 that is not JSON', { status: 401, unreadable: true }, 'Notifications are unavailable. Try again.'],
  ] as const)('signed out on one read (%s): nothing of the other half is shown', async (_name, answer, words) => {
    choices = answer;
    await render(main);
    expect(main.querySelector('.notifications-page')!.textContent).toBe(words);
    choices = { body: CHOICES }; notices = answer;
    await render(main);
    expect(main.querySelector('.notifications-page')!.textContent).toBe(words);
  });

  it('Mark read works while the choices cannot be read', async () => {
    choices = down('Made-up reason');
    await render(main);
    notices = { body: { ...FEED, unread: 0, items: [] } };
    button('Mark read')!.click();
    await vi.waitFor(() => expect(text()).toContain('No unread notices from the machines that answered.'), { timeout: 10_000 });
    expect(calls.filter((c) => c.method === 'PATCH').map((c) => c.url)).toEqual(['/notifications/quiet/made-up-1?machineId=machine-a']);
  });

  it('Mark read that ends after the person moved on does not bring the old page back', async () => {
    choices = down('Made-up reason');
    let done!: () => void;
    marking = new Promise((r) => { done = r; });
    await render(main);
    button('Mark read')!.click();
    main.innerHTML = '<h1>Another page</h1>';
    const before = calls.length;
    done();
    await new Promise((r) => setTimeout(r, 0)); // every step after the answer has run: none of them waits for a timer
    expect(main.innerHTML).toBe('<h1>Another page</h1>');
    expect(calls).toHaveLength(before);
  });

  it('older notices that cannot be read: "Newest notices" leads back out', async () => {
    notices = { body: { ...FEED, hasMore: true, nextCursors: { 'machine-a': 'made-up-place' } } };
    await render(main);
    notices = down('Made-up reason', 400);
    button('Older notices')!.click();
    await vi.waitFor(() => expect(text()).toContain('Couldn’t read the notices. Made-up reason.'), { timeout: 10_000 });
    expect(reads().at(-1)!.url).toContain('cursors=');
    notices = { body: FEED };
    button('Newest notices')!.click();
    await vi.waitFor(() => expect(cards()).toBe(1), { timeout: 10_000 });
    expect(reads().at(-1)!.url).not.toContain('cursors=');
  });

  it('a computer that did not answer has a link that opens it, by name and never by id', async () => {
    notices = { body: { ...FEED, unavailable: ['m&1', 'm-2', 'm-3'] } };
    choices = { body: { ...CHOICES, jobsUnavailable: ['m&1'] } };
    machines = { body: { machines: [{ machineId: 'm&1', nickname: 'Attic' }, { machineId: 'm-2', nickname: 'm-2' }] } };
    await render(main);
    const links = () => [...main.querySelectorAll('a')].map((a) => [a.textContent, (a as unknown as { getAttribute(n: string): string }).getAttribute('href')]);
    expect(links()).toEqual([
      ['Open Attic', '#/capacity/machines?m=m%261'], ['Open the affected computer', '#/capacity/machines?m=m-2'], // beside the notices
      ['Open Attic', '#/capacity/machines?m=m%261'], // beside the push choices
    ]);
    expect(text()).not.toContain('m&1');
    expect(main.innerHTML).not.toContain('m-3'); // not on this reader's list: neither link nor name
  });

  it('the list of computers cannot be read: the warning leads to the page Machines and names nobody', async () => {
    notices = { body: { ...FEED, unavailable: ['m-2'] } };
    await render(main);
    expect(text()).toContain('Some machines did not answer. Their notices are unknown until they return.');
    expect([...main.querySelectorAll('a')].map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['See machines', '#/capacity/machines']]);
    expect(main.innerHTML).not.toContain('m-2');
  });

  it('a notice opens its conversation, but only one that this reader\'s own list shows', async () => {
    topics = { body: { topics: [{ topicId: 41, topicName: 'Garden plans' }, { topicId: 42, topicName: '42' }] } };
    notices = { body: { ...FEED, items: [41, 42, 43, undefined].map((topicId, i) => ({ ...ITEM, id: `made-up-${i}`, topicId })) } };
    await render(main);
    const links = () => [...main.querySelectorAll('article.need-card')].map((card) => [...card.querySelectorAll('a')]
      .map((a) => [a.textContent, (a as unknown as { getAttribute(n: string): string }).getAttribute('href')]));
    expect(links()).toEqual([
      [['Open “Garden plans”', '#/work/chats?c=telegram%3A41']], [['Open the conversation', '#/work/chats?c=telegram%3A42']], [], [],
    ]);
    topics = { status: 503, body: {} }; // the list was not read: no link is guessed
    await render(main);
    expect(links()).toEqual([[], [], [], []]);
  });

  it('every computer answered: no such link', async () => {
    await render(main);
    expect(main.querySelectorAll('a').length).toBe(0);
  });
});
