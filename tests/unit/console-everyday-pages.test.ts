/**
 * The dashboard's pages ask for the PIN once, not at every everyday answer, and where the PIN goes its sentence goes too: the
 * shipped pages in jsdom against a stand-in for the server that answers as everydayPages.ts does (docs/specs/mobile-console-device-signin.md §3.3b).
 */
// @ts-nocheck — the modules are browser-native ESM (.js), no types.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { endPage } from '../helpers/endPage.js';

const SOON = () => new Date(Date.now() + 900_000).toISOString();
let dom; let sent; let unlocks; let live; let needsPin; let reads;
const open = (hash) => {
  dom?.window.close(); // a page left open would draw itself again after the test
  dom = new JSDOM('<!doctype html><body><main id="main"></main></body>', { url: `http://localhost/dashboard/console/${hash}`, pretendToBeVisual: true });
  const w = dom.window;
  for (const k of ['window', 'document', 'location', 'history', 'localStorage', 'sessionStorage', 'HTMLElement', 'Node', 'CSS', 'MutationObserver', 'getSelection']) vi.stubGlobal(k, k === 'window' ? w : w[k]);
  vi.stubGlobal('requestAnimationFrame', (f) => setTimeout(f, 0));
  w.scrollTo = vi.fn(); w.HTMLElement.prototype.scrollIntoView = vi.fn(); w.localStorage.setItem('instar_token', 'page');
  return document.querySelector('main');
};
beforeEach(() => {
  vi.resetModules(); sent = []; unlocks = []; live = new Set(['phone-proof']); needsPin = () => null; reads = {};
  vi.stubGlobal('fetch', vi.fn(async (url, o = {}) => {
    const reply = (status, data) => ({ ok: status < 300, status, json: async () => data });
    const h = o.headers || {}; const body = o.body ? JSON.parse(o.body) : {}; const method = o.method || 'GET';
    if (url === '/dashboard/unlock-check') return reply(200, { accepted: true });
    if (url === '/dashboard/unlock') { unlocks.push(body.pin); live.add(`unlock-${unlocks.length}`); return reply(200, { token: 'page', operatorSessionToken: `unlock-${unlocks.length}`, operatorSessionExpiresAt: SOON() }); }
    const proof = h['X-Instar-Operator-Session'] || h['X-Instar-Everyday-Proof'] || null;
    if (url in reads && method === 'GET') return typeof reads[url] === 'function' ? reads[url](proof, reply) : reply(200, reads[url]);
    if (method === 'GET') return reply(404, {});
    sent.push({ url, method, body, proof });
    const why = needsPin(url, body);
    if (body.pin) return reply(200, { ok: true });
    if (why) return reply(403, { error: 'Operator PIN required', proof: 'pin', why });
    if (proof && !live.has(proof)) return reply(401, { error: 'operator-session-expired' });
    return proof ? reply(200, { ok: true }) : reply(403, { error: 'Operator PIN required', proof: 'sign-in' });
  }));
});
afterEach(async () => { (await ui()).closeSheet(); await endPage(dom); });

const ui = () => import('../../dashboard/console/ui.js');
const settle = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const button = (root, text) => [...root.querySelectorAll('button')].find((b) => b.textContent === text);
const pinField = () => document.querySelector('.pin-input');
/** The sheet comes only once the page's code is loaded, however long that takes on a busy machine. */
const pinSheet = async () => { await settle(); await vi.waitFor(() => expect(pinField()).toBeTruthy(), { timeout: 20_000, interval: 10 }); };
const typePin = async () => { await pinSheet(); pinField().value = '482913'; document.querySelector('.pin-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await settle(); };
const byPhone = async (token = 'phone-proof') => (await ui()).rememberCardProof({ everydayProof: { token, expiresAt: SOON() } });

const idea = { id: 'demo-idea', band: 'plan', claim: 'Sort the demo list', project: 'demo/project', bandReason: 'Review', effectClass: 'reversible' };
async function ideas() {
  const main = open('#/settings/ideas');
  const { renderIdeas } = await import('../../dashboard/console/ideas.js');
  await renderIdeas(main, { get: async () => ({ ok: true, data: { neverRun: true, funnel: { seen: 0, verified: 0, decided: 0, adopted: 0, audited: 0, bands: { now: 0 } }, admission: [], ideas: [idea], watchlist: [], proposals: [] } }) });
  return main;
}
const commits = () => sent.filter((s) => s.url.endsWith('/commit'));
/** A plan needs no proof: it changes nothing. */
const planning = (rendered) => { const before = globalThis.fetch; vi.stubGlobal('fetch', async (url, o) => (url.endsWith('/plan') ? { ok: true, status: 200, json: async () => ({ planId: 'p1', nonce: 'n1', renderedText: rendered }) } : before(url, o))); };

describe('the end of a page a test drew', () => {
  it('a second page closes the one before, so that no timer of it draws after the test', () => {
    const first = open('#/settings/ideas');
    open('#/work');
    expect(first.isConnected).toBe(false);
  });

  it('an answer that comes late still finds the document', async () => {
    open('#/work');
    let found;
    void Promise.resolve().then(() => Promise.resolve()).then(() => { found = typeof document; });
    await endPage(dom);
    expect(found).toBe('object');
    expect(typeof document).toBe('undefined');
  });
});

describe('one sign-in, every everyday page', () => {
  it('two answers on two pages: one PIN in all, its sentence says for how long, and it never travels with an answer', async () => {
    planning('Decline “Sort the demo list”.');
    button(await ideas(), 'Decline').click(); await settle();
    expect(document.querySelector('.sheet').textContent).toContain('Decline “Sort the demo list”. After this, everyday things need no PIN for 15 minutes while this page stays open.');
    await typePin();
    const { projectsSection } = await import('../../dashboard/console/projects.js');
    const row = { key: 'telegram:7', title: 'Demo', state: 'moving', apps: [{ appRef: 'builtin:demo', title: 'Demo board', headline: null, openHref: null, pin: null }], offers: [], addable: [] };
    document.querySelector('main').replaceChildren(projectsSection({ couldNotCheck: [], projects: [row] }));
    button(document.querySelector('.project-app'), 'Remove').click(); await settle();
    button(document, 'Yes, do it')?.click(); await settle();
    expect(pinField()).toBeNull();
    expect(unlocks).toEqual(['482913']);
    expect(sent.map((s) => s.proof)).toEqual([null, 'unlock-1', 'unlock-1']);
    expect(sent.some((s) => 'pin' in s.body)).toBe(false);
    expect(sent[2].url).toMatch(/^\/work\/projects\/telegram%3A7\/apps\/builtin%3Ademo/);
  });

  it('opened from the owner\'s phone with Face ID: no PIN at all', async () => {
    planning('Decline “Sort the demo list”.');
    const main = await ideas(); await byPhone();
    button(main, 'Decline').click(); await settle();
    expect(document.querySelector('.sheet')).toBeNull();
    expect(commits()).toEqual([{ url: '/ecosystem-ideas/commit', method: 'POST', body: { planId: 'p1', nonce: 'n1' }, proof: 'phone-proof' }]);
    expect(main.textContent).toContain('Declined.');
  });

  it('an idea whose words allow more: the server asks for the PIN itself, the sheet says why, and it goes in that one request', async () => {
    planning('Decline “Sort the demo list”. This also allows a new service.'); needsPin = (url) => (url.endsWith('/commit') ? 'gives-more' : null);
    const main = await ideas(); await byPhone();
    button(main, 'Decline').click(); await settle();
    expect(document.querySelector('.sheet').textContent).toContain('This allows more than before, so it needs your PIN.');
    expect(document.querySelector('.sheet').textContent).not.toContain('need no PIN for 15 minutes');
    await typePin();
    expect(commits().map((s) => [s.body.pin ?? null, s.proof])).toEqual([[null, 'phone-proof'], ['482913', null]]);
    expect(unlocks).toEqual([]);
  });

  it('a sign-in that ran out: one more PIN and the same answer once more; leaving the page meanwhile sends nothing', async () => {
    planning('Decline “Sort the demo list”.');
    const main = await ideas(); await byPhone('gone');
    button(main, 'Decline').click(); await typePin();
    expect(commits().map((s) => s.proof)).toEqual(['gone', 'unlock-1']);
    (await ui()).forgetCardProof(); sent.length = 0;
    button(await ideas(), 'Later').click(); await settle();
    expect(pinField()).not.toBeNull();
    document.querySelector('main').replaceChildren(); location.hash = '#/home'; await settle();
    if (pinField()) await typePin();
    expect(commits().map((s) => s.proof)).toEqual([null]);
  });

  it('the box for the PIN says what to type', async () => {
    planning('Decline.'); button(await ideas(), 'Decline').click(); await settle();
    const box = pinField(); expect(box.labels[0].textContent).toBe('Enter your PIN');
  });

  it('a second tap while the first answer is on its way sends nothing, and the page may not redraw under it', async () => {
    let letGo; const held = new Promise((r) => { letGo = r; }); const before = globalThis.fetch;
    vi.stubGlobal('fetch', async (url, o) => (url.endsWith('/plan') ? (await held, { ok: true, status: 200, json: async () => ({ planId: 'p1', nonce: 'n1', renderedText: 'Decline.' }) }) : before(url, o)));
    const main = await ideas(); await byPhone(); const { refreshHeld } = await ui();
    button(main, 'Decline').click(); button(main, 'Decline').click(); button(main, 'Later').click();
    expect([...main.querySelectorAll('.need-card button')].every((b) => b.disabled)).toBe(true);
    expect(refreshHeld(main)).toBe(true);
    letGo(); await settle();
    expect(commits()).toHaveLength(1);
    expect(main.textContent).toContain('Declined.');
    expect(refreshHeld(main)).toBe(false);
  });
});

describe('a request that waits', () => {
  it('the page draws itself again after the answer only while it is still shown', async () => {
    const main = open('#/people/mandates'); await byPhone();
    const { renderMandates } = await import('../../dashboard/console/mandates.js');
    const waiting = { id: 'ask-1', status: 'pending', kind: 'user-floor-grant', createdAt: new Date().toISOString(), createdByAgent: 'demo', requestExpiresAt: SOON(), headline: 'Let Mia deploy', proposal: { floorAction: 'prod-deploy', grantedToSlackUserId: 'U0EXAMPLE01', durationMs: 3_600_000 } };
    const get = vi.fn(async (p) => (p === '/authorization-requests?status=pending' ? { ok: true, data: { requests: [waiting] } } : { ok: false, status: 404, reason: 'demo' }));
    await renderMandates(main, { get });
    const later = []; const timer = globalThis.setTimeout;
    vi.stubGlobal('setTimeout', (f, ms, ...rest) => (ms === 900 ? later.push(f) : timer(f, ms, ...rest)));
    main.querySelector('[data-deny="ask-1"]').click(); await settle();
    button(document.querySelector('.sheet'), 'Decline').click(); await settle();
    expect(later).toHaveLength(1);
    const first = get.mock.calls.length;
    later[0](); await settle();
    expect(get.mock.calls.length).toBe(first * 2);
    main.remove(); later[0](); await settle();
    expect(get.mock.calls.length).toBe(first * 2);
  });

  it('declining it rests on the sign-in, with and without a reason, and closing the PIN sheet leaves it waiting', async () => {
    const main = open('#/people/mandates');
    const { renderMandates } = await import('../../dashboard/console/mandates.js');
    const waiting = { id: 'ask-1', status: 'pending', kind: 'user-floor-grant', createdAt: new Date().toISOString(), createdByAgent: 'demo', requestExpiresAt: SOON(), headline: 'Let Mia deploy', proposal: { floorAction: 'prod-deploy', grantedToSlackUserId: 'U0EXAMPLE01', durationMs: 3_600_000 } };
    const answers = { '/mandate': { mandates: [] }, '/authorization-requests?status=pending': { requests: [waiting] }, '/permissions/users': { users: [] } };
    await renderMandates(main, { get: async (p) => (answers[p] ? { ok: true, data: answers[p] } : { ok: false, status: 404, reason: 'demo' }) });
    const decline = async (reason) => { main.querySelector('[data-deny="ask-1"]').click(); await settle(); const s = document.querySelector('.sheet'); s.querySelector('textarea').value = reason; button(s, 'Decline').click(); await settle(); };
    await decline('not now');
    expect(document.querySelector('.sheet').textContent).toContain('An agent can never answer for you.');
    (await ui()).closeSheet(); await settle();
    expect(sent.map((s) => s.proof)).toEqual([null]);
    await decline('not now'); await typePin();
    await decline('');
    expect(sent.slice(2).map((s) => [s.url, s.body, s.proof])).toEqual([
      ['/authorization-requests/ask-1/deny', { denyReason: 'not now' }, 'unlock-1'], ['/authorization-requests/ask-1/deny', {}, 'unlock-1']]);
    expect(document.querySelector('.sheet').textContent).toContain('Declined.');
  });
});

describe('a route that takes only the sign-in', () => {
  const act = async (over = {}) => (await import('../../dashboard/console/owner-send.js')).sendPageAct('/machine-maintenance/skip', { a: 1 }, { title: 'Skip once', explain: 'Demo.', ...(await import('../../dashboard/console/owner-send.js')).PAGE_SIGN_IN, ...over });
  it('is never called before there is one, and closing the sheet changes nothing', async () => {
    open('#/capacity/machine-care');
    const first = act(); await pinSheet();
    expect(sent).toEqual([]);
    (await ui()).closeSheet();
    expect(await first).toBeNull();
    const second = act(); await typePin();
    expect(await second).toMatchObject({ ok: true, status: 200 });
    expect(sent).toEqual([{ url: '/machine-maintenance/skip', method: 'POST', body: { a: 1 }, proof: 'unlock-1' }]);
  });

  it('a server that cannot be reached is said in words, and nothing is sent twice', async () => {
    open('#/capacity/machine-care'); await byPhone();
    const calls = vi.fn(async () => { throw new Error('offline'); }); vi.stubGlobal('fetch', calls);
    expect(await act()).toMatchObject({ ok: false, status: 0, reason: 'The server could not be reached.' });
    expect(calls).toHaveBeenCalledTimes(1);
  });
});

describe('Conversations', () => {
  const list = { revision: 'r1', asOf: '2026-11-05T09:00:00Z', partial: false, items: [], nextCursor: null };
  it('reads on the phone\'s sign-in without a PIN; changing groups asks for it, with its own sentence', async () => {
    const main = open('#/work/conversations'); await byPhone();
    const seen = [];
    const before = globalThis.fetch;
    vi.stubGlobal('fetch', async (url, o = {}) => (String(url).startsWith('/conversation') ? (seen.push([url, o.method, o.headers['X-Instar-Everyday-Proof'] || null]), { ok: true, status: 200, json: async () => list }) : before(url, o)));
    const { renderConversations } = await import('../../dashboard/console/conversations.js');
    await renderConversations(main); await settle();
    expect(pinField()).toBeNull();
    expect(button(main, 'Unlock')).toBeUndefined();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every(([, method, proof]) => method === 'GET' && proof === 'phone-proof')).toBe(true);
    button(main, 'Change groups').click(); await settle();
    expect(document.querySelector('.sheet').textContent).toContain('Changing your groups needs your PIN.');
  });
});

describe('ending an accepted risk and saying "I am still around"', () => {
  it('the tap on the check-in says for how many more days the work goes on, and nothing is sent before it', async () => {
    const main = open('#/work/chats'); await byPhone();
    const { renderChats } = await import('../../dashboard/console/chats.js');
    const page = renderChats(main, { get: async () => ({ ok: false, reason: 'demo' }) });
    page.cosName = 'Chief of Staff'; page.checkInHours = 72;
    page.checkInWithChiefOfStaff(null); await settle();
    const go = button(document.querySelector('.sheet'), 'I am still around: go on for the next 3 days');
    expect(go).toBeTruthy();
    expect(sent.filter((s) => s.url === '/chief-of-staff/check-in')).toEqual([]);
    go.click(); await settle();
    expect(sent.filter((s) => s.url === '/chief-of-staff/check-in').map((s) => [s.proof, s.body])).toEqual([['phone-proof', {}]]);
    expect(document.querySelector('.sheet').textContent).toContain('Checked in. It goes on for the next 3 days.');
    page.dispose();
  });
});
