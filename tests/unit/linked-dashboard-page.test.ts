/**
 * The dashboard's page part on a linked computer (docs/specs/instar-document-viewer.md §3.6b): the real page script
 * against a stand-in agent. What no server test sees: a page that stays open renews its own sign-in and repeats the
 * refused request once, keeps the sign-in while the agent cannot check, and gives it up only when the link has ended.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const HOST = 'agent.example.dev';
type Page = typeof import('../../dashboard/console/linked-dashboard.js');
let page: Page;
let store: Map<string, string>;
/** What the agent answers to "give me a session", and which session it accepts right now. */
let session: () => [number, unknown];
let accepted: string;
let calls: string[];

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
  vi.stubGlobal('setInterval', () => 0); // the page's own ten-minute look; not waited for here
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const used = new Headers(init?.headers).get('Authorization') ?? '';
    calls.push(`${url} ${used}`.trim());
    if (url === '/docs/_dashboard/session') return json(...session());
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

  it('never touches a sign-in made with the PIN', async () => {
    await openPage();
    store.set('instar_token', 'pin-sign-in');
    expect((await fetch('/sessions', { headers: { Authorization: 'Bearer pin-sign-in' } })).status).toBe(401);
    expect([calls, store.get('instar_token'), page.isLinkedToken('pin-sign-in')]).toEqual([['/sessions Bearer pin-sign-in'], 'pin-sign-in', false]);
  });
});
