/**
 * The Conversations page in jsdom (dashboard-conversations-browser-device.md §4.2 client side,
 * §4.6, §4.8): setup stores the key before sending and signs the proof the server checks; every
 * conversation read and send carries a device signature the server's verifyDeviceRequest accepts;
 * the credential question appears before a key-shaped message is sent; the key survives a refusal
 * answered "unknown"; text from the server is rendered as text, never markup.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AsyncLocalStorage } from 'node:async_hooks';
import { JSDOM } from 'jsdom';
import crypto from 'node:crypto';
import { File as NodeFile } from 'node:buffer';
import { verifyDeviceRequest, ReplayGuard, parseDevicePublicKey } from '../../src/core/MobileDeviceKeys.js';
import { derivedEventId } from '../../src/core/appConversationText.js';

// Logic fixture only. Real CryptoKey cloning, transaction and restart durability are proved in
// console-chat-outbox-browser.test.ts with actual isolated Chrome, not this model.
function fakeIndexedDB() {
  const stores = new Map<string, Map<any, any>>(); // Preserve the existing device seeding seam.
  const databases = new Map<string, any>();
  const clone = (value: any) => value === undefined ? undefined : structuredClone(value);
  const token = (key: any) => Array.isArray(key) ? `array:${JSON.stringify(key)}` : key;
  const keyOf = (value: any, keyPath: string | string[]) => Array.isArray(keyPath)
    ? keyPath.map((key) => value[key]) : value[keyPath];
  const compare = (a: any, b: any): number => {
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = compare(a[i], b[i]); if (c) return c; }
      return a.length - b.length;
    }
    return a === b ? 0 : a < b ? -1 : 1;
  };
  const matches = (key: any, query: any) => query == null || (typeof query === 'object' && !Array.isArray(query) && typeof query.includes === 'function' ? query.includes(key) : compare(key, query) === 0);
  const keyRange = {
    only(value: any) { return this.bound(value, value); },
    bound(lower: any, upper: any, lowerOpen = false, upperOpen = false) {
      return { lower, upper, lowerOpen, upperOpen, includes: (key: any) => (lowerOpen ? compare(key, lower) > 0 : compare(key, lower) >= 0) && (upperOpen ? compare(key, upper) < 0 : compare(key, upper) <= 0) };
    },
  };
  return {
    stores, databases, keyRange,
    open(name: string, version = 1) {
      const r: any = {};
      setTimeout(() => {
        let model = databases.get(name);
        if (!model) {
          model = { stores: name === 'instar-console' ? stores : new Map(), schema: new Map(), version: 0, running: false, queue: [] };
          for (const storeName of model.stores.keys()) model.schema.set(storeName, { keyPath: 'machineId', indexes: new Map() });
          databases.set(name, model);
        }
        const db: any = {
          objectStoreNames: { contains: (n: string) => model.stores.has(n) },
          createObjectStore(n: string, opts: { keyPath?: string | string[] } = {}) {
            if (model.stores.has(n)) throw new DOMException('Store exists', 'ConstraintError');
            model.stores.set(n, new Map());
            const schema = { keyPath: opts.keyPath, indexes: new Map() }; model.schema.set(n, schema);
            return { createIndex(index: string, keyPath: string | string[]) { schema.indexes.set(index, keyPath); } };
          },
          transaction(names: string | string[], mode = 'readonly') {
            const included = Array.isArray(names) ? names : [names];
            for (const n of included) if (!model.stores.has(n)) throw new DOMException('Unknown store', 'NotFoundError');
            let working: Map<string, Map<any, any>>;
            let active = false, ended = false, aborted = false, pending = 0, completing: ReturnType<typeof setTimeout> | undefined;
            const jobs: Array<() => void> = [];
            const t: any = { mode, error: null };
            const release = () => { model.running = false; const next = model.queue.shift(); if (next) next(); };
            const abort = (reason?: any) => {
              if (ended) return;
              aborted = true; ended = true; t.error = reason || new DOMException('Aborted', 'AbortError');
              if (completing) clearTimeout(completing);
              setTimeout(() => { t.onabort?.({ target: t }); if (active) release(); }, 0);
            };
            t.abort = () => abort();
            const completion = () => {
              if (!active || ended || pending) return;
              if (completing) clearTimeout(completing);
              completing = setTimeout(() => {
                if (ended || pending) return;
                if (mode === 'readwrite') for (const n of included) {
                  const target = model.stores.get(n); target.clear();
                  for (const [key, value] of working.get(n)!) target.set(key, clone(value));
                }
                ended = true; t.oncomplete?.({ target: t }); release();
              }, 0);
            };
            const request = (fn: () => any, reuse?: any) => {
              if (ended) throw new DOMException('Inactive transaction', 'TransactionInactiveError');
              const req: any = reuse || {}; pending++;
              const job = () => setTimeout(() => {
                if (aborted || ended) return;
                try { req.result = fn(); req.onsuccess?.({ target: req }); }
                catch (e) { req.error = e; req.onerror?.({ target: req }); t.onerror?.({ target: t }); abort(e); }
                finally { pending--; completion(); }
              }, 0);
              if (active) job(); else jobs.push(job);
              return req;
            };
            const writable = () => { if (mode !== 'readwrite') throw new DOMException('Readonly', 'ReadOnlyError'); };
            const storeFor = (n: string): any => {
              if (!included.includes(n)) throw new DOMException('Unknown store', 'NotFoundError');
              const schema = model.schema.get(n);
              const store: any = {
                name: n,
                get: (key: any) => request(() => clone(working.get(n)!.get(token(key)))),
                getAll: () => request(() => [...working.get(n)!.values()].map(clone)),
                put: (value: any, explicit?: any) => {
                  writable(); const captured = clone(value);
                  return request(() => { const key = explicit ?? keyOf(captured, schema.keyPath); working.get(n)!.set(token(key), captured); return key; });
                },
                delete: (key: any) => {
                  writable();
                  return request(() => {
                    const map = working.get(n)!;
                    if (typeof key?.includes === 'function' && typeof key === 'object' && !Array.isArray(key)) {
                      for (const [id, value] of map) if (key.includes(keyOf(value, schema.keyPath))) map.delete(id);
                    } else map.delete(token(key));
                  });
                },
                clear: () => { writable(); return request(() => working.get(n)!.clear()); },
              };
              const cursor = (query: any, indexPath = schema.keyPath) => {
                let rows: any[] | undefined; let i = 0; const req: any = {};
                const next = () => request(() => {
                  rows ||= [...working.get(n)!.values()].map((value) => ({ key: keyOf(value, indexPath), primaryKey: keyOf(value, schema.keyPath), value: clone(value) }))
                    .filter((row) => matches(row.key, query)).sort((a, b) => compare(a.key, b.key) || compare(a.primaryKey, b.primaryKey));
                  const row = rows[i++];
                  return row ? { ...row, continue: next, delete: () => store.delete(row.primaryKey) } : null;
                }, req);
                return next();
              };
              store.openCursor = (query: any) => cursor(query);
              store.index = (index: string) => {
                if (!schema.indexes.has(index)) throw new DOMException('Unknown index', 'NotFoundError');
                return { openCursor: (query: any) => cursor(query, schema.indexes.get(index)) };
              };
              return store;
            };
            t.objectStore = storeFor;
            const start = () => {
              if (ended) { release(); return; }
              model.running = true; active = true;
              working = new Map(included.map((n) => [n, new Map([...model.stores.get(n)].map(([key, value]: any[]) => [key, clone(value)]))]));
              for (const job of jobs.splice(0)) job(); completion();
            };
            if (model.running) model.queue.push(start); else { model.running = true; setTimeout(start, 0); }
            return t;
          },
          close() {},
        };
        r.result = db;
        try {
          if (version < model.version) throw new DOMException('Older database version', 'VersionError');
          if (version > model.version) { r.onupgradeneeded?.({ oldVersion: model.version, newVersion: version, target: r }); model.version = version; }
          r.onsuccess?.({ target: r });
        } catch (e) { r.error = e; r.onerror?.({ target: r }); }
      }, 0);
      return r;
    },
  };
}

// Test-only scheduling model, not proof of browser ownership. Actual Web Locks run in Chrome.
// A test that must run as a follower tab sets a never-granted lock here; bootPage installs it.
let locksOverride: unknown = null;
function serializedLocks() {
  const tails = new Map<string, Promise<unknown>>();
  return { request(name: string, options: any, callback?: any) {
    const fn = typeof options === 'function' ? options : callback;
    const signal: AbortSignal | undefined = typeof options === 'function' ? undefined : options?.signal;
    let cancelled = signal?.aborted || false;
    const previous = tails.get(name) || Promise.resolve();
    const work = previous.catch(() => {}).then(() => {
      if (cancelled) throw new DOMException('Aborted', 'AbortError');
      return fn({ name, mode: 'exclusive' });
    });
    tails.set(name, work.catch(() => {}));
    if (!signal) return work;
    return new Promise((resolve, reject) => {
      const stop = () => { cancelled = true; reject(new DOMException('Aborted', 'AbortError')); };
      signal.addEventListener('abort', stop, { once: true });
      if (cancelled) stop();
      work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
    });
  } };
}

type Call = { url: string; method: string; headers: Record<string, string>; body: string | undefined };
let dom: JSDOM;
let calls: Call[];
// Directly awaited storage transactions also schedule callbacks. Let those
// progress between explicit advances while skipping the long UI delays.
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 1 }); });
const flush = (ms = 20) => vi.advanceTimersByTimeAsync(ms);

// Each boot() imports a fresh console module, and closing the JSDOM window does not stop
// it: a request it started (signing on Node's crypto thread pool, a fake IndexedDB step, a
// poll timer) can resume during a LATER test and call the global fetch, which by then is
// that later test's mock, adding calls to its counts. On a loaded CI shard signing is slow
// enough for this to happen; alone the file passed. Every boot runs under its own async
// context, so all work a page starts carries its boot's number, and the mock refuses (never
// answers, never records) a call from an earlier boot. Work the test body itself starts,
// such as a click, carries no number and is the current page's.
const bootContext = new AsyncLocalStorage<number>();
let bootGeneration = 0;
const pageChannels = new Set<BroadcastChannel>();
const pageLifecycles = new Set<{ dispose: () => void }>();
const pageOutboxes = new Set<{ dispose: () => void }>();

function disposePage() {
  // A console-lifetime runner outlives page navigation, so stop it explicitly between test windows.
  for (const controller of pageOutboxes) controller.dispose();
  pageOutboxes.clear();
  // Run the router's real registered page cleanup before removing its browser window.
  for (const lifecycle of pageLifecycles) lifecycle.dispose();
  pageLifecycles.clear();
}
const RealBroadcastChannel = globalThis.BroadcastChannel;
if (RealBroadcastChannel) {
  // Node's BroadcastChannel outlives the window too: an earlier page would keep hearing this one.
  globalThis.BroadcastChannel = class extends RealBroadcastChannel { constructor(name: string) { super(name); pageChannels.add(this); } } as typeof BroadcastChannel;
}

async function boot(handler: (c: Call) => { status: number; body?: unknown } | undefined | Promise<{ status: number; body?: unknown } | undefined>, hash = '#/work/chats', idb = fakeIndexedDB(), savedProjects?: string, beforeStart?: () => void) {
  const generation = ++bootGeneration;
  return bootContext.run(generation, () => bootPage(handler, hash, idb, savedProjects, beforeStart));
}

async function bootPage(handler: (c: Call) => { status: number; body?: unknown } | undefined | Promise<{ status: number; body?: unknown } | undefined>, hash: string, idb: ReturnType<typeof fakeIndexedDB>, savedProjects?: string, beforeStart?: () => void) {
  disposePage();
  dom?.window.close();
  dom = new JSDOM('<!doctype html><html><body></body></html>', { url: `http://localhost:4040/dashboard/console/${hash}`, pretendToBeVisual: true });
  const g = globalThis as Record<string, unknown>;
  Object.assign(g, { window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage, indexedDB: idb, isSecureContext: true });
  g.IDBKeyRange = idb.keyRange;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  Object.defineProperty(dom.window.navigator, 'locks', { configurable: true, value: locksOverride ?? serializedLocks() });
  g.requestAnimationFrame = (cb: FrameRequestCallback) => setTimeout(cb, 0);
  dom.window.localStorage.setItem('instar_token', 'tok');
  if (savedProjects !== undefined) dom.window.localStorage.setItem('instar_chat_projects_open', savedProjects);
  calls = [];
  g.fetch = async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array } = {}) => {
    const owner = bootContext.getStore();
    if (owner !== undefined && owner !== bootGeneration) return new Promise<Response>(() => { /* an earlier test's page: never answered */ });
    const c: Call = { url, method: init.method || 'GET', headers: init.headers || {}, body: typeof init.body === 'string' ? init.body : init.body instanceof Uint8Array ? new TextDecoder().decode(init.body) : undefined };
    calls.push(c);
    const base: Record<string, unknown> = {
      '/sessions': { sessions: [] }, '/health': { project: { name: 'echo' } }, '/dashboard/unlock-check': { accepted: true },
    };
    const out = await handler(c) ?? (base[url] !== undefined ? { status: 200, body: base[url] } : { status: 404, body: {} });
    const bytes = out.body instanceof Uint8Array ? out.body : null;
    const headers = new dom.window.Headers({ ...(bytes ? { 'Content-Length': String(bytes.byteLength) } : {}), ...(out as { headers?: Record<string, string> }).headers });
    return {
      ok: out.status >= 200 && out.status < 300, status: out.status, headers,
      json: async () => JSON.parse(JSON.stringify(out.body ?? {})),
      arrayBuffer: async () => bytes?.slice().buffer,
    } as unknown as Response;
  };
  vi.resetModules();
  const outboxModule = await import('../../dashboard/console/outbox-runner.js');
  const beginOutbox = outboxModule.beginConsoleOutbox;
  vi.spyOn(outboxModule, 'beginConsoleOutbox').mockImplementation(async (options) => {
    const controller = await beginOutbox(options); pageOutboxes.add(controller); return controller;
  });
  const lifecycleModule = await import('../../dashboard/console/page-lifecycle.js');
  const createLifecycle = lifecycleModule.createLifecycle;
  vi.spyOn(lifecycleModule, 'createLifecycle').mockImplementation((options) => {
    const lifecycle = createLifecycle(options);
    pageLifecycles.add(lifecycle);
    return lifecycle;
  });
  const chatsModule = await import('../../dashboard/console/chats.js');
  const renderChats = chatsModule.renderChats;
  let page: any;
  vi.spyOn(chatsModule, 'renderChats').mockImplementation((...args: any[]) => { page = renderChats(...args); return page; });
  beforeStart?.();
  await import('../../dashboard/console/console.js');
  for (let i = 0; i < 10; i++) await flush();
  // `page` (main) and `chatPage` (attachment sheet tests) name the same rendered page.
  return { doc: dom.window.document, idb, get page() { return page; }, get chatPage() { return page as ReturnType<typeof renderChats> | undefined; } };
}

afterEach(() => {
  disposePage();
  for (const c of pageChannels) { try { c.close(); } catch { /* already closed */ } }
  pageChannels.clear();
  dom?.window.close();
  vi.useRealTimers();
});

// The production status route samples the server clock per answer. A frozen stamp would rewind
// the corrected client clock at every retry and keep a valid cooldown perpetually in the future.
const STATUS = { enabled: true, machineId: 'm1', nickname: 'Studio', get serverTime() { return Date.now(); }, approvalPath: 'dashboard', approveEnabled: true, telegramSend: true, key: { state: 'active' }, outbox: { version: 1, enabled: true, text: true, media: true, recoveryGeneration: 'test-generation-1', stopPhrases: ['stop', '/stop', 'stop everything', 'emergency stop', 'kill all sessions'] }, limits: { maxFiles: 10, maxMessageBytes: 64 << 20, maxFileBytes: 50 << 20, chunkBytes: 1 << 20 } };
const UUID = '3f2a1b4c-5d6e-4f70-8a9b-0c1d2e3f4a5b';

function verifySigned(c: Call, publicKey: string, host = 'localhost:4040') {
  return verifyDeviceRequest({ deviceId: c.headers['X-Instar-Device'], time: c.headers['X-Instar-Device-Time'], sig: c.headers['X-Instar-Device-Sig'], method: c.method, pathWithQuery: c.url, rawBody: c.body ? Buffer.from(c.body) : undefined }, () => ({ publicKey, host, status: 'active' }), new Set(['active']), new ReplayGuard());
}

describe('Conversations page', () => {
  it('stays signed out with a linked computer after failed disable and pending removal', async () => {
    const { idb } = await seeded();
    const linkedKey = await (await import('../../dashboard/console/browser-device.js')).generateDeviceKey();
    idb.databases.set('instar-docs', {
      version: 1, running: false, queue: [], schema: new Map([['device', { keyPath: 'machineId', indexes: new Map() }]]),
      stores: new Map([['device', new Map([['m1', { machineId: 'm1', deviceId: 'linked-desk',
        host: 'localhost:4040', status: 'active', keyPair: linkedKey.keyPair }]])]]),
    });
    vi.stubGlobal('Notification', { permission: 'granted' });
    vi.stubGlobal('PushManager', class {});
    try {
      const { doc } = await boot(c => {
        if (c.url.startsWith('/mobile/browser-devices/status')) {
          Object.assign(navigator, { serviceWorker: {} });
          return { status: 200, body: STATUS };
        }
        if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
        if (c.url === '/mobile/device/reply-alerts') return JSON.parse(c.body!).action === 'status'
          ? { status: 200, body: { enabled: true, version: 1 } } : { status: 503 };
        if (c.url.endsWith('/revoke')) return { status: 202, body: { pending: true } };
        if (c.url === '/docs/_dashboard/session') return { status: 200, body: { token: 'reopened' } };
        if (c.url === '/dashboard/unlock') return { status: 200, body: { token: 'deliberate' } };
      }, '#/work/chats', idb);
      const linked = await import('../../dashboard/console/linked-dashboard.js');
      expect((await linked.linkedComputer())?.id).toBe('linked-desk');
      const toggle = () => doc.querySelector<HTMLButtonElement>('.chat-browser-settings div button');
      await vi.waitFor(() => expect(toggle()?.textContent).toBe('Check reply alerts'));
      toggle()!.click();
      await vi.waitFor(() => expect(toggle()?.textContent).toContain('Turn off'));
      toggle()!.click();
      await vi.waitFor(() => expect(doc.body.textContent).toContain('Alerts may continue'));
      doc.querySelector<HTMLButtonElement>('.chat-forget')!.click();
      doc.querySelector<HTMLButtonElement>('.sheet .btn-primary')!.click();
      await vi.waitFor(() => expect(doc.body.textContent).toContain('Removal was not confirmed'));
      doc.querySelector<HTMLButtonElement>('.sheet-close')!.click();
      doc.querySelector<HTMLButtonElement>('.chat-sign-out')!.click();
      await vi.waitFor(() => expect(doc.querySelector('.unlock')?.textContent).toContain('they continue here'));
      await flush(500);
      expect(calls.some(c => c.url === '/docs/_dashboard/session')).toBe(false);
      expect(localStorage.getItem('instar_token')).toBeNull();
      expect(doc.querySelector('.unlock')).not.toBeNull();
      expect(idb.stores.get('device')?.has('m1')).toBe(true);
      doc.querySelector<HTMLButtonElement>('.unlock button[type=submit]')!.click();
      await vi.waitFor(() => expect(localStorage.getItem('instar_token')).toBe('deliberate'));
      expect(localStorage.getItem(linked.LINKED_KEY)).toBeNull();
    } finally { vi.unstubAllGlobals(); }
  });

  it.each([
    ['opens with a new ticket from the phone', 'one-use', 'from-phone'],
    ['stays locked without one', '', null],
  ] as const)('after a deliberate sign-out the page %s', async (_title, ticket, kept) => {
    const LINKED = 'instar_dashboard_linked';
    const { doc } = await boot(c => {
      if (c.url === '/dashboard/console-ticket') return { status: 200, body: { token: 'from-phone' } };
      if (c.url === '/docs/_dashboard/session') return { status: 200, body: { token: 'reopened' } };
    }, '#/work/chats', fakeIndexedDB(), undefined, () => {
      localStorage.removeItem('instar_token');
      localStorage.setItem(LINKED, JSON.stringify({ signedOut: true }));
      if (ticket) sessionStorage.setItem('instar_console_ticket', ticket);
    });
    await vi.waitFor(() => expect(doc.querySelector('.unlock') === null).toBe(kept !== null));
    await flush(50);
    expect(localStorage.getItem('instar_token')).toBe(kept);
    expect(localStorage.getItem(LINKED) === null).toBe(kept !== null);
    expect(calls.some(c => c.url === '/docs/_dashboard/session')).toBe(false);
  });

  it('a late alert click cannot open saved Chats when sign-in cannot be checked', async () => {
    const { idb } = await seeded();
    const { doc } = await boot(c => {
      if (c.url === '/sessions') return { status: 504 };
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
    }, '#/work/chats?alert=1&c=telegram%3A7', idb);
    await vi.waitFor(() => expect(doc.querySelector('.unlock')?.textContent).toContain('Unlock to read your replies.'));
    expect(doc.querySelector('.chats-page, .saved-chats')).toBeNull();
    expect(calls.some(c => c.url.startsWith('/mobile/browser-devices/') || c.url.startsWith('/mobile/conversations'))).toBe(false);
  });

  it('asks for permission only on opt-in and signs browser setup and removal', async () => {
    const { idb, publicKey } = await seeded();
    const permission = vi.fn(async () => 'granted');
    const actions: string[] = [];
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission: permission });
    vi.stubGlobal('PushManager', class {});
    try {
      const { doc } = await boot(c => {
        if (c.url.startsWith('/mobile/browser-devices/status')) {
          Object.assign(navigator, { serviceWorker: { getRegistration: async () => ({
            scope: location.origin + '/dashboard/console/', active: {},
            pushManager: { subscribe: async () => ({ toJSON: () => ({
              endpoint: 'https://site.invalid/push', keys: { auth: 'test', p256dh: publicKey },
            }) }) },
          }) } });
          return { status: 200, body: STATUS };
        }
        if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
        if (c.url === '/mobile/device/reply-alerts') {
          if (!verifySigned(c, publicKey).ok) return { status: 403 };
          const { action, version } = JSON.parse(c.body!);
          actions.push(action);
          return { status: 200, body: action === 'prepare' ? { publicKey } :
            { enabled: action === 'on', version: action === 'status' ? 0 : version + 1 } };
        }
      }, '#/work/chats', idb);
      const button = () => doc.querySelector<HTMLButtonElement>('.chat-browser-settings div button');
      await vi.waitFor(() => expect(button()?.textContent).toBe('Check reply alerts'));
      expect(actions).toEqual([]);
      button()!.click();
      await vi.waitFor(() => expect(button()?.textContent).toContain('Turn on'));
      expect(permission).not.toHaveBeenCalled();
      button()!.click();
      await vi.waitFor(() => expect(button()?.textContent).toContain('Turn off'));
      button()!.click();
      await vi.waitFor(() => expect(button()?.textContent).toContain('Turn on'));
      expect(permission).toHaveBeenCalledOnce();
      expect(actions).toEqual(['status', 'prepare', 'on', 'off']);
      doc.querySelector<HTMLButtonElement>('.chat-sign-out')!.click();
      await vi.waitFor(() => expect(doc.querySelector('.unlock')).not.toBeNull());
      expect(doc.body.textContent).not.toContain('they continue here');
    } finally { vi.unstubAllGlobals(); }
  });

  it.each(['fresh', 'still waiting', 'already complete'])('rechecks a slow list once through the poller: %s', async mode => {
    const { idb } = await seeded();
    let reads = 0;
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) {
        reads++;
        const slow = mode === 'still waiting' || (mode === 'fresh' && reads === 1);
        return { status: 200, body: { listCoverageComplete: !slow, nextCursor: null,
          conversations: [{ platform: 'telegram', id: 7, title: slow ? 'Saved garden' : 'Fresh garden', machine: 'slow' }],
          pool: { failed: [], readAgainMs: 200, waiting: slow
            ? [{ machineId: 'slow', state: 'answering', rowsAt: '2026-12-01T12:01:00.000Z' }] : [] } } };
      }
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [] } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: 0, items: [] } };
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-row')).not.toBeNull());
    await vi.advanceTimersByTimeAsync(1200);
    await vi.waitFor(() => expect(doc.querySelector('.chat-row')?.textContent).toContain(
      mode === 'still waiting' ? 'Saved garden' : 'Fresh garden'));
    expect(page.failedEl.hidden).toBe(mode !== 'still waiting');
    await vi.waitFor(() => expect(reads).toBe(mode === 'already complete' ? 1 : 2));
  });

  it('dates remembered chats until a fresh answer arrives and clears the list on sign-out', async () => {
    const { idb } = await seeded();
    const rowsAt = '2026-12-01T12:01:00.000Z';
    const list = { listCoverageComplete: false, nextCursor: null, conversations: [
      { platform: 'telegram', id: 7, title: 'Garden', machine: 'slow', lastPreview: 'Seeds', unreadCount: 3 },
    ], pool: { waiting: [{ machineId: 'slow', state: 'answering', rowsAt }], failed: [] } };
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: list };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [] } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: 0, items: [] } };
    }, '#/work/chats', idb);
    const row = () => doc.querySelector('a.chat-row[href="#/work/chats?c=telegram%3A7"]');
    await vi.waitFor(() => expect(row()?.textContent).toContain('Last checked'));
    expect(calls.some(c => c.url.startsWith('/mobile/conversations?') && c.url.includes('waiting=1'))).toBe(true);
    expect(row()?.textContent).toContain('Seeds');
    expect(row()?.textContent).toContain('Unread then');
    expect(row()?.querySelector('.chat-unread')).toBeNull();
    expect(page.failedEl.hidden).toBe(false);
    expect(page.failedEl.textContent).not.toContain('slow');
    page.peerNames = { slow: 'Garden', second: 'Lake' };
    page.applyList({ ...list, conversations: [...list.conversations,
      { platform: 'telegram', id: 8, title: 'Orchard', machine: 'second' }],
      pool: { failed: [], waiting: [...list.pool.waiting, { machineId: 'second', state: 'answering', rowsAt }] } }, false);
    expect(page.failedEl.textContent).toContain('Garden and one more');
    expect(page.failedEl.textContent).not.toContain('Last checked');
    expect(doc.querySelectorAll('.chat-row-saved')).toHaveLength(2);
    page.applyList({ ...list, pool: { failed: [] }, listCoverageComplete: true }, false);
    expect(row()?.querySelector('.chat-row-saved')).toBeNull();
    expect(row()?.textContent).not.toContain('Unread then');
    expect(row()?.querySelector('.chat-unread')?.textContent).toBe('3');
    expect(page.failedEl.hidden).toBe(true);
    page.applyList(list, false);
    page.hideSaved(true);
    expect(page.rows).toEqual([]);
    expect(row()).toBeNull();
  });

  it('offers Check in without a link back to the same list when there is no Chief conversation', async () => {
    const { doc } = await boot(c => {
      if (c.url === '/chief-of-staff') return { status: 200, body: {
        lease: { live: false }, conversationKey: null, projects: [{ conversationKey: 'telegram:33', parked: true }],
      } };
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 503 };
    }, '#/work/chats?checkIn=1');
    const card = doc.querySelector('.cos-need-slot');
    expect(card?.querySelector('.need-title')?.textContent).toContain('paused until you check in');
    expect(card?.textContent).not.toContain('Chief of Staff conversation');
    expect(card?.querySelector('button')?.textContent).toBe('Check in');
    expect(card?.querySelector('a')).toBeNull();
    expect(calls.some(c => c.url === '/chief-of-staff/check-in')).toBe(false);
  });

  it('switched off: the off text, and no conversation is read', async () => {
    const { doc } = await boot((c) => (c.url.startsWith('/mobile/browser-devices/status') ? { status: 503 } : undefined));
    expect(doc.body.textContent).toContain('Conversations in the dashboard are switched off on this agent.');
    expect(calls.some((c) => c.url.startsWith('/mobile/conversations'))).toBe(false);
  });

  it('set up with the PIN: the key is stored before sending, the proof verifies, then the list is read signed', async () => {
    let storedAtSend: unknown = null;
    let publicKey = '';
    const idb = fakeIndexedDB();
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url === '/dashboard/unlock' && c.method === 'POST') return { status: 200, body: { operatorSessionToken: 'sess-1', operatorSessionExpiresAt: new Date(Date.now() + 600_000).toISOString() } };
      if (c.url === '/mobile/browser-devices' && c.method === 'POST') {
        storedAtSend = [...(idb.stores.get('device')?.values() ?? [])][0];
        const b = JSON.parse(c.body!);
        publicKey = b.publicKey;
        const text = `instar-browser-enroll-v1\nlocalhost:4040\n${b.publicKey}\n${b.enrollmentId}\n${b.timeMs}`;
        const ok = crypto.verify('sha256', Buffer.from(text), { key: parseDevicePublicKey(b.publicKey)!, dsaEncoding: 'der' }, Buffer.from(b.proof, 'base64url'));
        if (!ok || c.headers['X-Instar-Operator-Session'] !== 'sess-1') return { status: 400, body: { error: 'browser-proof-invalid' } };
        return { status: 201, body: { deviceId: 'dev-b1234567', machineId: 'm1', host: 'localhost:4040', status: 'active', approval: 'dashboard', fingerprint: 'AAAA' } };
      }
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: '<b>Plans</b>', lastActivity: new Date().toISOString(), lastPreview: 'hi' }], nextCursor: null, pool: { failed: [] } } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect([...doc.querySelectorAll('button')].some(b => b.textContent === 'Set up this browser')).toBe(true));
    const setup = [...doc.querySelectorAll('button')].find((b) => b.textContent === 'Set up this browser') as HTMLButtonElement;
    expect(setup).toBeTruthy();
    setup.click();
    // Key creation and signing use the real crypto pool. Observe each UI result.
    await vi.waitFor(() => expect(doc.querySelector('input.pin-input')).toBeTruthy());
    const pin = doc.querySelector('input.pin-input') as HTMLInputElement;
    expect(pin).toBeTruthy();
    pin.value = '1234';
    pin.closest('form')!.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
    await vi.waitFor(() => expect(doc.querySelector('.chat-row-title')).toBeTruthy());
    expect(storedAtSend).toMatchObject({ status: 'enrolling', machineId: 'm1' });
    const list = calls.find((c) => c.url.startsWith('/mobile/conversations?scope=pool'));
    expect(list).toBeTruthy();
    expect(verifySigned(list!, publicKey).ok).toBe(true);
    // Server text is text: the title is shown literally, not as markup.
    const row = doc.querySelector('.chat-row-title');
    expect(row?.textContent).toBe('<b>Plans</b>');
    expect(row?.querySelector('b')).toBeNull();
    // The Bearer token never signs a conversation read.
    expect(list!.headers.Authorization).toBeUndefined();
    // Saved messages started with the page, before this browser had a key: they find it now, without a reload and without a fault on the page.
    const { getConsoleOutbox } = await import('../../dashboard/console/outbox-runner.js');
    await vi.waitFor(() => expect(getConsoleOutbox()?.record?.deviceId).toBe('dev-b1234567'));
    expect(doc.body.textContent).not.toContain('could not be read');
  });

  it('an active browser opens a conversation, asks before sending a key-shaped message, and the send verifies', async () => {
    const idb = fakeIndexedDB();
    // Seed an active key, made with the console module itself.
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    let sent: Call | null = null;
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: new Date().toISOString(), lastPreview: '' }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [{ eventId: 'e1', messageId: 'msg-1', role: 'agent', text: 'hello', at: new Date().toISOString() }], nextBefore: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      if (c.url === `/mobile/chat/app/${UUID}` && c.method === 'POST') { sent = c; return { status: 200, body: { ok: true, messageId: 'msg-2', deliveryState: 'delivered' } }; }
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-bubble.chat-left .chat-text')?.textContent).toBe('hello'), { interval: 5 });
    expect(doc.querySelector('.chat-bubble.chat-left .chat-text')?.textContent).toBe('hello');
    const box = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    box.value = 'my key is ghp_' + 'A'.repeat(36);
    box.dispatchEvent(new dom.window.Event('input'));
    (doc.querySelector('button.chat-send') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(doc.body.textContent).toContain('This looks like a password or key.'), { interval: 5 });
    expect(doc.body.textContent).toContain('This looks like a password or key.');
    expect(sent).toBeNull();
    ([...doc.querySelectorAll('button')].find((b) => b.textContent === 'Send as written') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(sent).not.toBeNull(), { interval: 5 });
    expect(sent).not.toBeNull();
    expect(verifySigned(sent!, publicKey).ok).toBe(true);
    expect(JSON.parse(sent!.body!).requestId).toMatch(/^\d{13}-/);
  });

  it('opens earlier notices from the current conversation and preserves the missing computer warning', async () => {
    const { idb } = await seeded();
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) {
        return { status: 200, body: {
          conversations: [77, 55, 44].map(id => ({ id, platform: 'telegram', title: id === 77 ? 'Renamed' : 'Attention' })),
          attention: { current: 'telegram:77', earlier: ['telegram:55'] },
          pool: { failed: [{ machineId: 'missing' }] },
        } };
      }
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-row-title')).toBeTruthy());
    expect(doc.querySelector('.chat-row[href$="77"]')?.textContent).toContain('Current notices');
    expect(doc.querySelectorAll('.chat-row[href$="55"]')).toHaveLength(1);
    const details = doc.querySelector<HTMLDetailsElement>('details.chat-earlier')!;
    expect(details.open).toBe(false);
    details.querySelector('summary')!.click();
    expect(details.open).toBe(true);
    expect(details.querySelector('.chat-row')?.getAttribute('href')).toBe('#/work/chats?c=telegram%3A55');
    expect(doc.querySelector('.chat-row[href$="44"]')?.closest('details')).toBeNull();
    expect(doc.body.textContent).toContain('Could not check');
  });

  it('keeps the unread count and question visible when earlier notices are closed', async () => {
    const { idb } = await seeded();
    const href = '#/work/chats?c=telegram%3A55';
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: {
        conversations: [77, 55, 44].map(id => ({
          id, platform: 'telegram', title: 'Attention', unreadCount: id === 55 ? 2 : 1,
        })),
        attention: { current: 'telegram:77', earlier: ['telegram:55'] },
      } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: 1,
        items: [{ title: 'Which day?', action: { kind: 'href', href } }] } };
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-row-title')).toBeTruthy());
    const badge = '.chat-earlier summary .chat-unread[aria-label="2 unread"]';
    expect(doc.querySelector(badge)?.textContent).toBe('2');
    await vi.waitFor(() => expect(doc.querySelector('.chat-earlier + .chat-question-link')?.getAttribute('href')).toBe(href));
    const details = doc.querySelector<HTMLDetailsElement>('.chat-earlier')!;
    expect(details.open).toBe(false);
    details.querySelector('summary')!.click();
    details.querySelector('summary')!.click();
    expect(details.open).toBe(false);
    expect(doc.querySelector(badge)?.textContent).toBe('2');
    expect(details.nextElementSibling?.textContent).toBe('View question');
  });

  it('shows an unnamed Telegram conversation without leaking its topic number in its title', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [
        { id: 134088, platform: 'telegram', title: 'Topic 134088' },
        { id: 11, platform: 'telegram', title: 'Release planning' },
      ] } };
      return undefined;
    }, '#/work/chats?c=telegram%3A134088', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-title')?.textContent).toBe('Unnamed conversation'));
    expect([...doc.querySelectorAll('.chat-row-title')].map(row => row.textContent)).toContain('Release planning');
    expect(doc.querySelector('.chat-row[href*="134088"]')?.querySelector('.chat-row-title')?.textContent).toBe('Unnamed conversation');
  });

  it('pinned messages: the bar shows the newest pin with a count, a message menu pins (signed), and All pins lists them (conversation-pinned-messages)', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const at = new Date().toISOString();
    let pins = [{ messageId: 'msg-1', pinnedAt: at, pinnedBy: { name: 'Justin', role: 'owner' }, preview: 'hello', source: 'app' }];
    let pinCall: Call | null = null;
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: at, lastPreview: '' }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [{ eventId: 'e1', messageId: 'msg-1', role: 'agent', text: 'hello', at }, { eventId: 'e2', messageId: 'msg-2', role: 'agent', text: 'world', at }], nextBefore: null, pins } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      if (c.url === `/mobile/chat/app/${UUID}/pins` && c.method === 'POST') {
        pinCall = c;
        pins = [{ messageId: 'msg-2', pinnedAt: at, pinnedBy: { name: 'Justin', role: 'owner' }, preview: 'world', source: 'app' }, ...pins];
        return { status: 200, body: { ok: true, pinned: true, changed: true, mirror: 'not-applicable', pins } };
      }
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-pinbar')?.textContent).toContain('hello'), { interval: 5 });
    const bar = doc.querySelector('.chat-pinbar') as HTMLElement;
    expect(bar.hidden).toBe(false);
    expect(bar.textContent).toContain('Pinned');
    expect(bar.textContent).toContain('hello');
    expect(doc.querySelector('.chat-bubble[data-message-id="msg-1"] .chat-pinned-mark')?.textContent).toBe('Pinned');
    // Pin the second message from its menu.
    (doc.querySelector('.chat-bubble[data-message-id="msg-2"] .chat-msg-menu') as HTMLButtonElement).click();
    await flush();
    ([...doc.querySelectorAll('button')].find((b) => b.textContent === 'Pin') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-pinbar')?.textContent).toContain('1 of 2'), { interval: 5 });
    expect(pinCall).not.toBeNull();
    expect(verifySigned(pinCall!, publicKey).ok).toBe(true);
    expect(JSON.parse(pinCall!.body!)).toMatchObject({ messageId: 'msg-2', pinned: true });
    expect(doc.querySelector('.chat-pinbar')!.textContent).toContain('1 of 2');
    expect(doc.querySelector('.chat-pinbar')!.textContent).toContain('world');
    // All pins lists both, with an Unpin for each.
    (doc.querySelector('.chat-pin-all') as HTMLButtonElement).click();
    await flush();
    expect(doc.querySelectorAll('.chat-pin-row')).toHaveLength(2);
    expect(doc.querySelectorAll('.chat-pin-unpin')).toHaveLength(2);
    expect(doc.body.textContent).toContain('2 pinned messages');
  });

  it('a message from an earlier day shows its date with the year on the bubble and the pin line; today shows only the time (message dates)', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const old = new Date(2025, 0, 3, 9, 5).toISOString();
    const today = new Date().toISOString();
    const pins = [{ messageId: 'msg-old', pinnedAt: old, pinnedBy: { name: 'Justin', role: 'owner' }, preview: 'old', source: 'app' }];
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: today, lastPreview: '' }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [{ eventId: 'e1', messageId: 'msg-old', role: 'agent', text: 'old', at: old }, { eventId: 'e2', messageId: 'msg-new', role: 'agent', text: 'new', at: today }], nextBefore: null, pins } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-bubble[data-message-id="msg-new"] .chat-time')).toBeTruthy(), { interval: 5 });
    const oldTime = doc.querySelector('.chat-bubble[data-message-id="msg-old"] .chat-time')?.textContent ?? '';
    expect(oldTime).toContain('2025');
    expect(oldTime).toMatch(/\d{1,2}:05/);
    const newTime = doc.querySelector('.chat-bubble[data-message-id="msg-new"] .chat-time')?.textContent ?? '';
    expect(newTime).toMatch(/\d:\d\d/);
    expect(newTime).not.toContain(String(new Date().getFullYear()));
    (doc.querySelector('.chat-pin-all') as HTMLButtonElement).click();
    await flush();
    expect(doc.querySelector('.chat-pin-by')?.textContent ?? '').toContain('2025');
  });

  /**
   * Sends 'only once please' from this browser with the outbox's acceptance under the test's control: the
   * first POST answers 202, the retried POST is held open while the server's row is in the events feed and
   * painted, then released. A watcher records the page's bubbles for that text after every DOM change, so a
   * second bubble that shows for a moment is seen, not only the state at the end.
   *  - `marked`: the events row carries the signing browser (the server adds originClient + originDeviceId only
   *    when its key ledger says 'browser').
   *  - `also`: 'earlier' puts this device's own row with the same text from an EARLIER request in the history;
   *    'other-browser' puts another browser's row with the same text and the SAME request id in the feed;
   *    'delivery-first' has the feed carry a delivery-only event for this send's id before its message row.
   * Row ids are the server's own derivation, derivedEventId('msg', deviceId NUL requestId).
   */
  async function sendRetried(marked: boolean, also: 'none' | 'earlier' | 'other-browser' | 'delivery-first' = 'none') {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const posts: Call[] = [];
    let delivered = false;
    let eventsAfterDelivery = 0;
    let msgId = '';
    let otherRow: Record<string, unknown> | null = null;
    let deliveryOnly: Record<string, unknown> | null = null;
    let deliveryReads = 0;
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    // With another row of the same words in play, this send's own row is published only after the page has shown
    // the saved copy beside that other row; otherwise both rows could arrive in one feed read and the copy would
    // never be painted beside the other, so the case would prove nothing about it.
    let besideSeen!: () => void;
    const beside = new Promise<void>((resolve) => { besideSeen = resolve; });
    const at = new Date().toISOString();
    const text = 'only once please';
    const mark = marked ? { originClient: 'browser', originDeviceId: 'dev-b1234567' } : {};
    const history: Record<string, unknown>[] = [{ eventId: 'e1', messageId: 'msg-1', role: 'agent', text: 'hello', at }];
    if (also === 'earlier') {
      history.push({ eventId: 'e5', messageId: derivedEventId('msg', 'dev-b1234567\u0000r-earlier'), role: 'operator', text, at,
        originVerified: 'verified', originClient: 'browser', originDeviceId: 'dev-b1234567' });
    }
    const { doc } = await boot(async (c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: at, lastPreview: '' }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: history, nextBefore: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) {
        if (delivered) eventsAfterDelivery++;
        if (deliveryOnly) deliveryReads++;
        const events = [
          ...(otherRow ? [otherRow] : []),
          ...(deliveryOnly ? [deliveryOnly] : []),
          ...(delivered ? [{ kind: 'message', eventId: 'e9', messageId: msgId, role: 'operator', text, at: new Date().toISOString(), deliveryState: 'delivered', originVerified: 'verified', ...mark }] : []),
        ];
        return { status: 200, body: { events, cursor: `c${events.length}` } };
      }
      if (c.url === `/mobile/chat/app/${UUID}` && c.method === 'POST') {
        posts.push(c);
        const requestId = JSON.parse(c.body!).requestId as string;
        if (posts.length === 1) {
          // Another browser's row with the same text and, by construction, the same request id: another message.
          if (also === 'other-browser') {
            otherRow = { kind: 'message', eventId: 'e7', messageId: derivedEventId('msg', `dev-c7654321\u0000${requestId}`), role: 'operator', text,
              at: new Date().toISOString(), deliveryState: 'delivered', originVerified: 'verified', originClient: 'browser', originDeviceId: 'dev-c7654321' };
          }
          return { status: 202, body: { state: 'in-progress' } };
        }
        if (also === 'earlier' || also === 'other-browser') await beside;
        if (also === 'delivery-first') {
          // The delivery state for this send's id reaches the page first; its message row follows only after the
          // page has read the feed twice with it, so the delivery event is applied before the row arrives.
          deliveryOnly = { kind: 'delivery', eventId: 'd9', messageId: derivedEventId('msg', `dev-b1234567\u0000${requestId}`), state: 'delivered', at: new Date().toISOString() };
          await vi.waitFor(() => expect(deliveryReads).toBeGreaterThanOrEqual(2), { timeout: 10_000, interval: 10 });
        }
        // The server has the message (the events feed now carries it); its answer to this POST is held.
        msgId = derivedEventId('msg', `dev-b1234567\u0000${requestId}`);
        delivered = true;
        await held;
        return { status: 200, body: { ok: true, messageId: msgId, deliveryState: 'delivered' } };
      }
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('textarea.chat-compose')).toBeTruthy(), { interval: 5 });
    const mine = () => [...doc.querySelectorAll('.chat-bubble')].filter((n) => n.querySelector('.chat-text')?.textContent === text);
    const savedCopy = () => mine().filter((n) => (n.getAttribute('data-id') ?? '').startsWith('local:'));
    // The saved copy carries the server's id too, so the server's row is the bubble with that id that is not a local copy.
    const serverRow = () => mine().filter((n) => Boolean(msgId) && n.getAttribute('data-message-id') === msgId && !savedCopy().includes(n));
    // The outbox's own record of the send: settled when its entry is gone, which is later than the copy leaving the screen.
    const outboxEntries = () => [...(idb.databases.values() as Iterable<{ stores: Map<string, Map<unknown, unknown>> }>)]
      .reduce((n, db) => n + (db.stores.get('entries')?.size ?? 0), 0);
    // Every DOM change: how many bubbles show this text, and whether one of them is the saved copy.
    const seen: { total: number; saved: number; labels: string[] }[] = [];
    const watcher = new dom.window.MutationObserver(() => {
      const now = { total: mine().length, saved: savedCopy().length, labels: mine().map((n) => n.querySelector('.chat-delivery')?.textContent ?? '') };
      seen.push(now);
      if (now.saved === 1 && now.total === 2) besideSeen();
    });
    watcher.observe(doc.body, { childList: true, subtree: true, attributes: true, characterData: true });
    const box = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    box.value = text;
    box.dispatchEvent(new dom.window.Event('input'));
    (doc.querySelector('button.chat-send') as HTMLButtonElement).click();
    // Wait on conditions in real time; the page's timers are fake, so each try also moves the fake clock on.
    const until = (check: () => void) => vi.waitFor(async () => { try { check(); } catch (e) { await flush(100); throw e; } }, { timeout: 10_000, interval: 10 });
    // 1. The retry is in flight, the outbox still holds the send, and the page has painted the server's row.
    await until(() => expect(posts.length).toBe(2));
    await until(() => expect(serverRow()).toHaveLength(1));
    const whileHeld = { server: serverRow().length, saved: savedCopy().length, outbox: outboxEntries() };
    // 2. The POST answers: the outbox removes its entry and tells the page.
    release();
    await until(() => expect(outboxEntries()).toBe(0));
    // 3. A further read of the feed after that changes nothing.
    const reads = eventsAfterDelivery;
    await until(() => expect(eventsAfterDelivery).toBeGreaterThan(reads));
    await flush(0);
    watcher.disconnect();
    expect(posts.length).toBe(2);
    expect(JSON.parse(posts[1]!.body!).requestId).toBe(JSON.parse(posts[0]!.body!).requestId);
    expect(serverRow()).toHaveLength(1);
    expect(savedCopy()).toHaveLength(0);
    // Once this send shows as delivered it never shows anything else (single-bubble cases).
    const firstDelivered = seen.findIndex((x) => x.total === 1 && x.labels[0] === 'delivered');
    const statusReversed = firstDelivered >= 0 && seen.slice(firstDelivered).some((x) => x.total === 1 && x.labels[0] !== 'delivered');
    return {
      whileHeld,
      statusReversed,
      most: Math.max(...seen.map((x) => x.total)),
      copyBesideAnother: seen.some((x) => x.saved === 1 && x.total === 2),
      end: mine().length,
    };
  }

  it('a 202 in-progress answer is asked again with the same requestId, and the message shows once at every paint (live proof finding)', async () => {
    // The server marks a row this browser signed: one bubble throughout, while the answer is held and after.
    expect(await sendRetried(true)).toEqual({ whileHeld: { server: 1, saved: 0, outbox: 1 }, statusReversed: false, most: 1, copyBesideAnother: false, end: 1 });
  }, 20_000);

  it('a delivered row without the browser mark (the server could not read its key ledger) still shows once at every paint', async () => {
    // Without the mark the page cannot tell from the row that it is this browser's own. Before this change the
    // saved copy stayed beside it until the outbox accepted the send (1, 2, 1 bubbles); the copy now carries the
    // id the server derives from the device and request id, from its first paint, so the two are one message.
    expect(await sendRetried(false)).toEqual({ whileHeld: { server: 1, saved: 0, outbox: 1 }, statusReversed: false, most: 1, copyBesideAnother: false, end: 1 });
  }, 20_000);

  it('an earlier message of mine with the same words does not hide this send: both show, never three', async () => {
    // The old text rule dropped the saved copy beside any recent own row with the same text, so a second send of
    // the same words vanished until its row arrived. The copy now gives way only to the row with its own id.
    expect(await sendRetried(false, 'earlier')).toEqual({ whileHeld: { server: 1, saved: 0, outbox: 1 }, statusReversed: false, most: 2, copyBesideAnother: true, end: 2 });
  }, 20_000);

  it('another browser\'s row with the same words and the same request id is another message: both show', async () => {
    expect(await sendRetried(true, 'other-browser')).toEqual({ whileHeld: { server: 1, saved: 0, outbox: 1 }, statusReversed: false, most: 2, copyBesideAnother: true, end: 2 });
  }, 20_000);

  it('a delivery-only event for the send\'s id before its row neither doubles the message nor reverses its status', async () => {
    // The copy keeps messageId null (its server id is private to setBubbles), so a delivery event finds no copy to
    // relabel: the copy shows its own waiting label until the row with its id replaces it, then 'delivered' stays.
    expect(await sendRetried(false, 'delivery-first')).toEqual({ whileHeld: { server: 1, saved: 0, outbox: 1 }, statusReversed: false, most: 1, copyBesideAnother: false, end: 1 });
  }, 20_000);

  it('the saved copy\'s id is the server\'s derivation for any length, and differs by device and by request', async () => {
    const { appMessageIdFor } = await import('../../dashboard/console/browser-device.js');
    const r1 = '1766275200000-0f1e2d3c-4b5a-4687-9a0b-1c2d3e4f5a6b';
    const r2 = '1766275200001-0f1e2d3c-4b5a-4687-9a0b-1c2d3e4f5a6b';
    // Seeds across the hash's 64-byte block edges (55, 56, 63, 64 bytes and beyond), and a non-ASCII one.
    for (const r of [r1, 'x'.repeat(42), 'x'.repeat(43), 'x'.repeat(50), 'x'.repeat(51), 'x'.repeat(107), 'é✓日本'.repeat(9)]) {
      expect(appMessageIdFor('dev-b1234567', r)).toBe(derivedEventId('msg', `dev-b1234567\u0000${r}`));
    }
    // Two sends of the same text are two requests; the same request id from another browser is another message.
    expect(appMessageIdFor('dev-b1234567', r2)).not.toBe(appMessageIdFor('dev-b1234567', r1));
    expect(appMessageIdFor('dev-c7654321', r1)).not.toBe(appMessageIdFor('dev-b1234567', r1));
  });

  it('opened from a link before the list arrives, the header shows the real title once the list paints (live proof finding)', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const at = new Date().toISOString();
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [], nextBefore: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-title')?.textContent).toBe('Conversation'), { interval: 5 });
    // The list was answered 404 (not loaded yet): the header falls back.
    expect(doc.querySelector('.chat-title')?.textContent).toBe('Conversation');
    // The header stands before that answer is recorded, so wait for the retry it brings.
    await vi.waitFor(() => expect(doc.querySelector<HTMLButtonElement>('button.chat-list-retry')?.hidden).toBe(false), { timeout: 10_000, interval: 5 });
    // The list arrives later with the title.
    const g = globalThis as Record<string, unknown>;
    const prev = g.fetch as (u: string, i?: unknown) => Promise<Response>;
    g.fetch = async (url: string, init?: unknown) => {
      if (url.startsWith('/mobile/conversations')) return { ok: true, status: 200, json: async () => ({ conversations: [{ id: UUID, platform: 'app', title: 'Plans for Saturday', lastActivity: at, lastPreview: '' }], nextCursor: null }), headers: new dom.window.Headers() } as unknown as Response;
      return prev(url, init);
    };
    dom.window.dispatchEvent(new dom.window.Event('focus'));
    // The initial list failure exposes a retry, rather than a pagination control.
    const retry = doc.querySelector<HTMLButtonElement>('button.chat-list-retry');
    expect(retry?.hidden).toBe(false);
    retry!.click();
    await vi.waitFor(async () => {
      if (doc.querySelector('.chat-title')?.textContent !== 'Plans for Saturday') await flush(100);
      expect(doc.querySelector('.chat-title')?.textContent).toBe('Plans for Saturday');
    }, { timeout: 10_000, interval: 10 });
    expect(doc.querySelector('.chat-title')?.textContent).toBe('Plans for Saturday');
  }, 15_000);

  it('change feed: quick reads send known row hashes and reconstruct unchanged rows; pool reads stay full (telegram-slack-change-feed)', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const newest = new Date(Date.now() - 1000).toISOString();
    const older = new Date(Date.now() - 600_000).toISOString();
    const quick: string[] = [];
    const pool: string[] = [];
    const rows = [
      { messageId: 1, text: 'older', timestamp: older, fromUser: true },
      { messageId: 2, text: 'newest', timestamp: newest, fromUser: false },
    ];
    const hashes = rows.map((row) => crypto.createHash('sha256').update(JSON.stringify(row)).digest('hex'));
    const broadcasts: Array<{ mode?: string; quickFullPage?: boolean; data?: { messages?: unknown[] } }> = [];
    const observer = RealBroadcastChannel ? new BroadcastChannel('instar-chat') : null;
    if (observer) observer.onmessage = (ev) => broadcasts.push(ev.data);
    let reopened = false;
    let emptyDeltas = 0;
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: 145738, platform: 'telegram', title: 'Parity', lastActivity: newest, lastPreview: 'hi' }], nextCursor: null } };
      if (c.url.startsWith('/telegram/topics/145738/messages')) {
        if (c.url.includes('scope=pool')) pool.push(c.url);
        else if (c.url.includes('knownRows=')) quick.push(c.url); // the opening also reads its own computer once, without hashes
        if (c.url.includes('scope=pool')) return { status: 200, body: { topicId: 145738, historyCursorVersion: 2, messages: reopened ? [] : rows } };
        const known = new URL(c.url, 'http://localhost').searchParams.get('knownRows') || '';
        const changed = rows.filter((_, i) => !known.split(',').includes(hashes[i]));
        if (!changed.length) emptyDeltas++;
        return { status: 200, body: { topicId: 145738, historyCursorVersion: 2, messages: changed, changeFeed: { rowHashes: hashes } } };
      }
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent('telegram:145738')}`, idb);
    // Signing and IndexedDB completion share the worker pool with other test files. Wait
    // for observed quick reads rather than assuming boot completed within fixed short sleeps.
    await vi.waitFor(() => {
      bootContext.run(bootGeneration, () => dom.window.dispatchEvent(new dom.window.Event('focus')));
      expect(quick.length).toBeGreaterThanOrEqual(2);
    }, { timeout: 10_000, interval: 200 });
    expect(new URL(quick[0], 'http://localhost').searchParams.get('knownRows')).toBe('');
    expect(new URL(quick[1], 'http://localhost').searchParams.get('knownRows')).toBe(hashes.join(','));
    expect(quick.every((u) => !u.includes('after='))).toBe(true);
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((u) => !u.includes('knownRows=') && !u.includes('after='))).toBe(true);
    expect([...doc.querySelectorAll('.chat-bubble .chat-text')].map((n) => n.textContent)).toEqual(['older', 'newest']);
    expect(emptyDeltas).toBeGreaterThan(0);
    if (observer) {
      const result = broadcasts.filter((m) => m.mode === 'newest').at(-1);
      expect(result?.quickFullPage).toBe(true);
      expect(result?.data?.messages).toEqual(rows); // another tab gets rows, not an empty network delta
    }

    // Reopening creates an empty view. Even if its pool snapshot has no local copies, an
    // unchanged quick read must repopulate it from the complete cache instead of hiding rows.
    reopened = true;
    dom.window.location.hash = '#/work/chats';
    for (let i = 0; i < 5; i++) await flush();
    dom.window.location.hash = `#/work/chats?c=${encodeURIComponent('telegram:145738')}`;
    for (let i = 0; i < 10; i++) await flush();
    const beforeReopen = quick.length;
    await vi.waitFor(() => {
      bootContext.run(bootGeneration, () => dom.window.dispatchEvent(new dom.window.Event('focus')));
      expect(quick.length).toBeGreaterThan(beforeReopen);
      expect([...doc.querySelectorAll('.chat-bubble .chat-text')].map((n) => n.textContent)).toEqual(['older', 'newest']);
    }, { timeout: 10_000, interval: 200 });
    expect([...doc.querySelectorAll('.chat-bubble .chat-text')].map((n) => n.textContent)).toEqual(['older', 'newest']);
  }, 25_000);

  it('a Slack conversation names its machine on the history read and the send (live proof finding)', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m_slack', { machineId: 'm_slack', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const at = new Date().toISOString();
    const reads: string[] = [];
    let sent: Call | null = null;
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: { ...STATUS, machineId: 'm_slack' } };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: -126660833, platform: 'slack', title: '#proof', lastActivity: at, lastPreview: 'hi', machine: 'm_slack' }], nextCursor: null } };
      if (c.url === '/sessions?scope=pool') return { status: 200, body: {
        pool: { selfMachineId: 'm_slack' }, sessions: [
          { status: 'running', conversationRef: 'slack:T1:C1', tmuxSession: 'different', machineId: 'peer', remote: true },
          { status: 'running', conversationRef: 'slack:T1:C1', tmuxSession: 'answering', machineId: 'm_slack' },
        ],
      } };
      if (c.url.startsWith('/mobile/chat/slack/-126660833/messages')) {
        reads.push(c.url);
        if (!/[?&]machine=m_slack(&|$)/.test(c.url)) return { status: 400, body: { error: 'machine-required' } };
        return { status: 200, body: { conversationKey: 'slack:T1:C1', messages: [{ eventId: 'slack:1.1', role: 'operator', text: 'Slack inbound', at }] } };
      }
      if (c.url === '/mobile/chat/slack/-126660833' && c.method === 'POST') { sent = c; return { status: 200, body: { ok: true, outcome: 'delivered', eventId: 'op-1', messageId: 'msg-slack-1', deliveryState: 'delivered' } }; }
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-row')).toBeTruthy(), { interval: 5 });
    (doc.querySelector('.chat-row') as HTMLAnchorElement).click();
    dom.window.location.hash = `#/work/chats?c=${encodeURIComponent('slack:-126660833')}`;
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Slack inbound'), { interval: 5 });
    await vi.waitFor(() => expect(doc.querySelector('.chat-live-session a')?.getAttribute('href')).toBe('#/work/sessions?s=answering'), { interval: 5 });
    expect(doc.querySelector('.chat-live-session')?.textContent).not.toContain('also running');
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every((u) => u.includes('machine=m_slack'))).toBe(true);
    expect([...doc.querySelectorAll('.chat-bubble .chat-text')].map((n) => n.textContent)).toContain('Slack inbound');
    const box = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    box.value = 'from the dashboard';
    box.dispatchEvent(new dom.window.Event('input'));
    (doc.querySelector('button.chat-send') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(sent).not.toBeNull(), { interval: 5 });
    expect(sent).not.toBeNull();
    expect(JSON.parse(sent!.body!).machine).toBe('m_slack');
  });

  it('keeps a remote-holder Slack send saved for review and starts no write on the wrong machine', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: -126660833, platform: 'slack', title: '#remote', lastActivity: new Date().toISOString(), machine: 'm_slack' }], nextCursor: null } };
      // The server can proxy this signed read; mobileSlackRoutes does not proxy a write.
      if (c.url.startsWith('/mobile/chat/slack/-126660833/messages')) return { status: 200, body: { conversationKey: 'slack:T1:C1', messages: [], nextBefore: null } };
      if (c.url === '/mobile/chat/slack/-126660833' && c.method === 'POST') return { status: 409, body: { error: 'wrong-machine' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent('slack:-126660833')}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('textarea.chat-compose')).toBeTruthy(), { interval: 5 });
    // Only the list says which machine holds the conversation, and it may arrive after the box to write in.
    await vi.waitFor(() => expect(doc.querySelector('.chat-row')).toBeTruthy(), { interval: 5 });
    const box = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    expect(box).toBeTruthy(); box.value = 'Keep my message for the original Slack holder';
    box.dispatchEvent(new dom.window.Event('input'));
    (doc.querySelector('button.chat-send') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-pending')?.textContent).toContain('machine that holds this Slack conversation'));
    expect(calls.filter((c) => c.url === '/mobile/chat/slack/-126660833' && c.method === 'POST')).toHaveLength(0);
    const controller = (await import('../../dashboard/console/outbox-runner.js')).getConsoleOutbox()!;
    const saved = await controller.store.list(controller.session, controller.record);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ phase: 'held', text: 'Keep my message for the original Slack holder', slackHolder: 'm_slack', actor: { machineId: 'm1' } });
    expect(JSON.parse(saved[0].finalBody).machine).toBe('m_slack');
  });

  it('a 401 answered "unknown" by the status route keeps the key', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: c.url.includes('keyHash') ? { ...STATUS, key: { state: 'unknown' } } : STATUS };
      if (c.url.startsWith('/mobile/conversations')) return { status: 401, body: { error: 'device-unauthorized', machineId: 'm1' } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.body.textContent).toContain("Couldn't check this browser right now."), { interval: 5 });
    expect(doc.body.textContent).toContain('Couldn\'t check this browser right now.');
    expect(idb.stores.get('device')?.has('m1')).toBe(true);
  });

  it('conversation-list pins: a Pinned group leads the list, and Pin posts the row\'s ref signed (conversation-list-pins)', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const at = new Date().toISOString();
    const rows = [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: at, lastPreview: '' }, { id: 7, platform: 'telegram', title: 'Ops', lastActivity: at, lastPreview: '' }];
    let pinned: unknown[] = [rows[1]];
    let pinCall: Call | null = null;
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: rows, nextCursor: null, pinnedRefs: [], pinnedRows: pinned } };
      if (c.url === '/mobile/conversations/pins' && c.method === 'POST') { pinCall = c; pinned = [rows[0], rows[1]]; return { status: 200, body: { ok: true, changed: true, pinned: [] } }; }
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelectorAll('.chat-group-label')).toHaveLength(2), { interval: 5 });
    const labels = () => [...doc.querySelectorAll('.chat-group-label')].map((x) => x.textContent);
    expect(labels()).toEqual(['Pinned', 'All conversations']);
    const titles = () => [...doc.querySelectorAll('.chat-row-title')].map((x) => x.textContent);
    expect(titles()).toEqual(['Ops', 'Plans']);
    expect(doc.querySelector('.chat-list-unpin')?.textContent).toBe('Unpin');
    // Pin "Plans" from its button.
    ([...doc.querySelectorAll('.chat-list-pin')].find((b) => b.textContent === 'Pin') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(doc.querySelectorAll('.chat-list-unpin')).toHaveLength(2), { interval: 5 });
    expect(pinCall).not.toBeNull();
    expect(verifySigned(pinCall!, publicKey).ok).toBe(true);
    expect(JSON.parse(pinCall!.body!)).toEqual({ ref: `app:${UUID}`, pinned: true });
    expect(titles()).toEqual(['Plans', 'Ops']);
    expect(doc.querySelectorAll('.chat-list-unpin')).toHaveLength(2);
  });

  it('Mute in the open conversation posts the choice signed, and the button turns to Unmute', async () => {
    const { idb, publicKey } = await seeded();
    const row = { id: UUID, platform: 'app', title: 'Plans', lastActivity: new Date().toISOString(), lastPreview: '' };
    let mutedRefs: string[] = [];
    let call: Call | null = null;
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [row], nextCursor: null, pinnedRefs: [], pinnedRows: [], mutedRefs } };
      if (c.url === '/mobile/conversations/pins' && c.method === 'POST') { call = c; mutedRefs = [`app:${UUID}`]; return { status: 200, body: { ok: true, changed: true, pinned: [], muted: true } }; }
      return undefined;
    }, `#/work/chats?c=app%3A${UUID}`, idb);
    const button = () => doc.querySelector('.chat-mute') as HTMLButtonElement | null;
    await vi.waitFor(() => expect(button()?.hidden).toBe(false), { interval: 5 });
    expect(button()!.textContent).toBe('Mute');
    button()!.click();
    await vi.waitFor(() => expect(button()!.textContent).toBe('Unmute'), { interval: 5 });
    expect(verifySigned(call!, publicKey).ok).toBe(true);
    expect(JSON.parse(call!.body!)).toEqual({ ref: `app:${UUID}`, muted: true });
  });

  // ── the list grouped by the conversation hierarchy (console-chats-grouped) ──
  async function seeded() {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    return { idb, publicKey };
  }
  const at = () => new Date().toISOString();
  const LIST = () => ({ conversations: [
    { id: 1, platform: 'telegram', title: 'Chief of Staff', lastActivity: at(), lastPreview: '' },
    { id: 2, platform: 'telegram', title: '<img src=x onerror=alert(1)>Build', lastActivity: at(), lastPreview: '', unreadCount: 2 },
    { id: 3, platform: 'telegram', title: 'Loose', lastActivity: at(), lastPreview: '' },
    { id: 4, platform: 'telegram', title: 'Deep', lastActivity: at(), lastPreview: '', unreadCount: 1 },
  ], pinned: { id: 1, platform: 'telegram', title: 'Chief of Staff', lastActivity: at() }, nextCursor: null });
  const effort = { kind: 'effort', id: 'eff-a' };
  const worker = (topicId: number) => ({ ref: { kind: 'conversation', platform: 'telegram', chatId: '-100', topicId }, title: `T${topicId}`, kind: 'conversation', role: 'worker',
    primaryPath: [{ ref: effort, title: '<b>App work</b>' }], visibleChildCount: 0, source: { platform: 'telegram', conversationId: topicId, title: `T${topicId}` } });
  const GRAPH = { items: [worker(2), worker(4)], partial: false, nextCursor: null };

  it('folds through a missing laptop but protects returned requests and unreadable or cut needs lists', async () => {
    const { idb } = await seeded();
    const partial = { schemaVersion: 2, complete: false, couldNotCheck: ['the attention queue on Laptop'],
      notes: ['One computer did not answer.'], count: 0, items: [] };
    let response: { status: number; body?: unknown } = { status: 200, body: partial };
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: {
        listCoverageComplete: false, nextCursor: null, conversations: [7, 8].map(id => ({
          id, platform: 'telegram', title: 'Trail ' + id, lastActivity: at(), agentWorkOnly: true,
        })),
      } };
      if (c.url.startsWith('/mobile/conversation-graph/roots')) return { status: 200, body: { items: [], partial: false, nextCursor: null } };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [] } };
      if (c.url.split('?')[0] === '/needs') return response;
    }, '#/work/chats', idb);
    const strip = doc.querySelector<HTMLElement>('#needsStrip')!;
    const toggle = () => doc.querySelector('[data-section="agent-work"]');
    const chat = (id: number) => doc.querySelector('a.chat-row[href="#/work/chats?c=telegram%3A' + id + '"]');
    await vi.waitFor(() => expect(toggle()?.textContent).toContain('2 conversations'));
    expect(strip.dataset.incomplete).toBe('1');
    const { setInboxMode } = await import('../../dashboard/console/needs-strip.js');
    let inbox = false;
    const read = async (body: unknown, status = 200) => {
      response = { status, body };
      inbox = !inbox;
      setInboxMode(strip, inbox);
      await vi.waitFor(() => expect(strip.dataset.state).not.toBe('loading'));
    };
    const signIn = { title: 'Sign in', source: 'accounts', action: { kind: 'instructions' } };
    const topic = { title: 'Which trail?', legacy: true, parser: 'legacy-v1', action: { kind: 'topic', topicId: 7 } };
    await read({ ...partial, count: 2, items: [signIn, topic] });
    expect(chat(7)).toBeTruthy();
    expect(chat(8)).toBeNull();
    expect(toggle()?.textContent).toContain('1 conversation');
    await read({ ...partial, count: 1, items: [signIn] });
    expect(toggle()?.textContent).toContain('2 conversations');
    for (const body of [
      { ...partial, items: null },
      { ...partial, count: 1, items: [{ ...topic, action: { kind: 'topic' } }] },
      { ...partial, truncated: true },
      { ...partial, count: 2, items: [signIn], continuation: { start: 0, previousCursor: null, nextCursor: 'more' } },
      null,
    ]) {
      await read(body, body ? 200 : 503);
      expect(toggle()).toBeNull();
      expect(chat(7)).toBeTruthy();
      expect(chat(8)).toBeTruthy();
    }
  });

  it('places a child on page one and finds reviewed work without the graph until a person replies', async () => {
    const { idb } = await seeded();
    const list = { listCoverageComplete: true, nextCursor: 'more', conversations: [
      { id: 6, platform: 'telegram', title: 'Lake', parentConversationKey: 'telegram:5', projectConversationKey: 'telegram:3' },
      { id: 7, platform: 'telegram', title: 'Ridge', importKind: 'test', unreadCount: 2 },
      { id: UUID, platform: 'app', title: 'Low bridge', importKind: 'helper', agentWorkOnly: true },
    ] };
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: list };
      if (c.url.startsWith('/mobile/conversation-graph/')) return { status: 503, body: {} };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [
        { conversationKey: 'telegram:3', title: 'Park', conversationName: 'Park' },
      ] } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: 0, items: [] } };
    }, '#/work/chats', idb);
    const toggle = () => doc.querySelector<HTMLButtonElement>('[data-section="agent-work"]');
    const link = (id: number) => 'a.chat-row[href="#/work/chats?c=telegram%3A' + id + '"]';
    await vi.waitFor(() => expect(doc.querySelector('.chat-project-toggle')).toBeTruthy());
    expect(doc.querySelector(link(6))).toBeNull();
    doc.querySelector<HTMLButtonElement>('.chat-project-toggle')!.click();
    expect(doc.querySelector('.chat-project-children ' + link(6))).toBeTruthy();
    await vi.waitFor(() => expect(toggle()?.getAttribute('aria-expanded')).toBe('false'));
    expect(toggle()?.querySelector('.chat-unread')?.textContent).toBe('2');
    expect(doc.querySelector(link(7))).toBeNull();
    toggle()!.click();
    const search = doc.querySelector<HTMLInputElement>('[data-work-search]')!;
    search.value = 'LOW';
    search.dispatchEvent(new doc.defaultView!.Event('input'));
    expect(doc.querySelector('a.chat-row[href="#/work/chats?c=app%3A' + UUID + '"]')?.textContent).toContain('Low bridge');
    expect(doc.querySelector(link(7))).toBeNull();
    toggle()!.click();
    page.applyList({ ...list, conversations: list.conversations.map(row =>
      row.id === 7 ? { ...row, importKind: undefined, agentWorkHuman: true } : row) }, false);
    expect(doc.querySelector(link(7))).toBeTruthy();
    expect(toggle()?.textContent).toContain('1 conversation');
  });

  it('keeps quiet chats searchable and restores them after activity while protecting pins, unread and questions', async () => {
    const { idb } = await seeded();
    const link = (id: number) => '#/work/chats?c=telegram%3A' + id;
    const rows = [7, 8, 9, 10, 11].map(id => ({
      id, platform: 'telegram', title: 'Garden ' + id, quietAgentChat: true, unreadCount: id === 10 ? 1 : 0,
    }));
    const list = { listCoverageComplete: true, nextCursor: null, conversations: rows, pinnedRows: [rows[2]] };
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: list };
      if (c.url.startsWith('/mobile/conversation-graph/')) return { status: 503, body: {} };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [] } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: 1,
        items: [{ title: 'Which path?', action: { kind: 'href', href: link(8) } }] } };
    }, '#/work/chats', idb);
    const toggle = () => doc.querySelector<HTMLButtonElement>('[data-section="agent-work"]');
    const chat = (id: number) => doc.querySelector('a.chat-row[href="' + link(id) + '"]');
    await vi.waitFor(() => expect(toggle()?.getAttribute('aria-expanded')).toBe('false'));
    for (const id of [8, 9, 10]) expect(chat(id)).toBeTruthy();
    expect(chat(7)).toBeNull();
    toggle()!.click();
    const search = doc.querySelector<HTMLInputElement>('[data-work-search]')!;
    search.value = 'Garden 7';
    search.dispatchEvent(new doc.defaultView!.Event('input'));
    expect(chat(7)).toBeTruthy();
    expect(chat(11)).toBeNull();
    toggle()!.click();
    page.applyList({ ...list, conversations: rows.map(r => r.id === 7
      ? { ...r, quietAgentChat: undefined, lastActivity: at() } : r) }, false);
    expect(chat(7)).toBeTruthy();
    expect(chat(11)).toBeNull();
    page.applyList({ ...list, conversations: rows.map(r => ({ ...r, quietAgentChat: undefined })) }, false);
    expect(toggle()).toBeNull();
    expect(chat(11)).toBeTruthy();
  });

  it('folds only proven agent work last, keeping questions, projects, ordinary chats and incomplete answers visible', async () => {
    const { idb } = await seeded();
    const link = (id: number) => '#/work/chats?c=telegram%3A' + id;
    const list = { listCoverageComplete: true, nextCursor: null, conversations: [7, 8, 9, 10].map(id => ({
      id, platform: 'telegram', title: 'Trail ' + id, lastActivity: at(), unreadCount: id === 7 ? 2 : 0, agentWorkOnly: id !== 10,
    })) };
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: list };
      if (c.url.startsWith('/mobile/conversation-graph/roots')) return { status: 200, body: { items: [], partial: false, nextCursor: null } };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [{ conversationKey: 'telegram:9', title: 'Park' }] } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: 1,
        items: [{ title: 'Which trail?', action: { kind: 'href', href: link(8) } }] } };
    }, '#/work/chats', idb);
    const toggle = () => doc.querySelector<HTMLButtonElement>('[data-section="agent-work"]');
    const chat = (id: number) => doc.querySelector('a.chat-row[href="' + link(id) + '"]');
    await vi.waitFor(() => expect(toggle()?.getAttribute('aria-expanded')).toBe('false'));
    expect(toggle()?.textContent).toContain('Agent work');
    expect(toggle()?.querySelector('.chat-unread')?.textContent).toBe('2');
    expect(toggle()?.nextElementSibling).toBeNull();
    expect(chat(7)).toBeNull();
    for (const id of [8, 9, 10]) expect(chat(id)).toBeTruthy();
    toggle()!.click();
    expect(chat(7)?.textContent).toContain('Trail 7');
    expect(chat(7)?.textContent).not.toContain('Parent unknown');
    toggle()!.click();
    page.applyList({ ...list, listCoverageComplete: false, pool: { failed: [{ machineId: 'peer', reason: 'unreachable' }] } }, false);
    expect(toggle()?.textContent).toContain('1 conversation');
    expect(chat(7)).toBeNull();
    expect(page.failedEl.hidden).toBe(false);
    page.inboxProjects = { ...page.inboxProjects, complete: false };
    page.paintList();
    expect(toggle()).toBeNull();
    expect(chat(7)).toBeTruthy();
  });

  async function questionPage(ids: number[], post: () => Promise<string>, history?: () => Promise<unknown[]>) {
    const { idb } = await seeded();
    const link = (id: number) => '#/work/chats?c=telegram%3A' + id;
    const { doc } = await boot(async c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [] } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: ids.length,
        items: ids.map((id, i) => ({ title: 'Which day for trip ' + (i + 1) + '?', action: { kind: 'href', href: link(id) } })) } };
      if (c.url.startsWith('/telegram/topics/4/messages')) return { status: 200, body: { topicId: 4, messages: await history?.() ?? [] } };
      if (c.url === '/mobile/chat/4' && c.method === 'POST') return { status: 200, body: { ok: true, outcome: await post(), eventId: 'op-trail', mirrored: true } };
    }, link(4), idb);
    const inbox = () => [...doc.querySelectorAll<HTMLButtonElement>('.chat-view-toggle button')].find(b => b.textContent === 'Inbox');
    await vi.waitFor(() => expect(inbox()?.hidden).toBe(false));
    inbox()!.click();
    // Opening the Inbox reads the questions anew; the button is hidden until they are known.
    await vi.waitFor(() => expect(doc.querySelector<HTMLElement>('.chat-question-actions')?.hidden).toBe(false));
    const box = doc.querySelector<HTMLTextAreaElement>('.chat-compose')!;
    box.value = 'Try Friday';
    box.dispatchEvent(new dom.window.Event('input'));
    const button = () => doc.querySelector<HTMLButtonElement>('.chat-advance');
    const posts = () => calls.filter(c => c.url === '/mobile/chat/4' && c.method === 'POST').length;
    return { button, box, link, posts, doc };
  }

  it('previews the visible question when the next conversation is missing from the list', async () => {
    const { doc } = await questionPage([4, 87], async () => 'delivered');
    await vi.waitFor(() => expect(doc.querySelector('.chat-next-label')?.textContent).toContain('Which day for trip 2?'));
  });

  it('waits for delivery before advancing and sends once on a double tap', async () => {
    let release!: (state: string) => void;
    const pending = new Promise<string>(resolve => { release = resolve; });
    const { button, box, link, posts, doc } = await questionPage([4, 3], () => pending);
    await vi.waitFor(() => expect(button()?.textContent).toBe('Send and next'));
    expect(doc.querySelector('.chat-next-label')?.textContent).toContain('Loose');
    button()!.click();
    button()!.click();
    await vi.waitFor(() => expect(posts()).toBe(1));
    expect(location.hash).toBe(link(4));
    expect(box.value).toBe('Try Friday');
    release('delivered');
    await vi.waitFor(() => expect(location.hash).toBe(link(3)));
    expect(posts()).toBe(1);
  });

  it('returns to the inbox on delivery of the last answer', async () => {
    const { button } = await questionPage([4], async () => 'delivered');
    await vi.waitFor(() => expect(button()?.textContent).toBe('Send and return'));
    button()!.click();
    await vi.waitFor(() => expect(location.hash).toBe('#/work/chats'));
  });

  it('keeps the draft and destination on a refused answer', async () => {
    const { button, box, link } = await questionPage([4, 3], async () => 'refused');
    await vi.waitFor(() => expect(button()?.textContent).toBe('Send and next'));
    button()!.click();
    await vi.waitFor(() => expect(button()?.textContent).toContain('Retry'));
    expect(location.hash).toBe(link(4));
    expect(box.value).toBe('Try Friday');
  });

  it('does not treat an accepted answer with unknown delivery as delivered', async () => {
    const { button, box, link, posts, doc } = await questionPage([4], async () => 'unknown');
    await vi.waitFor(() => expect(button()?.textContent).toBe('Send and return'));
    button()!.click();
    await vi.waitFor(() => expect(posts()).toBe(1));
    await vi.waitFor(() => expect(doc.querySelector('.chat-next-label')?.textContent).toContain('unconfirmed'));
    button()!.click();
    expect(location.hash).toBe(link(4));
    expect(box.value).toBe('Try Friday');
    expect(posts()).toBe(1);
  });

  it('stays on an intercepted request and clears the accepted draft without a warning', async () => {
    const { button, box, link, doc } = await questionPage([4, 3], async () => 'intercepted');
    await vi.waitFor(() => expect(button()?.textContent).toBe('Send and next'));
    button()!.click();
    await vi.waitFor(() => expect(box.value).toBe(''));
    expect(location.hash).toBe(link(4));
    expect(doc.querySelector('.chat-next-label')?.textContent).not.toContain('unconfirmed');
  });

  it('shows sending for a forwarded reply until its own delivery arrives', async () => {
    let forwarded = false;
    let release!: (rows: unknown[]) => void;
    const history = new Promise<unknown[]>(resolve => { release = resolve; });
    const { button, link, doc } = await questionPage([4, 3], async () => {
      forwarded = true;
      return 'forwarded';
    }, async () => forwarded ? history : []);
    await vi.waitFor(() => expect(button()?.textContent).toBe('Send and next'));
    button()!.click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-next-label')?.textContent).toBe('Sending…'));
    expect(location.hash).toBe(link(4));
    release([{ eventId: 'op-trail', messageId: 91, timestamp: new Date().toISOString(), fromUser: true, text: 'Try Friday', deliveryState: 'delivered' }]);
    await vi.waitFor(() => expect(location.hash).toBe(link(3)), { timeout: 5000 });
  });

  it('does not show zero working chats when the session list fails', async () => {
    const { idb } = await seeded();
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [{ conversationKey: 'telegram:2', chatActivity: null }] } };
      if (c.url === '/sessions?scope=pool') return { status: 503 };
    }, '#/work/chats', idb);
    const chip = () => [...doc.querySelectorAll<HTMLButtonElement>('.chat-view-toggle button')].find(b => b.textContent === 'Inbox');
    await vi.waitFor(() => expect(chip()?.hidden).toBe(false));
    chip()!.click();
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Activity not checked.'));
    expect(doc.querySelector('[data-section="working"]')).toBeNull();
    expect(doc.querySelector('[data-section="other"]')).not.toBeNull();
  });

  it('Inbox keeps the Chief visible and folds Working and Waiting without creating another needs strip', async () => {
    const { idb } = await seeded();
    const list = LIST();
    list.conversations[1].unreadCount = 3;
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { ...list, pool: { failed: [{ machineId: "m_12345678901234" }] } } };
      if (c.url === '/pool') return { status: 200, body: { machines: [{ machineId: 'm_12345678901234', nickname: 'Laptop' }] } };
      if (c.url === '/sessions?scope=pool') return { status: 200, body: {
        sessions: [{ conversationRef: 'telegram:2', status: 'running', remote: true, telemetry: { lastActivity: new Date().toISOString() } }],
        pool: { failed: [{ machineId: 'm_12345678901234' }], machines: [{ machineId: 'm_12345678901234', nickname: 'Laptop' }] },
      } };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [
        { conversationKey: 'telegram:2', state: 'moving', chatActivity: 'working' },
        { conversationKey: 'telegram:4', state: 'moving', chatActivity: 'waiting' },
      ] } };
    }, '#/work/chats', idb);
    const chip = (name: string) => [...doc.querySelectorAll<HTMLButtonElement>('.chat-view-toggle button')].find(b => b.textContent === name);
    await vi.waitFor(() => expect(chip('Inbox')?.hidden).toBe(false), { interval: 10 });
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Could not check Laptop'), { interval: 10 });
    expect(doc.body.textContent).not.toContain('m_12345678901234');
    const strips = doc.querySelectorAll('#needsStrip').length;
    chip('Inbox')!.click();
    const titles = () => [...doc.querySelectorAll('.chat-row .chat-row-title')].map(n => n.textContent);
    expect(titles()).toEqual(['Chief of Staff']);
    const click = (key: string) => doc.querySelector<HTMLButtonElement>('.chat-inbox-toggle[data-section="' + key + '"]')!.click();
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Activity not checked on Laptop'), { interval: 10 });
    expect(doc.body.textContent).toContain('Last 5 minutes');
    expect(doc.querySelector('[data-section="working"] .chat-unread[aria-label="3 unread"]')?.textContent).toBe('3');
    click('working');
    expect(titles()).toEqual(['Chief of Staff', LIST().conversations[1].title]);
    click('waiting');
    expect(titles()).toHaveLength(3);
    click('other');
    expect(titles()).toHaveLength(4);
    expect(new Set(titles()).size).toBe(4);
    expect(doc.querySelectorAll('#needsStrip')).toHaveLength(strips);
    chip('All')!.click();
    expect(doc.querySelector('.chat-inbox-toggle')).toBeNull();
    expect(titles()).toHaveLength(4);
  });
  it('shows a settled result only under Settled with search, and a newer message in Recent', async () => {
    const { idb } = await seeded();
    const list = LIST();
    const closedAt = at();
    list.conversations[1].unreadCount = 0;
    let missing = true;
    const projects = [2, 3].map(id => ({ conversationKey: 'telegram:' + id, state: 'done', chatActivity: null }));
    const settlements = projects.map(p => ({ key: p.conversationKey, ref: 'settled:' + p.conversationKey,
      closedAt, changedMs: Date.now(), throughMs: p.conversationKey === 'telegram:2' ? null : Date.parse(list.conversations[2].lastActivity) }));
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { ...list, listCoverageComplete: !missing, pool: { failed: missing ? [{ machineId: 'm_12345678901234' }] : [] } } };
      if (c.url === '/needs?inbox=active') return { status: 200, body: { complete: true, count: 1,
        items: [{ title: 'Choose a time', action: { kind: 'href', href: '#/work/chats?c=telegram%3A9' },
          reminder: { ref: 'reminder-9', until: Date.now() + 60000 } }] } };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [], settlements } };
    }, '#/work/chats', idb);
    const chip = () => [...doc.querySelectorAll<HTMLButtonElement>('.chat-view-toggle button')].find(b => b.textContent === 'Inbox');
    await vi.waitFor(() => expect(chip()?.hidden).toBe(false), { interval: 10 });
    chip()!.click();
    // The inbox switch itself fetches and replaces the strip. Open the real picker after that read.
    const openPicker = () => doc.querySelector<HTMLDetailsElement>('#needsStrip .needs-reminder details');
    await vi.waitFor(() => expect(openPicker()).toBeTruthy());
    const picker = openPicker()!;
    picker.open = true;
    const done = doc.querySelector<HTMLButtonElement>('[data-section="done"]')!;
    await page.loadList(false, true);
    expect(picker.isConnected && picker.open).toBe(true);
    expect(done.isConnected).toBe(true);
    done.click();
    expect(doc.body.textContent).toContain('Build');
    expect(doc.querySelector('[aria-label^="Settle "]')).toBeTruthy();
    picker.open = false;
    doc.querySelector<HTMLButtonElement>('[data-section="settled"]')!.click();
    expect(doc.body.textContent).toContain('Loose');
    const search = doc.querySelector<HTMLInputElement>('[aria-label="Search Settled"]')!;
    search.focus();
    search.value = 'no match';
    search.dispatchEvent(new doc.defaultView!.Event('input'));
    await page.loadList(false, true);
    expect(doc.activeElement).toBe(search);
    expect(search.value).toBe('no match');
    expect(doc.body.textContent).toContain('No matching chats');
    search.blur();
    missing = false;
    list.conversations[1].lastActivity = new Date(Date.parse(closedAt) + 1).toISOString();
    await page.loadList(false, true);
    expect(doc.querySelector('[data-section="done"]')).toBeNull();
    doc.querySelector<HTMLButtonElement>('[data-section="other"]')!.click();
    expect(doc.body.textContent).toContain('Build');
    page.inboxProjects = { ...page.inboxProjects, complete: false };
    page.paintList();
    expect(doc.querySelector('[data-section="settled"]')).toBeNull();
  });


  async function sinceVisit(machine: string, more = false, unreadCount = 2, fail = false, catchUp = true) {
    const { idb } = await seeded();
    const start = Date.now() - 600000;
    const iso = (i: number) => new Date(start + i * 1000).toISOString();
    const { doc } = await boot(c => {
      if (c.url === '/inbox/summary') return fail ? { status: 503 } : { status: 200, body: { summary: 'Boots arrived. The trail map is ready.' } };
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [
        { id: 4, platform: 'telegram', machine, title: 'Trail', lastActivity: iso(2), hasUnread: true, unreadCount, unreadMore: more, readUpTo: { atMs: start, id: 'out:10' } },
      ], nextCursor: null, ...(catchUp ? { catchUp: true } : {}) } };
      if (c.url.startsWith('/telegram/topics/4/messages')) return { status: 200, body: { topicId: 4,
        messages: ['Before', 'New boots', 'Trail map'].map((text, i) => ({ messageId: i + 10, text, timestamp: iso(i), fromUser: false })) } };
    }, '#/work/chats?c=telegram%3A4', idb);
    await vi.waitFor(() => expect(doc.querySelector<HTMLButtonElement>('.chat-first-new')?.disabled).toBe(false), { timeout: 10_000, interval: 10 });
    return doc;
  }

  it('shares five automatic pages between late history and unread lookup and still accepts a manual page', async () => {
    const { idb } = await seeded();
    const time = (n: number) => Date.UTC(2026, 0, 1, 0, n);
    const range = (start: number) => Array.from({ length: 50 }, (_, i) => ({
      messageId: start + i, timestamp: new Date(time(start + i)).toISOString(), fromUser: false,
    }));
    let starts = 0;
    const earlier: number[] = [];
    const { page, doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [
        { id: 4, platform: 'telegram', machine: 'm2', title: 'Trail', hasUnread: true, readUpTo: { atMs: time(120), id: 'out:120' } },
      ], nextCursor: null } };
      if (!c.url.startsWith('/telegram/topics/4/messages')) return undefined;
      const query = new URL(c.url, 'http://localhost').searchParams;
      if (query.has('before')) {
        const before = Number(query.get('before'));
        earlier.push(before);
        return { status: 200, body: { topicId: 4, messages: range((before - time(0)) / 60000 - 50) } };
      }
      if (!query.has('waiting')) return { status: 200, body: { topicId: 4, messages: [] } };
      return { status: 200, body: starts++ === 0
        ? { topicId: 4, messages: range(51), partial: true, pool: { readAgainMs: 50 } }
        : { topicId: 4, messages: range(401) } };
    }, '#/work/chats?c=telegram%3A4', idb);
    await vi.waitFor(() => {
      expect(starts).toBe(2);
      expect(page.view.late).toBe(false);
      expect(page.view.earlier.disabled).toBe(false);
    }, { timeout: 10_000 });
    expect(earlier).toEqual([401, 351, 301, 251, 201].map(time));
    expect(doc.querySelector('.chat-unread-divider')).toBeNull();
    page.view.earlier.click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-unread-divider')?.nextElementSibling?.getAttribute('data-id')).toBe('121'));
    expect(earlier.at(-1)).toBe(time(151));
  }, 20_000);

  it('includes the pages between a late computer and earlier history before placing the divider', async () => {
    const { idb } = await seeded();
    const time = (n: number) => Date.UTC(2026, 0, 1, 0, n);
    const range = (start: number) => Array.from({ length: 50 }, (_, i) => ({
      messageId: start + i, timestamp: new Date(time(start + i)).toISOString(), fromUser: false,
    }));
    const opened = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [
        { id: 4, platform: 'telegram', machine: 'm2', title: 'Trail', hasUnread: true, readUpTo: { atMs: time(120), id: 'out:120' } },
      ], nextCursor: null } };
      if (c.url.startsWith('/telegram/topics/4/messages')) {
        const before = new URL(c.url, 'http://localhost').searchParams.get('before');
        return { status: 200, body: { topicId: 4, partial: !before,
          messages: range(before ? (Number(before) === time(131) ? 81 : 51) : 101) } };
      }
    }, '#/work/chats?c=telegram%3A4', idb);
    await vi.waitFor(() => expect(opened.page?.view?.historyPending).toBe(false));
    await vi.waitFor(() => expect(opened.page.view.visit?.readUpTo?.id).toBe('out:120'));
    const { page, doc } = opened;
    const first = () => doc.querySelector('.chat-unread-divider')?.nextElementSibling?.getAttribute('data-id');
    expect(first()).toBeUndefined();
    await page.joinLate(page.view, { topicId: 4, messages: range(131) });
    await page.loadEarlier(page.view);
    expect(first()).toBe('121');

    // The next read starts below the range the late machine verified.
    // Neither side of that gap proves which message was first.
    page.view.visit = { readUpTo: { atMs: time(75), id: 'out:75' } };
    page.view.firstUnread = null;
    page.view.divider.remove();
    page.applyHistory(page.view, { messages: range(131) }, { late: true });
    page.applyHistory(page.view, { messages: range(21) }, { earlier: true, before: time(71) });
    expect(first()).toBeUndefined();
  });

  it('places the divider above the first unread message from another machine', async () => {
    const doc = await sinceVisit('m2');
    await vi.waitFor(() => expect(doc.querySelector('.chat-unread-divider')?.nextElementSibling?.getAttribute('data-id')).toBe('11'));
    expect(doc.querySelectorAll('.chat-unread-divider')).toHaveLength(1);
  });

  it('enables the first new message when a later pool read supplies the history', async () => {
    const { idb } = await seeded();
    const at = Date.now() - 60_000;
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [
        { id: 4, platform: 'telegram', machine: 'm1', title: 'Trail', lastActivity: new Date(at).toISOString(),
          hasUnread: true, unreadCount: 1, readUpTo: { atMs: at - 1000, id: 'out:10' } },
      ], nextCursor: null } };
      if (c.url.startsWith('/telegram/topics/4/messages')) return { status: 503, body: {} };
    }, '#/work/chats?c=telegram%3A4', idb);
    const jump = () => doc.querySelector<HTMLButtonElement>('.chat-first-new');
    await vi.waitFor(() => expect(jump()?.disabled).toBe(true));
    await vi.waitFor(() => expect(page.view.historyPending).toBe(false));
    page.applyResult({ mode: 'pool', ref: 'telegram:4', data: { topicId: 4,
      messages: [{ messageId: 11, text: 'Trail map', timestamp: new Date(at).toISOString(), fromUser: false }] } });
    expect(jump()?.disabled).toBe(false);
    jump()!.click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-flash')?.textContent).toContain('Trail map'));
  });

  it('summarizes only new messages on tap and reuses the answer on a second tap', async () => {
    const doc = await sinceVisit('m2');
    const requests = () => calls.filter(c => c.url === '/inbox/summary');
    const toggle = doc.querySelector<HTMLButtonElement>('.chat-catch-up');
    expect(toggle).toBeTruthy();
    expect(doc.querySelector('.chat-since')?.firstElementChild?.textContent).toBe('2 new since your last visit');
    expect(toggle!.parentElement?.querySelector('.chat-first-new')).toBeTruthy();
    expect(requests()).toHaveLength(0);
    toggle!.click();
    toggle!.click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-summary')?.textContent).toContain('Boots arrived.'));
    expect(JSON.parse(requests()[0].body!).rows.map((r: {text:string}) => r.text)).toEqual(['New boots', 'Trail map']);
    toggle!.click();
    toggle!.click();
    expect(requests()).toHaveLength(1);
    expect(doc.querySelector('.chat-first-new')).toBeTruthy();
  });

  it('shows no button where the server cannot answer a tap', async () => {
    const doc = await sinceVisit('m1', false, 2, false, false);
    expect(doc.querySelector('.chat-since')?.textContent).toContain('2 new');
    expect(doc.querySelector('.chat-catch-up')).toBeNull();
  });

  it('keeps the count and jump usable when a summary is unavailable', async () => {
    const doc = await sinceVisit('m1', false, 2, true);
    const toggle = doc.querySelector<HTMLButtonElement>('.chat-catch-up');
    expect(toggle).toBeTruthy();
    toggle!.click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-summary')?.textContent).toContain('unavailable'));
    expect(doc.querySelector('.chat-since')?.textContent).toContain('2 new');
    expect(doc.querySelector<HTMLButtonElement>('.chat-first-new')?.disabled).toBe(false);
  });

  it('never sends a sample when the count is incomplete', async () => {
    const doc = await sinceVisit('m1', true);
    doc.querySelector<HTMLButtonElement>('.chat-catch-up')?.click();
    expect(calls.some(c => c.url === '/inbox/summary')).toBe(false);
  });

  it('keeps the unread count visible and identifies a lower bound', async () => {
    const doc = await sinceVisit('m1', true);
    expect(doc.querySelector('.chat-since')?.textContent).toContain('At least 2 new since your last visit');
    expect(location.hash).toContain('telegram%3A4');
  });

  it('keeps a remote count and jumps to the first new message without consulting local summaries', async () => {
    const doc = await sinceVisit('m2');
    expect(doc.querySelector('.chat-since')?.textContent).toContain('2 new since your last visit');
    doc.querySelector<HTMLButtonElement>('.chat-first-new')!.click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-flash')?.textContent).toContain('New boots'));
    expect(calls.some(c => c.url.startsWith('/topic/4/chunks'))).toBe(false);
  });

  it('uses a plain new message label for a zero lower bound', async () => {
    const doc = await sinceVisit('m1', true, 0);
    expect(doc.querySelector('.chat-since')?.textContent).toContain('New messages since your last visit');
  });

  it('never introduces a last visit banner after reporting an unlisted chat as read', async () => {
    const { idb } = await seeded();
    const opened = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [], nextCursor: null } };
      if (c.url.startsWith('/telegram/topics/4/messages')) return { status: 200, body: { topicId: 4,
        messages: [{ messageId: 11, timestamp: at(), text: 'Path open', fromUser: false }] } };
      if (c.url === '/mobile/conversations/read') return { status: 200, body: { results: [{ ok: true }] } };
    }, '#/work/chats?c=telegram%3A4', idb);
    await vi.waitFor(() => expect(opened.page?.view?.historyReady).toBe(true));
    Object.defineProperty(opened.doc, 'visibilityState', { configurable: true, value: 'visible' });
    vi.spyOn(opened.doc, 'hasFocus').mockReturnValue(true);
    await opened.page.maybeMarkRead(opened.page.view);
    expect(calls.some(c => c.url === '/mobile/conversations/read')).toBe(true);
    opened.page.applyList({ conversations: [{ id: 4, platform: 'telegram', title: 'Trail', unreadCount: 1,
      readUpTo: { atMs: Date.now(), id: 'out:11' } }], nextCursor: null }, false);
    expect(opened.doc.querySelector('.chat-since:not([hidden])')).toBeNull();
  });

  it('a chat beyond the first page shows its own name and keeps the folded project question reachable', async () => {
    const { idb } = await seeded();
    const href = '#/work/chats?c=telegram%3A4';
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: {
        ...LIST(), conversations: LIST().conversations.map(r => r.id === 4 ? { ...r, parentConversationKey: 'telegram:3' } : r),
      } };
      if (c.url.split('?')[0] === '/needs') return { status: 200, body: { complete: true, count: 1, items: [{ title: 'Which day?', action: { kind: 'href', href } }] } };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, viewer: { role: 'owner' }, projects: [
        { conversationKey: 'telegram:3', title: 'Old name', state: 'moving', stateWords: 'Waiting on us until Friday' }, { conversationKey: 'telegram:99', title: 'Library project', conversationName: '📚 Books' },
      ] } };
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-question-link')?.getAttribute('href')).toBe(href));
    const arrow = () => doc.querySelector<HTMLButtonElement>('.chat-project-toggle')!;
    expect(arrow()).toBeTruthy();
    expect(arrow().getAttribute('aria-expanded')).toBe('false');
    expect(doc.querySelector('.chat-project-row .chat-question-link')?.textContent).toBe('View question');
    arrow().click();
    expect(arrow().getAttribute('aria-expanded')).toBe('true');
    arrow().click();
    expect(doc.querySelector('.chat-question-link')?.getAttribute('href')).toBe(href);
    expect(doc.querySelector('.chat-project-row .chat-row-title')?.textContent).toBe('Loose');
    expect(doc.querySelector('.chat-project-row .chat-project-status')).toBeNull();
    expect(doc.querySelector('a[href$="telegram%3A99"] .chat-row-title')?.textContent).toBe('📚 Books');
    const section = () => doc.querySelector<HTMLButtonElement>('[data-section="projects"]')!;
    expect(section().getAttribute('aria-expanded')).toBe('true');
    section().click();
    expect(section().getAttribute('aria-expanded')).toBe('false');
    expect(doc.querySelector('.chat-project-row .chat-question-link')?.getAttribute('href')).toBe(href);
    expect(doc.querySelector('a[href$="telegram%3A99"]')).toBeNull();
    section().click();
    const chip = (name: string) => [...doc.querySelectorAll<HTMLButtonElement>('.chat-view-toggle button')].find(b => b.textContent === name)!;
    chip('All').click();
    expect(doc.querySelectorAll('a.chat-row')).toHaveLength(4);
    expect(doc.querySelectorAll('.chat-project-row')).toHaveLength(0);
    chip('Projects').click();
    expect(localStorage.getItem('instar_chats_list_view')).toBe('grouped');
    expect(doc.querySelectorAll('#needsStrip')).toHaveLength(1);
  });

  it('grouped: Chief of Staff first, a "Groups" header, each group one collapsed row with folder, count and unread, the rest under "Not in a group yet"; All shows the flat list and is remembered', async () => {
    const { idb, publicKey } = await seeded();
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: GRAPH };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-effort-row:not(.chat-section-toggle)')).toBeTruthy(), { interval: 5 });
    const graphRead = calls.find((c) => c.url.startsWith('/mobile/conversation-graph/roots'))!;
    expect(verifySigned(graphRead, publicKey).ok).toBe(true);
    // The conversations and groups themselves; the section headers have their own check below.
    const titles = () => [...doc.querySelectorAll('.chat-rows .chat-row-title')].filter((x) => !x.closest('.chat-section-toggle')).map((x) => x.textContent);
    const toggle = doc.querySelector('.chat-view-toggle') as HTMLElement;
    expect(toggle.hidden).toBe(false);
    const chip = (t: string) => [...toggle.querySelectorAll('button')].find((b) => b.textContent === t) as HTMLButtonElement;
    expect(chip('Grouped').getAttribute('aria-pressed')).toBe('true');
    // Collapsed: Chief of Staff, the effort row (title as text, never markup), then the ungrouped row.
    expect(titles()).toEqual(['Chief of Staff', '<b>App work</b>', 'Loose']);
    const head = doc.querySelector('.chat-effort-row:not(.chat-section-toggle)') as HTMLButtonElement;
    expect(head.querySelector('b')).toBeNull();
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(head.textContent).toContain('2 conversations');
    expect(head.querySelector('.chat-unread')?.textContent).toBe('3');
    expect(head.getAttribute('aria-label')).toBe('Group <b>App work</b>, 2 conversations, 3 unread');
    expect(head.classList.contains('chat-project-row')).toBe(false);
    expect(head.querySelector('.chat-group-icon svg')).not.toBeNull();
    expect(head.querySelector('.chat-group-icon-project, .chat-project-status')).toBeNull();
    expect(doc.querySelector('.chat-section-toggle[data-section=groups] .chat-row-title')?.textContent).toBe('Groups');
    // No tracked project: no "Projects" section header at all.
    expect(doc.querySelector('.chat-section-toggle[data-section=projects]')).toBeNull();
    // Owner-facing words: never "effort"; a plain group (no tracked project) never says "project".
    const words = () => [doc.querySelector('.chat-rows')!.textContent!, ...[...doc.querySelectorAll('.chat-rows [aria-label]')].map((x) => x.getAttribute('aria-label')!)].join(' ').toLowerCase();
    expect(words()).not.toContain('effort');
    expect(words()).not.toContain('project');
    expect(doc.querySelector('.chat-ungrouped-label')?.textContent).toContain('Not in a group yet');
    expect(doc.querySelector('a.chat-review-suggestions')?.getAttribute('href')).toBe('#/work/conversations?view=suggestions');
    expect(doc.querySelector('.chat-rows img')).toBeNull();
    // Expand inline.
    head.click();
    expect(titles()).toEqual(['Chief of Staff', '<b>App work</b>', '<img src=x onerror=alert(1)>Build', 'Deep', 'Loose']);
    expect(doc.querySelector('.chat-open-project')).toBeNull();
    expect(words()).not.toContain('project');
    // All: today's flat list, remembered in this browser.
    chip('All').click();
    expect(doc.querySelector('.chat-effort-row:not(.chat-section-toggle)')).toBeNull();
    expect(titles()).toEqual(['Chief of Staff', '<img src=x onerror=alert(1)>Build', 'Loose', 'Deep']);
    expect(chip('All').getAttribute('aria-pressed')).toBe('true');
    expect(dom.window.localStorage.getItem('instar_chats_list_view')).toBe('all');
  });

  it('opens an unloaded project chat from Inbox without showing a time or unread badge', async () => {
    const { idb } = await seeded();
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { ...LIST(), pinnedRows: [LIST().conversations[3]] } };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [
        { conversationKey: 'telegram:4', chatActivity: 'waiting' },
        { conversationKey: 'telegram:87', chatActivity: 'waiting', title: 'Brook', conversationName: 'Brook' },
      ] } };
    }, '#/work/chats', idb);
    const inbox = () => [...doc.querySelectorAll<HTMLButtonElement>('.chat-view-toggle button')].find(b => b.textContent === 'Inbox');
    await vi.waitFor(() => expect(inbox()?.hidden).toBe(false));
    inbox()!.click();
    doc.querySelector<HTMLButtonElement>('.chat-inbox-toggle[data-section="waiting"]')!.click();
    const row = doc.querySelector<HTMLAnchorElement>('a.chat-row[href="#/work/chats?c=telegram%3A87"]');
    expect(row?.querySelector('.chat-row-title')?.textContent).toBe('Brook');
    expect(row?.querySelector('.chat-row-preview')?.textContent).toBe('Open to see messages');
    expect(row?.querySelector('.chat-row-time, .chat-unread')).toBeNull();
    expect([...doc.querySelectorAll('.chat-row-title')].map(n => n.textContent)).toEqual(['Chief of Staff', 'Deep', 'Brook']);
  });

  it('a project opens its exact conversation even before the main chat loads, while plain groups stay plain', async () => {
    const { idb } = await seeded();
    const effB = { kind: 'effort', id: 'eff-b' };
    const plain = { ref: { kind: 'conversation', platform: 'telegram', chatId: '-100', topicId: 3 }, title: 'T3', kind: 'conversation', role: 'worker',
      primaryPath: [{ ref: effB, title: 'Misc' }], visibleChildCount: 0, source: { platform: 'telegram', conversationId: 3, title: 'T3' } };
    const plainHidden = { ...plain, ref: { ...plain.ref, topicId: 5 }, source: { ...plain.source, conversationId: 5, title: 'T5' } };
    // Topic 9 is the project's conversation: under the group but not loaded in the list; any conversation under the group counts.
    const hidden = { ...worker(9), ref: { kind: 'conversation', platform: 'telegram', chatId: '-100', topicId: 9 }, source: { platform: 'telegram', conversationId: 9, title: 'T9' } };
    const graph = { items: [worker(2), worker(4), hidden, plain, plainHidden], partial: false, nextCursor: null };
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: graph };
      if (c.url === '/work/projects') return { status: 200, body: { projects: [{ key: 'telegram:9', conversationKey: 'telegram:9', title: 'App project', state: 'waiting-on-you' }] } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-project-toggle')).toBeTruthy());
    const project = doc.querySelector('.chat-project-row')!;
    expect(project.querySelector('.chat-group-icon-project, .chat-kind')).toBeNull();
    expect(project.querySelector('.chat-row-title')?.textContent).toBe('App project');
    expect(project.querySelector('a.chat-row')?.getAttribute('href')).toBe('#/work/chats?c=telegram%3A9');
    expect(project.querySelector('.chat-unread')?.textContent).toBe('3');
    expect(project.textContent).toContain('2 more chats');
    expect(project.textContent).toContain('Needs you');
    const folder = doc.querySelector('button.chat-effort-row:not(.chat-section-toggle)')!;
    expect(folder.getAttribute('aria-label')).toBe('Group Misc, 1 conversation');
    expect(folder.querySelector('.chat-project-status, .chat-group-icon-project')).toBeNull();
    project.querySelector<HTMLButtonElement>('.chat-project-toggle')!.click();
    expect(doc.querySelectorAll('.chat-project-children a.chat-row')).toHaveLength(2);
    expect(doc.querySelector('.chat-project-children a[href$="telegram%3A9"]')).toBeNull();
  });

  it('keeps the first grouped list free of temporary chat targets while projects arrive', async () => {
    const { idb } = await seeded();
    let release!: () => void;
    const wait = new Promise<void>(resolve => { release = resolve; });
    const { doc } = await boot(async c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: GRAPH };
      if (c.url === '/work/projects') {
        await wait;
        return { status: 200, body: { complete: true, projects: [{ key: 'telegram:2', title: 'Garden' }] } };
      }
    }, '#/work/chats', idb);
    try {
      await vi.waitFor(() => expect(calls.some(c => c.url === '/work/projects')).toBe(true));
      expect(doc.querySelector('.chat-rows a.chat-row')).toBeNull();
    } finally { release(); }
    await vi.waitFor(() => expect(doc.querySelector('.chat-project-row')).toBeTruthy());
    expect(doc.querySelector('.chat-rows')?.textContent).toContain('Loose');
  });

  it('shows the main chat once and keeps a same-named child at one level behind its own arrow', async () => {
    const { idb } = await seeded();
    const child = worker(4);
    child.primaryPath.push({ ref: { kind: 'effort', id: 'sub' }, title: 'Beds' });
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { ...LIST(), conversations: LIST().conversations.map(r => r.id === 4
        ? { ...r, title: LIST().conversations[1].title, lastPreview: 'Newest child', lastActivity: new Date(Date.now() + 5000).toISOString() } : r) } };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: { ...GRAPH, items: [worker(2), child] } };
      if (c.url === '/work/projects') return { status: 200, body: { projects: [{ key: 'telegram:2', title: 'Garden' }] } };
    }, '#/work/chats', idb);
    const arrow = () => doc.querySelector<HTMLButtonElement>('.chat-project-toggle')!;
    await vi.waitFor(() => expect(arrow()).toBeTruthy());
    const project = doc.querySelector('.chat-project-row')!;
    expect(project.querySelector('a.chat-row')?.getAttribute('href')).toBe('#/work/chats?c=telegram%3A2');
    expect(project.querySelector('.chat-row-preview')?.textContent).toBe('Newest child');
    expect(project.textContent).toContain('1 more chat');
    expect(project.querySelectorAll('.chat-unread')).toHaveLength(1);
    expect(project.querySelector('.chat-row-time')).toBeTruthy();
    expect(arrow().getAttribute('aria-expanded')).toBe('false');
    expect(doc.querySelector('.chat-project-children')).toBeNull();
    arrow().click();
    expect(arrow().getAttribute('aria-expanded')).toBe('true');
    expect(doc.querySelector('.chat-nested')).toBeNull();
    expect([...doc.querySelectorAll('.chat-project-children a.chat-row')].map(a => a.getAttribute('href'))).toEqual(['#/work/chats?c=telegram%3A4']);
    expect(doc.querySelectorAll('.chat-rows a[href$="telegram%3A2"]')).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('instar_chat_group_folds')!)).toHaveLength(1);
    arrow().click();
    expect(doc.querySelector('.chat-project-children')).toBeNull();
  });

  it('keeps an old unread hint on a folded project without turning it into a current count', async () => {
    const { idb } = await seeded();
    const rowsAt = '2026-12-01T12:01:00.000Z';
    const list = { listCoverageComplete: false, nextCursor: null, conversations: [
      { platform: 'telegram', id: 7, title: 'Garden', machine: 'here', lastPreview: 'Welcome' },
      { platform: 'telegram', id: 8, title: 'Mint', parentConversationKey: 'telegram:9', machine: 'slow', lastActivity: '2026-12-01T11:00:00Z', lastPreview: 'Seeds', unreadCount: 3 },
      { platform: 'telegram', id: 9, title: 'Herbs', parentConversationKey: 'telegram:7', machine: 'slow', lastActivity: '2026-12-01T12:00:00Z', lastPreview: 'Newer', unreadCount: 0 },
    ], pool: { waiting: [{ machineId: 'slow', state: 'answering', rowsAt }], failed: [] } };
    const { doc, page } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: list };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, projects: [{ key: 'telegram:7', title: 'Garden' }] } };
    }, '#/work/chats', idb);
    const row = () => doc.querySelector('.chat-project-row');
    await vi.waitFor(() => expect(row()?.textContent).toContain('Unread then'));
    expect(row()?.querySelector('.chat-unread')).toBeNull();
    expect(doc.querySelector('.chat-project-children')).toBeNull();
    expect(row()?.querySelector('.chat-row-preview')?.textContent).toBe('Newer');
    const toggle = () => doc.querySelector<HTMLButtonElement>('.chat-project-row button.chat-project-toggle')!;
    toggle().click();
    expect(doc.querySelector('.chat-project-children .chat-row')?.textContent).toContain('Unread then');
    expect(doc.querySelector('.chat-project-children .chat-unread')).toBeNull();
    toggle().click();
    page.applyList({ ...list, pool: { failed: [] }, listCoverageComplete: true }, false);
    expect(row()?.textContent).not.toContain('Unread then');
    expect(row()?.querySelector('.chat-unread')?.textContent).toBe('3');
  });

  it('a project key alone never exposes an absent app chat or its hidden preview', async () => {
    const { idb } = await seeded();
    const id = '23456789-abcd-4123-8123-0123456789ab';
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url === '/work/projects') return { status: 200, body: { complete: true, viewer: { role: 'owner' }, projects: [
        { key: id, conversationKey: id, title: 'Garden', conversationName: 'Private name', cards: [{ id: 'mint', conversationKey: 'telegram:4' }] },
      ] } };
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-project-row')?.textContent).toContain('Show chats'));
    expect(doc.querySelector('.chat-project-row')?.textContent).not.toContain('Private name');
    expect(doc.querySelector('.chat-project-row a.chat-row')).toBeNull();
    doc.querySelector<HTMLButtonElement>('.chat-project-missing')!.click();
    expect(doc.querySelector('.chat-project-children a')?.getAttribute('href')).toBe('#/work/chats?c=telegram%3A4');
    expect(doc.querySelector('.chat-project-row')?.textContent).toContain('1 more chat');
  });

  it('keeps the chat tree behind the project arrow and orders siblings by newest message', async () => {
    const { idb } = await seeded();
    const rows = [[20, 'Home', 0], [21, 'Garden', 20], [22, 'Calendar', 21], [23, 'Beds', 20]];
    const { doc } = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: {
        conversations: rows.map(([id, title, parent]) => ({ platform: 'telegram', id, title,
          lastActivity: new Date(1700000000000 + Number(id) * 60000).toISOString(), unreadCount: id === 22 ? 2 : 0,
          ...(parent ? { parentConversationKey: 'telegram:' + parent } : {}) })), nextCursor: null } };
      if (c.url === '/work/projects') return { status: 200, body: { complete: false, projects: [{ key: 'telegram:20', title: 'Old project name' }] } };
    }, '#/work/chats', idb);
    const branch = () => doc.querySelector<HTMLButtonElement>('.chat-project-children button.chat-project-toggle')!;
    const root = () => doc.querySelector<HTMLButtonElement>('.chat-project-row button.chat-project-toggle')!;
    const titles = () => [...doc.querySelectorAll('.chat-project-children .chat-row-title')].map(t => t.textContent);
    await vi.waitFor(() => expect(root()).toBeTruthy());
    expect(doc.body.textContent).toContain('Some projects could not be checked.');
    expect(doc.querySelector('.chat-project-row .chat-row-title')?.textContent).toBe('Home');
    expect(doc.querySelector('.chat-project-row')?.textContent).toContain('3 more chats');
    expect(doc.querySelector('.chat-project-row .chat-unread')?.textContent).toBe('2');
    root().click();
    expect(titles()).toEqual(['Beds', 'Garden']);
    expect(branch()).toBeTruthy();
    const badge = (id: number) => doc.querySelector('.chat-project-children a[href$="telegram%3A' + id + '"] .chat-unread');
    expect(badge(21)?.textContent).toBe('2');
    branch().click();
    expect(badge(21)).toBeNull();
    expect(badge(22)?.textContent).toBe('2');
    expect(titles()).toEqual(['Beds', 'Garden', 'Calendar']);
    root().click();
    expect(titles()).toEqual([]);
    root().click();
    expect(titles()).toEqual(['Beds', 'Garden', 'Calendar']);
    expect(doc.querySelector('.chat-project-children')?.textContent).not.toContain('Related chats');
  });

  it('a single-chat project has no count label or arrow and opens the chat directly', async () => {
    const { idb } = await seeded();
    const single = { ...worker(2), title: 'Build chat' };
    const graph = { items: [single], partial: false, nextCursor: null };
    const list = { conversations: [{ id: 2, platform: 'telegram', title: 'Build chat', lastActivity: at(), lastPreview: '', unreadCount: 2 }], pinned: null, nextCursor: null };
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) { dom.window.localStorage.setItem('instar_chat_projects_open', 'not-valid'); return { status: 200, body: STATUS }; }
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: list };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: graph };
      if (c.url === '/work/projects') return { status: 200, body: { projects: [{ key: 'telegram:2', conversationKey: 'telegram:2', title: 'Build project', state: 'waiting-on-you' }] } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-project-chat')).toBeTruthy(), { interval: 5 });
    expect(doc.querySelector('.chat-project-toggle')).toBeNull();
    expect(doc.querySelector('.chat-project-row')?.textContent).not.toContain('more chat');
    expect(doc.querySelector('.chat-project-chat .chat-row-title')?.textContent).toBe('Build chat');
    expect(doc.querySelector('.chat-project-chat .chat-project-status')?.textContent).toBe('Needs you');
    expect(doc.querySelector('.chat-project-chat .chat-unread')?.textContent).toBe('2');
    expect(doc.querySelector('.chat-rows a.chat-open-project')).toBeNull();
    expect(doc.querySelector('.chat-project-chat .chat-kind')).toBeNull();
    const reopened = doc.querySelector('.chat-project-chat') as HTMLAnchorElement;
    expect(reopened).toBeTruthy();
    reopened.click();
    await vi.waitFor(() => expect(doc.querySelector('.chat-open-project-in-chat')).toBeTruthy(), { interval: 5 });
    expect((doc.querySelector('.chat-open-project-in-chat') as HTMLAnchorElement).getAttribute('href')).toBe('#/work/board?project=telegram%3A2');
  });

  it('a chat whose messages lie on a computer that is late keeps loading, then shows them by itself', async () => {
    const { idb } = await seeded();
    const row = (messageId: number, text: string) => ({ messageId, text, timestamp: new Date(Date.now() - (10 - messageId) * 60_000).toISOString(), fromUser: true });
    const late = { failed: [{ machineId: 'm_12345678901234', error: 'deadline' }], readAgainMs: 1000 };
    const answers = [{ messages: [], pool: late }, { messages: [row(2, 'mine')], pool: late }, { messages: [row(1, 'from the late one'), row(2, 'mine')], pool: { failed: [] } }];
    const opened: string[] = [];
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: 9, platform: 'telegram', title: 'Plans', lastActivity: at(), lastPreview: '' }], nextCursor: null } };
      if (c.url.startsWith('/telegram/topics/9/messages') && c.url.includes('waiting=1')) { opened.push(c.url); return { status: 200, body: { topicId: 9, historyCursorVersion: 2, ...answers[Math.min(opened.length, answers.length) - 1] } }; }
      // The page's quick read of its own computer: it answers at once and holds nothing of this chat.
      if (c.url.startsWith('/telegram/topics/9/messages')) return { status: 200, body: { topicId: 9, historyCursorVersion: 2, messages: [] } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent('telegram:9')}`, idb);
    const shown = () => [...doc.querySelectorAll('.chat-bubble .chat-text')].map((n) => n.textContent);
    await vi.waitFor(() => expect(opened).toHaveLength(1), { interval: 5 });
    await flush();
    expect(doc.body.textContent).toContain('Loading messages…');
    expect(doc.body.textContent).not.toContain('Couldn’t check the whole conversation');
    await vi.waitFor(() => expect(shown()).toEqual(['from the late one', 'mine']), { timeout: 10_000, interval: 50 });
    expect(opened).toHaveLength(3); // and no more, once every computer has answered
  }, 20_000);

  it('a late computer neither stops the search for an old message nor leaves messages out', async () => {
    const { idb } = await seeded();
    // Every third message lies on the computer that is late. The one looked for is three pages back.
    const rows = Array.from({ length: 300 }, (_, i) => ({ messageId: i + 1, text: `m${i + 1}`, timestamp: new Date(Date.UTC(2026, 0, 5, 9, i)).toISOString(), fromUser: true }));
    const late = { failed: [{ machineId: 'm_12345678901234', error: 'deadline' }], readAgainMs: 1000 };
    let opened = 0;
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (!c.url.startsWith('/telegram/topics/9/messages')) return undefined;
      const q = new URL(c.url, 'http://localhost').searchParams;
      const before = Number(q.get('before')) || Infinity;
      const first = q.get('waiting') === '1' && !opened++;
      const own = !q.has('scope'); // the page's quick read of its own computer: it answers at once, without the other one's messages
      const some = rows.filter((r) => Date.parse(r.timestamp) < before && !((first || own) && r.messageId % 3 === 0)).slice(-50);
      return { status: 200, body: { topicId: 9, historyCursorVersion: 2, messages: some, ...(own ? {} : { pool: first ? late : { failed: [] } }) } };
    }, `#/work/chats?c=${encodeURIComponent('telegram:9')}&m=140`, idb);
    const shown = () => [...doc.querySelectorAll('.chat-bubble .chat-text')].map((n) => n.textContent);
    await vi.waitFor(() => {
      expect(opened).toBe(2);
      expect(shown()).toContain('m140');
      expect(shown()).toEqual(rows.slice(rows.findIndex((r) => r.text === shown()[0])).map((r) => r.text));
    }, { timeout: 10_000, interval: 50 });
    expect(doc.querySelector('.chat-source-target')?.textContent).toContain('Original message');
  }, 20_000);

  it('a plain group with one hierarchy chat is shown as that chat', async () => {
    const { idb } = await seeded();
    const only = { ...worker(3), title: 'Solo group chat' };
    const graph = { items: [only], partial: false, nextCursor: null };
    const list = { conversations: [{ id: 3, platform: 'telegram', title: 'Solo group chat', lastActivity: at(), lastPreview: '', unreadCount: 1 }], pinned: null, nextCursor: null };
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: list };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: graph };
      if (c.url === '/work/projects') return { status: 200, body: { projects: [] } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-section-toggle[data-section=groups]')).toBeTruthy(), { interval: 5 });
    expect(doc.querySelector('.chat-section-toggle[data-section=groups]')?.getAttribute('aria-expanded')).toBe('true');
    expect(doc.querySelector('.chat-singleton-chat .chat-row-title')?.textContent).toBe('Solo group chat');
    expect(doc.querySelector('.chat-effort-row:not(.chat-section-toggle)')).toBeNull();
  });

  it('keeps Projects folded across reloads and restores the project row without inventing unread messages', async () => {
    const { idb } = await seeded();
    const graph = { items: [worker(2)], partial: false, nextCursor: null };
    const load = (saved?: string) => boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: 2, platform: 'telegram', title: 'Build chat', lastActivity: at(), lastPreview: '', unreadCount: 0 }], pinned: null, nextCursor: null } };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: graph };
      if (c.url === '/work/projects') return { status: 200, body: { projects: [{ key: 'telegram:2', conversationKey: 'telegram:2', title: 'Build project', state: 'stalled' }] } };
      return undefined;
    }, '#/work/chats', idb, saved);
    const section = (page: Document) => page.querySelector<HTMLButtonElement>('[data-section="projects"]')!;
    const first = await load();
    await vi.waitFor(() => expect(section(first.doc)?.getAttribute('aria-expanded')).toBe('true'));
    section(first.doc).click();
    expect(first.doc.querySelector('.chat-project-row')).toBeNull();
    const saved = localStorage.getItem('instar_chat_projects_open');
    expect(saved).toBe('false');
    const { doc } = await load(saved!);
    await vi.waitFor(() => expect(section(doc)?.getAttribute('aria-expanded')).toBe('false'));
    expect(doc.querySelector('.chat-project-row')).toBeNull();
    expect(section(doc).querySelector('.chat-unread')).toBeNull();
    section(doc).click();
    expect(localStorage.getItem('instar_chat_projects_open')).toBe('true');
    await vi.waitFor(() => expect(doc.querySelector('.chat-project-row')).toBeTruthy());
    expect(doc.querySelector('.chat-project-row .chat-row-title')?.textContent).toBe('Build chat');
    expect(doc.querySelector('.chat-project-row .chat-unread')).toBeNull();
    expect(doc.querySelector('.chat-project-row .chat-project-status')?.textContent).toBe('Stuck');
  });

  it('the projects read fails: every group looks plain', async () => {
    const { idb } = await seeded();
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: GRAPH };
      if (c.url === '/work/projects') return { status: 500, body: {} };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-effort-row:not(.chat-section-toggle)')).toBeTruthy(), { interval: 5 });
    const head = doc.querySelector('.chat-effort-row:not(.chat-section-toggle)') as HTMLButtonElement;
    expect(head).toBeTruthy();
    expect(head.classList.contains('chat-project-row')).toBe(false);
    expect(head.querySelector('.chat-project-status')).toBeNull();
  });

  it('a remembered "All" opens the flat list even when the hierarchy is available', async () => {
    const { idb } = await seeded();
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) { dom.window.localStorage.setItem('instar_chats_list_view', 'all'); return { status: 200, body: STATUS }; }
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
      if (c.url.startsWith('/mobile/conversation-graph/roots?view=all')) return { status: 200, body: GRAPH };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-view-toggle')?.hasAttribute('hidden')).toBe(false), { interval: 5 });
    expect((doc.querySelector('.chat-view-toggle') as HTMLElement).hidden).toBe(false);
    expect(doc.querySelector('.chat-effort-row:not(.chat-section-toggle)')).toBeNull();
    expect([...doc.querySelectorAll('.chat-rows .chat-row-title')]).toHaveLength(4);
  });

  for (const [status, chatRoute] of [[403, '#/work/chats'], [404, '#/work/chats'], [503, '#/work/chats'], [503, '?phone=1#/chats']] as const) {
    it(`hierarchy answers ${status}: the flat list exactly as before, no toggle (${chatRoute})`, async () => {
      const { idb } = await seeded();
      const opened = await boot((c) => {
        if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
        if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: LIST() };
        if (c.url.startsWith('/mobile/conversation-graph/roots')) return { status, body: { code: 'x' } };
        return undefined;
      }, chatRoute, idb);
      const { doc } = opened;
      // Flat rows can paint before the signed hierarchy read. Wait for its final repaint.
      await vi.waitFor(() => {
        expect(opened.page?.hierarchyAt).toBeGreaterThan(0);
        expect(opened.page?.hierarchyLoading).toBe(false);
      }, { interval: 5 });
      await vi.waitFor(() => expect(doc.querySelectorAll('.chat-rows .chat-row-title')).toHaveLength(4), { interval: 5 });
      expect((doc.querySelector('.chat-view-toggle') as HTMLElement).hidden).toBe(true);
      expect(doc.querySelector('.chat-effort-row:not(.chat-section-toggle)')).toBeNull();
      expect(doc.querySelector('.chat-ungrouped-label')).toBeNull();
      expect([...doc.querySelectorAll('.chat-rows .chat-row-title')].map((x) => x.textContent)).toEqual(['Chief of Staff', '<img src=x onerror=alert(1)>Build', 'Loose', 'Deep']);
      // No PIN unlock in the page: the dashboard route is never tried.
      expect(calls.some((c) => c.url.startsWith('/conversation-graph/'))).toBe(false);
    });
  }

  it('a 401 answered "revoked" deletes the key and shows the setup card', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: c.url.includes('keyHash') ? { ...STATUS, machineId: 'm2', key: { state: 'revoked' } } : STATUS };
      if (c.url.startsWith('/mobile/conversations')) return { status: 401, body: { error: 'device-unauthorized' } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.body.textContent).toContain('This browser was removed.'), { interval: 5 });
    expect(doc.body.textContent).toContain('This browser was removed.');
    expect(idb.stores.get('device')?.has('m1')).toBe(false);
  });

  it('a key the saved-message part deleted first still ends on the removed card, not on an error page', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    // Hold the page's signed read back until the saved-message part has deleted the key: that read then never leaves.
    const { subtle } = globalThis.crypto;
    const realSign = subtle.sign.bind(subtle);
    const sign = vi.spyOn(subtle, 'sign').mockImplementation(async (...args: Parameters<typeof realSign>) => {
      await vi.waitFor(() => expect(idb.stores.get('device')?.has('m1')).toBe(false), { timeout: 8_000, interval: 5 });
      return realSign(...args);
    });
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: c.url.includes('keyHash') ? { ...STATUS, machineId: 'm2', key: { state: 'revoked' } } : STATUS };
      if (c.url.startsWith('/mobile/conversations')) return { status: 401, body: { error: 'device-unauthorized' } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(doc.body.textContent).toContain('This browser was removed.'), { timeout: 8_000, interval: 5 });
    expect(sign).toHaveBeenCalled();
    expect(calls.some((c) => c.url.startsWith('/mobile/conversations'))).toBe(false);
    expect(doc.body.textContent).toContain('Set up this browser');
    sign.mockRestore();
    expect(idb.stores.get('device')?.has('m1')).toBe(false);
  });

  it('an agent message shows its inline markdown as styling, built from elements, never markup', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const text = '**Build things.** see `npm test`, [docs](https://example.com/a) and [bad](javascript:alert(1)) <img src=x onerror=alert(1)>';
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: new Date().toISOString(), lastPreview: '' }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [{ eventId: 'e1', messageId: 'msg-1', role: 'agent', text, at: new Date().toISOString() }], nextBefore: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-bubble.chat-left .chat-text strong')).toBeTruthy(), { interval: 5 });
    const body = doc.querySelector('.chat-bubble.chat-left .chat-text')!;
    expect(body).toBeTruthy();
    expect(body.querySelector('strong')?.textContent).toBe('Build things.');
    expect(body.textContent).not.toContain('**');
    expect(body.querySelector('code')?.textContent).toBe('npm test');
    const links = [...body.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://example.com/a']);
    expect(links[0].getAttribute('target')).toBe('_blank');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
    expect(body.textContent).toContain('[bad](javascript:alert(1))');
    expect(body.querySelector('img')).toBeNull();
    expect(body.textContent).toContain('<img src=x onerror=alert(1)>');
  });
});


describe('card source message navigation', () => {
  async function sourcePage(history: (c: Call) => any, target = 'source-event', extra?: (c: Call) => any, attachmentBrowse: boolean | undefined = true) {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const page = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: { ...STATUS, attachmentBrowse } };
      if (c.url.startsWith('/mobile/conversations?')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Project planning' }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return history(c);
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1', attachmentContext: 'x'.repeat(43) } };
      return extra?.(c);
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}&m=${encodeURIComponent(target)}`, idb);
    return { ...page, publicKey };
  }
  const message = (eventId: string) => ({ eventId, role: 'agent', text: eventId === 'source-event' ? 'The original request' : 'Later discussion', at: '2026-11-17T12:00:00Z' });
  const reply = (ids: string[], nextBefore: string | null = null) => ({ status: 200, body: { conversationKey: UUID, messages: ids.map(message), nextBefore } });

  it('a damaged conversation link says that nothing was opened, and a whole link then opens the conversation without it', async () => {
    const { doc, page } = await sourcePage(() => reply(['source-event']));
    const noteEl = () => doc.querySelector('.chat-list .chat-link-note') as HTMLElement | null;
    await vi.waitFor(() => expect(doc.querySelector('.chat-title')?.textContent).toBe('Project planning'));
    expect(noteEl()?.hidden).toBe(true);
    page.onQuery(`c=${encodeURIComponent(`app:${UUID.slice(0, 30)}`)}`);
    expect(doc.querySelector('.chats-page')?.classList.contains('has-open')).toBe(false);
    expect(noteEl()?.hidden).toBe(false);
    expect(noteEl()?.getAttribute('role')).toBe('alert');
    expect(noteEl()?.textContent).toContain('This conversation link is incomplete or damaged, so no conversation was opened.');
    page.onQuery(`c=${encodeURIComponent(`app:${UUID}`)}`);
    expect(doc.querySelector('.chats-page')?.classList.contains('has-open')).toBe(true);
    expect(noteEl()?.hidden).toBe(true);
    page.onQuery(''); // back to the list: no link, nothing to say
    expect(noteEl()?.hidden).toBe(true);
  });

  it.each([true, false])('a picture in the list is asked for small, and a tap opens the picture itself (server that knows small copies: %s)', async (knows) => {
    const hash = 'b'.repeat(64);
    const made: Blob[] = [];
    const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => { made.push(blob as Blob); return `blob:http://localhost:4040/${made.length}`; });
    try {
      const { doc } = await sourcePage(() => ({ status: 200, body: { conversationKey: UUID, nextBefore: null, messages: [
        { ...message('source-event'), attachments: [{ sha256: hash, filename: 'harbour.png', size: 7_000_000, mediaType: 'image/png', kind: 'photo' }] },
      ] } }), 'source-event', (c) => {
        if (!c.url.startsWith(`/mobile/media/${hash}?`)) return undefined;
        const small = knows && new URL(c.url, 'http://localhost').searchParams.get('preview') === '1';
        return { status: 200, body: new Uint8Array(small ? [1] : [1, 2, 3]), headers: small ? { 'X-Instar-Media-Variant': 'preview' } : {} };
      });
      const asked = () => calls.filter((c) => c.url.startsWith(`/mobile/media/${hash}?`)).map((c) => new URL(c.url, 'http://localhost').searchParams.get('preview'));
      await vi.waitFor(() => expect(doc.querySelector('.chat-files img.chat-img')).toBeTruthy(), { timeout: 10_000 });
      expect(asked()).toEqual(['1']);
      expect(made.map((b) => [b.type, b.size])).toEqual([knows ? ['image/jpeg', 1] : ['image/png', 3]]);
      const open = doc.querySelector('.chat-files button[aria-label="Open harbour.png"]') as HTMLButtonElement;
      open.click();
      await vi.waitFor(() => expect(doc.querySelector('.sheet img.chat-img')).toBeTruthy(), { timeout: 10_000 });
      expect(doc.querySelector('.sheet-title')?.textContent).toBe('harbour.png');
      // The picture itself is loaded once at most, also from a server that sends it at once.
      expect(asked()).toEqual(knows ? ['1', null] : ['1']);
      expect([made.at(-1)!.type, made.at(-1)!.size]).toEqual(['image/png', 3]);
      expect(doc.querySelector('.sheet .chat-img-open')).toBeNull();
    } finally { create.mockRestore(); }
  });

  it('opens a selected grid preview at full size and zooms by touch, wheel and keyboard without fetching again', async () => {
    const makeUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:http://localhost/grid');
    try {
      let failOnce = true;
      const attachments = ['a', 'b', 'c'].map(n => ({
        sha256: n.repeat(64), filename: n + '.png', size: 9000, mediaType: 'image/png', kind: 'photo',
      }));
      const { doc } = await sourcePage(() => ({ status: 200, body: { conversationKey: UUID, nextBefore: null,
        messages: [{ ...message('source-event'), attachments }] } }), 'source-event', c => {
        if (!c.url.startsWith('/mobile/media/')) return undefined;
        const small = c.url.includes('preview=1');
        if (!small && failOnce && c.url.includes(attachments[0]!.sha256)) {
          failOnce = false;
          return { status: 503, body: {} };
        }
        return { status: 200, body: new Uint8Array([1]), headers: small ? { 'X-Instar-Media-Variant': 'preview' } : {} };
      });
      const requests = () => calls.filter(c => c.url.startsWith('/mobile/media/'));
      await vi.waitFor(() => expect(doc.querySelectorAll('.chat-files img')).toHaveLength(3), { timeout: 10_000 });
      expect(doc.querySelectorAll('.chat-picture-grid .chat-img-open')).toHaveLength(3);
      expect(requests().every(c => c.url.includes('preview=1'))).toBe(true);
      const preview = doc.querySelector<HTMLButtonElement>('[aria-label="Open b.png"]')!;
      preview.focus();
      preview.click();
      await vi.waitFor(() => expect(doc.querySelector('.sheet img')?.getAttribute('alt')).toBe('b.png'));
      const stage = doc.querySelector<HTMLElement>('.chat-picture-stage')!;
      const picture = doc.querySelector<HTMLElement>('.chat-picture')!;
      const win = doc.defaultView!;
      stage.dispatchEvent(new win.KeyboardEvent('keydown', { key: '+', bubbles: true }));
      expect(picture.style.width).toBe('150%');
      stage.dispatchEvent(new win.WheelEvent('wheel', { deltaY: -1 }));
      const zoom = () => doc.querySelector('.sheet output')?.textContent;
      expect(zoom()).toBe('180%');
      expect(stage.dispatchEvent(new win.WheelEvent('wheel', { ctrlKey: true, deltaY: -2, cancelable: true }))).toBe(false);
      expect(zoom()).toBe('184%');
      doc.querySelector<HTMLButtonElement>('[aria-label="Fit picture"]')!.click();
      expect(picture.style.width).toBe('100%');
      // jsdom supplies neither pointer capture nor a physical touch screen.
      stage.setPointerCapture = vi.fn();
      const point = (type: string, pointerId: number, clientX: number) =>
        stage.dispatchEvent(Object.assign(new win.MouseEvent(type, { clientX }), { pointerId }));
      point('pointerdown', 1, 20);
      point('pointerdown', 2, 60);
      point('pointermove', 2, 100);
      expect(picture.style.width).toBe('200%');
      stage.dispatchEvent(new win.KeyboardEvent('keydown', { key: '0', bubbles: true }));
      expect(picture.style.width).toBe('100%');
      expect(requests()).toHaveLength(4);
      expect(requests()[3]!.url).toContain('/mobile/media/' + attachments[1]!.sha256 + '?');
      expect(requests()[3]!.url).not.toContain('preview=1');

      const key = (key: string) => doc.activeElement!.dispatchEvent(new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      const more = doc.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!;
      more.focus();
      for (let i = 0; i < 4; i++) more.click();
      expect(zoom()).toBe('500%');
      expect(doc.activeElement).toBe(stage);
      key('-');
      expect(zoom()).toBe('333%');
      key('Escape');
      expect(doc.activeElement).toBe(preview);
      expect(requests()).toHaveLength(4);

      const other = doc.querySelector<HTMLButtonElement>('[aria-label="Open a.png"]')!;
      other.focus();
      other.click();
      key('+');
      expect(zoom()).toBe('100%');
      const retry = doc.querySelector<HTMLButtonElement>('.chat-picture .chat-file-load')!;
      await vi.waitFor(() => expect(retry.textContent).toContain('Retry'));
      expect(retry.parentElement!.style.width).toBe('100%');
      retry.click();
      await vi.waitFor(() => expect(doc.querySelector('.sheet img')?.getAttribute('alt')).toBe('a.png'));
      doc.querySelector<HTMLButtonElement>('[aria-label="Zoom in"]')!.click();
      expect(zoom()).toBe('150%');
      const less = doc.querySelector<HTMLButtonElement>('[aria-label="Zoom out"]')!;
      less.focus();
      less.click();
      expect(zoom()).toBe('100%');
      expect(doc.activeElement).toBe(doc.querySelector('.chat-picture-stage'));
      key('+');
      expect(zoom()).toBe('150%');
      key('Escape');
      expect(doc.activeElement).toBe(other);
    } finally { makeUrl.mockRestore(); }
  });

  it('a tapped picture is loaded before the small ones that still wait', async () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f'];
    const create = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:http://localhost:4040/x');
    const held = new Map<string, () => void>();
    const asked: string[] = [];
    try {
      const { doc } = await sourcePage(() => ({ status: 200, body: { conversationKey: UUID, nextBefore: null, messages: [
        { ...message('source-event'), attachments: names.map((n) => ({ sha256: n.repeat(64), filename: `${n}.png`, size: 9000, mediaType: 'image/png', kind: 'photo' })) },
      ] } }), 'source-event', (c) => {
        const hit = /^\/mobile\/media\/([a-f])\1{63}\?/.exec(c.url);
        if (!hit) return undefined;
        const small = new URL(c.url, 'http://localhost').searchParams.get('preview') === '1';
        asked.push(`${hit[1]}${small ? '' : ' whole'}`);
        const answer = { status: 200, body: new Uint8Array([1]), headers: small ? { 'X-Instar-Media-Variant': 'preview' } : {} };
        return hit[1] === 'a' ? answer : new Promise((resolve) => { held.set(hit[1]!, () => resolve(answer)); });
      });
      // The first ones are signed side by side, so their order is open; from here b, c and d hold every place.
      await vi.waitFor(() => expect([...asked].sort()).toEqual(['a', 'b', 'c', 'd']), { timeout: 10_000 });
      await vi.waitFor(() => expect(doc.querySelector('.chat-files img[alt="a.png"]')).toBeTruthy(), { timeout: 10_000 });
      (doc.querySelector('.chat-files button[aria-label="Open a.png"]') as HTMLButtonElement).click();
      held.get('b')!();
      await vi.waitFor(() => expect(asked).toHaveLength(6), { timeout: 10_000 });
      expect(asked.slice(4)).toEqual(['a whole', 'e']);
    } finally { create.mockRestore(); for (const go of held.values()) go(); }
  });

  it('hides the attachment entry when the connected server has not advertised it', async () => {
    const { doc } = await sourcePage(() => reply(['source-event']), 'source-event', undefined, false);
    await vi.waitFor(() => expect(doc.querySelector('.chat-title')?.textContent).toBe('Project planning'));
    expect([...doc.querySelectorAll('.chat-menu button')].some(button => button.textContent === 'Attachments')).toBe(false);
    expect(calls.some(c => c.url.includes('/attachments'))).toBe(false);
  });

  it('lists attachments on an explicit kind choice and signs the exact open with both tokens', async () => {
    const path = `/mobile/chat/app/${UUID}/attachments`;
    const replicaBinding = 'r'.repeat(80);
    const openToken = 'o'.repeat(80);
    const attachmentId = 'a'.repeat(64);
    const { doc, publicKey } = await sourcePage(() => reply(['source-event']), 'source-event', c => {
      if (c.url === path + '?kind=photo') return { status: 200, body: {
        v: 1, kind: 'photo', scope: 'local', coverage: 'local', replicaBinding, attachmentContext: 'x'.repeat(43), nextCursor: null,
        rows: [{ eventId: 'e1', messageId: 'm1', at: '2026-11-24T19:00:00Z', attachments: [
          { attachmentId, index: 0, kind: 'photo', filename: '<photo>.png', size: 658, mediaType: 'image/png', openToken },
        ] }],
      } };
      if (c.url.startsWith(path + '/' + attachmentId + '/content?')) return { status: 503 };
      return undefined;
    });
    const findButton = (label: string) => [...doc.querySelectorAll('button')].find(button => button.textContent === label);
    await vi.waitFor(() => expect(findButton('Attachments')).toBeTruthy());
    findButton('Attachments')!.click();
    expect(calls.some(c => c.url.startsWith(path))).toBe(false);
    findButton('Photos')!.click();
    await vi.waitFor(() => expect(doc.querySelector('.sheet .chat-file-name')?.textContent).toBe('<photo>.png'));
    const list = calls.find(c => c.url === path + '?kind=photo')!;
    expect(verifySigned(list, publicKey).ok).toBe(true);
    expect(calls.some(c => c.url.includes('/content?'))).toBe(false);
    findButton('Open')!.click();
    await vi.waitFor(() => expect(findButton('Retry')).toBeTruthy());
    const open = calls.find(c => c.url.startsWith(path + '/' + attachmentId + '/content?'))!;
    expect(verifySigned(open, publicKey).ok).toBe(true);
    expect(new URL(open.url, 'http://localhost').searchParams.get('replicaBinding')).toBe(replicaBinding);
    expect(new URL(open.url, 'http://localhost').searchParams.get('openToken')).toBe(openToken);
  });

  it('retains the incoming cursor and incomplete coverage when a sparse page is busy', async () => {
    const path = `/mobile/chat/app/${UUID}/attachments`;
    const visited: Array<string | null> = [];
    let busy = true;
    const { doc } = await sourcePage(() => reply(['source-event']), 'source-event', c => {
      if (!c.url.startsWith(path + '?')) return undefined;
      const cursor = new URL(c.url, 'http://localhost').searchParams.get('cursor');
      visited.push(cursor);
      if (cursor === 'one' && busy) { busy = false; return { status: 429, body: { error: 'attachment-browse-busy' } }; }
      const nextCursor = cursor === null ? 'one' : cursor === 'one' ? 'two' : cursor === 'two' ? 'three' : cursor === 'three' ? 'four' : null;
      return { status: 200, body: {
        v: 1, kind: 'photo', scope: 'local', coverage: cursor === null ? 'incomplete' : 'local',
        rows: [], nextCursor, replicaBinding: 'r'.repeat(80), attachmentContext: 'x'.repeat(43),
      } };
    });
    const button = (label: string) => [...doc.querySelectorAll('button')].find(node => node.textContent === label);
    await vi.waitFor(() => expect(button('Attachments')).toBeTruthy());
    button('Attachments')!.click();
    button('Photos')!.click();
    await vi.waitFor(() => expect(button('Retry')).toBeTruthy());
    expect(visited).toEqual([null, 'one']);
    button('Retry')!.click();
    await vi.waitFor(() => expect(button('Older')).toBeTruthy());
    expect(visited).toEqual([null, 'one', 'one', 'two', 'three']);
    button('Older')!.click();
    await vi.waitFor(() => expect(button('Refresh')).toBeTruthy());
    expect(visited).toEqual([null, 'one', 'one', 'two', 'three', 'four']);
    expect(doc.querySelector('.sheet [role="status"]')?.textContent).toContain('Some records could not be checked');
  });

  it('clears a populated idle attachment sheet when a fresh signed local read fails', async () => {
    const path = `/mobile/chat/app/${UUID}/attachments`;
    let denied = false;
    const { doc } = await sourcePage(
      () => denied ? { status: 403 } : reply(['source-event']),
      'source-event',
      c => c.url === path + '?kind=photo' ? { status: 200, body: {
        v: 1, kind: 'photo', scope: 'local', coverage: 'local', replicaBinding: 'r'.repeat(80), attachmentContext: 'x'.repeat(43), nextCursor: null,
        rows: [{ eventId: 'e1', messageId: 'm1', at: '2026-11-24T19:00:00Z', attachments: [
          { attachmentId: 'a'.repeat(64), index: 0, kind: 'photo', filename: 'private.png',
            size: 658, mediaType: 'image/png', openToken: 'o'.repeat(80) },
        ] }],
      } } : undefined,
    );
    const button = (label: string) => [...doc.querySelectorAll('button')].find(node => node.textContent === label);
    await vi.waitFor(() => expect(button('Attachments')).toBeTruthy());
    button('Attachments')!.click();
    button('Photos')!.click();
    await vi.waitFor(() => expect(doc.querySelector('.sheet .chat-file-name')?.textContent).toBe('private.png'));
    denied = true;
    bootContext.run(bootGeneration, () => dom.window.dispatchEvent(new dom.window.Event('focus')));
    await vi.waitFor(() => expect(doc.querySelector('.sheet')).toBeNull());
    expect(doc.body.textContent).not.toContain('private.png');
  });

  it('clears an idle attachment sheet only for a matching current-device refresh failure from another tab', async () => {
    const path = `/mobile/chat/app/${UUID}/attachments`;
    const { doc, publicKey } = await sourcePage(() => reply(['source-event']), 'source-event', c => {
      if (c.url !== path + '?kind=photo') return undefined;
      return { status: 200, body: {
        v: 1, kind: 'photo', scope: 'local', coverage: 'local', replicaBinding: 'r'.repeat(80), attachmentContext: 'x'.repeat(43), nextCursor: null,
        rows: [{ eventId: 'e1', messageId: 'm1', at: '2026-11-24T19:00:00Z', attachments: [
          { attachmentId: 'a'.repeat(64), index: 0, kind: 'photo', filename: 'follower-private.png',
            size: 658, mediaType: 'image/png', openToken: 'o'.repeat(80) },
        ] }],
      } };
    });
    const button = (label: string) => [...doc.querySelectorAll('button')].find(node => node.textContent === label);
    await vi.waitFor(() => expect(button('Attachments')).toBeTruthy());
    button('Attachments')!.click();
    button('Photos')!.click();
    await vi.waitFor(() => expect(doc.querySelector('.sheet .chat-file-name')?.textContent).toBe('follower-private.png'));
    const bd = await import('../../dashboard/console/browser-device.js');
    const channel = new BroadcastChannel('instar-chat');
    const failure = {
      type: 'attachment-access-unverified', ref: 'app:' + UUID, startedAt: Date.now(),
      machineId: 'm1', deviceId: 'dev-b1234567', keyHash: await bd.keyHashOf(publicKey),
    };
    try {
      channel.postMessage({ ...failure, machineId: 'other' });
      channel.postMessage({ ...failure, startedAt: 1 });
      await flush(30);
      expect(doc.querySelector('.sheet .chat-file-name')?.textContent).toBe('follower-private.png');
      channel.postMessage(failure);
      await vi.waitFor(() => expect(doc.querySelector('.sheet')).toBeNull());
      expect(doc.body.textContent).not.toContain('follower-private.png');
    } finally {
      channel.close();
    }
  });

  it('offers a manual Save and clears the sheet after a successful refresh with a changed server context', async () => {
    const path = `/mobile/chat/app/${UUID}/attachments`;
    let context = 'x'.repeat(43);
    const { doc } = await sourcePage(() => ({
      status: 200, body: { ...reply(['source-event']).body, attachmentContext: context },
    }), 'source-event', c => {
      if (c.url === path + '?kind=file') return { status: 200, body: {
        v: 1, kind: 'file', scope: 'local', coverage: 'local', nextCursor: null,
        replicaBinding: 'r'.repeat(80), attachmentContext: context,
        rows: [{ eventId: 'e1', messageId: 'm1', at: '2026-11-24T19:00:00Z', attachments: [
          { attachmentId: 'a'.repeat(64), index: 0, kind: 'file', filename: 'private.txt',
            size: 3, mediaType: 'text/plain', openToken: 'o'.repeat(80) },
        ] }],
      } };
      if (c.url.startsWith(path + '/')) return { status: 200, body: new Uint8Array([1, 2, 3]) };
      return undefined;
    });
    const button = (label: string) => [...doc.querySelectorAll('button')].find(node => node.textContent === label);
    const save = vi.spyOn(dom.window.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    try {
      await vi.waitFor(() => expect(button('Attachments')).toBeTruthy());
      button('Attachments')!.click();
      button('Files')!.click();
      await vi.waitFor(() => expect(button('Open')).toBeTruthy());
      button('Open')!.click();
      await vi.waitFor(() => expect(doc.querySelector('.sheet a[download]')?.textContent).toBe('Save private.txt'));
      expect(save).not.toHaveBeenCalled();
      context = 'z'.repeat(43);
      bootContext.run(bootGeneration, () => dom.window.dispatchEvent(new dom.window.Event('focus')));
      await vi.waitFor(() => expect(doc.querySelector('.sheet')).toBeNull());
      expect(revoke).toHaveBeenCalled();
    } finally {
      save.mockRestore();
      revoke.mockRestore();
    }
  });

  it('clears an open sheet when a successful pooled fallback cannot verify local attachment access', async () => {
    const path = `/mobile/chat/app/${UUID}/attachments`;
    const ref = 'app:' + UUID;
    const { doc, chatPage } = await sourcePage(() => reply(['source-event']), 'source-event', c => {
      if (c.url !== path + '?kind=photo') return undefined;
      return { status: 200, body: {
        v: 1, kind: 'photo', scope: 'local', coverage: 'local', nextCursor: null,
        replicaBinding: 'r'.repeat(80), attachmentContext: 'x'.repeat(43),
        rows: [{ eventId: 'e1', messageId: 'm1', at: '2026-11-24T19:00:00Z', attachments: [
          { attachmentId: 'a'.repeat(64), index: 0, kind: 'photo', filename: 'private-fallback.png',
            size: 658, mediaType: 'image/png', openToken: 'o'.repeat(80) },
        ] }],
      } };
    });
    const button = (label: string) => [...doc.querySelectorAll('button')].find(node => node.textContent === label);
    await vi.waitFor(() => expect(button('Attachments')).toBeTruthy());
    button('Attachments')!.click();
    button('Photos')!.click();
    await vi.waitFor(() => expect(doc.querySelector('.sheet .chat-file-name')?.textContent).toBe('private-fallback.png'));
    const before = calls.length;
    await chatPage!.runTask({ ref, mode: 'fallback' });
    expect(calls.slice(before).some(c => c.url.includes('/messages') && c.url.includes('scope=pool'))).toBe(true);
    expect(doc.querySelector('.sheet')).toBeNull();
    expect(doc.body.textContent).not.toContain('private-fallback.png');
  });

  it('opens an older search hit in the current conversation', async () => {
    const ref = 'app:' + UUID;
    const { doc } = await sourcePage(c => c.url.includes('before=') ? reply(['earlier-hit']) : reply(['source-event'], 'older'),
      'source-event', c => c.url.startsWith('/mobile/conversations/search?') ? { status: 200, body: {
        ref, results: [{ ref, platform: 'app', title: 'Workshop', messageId: 'earlier-hit', snippet: 'Later discussion' }],
      } } : undefined);
    await vi.waitFor(() => expect(doc.querySelector('[data-id="source-event"]')).toBeTruthy());
    const panel = doc.querySelector<HTMLDetailsElement>('.chat-open .chat-search-panel');
    expect(panel).not.toBeNull();
    panel!.open = true;
    panel!.querySelector<HTMLInputElement>('.chat-search-input')!.value = 'discussion';
    panel!.querySelector<HTMLButtonElement>('.chat-search-form button')!.click();
    await vi.waitFor(() => expect(panel!.querySelector('.chat-search-results a')).toBeTruthy());
    panel!.querySelector<HTMLAnchorElement>('.chat-search-results a')!.click();
    expect(panel!.open).toBe(false);
    await vi.waitFor(() => expect(doc.querySelector('[data-id="earlier-hit"].chat-flash')).toBeTruthy());
  });

  it('jumps without words to the local evening before the next midnight on an earlier page', async () => {
    const { doc } = await sourcePage(c => {
      const older = c.url.includes('before=');
      const result = older ? reply(['evening']) : reply(['source-event'], 'older');
      result.body.messages[0].at = new Date(2032, 6, older ? 9 : 10, older ? 23 : 0, older ? 59 : 0).toISOString();
      return result;
    });
    await vi.waitFor(() => expect(doc.querySelector('[data-id="source-event"]')).toBeTruthy());
    const day = doc.querySelector<HTMLInputElement>('.chat-open input[aria-label="Jump to date"]');
    expect(day).not.toBeNull();
    day!.closest('details')!.open = true;
    day!.value = '2032-07-09';
    day!.form!.querySelector('button')!.click();
    await vi.waitFor(() => expect(doc.querySelector('[data-id="evening"].chat-flash')).toBeTruthy());
    expect(calls.some(c => c.url.startsWith('/mobile/conversations/search?'))).toBe(false);
  });

  it('finds an event id on a later page through signed reads, with explicit continued search', async () => {
    const { doc, publicKey } = await sourcePage(c => {
      const cursor = new URL(c.url, 'http://localhost').searchParams.get('before');
      const n = cursor ? Number(cursor) : 0;
      return n === 7 ? reply(['source-event']) : reply([`event-${n}`], String(n + 1));
    });
    await vi.waitFor(() => expect(doc.querySelector('.chat-source-target')?.textContent).toContain('More history is available'));
    expect(calls.filter(c => c.url.includes('/messages?'))).toHaveLength(6);
    (doc.querySelector('.chat-source-target button') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(doc.querySelector('[data-id="source-event"]')?.classList.contains('chat-flash')).toBe(true));
    expect(doc.querySelector('.chat-source-target')?.textContent).toContain('Original message');
    for (const call of calls.filter(c => c.url.includes('/messages?'))) expect(verifySigned(call, publicKey).ok).toBe(true);
  });

  it.each(['exhausted', 'failed', 'stalled'])('distinguishes %s history without retrying it silently', async kind => {
    const { doc } = await sourcePage(c => {
      if (!c.url.includes('before=')) return reply(['new'], kind === 'exhausted' ? null : '1');
      return kind === 'failed' ? { status: 500 } : reply(['new'], '1');
    });
    const expected = kind === 'exhausted' ? 'not in the available history' : 'Could not read earlier messages';
    await vi.waitFor(() => expect(doc.querySelector('.chat-source-target')?.textContent).toContain(expected));
    expect(calls.filter(c => c.url.includes('/messages?'))).toHaveLength(kind === 'exhausted' ? 1 : 2);
    expect((doc.querySelector('.chat-source-target button') as HTMLButtonElement).hidden).toBe(kind === 'exhausted');
  });

  it('finds a target even if the response repeats its history cursor', async () => {
    const { doc } = await sourcePage(c => c.url.includes('before=') ? reply(['source-event'], '1') : reply(['new'], '1'));
    await vi.waitFor(() => expect(doc.querySelector('[data-id="source-event"]')?.classList.contains('chat-flash')).toBe(true));
    expect(doc.querySelector('.chat-source-target')?.textContent).not.toContain('Could not read');
  });

  it('does not mistake a manual history request for a failed source read', async () => {
    let finish: ((value: any) => void) | undefined;
    let olderCalls = 0;
    const { doc } = await sourcePage(c => {
      if (!c.url.includes('before=')) return reply(['new'], '1');
      return ++olderCalls === 1 ? new Promise(resolve => { finish = resolve; }) : reply(['other-message'], '2');
    });
    await vi.waitFor(() => expect(finish).toBeDefined());
    // Dispatch represents navigation arriving while the source read is still in flight.
    doc.querySelector('.chat-earlier')!.dispatchEvent(new dom.window.Event('click'));
    await vi.waitFor(() => expect(doc.querySelector('[data-id="other-message"]')).toBeTruthy());
    finish!(reply(['source-event'])); await flush(50);
    expect(doc.querySelector('.chat-source-target')?.textContent).toContain('navigation paused');
    expect(doc.querySelector('[data-id="source-event"]')).toBeNull();
    expect(doc.querySelector('.chat-source-target')?.textContent).not.toContain('Could not read');
  });

  it('keeps the draft and ignores a superseded source read on the same conversation', async () => {
    let finish: ((value: any) => void) | undefined;
    const { doc } = await sourcePage(c => c.url.includes('before=') ? new Promise(resolve => { finish = resolve; }) : reply(['new-target'], '1'));
    await vi.waitFor(() => expect(finish).toBeDefined());
    const composer = doc.querySelector('.chat-compose textarea') as HTMLTextAreaElement || doc.querySelector('textarea') as HTMLTextAreaElement;
    expect(composer).toBeTruthy(); composer.value = 'Keep this unsent draft';
    dom.window.location.hash = `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}&m=new-target`;
    await vi.waitFor(() => expect(doc.querySelector('[data-id="new-target"]')?.classList.contains('chat-flash')).toBe(true));
    finish!(reply(['source-event'])); await flush(50);
    expect(doc.querySelector('textarea')).toBe(composer);
    expect(composer.value).toBe('Keep this unsent draft');
    expect(doc.querySelector('[data-id="source-event"]')).toBeNull();
    expect(calls.filter(c => c.url.includes('/messages?') && !c.url.includes('before='))).toHaveLength(1);
  });

  it('honors the signed reader refusal instead of presenting source content', async () => {
    const { doc } = await sourcePage(() => ({ status: 404 }));
    await vi.waitFor(() => expect(doc.body.textContent).toContain('This conversation is not here any more.'));
    expect(doc.querySelector('.chat-bubble')).toBeNull();
    expect((doc.querySelector('.chat-source-target') as HTMLElement).hidden).toBe(true);
  });

  it('a pasted screenshot and files dropped on the open conversation join the tray; a text paste and a link drag do not (Telegram parity M6/M7)', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: new Date().toISOString(), lastPreview: '' }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [], nextBefore: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('textarea.chat-compose')).toBeTruthy(), { interval: 5 });
    const W = dom.window as unknown as { File: typeof File; Event: typeof Event };
    const box = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    const send = doc.querySelector('button.chat-send') as HTMLButtonElement;
    const chips = () => [...doc.querySelectorAll('.chat-file-chip')].map((n) => n.firstChild?.textContent ?? '');
    const fire = (target: Element, type: string, key: 'clipboardData' | 'dataTransfer', data: unknown) => {
      const ev = new W.Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(ev, key, { value: data });
      target.dispatchEvent(ev);
      return ev;
    };
    // A text paste is left to the browser.
    const textPaste = fire(box, 'paste', 'clipboardData', { files: [], items: [{ kind: 'string' }] });
    expect(textPaste.defaultPrevented).toBe(false);
    expect(chips()).toEqual([]);
    // A screenshot paste (a nameless image.png) joins the tray under a readable name.
    const shot = new W.File([new Uint8Array([1, 2, 3])], 'image.png', { type: 'image/png' });
    const imgPaste = fire(box, 'paste', 'clipboardData', { files: [shot] });
    expect(imgPaste.defaultPrevented).toBe(true);
    expect(chips()).toHaveLength(1);
    expect(chips()[0]).toMatch(/^Pasted image \d\d\.\d\d\.\d\d\.png · /);
    expect(send.disabled).toBe(false);
    // A link drag is not ours: the drop is not taken.
    const msgs = doc.querySelector('.chat-messages')!;
    const linkDrop = fire(msgs, 'drop', 'dataTransfer', { types: ['text/uri-list'], files: [] });
    expect(linkDrop.defaultPrevented).toBe(false);
    // Files dragged over the messages light the composer, and the drop adds them.
    fire(msgs, 'dragenter', 'dataTransfer', { types: ['Files'], files: [] });
    expect(doc.querySelector('.chat-composer')!.classList.contains('dropping')).toBe(true);
    const doc1 = new W.File([new Uint8Array([4])], 'notes.pdf', { type: 'application/pdf' });
    const drop = fire(msgs, 'drop', 'dataTransfer', { types: ['Files'], files: [doc1] });
    expect(drop.defaultPrevented).toBe(true);
    expect(doc.querySelector('.chat-composer')!.classList.contains('dropping')).toBe(false);
    expect(chips().map((c) => c.split(' · ')[0])).toEqual([expect.stringMatching(/^Pasted image /), 'notes.pdf']);
    // Removing a chip keeps the other.
    (doc.querySelector('.chat-unpick') as HTMLButtonElement).click();
    expect(chips().map((c) => c.split(' · ')[0])).toEqual(['notes.pdf']);
  });
});

it('an obsolete list401 status answer cannot delete the key or repaint after disposal', async () => {
  const idb = fakeIndexedDB();
  const bd = await import('../../dashboard/console/browser-device.js');
  const { keyPair, publicKey } = await bd.generateDeviceKey();
  idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
  let resolveStatus!: (v: { status: number; body: unknown }) => void;
  const statusWait = new Promise<{ status: number; body: unknown }>(resolve => { resolveStatus = resolve; });
  const { doc } = await boot(c => {
    if (c.url.startsWith('/mobile/browser-devices/status?keyHash=')) return statusWait;
    if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
    if (c.url.startsWith('/mobile/conversations?')) return { status: 401, body: {} };
    return undefined;
  }, '#/work/chats', idb);
  await vi.waitFor(async () => {
    if (!calls.some(c => c.url.includes('status?keyHash='))) await flush();
    expect(calls.some(c => c.url.includes('status?keyHash='))).toBe(true);
  }, { timeout: 10_000, interval: 10 });
  expect(calls.some(c => c.url.includes('status?keyHash='))).toBe(true);
  disposePage();
  const before = doc.body.textContent;
  resolveStatus({ status: 200, body: { ...STATUS, key: { state: 'revoked' } } });
  for (let i = 0; i < 8; i++) await flush();
  expect(idb.stores.get('device')!.has('m1')).toBe(true);
  expect(doc.body.textContent).toBe(before);
});

describe('durable send admission', () => {
  it('keeps the actual draft and starts no send when durable admission fails', async () => {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const { doc } = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: new Date().toISOString() }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [], nextBefore: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      if (c.url === `/mobile/chat/app/${UUID}` && c.method === 'POST') return { status: 200, body: { ok: true, messageId: 'should-not-send', deliveryState: 'delivered' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('textarea.chat-compose')).toBeTruthy(), { interval: 5 });
    const box = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    expect(box).not.toBeNull();
    box.value = 'Keep my offline draft';
    box.dispatchEvent(new dom.window.Event('input'));
    idb.open = () => { throw new DOMException('The disk is full', 'QuotaExceededError'); };
    const send = doc.querySelector('button.chat-send') as HTMLButtonElement;
    send.click();
    expect(send.disabled).toBe(true);
    // The click handler re-enables the original button in finally, after admission ends.
    await vi.waitFor(() => expect(send.disabled).toBe(false));
    expect(box.value).toBe('Keep my offline draft');
    expect(calls.filter((c) => c.url === `/mobile/chat/app/${UUID}` && c.method === 'POST')).toHaveLength(0);
  });
  it('opens the exact card from a live app chat without relying on project summaries', async () => {
    const { doc, page } = await activeDraftPage(c => {
      if (c.url === '/work-board?forConversation=' + UUID) return { status: 200, body: { conversationKey: UUID, cardId: 'wc_0123456789abcdef' } };
    });
    await vi.waitFor(() => expect(doc.querySelector('.chat-open-card')?.getAttribute('href')).toBe('#/work/board?card=wc_0123456789abcdef'));
    const events = `/mobile/chat/app/${UUID}/events?cursor=c1`;
    await page.historyRequest(page.view, events, async () => ({ ok: false, status: 503 }));
    expect(doc.querySelector('.chat-open-card')?.getAttribute('href')).toBe('#/work/board?card=wc_0123456789abcdef');
    await page.historyRequest(page.view, events, async () => ({ ok: false, status: 403 }));
    expect(doc.querySelector('.chat-open-card')).toBeNull();
  });

  async function activeDraftPage(override?: (c: Call) => any) {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const opened = await boot((c) => {
      const overridden = override?.(c); if (overridden !== undefined) return overridden;
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: new Date().toISOString() }], nextCursor: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return { status: 200, body: { conversationKey: UUID, messages: [], nextBefore: null } };
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return { status: 200, body: { events: [], cursor: 'c1' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    const { getConsoleOutbox } = await import('../../dashboard/console/outbox-runner.js');
    await vi.waitFor(() => expect(getConsoleOutbox()?.record?.deviceId).toBe('dev-b1234567'));
    const controller = getConsoleOutbox()!;
    return { ...opened, controller };
  }

  it('preserves a newer draft and file tray while an earlier captured send finishes durable admission', async () => {
    const { doc, controller } = await activeDraftPage();
    Object.defineProperty(dom.window.navigator, 'onLine', { configurable: true, value: false });
    const original = controller.store.admit.bind(controller.store);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const admission = vi.spyOn(controller.store, 'admit').mockImplementation(async (...args: any[]) => { await gate; return original(...args); });
    const composer = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    const paste = (file: NodeFile) => {
      const ev = new dom.window.Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'clipboardData', { value: { files: [file] } }); composer.dispatchEvent(ev);
    };
    const firstBytes = Buffer.from('old selected file bytes');
    const oldFile = new NodeFile([firstBytes], 'old-note.txt', { type: 'text/plain' });
    const newFile = new NodeFile(['new selected bytes'], 'new-note.txt', { type: 'text/plain' });
    composer.value = 'The original captured send'; composer.dispatchEvent(new dom.window.Event('input')); paste(oldFile);
    (doc.querySelector('button.chat-send') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(admission).toHaveBeenCalledTimes(1));
    expect(await controller.store.list(controller.session, controller.record)).toEqual([]);
    composer.value = 'A newer draft I am still writing'; composer.dispatchEvent(new dom.window.Event('input')); paste(newFile);
    expect([...doc.querySelectorAll('.chat-file-chip')].map((n) => n.firstChild?.textContent?.split(' · ')[0])).toEqual(['old-note.txt', 'new-note.txt']);
    release();
    await vi.waitFor(() => expect([...doc.querySelectorAll('.chat-file-chip')].map((n) => n.firstChild?.textContent?.split(' · ')[0])).toEqual(['new-note.txt']));
    expect(doc.querySelector('textarea.chat-compose')).toBe(composer);
    expect(composer.value).toBe('A newer draft I am still writing');
    const saved = await controller.store.list(controller.session, controller.record);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ text: 'The original captured send', files: [{ filename: 'old-note.txt', size: firstBytes.length, sha256: crypto.createHash('sha256').update(firstBytes).digest('hex') }] });
    expect(new TextDecoder().decode(await controller.store.part(controller.session, controller.record, saved[0], 0, 0))).toBe(firstBytes.toString());
    expect(calls.filter((c) => c.method === 'POST' && (c.url === `/mobile/chat/app/${UUID}` || c.url === '/mobile/media/uploads'))).toHaveLength(0);
  });

  it.each(['cancel', 'secret drop'])('does not admit credential-shaped text while its choice is open or after %s', async (choice) => {
    const { doc, controller } = await activeDraftPage();
    const admission = vi.spyOn(controller.store, 'admit');
    const composer = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    composer.value = 'my key is ghp_' + 'A'.repeat(36); composer.dispatchEvent(new dom.window.Event('input'));
    const send = doc.querySelector('button.chat-send') as HTMLButtonElement;
    send.click();
    expect(send.disabled).toBe(true);
    await vi.waitFor(() => expect(doc.body.textContent).toContain('This looks like a password or key.'));
    expect(admission).not.toHaveBeenCalled();
    expect(await controller.store.list(controller.session, controller.record)).toEqual([]);
    if (choice === 'cancel') (doc.querySelector('.sheet-close') as HTMLButtonElement).click();
    else ([...doc.querySelectorAll('button')].find((b) => b.textContent === 'Use a Secret Drop link') as HTMLButtonElement).click();
    // The click handler re-enables the original button in finally, after admission ends.
    await vi.waitFor(() => expect(send.disabled).toBe(false));
    expect(admission).not.toHaveBeenCalled();
    expect(await controller.store.list(controller.session, controller.record)).toEqual([]);
    expect(calls.filter((c) => c.method === 'POST' && (c.url === `/mobile/chat/app/${UUID}` || c.url === '/mobile/media/uploads'))).toHaveLength(0);
  });

  it('offers exact local file copies for an expired held send without discarding it or the current draft', async () => {
    const { doc, controller, page } = await activeDraftPage();
    Object.defineProperty(dom.window.navigator, 'onLine', { configurable: true, value: false });
    page.releaseLeadership();
    await vi.waitFor(() => expect(controller.running).toBeNull());
    const bd = await import('../../dashboard/console/browser-device.js');
    const original = new Uint8Array([0, 1, 2, 255, 127, 42]);
    const selected = new NodeFile([original], 'held-original.bin', { type: 'application/octet-stream' });
    const saved = await controller.store.admit(controller.session, controller.record, {
      requestId: bd.newRequestId(Date.now()), ref: `app:${UUID}`, path: `/mobile/chat/app/${UUID}`,
      actor: controller.record, text: 'Expired original with retained file bytes', phase: 'held', holdCode: 'expired',
      reason: 'The original upload expired. Your file is still saved.', stopEvidence: 'unmatched', recoveryGeneration: STATUS.outbox.recoveryGeneration,
    }, [selected], { chunkBytes: STATUS.limits.chunkBytes, maxMessageBytes: STATUS.limits.maxMessageBytes });
    await controller.refreshView();
    const composer = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    composer.value = 'A different current draft'; composer.dispatchEvent(new dom.window.Event('input'));
    let captured: Blob | undefined;
    const url = 'blob:http://localhost:4040/held-file-copy';
    const create = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob: Blob) => { captured = blob; return url; });
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const networkBefore = calls.length;
    try {
      const save = [...doc.querySelectorAll('button')].find((b) => b.textContent === 'Save file copies') as HTMLButtonElement;
      expect(save).toBeTruthy(); save.click();
      await vi.waitFor(() => expect(doc.querySelector('a[download="held-original.bin"]')).toBeTruthy());
      const link = doc.querySelector('a[download="held-original.bin"]') as HTMLAnchorElement;
      expect(link.textContent).toBe('Save held-original.bin'); expect(link.href).toBe(url);
      expect(captured).toBeDefined();
      expect(new Uint8Array(await captured!.arrayBuffer())).toEqual(original);
      expect((await controller.store.get(controller.session, controller.record, saved.requestId))?.requestId).toBe(saved.requestId);
      expect(composer.value).toBe('A different current draft');
      expect(calls).toHaveLength(networkBefore);
      (doc.querySelector('.sheet-close') as HTMLButtonElement).click();
      expect(revoke).toHaveBeenCalledWith(url);
      expect(doc.querySelector('[role="dialog"]')).toBeNull();
    } finally { create.mockRestore(); revoke.mockRestore(); }
  });

  it('keeps removal open with a retry message when the saved-copy snapshot is stale', async () => {
    const { doc, controller } = await activeDraftPage();
    Object.defineProperty(dom.window.navigator, 'onLine', { configurable: true, value: false });
    const bd = await import('../../dashboard/console/browser-device.js');
    const saved = await controller.store.admit(controller.session, controller.record, {
      requestId: bd.newRequestId(Date.now()), ref: `app:${UUID}`, path: `/mobile/chat/app/${UUID}`,
      actor: controller.record, text: 'Keep this saved copy unless removal succeeds', phase: 'held', holdCode: 'unknown',
      reason: 'Check the conversation.', stopEvidence: 'unmatched', recoveryGeneration: STATUS.outbox.recoveryGeneration,
    }, [], { chunkBytes: STATUS.limits.chunkBytes, maxMessageBytes: STATUS.limits.maxMessageBytes });
    await controller.refreshView();
    const remove = vi.spyOn(controller, 'remove').mockResolvedValue(false);
    ([...doc.querySelectorAll('button')].find((b) => b.textContent === 'Remove saved copy') as HTMLButtonElement).click();
    const confirm = [...doc.querySelectorAll('button')].find((b) => b.textContent === 'Remove this saved copy') as HTMLButtonElement;
    confirm.click(); await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1)); await flush();
    const dialog = doc.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.textContent).toMatch(/changed|retry|try again|could not|not removed/i);
    expect(confirm.disabled).toBe(false);
    expect((await controller.store.get(controller.session, controller.record, saved.requestId))?.requestId).toBe(saved.requestId);
    expect(calls.filter((c) => c.method === 'POST' && c.url === `/mobile/chat/app/${UUID}`)).toHaveLength(0);
  });

  it('keeps Updating through actual registered reconnect event pages without remounting the newer composer', async () => {
    let armed = false;
    let releaseSecond!: (value: any) => void;
    const eventReads: string[] = [];
    const opened = await activeDraftPage((c) => {
      if (!armed || !c.url.startsWith(`/mobile/chat/app/${UUID}/events`)) return undefined;
      eventReads.push(c.url);
      if (c.url.includes('cursor=after-hundred')) return new Promise((resolve) => { releaseSecond = resolve; });
      return { status: 200, body: {
        events: Array.from({ length: 100 }, (_, i) => ({ kind: 'message', eventId: `catchup-${i}`, messageId: `catchup-message-${i}`, role: 'agent', text: `Actual update ${i}`, at: new Date().toISOString() })),
        cursor: 'after-hundred',
      } };
    });
    const { doc, page } = opened;
    page.releaseLeadership();
    const composer = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    composer.value = 'A newer draft during real catch-up'; composer.dispatchEvent(new dom.window.Event('input'));
    const selected = new NodeFile(['retained selected bytes'], 'catchup-file.txt', { type: 'text/plain' });
    const pasted = new dom.window.Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasted, 'clipboardData', { value: { files: [selected] } }); composer.dispatchEvent(pasted);
    armed = true;
    dom.window.dispatchEvent(new dom.window.Event('offline'));
    dom.window.dispatchEvent(new dom.window.Event('online'));
    await vi.waitFor(() => expect(releaseSecond).toBeDefined());
    const line = doc.querySelector('.net-line') as HTMLElement;
    expect(line.dataset.mode).toBe('updating'); expect(line.hidden).toBe(false);
    expect(doc.querySelector('textarea.chat-compose')).toBe(composer);
    expect(composer.value).toBe('A newer draft during real catch-up');
    expect(doc.querySelector('.chat-file-chip')?.textContent).toContain('catchup-file.txt');
    await globalThis.fetch('/health');
    expect(line.dataset.mode).toBe('updating');
    releaseSecond({ status: 200, body: { events: [], cursor: 'caught-up' } });
    await vi.waitFor(() => expect(line.dataset.mode).toBe('fresh'));
    expect(line.hidden).toBe(true);
    expect(eventReads.some((url) => url.includes('cursor=after-hundred'))).toBe(true);
    expect(doc.querySelector('textarea.chat-compose')).toBe(composer);
    expect(composer.value).toBe('A newer draft during real catch-up');
    expect(doc.querySelector('.chat-file-chip')?.textContent).toContain('catchup-file.txt');
    expect(calls.filter((c) => c.method === 'POST' && c.url === `/mobile/chat/app/${UUID}`)).toHaveLength(0);
  });

  it('keeps a newer composer draft until the person explicitly replaces it with saved text', async () => {
    const { doc, controller } = await activeDraftPage();
    Object.defineProperty(dom.window.navigator, 'onLine', { configurable: true, value: false });
    const bd = await import('../../dashboard/console/browser-device.js');
    await controller.store.admit(controller.session, controller.record, {
      requestId: bd.newRequestId(Date.now()), ref: `app:${UUID}`, path: `/mobile/chat/app/${UUID}`,
      actor: controller.record, text: 'Earlier held saved text', phase: 'held', holdCode: 'unknown',
      reason: 'Check the conversation before making a new send.', stopEvidence: 'unmatched', recoveryGeneration: STATUS.outbox.recoveryGeneration,
    }, [], { chunkBytes: STATUS.limits.chunkBytes, maxMessageBytes: STATUS.limits.maxMessageBytes });
    await controller.refreshView();
    const composer = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    composer.value = 'A newer unsent draft'; composer.dispatchEvent(new dom.window.Event('input'));
    const selected = new NodeFile(['new file content'], 'newer-file.txt', { type: 'text/plain' });
    const pasted = new dom.window.Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasted, 'clipboardData', { value: { files: [selected] } }); composer.dispatchEvent(pasted);
    const useSaved = () => ([...doc.querySelectorAll('button')].find((b) => b.textContent === 'Use text in composer') as HTMLButtonElement).click();
    useSaved();
    expect(composer.value).toBe('A newer unsent draft');
    const keep = [...doc.querySelectorAll('button')].find((b) => b.textContent === 'Keep current draft') as HTMLButtonElement;
    expect(keep).toBeTruthy(); keep.click();
    expect(composer.value).toBe('A newer unsent draft');
    useSaved(); expect(composer.value).toBe('A newer unsent draft');
    const replace = [...doc.querySelectorAll('button')].find((b) => b.textContent === 'Use saved text') as HTMLButtonElement;
    expect(replace).toBeTruthy(); replace.click();
    expect(composer.value).toBe('Earlier held saved text');
    expect(doc.querySelector('textarea.chat-compose')).toBe(composer);
    expect(doc.querySelector('.chat-file-chip')?.textContent).toContain('newer-file.txt');
    expect(calls.filter((c) => c.method === 'POST' && c.url === `/mobile/chat/app/${UUID}`)).toHaveLength(0);
  });

});


describe('definitive reconnect startup outcomes', () => {
  it.each([503, 401, 403])('finishes catch-up after network Retry receives definitive HTTP %i', async (status) => {
    let current: 'network' | 'definite' = 'network';
    const opened = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) {
        if (current === 'network') throw new TypeError('Network unavailable');
        return { status, body: { error: status === 503 ? 'browser-devices-off' : 'refused' } };
      }
      return undefined;
    });
    await vi.waitFor(() => expect(opened.page?.startOutcome).toBe('network'));
    expect(opened.doc.body.textContent).toContain("Couldn't reach the agent");
    current = 'definite';
    expect(await opened.page.reconnectPage()).toBe(true);
    expect(opened.page.startOutcome).toBe('definite');
    if (status === 503) expect(opened.doc.body.textContent).toContain('Conversations in the dashboard are switched off');
    expect(calls.filter((c) => c.method === 'POST' && c.url.startsWith('/mobile/chat/'))).toHaveLength(0);
  });

  it('does not call a still-unreachable startup a completed catch-up', async () => {
    const opened = await boot((c) => {
      if (c.url.startsWith('/mobile/browser-devices/status')) throw new TypeError('Network unavailable');
      return undefined;
    });
    await vi.waitFor(() => expect(opened.page?.startOutcome).toBe('network'));
    expect(await opened.page.reconnectPage()).toBe(false);
  });

  it('a delayed revoked-other-machine answer cannot delete a replacement enrollment', async () => {
    const idb = fakeIndexedDB(); const bd = await import('../../dashboard/console/browser-device.js');
    const oldKeys = await bd.generateDeviceKey(); const newKeys = await bd.generateDeviceKey();
    const old = { machineId: 'm1', deviceId: 'old-device', host: 'localhost:4040', status: 'active', ...oldKeys, keyHash: await bd.keyHashOf(oldKeys.publicKey) };
    const replacement = { machineId: 'm1', deviceId: 'replacement-device', host: 'localhost:4040', status: 'active', ...newKeys, keyHash: await bd.keyHashOf(newKeys.publicKey) };
    idb.stores.set('device', new Map([['m1', old]]));
    let finish!: (value: any) => void;
    const opened = await boot((c) => {
      if (c.url.startsWith(`/mobile/browser-devices/status?keyHash=${old.keyHash}`)) return new Promise((resolve) => { finish = resolve; });
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: { ...STATUS, machineId: 'm2' } };
      return undefined;
    }, '#/work/chats', idb);
    await vi.waitFor(() => expect(finish).toBeDefined());
    idb.stores.get('device')!.set('m1', replacement);
    finish({ status: 200, body: { ...STATUS, machineId: 'm2', key: { state: 'revoked' } } });
    await vi.waitFor(() => expect(opened.doc.body.textContent).toContain('identity changed while it was being checked'));
    expect(idb.stores.get('device')!.get('m1')?.keyHash).toBe(replacement.keyHash);
  });
});

describe('interactive chat history explanations', () => {
  function savedCount(idb: ReturnType<typeof fakeIndexedDB>) {
    const epochs = idb.databases.get('instar-chat-outbox')?.stores.get('epochs');
    return epochs && [...epochs.keys()].filter(key => key.startsWith('history:')).length;
  }

  async function openHistory(history: (call: Call) => Promise<{ status: number; body?: unknown }> | { status: number; body?: unknown }) {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const opened = await boot(c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans', lastActivity: new Date().toISOString(), lastPreview: '' }], nextCursor: null } };
      // These cases are about the read over all computers. The opening also asks its own computer alone, which has no answer here.
      if (c.url.startsWith(`/mobile/chat/app/${UUID}/messages`)) return c.url.includes('scope=pool') ? history(c) : { status: 503 };
      if (c.url.includes('/events')) return { status: 200, body: { events: [], cursor: 'c1' } };
      return undefined;
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    // Even intentionally unresolved reads must have reached the signed request.
    await vi.waitFor(() => expect(calls.some(c => c.url.startsWith(`/mobile/chat/app/${UUID}/messages`) && c.url.includes('scope=pool'))).toBe(true));
    return opened;
  }

  it('a late alert with a valid dashboard token cannot show saved history for a revoked Chats device', async () => {
    const row = { eventId: 'saved', role: 'agent', at: new Date().toISOString(), text: 'Hidden garden plan' };
    const { page, idb } = await openHistory(() => ({ status: 200, body: { messages: [row] } }));
    await vi.waitFor(() => expect(savedCount(idb)).toBe(1));
    expect((await page.saved.read(page.device.record, 'app:' + UUID)).rows[0].text).toBe(row.text);
    let answer!: () => void;
    const held = new Promise<void>(resolve => { answer = resolve; });
    let checks = 0;
    const { doc } = await boot(async c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) {
        if (c.url.includes('keyHash=')) return { status: 200, body: { ...STATUS, key: { state: 'revoked' } } };
        // Let the navigation probe finish. Hold the Chats page's own check.
        if (++checks > 1) await held;
        return { status: 200, body: STATUS };
      }
    }, '#/work/chats?alert=1&c=' + encodeURIComponent('app:' + UUID), idb);
    await vi.waitFor(() => expect(checks).toBeGreaterThan(1));
    await flush(500);
    expect(doc.body.textContent).not.toContain(row.text);
    answer();
    // The background sender asks the same question and may remove the revoked key first. Then the page offers a new setup.
    await vi.waitFor(() => expect(doc.body.textContent).toMatch(/could not confirm access to Chats|Set up this browser/));
    expect(doc.body.textContent).not.toContain(row.text);
    expect(doc.querySelector('[data-saved-id], .saved-list, .chat-compose')).toBeNull();
    expect(calls.some(c => c.url.startsWith('/mobile/chat/') || c.url.startsWith('/mobile/conversations') ||
      c.url === '/docs/_dashboard/session' || c.url === '/mobile/device/reply-alerts')).toBe(false);
    expect(localStorage.getItem('instar_token')).toBe('tok');
  });

  it('keeps captionless photos and file labels in a saved thread with fixed picture space', async () => {
    const { page } = await openHistory(() => ({ status: 200, body: { messages: [] } }));
    const { savedRows, savedThread } = await import('../../dashboard/console/saved-chats.js');
    const { bubble } = await import('../../dashboard/console/chats-model.js');
    const at = new Date().toISOString();
    const rows = savedRows([
      bubble('app', { eventId: 'sky', at, attachments: [{ filename: 'sky.png', sha256: 'a'.repeat(64),
        mediaType: 'image/png', kind: 'photo', width: 400, height: 200, size: 800 }] }),
      bubble('app', { eventId: 'map', at, attachments: [{ filename: 'map.pdf', sha256: 'b'.repeat(64),
        mediaType: 'application/pdf', kind: 'file', size: 123 }] }),
    ]);
    expect(rows.map((row: any) => row.id)).toEqual(['sky', 'map']);
    expect(rows[0].attachments[0]).toMatchObject({ kind: 'photo', width: 400, height: 200 });
    rows[0].attachments[0].preview = new Uint8Array([1]);
    const { messages } = savedThread({ rows, at }, true, () => {}, page.saved);
    const img = messages[0].querySelector('img');
    expect([img.width, img.height]).toEqual([160, 80]);
    expect([img.closest('button').className, img.closest('.chat-files') !== null]).toEqual(['chat-img-open', true]);
    expect(messages[1].textContent).toContain('map.pdf · 123 B');
    for (const node of messages) {
      node.querySelector('button').click();
      expect(node.querySelector('[role=status]:not([hidden])')?.textContent).toBe('Needs a connection');
    }
  });

  async function pictureHistory() {
    const at = new Date().toISOString();
    const { page, idb } = await openHistory(() => ({ status: 200, body: {
      messages: [{ eventId: 'seed', text: 'Seed', role: 'agent', at }],
    } }));
    await vi.waitFor(() => expect(savedCount(idb)).toBe(1));
    const ref = 'app:' + UUID;
    const a = { sha256: 'a'.repeat(64), display: 'image', filename: 'hill.png', blobType: 'image/png', size: 44 };
    const b = { ...a, sha256: 'b'.repeat(64), filename: 'lake.png' };
    const row = { id: 'hill', side: 'left', text: 'On the path', at, attachments: [a, b] };
    const v = page.view;
    const save = async (rows: any[]) => {
      page.saveSnapshot(v, page.saved.begin(page.device.record, ref), rows);
      await v.savedWrite;
    };
    await save([row]);
    const read = () => page.saved.read(page.device.record, ref);
    const fetch = async (attachment: typeof a, status: number, small: boolean,
      { size = 1, whole = false, error = '' } = {}) => {
      const signed = vi.spyOn(page.device, 'signedFetch').mockResolvedValue({
        ok: status === 200, status, headers: new Headers(small ? { 'X-Instar-Media-Variant': 'preview' } : {}),
        arrayBuffer: async () => new Uint8Array(size).buffer,
        json: async () => {
          if (!error) throw new SyntaxError('Incomplete reply');
          return { error };
        },
      });
      try {
        v.media.clear();
        await page.fetchMedia(v, { whole, a: { ...attachment, savedId: row.id }, box: document.createElement('div'), btn: document.createElement('button') });
        await v.pictureWrite;
        expect(signed).toHaveBeenCalledTimes(1);
      } finally { signed.mockRestore(); }
    };
    return { a, b, row, read, save, fetch, page, idb };
  }

  it('keeps a marked preview and skips an unmarked image above the size limit', async () => {
    const { a, b, read, fetch } = await pictureHistory();
    await fetch(a, 200, true);
    await fetch(b, 200, false, { size: 200_001 });
    const files = (await read())?.rows[0].attachments || [];
    expect(files.map((file: any) => file.preview?.byteLength || 0)).toEqual([1, 0]);
  });

  it('keeps an unmarked image at the preview limit but never saves a tapped image', async () => {
    const { a, b, read, fetch } = await pictureHistory();
    await fetch(a, 200, false, { size: 200_000 });
    await fetch(b, 200, false, { whole: true });
    const files = (await read())?.rows[0].attachments || [];
    expect(files.map((file: any) => file.preview?.byteLength || 0)).toEqual([200_000, 0]);
  });

  it('keeps previews through temporary and unreadable errors but removes missing and gone images', async () => {
    const { a, b, read, fetch } = await pictureHistory();
    await fetch(a, 200, true);
    await fetch(b, 200, true);
    const sizes = async () => ((await read())?.rows[0].attachments || []).map((file: any) => file.preview?.byteLength || 0);
    await fetch(a, 404, false, { error: 'media-unavailable' });
    await fetch(b, 404, false);
    expect(await sizes()).toEqual([1, 1]);
    await fetch(a, 404, false, { error: 'not-found' });
    expect(await sizes()).toEqual([0, 1]);
    await fetch(b, 410, false, { error: 'media-unavailable' });
    expect(await sizes()).toEqual([0, 0]);
  });

  it('removes a refused preview and drops the other when its message disappears', async () => {
    const { a, b, row, read, fetch, save, idb } = await pictureHistory();
    await fetch(a, 200, true);
    await fetch(b, 200, true);
    const sizes = async () => ((await read())?.rows[0].attachments || []).map((file: any) => file.preview?.byteLength || 0);
    expect(await sizes()).toEqual([1, 1]);
    await fetch(a, 403, false);
    expect(await sizes()).toEqual([0, 1]);
    await save([{ ...row, id: 'replacement' }]);
    expect(await sizes()).toEqual([0, 0]);
    const records = [...idb.databases.get('instar-chat-outbox').stores.get('epochs').values()];
    expect(records.flatMap(r => r.pictures || [])).toHaveLength(0);
  });

  it('releases a visible preview and erases its encrypted row at sign-out', async () => {
    const { a, read, fetch, page, idb } = await pictureHistory();
    await fetch(a, 200, true);
    const { savedThread } = await import('../../dashboard/console/saved-chats.js');
    const revoke = vi.spyOn(URL, 'revokeObjectURL');
    try {
      const snapshot = await read();
      expect(snapshot?.rows?.[0]?.id).toBe('hill');
      const { messages } = savedThread(snapshot, true, () => {}, page.saved);
      const src = messages[0].querySelector('img')?.src;
      expect(src).toMatch(/^blob:/);
      const { retireHistory } = await import('../../dashboard/console/chat-outbox.js');
      await retireHistory();
      expect(revoke).toHaveBeenCalledWith(src);
      expect(savedCount(idb)).toBe(0);
    } finally { revoke.mockRestore(); }
  });

  it('keeps only the latest 50 confirmed text rows and labels the last successful read', async () => {
    const rows = Array.from({ length: 52 }, (_, i) => ({
      eventId: String(i), text: 'Row ' + i, role: 'agent', at: new Date(1_600_000_000_000 + i * 1000).toISOString(),
      files: [{ name: 'private' }],
    }));
    const { page, idb } = await openHistory(() => ({ status: 200, body: {
      messages: [...rows, { ...rows[0], eventId: 'local:draft' }, { ...rows[0], eventId: 'no-text', text: '' }],
    } }));
    await vi.waitFor(() => expect(savedCount(idb)).toBe(1));
    let copy: any;
    const read = page.saved.read(page.device.record, 'app:' + UUID).then((value: any) => { copy = value; });
    await vi.waitFor(() => expect(copy).toBeTruthy());
    await read;
    expect(copy.rows).toHaveLength(50);
    expect(copy.rows[0]).toEqual({ id: '2', text: 'Row 2', who: null, side: 'left', at: rows[2].at });
    expect(copy.rows[49].id).toBe('51');
    expect(JSON.stringify(copy)).not.toContain('private');
    expect(Date.parse(copy.at)).toBeGreaterThan(Date.parse(rows[51].at));
  });

  it('paints literal saved text while a signed refresh waits, then clears a confirmed empty chat and keeps the draft', async () => {
    const ref = 'app:' + UUID;
    const row = { eventId: 'first', role: 'agent', at: new Date().toISOString(), text: '<em>Saved reply</em>' };
    let finish!: (value: { status: number; body: unknown }) => void;
    const pending = new Promise<{ status: number; body: unknown }>(resolve => { finish = resolve; });
    let stale = false;
    const { page, doc, idb } = await openHistory(() => stale ? pending : { status: 200, body: { messages: [row] } });
    await vi.waitFor(() => expect(doc.querySelector('.chat-text')?.textContent).toContain(row.text));
    await vi.waitFor(() => expect(savedCount(idb)).toBe(1));
    stale = true;
    page.onQuery('');
    page.onQuery('c=' + encodeURIComponent(ref));
    await vi.waitFor(() => expect(doc.querySelector('[data-saved-id] .chat-text')?.textContent).toBe(row.text));
    expect(doc.querySelector('[data-saved-id] em')).toBeNull();
    expect(doc.querySelector('.saved-when')?.textContent).toContain('Checking');
    const compose = doc.querySelector('.chat-compose') as HTMLTextAreaElement;
    compose.value = 'Keep this draft';
    finish({ status: 200, body: { messages: [] } });
    await vi.waitFor(() => expect(doc.querySelector('[data-saved-id]')).toBeNull());
    expect(doc.body.textContent).not.toContain(row.text);
    expect(compose.value).toBe('Keep this draft');
  });

  it('keeps a saved conversation on an incomplete pool read but hides it on refusal across reopen', async () => {
    const row = { eventId: 'private', role: 'agent', at: new Date().toISOString(), text: 'Prior reply' };
    let answer = { status: 200, body: { messages: [row] } as any };
    const { page, doc, idb } = await openHistory(() => answer);
    const reopen = () => { page.onQuery(''); page.onQuery('c=' + encodeURIComponent('app:' + UUID)); };
    await vi.waitFor(() => expect(savedCount(idb)).toBe(1));
    answer = { status: 200, body: { messages: [], pool: { failed: [{ machineId: 'peer' }] } } };
    reopen();
    await vi.waitFor(() => expect(doc.querySelector('.saved-when')?.textContent).toContain('Couldn’t refresh'));
    expect(doc.querySelector('[data-saved-id]')?.textContent).toContain(row.text);
    answer = { status: 403, body: { error: 'refused' } };
    doc.querySelector<HTMLButtonElement>('.saved-when + button')!.click();
    await vi.waitFor(() => expect(savedCount(idb)).toBe(0));
    expect(doc.querySelector('[data-saved-id]')).toBeNull();
    expect(doc.querySelector('.saved-list')).toBeNull();
    answer = { status: 502, body: {} };
    reopen();
    await vi.waitFor(() => expect(page.view.historyPending).toBe(false));
    expect(doc.body.textContent).not.toContain(row.text);
  });

  it('saves a chat whose new message arrived while its first read was still under way', async () => {
    const at = (n: number) => new Date(1_600_000_000_000 + n * 1000).toISOString();
    const first = { eventId: 'first', role: 'agent', at: at(1), text: 'Read from history' };
    let finish!: (value: { status: number; body: unknown }) => void;
    const reading = new Promise<{ status: number; body: unknown }>(resolve => { finish = resolve; });
    const { page, doc } = await openHistory(() => reading);
    await vi.waitFor(() => expect(page.view).toBeTruthy());
    page.applyResult({ mode: 'events', ref: 'app:' + UUID, data: { events: [{ kind: 'message', eventId: 'second', role: 'agent', at: at(2), text: 'Came meanwhile' }] } });
    expect(page.view.historyReady).toBe(false);
    finish({ status: 200, body: { messages: [first] } });
    await vi.waitFor(() => expect(doc.body.textContent).toContain(first.text));
    let copy: any;
    await vi.waitFor(async () => { copy = await page.saved.read(page.device.record, 'app:' + UUID); expect(copy).toBeTruthy(); });
    expect(copy.rows.map((row: any) => row.text)).toEqual(['Read from history', 'Came meanwhile']);
  });

  it('a missing conversation clears only its own saved messages and the same visit can still save others', async () => {
    const row = { eventId: 'private', role: 'agent', at: new Date().toISOString(), text: 'Prior reply' };
    let missing = false;
    const { page, idb } = await openHistory(() => missing ? { status: 404 } : { status: 200, body: { messages: [row] } });
    await vi.waitFor(() => expect(savedCount(idb)).toBe(1));
    const epochs = () => [...idb.databases.get('instar-chat-outbox').stores.get('epochs').values()]
      .filter(r => r.id.startsWith('history:') && r.sealed);
    const other = page.saved.begin(page.device.record, 'telegram:42');
    const saving = other.save('Another', [{ id: 'other', text: 'Keep', at: row.at, side: 'left' }]);
    await vi.waitFor(() => expect(epochs()).toHaveLength(2));
    await saving;
    missing = true;
    page.onQuery('');
    page.onQuery('c=' + encodeURIComponent('app:' + UUID));
    await vi.waitFor(() => expect(epochs()).toHaveLength(1));
    expect(page.saved.disposed()).toBe(false);
    expect(savedCount(idb)).toBe(2); // the empty chat retains only an ordering barrier
  });

  it('explains a pending first read, names the wait after ten seconds, then explains an empty result', async () => {
    let finish!: (value: { status: number; body: unknown }) => void;
    const pending = new Promise<{ status: number; body: unknown }>(resolve => { finish = resolve; });
    let reads = 0;
    const { doc } = await openHistory(() => { reads++; return pending; });
    expect(doc.querySelector('.chat-history-state')?.textContent).toContain('Loading messages');
    window.dispatchEvent(new dom.window.Event('focus'));
    window.dispatchEvent(new dom.window.Event('focus'));
    await flush(100);
    expect(reads).toBe(1);
    await flush(10_100);
    expect(doc.querySelector('.chat-history-state')?.textContent).toContain('Waiting for the agent to return this conversation');
    finish({ status: 200, body: { messages: [], nextBefore: null } });
    await flush(100);
    expect(doc.querySelector('.chat-history-state')?.textContent).toContain('No messages were returned');
    expect(doc.querySelector('.chat-history-state')?.textContent).not.toContain('Loading');
  }, 20_000);

  it('explains successful empty history without claiming a populated conversation has no history', async () => {
    const { doc } = await openHistory(() => ({ status: 200, body: { messages: [], nextBefore: null } }));
    expect(doc.querySelector('.chat-messages')?.textContent).toContain('No messages were returned');
    expect(doc.querySelector('.chat-history-retry')).not.toBeNull();
    expect(calls.some(c => c.method === 'POST' && /mobile\/chat.*$/.test(c.url))).toBe(false);
  });

  it('retries a failed history read once without changing typed text or sending a message', async () => {
    let reads = 0;
    let finish!: (value: { status: number; body: unknown }) => void;
    const pending = new Promise<{ status: number; body: unknown }>(resolve => { finish = resolve; });
    const { doc } = await openHistory(() => ++reads === 1 ? { status: 503 } : pending);
    const retry = doc.querySelector('.chat-history-retry') as HTMLButtonElement;
    expect(retry).not.toBeNull();
    const compose = doc.querySelector('.chat-compose') as HTMLTextAreaElement;
    compose.value = 'Keep this draft';
    sessionStorage.setItem('instar_chat_unfinished', JSON.stringify([{ ref: `app:${UUID}`, requestId: `${Date.now()}-unfinished`, deviceId: 'dev-b1234567', machineId: 'm1', text: 'Earlier unfinished send', uploads: [], firstSentAt: Date.now() }]));
    retry.click(); retry.click();
    // Signing runs on the real crypto pool, outside the simulated clock.
    await vi.waitFor(() => expect(reads).toBe(2));
    await flush(100);
    expect(reads).toBe(2);
    expect(compose.value).toBe('Keep this draft');
    finish({ status: 200, body: { messages: [{ eventId: 'e1', messageId: 'm1', role: 'agent', text: 'Saved history', at: new Date().toISOString() }], nextBefore: null } });
    await flush(100);
    expect(doc.querySelector('.chat-messages')?.textContent).toContain('Saved history');
    expect(reads).toBe(2);
    expect((doc.querySelector('.chat-history-state') as HTMLElement).hidden).toBe(true);
    expect(compose.value).toBe('Keep this draft');
    expect(calls.some(c => c.method === 'POST' && /mobile\/chat.*$/.test(c.url))).toBe(false);
  });

  it('keeps messages received from another tab visible while the first history read is pending or empty', async () => {
    let finish!: (value: { status: number; body: unknown }) => void;
    const pending = new Promise<{ status: number; body: unknown }>(resolve => { finish = resolve; });
    const { doc } = await openHistory(() => pending);
    const otherTab = new BroadcastChannel('instar-chat');
    otherTab.postMessage({ type: 'result', mode: 'events', ref: `app:${UUID}`, data: { events: [{ kind: 'message', eventId: 'live-e1', messageId: 'live-m1', role: 'agent', text: 'Already received', at: new Date().toISOString() }] } });
    await vi.waitFor(() => expect(doc.querySelector('.chat-messages')?.textContent).toContain('Already received'));
    expect((doc.querySelector('.chat-history-state') as HTMLElement).hidden).toBe(true);
    finish({ status: 200, body: { messages: [], nextBefore: null } });
    await flush(100);
    expect(doc.querySelector('.chat-messages')?.textContent).toContain('Already received');
    expect((doc.querySelector('.chat-history-state') as HTMLElement).hidden).toBe(true);
    otherTab.close();
  });

  it('clears a failed-history notice when a successful background history read recovers', async () => {
    const { doc } = await openHistory(() => ({ status: 503 }));
    expect(doc.querySelector('.chat-history-state')?.textContent).toContain("Couldn't load");
    const otherTab = new BroadcastChannel('instar-chat');
    otherTab.postMessage({ type: 'result', mode: 'pool', ref: `app:${UUID}`, data: { messages: [{ eventId: 'recovered', messageId: 'recovered', role: 'agent', text: 'Recovered messages', at: new Date().toISOString() }], nextBefore: null } });
    await vi.waitFor(() => expect(doc.querySelector('.chat-messages')?.textContent).toContain('Recovered messages'));
    expect((doc.querySelector('.chat-history-state') as HTMLElement).hidden).toBe(true);
    otherTab.close();
  });

  it('shares a follower focus read that starts before the retry, without a second signed history request', async () => {
    // bootPage installs its own navigator, so the never-granted lock goes through locksOverride.
    locksOverride = { request: () => new Promise(() => {}) };
    try {
      let reads = 0;
      let finish!: (value: { status: number; body: unknown }) => void;
      const pending = new Promise<{ status: number; body: unknown }>(resolve => { finish = resolve; });
      const { doc } = await openHistory(() => ++reads === 1 ? { status: 503 } : pending);
      window.dispatchEvent(new dom.window.Event('focus'));
      // Signing runs on the real crypto pool, outside the simulated clock.
      await vi.waitFor(() => expect(reads).toBe(2));
      await flush(100);
      expect(reads).toBe(2);
      (doc.querySelector('.chat-history-retry') as HTMLButtonElement).click();
      window.dispatchEvent(new dom.window.Event('focus'));
      await flush(100);
      expect(reads).toBe(2);
      finish({ status: 200, body: { messages: [{ eventId: 'shared', messageId: 'shared', role: 'agent', text: 'One shared history result', at: new Date().toISOString() }], nextBefore: null } });
      await flush(100);
      expect(doc.querySelector('.chat-messages')?.textContent).toContain('One shared history result');
      expect(reads).toBe(2);
      expect((doc.querySelector('.chat-history-state') as HTMLElement).hidden).toBe(true);
    } finally { locksOverride = null; }
  });

  it('does not apply an old pending history result after leaving the conversation', async () => {
    let finish!: (value: { status: number; body: unknown }) => void;
    const pending = new Promise<{ status: number; body: unknown }>(resolve => { finish = resolve; });
    const { doc } = await openHistory(() => pending);
    location.hash = '#/work/chats';
    window.dispatchEvent(new dom.window.HashChangeEvent('hashchange'));
    await flush(100);
    finish({ status: 200, body: { messages: [{ eventId: 'old', messageId: 'old', role: 'agent', text: 'Old conversation response', at: new Date().toISOString() }] } });
    await flush(100);
    expect(doc.querySelector('.chat-view')?.textContent).not.toContain('Old conversation response');
    expect(doc.querySelector('.chat-history-state')).toBeNull();
  });
});

describe('signed message actions', () => {
  const DEST = '87654321-4321-4321-8321-abcdefabcdef';
  const sourcePath = `/mobile/chat/app/${UUID}`;

  async function actionsPage(actionFields: Record<string, unknown>, handler: Parameters<typeof boot>[0], messageFields = {}) {
    const idb = fakeIndexedDB();
    const bd = await import('../../dashboard/console/browser-device.js');
    const { keyPair, publicKey } = await bd.generateDeviceKey();
    idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
    const { doc } = await boot(async c => {
      if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
      if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [
        { id: UUID, platform: 'app', title: 'Plans', messageActions: actionFields },
        { id: DEST, platform: 'app', title: 'Notes', messageActions: { forward: { custodianMachineId: 'm1' } } },
      ] } };
      if (c.url.startsWith(sourcePath + '/messages')) return { status: 200, body: { conversationKey: UUID, messages: [
        { eventId: 'e1', messageId: 'msg-1', role: 'agent', text: 'Original text', at: new Date().toISOString(), ...messageFields },
      ] } };
      if (c.url.startsWith(sourcePath + '/events')) return { status: 200, body: { events: [], cursor: 'c1' } };
      return handler(c);
    }, `#/work/chats?c=${encodeURIComponent(`app:${UUID}`)}`, idb);
    await vi.waitFor(() => expect(doc.querySelector('.chat-bubble .chat-text')?.textContent).toBe('Original text'));
    const click = (text: string) => {
      const button = [...doc.querySelectorAll('button')].find(b => b.textContent === text);
      expect(button, text).toBeTruthy();
      button!.click();
    };
    const menu = () => (doc.querySelector('.chat-bubble button[aria-label="Message options"]') as HTMLButtonElement).click();
    return { doc, menu, click, publicKey };
  }

  it('stays dark without a positive source capability', async () => {
    const { doc, menu } = await actionsPage({}, () => undefined);
    menu();
    const options = [...doc.querySelectorAll('[role=dialog] button')].map(button => button.textContent);
    expect(options).not.toContain('Reply');
    expect(options).not.toContain('React');
    expect(options).not.toContain('Forward');
    expect(calls.some(c => /\/(reply|reactions|forward)(\?|$)/.test(c.url))).toBe(false);
  });

  // Decision A for PR 3881 (Dashboard, 2026-11-27): quoted sends are not carried by the durable
  // outbox yet, so even with the reply capability on, a quoted send keeps the draft and sends nothing.
  // Quoted sends return with the outbox replyTo work alongside PR 3818.
  it('keeps a quoted reply draft and sends nothing while quoted sends wait for the durable outbox', async () => {
    const { doc, menu, click } = await actionsPage({ reply: true });
    menu();
    click('Reply');
    expect(doc.body.textContent).toContain('Replying to: Original text');
    const input = doc.querySelector('textarea.chat-compose') as HTMLTextAreaElement;
    input.value = 'Keep this reply';
    input.dispatchEvent(new dom.window.Event('input'));
    click('Send');
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Quoted reply is unavailable. You can keep your draft or remove the quote.'));
    expect(input.value).toBe('Keep this reply');
    expect(doc.body.textContent).toContain('Replying to: Original text');
    expect(calls.some(c => c.url === sourcePath + '/reply')).toBe(false);
    expect(calls.some(c => c.method === 'POST' && c.url === sourcePath)).toBe(false);
  });

  it('renders a history quote only after a fresh exact read confirms the preview', async () => {
    const { doc, publicKey } = await actionsPage({ reply: true }, c =>
      c.url === sourcePath + '/reply-previews?eventId=e1' ? { status: 200, body: { conversationKey: UUID,
        messages: [{ eventId: 'e1', reply: { state: 'available', eventId: 'original', preview: 'Current preview' } }],
      } } : undefined,
    { reply: { state: 'available', eventId: 'original', preview: 'Stale history preview' } });
    await vi.waitFor(() => expect(doc.querySelector('blockquote')?.textContent).toBe('Current preview'));
    expect(doc.body.textContent).not.toContain('Stale history preview');
    expect(verifySigned(calls.find(c => c.url.includes('/reply-previews'))!, publicKey).ok).toBe(true);
  });

  it('reads the current reaction and signs a revision-bound change', async () => {
    const { doc, menu, click, publicKey } = await actionsPage({ reactions: { emoji: ['👍'] } }, c =>
      c.url === sourcePath + '/reactions?eventId=e1' ? { status: 200, body: { eventId: 'e1', own: { emoji: null, revision: 2 } } }
        : c.url === sourcePath + '/reactions' ? { status: 200, body: { eventId: 'e1', own: { emoji: '👍', revision: 3 } } } : undefined);
    menu();
    click('React');
    await vi.waitFor(() => expect(doc.body.textContent).toContain('React 👍'));
    click('React 👍');
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Reaction set to 👍.'));
    const sent = calls.find(c => c.method === 'PUT' && c.url === sourcePath + '/reactions');
    expect(verifySigned(sent!, publicKey).ok).toBe(true);
    expect(JSON.parse(sent!.body!)).toMatchObject({ eventId: 'e1', emoji: '👍', expectedRevision: 2 });
  });

  it('forwards to the server-advertised destination and retries an unknown result with the same signed intent', async () => {
    const path = `/mobile/chat/app/${DEST}/forward`;
    let attempts = 0;
    const { doc, menu, click, publicKey } = await actionsPage({ forward: { custodianMachineId: 'm1' } }, c => {
      if (c.url !== path) return undefined;
      return ++attempts === 1 ? { status: 409, body: { error: 'outcome-unknown' } }
        : { status: 200, body: { eventId: 'fwd-event', messageId: 'fwd-message' } };
    });
    menu();
    click('Forward');
    click('Notes');
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Retry: Notes'));
    click('Retry: Notes');
    await vi.waitFor(() => expect(doc.body.textContent).toContain('Forwarded to Notes.'));
    const writes = calls.filter(c => c.method === 'POST' && c.url === path);
    expect(writes).toHaveLength(2);
    expect(writes[0].body).toBe(writes[1].body);
    expect(verifySigned(writes[1], publicKey).ok).toBe(true);
    expect(JSON.parse(writes[1].body!)).toMatchObject({ custodianMachineId: 'm1', sourceConversationKey: UUID, sourceEventId: 'e1' });
  });
});

it('keeps a reader above the bottom in place and follows a tall new message from the bottom', async () => {
  const idb = fakeIndexedDB();
  const bd = await import('../../dashboard/console/browser-device.js');
  const { keyPair, publicKey } = await bd.generateDeviceKey();
  idb.stores.set('device', new Map([['m1', { machineId: 'm1', deviceId: 'dev-b1234567', host: 'localhost:4040', status: 'active', keyPair, publicKey, keyHash: await bd.keyHashOf(publicKey) }]]));
  const message = (id: number) => ({ eventId: `scroll-${id}`, messageId: `msg-${id}`, kind: 'message', role: 'agent',
    text: `Message ${id}`, at: new Date(Date.UTC(2026, 10, 25, 10, id)).toISOString() });
  const messages = Array.from({ length: 6 }, (_, i) => message(i + 1));
  const path = `/mobile/chat/app/${UUID}`;
  const { doc } = await boot(c => {
    if (c.url.startsWith('/mobile/browser-devices/status')) return { status: 200, body: STATUS };
    if (c.url.startsWith('/mobile/conversations?scope=pool')) return { status: 200, body: { conversations: [{ id: UUID, platform: 'app', title: 'Plans' }] } };
    if (c.url.startsWith(path + '/messages')) return { status: 200, body: { messages, nextBefore: null } };
    if (c.url.startsWith(path + '/events')) return { status: 200, body: { events: messages.slice(6), cursor: `cursor-${messages.length}` } };
    return undefined;
  }, `#/work/chats?c=app%3A${UUID}`, idb);
  const log = doc.querySelector('.chat-messages') as HTMLElement;
  await vi.waitFor(() => expect(log.querySelector('[data-id="scroll-6"]')).toBeTruthy());
  let top = 250;
  const height = () => [...log.querySelectorAll('[data-id]')].reduce((sum, row) => sum + (row.getAttribute('data-id') === 'scroll-8' ? 400 : 100), 0);
  Object.defineProperties(log, {
    clientHeight: { get: () => 300 },
    scrollHeight: { get: height },
    scrollTop: { get: () => top, set: (value: number) => { top = Math.max(0, Math.min(value, height() - 300)); } },
  });
  messages.push(message(7));
  window.dispatchEvent(new dom.window.Event('focus'));
  await vi.waitFor(() => expect(log.querySelector('[data-id="scroll-7"]')).toBeTruthy());
  expect(top).toBe(250);
  const pill = doc.querySelector('.chat-new-messages') as HTMLButtonElement;
  expect(pill.hidden).toBe(false);
  pill.click();
  expect(top).toBe(400);
  expect(pill.hidden).toBe(true);

  messages.push(message(8));
  window.dispatchEvent(new dom.window.Event('focus'));
  await vi.waitFor(() => expect(log.querySelector('[data-id="scroll-8"]')).toBeTruthy());
  expect(top).toBe(800);
  expect(pill.hidden).toBe(true);
});
