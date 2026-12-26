/**
 * How many projects a phone shows before anybody scrolls, counted in a real browser: jsdom has no layout.
 * The shipped console runs inside a 390 x 844 frame against made-up answers; the frame is the phone.
 */
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { ChromeCdpReloginBrowser, resolveChromeExecutable } from '../../src/core/ChromeCdpReloginBrowser.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { passkeyOpener } from '../helpers/passkeyStart.js';
import { TEST_CHROME_ARGS, useBrowserLane } from '../setup/browserLane.js';

useBrowserLane();

const HAS_CHROME = resolveChromeExecutable() !== null;
const DASHBOARD = path.resolve(__dirname, '../../dashboard');
const TYPES: Record<string, string> = { js: 'text/javascript', css: 'text/css', html: 'text/html', woff2: 'font/woff2', png: 'image/png' };
const LONG = '🍞 Bread Diary for the long winter evenings by the stove';
const STATES: [string, string][] = [['stopped-retrying', 'Stopped'], ['stalled', 'Stalled since Dec 10'], ['stalled', 'Stalled since Dec 12'], ...Array(6).fill(['moving', 'Moving'])];
const projects = Array.from({ length: 49 }, (_, i) => {
  const [state, stateWords] = STATES[i] ?? ['unknown', 'Not checked yet'];
  return { key: `telegram:${70 + i}`, title: i === 2 ? LONG : `🌿 Garden bed ${i + 1}`, goal: 'Several sentences about the purpose. They stand in the opened row.', state, stateWords,
    done: { items: [{ id: 'a', text: 'The beds are planned', state: 'pass' }, { id: 'b', text: 'The seeds are sown', state: 'unknown' }], met: 1, total: 2 }, cards: [],
    actions: { pause: 'pause', checkNow: { allowed: true } }, latestReport: { text: 'Not confirmed: the list could not be read again.', confirmed: false } };
});
const lanes = (waiting: unknown[]) => ({ lanes: ['waiting-on-you', 'with-agent', 'waiting-on-others', 'done', 'archived'].map((lane) => ({ lane, cards: lane === 'waiting-on-you' ? waiting : [], total: 0, more: 0 })), waitingOnYou: waiting.length });
const REQUEST = { id: 'wc_0123456789abcdef', title: 'Choose the colour of the fence', lane: 'waiting-on-you', status: 'waiting-on-person', needLine: 'Green or white?' };

describe.skipIf(!HAS_CHROME)('the project list on a phone, in a real browser', () => {
  let server: http.Server;
  let origin = '';
  let waiting: unknown[] = [];
  let dir = '';
  let browser: ChromeCdpReloginBrowser;
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const p = new URL(req.url || '/', 'http://localhost').pathname;
      const send = (status: number, type: string, body: string | Buffer) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
      if (p === '/phone') return send(200, 'text/html', '<!doctype html><title>phone</title>');
      const file = path.join(DASHBOARD, p.replace(/^\/dashboard\//, ''), p.endsWith('/') ? 'index.html' : '');
      if (p.startsWith('/dashboard/') && file.startsWith(DASHBOARD) && fs.existsSync(file) && fs.statSync(file).isFile()) return send(200, TYPES[file.split('.').pop() || ''] || 'text/plain', fs.readFileSync(file));
      const answers: Record<string, unknown> = {
        '/health': { project: { name: 'demo' } }, '/sessions': { sessions: [] }, '/pool': { enabled: false, machines: [] }, '/work-board': lanes(waiting),
        '/work/projects': { schemaVersion: 1, projects, notInProject: [], sources: [], complete: true, couldNotCheck: [] },
      };
      return send(p in answers ? 200 : 404, 'application/json', JSON.stringify(answers[p] ?? {}));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://localhost:${(server.address() as AddressInfo).port}`;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'instar-project-list-'));
    const start = passkeyOpener(() => (browser = new ChromeCdpReloginBrowser({ userDataDir: dir, headless: true, passkeyMode: true, launchTimeoutMs: 30_000, operationTimeoutMs: 20_000, extraChromeArgs: TEST_CHROME_ARGS, originPolicy: { holderOrigin: origin, apexHost: 'localhost', allowInsecure: true } })),
      (failed) => failed.close(), (ms) => console.info('[project-list] Chrome started a second time after ms', ms));
    browser = await start(`${origin}/phone`);
  }, 120_000);
  afterEach(() => { waiting = []; });
  afterAll(async () => {
    await browser?.close().catch(() => {});
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await SafeFsExecutor.safeRm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100, operation: 'console-project-list-first-screen fixture cleanup' });
  });

  /** Opens the Work page in a phone-sized frame and measures it; `before` runs in the frame first. */
  const measure = (before = '') => browser.runInPage<any>(`(async () => {
    localStorage.setItem('instar_token', 'made-up');
    document.body.replaceChildren();
    const f = document.createElement('iframe'); f.style.cssText = 'border:0;width:390px;height:844px';
    f.src = '/dashboard/console/#/work/board'; document.body.append(f);
    const until = Date.now() + 15000; let doc;
    while (!(doc = f.contentDocument) || !doc.querySelector('.project-row')) { if (Date.now() > until) throw new Error('no project row: ' + (doc && doc.body ? doc.body.innerText.slice(0, 200) : '')); await new Promise((r) => setTimeout(r, 20)); }
    await doc.fonts.ready; ${before}
    await new Promise((r) => f.contentWindow.requestAnimationFrame(() => f.contentWindow.requestAnimationFrame(r)));
    const nav = doc.querySelector('.nav').getBoundingClientRect().top;
    const rows = [...doc.querySelectorAll('.project-summary')].map((s) => { const r = s.getBoundingClientRect(), t = s.querySelector('.project-title'), b = t.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, height: r.height, title: t.textContent, whole: t.scrollWidth <= t.clientWidth + 1 && b.top >= r.top && b.bottom <= r.bottom && b.right <= r.right }; });
    const card = doc.querySelector('[data-card]');
    return { nav, rows, card: card ? card.getBoundingClientRect().bottom : null, sideways: doc.documentElement.scrollWidth > 390, lines: rows[2].height > rows[0].height + 10 };
  })()`);

  it('shows eight whole projects above the bottom bar when nothing is to decide, each big enough to tap', async () => {
    const m = await measure();
    expect(m.rows).toHaveLength(49);
    expect(m.rows.filter((r: any) => r.top >= 0 && r.bottom <= m.nav).length).toBeGreaterThanOrEqual(8);
    expect(Math.min(...m.rows.map((r: any) => r.height))).toBeGreaterThanOrEqual(44);
    expect(m.sideways).toBe(false);
  }, 60_000);

  it('a request that waits for the person stands whole above the first project', async () => {
    waiting = [REQUEST];
    const m = await measure();
    expect(m.card).not.toBeNull();
    expect(m.card).toBeLessThanOrEqual(m.rows[0].top);
    expect(m.card).toBeLessThanOrEqual(m.nav);
  }, 60_000);

  it('a long name wraps and is never cut, also with text at nearly twice the size', async () => {
    for (const before of ['', "doc.querySelector('.projects-section').style.zoom = '1.8';"]) {
      const m = await measure(before);
      expect([m.rows[2].title, m.lines, m.sideways]).toEqual([LONG, true, false]);
      expect(m.rows.filter((r: any) => !r.whole)).toEqual([]);
    }
  }, 60_000);
});
