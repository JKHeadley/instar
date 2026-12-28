/**
 * The dashboard's page part on a linked computer (docs/specs/instar-document-viewer.md §3.6b): the real page script
 * against a stand-in agent. What no server test sees: a page that stays open renews its own sign-in and repeats the
 * refused request once, keeps the sign-in while the agent cannot check, and gives it up only when the link has ended.
 */
import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { COMPUTER_PATH, LINK_NOTE, dashboardReturn, heldLink, putUnlessHeld } from '../../dashboard/docs/doc-page-model.js';
import { TICKET_KEY } from '../../dashboard/console/ticket-model.js';

const HOST = 'agent.example.dev';
type Page = typeof import('../../dashboard/console/linked-dashboard.js');
let page: Page;
let store: Map<string, string>;
/** What the agent answers to "give me a session", and which session it accepts right now. */
let session: () => [number, unknown];
let accepted: string;
let calls: string[];
/** What the open page does by itself: its timers, by how often they run, and the tab coming to the front. */
let every: Map<number, () => void>;
let tabShown: () => void;
let standing: () => Response;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const request = <T>(result: T) => { const r: { result: T; onsuccess?: () => void } = { result }; queueMicrotask(() => r.onsuccess?.()); return r; };

beforeEach(async () => {
  vi.resetModules();
  store = new Map();
  calls = [];
  accepted = 'dst_first';
  session = () => [200, { token: accepted, sessionExpiresAt: new Date(Date.now() + 86_400_000).toISOString() }];
  const keyPair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
  const record = { machineId: 'm_page', deviceId: 'computer-one', host: HOST, status: 'active', linkedAt: '2027-01-01T00:00:00.000Z', keyPair };
  vi.stubGlobal('indexedDB', { open: () => request({ close() {}, transaction: () => ({ objectStore: () => ({ getAll: () => request([record]) }) }) }) });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  vi.stubGlobal('location', { host: HOST, origin: `https://${HOST}`, href: `https://${HOST}/dashboard` });
  vi.stubGlobal('isSecureContext', true);
  every = new Map(); tabShown = () => {};
  standing = () => json(200, { state: 'ended' }); // the link stands, and no phone was asked anything
  vi.stubGlobal('setInterval', (f: () => void, ms: number) => { every.set(ms, f); return 0; }); // run by the cases, not waited for
  vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: (_: string, f: () => void) => { tabShown = f; } });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const used = new Headers(init?.headers).get('Authorization') ?? '';
    calls.push(`${url} ${used}`.trim());
    if (url === '/docs/_dashboard/session') return json(...session());
    if (url === '/docs/_dashboard/status') return standing();
    return used === `Bearer ${accepted}` ? json(200, { ok: true }) : json(401, { error: 'Invalid or expired dashboard session' });
  });
  page = await import('../../dashboard/console/linked-dashboard.js');
});
afterEach(() => { vi.unstubAllGlobals(); });

/** A page that is open on a session from its link. */
async function openPage() {
  const s = await page.openSession();
  expect(s).toEqual({ state: 'open', token: 'dst_first' });
  const seen = { token: s.token as string, lost: 0 };
  page.keepLinkedSession(seen.token, (t: string) => { seen.token = t; }, () => { seen.lost++; });
  calls.length = 0;
  return { seen, read: () => fetch('/sessions', { headers: { Authorization: `Bearer ${seen.token}` } }) };
}

describe('a dashboard page signed in by its link', () => {
  it('signs exactly the text the agent checks', async () => {
    const { dashboardActString } = await import('../../src/server/linkedDashboard.js');
    expect(page.actText('session', 'computer-one', HOST.toUpperCase(), '1790000000000', 'n-1')).toBe(dashboardActString('session', 'computer-one', HOST, '1790000000000', 'n-1'));
  });

  it('goes on by itself after a restart of the agent: one new session, the refused request once more', async () => {
    const p = await openPage();
    accepted = 'dst_second';
    expect((await p.read()).status).toBe(200);
    expect(calls).toEqual(['/sessions Bearer dst_first', '/docs/_dashboard/session', '/sessions Bearer dst_second']);
    expect(p.seen).toEqual({ token: 'dst_second', lost: 0 });
    expect([store.get('instar_token'), page.isLinkedToken('dst_second')]).toEqual(['dst_second', true]);
  });

  it('keeps the sign-in while the agent cannot check, and gives it up once when the link has ended', async () => {
    const p = await openPage();
    accepted = 'dst_second';
    session = () => [503, { error: 'try-again' }];
    expect((await p.read()).status).toBe(503);
    session = () => [404, { error: 'unknown-computer' }]; // another of the agent's machines answers
    expect((await p.read()).status).toBe(503);
    expect(p.seen).toEqual({ token: 'dst_first', lost: 0 });
    session = () => [401, { error: 'link-ended' }];
    calls.length = 0;
    expect((await p.read()).status).toBe(401);
    expect([p.seen.lost, calls.length]).toEqual([1, 2]);
  });

  it('a terminal that was cut off gets the new session after a restart, and none after Forget', async () => {
    const p = await openPage();
    accepted = 'dst_second';
    expect(await page.signInForLive('dst_first')).toBe('dst_second');
    accepted = 'dst_third';
    session = () => [401, { error: 'link-ended' }];
    expect([await page.signInForLive('dst_second'), p.seen.lost]).toEqual(['', 1]);
    calls.length = 0;
    expect([await page.signInForLive('pin-sign-in'), calls]).toEqual(['pin-sign-in', []]);
  });

  it('an open page asks by itself whether its link stands, and closes only on a clear end: removed, or merely over', async () => {
    const p = await openPage();
    const asks = () => calls.filter((c) => c.startsWith('/docs/_dashboard/status')).length;
    const ends: unknown[] = [];
    page.keepLinkedSession(p.seen.token, () => {}, (...said: unknown[]) => { ends.push(said); });
    const look = every.get(10_000);
    expect(look).toBeTypeOf('function');
    const answers: Array<() => Response> = [standing, () => json(503, { error: 'try-again' }), () => json(404, { error: 'unknown-computer' }), () => json(401, { error: 'bad-signature' }), () => { throw new TypeError('offline'); }];
    for (const [i, answer] of answers.entries()) {
      standing = answer;
      look!();
      await vi.waitFor(() => expect(asks()).toBe(i + 1));
      await new Promise((r) => setTimeout(r, 20));
      expect(ends).toEqual([]);
    }
    // Behind another tab it asks once a minute, and at once when it comes to the front.
    (document as any).visibilityState = 'hidden';
    look!();
    await new Promise((r) => setTimeout(r, 20));
    expect(asks()).toBe(answers.length);
    standing = () => json(401, { error: 'link-ended', removed: true });
    const clock = Date.now;
    Date.now = () => clock() + 61_000;
    try { look!(); await vi.waitFor(() => expect(ends).toEqual([[true]])); } finally { Date.now = clock; }
    standing = () => json(401, { error: 'link-ended' }); // the 30 days are over: nobody removed anything
    (document as any).visibilityState = 'visible';
    tabShown();
    await vi.waitFor(() => expect(ends).toEqual([[true], [false]]));
    // Unlocked with the PIN since then: this sign-in is not the link's.
    store.set('instar_token', 'pin-sign-in');
    const before = asks();
    look!();
    await new Promise((r) => setTimeout(r, 20));
    expect([asks(), ends.length]).toEqual([before, 2]);
  });

  it('never touches a sign-in made with the PIN', async () => {
    await openPage();
    store.set('instar_token', 'pin-sign-in');
    expect((await fetch('/sessions', { headers: { Authorization: 'Bearer pin-sign-in' } })).status).toBe(401);
    expect([calls, store.get('instar_token'), page.isLinkedToken('pin-sign-in')]).toEqual([['/sessions Bearer pin-sign-in'], 'pin-sign-in', false]);
  });
});

describe('the sign-in page: the phone first (§3.6d)', () => {
  /** What this browser keeps for the address: `'the key'` stands for the linked, active one. */
  let records: unknown[];
  let tab: Map<string, string>;
  let went: string[];
  /** What the agent answers for the page with the code. */
  let linkPage: () => Response;
  const here = '/docs/_computer';
  const code = () => new Response('<!doctype html>', { status: 200, headers: { 'X-Instar-Computer-Link': '1' } });

  /** The sign-in page is shown: a PIN box, and what `phoneOffer` puts above it. */
  async function signIn(typed = '', stay = false) {
    const { document } = new JSDOM('<main><input></main>').window;
    vi.stubGlobal('document', document);
    const pin = document.querySelector('input')!;
    pin.value = typed;
    const opened: string[] = [];
    calls.length = 0; went.length = 0;
    const box = await page.phoneOffer({ opened: (t: string) => { opened.push(t); }, pinParts: () => [pin], stay });
    if (box) document.body.append(box);
    await vi.waitFor(() => expect(calls.length).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 20)); // signing runs outside the event loop: a question to the phone would show here
    return { text: box?.textContent ?? null, opened, asked: calls.filter((c) => c.startsWith('/docs/_dashboard/request')).length, pinShown: pin.style.display !== 'none' };
  }

  beforeEach(() => {
    records = []; tab = new Map(); went = []; linkPage = code;
    const withKey = (globalThis as any).indexedDB;
    vi.stubGlobal('indexedDB', { open: (...a: [string, number]) => (records[0] === 'the key' ? withKey.open(...a) : request({ close() {}, transaction: () => ({ objectStore: () => ({ getAll: () => request(records) }) }) })) });
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => { tab.set(k, v); } });
    vi.stubGlobal('location', { host: HOST, origin: `https://${HOST}`, href: `https://${HOST}/dashboard?tab=jobs&token=dst_secret#/work/chats`, replace: (to: string) => { went.push(to); } });
    const agent = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === here) { calls.push(url); return linkPage(); }
      if (url === '/docs/_dashboard/request') { calls.push(url); return json(201, { requestId: 'r-1', fingerprint: 'AAAA-BBBB', until: '2027-01-26T00:00:00.000Z', expiresAt: new Date(Date.now() + 600_000).toISOString() }); }
      return agent(url, init);
    });
  });

  it('a computer that is not linked goes to the code to scan; no phone is asked and no sign-in is kept or sent along', async () => {
    expect(await signIn()).toMatchObject({ text: null, asked: 0, pinShown: true });
    expect([went, calls]).toEqual([[here], [here]]);
    expect(JSON.parse(tab.get(LINK_NOTE)!)).toEqual({ back: '/dashboard?tab=jobs#/work/chats' });
    expect([page.LINK_PAGE, page.LINK_NOTE]).toEqual([COMPUTER_PATH, LINK_NOTE]);
  });

  describe('before the console is loaded', () => {
    let address: () => Response | Promise<Response>;
    const loopOnly = { host: HOST, status: 'linking' }; // somebody looked at the code before and linked nothing
    const first = async (undecided = () => true) => {
      expect(page.goToCodeFirst).toBeTypeOf('function');
      calls.length = 0; went.length = 0;
      const gone = await page.goToCodeFirst(undecided).catch(() => false);
      expect(went).toEqual(gone ? [here] : []);
      return gone;
    };
    beforeEach(() => {
      address = () => json(200, { accepted: true });
      vi.stubGlobal('localStorage', { ...localStorage, removeItem: (k: string) => { store.delete(k); } });
      Object.assign(location, { pathname: '/dashboard/console/' });
      const agent = globalThis.fetch;
      vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
        if (url === '/dashboard/unlock-check') { calls.push(url); return address(); }
        return agent(url, init);
      });
    });

    it('goes to the code after two public questions, with the way back and without a sign-in', async () => {
      for (const held of [[], [loopOnly], [{ host: 'other.example.dev', status: 'active' }]]) {
        records = held; tab.clear();
        expect(await first()).toBe(true);
        expect(calls.sort()).toEqual(['/dashboard/unlock-check', here]);
        expect(JSON.parse(tab.get(LINK_NOTE)!)).toEqual({ back: '/dashboard?tab=jobs#/work/chats' });
      }
      expect(store.size).toBe(0);
      // This tab was at the code: however it comes back, and how often, the console decides.
      for (const note of [tab.get(LINK_NOTE)!, '{}', '{"pin":true}', '{"done":"ask"}']) {
        tab.set(LINK_NOTE, note);
        expect([await first(), await first(), calls]).toEqual([false, false, []]);
        expect(tab.get(LINK_NOTE)).toBe(note);
      }
    });

    it('asks nothing and leaves it to the console when this browser holds something, is a phone or shows a preview', async () => {
      for (const [place, key] of [[store, 'instar_token'], [store, page.LINKED_KEY], [tab, TICKET_KEY]] as const) {
        place.set(key, 'something');
        expect([await first(), calls, place.get(key)]).toEqual([false, [], 'something']);
        place.delete(key);
      }
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' }));
      expect([await first(), calls]).toEqual([false, []]);
      vi.stubGlobal('matchMedia', undefined);
      Object.assign(location, { pathname: '/dashboard/preview/console/' });
      expect([await first(), calls]).toEqual([false, []]);
    });

    it('leaves it to the console at every doubt: a refused address, no such page, an unreadable answer or key store, a linked key', async () => {
      const no = async () => { expect([await first(), tab.size]).toEqual([false, 0]); };
      for (const answer of [() => json(200, { accepted: false }), () => json(200, {}), () => json(503, { accepted: true }), () => new Response('<html>'), () => { throw new TypeError('offline'); }]) {
        address = answer;
        await no();
      }
      address = () => json(200, { accepted: true });
      for (const answer of [() => json(404, {}), () => new Response('<html>', { status: 200 }), () => { throw new TypeError('offline'); }]) {
        linkPage = answer;
        await no();
      }
      linkPage = code;
      records = ['the key'];
      session = () => [401, { error: 'link-ended' }];
      await no();
      expect(calls).not.toContain('/docs/_dashboard/session');
      const failing = (event: 'onerror' | 'onblocked') => ({ open: () => { const r: any = {}; queueMicrotask(() => r[event]?.()); return r; } });
      for (const keys of [undefined, failing('onerror'), failing('onblocked'), { open: () => { throw new Error('SecurityError'); } }]) {
        vi.stubGlobal('indexedDB', keys);
        await no();
      }
    });

    it('looks once more right before it goes: a sign-in or a ticket that came meanwhile, or a console already started, wins', async () => {
      for (const [place, key] of [[store, 'instar_token'], [tab, TICKET_KEY], [tab, LINK_NOTE]] as const) {
        address = () => { place.set(key, 'came meanwhile'); return json(200, { accepted: true }); };
        expect([await first(), place.get(key)]).toEqual([false, 'came meanwhile']);
        place.delete(key);
      }
      address = () => json(200, { accepted: true });
      expect([await first(() => false), tab.size]).toEqual([false, 0]);
      vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => { throw new Error('blocked'); } });
      expect(await first()).toBe(false);
    });
  });

  /** The lines of the start page itself, run as they are shipped; `import` is answered here. */
  describe('the start page', () => {
    const lines = /<script type="module">([\s\S]*?)<\/script>/.exec(fs.readFileSync(new URL('../../dashboard/console/index.html', import.meta.url), 'utf8'))?.[1] ?? '';
    function start(decide: (undecided: () => boolean) => Promise<boolean>) {
      const { document } = new JSDOM('').window;
      const loaded: string[] = [];
      let limit = () => {};
      expect(lines).toContain('import(');
      new Function('load', 'document', 'localStorage', 'setTimeout', lines.replaceAll('import(', 'load('))(
        async (file: string) => { loaded.push(file); return { goToCodeFirst: decide }; }, document, localStorage,
        (f: () => void, ms: number) => { expect(ms).toBeLessThanOrEqual(3000); limit = f; });
      const styles = () => [...document.querySelectorAll('link')].map((l) => l.getAttribute('href'));
      return { loaded, styles, timeUp: () => limit() };
    }
    const all = ['fonts/inter-latin-wght-normal.woff2', 'console.css'];

    it('opens the console at once for a saved sign-in, without a question', () => {
      store.set('instar_token', 'dst_first');
      const s = start(async () => { throw new Error('asked'); });
      expect([s.loaded, s.styles()]).toEqual([['./console.js'], all]);
    });

    it('loads neither the console nor its style on the way to the code', async () => {
      const s = start(async () => true);
      await vi.waitFor(() => expect(s.loaded).toEqual(['./linked-dashboard.js']));
      await new Promise((r) => setTimeout(r, 0));
      s.timeUp(); // while the other page is on its way
      expect([s.loaded, s.styles()]).toEqual([['./linked-dashboard.js'], []]);
    });

    it('opens the console once when the decision says no, fails or takes too long, and a late answer moves nothing', async () => {
      for (const decide of [async () => false, async () => { throw new Error('broken'); }]) {
        const s = start(decide);
        await vi.waitFor(() => expect(s.styles()).toEqual(all));
        s.timeUp();
        expect(s.loaded).toEqual(['./linked-dashboard.js', './console.js']);
      }
      let answer = () => {};
      let may = () => true;
      const s = start((undecided) => { may = undecided; return new Promise((resolve) => { answer = () => resolve(false); }); });
      await new Promise((r) => setTimeout(r, 0));
      expect(may()).toBe(true);
      s.timeUp();
      expect(may()).toBe(false);
      answer();
      await new Promise((r) => setTimeout(r, 0));
      expect([s.loaded, s.styles()]).toEqual([['./linked-dashboard.js', './console.js'], all]);
    });
  });

  it('stays with the PIN when the owner chose it, is typing it, or the page with the code cannot help', async () => {
    tab.set(LINK_NOTE, JSON.stringify({ pin: true }));
    expect(await signIn()).toMatchObject({ text: 'Open with your phone', pinShown: true });
    expect(await signIn()).toMatchObject({ text: 'Open with your phone' }); // a reload keeps the choice
    expect(went).toEqual([]);
    tab.clear();
    expect(await signIn('12')).toMatchObject({ text: 'Open with your phone' });
    expect(went).toEqual([]);
    expect(await signIn('', true)).toMatchObject({ text: 'Open with your phone', pinShown: true }); // in use until now: nothing on it may be lost
    expect(went).toEqual([]);
    for (const answer of [() => json(503, { error: 'documents-off' }), () => new Response('<html>', { status: 200 }), () => { throw new TypeError('offline'); }]) {
      linkPage = answer;
      expect(await signIn()).toMatchObject({ text: null, pinShown: true });
      expect(went).toEqual([]);
    }
    linkPage = code;
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => { throw new Error('blocked'); } }); // could not remember the PIN: never a loop
    expect(await signIn()).toMatchObject({ text: 'Open with your phone', pinShown: true });
    expect(went).toEqual([]);
  });

  it('says "no longer linked" only when the agent refused the key of a computer that had opened the dashboard', async () => {
    records = ['the key'];
    store.set(page.LINKED_KEY, JSON.stringify({ token: 'dst_old', expiresAt: '2026-01-01T00:00:00.000Z' }));
    for (const [status, body] of [[503, { error: 'try-again' }], [404, { error: 'unknown-computer' }], [403, { error: 'dashboard-not-approved' }], [401, { error: 'bad-signature' }]] as Array<[number, unknown]>) {
      session = () => [status, body];
      expect((await signIn()).text).not.toContain('no longer linked');
      expect([went, tab.size]).toEqual([[], 0]);
    }
    session = () => [401, { error: 'link-ended' }];
    await signIn();
    expect([went, JSON.parse(tab.get(LINK_NOTE)!)]).toEqual([[here], { back: '/dashboard?tab=jobs#/work/chats', ended: true, refused: 'computer-one' }]);
    linkPage = () => json(503, { error: 'documents-off' });
    expect(await signIn()).toMatchObject({ text: 'This computer is no longer linked to your phone. Enter your PIN.', pinShown: true });
    // The agent says that somebody removed it: only then the page says so.
    session = () => [401, { error: 'link-ended', removed: true }];
    expect(await signIn()).toMatchObject({ text: 'This computer was removed. Enter your PIN.', pinShown: true });
    linkPage = code;
    expect((await signIn('', true)).text).toBe('This computer was removed. Link it again to continue.Open with your phone');
    // A document was opened first after Forget: its page already keeps a new key that waits to be linked.
    tab.clear();
    records = [{ host: HOST, status: 'linking' }];
    await signIn();
    expect([went, JSON.parse(tab.get(LINK_NOTE)!).ended]).toEqual([[here], true]);
    // The browser's key store says nothing: no claim about the link.
    tab.clear();
    records = [];
    await signIn();
    expect([went, JSON.parse(tab.get(LINK_NOTE)!).ended]).toEqual([[here], undefined]);
  });

  it('right after the link the phone is asked once by itself; a page merely opened, or a choice of documents only, never asks it', async () => {
    records = ['the key'];
    session = () => [403, { error: 'dashboard-not-approved' }];
    expect((await signIn()).asked).toBe(0);
    tab.set(LINK_NOTE, JSON.stringify({ done: 'chosen' }));
    expect(await signIn()).toMatchObject({ asked: 0, text: 'Open with your phone' });
    tab.set(LINK_NOTE, JSON.stringify({ done: 'ask' }));
    expect((await signIn()).opened).toEqual([]);
    await vi.waitFor(() => expect(calls).toContain('/docs/_dashboard/request'));
    expect((await signIn()).asked).toBe(0);
  });

  it('the page with the code never replaces a key that works, only the one whose link the agent called over', () => {
    const mine = { deviceId: 'computer-one', status: 'active', host: HOST.toUpperCase(), linkedAt: '2027-01-01T00:00:00.000Z', keyPair: { privateKey: {} } };
    expect(heldLink([mine], HOST, undefined)).toBe(true); // opened directly, or a tab left open from before
    expect(heldLink([mine], HOST, 'computer-one')).toBe(false);
    const newer = { ...mine, deviceId: 'computer-two', linkedAt: '2027-01-02T00:00:00.000Z' };
    expect(heldLink([mine, newer], HOST, 'computer-one')).toBe(true); // linked again in another tab
    expect(heldLink([mine, newer], HOST, 'computer-two')).toBe(false); // the dashboard signs with the newest: no way back and forth
    expect(heldLink([{ ...mine, status: 'linking' }, { ...mine, host: 'other.example.dev' }], HOST, undefined)).toBe(false);
  });

  it('a key that another tab linked while this one waited stays, at the first write and at a late finish', () => {
    const place = new Map<string, any>();
    const write = (rec: any, refused?: string) => {
      let kept: boolean | undefined;
      const q: any = {};
      putUnlessHeld({ get: (id: string) => { q.id = id; return q; }, put: (r: any) => { place.set(r.machineId, r); } }, rec, refused, (yes: boolean) => { kept = yes; });
      q.result = place.get(q.id); // what stands there when the transaction reads, not when the page began
      q.onsuccess();
      return [kept, place.get('m_page')?.deviceId ?? place.get('m_page')?.status];
    };
    const mine = { machineId: 'm_page', status: 'linking' };
    expect(write(mine)).toEqual([true, 'linking']);
    expect(write({ ...mine, status: 'active', deviceId: 'computer-one' })).toEqual([true, 'computer-one']);
    expect(write(mine)).toEqual([false, 'computer-one']);
    expect(write({ ...mine, status: 'active', deviceId: 'computer-two' })).toEqual([false, 'computer-one']);
    expect(write(mine, 'computer-two')).toEqual([false, 'computer-one']);
    expect(write(mine, 'computer-one')).toEqual([true, 'linking']); // its link is over: makes room
  });

  it('comes back to the very page that was opened, without a sign-in in its address', () => {
    const back = (a: string) => page.returnAddress(`https://${HOST}${a}`);
    for (const a of ['/dashboard?session=echo-one', '/dashboard#/work/sessions?s=abc%20d', '/dashboard#/people/secrets?s=waiting', '/dashboard/legacy?tab=jobs#top']) expect(back(a)).toBe(a);
    expect(back('/dashboard?token=dst_x&tab=jobs%20a&pin=123456&t%6Fken=dst_y')).toBe('/dashboard?tab=jobs%20a');
    expect(back('/dashboard#/work/chats?access_token=dst_x&s=1')).toBe('/dashboard#/work/chats?s=1');
    expect(back('/dashboard#token=dst_x')).toBe('/dashboard');
  });

  it('goes back only to this dashboard', () => {
    const o = `https://${HOST}`;
    expect(dashboardReturn('/dashboard/legacy?tab=jobs#x', o)).toBe('/dashboard/legacy?tab=jobs#x');
    for (const bad of ['https://elsewhere.example/dashboard', '//elsewhere.example/dashboard', '/dashboard/../docs/x', '/dashboards', 'javascript:alert(1)', undefined, 7]) expect(dashboardReturn(bad, o)).toBe('/dashboard');
  });
});
