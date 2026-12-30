// @ts-nocheck — browser-native modules; test the shipped interactive renderer.
/**
 * A message counts as read when it was on the screen, not when it arrived below it. The shipped page runs
 * with its own controls; only the signed device is a stand-in, so every read report is simulated.
 * The page also keeps a reader at the end when the line about the live session takes height from the messages.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
const ID = '11111111-1111-4111-8111-111111111111';
const ROW = 100, SCREEN = 300, LINE = 49, PICTURE = 240;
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
  // The button for earlier messages stands above the list and takes its height away while it shows.
  const above = () => (document.querySelector('button.chat-earlier')?.hidden === false ? visit.button ?? 0 : 0);
  const height = (x) => Math.max(SCREEN, x.querySelectorAll('[data-id]').length * ROW + x.querySelectorAll('.chat-img').length * PICTURE);
  Object.defineProperties(dom.window.HTMLElement.prototype, {
    getBoundingClientRect: { configurable: true, value() {
      const node = this.classList.contains('chat-unread-divider') ? this.nextElementSibling : this;
      const index = [...document.querySelectorAll('.chat-messages [data-id]')].indexOf(node);
      return { top: is(this) ? above() : index < 0 ? 0 : above() + index * ROW - top };
    } },
    clientHeight: { configurable: true, get() { return is(this) ? screen() - above() : 0; } },
    scrollHeight: { configurable: true, get() { return is(this) ? height(this) : 0; } },
    scrollTop: { configurable: true, get() { return is(this) ? top : 0; }, set(value) { if (is(this)) top = Math.max(0, Math.min(value, height(this) - screen() + above())); } },
  });
  vi.stubGlobal('navigator', { locks: { request: async () => undefined } });
  vi.stubGlobal('BroadcastChannel', class { postMessage() {} close() {} });
  vi.stubGlobal('requestAnimationFrame', (f) => setTimeout(f, 0));
  const sessions = new Promise((resolve) => { showLine = () => resolve({ ok: true, status: 200, json: async () => ({ sessions: [] }) }); });
  vi.stubGlobal('fetch', vi.fn(async (url) => (url === '/sessions?scope=pool' ? sessions : { ok: false, status: 404, json: async () => ({}) })));
  const device = { record: { machineId: 'm1', deviceId: 'fixture-device', status: 'active' }, clock: { skewMinutes: () => 0, now: () => Date.now() },
    status: async () => ({ ok: true, data: { machineId: 'm1' } }), load: async () => device.record, signedFetch: async () => visit.picture,
    call: async (method, path, opts) => {
      if (path === '/mobile/conversations/read') { marks.push(opts.json.marks[0].id); return answer(); }
      if (path.startsWith('/mobile/conversations?')) return { ok: true, status: 200, data: { conversations: [{ id: ID, platform: 'app', title: 'Plans', ...(marks.length ? { unreadCount: 0 } : visit.row) }], nextCursor: null } };
      if (visit.everyComputer && path.includes(`/${ID}/messages`) && path.includes('scope=pool')) return visit.everyComputer;
      if (visit.ownStatus && path.includes(`/${ID}/messages`)) return { ok: false, status: visit.ownStatus, data: {} };
      if (path.includes('before=') && visit.pages) {
        const part = visit.pages.shift();
        return { ok: true, status: 200, data: { ...part, nextBefore: visit.pages.length ? 'page' + visit.pages.length : null } };
      }
      if (path.includes('before=') && visit.failEarlier) {
        visit.attempts = (visit.attempts || 0) + 1;
        return { ok: false, status: 503 };
      }
      if (path.startsWith(`/mobile/chat/app/${ID}/messages`)) return { ok: true, status: 200, data: visit.earlier && path.includes('before=')
        ? { messages: visit.earlier, nextBefore: null, partial: visit.earlierPartial }
        : { messages: [...messages], nextBefore: visit.earlier ? 'prev' : null, partial: visit.partial } };
      return { ok: false, status: 404, data: {} };
    } };
  const module = await import('../../dashboard/console/browser-device.js');
  vi.spyOn(module, 'createBrowserDevice').mockReturnValue(device);
  const { renderChats } = await import('../../dashboard/console/chats.js');
  page = renderChats(document.querySelector('main'), { get: async () => ({ ok: false, status: 404 }) });
  await soon(() => expect(count ? document.querySelector(`[data-id="${messages.at(-1).eventId}"]`) : document.querySelector('.chat-history-state')).toBeTruthy());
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
    expect(chat.button.textContent).toBe('New messages (1)');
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

  it('skips older pages when caught up and reports the next visible arrival', async () => {
    const visit = { rows: [1, 2, 3, 4, 5].map(row), next: row(6), earlier: [row(0)], failEarlier: true,
      attempts: 0, row: { unreadCount: 0, readUpTo: { atMs: 5000, id: 'e5' } } };
    const chat = await open(5, true, '', visit);
    expect(document.querySelector('button.chat-earlier').hidden).toBe(false);
    expect(visit.attempts).toBe(0);
    await chat.arrive();
    await soon(() => expect(marks).toContain('e6'));
    expect(visit.attempts).toBe(0);
    expect(first()).toBeUndefined();
  });

  it('opens at the first unread across pages and holds the report until the end is visible', async () => {
    const chat = await open(3, true, '', { rows: [row(3), row(4), row(5)], row: { ...cursor, unreadCount: 4 }, earlier: [row(1), row(2)] });
    await soon(() => expect(first()).toBe('e2'));
    expect(chat.log.scrollTop).toBe(ROW);
    expect(chat.button.hidden).toBe(false);
    expect(chat.button.textContent).toBe('New messages (4)');
    expect(marks).toEqual([]);
    chat.button.click();
    await soon(() => expect(marks).toEqual(['e5']));
    expect(first()).toBe('e2');
  });

  it('marks a deliberate jump past five earlier pages as read unless a computer still owes history', async () => {
    for (const partial of [false, true]) {
      const pages = [6, 5, 4, 3, 2, 1].map(n => ({ messages: [row(n)], partial: partial && n === 2 }));
      const chat = await open(4, true, '', { rows: [7, 8, 9, 10].map(row), earlier: true, pages,
        row: { ...cursor, unreadCount: 9 } });
      await soon(() => expect(chat.log.querySelector('[data-id="e2"]')).toBeTruthy());
      expect(pages).toHaveLength(1);
      expect(marks).toEqual([]);
      chat.scrollTo(100);
      page.applyHistory(page.view, { messages: [row(11)] });
      expect(chat.button.hidden).toBe(false);
      expect(marks).toEqual([]);
      chat.button.click();
      await Promise.resolve();
      expect(marks).toEqual(partial ? [] : ['e11']);
      if (!partial) { page.dispose(); dom.window.close(); }
    }
  });

  it('counts arrivals above the end without losing the unread lower bound or moving the reader', async () => {
    const chat = await open(8, true, '', { rows: Array.from({ length: 8 }, (_, i) => row(i + 1)),
      row: { ...cursor, unreadMore: true }, next: row(9) });
    expect(chat.log.scrollTop).toBe(ROW);
    await chat.arrive();
    expect(chat.button.textContent).toBe('New messages (3+)');
    expect(chat.log.scrollTop).toBe(ROW);
    expect(marks).toEqual([]);
    chat.scrollTo(600);
    await soon(() => expect(marks).toEqual(['e9']));
  });

  it('prepends older messages on upward scroll and keeps the visible row in place', async () => {
    const chat = await open(5, true, '', { rows: [3, 4, 5, 6, 7].map(row), earlier: [row(1), row(2)] });
    await soon(() => expect(marks).toEqual(['e7']));
    chat.scrollTo(35);
    await soon(() => expect(chat.log.querySelector('[data-id="e1"]')).toBeTruthy());
    expect(chat.log.scrollTop).toBe(235);
    expect(marks).toEqual(['e7']);
  });

  it('keeps the visible message in place when the button for earlier messages goes away', async () => {
    const chat = await open(5, true, '', { rows: [3, 4, 5, 6, 7].map(row), earlier: [row(1), row(2)], button: 40 });
    await soon(() => expect(marks).toEqual(['e7']));
    chat.scrollTo(35);
    const seen = chat.log.querySelector('[data-id="e3"]').getBoundingClientRect().top;
    await soon(() => expect(chat.log.querySelector('[data-id="e1"]')).toBeTruthy());
    expect(document.querySelector('button.chat-earlier').hidden).toBe(true);
    expect(chat.log.querySelector('[data-id="e3"]').getBoundingClientRect().top).toBe(seen);
  });

  it('honors a linked message over the unread position without clearing unseen messages', async () => {
    const chat = await open(8, true, '&m=e4', { rows: Array.from({ length: 8 }, (_, i) => row(i + 1)), row: cursor });
    await soon(() => expect(chat.log.querySelector('.chat-flash')?.dataset.id).toBe('e4'));
    expect(chat.log.scrollTop).not.toBe(ROW);
    expect(marks).toEqual([]);
  });

  it('reports the end reached after following a link with older unread pages still available', async () => {
    const chat = await open(6, true, '&m=e7', { rows: [5, 6, 7, 8, 9, 10].map(row),
      earlier: [1, 2, 3, 4].map(row), row: { ...cursor, unreadCount: 9 } });
    await soon(() => expect(chat.log.querySelector('.chat-flash')?.dataset.id).toBe('e7'));
    expect(marks).toEqual([]);
    chat.scrollTo(100);
    expect(marks).toEqual([]);
    chat.scrollTo(300);
    expect(marks).toEqual(['e10']);
    expect(document.querySelector('button.chat-earlier').hidden).toBe(false);
  });

  it('leaves the earlier button available after an unsuccessful automatic read', async () => {
    const visit = { rows: [3, 4, 5, 6, 7].map(row), earlier: [row(1), row(2)], failEarlier: true, row: cursor };
    const chat = await open(5, true, '', visit);
    await soon(() => expect(visit.attempts).toBe(1));
    expect(marks).toEqual([]);
    expect(first()).toBeUndefined();
    visit.failEarlier = false;
    chat.scrollTo(120);
    document.querySelector('button.chat-earlier').click();
    await soon(() => expect(first()).toBe('e2'));
    expect(chat.log.scrollTop).toBe(320);
    expect(marks).toEqual([]);
  });

  it('holds a partial opening across focus until a complete reply supplies the missing message', async () => {
    const visit = { rows: [row(1), row(3)], row: cursor, partial: true };
    const chat = await open(2, true, '', visit);
    expect(first()).toBeUndefined();
    await page.maybeMarkRead(page.view);
    expect(marks).toEqual([]);
    messages.splice(1, 0, row(2));
    visit.partial = false;
    chat.focus();
    await soon(() => expect(first()).toBe('e2'));
    expect(marks).toEqual(['e3']);
  });

  it('holds a partial last page even without a continuation or another scheduled read', async () => {
    await open(3, true, '', { rows: [3, 4, 5].map(row), row: cursor, earlier: [row(1)], earlierPartial: true });
    await soon(() => expect(document.querySelector('[data-id="e1"]')).toBeTruthy());
    expect(first()).toBeUndefined();
    await page.maybeMarkRead(page.view);
    expect(marks).toEqual([]);
    await page.joinLate(page.view, { messages: [1, 2, 3, 4, 5].map(row) });
    await soon(() => expect(marks).toEqual(['e5']));
    expect(first()).toBe('e2');
  });
});

describe('A chat opened for the first time shows its own computer\'s messages while the others are still asked', () => {
  const later = () => { let give; const everyComputer = new Promise((resolve) => { give = (rows, ok = true, nextBefore = null) => resolve(ok ? { ok, status: 200, data: { messages: rows, nextBefore } } : { ok, status: 503, data: {} }); }); return { everyComputer, give }; };
  const ids = () => [...document.querySelectorAll('.chat-messages [data-id]')].map((x) => x.dataset.id);

  it('joins the other computers\' messages in their order, and counts nothing as read before that', async () => {
    const { everyComputer, give } = later();
    const own = [text(1), { ...text(3), eventId: 'e2', messageId: 'm2' }, { ...text(5), eventId: 'e3', messageId: 'm3' }];
    const chat = await open(3, true, '', { rows: own, everyComputer });
    expect(ids()).toEqual(['e1', 'e2', 'e3']);
    chat.focus();
    expect(marks).toEqual([]);
    const reading = document.querySelector('.chat-history-state');
    expect(reading.hidden).toBe(false);
    expect(reading.textContent).toContain('Loading messages');
    give([...own.slice(0, 2), { ...text(4), eventId: 'other', messageId: 'other' }, own[2]]);
    await soon(() => expect(ids()).toEqual(['e1', 'e2', 'other', 'e3']));
    await soon(() => expect(marks).toEqual(['e3']));
    expect(reading.hidden).toBe(true);
  });

  it('puts a newer message of another computer at the end and stays there', async () => {
    const { everyComputer, give } = later();
    const chat = await open(12, true, '', { everyComputer });
    give([...messages, { ...text(13), eventId: 'newer', messageId: 'newer' }]);
    await soon(() => expect(marks).toEqual(['newer']));
    expect(ids().at(-1)).toBe('newer');
    expect(chat.log.scrollTop).toBe(1000);
  });

  it('keeps a reader at the end when the button for earlier messages takes height from the list', async () => {
    const { everyComputer, give } = later();
    const chat = await open(12, true, '', { everyComputer, button: 40 });
    give([...messages, { ...text(13), eventId: 'newer', messageId: 'newer' }], true, 'prev');
    await soon(() => expect(marks).toEqual(['newer']));
    expect(document.querySelector('button.chat-earlier').hidden).toBe(false);
    expect(chat.log.scrollTop).toBe(1040);
    expect(chat.button.hidden).toBe(true);
  });

  it('waits for the whole answer when its own computer refuses or fails', async () => {
    const { everyComputer, give } = later();
    await open(0, true, '', { everyComputer, ownStatus: 403 });
    await soon(() => expect(document.querySelector('.chat-history-state').textContent).toContain('Loading messages'));
    expect(ids()).toEqual([]);
    give([text(1)]);
    await soon(() => expect(ids()).toEqual(['e1']));
  });

  it('keeps loading when its own computer has none, and keeps the messages when the others fail', async () => {
    const empty = later();
    await open(0, true, '', { everyComputer: empty.everyComputer });
    await soon(() => expect(document.querySelector('.chat-history-state').textContent).toContain('Loading messages'));
    empty.give([text(1)]);
    await soon(() => expect(ids()).toEqual(['e1']));
    page.dispose(); dom.window.close();
    const failing = later();
    await open(2, true, '', { everyComputer: failing.everyComputer });
    failing.give([], false);
    await soon(() => expect(document.querySelector('.chat-history-state').textContent).toContain('Messages already loaded are still shown'));
    expect(ids()).toEqual(['e1', 'e2']);
  });

  it('counts a message that joins below a reader who scrolled up, and reports it only at the end', async () => {
    const { everyComputer, give } = later();
    const chat = await open(12, true, '', { everyComputer });
    chat.scrollTo(100);
    give([...messages, { ...text(13), eventId: 'below', messageId: 'below' }]);
    await soon(() => expect(chat.button.hidden).toBe(false));
    expect(chat.button.textContent).toBe('New messages (1)');
    expect(chat.log.scrollTop).toBe(100);
    expect(marks).toEqual([]);
    chat.scrollTo(1000);
    await soon(() => expect(marks).toEqual(['below']));
  });

  it('opens at the first unread message once every computer has answered', async () => {
    const { everyComputer, give } = later();
    const own = [1, 2, 4, 5, 6, 7, 8].map((n) => text(n));
    const chat = await open(7, true, '', { rows: own, everyComputer, button: 40, row: { unreadCount: 6, readUpTo: { atMs: Date.parse(text(2).at), id: 'e2' } } });
    expect(document.querySelector('.chat-unread-divider')).toBeNull();
    give([1, 2, 3, 4, 5, 6, 7, 8].map((n) => text(n)), true, 'prev');
    await soon(() => expect(document.querySelector('.chat-unread-divider')?.nextElementSibling?.dataset.id).toBe('e3'));
    await soon(() => expect(chat.log.scrollTop).toBe(200));
    expect(chat.button.textContent).toBe('New messages (6)');
    expect(marks).toEqual([]);
  });
});

describe('A picture that loads later', () => {
  const opened = async () => {
    let load; const picture = new Promise((resolve) => { load = () => resolve({ ok: true, status: 200, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(1) }); });
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/harbour');
    const rows = Array.from({ length: 12 }, (_, i) => text(i + 1));
    rows[11] = { ...rows[11], attachments: [{ sha256: 'b'.repeat(64), filename: 'harbour.png', size: 9000, mediaType: 'image/png', kind: 'photo' }] };
    const chat = await open(12, true, '', { rows, picture });
    expect(chat.log.scrollTop).toBe(900);
    return { chat, load };
  };

  it('keeps the newest message in view for a reader at the end', async () => {
    const { chat, load } = await opened();
    load();
    await soon(() => expect(document.querySelector('.chat-img')).toBeTruthy());
    await soon(() => expect(chat.log.scrollTop).toBe(900 + PICTURE));
  });

  it('leaves a reader who scrolled up where they are', async () => {
    const { chat, load } = await opened();
    chat.scrollTo(100);
    load();
    await soon(() => expect(document.querySelector('.chat-img')).toBeTruthy());
    expect(chat.log.scrollTop).toBe(100);
  });
});
