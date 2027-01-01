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

const OLD = 'wc_aaaaaaaaaaaaaaaa';
const RESTRICTED = 'wc_bbbbbbbbbbbbbbbb';
const JOINED = { title: 'Earlier fence plan', status: 'archived', lane: 'archived', joined: true,
  needLine: 'This card was joined with another card for the same request.' };

const RUNNING = [1, 2, 3, 4, 5].map((n) => ({ id: `s${n}`, name: `task-${n}`, tmuxSession: `task-${n}`, status: 'running', startedAt: '2026-01-01T10:00:00.000Z', machineId: n % 2 ? 'm1' : 'm2', machineNickname: n % 2 ? 'Desk' : 'Shelf' }));
const ask = (title: string, why: string) => ({ title, why, tone: 'attn', source: 'plans', action: { kind: 'href', href: '#/work/board' } });
const LONG_ASK = 'Which of the three papers should we use for the garden plan, the thick white one, the grey one that is cheaper but takes a week longer, or the green one that everybody liked last time but that fades in the sun?';
const LONG_WHY = 'The printer waits for the answer and closes early this week, so a late answer moves the whole plan to the week after; the white paper is in stock, the grey one has to be ordered, and nobody knows how long the green one is still made.';
const HOME: [string, unknown, string[]][] = [
  ['one long question with a long reason', { items: [ask(LONG_ASK, LONG_WHY)], count: 1, complete: true, couldNotCheck: [] }, [LONG_ASK, LONG_WHY]],
  ['one request with twelve steps', { schemaVersion: 2, count: 1, complete: true, couldNotCheck: [], items: [{ title: 'Update the garden app', why: 'Only you can do this', source: 'plans', localAction: true, action: { kind: 'instructions', steps: Array.from({ length: 12 }, (_, i) => `Step ${i + 1}: open the next page`) } }] }, ['Step 12: open the next page']],
  ['two questions and two places not checked', { items: [ask('Which paper should we use?', 'The printer waits'), ask('Pick a colour for the fence', 'Two are possible')], count: 2, complete: false, couldNotCheck: ['the second computer', 'the sign-ins'] }, ['Pick a colour for the fence', 'Could not check the second computer and the sign-ins.']],
  ['nothing', { items: [], count: 0, complete: true, couldNotCheck: [] }, []],
];

describe.skipIf(!HAS_CHROME)('the project list on a phone, in a real browser', () => {
  let server: http.Server;
  let origin = '';
  let waiting: unknown[] = [];
  let needs: unknown = null; // Home's list; while it is set, it and the other machine's sessions are held until /release
  let held: (() => void)[] = [];
  let longCondition = false;
  let dir = '';
  let browser: ChromeCdpReloginBrowser;
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const p = new URL(req.url || '/', 'http://localhost').pathname;
      const send = (status: number, type: string, body: string | Buffer) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
      if (p === '/release') { const go = held; held = []; needs = null; go.forEach((f) => f()); return send(200, 'text/plain', String(go.length)); }
      if (needs && (p === '/needs' || (p === '/sessions' && (req.url || '').includes('scope=pool')))) {
        const body = JSON.stringify(p === '/needs' ? needs : { sessions: RUNNING, pool: { failed: [] } });
        held.push(() => send(200, 'application/json', body));
        return;
      }
      if (p === '/phone') return send(200, 'text/html', '<!doctype html><title>phone</title>');
      const file = path.join(DASHBOARD, p.replace(/^\/dashboard\//, ''), p.endsWith('/') ? 'index.html' : '');
      if (p.startsWith('/dashboard/') && file.startsWith(DASHBOARD) && fs.existsSync(file) && fs.statSync(file).isFile()) return send(200, TYPES[file.split('.').pop() || ''] || 'text/plain', fs.readFileSync(file));
      const answers: Record<string, unknown> = {
        ['/work-board/cards/' + OLD]: { card: { ...JOINED, id: OLD, joinedInto: REQUEST.id } },
        ['/work-board/cards/' + RESTRICTED]: { card: { ...JOINED, id: RESTRICTED } },
        '/health': { project: { name: 'demo' } }, '/sessions': { sessions: [] }, '/pool': { enabled: false, machines: [] }, '/work-board': lanes(waiting),
        '/work/projects': { schemaVersion: 1, projects: longCondition ? [{ ...projects[0],
          done: { total: 1, met: 1, items: [{ id: 'private-check', text: 'A'.repeat(180), state: 'pass' }] } }] : projects, notInProject: [], sources: [], complete: true, couldNotCheck: [] },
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
  afterEach(() => { waiting = []; longCondition = false; needs = null; held.forEach((f) => f()); held = []; });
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

  it('opens the combined card from an old link and hides a private destination at both widths', async () => {
    for (const width of [390, 1280]) {
      for (const id of [OLD, RESTRICTED]) {
        waiting = id === OLD ? [REQUEST] : [];
        const result = await browser.runInPage<any>(`(async () => {
          localStorage.setItem('instar_token', 'made-up');
          const f = document.createElement('iframe');
          f.style.cssText = 'border:0;width:${width}px;height:844px';
          f.src = '/dashboard/console/#/work/board?card=${id}';
          document.body.replaceChildren(f);
          const until = Date.now() + 15000;
          const sheet = () => f.contentDocument?.querySelector('.sheet');
          while (!sheet() && Date.now() < until) await new Promise(r => setTimeout(r, 20));
          const body = sheet()?.querySelector('.sheet-body');
          if (!body) return null;
          const links = [...body.querySelectorAll('a')];
          const result = { text: body.innerText.trim(), controls: body.querySelectorAll('button, input, textarea').length,
            links: links.map(a => a.getAttribute('href')), fits: body.scrollWidth <= body.clientWidth + 1,
            opened: false };
          if (links.length === 1 && links[0].getAttribute('href') === '#/work/board?card=${REQUEST.id}') {
            links[0].click();
            while (Date.now() < until) {
              if (sheet()?.getAttribute('aria-label') === ${JSON.stringify(REQUEST.title)}) { result.opened = true; break; }
              await new Promise(r => setTimeout(r, 20));
            }
          }
          return result;
        })()`);
        expect(result).toMatchObject({ controls: 0, fits: true, opened: id === OLD,
          links: id === OLD ? ['#/work/board?card=' + REQUEST.id] : [] });
        expect(result.text.replace(/\s+/g, ' ')).toBe(JOINED.needLine + (id === OLD ? ' Open the combined card' : ''));
      }
    }
  }, 90_000);

  it('wraps the linked condition inside a phone without exposing the check key', async () => {
    longCondition = true;
    const result = await browser.runInPage<any>(`(async () => {
      localStorage.setItem('instar_token', 'made-up');
      const f = document.createElement('iframe');
      f.style.cssText = 'border:0;width:390px;height:844px';
      f.src = '/dashboard/console/#/work/board';
      document.body.replaceChildren(f);
      const until = Date.now() + 15000;
      while (!f.contentDocument?.querySelector('.project-row')) {
        if (Date.now() > until) throw new Error('no project');
        await new Promise(r => requestAnimationFrame(r));
      }
      const doc = f.contentDocument;
      f.contentWindow.fetch = async () => new Response(JSON.stringify({ view: 'full', complete: true,
        momentum: { nodes: [{ title: 'Plan the beds', status: 'active', doneItemId: 'private-check' }] } }));
      const section = doc.querySelector('.projects-section');
      section.querySelector('.project-row').open = true;
      while (!section.querySelector('.project-milestones li')) {
        if (Date.now() > until) throw new Error('no milestone');
        await new Promise(r => requestAnimationFrame(r));
      }
      const condition = section.querySelector('.milestone-condition');
      // A scrollbar can narrow the frame. Clipped text need not widen the document.
      const page = doc.documentElement;
      const text = doc.createRange();
      text.selectNodeContents(condition);
      const fits = () => page.scrollWidth <= page.clientWidth && text.getBoundingClientRect().right <= page.clientWidth;
      const wrapped = fits();
      condition.style.whiteSpace = 'nowrap';
      return { label: condition.textContent, exposed: section.textContent.includes('private-check'), wrapped, forcedLine: fits() };
    })()`);
    expect(result).toEqual({ label: 'Check passed · ' + 'A'.repeat(180), exposed: false, wrapped: true, forcedLine: false });
  }, 60_000);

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

  /** Home as the app shows it, with its status opened: where the cards stand and what lies under the tap, before and after the late answers. */
  const home = (width: number, height: number, hide = false) => browser.runInPage<any>(`(async () => {
    localStorage.setItem('instar_token', 'made-up');
    document.body.replaceChildren();
    const f = document.createElement('iframe'); f.style.cssText = 'border:0;width:${width}px;height:${height}px';
    f.src = '/dashboard/console/?phone=1&w=${width}#/home'; document.body.append(f);
    const until = Date.now() + 15000, wait = async (what, ok) => { while (!ok()) { if (Date.now() > until) throw new Error('not seen: ' + what); await new Promise((r) => setTimeout(r, 20)); } };
    const doc = () => f.contentDocument, q = (s) => doc()?.querySelector(s);
    await wait('the Open link', () => q('#homeNeedsStrip .needs-heading') && q('#card-running .card-foot a'));
    if (${hide}) {
      await doc().fonts.ready;
      const strip = q('#homeNeedsStrip');
      const height = () => strip.getBoundingClientRect().height;
      const status = () => q('.home-details').getBoundingClientRect().top;
      const initial = status();
      q('#homeNeedsStrip .needs-close').click();
      const closed = status(), row = height();
      const released = Number(await (await fetch('/release')).text());
      await wait('closed request and sessions', () => q('#homeNeedsStrip .needs-compact-first')?.textContent.includes('Which paper') && /task-5|See all 5|5 sessions/.test(q('#card-doing').textContent));
      const late = status(), lateRow = height(), sideways = doc().documentElement.scrollWidth > ${width};
      q('#homeNeedsStrip .needs-compact').click();
      return { initial, closed, row, released, late, lateRow, sideways, reopened: status(), text: strip.textContent };
    }
    await doc().fonts.ready; q('.home-details').open = true;
    const open = q('#card-running .card-foot a'); open.scrollIntoView({ block: 'center' });
    const box = open.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
    const still = () => doc().getAnimations().forEach((a) => { try { a.finish(); } catch { /* one without an end */ } }); // a card slides in once
    const tops = () => ['.home-details', '#card-doing', '#card-running', '#card-allowed'].map((s) => Math.round(q(s).getBoundingClientRect().top));
    const under = () => { const a = doc().elementFromPoint(x, y)?.closest('a, button'); return a ? (a.closest('.card')?.id || '') + ' ' + a.textContent : 'nothing'; };
    still(); const before = { tops: tops(), under: under() };
    const released = Number(await (await fetch('/release')).text());
    await wait('the late answers', () => !/Checking/.test(q('#heroTitle').textContent) && /task-5|See all 5|5 sessions/.test(q('#card-doing').textContent));
    await new Promise((r) => f.contentWindow.requestAnimationFrame(() => f.contentWindow.requestAnimationFrame(r)));
    still(); const after = { tops: tops(), under: under() }, at = f.contentWindow.scrollY, sideways = doc().documentElement.scrollWidth > ${width};
    const more = q('#homeNeedsStrip button.needs-more'); if (more) more.click();
    const text = q('#homeNeedsStrip').textContent, cut = [...doc().querySelectorAll('#homeNeedsStrip .needs-title, #homeNeedsStrip .needs-why')].some((e) => e.scrollHeight > e.clientHeight + 1);
    const steps = q('#homeNeedsStrip .needs-instructions'), hidden = !!steps && steps.getBoundingClientRect().height === 0;
    if (more) q('#homeNeedsStrip button[aria-expanded=true].needs-more').click();
    if (JSON.stringify(before) !== JSON.stringify(after)) return { released, before, after }; // a tap would land elsewhere
    f.contentWindow.scrollTo(0, at);
    const wanted = open.getAttribute('href'); doc().elementFromPoint(x, y).click();
    await wait('the tapped page', () => f.contentWindow.location.hash === new URL(wanted, f.contentWindow.location.href).hash);
    return { released, before, after, sideways, text, cut, hidden };
  })()`);

  it('Home gives space back on Hide and keeps the closed row steady through a late answer', async () => {
    for (const [width, height] of [[390, 844], [1280, 728]]) {
      needs = { items: [ask('Which paper should we use?', 'The printer waits')], count: 1, complete: true, couldNotCheck: [] };
      const m = await home(width, height, true);
      expect(m.released).toBeGreaterThanOrEqual(2);
      expect(m.row).toBeGreaterThanOrEqual(44);
      expect(m.row).toBeLessThanOrEqual(64);
      expect(m.initial - m.closed).toBeGreaterThan(100);
      expect([m.late, m.lateRow, m.sideways]).toEqual([m.closed, m.row, false]);
      expect(m.reopened).toBeGreaterThan(m.closed + 100);
      expect(m.text).toContain('Which paper');
    }
  }, 60_000);

  it.each(HOME)('late answers on Home move nothing under the finger: %s', async (_name, answer, whole) => {
    for (const [width, height] of [[390, 844], [1280, 728]]) {
      needs = answer;
      const m = await home(width, height);
      expect(m.released).toBeGreaterThanOrEqual(2);
      expect(m.before.under).toBe('card-running Open');
      expect([width, m.after]).toEqual([width, m.before]);
      expect([m.sideways, m.cut, m.hidden]).toEqual([false, false, false]);
      for (const words of whole) expect(m.text).toContain(words); // one tap away, whole
    }
  }, 60_000);
});
