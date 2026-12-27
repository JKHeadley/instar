/**
 * The standalone maturation page shares its sign-in with the console. One refused read must not end it for every open
 * page; only the server's word that the key is no longer accepted does, and only for the sign-in that was refused.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const KEY = 'instar_token';
const FENCE = 'instar_console_logout_fence';
const ENDED = 'Your sign-in has ended. Unlock to continue.';

type Answer = () => Response | Promise<Response>;
const answer = (status: number, body: unknown = {}): Response => new Response(JSON.stringify(body), { status });

describe('maturation page: when a sign-in ends', () => {
  let dom: JSDOM;
  let board: Answer;
  let sessions: Answer;
  let timers: Set<number>;

  /** Lets the page finish what it started: its reads are answered at once, so a few turns are enough. */
  const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
  const locked = (): boolean => dom.window.document.querySelector('.pin-input') !== null;
  const words = (): string => dom.window.document.body.textContent ?? '';
  const stored = (name: string): string | null => dom.window.localStorage.getItem(name);

  async function open(first: Answer): Promise<void> {
    board = first;
    vi.resetModules();
    await import('../../dashboard/maturation/app.js');
    await settle();
  }

  async function unlock(): Promise<void> {
    const { document, Event } = dom.window;
    (document.querySelector('.pin-input') as HTMLInputElement).value = '1234';
    document.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    await settle();
  }

  beforeEach(() => {
    dom = new JSDOM('<!doctype html><body></body>', { url: 'http://localhost/dashboard/maturation/' });
    dom.window.localStorage.setItem(KEY, 'key-a');
    dom.window.localStorage.setItem(FENCE, 'first');
    timers = new Set();
    sessions = () => answer(200, []);
    let next = 0;
    for (const name of ['document', 'localStorage', 'sessionStorage', 'location', 'history', 'Node', 'HTMLElement'] as const) {
      vi.stubGlobal(name, dom.window[name]);
    }
    vi.stubGlobal('window', dom.window);
    vi.stubGlobal('setInterval', () => { timers.add(++next); return next; });
    vi.stubGlobal('clearInterval', (id: number) => { timers.delete(id); });
    vi.stubGlobal('fetch', async (path: string) => {
      if (path === '/sessions') return sessions();
      if (path === '/dashboard/unlock') return answer(200, { token: 'key-a' }); // the same key as before, as the server gives it
      return board();
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    dom.window.close();
  });

  it('keeps the page and the shared sign-in when one read is refused, and says so', async () => {
    await open(() => answer(403, { error: 'not-available-to-this-session' }));
    expect(locked()).toBe(false);
    expect(words()).toContain('the server answered 403');
    expect(stored(KEY)).toBe('key-a');
    expect(stored(FENCE)).toBe('first'); // an open console watches these two
  });

  it('keeps them too when the refusal cannot be read', async () => {
    await open(() => new Response('no', { status: 403 }));
    expect(locked()).toBe(false);
    expect(stored(KEY)).toBe('key-a');
  });

  it.each([[401, { error: 'made up' }], [403, { error: 'Invalid auth token' }]])('ends the sign-in on %i when the key is no longer accepted, and says why', async (status, body) => {
    await open(() => answer(status, body));
    expect(locked()).toBe(true);
    expect(words()).toContain(ENDED);
    expect(stored(KEY)).toBeNull();
    expect(stored(FENCE)).not.toBe('first');
    expect(timers.size).toBe(0);
  });

  it('does not end a new sign-in on a late answer to the earlier one', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    let reads = 0;
    await open(() => (++reads === 1 ? answer(401) : held.then(() => answer(401))));
    expect(locked()).toBe(true);
    board = () => answer(503);
    await unlock();
    expect(locked()).toBe(false);
    release();
    await settle();
    expect(locked()).toBe(false);
    expect(stored(KEY)).toBe('key-a');
  });

  it('locks only itself when another page has signed in again meanwhile', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    await open(() => held.then(() => answer(401)));
    dom.window.localStorage.setItem(FENCE, 'second');
    release();
    await settle();
    expect(locked()).toBe(true);
    expect(stored(KEY)).toBe('key-a');
    expect(stored(FENCE)).toBe('second');
  });

  it('does not take over a sign-in made elsewhere while it was still checking its own', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    sessions = () => held.then(() => answer(200, []));
    await open(() => answer(401));
    dom.window.localStorage.setItem(FENCE, 'second'); // signed out and in again in another page, with the same key
    release();
    await settle();
    expect(locked()).toBe(true);
    expect(stored(KEY)).toBe('key-a');
    expect(stored(FENCE)).toBe('second');
  });

  it('has one refresh timer however often it was unlocked', async () => {
    await open(() => answer(401));
    await unlock();
    board = () => answer(503);
    await unlock();
    expect(locked()).toBe(false);
    expect(timers.size).toBe(1);
  });
});
