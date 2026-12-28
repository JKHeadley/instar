// @vitest-environment jsdom
/// <reference lib="dom" />
/**
 * Which code the linking page shows, and when. Two codes that differ are easy to compare the wrong way round, so no
 * code stands there before the phone has scanned: a phone that says so gets its codes by itself, an older app's owner
 * opens the one code by hand. Drives the real page script against an invented agent.
 */
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { comparisonKeyOf } from '../../src/core/computerConsentText.js';
import { deviceKeyHashOf } from '../../src/core/AppRecordSignatures.js';
import { linkFingerprint } from '../../src/server/documentLinkRoutes.js';

let answer: Record<string, unknown>;
let sent: { computer: string; chat: string };

/** The browser's key store, in memory: one map per database. */
function store() {
  const all = new Map<string, Map<string, unknown>>();
  const req = <T>(result: T) => { const r: { result: T; onsuccess?: () => void } = { result }; queueMicrotask(() => r.onsuccess?.()); return r; };
  return { open: (name: string) => {
    const rows = all.get(name) ?? new Map<string, unknown>(); all.set(name, rows);
    return req({ close() {}, objectStoreNames: { contains: () => true }, transaction: () => {
      const t: { oncomplete?: () => void; objectStore?: unknown } = {};
      t.objectStore = () => ({ getAll: () => req([...rows.values()]), get: (k: string) => req(rows.get(k)), put: (v: { machineId: string }) => { rows.set(v.machineId, v); return req(v.machineId); }, delete: (k: string) => { rows.delete(k); return req(undefined); } });
      setTimeout(() => t.oncomplete?.(), 0);
      return t;
    } });
  } };
}

const text = (css: string) => [...document.querySelectorAll(css)].map((n) => n.textContent);
const headings = () => text('.link-keys .link-eyebrow');
const codes = () => text('.link-keys .link-fingerprint');
const older = () => [...document.querySelectorAll<HTMLButtonElement>('.link-keys button')].find((b) => b.textContent === 'Show code for older apps');

beforeEach(async () => {
  vi.resetModules();
  document.body.innerHTML = '<main id="doc"></main>';
  sessionStorage.clear();
  window.history.replaceState(null, '', '/docs/_computer');
  answer = { state: 'waiting' };
  sent = { computer: '', chat: '' };
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('indexedDB', store());
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (url === '/docs/_link/nonce') { sent.computer = body.browserPublicKey; return json(200, { nonce: 'bm9uY2UtZm9yLXRoZS1wYWdlLTAx', machineId: 'm_page', host: location.host, expiresAt: new Date(Date.now() + 600_000).toISOString() }); }
    if (url === '/docs/_link/v2/keys') { sent.chat = body.chatPublicKey; return json(200, { machineId: 'm_page' }); }
    if (url === '/docs/_link/status') return json(200, answer);
    return json(404, {});
  });
  // @ts-expect-error a plain browser module without types
  const { LINK_POLL_MS } = await import('../../dashboard/docs/doc-page-model.js');
  const later = globalThis.setTimeout;
  vi.stubGlobal('setTimeout', (f: () => void, ms?: number, ...a: unknown[]) => later(f, ms === LINK_POLL_MS ? 5 : ms, ...a)); // the page's own wait between two questions
  // @ts-expect-error a plain browser module without types
  await import('../../dashboard/docs/doc-page.js');
  await vi.waitFor(() => expect(document.querySelector('.link-qr')).not.toBeNull(), { timeout: 10_000 });
});
afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('the code to compare on the linking page', () => {
  it('stands there only after the scan: both codes under their headings, the wide choice first', async () => {
    expect([headings(), codes()]).toEqual([[], []]);
    expect(document.querySelector('.link-lead')?.textContent).toBe('Scan this with your iPhone, then compare the codes on both screens.');
    expect(document.body.textContent).not.toContain(linkFingerprint(sent.computer));
    answer = { state: 'waiting', consent: 2 };
    await vi.waitFor(() => expect(headings()).toEqual(['Documents, dashboard and chats', 'Documents only']));
    expect(codes()).toEqual([comparisonKeyOf(deviceKeyHashOf(sent.computer), deviceKeyHashOf(sent.chat)), linkFingerprint(sent.computer)]);
    expect(text('.link-keys .link-hint')).toEqual(['Check this code under the same heading on your iPhone.']);
    expect(older()).toBeUndefined();
  });

  it('an older app never says that it scanned: its owner opens the one code by hand', async () => {
    expect(codes()).toEqual([]);
    older()!.click();
    expect([headings(), codes()]).toEqual([['Documents only'], [linkFingerprint(sent.computer)]]);
    expect(text('.link-keys .link-hint')).toEqual(['Approve only if this code matches the one on your iPhone.']);
  });

  it('a phone that may open documents only brings the one code by itself', async () => {
    expect(codes()).toEqual([]);
    answer = { state: 'waiting', looked: true };
    await vi.waitFor(() => expect([headings(), codes()]).toEqual([['Documents only'], [linkFingerprint(sent.computer)]]));
  });
});
