/**
 * Notifications page: number and label of an overview tile stand under each other, tiles
 * may wrap, and the page's buttons have the console's look. The real style file on the
 * real page; jsdom computes styles but no positions, those were measured in Chrome.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
const style = (selector: string) => {
  const node = dom.window.document.querySelector(selector);
  expect(node, selector).not.toBeNull();
  return dom.window.getComputedStyle(node!);
};

beforeEach(async () => {
  const css = readFileSync(new URL('../../dashboard/console/console.css', import.meta.url), 'utf8');
  // The second tile and button stand outside the page: they show what the rules must not touch.
  dom = new JSDOM(`<!doctype html><html><head><style>${css}</style></head><body><main></main>
    <div id="outside"><button class="glance-tile"></button><button class="btn-secondary"></button></div></body></html>`, { url: 'http://localhost:4040/dashboard/console/', pretendToBeVisual: true });
  for (const [k, v] of Object.entries({ window: dom.window, document: dom.window.document, localStorage: dom.window.localStorage, sessionStorage: dom.window.sessionStorage })) vi.stubGlobal(k, v);
  const item = { id: 'made-up-1', machineId: 'machine-a', category: 'garden', text: 'The seeds arrived.', count: 1, updatedAt: '2026-12-25T10:00:00.000Z' };
  vi.stubGlobal('fetch', async (url: string) => {
    const body = url.includes('/selectivity') ? { enabled: true, dryRun: false, categories: [{ id: 'garden', description: 'Garden updates', push: false }], jobs: [] }
      : url.includes('/quiet') ? { unread: 1, items: [item], unavailable: [] } : null;
    return { ok: body !== null, status: body ? 200 : 404, json: async () => body ?? {} };
  });
  vi.resetModules();
  // @ts-expect-error — plain browser module
  const { renderNotifications } = await import('../../dashboard/console/notifications.js');
  await renderNotifications(dom.window.document.querySelector('main'));
});
afterEach(() => { dom.window.close(); vi.unstubAllGlobals(); });

describe('the look of the Notifications page', () => {
  it('a tile puts its label under its value, and tiles may wrap', () => {
    expect(style('.notifications-page .glance-tile').display).toBe('flex');
    expect(style('.notifications-page .glance-tile').flexDirection).toBe('column');
    expect(style('.notifications-page .glance-tiles').flexWrap).toBe('wrap');
  });

  it('"Mark read" gets the page\'s rule for buttons, and keeps its 44 pixels', () => {
    expect(style('.notifications-page .btn-secondary').cursor).toBe('pointer');
    expect(style('.notifications-page .btn-secondary').minHeight).toBe('44px');
  });

  it('nothing outside the page is touched', () => {
    expect(style('#outside .glance-tile').flexDirection).not.toBe('column');
    expect(style('#outside .btn-secondary').cursor).not.toBe('pointer');
  });
});
