/**
 * Costs page, "Idle for 30 min or more": the list is read when somebody opens it, once per
 * opening, and never with the page or its 30-second refresh. Runs the shipped console and
 * its own controls; the 30-second timer is caught and run by hand. All data is made up.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const IDLE = '/tokens/orphans?idleMs=1800000';
type Node = InstanceType<JSDOM['window']['HTMLElement']>;
type Reply = { status: number; body: unknown };
const rows = (n: number): Reply => ({ status: 200, body: { idleMs: 1800000, orphans: Array.from({ length: n }, (_, i) => ({ sessionId: `idle-${i}`, projectPath: `/projects/garden-${i}`, totalTokens: 1000 * (i + 1), eventCount: 1, firstTs: Date.now() - 9 * 3600000, lastTs: Date.now() - 3 * 3600000 })) } });
const answer = (r: Reply) => ({ ok: r.status === 200, status: r.status, json: async () => r.body });

let dom: JSDOM;
let asked: number;
let idle: () => Reply | Promise<Reply>;
let signedIn: boolean;
let refresh: () => unknown;

const wait = <T,>(fn: () => T) => vi.waitFor(fn, { timeout: 10_000, interval: 10 });
const list = () => dom.window.document.querySelector('#sec-idle-rows') as Node;
const head = () => list().querySelector('button.list-head') as Node;
const shown = () => [...list().querySelectorAll('button.row')].map((b) => b.querySelector('.row-title')!.textContent);
const page = () => wait(() => { expect(dom.window.document.querySelectorAll('.conv-line').length).toBeGreaterThan(0); expect(list()).not.toBeNull(); });
/** The page's own 30-second refresh, until the new drawing is there. */
async function refreshed() {
  const old = dom.window.document.querySelector('.costs-page');
  expect(await refresh()).toBe(true);
  expect(dom.window.document.querySelector('.costs-page')).not.toBe(old);
}
const later = () => { let give!: (r: Reply) => void; const reply = new Promise<Reply>((r) => { give = r; }); return { reply, give }; };

beforeEach(async () => {
  asked = 0; signedIn = true; idle = () => rows(2);
  dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/costs', pretendToBeVisual: true });
  dom.window.scrollTo = (() => {}) as typeof dom.window.scrollTo;
  for (const [k, value] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage,
    requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
    fetch: async (url: string) => {
      if (!signedIn) return answer({ status: 401, body: {} });
      if (url === IDLE) { asked++; return answer(await idle()); }
      if (url.startsWith('/tokens/summary')) return answer({ status: 200, body: { summary: { totalTokens: 5000, sessionsActive: 2, newestEventTs: Date.now() - 60000 } } });
      if (url === '/sessions') return answer({ status: 200, body: { sessions: [{ id: 'a', name: 'Garden plan', claudeSessionId: 'idle-0', status: 'running' }] } });
      if (url === '/health') return answer({ status: 200, body: { project: { name: 'demo' } } });
      return answer({ status: 404, body: {} });
    } })) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  dom.window.localStorage.setItem('instar_token', 'made-up');
  const real = globalThis.setInterval;
  vi.spyOn(globalThis, 'setInterval').mockImplementation(((fn: () => unknown, ms: number, ...rest: unknown[]) => {
    if (fn.name !== 'refreshNow') return (real as any)(fn, ms, ...rest);
    expect(ms).toBe(30000);
    refresh = fn;
    return (real as any)(() => {}, ms);
  }) as typeof setInterval);
  vi.resetModules();
  await import('../../dashboard/console/console.js');
});

afterEach(() => {
  vi.restoreAllMocks();
  dom.window.close();
});

describe('the idle list of the Costs page', () => {
  it('neither the page nor its refresh asks for the closed list, and no count is guessed', async () => {
    await page();
    expect(asked).toBe(0);
    await refreshed();
    expect(asked).toBe(0);
    expect(head().getAttribute('aria-expanded')).toBe('false');
    expect(list().textContent).toBe('Idle for 30 min or more›');
  });

  it('opening asks once, and a refresh keeps the open list and its time without asking again', async () => {
    await page();
    head().click();
    await wait(() => expect(shown()).toHaveLength(2));
    expect(asked).toBe(1);
    expect(list().querySelector('.list-count')!.textContent).toBe('2');
    const time = list().querySelector('.card-age')?.textContent;
    expect(time).toMatch(/^Read at \d/);
    for (let i = 0; i < 2; i++) {
      await refreshed();
      expect(head().getAttribute('aria-expanded')).toBe('true');
      expect(shown()).toHaveLength(2);
      expect(list().querySelector('.card-age')?.textContent).toBe(time);
    }
    expect(asked).toBe(1);
  });

  it('a refresh while the answer is still on its way waits for that same answer', async () => {
    const slow = later(); idle = () => slow.reply;
    await page();
    head().click();
    expect(list().textContent).toContain('Loading…');
    await refreshed();
    expect(head().getAttribute('aria-expanded')).toBe('true');
    expect(list().textContent).toContain('Loading…');
    slow.give(rows(2));
    await wait(() => expect(shown()).toHaveLength(2));
    expect(asked).toBe(1);
  });

  it('closing drops the answer, also across a refresh, and opening again reads anew', async () => {
    await page();
    head().click();
    await wait(() => expect(shown()).toHaveLength(2));
    head().click();
    expect(shown()).toHaveLength(0);
    await refreshed();
    expect(head().getAttribute('aria-expanded')).toBe('false');
    expect(asked).toBe(1);
    idle = () => rows(3);
    head().click();
    await wait(() => expect(shown()).toHaveLength(3));
    expect(asked).toBe(2);
  });

  it('a failure is said, is not asked again by a refresh, and Retry asks once more', async () => {
    idle = () => ({ status: 500, body: {} });
    await page();
    head().click();
    const retry = () => [...list().querySelectorAll('button')].find((b) => b.textContent === 'Retry') as Node | undefined;
    await wait(() => expect(retry()).toBeDefined());
    expect(list().textContent).toContain('Couldn’t count idle conversations');
    expect(asked).toBe(2); // the console itself tries a server error once more, for every page
    await refreshed();
    expect(retry()).toBeDefined();
    expect(asked).toBe(2);
    idle = () => rows(1);
    retry()!.click();
    await wait(() => expect(shown()).toHaveLength(1));
    expect(retry()).toBeUndefined();
    expect(asked).toBe(3);
  });

  it('an empty list says so and is not a failure', async () => {
    idle = () => rows(0);
    await page();
    head().click();
    await wait(() => expect(list().textContent).toContain('No conversation has been idle that long.'));
    expect(list().textContent).not.toContain('Retry');
    expect(list().querySelector('.list-count')!.textContent).toBe('0');
  });

  it('an open list shows five rows, then the rest, with names, and a row opens its details', async () => {
    idle = () => rows(7);
    await page();
    head().click();
    await wait(() => expect(shown()).toHaveLength(5));
    expect(shown()[0]).toBe('Garden plan');
    expect(shown()[1]).toContain('idle for 3 h');
    (list().querySelector('.show-more') as Node).click();
    expect(shown()).toHaveLength(7);
    (list().querySelector('button.row') as Node).click();
    await wait(() => expect(dom.window.document.querySelector('.sheet-title')!.textContent).toBe('Garden plan'));
  });

  it('a late answer to a closed list is ignored, and the next opening shows only its own', async () => {
    const first = later(); const second = later();
    idle = () => first.reply;
    await page();
    head().click();
    head().click();
    idle = () => second.reply;
    head().click();
    first.give(rows(1));
    second.give(rows(3));
    await wait(() => expect(shown()).toHaveLength(3));
    expect(asked).toBe(2);
  });

  it('leaving the page drops the list: coming back shows it closed and asks nothing', async () => {
    const slow = later(); idle = () => slow.reply;
    await page();
    head().click();
    dom.window.location.hash = '#/capacity';
    await wait(() => expect(list()).toBeNull());
    dom.window.location.hash = '#/capacity/costs';
    await page();
    slow.give(rows(2));
    await refreshed();
    expect(head().getAttribute('aria-expanded')).toBe('false');
    expect(shown()).toHaveLength(0);
    expect(asked).toBe(1);
  });

  it('signing out drops the list, and a late answer does not bring it back', async () => {
    const slow = later(); idle = () => slow.reply;
    await page();
    head().click();
    signedIn = false;
    await refresh();
    await wait(() => expect(dom.window.document.querySelector('.unlock-card')).not.toBeNull());
    slow.give(rows(2));
    await new Promise((r) => setTimeout(r, 0));
    expect(list()).toBeNull();
    expect(dom.window.document.body.textContent).not.toContain('Garden plan');
  });
});
