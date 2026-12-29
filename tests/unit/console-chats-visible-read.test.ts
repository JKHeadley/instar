// @ts-nocheck — browser-native modules; test the shipped interactive renderer.
/**
 * A message counts as read when it was on the screen, not when it arrived below it. The shipped page runs
 * with its own controls; only the signed device is a stand-in, so every read report is simulated.
 * The page also keeps a reader at the end when the line about the live session takes height from the messages.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
const ID = '11111111-1111-4111-8111-111111111111';
const ROW = 100, SCREEN = 300, LINE = 49;
let dom, page, focused, messages, marks, answer, showLine;
const text = (n) => ({ eventId: `e${n}`, messageId: `m${n}`, kind: 'message', role: 'agent', text: `Message ${n}`, at: new Date(Date.UTC(2026, 11, 25, 10, n)).toISOString() });
const good = { ok: true, status: 200, data: { results: [{ ok: true }] } };
const soon = (check) => vi.waitFor(check, { timeout: 10_000 });

async function open(count, startsFocused = true, link = '', visit = {}) {
  vi.resetModules();
  focused = startsFocused; marks = []; answer = () => good;
  messages = Array.from({ length: count }, (_, i) => visit.rows ? visit.rows[i] : text(i + 1));
  dom = new JSDOM('<!doctype html><body><main></main></body>', { url: `http://localhost/dashboard/console/#/work/chats?c=app%3A${ID}${link}`, pretendToBeVisual: true });
  for (const key of ['window', 'document', 'location', 'history', 'localStorage', 'sessionStorage']) vi.stubGlobal(key, dom.window[key]);
  dom.window.document.hasFocus = () => focused;
  // jsdom has no layout: every message is 100 high and the window onto them 300, or 251 beside the session line.
  let top = 0;
  const is = (x) => x.classList.contains('chat-messages');
  const screen = () => (document.querySelector('.chat-live-session')?.hidden === false ? SCREEN - LINE : SCREEN);
  const height = (x) => Math.max(SCREEN, x.querySelectorAll('[data-id]').length * ROW);
  Object.defineProperties(dom.window.HTMLElement.prototype, {
    clientHeight: { configurable: true, get() { return is(this) ? screen() : 0; } },
    scrollHeight: { configurable: true, get() { return is(this) ? height(this) : 0; } },
    scrollTop: { configurable: true, get() { return is(this) ? top : 0; }, set(value) { if (is(this)) top = Math.max(0, Math.min(value, height(this) - screen())); } },
  });
  vi.stubGlobal('navigator', { locks: { request: async () => undefined } });
  vi.stubGlobal('BroadcastChannel', class { postMessage() {} close() {} });
  vi.stubGlobal('requestAnimationFrame', (f) => setTimeout(f, 0));
  const sessions = new Promise((resolve) => { showLine = () => resolve({ ok: true, status: 200, json: async () => ({ sessions: [] }) }); });
  vi.stubGlobal('fetch', vi.fn(async (url) => (url === '/sessions?scope=pool' ? sessions : { ok: false, status: 404, json: async () => ({}) })));
  const device = { record: { machineId: 'm1', deviceId: 'fixture-device', status: 'active' }, clock: { skewMinutes: () => 0, now: () => Date.now() },
    status: async () => ({ ok: true, data: { machineId: 'm1' } }), load: async () => device.record,
    call: async (method, path, opts) => {
      if (path === '/mobile/conversations/read') { marks.push(opts.json.marks[0].id); return answer(); }
      if (path.startsWith('/mobile/conversations?')) return { ok: true, status: 200, data: { conversations: [{ id: ID, platform: 'app', title: 'Plans', ...(marks.length ? { unreadCount: 0 } : visit.row) }], nextCursor: null } };
      if (path.startsWith(`/mobile/chat/app/${ID}/messages`)) return { ok: true, status: 200, data: visit.earlier && path.includes('before=')
        ? { messages: visit.earlier, nextBefore: null }
        : { messages: [...messages], nextBefore: visit.earlier ? 'prev' : null, partial: visit.partial } };
      return { ok: false, status: 404, data: {} };
    } };
  const module = await import('../../dashboard/console/browser-device.js');
  vi.spyOn(module, 'createBrowserDevice').mockReturnValue(device);
  const { renderChats } = await import('../../dashboard/console/chats.js');
  page = renderChats(document.querySelector('main'), { get: async () => ({ ok: false, status: 404 }) });
  await soon(() => expect(document.querySelector(`[data-id="e${count}"]`)).toBeTruthy());
  const log = document.querySelector('.chat-messages');
  return { log, button: document.querySelector('.chat-new-messages'),
    scrollTo(value) { log.scrollTop = value; log.dispatchEvent(new dom.window.Event('scroll')); },
    focus() { window.dispatchEvent(new dom.window.Event('focus')); },
    async arrive() { messages.push(visit.next ?? text(messages.length + 1)); const id = `e${messages.length}`; this.focus(); await soon(() => expect(log.querySelector(`[data-id="${id}"]`)).toBeTruthy()); } };
}
afterEach(() => { page?.dispose(); dom?.window.close(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('A message below the screen is not read yet', () => {
  it('holds the report while the reader is above, also when the window gets the focus again, and sends it once at the end', async () => {
    const chat = await open(12);
    await soon(() => expect(marks).toEqual(['e12']));
    chat.scrollTo(100);
    await chat.arrive();
    expect(chat.button.hidden).toBe(false);
    chat.focus();
    chat.scrollTo(300);
    expect(marks).toEqual(['e12']);
    chat.scrollTo(1000);
    await soon(() => expect(marks).toEqual(['e12', 'e13']));
    expect(chat.button.hidden).toBe(true);
    chat.scrollTo(100); chat.scrollTo(1000);
    expect(marks).toEqual(['e12', 'e13']);
  });

  it('sends it when New messages is pressed from the keyboard, without any scroll event', async () => {
    const chat = await open(12);
    await soon(() => expect(marks).toEqual(['e12']));
    chat.scrollTo(100);
    await chat.arrive();
    expect(marks).toEqual(['e12']);
    chat.button.focus();
    chat.button.click(); // what Enter and Space do on a button
    await soon(() => expect(marks).toEqual(['e12', 'e13']));
    expect(document.activeElement).toBe(chat.log);
  });

  it('reports a message that comes into sight while an earlier report is still running', async () => {
    const chat = await open(12);
    await soon(() => expect(marks).toEqual(['e12']));
    let done; answer = () => new Promise((resolve) => { done = () => resolve(good); });
    await chat.arrive();
    await soon(() => expect(marks).toEqual(['e12', 'e13']));
    await chat.arrive();
    expect(marks).toEqual(['e12', 'e13']);
    answer = () => good; done();
    await soon(() => expect(marks).toEqual(['e12', 'e13', 'e14']));
  });

  it('a report that ends while the reader is above does not clear the arrival below', async () => {
    const chat = await open(12);
    await soon(() => expect(marks).toEqual(['e12']));
    let done; answer = () => new Promise((resolve) => { done = () => resolve(good); });
    await chat.arrive();
    await soon(() => expect(marks).toEqual(['e12', 'e13']));
    chat.scrollTo(100);
    await chat.arrive();
    answer = () => good; done();
    await new Promise((resolve) => setTimeout(resolve, 0));
    chat.focus();
    expect(chat.button.hidden).toBe(false);
    expect(marks).toEqual(['e12', 'e13']);
    chat.scrollTo(1100);
    await soon(() => expect(marks).toEqual(['e12', 'e13', 'e14']));
  });
});

describe('The line about the live session takes height from the messages', () => {
  const line = () => soon(() => expect(document.querySelector('.chat-live-session').hidden).toBe(false));

  it('a reader at the end stays at the end, and the next message is followed and read', async () => {
    const chat = await open(12);
    expect(chat.log.scrollTop).toBe(900);
    showLine(); await line();
    expect(chat.log.scrollTop).toBe(949);
    await chat.arrive();
    expect(chat.log.scrollTop).toBe(1049);
    expect(chat.button.hidden).toBe(true);
    await soon(() => expect(marks).toEqual(['e12', 'e13']));
  });

  it('a reader who moved up, or came for one message, keeps their place', async () => {
    const above = await open(12);
    above.scrollTo(400);
    showLine(); await line();
    expect(above.log.scrollTop).toBe(400);
    page.dispose(); dom.window.close();
    const linked = await open(12, true, '&m=e3');
    await soon(() => expect(document.querySelector('.chat-source-target').textContent).toContain('Original message'));
    linked.scrollTo(900);
    showLine(); await line();
    expect(linked.log.scrollTop).toBe(900);
  });
});

describe('What was on the screen is read as before', () => {
  it('a short conversation and a long one opened normally are read without touching anything', async () => {
    const short = await open(2);
    await soon(() => expect(marks).toEqual(['e2']));
    await short.arrive();
    await soon(() => expect(marks).toEqual(['e2', 'e3']));
    page.dispose(); dom.window.close();
    await open(12);
    await soon(() => expect(marks).toEqual(['e12']));
  });

  it('a window without the focus reports nothing until it gets the focus', async () => {
    const chat = await open(12);
    await soon(() => expect(marks).toEqual(['e12']));
    focused = false;
    await chat.arrive();
    expect(marks).toEqual(['e12']);
    focused = true; chat.focus();
    await soon(() => expect(marks).toEqual(['e12', 'e13']));
  });

  it('a conversation opened in the background that rests a little above its end is read when the window gets the focus', async () => {
    const chat = await open(12, false);
    chat.scrollTo(851);
    expect(chat.button.hidden).toBe(true);
    expect(marks).toEqual([]);
    focused = true; chat.focus();
    await soon(() => expect(marks).toEqual(['e12']));
  });

  it('a refused report is not sent again by scrolling', async () => {
    const chat = await open(12);
    await soon(() => expect(marks).toEqual(['e12']));
    chat.scrollTo(100);
    await chat.arrive();
    answer = () => ({ ok: false, status: 500, data: {} });
    chat.button.click();
    await soon(() => expect(marks.at(-1)).toBe('e13'));
    const sent = marks.length;
    for (let i = 0; i < 3; i++) { chat.scrollTo(100); chat.scrollTo(1000); }
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(marks).toHaveLength(sent);
  });
});

describe('The unread divider belongs to one visit', () => {
  const row = n => ({ eventId: 'e' + n, role: 'agent', at: new Date(1000 * n).toISOString() });
  const cursor = { unreadCount: 2, readUpTo: { atMs: 1000, id: 'e1' } };
  const first = () => document.querySelector('.chat-unread-divider')?.nextElementSibling?.dataset.id;

  it('keeps the opening boundary through a read report and arrival and starts a second window clean', async () => {
    const chat = await open(3, true, '', { rows: [row(1), row(2), row(3)], row: cursor, next: row(4) });
    await soon(() => expect(marks).toEqual(['e3']));
    expect(first()).toBe('e2');
    await chat.arrive();
    await soon(() => expect(marks).toEqual(['e3', 'e4']));
    expect(first()).toBe('e2');
    expect(document.querySelectorAll('.chat-unread-divider')).toHaveLength(1);
    page.dispose(); dom.window.close();
    await open(3, true, '', { rows: [row(1), row(2), row(3)], row: { unreadCount: 0 } });
    await soon(() => expect(marks).toEqual(['e3']));
    expect(first()).toBeUndefined();
  });

  it('waits for older history even after the report has cleared the badge', async () => {
    await open(3, true, '', { rows: [row(3), row(4), row(5)], row: { ...cursor, unreadCount: 4 }, earlier: [row(1), row(2)] });
    await soon(() => expect(marks).toEqual(['e5']));
    expect(first()).toBeUndefined();
    document.querySelector('.chat-earlier').click();
    await soon(() => expect(first()).toBe('e2'));
    expect(marks).toEqual(['e5']);
  });

  it('leaves a partial response unmarked even when its rows span the cursor', async () => {
    await open(3, true, '', { rows: [row(1), row(2), row(3)], row: cursor, partial: true });
    await soon(() => expect(marks).toEqual(['e3']));
    expect(first()).toBeUndefined();
  });
});
