/**
 * Console "Messages to you" (docs/specs/console-features/people-settings.md): the newest
 * messages lead, what waits is one quiet line at the end, a failed status never reads as zero held, the PIN unlock uses the
 * operator-session adapter (kept in page memory, PIN itself not kept), and the
 * footer settings save with their revision.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { buildMessagesPage, displayModel, messageRows, waitingLine } from '../../dashboard/console/messages-model.js';

const NOW = Date.parse('2026-10-25T23:30:00Z');
const ok = (data: unknown) => ({ ok: true, data });
const status = (over: Record<string, unknown> = {}) => ({ held: [], heldForward: { count: 0, expiredUnreported: 0 }, expiredHolds: { totalSinceBoot: 0 }, activation: { complete: true, observations: [] }, metrics: { counts: {} }, ...over });

/** One record as `GET /telegram/origins` lists it: who wrote what kind of thing, never the text. */
const record = (n: number, over: Record<string, unknown> = {}, state: string | null = 'accepted', at = NOW - n * 60_000) => ({
  record: { originId: `origin-${n}`, createdAt: at, envelopeJson: JSON.stringify({ operationKind: 'sendMessage', producerKind: 'session', originMachineName: 'Garden Mac', harnessName: 'Claude Code',
    model: { value: 'claude-opus-5-6' }, destination: { chatId: '-100123', topicId: '101' }, ...over }) },
  operation: state ? { state } : null,
});
const mostlyEdits = () => Array.from({ length: 60 }, (_, n) => record(n, n % 5 ? { operationKind: 'editMessageText' } : {}));

describe('messages page model', () => {
  it('a failed status is not "nothing waits"; the quick count from /health is kept', () => {
    const p = buildMessagesPage({ ok: false, reason: 'locked', needsUnlock: true }, ok({ telegramOrigin: { heldForward: { count: 2 } } }));
    expect(p).toMatchObject({ ok: false, needsUnlock: true, waiting: '2 messages are still waiting to be sent from this computer.' });
    expect(buildMessagesPage(ok({}), null).ok).toBe(false);
  });
  it('waiting and not sent in time are two things, and with neither there is no line', () => {
    expect(buildMessagesPage(ok(status()), null).waiting).toBeNull();
    expect(buildMessagesPage(ok(status({ held: [{ operationId: 'a' }], expiredHolds: { totalSinceBoot: 2 } })), null).waiting)
      .toBe('1 message is still waiting to be sent from this computer. 2 messages were not sent in time.');
    // The two counters can hold the same message.
    expect(buildMessagesPage(ok(status({ heldForward: { count: 0, expiredUnreported: 1 }, expiredHolds: { totalSinceBoot: 2 } })), null).waiting).toBe('At least 2 messages were not sent in time.');
    expect(waitingLine(200)).toBe('At least 200 messages are still waiting to be sent from this computer.');
    expect(buildMessagesPage(ok(status({ heldForward: { count: 0, expiredUnreported: 1 } })), null).waiting).toBe('1 message was not sent in time.');
    for (const bad of [undefined, -1, 'x', 1.5]) expect(waitingLine(bad, [bad])).toBeNull();
  });
  it('a row says where, who and when; a word on the state only when it did not simply arrive', () => {
    const rows = messageRows([record(1), record(2, {}, 'held'), record(3, { producerKind: 'server-automation', harnessName: null, model: { value: null }, destination: { topicId: '777' } }, 'outcome-unknown')], NOW, { 101: 'Example garden' });
    expect(rows.map((r: { main: string; sub: string; end: string; href: string }) => [r.main, r.sub, r.end, r.href])).toEqual([
      ['Example garden', 'Garden Mac · Claude Code · Opus 5.6', '1 min ago', '#/work/chats?c=telegram%3A101'],
      ['Example garden', 'still waiting · Garden Mac · Claude Code · Opus 5.6', '2 min ago', '#/work/chats?c=telegram%3A101'],
      ['Conversation name unavailable', 'arrival not confirmed · Automatic · Garden Mac', '3 min ago', '#/work/chats?c=telegram%3A777'],
    ]);
  });
  it('edits, reactions, "is typing", what was ended on purpose and unreadable records are no messages', () => {
    const kinds = ['editMessageText', 'setMessageReaction', 'sendChatAction', 'createForumTopic'];
    expect(messageRows([...kinds.map((operationKind, n) => record(n, { operationKind })), record(8, {}, 'suppressed'), record(9, {}, 'superseded'), { record: { envelopeJson: 'x' } }], NOW)).toEqual([]);
    expect(messageRows([record(1, { operationKind: 'sendPhoto' }), record(2, { operationKind: 'sendDocument', destination: {} }), record(3, { destination: { chatId: '4200' } })], NOW).map((r: { main: string; href: string | null }) => [r.main, r.href]))
      .toEqual([['Conversation name unavailable', '#/work/chats?c=telegram%3A101'], ['Main chat', null], ['Private chat', null]]);
  });
  it('a record without an ending never looks as if it had arrived', () => {
    const subs = messageRows([record(1, { originMachineId: 'here', executionOwnerMachineId: 'there' }, null), record(2, { originMachineId: 'here', executionOwnerMachineId: 'here' }, null)], NOW).map((r: { state: string }) => r.state);
    expect(subs).toEqual(['handed to another computer', 'arrival not confirmed']);
  });
  it('recording that is not fully set up says so', () => {
    const p = buildMessagesPage(ok(status({ activation: { complete: false, observations: [{ obligation: 'tool-guards', subject: 'x', state: 'unknown' }] } })), null);
    expect(p.recording).toBe('not fully set up');
    expect(p.notReady[0].main).toBe('tool guards');
  });
  it('display settings', () => {
    expect(displayModel(ok({ defaults: { enabled: true }, revision: 'r1', topics: [{ id: '1', name: 'A' }] })).ok).toBe(true);
    expect(displayModel(ok({ defaults: { enabled: true } })).ok).toBe(false);
  });
});

describe('messages page in a DOM', () => {
  let dom: JSDOM;
  afterEach(() => { dom?.window.close(); vi.unstubAllGlobals(); });
  /** The shipped page over a stand-in list of records, newest first, served in pages like the route does. */
  async function open(records: unknown[], { locked = false, held = [] as unknown[], failAfter = Infinity, refuse = 503, slow = {} as Record<number, Promise<void>> } = {}) {
    dom = new JSDOM('<main></main>', { url: 'http://localhost/dashboard/console/' });
    const { window } = dom;
    vi.resetModules();
    for (const [k, v] of Object.entries({ window, location: window.location, Node: window.Node, HTMLElement: window.HTMLElement, requestAnimationFrame: (f: () => void) => setTimeout(f, 0), document: window.document, localStorage: window.localStorage })) vi.stubGlobal(k, v);
    const asked: URL[] = [];
    vi.stubGlobal('fetch', async (path: string) => {
      const u = new URL(path, 'http://localhost');
      const reply = (code: number, body: unknown) => ({ ok: code < 400, status: code, json: async () => body });
      if (locked) return reply(403, {});
      if (u.pathname !== '/telegram/origins') return reply(200, status({ held }));
      asked.push(u);
      await slow[asked.length];
      if (asked.length > failAfter) return reply(refuse, { error: 'origin-audit-unavailable' });
      const from = Number(u.searchParams.get('cursor') || 0), to = from + Number(u.searchParams.get('limit'));
      return reply(200, { records: records.slice(from, to), cursor: to < records.length ? String(to) : null });
    });
    const { renderMessages } = await import('../../dashboard/console/messages.js');
    const main = window.document.querySelector('main')!;
    const ctx = { get: async () => ok({ telegramOrigin: { heldForward: { count: 1 } } }) };
    await renderMessages(main, ctx);
    return { main, asked, again: () => renderMessages(main, ctx), rows: () => [...main.querySelectorAll('#sec-recent .row')] as HTMLElement[],
      more: () => main.querySelector('#sec-recent > .show-more') as HTMLButtonElement | null, settle: () => new Promise((r) => setTimeout(r, 20)) };
  }

  it('starts with the ten newest messages; what waits is one line at the very end and nothing about delivery stands above', async () => {
    const p = await open(Array.from({ length: 30 }, (_, n) => record(n)), { held: [{ operationId: 'a', topicId: 101, hold_reason: 'lease-not-held' }] });
    expect(p.main.querySelector('h1')?.textContent).toBe('Messages to you');
    expect(p.rows()).toHaveLength(10);
    expect(p.asked[0].searchParams.get('order')).toBe('newest');
    expect(p.main.querySelector('#sec-held')).toBeNull();
    expect(p.main.textContent).not.toMatch(/Delivery|delayed|restore/);
    const page = p.main.querySelector('.msg-page')!;
    expect(page.lastElementChild!.textContent).toBe('1 message is still waiting to be sent from this computer.');
    const order = ['Newest messages', 'Open the message log', 'Who-wrote-this footer', 'still waiting to be sent'].map((w) => page.textContent!.indexOf(w));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
    expect(page.textContent).toContain('These are the messages recorded on this computer.');
  });
  it('"Show 10 more" goes on behind them, stays after the regular refresh and ends with the last message', async () => {
    const p = await open(Array.from({ length: 24 }, (_, n) => record(n)));
    p.more()!.click(); await p.settle();
    expect(p.rows()).toHaveLength(20);
    await p.again();
    expect(p.rows()).toHaveLength(20);
    p.more()!.click(); await p.settle();
    expect(p.rows()).toHaveLength(24);
    expect(p.more()).toBeNull();
  });
  it('ten messages also when most records are none, and a row opens its conversation', async () => {
    const p = await open(mostlyEdits());
    expect(p.rows()).toHaveLength(10);
    expect(p.asked.length).toBeGreaterThan(1);
    p.rows()[0].click();
    expect(dom.window.location.hash).toBe('#/work/chats?c=telegram%3A101');
  });
  it('a list that cannot be read says so', async () => {
    const p = await open([record(1)], { failAfter: 0 });
    expect(p.main.textContent).toContain('The messages could not be read right now.');
    expect(p.main.textContent).not.toContain('origin-audit');
  });
  it('an unlock that runs out between the two reads brings the unlock button back at once', async () => {
    const p = await open([record(1)], { failAfter: 0, refuse: 403 });
    expect(p.main.querySelector('.need-title')!.textContent).toBe('Your message records are locked');
  });
  it('messages behind a long stretch of other records are reached tap by tap, and until then the page does not say there are none', async () => {
    const p = await open([...Array.from({ length: 900 }, (_, n) => record(n, { operationKind: 'editMessageText' })), record(901)]);
    expect(p.rows()).toHaveLength(0);
    expect(p.main.textContent).toContain('The newest records hold no message.');
    expect(p.main.textContent).not.toContain('No message is recorded');
    p.more()!.click(); await p.settle();
    expect(p.rows()).toHaveLength(1);
    expect(p.more()).toBeNull();
  });
  it('an older read that ends last does not take the added messages away', async () => {
    let free = () => {};
    const slow = { 2: new Promise<void>((r) => { free = r; }) };
    const p = await open(Array.from({ length: 30 }, (_, n) => record(n)), { slow });
    const regular = p.again();
    await p.settle();
    p.more()!.click(); await p.settle();
    expect(p.rows()).toHaveLength(20);
    free(); await regular;
    expect(p.rows()).toHaveLength(20);
  });
  it('a list that breaks off keeps what it has and says so', async () => {
    const p = await open(mostlyEdits(), { failAfter: 1 });
    expect(p.rows()).toHaveLength(4);
    expect(p.main.textContent).toContain('Older messages could not be read right now.');
  });
  it('locked: the unlock first, then the log, the count without any detail last, and the list is not asked for', async () => {
    const p = await open([record(1)], { locked: true });
    expect(p.asked).toHaveLength(0);
    expect(p.main.querySelector('#sec-recent')).toBeNull();
    const page = p.main.querySelector('.msg-page')!;
    expect(page.querySelector('.need-title')!.textContent).toBe('Your message records are locked');
    expect(page.querySelector('a[href="/dashboard/legacy?tab=origins"]')!.textContent).toContain('Open the message log');
    expect(page.lastElementChild!.textContent).toBe('1 message is still waiting to be sent from this computer.');
  });
  it('asks for the PIN once, unlocks with the operator session, then shows and saves settings', async () => {
    let session = '';
    const posts: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
    dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/#/people/messages' });
    const g = globalThis as Record<string, unknown>;
    Object.assign(g, { window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    dom.window.localStorage.setItem('instar_token', 't');
    g.fetch = async (url: string, opts: { method?: string; body?: string; headers?: Record<string, string> } = {}) => {
      const h = opts.headers || {};
      const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
      if (url === '/dashboard/unlock') { session = 'S1'; return json(200, { token: 't', operatorSessionToken: 'S1', operatorSessionExpiresAt: new Date(Date.now() + 600_000).toISOString() }); }
      if (url === '/sessions') return json(200, { sessions: [] });
      if (url === '/health') return json(200, { project: { name: 'echo' }, telegramOrigin: { heldForward: { count: 0 } } });
      const authed = h['X-Instar-Operator-Session'] === session && session;
      if (url === '/telegram/origins/status') return authed ? json(200, status()) : json(403, { error: 'operator session required' });
      if (url === '/telegram/origin-display' && opts.method === 'POST') { posts.push({ url, body: opts.body || '', headers: h }); return json(200, { ok: true }); }
      if (url === '/telegram/origin-display') return authed ? json(200, { defaults: { enabled: true, machine: true, harness: true, model: true }, revision: 'r1', topics: [] }) : json(403, {});
      return json(404, {});
    };
    vi.resetModules();
    await import('../../dashboard/console/console.js');
    const tick = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 15)); };
    await tick(15);
    const doc = dom.window.document;
    expect(doc.querySelector('.need-title')!.textContent).toBe('Your message records are locked');
    (doc.querySelector('.need-card button') as HTMLButtonElement).click();
    await tick(3);
    (doc.querySelector('.pin-input') as HTMLInputElement).value = '123456';
    (doc.querySelector('.pin-form') as HTMLFormElement).dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
    await tick(15);
    expect(doc.querySelector('.page-title')!.textContent).toBe('Messages to you');
    ([...doc.querySelectorAll('.acct-row')].find((b) => b.textContent!.includes('footer')) as HTMLButtonElement).click();
    await tick(2);
    (doc.querySelector('#od-model') as HTMLInputElement).checked = false;
    ([...doc.querySelectorAll('.sheet button')].find((b) => b.textContent === 'Save') as HTMLButtonElement).click();
    await tick(5);
    expect(posts).toHaveLength(1);
    expect(JSON.parse(posts[0].body)).toEqual({ display: { enabled: true, machine: true, harness: true, model: false }, revision: 'r1' });
    expect(posts[0].headers['X-Instar-Operator-Session']).toBe('S1');
  });
  it('never shows a PIN box this connection would refuse: it offers the secure address instead', async () => {
    let unlockPosts = 0;
    dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://100.101.95.10:4040/dashboard/console/#/people/messages' });
    const g = globalThis as Record<string, unknown>;
    Object.assign(g, { window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, requestAnimationFrame: (f: () => void) => setTimeout(f, 0) });
    dom.window.localStorage.setItem('instar_token', 't');
    g.fetch = async (url: string) => {
      const json = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
      if (url === '/dashboard/unlock-check') return json(200, { accepted: false, reason: 'Your PIN can only be typed over a secure connection, and this address is not one.', secureUrl: 'https://mama-pc.example.ts.net' });
      if (url === '/dashboard/unlock') { unlockPosts++; return json(403, { error: 'refused' }); }
      if (url === '/sessions') return json(200, { sessions: [] });
      if (url === '/health') return json(200, { project: { name: 'echo' }, telegramOrigin: { heldForward: { count: 0 } } });
      if (url === '/telegram/origins/status') return json(403, { error: 'operator session required' });
      return json(404, {});
    };
    vi.resetModules();
    await import('../../dashboard/console/console.js');
    const tick = async (n = 10) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 15)); };
    await tick(15);
    const doc = dom.window.document;
    (doc.querySelector('.need-card button') as HTMLButtonElement).click();
    await tick(5);
    expect(doc.querySelector('.pin-input')).toBeNull();
    const link = doc.querySelector('.sheet a.btn-primary') as HTMLAnchorElement;
    expect(link.textContent).toBe('Open the secure address');
    expect(link.href).toBe('https://mama-pc.example.ts.net/dashboard/console/#/people/messages');
    expect(doc.querySelector('.sheet')!.textContent).toContain('secure connection');
    expect(unlockPosts).toBe(0);
  });
});
