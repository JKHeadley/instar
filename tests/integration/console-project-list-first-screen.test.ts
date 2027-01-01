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

  it.each([390, 1280])('shows chat search feedback before selecting a result at %i px', async width => {
    const result = await browser.runInPage<any>(`(async () => {
      const f = document.createElement('iframe');
      f.style.cssText = 'border:0;width:${width}px;height:${width === 390 ? 844 : 728}px';
      const loaded = new Promise(resolve => f.onload = resolve);
      f.srcdoc = '<!doctype html><link rel="stylesheet" href="/dashboard/console/console.css"><main></main>' +
        '<script type="module">import { renderChats } from "/dashboard/console/chats.js";' +
        'window.renderChats = renderChats;</script>';
      document.body.replaceChildren(f);
      await loaded;
      const d = f.contentDocument;
      const page = f.contentWindow.renderChats(d.querySelector('main'), {});
      await page.startPromise;
      try {
        for (const name of ['startPolling','showSavedList','loadList','paintList','showSnapshot','loadFirst','loadLiveSession','announce']) page[name] = () => {};
        page.ensureOutbox = async () => null;
        page.openApp();
        page.onQuery('c=telegram:77');
        const panel = d.querySelector('.chat-search-panel');
        if (!panel) return { panel: false };
        panel.open = true;
        const search = page.search;
        search.filters.open = true;
        search.input.value = 'beets';
        const ref = 'telegram:77';
        const hit = { ref, platform: 'telegram', title: 'Plot', messageId: 'in:3', snippet: 'We planted beets.' };
        const visible = node => {
          if (!node) return false;
          const box = node.getBoundingClientRect(), bounds = panel.getBoundingClientRect();
          return box.height > 0 && box.top >= panel.firstElementChild.getBoundingClientRect().bottom - 1 &&
            box.bottom <= Math.min(bounds.bottom, f.contentWindow.innerHeight) + 1;
        };
        const feedback = [], modes = [];
        for (const answer of [{ ok: true, data: { ref, results: [] } }, { ok: false, status: 500 },
          { ok: true, data: { ref, results: [hit] } }]) {
          panel.scrollTop = 0;
          page.catchupRead = async () => answer;
          await search.run();
          await d.fonts.ready;
          feedback.push(visible(search.status) && !!search.status.textContent);
          if (${width} === 390 && !search.results.childElementCount) modes.push(Object.values(search.chips).every(visible));
        }
        const snippet = visible(panel.querySelector('.chat-row-preview'));
        const heading = panel.firstElementChild.getBoundingClientRect().top >= panel.getBoundingClientRect().top - 1;
        let switched = true;
        if (${width} === 1280) {
          const all = d.querySelector('.chat-list .chat-search-all');
          switched = !!all && all.getBoundingClientRect().height > 0 && all.textContent === 'Search all conversations';
          if (switched) {
            all.click();
            switched = d.activeElement === search.input && !search.input.value && !search.results.childElementCount &&
              d.querySelector('.chat-list .chat-search-input') === search.input && !search.conversation();
          }
        }
        return { feedback, modes, snippet, heading, switched };
      } finally { page.dispose(); }
    })()`);
    expect(JSON.stringify(result)).toBe(JSON.stringify({ feedback: [true, true, true], modes: width === 390 ? [true, true] : [], snippet: true, heading: true, switched: true }));
  }, 30_000);

  it.each([390, 1280])('reads only local chat prose and stops on a second tap, chat change and disposal at %i px', async width => {
    const message = ['**Visit** [the garden](https://example.invalid/path)', '```js', 'skip()', '```', 'Bring `mint`.'].join('\n');
    const result = await browser.runInPage<any>(`(async () => {
      const f = document.createElement('iframe');
      f.style.cssText = 'border:0;width:${width}px;height:800px';
      const loaded = new Promise(resolve => f.onload = resolve);
      f.srcdoc = '<!doctype html><link rel="stylesheet" href="/dashboard/console/console.css"><main></main>' +
        '<script type="module">import { renderChats } from "/dashboard/console/chats.js";' +
        'import { createLifecycle } from "/dashboard/console/page-lifecycle.js";' +
        'window.chat = { renderChats, createLifecycle };</script>';
      document.body.replaceChildren(f);
      await loaded;
      const w = f.contentWindow, d = w.document, calls = [];
      const remote = { localService: false }, local = { localService: true, default: true }, other = { localService: true, lang: 'xx' };
      let voices = [remote, {}, { localService: 'true' }], last;
      const speech = Object.assign(new w.EventTarget(), {
        getVoices: () => voices,
        speak(u) { last = u; calls.push(u.voice === local ? u.text : 'unsafe'); },
        cancel() { calls.push('stop'); }
      });
      Object.defineProperties(w, {
        speechSynthesis: { value: speech },
        SpeechSynthesisUtterance: { value: class { constructor(text) { this.text = text; } } }
      });
      const life = w.chat.createLifecycle({ report(e) { calls.push(String(e)); } });
      const main = d.querySelector('main');
      const page = w.chat.renderChats(main, life.begin('work/chats'));
      await page.startPromise;
      // Supply history in memory and skip the other signed reads in this isolated frame.
      for (const name of ['paintList','showSnapshot','loadFirst','loadAppStrip','loadLiveSession','announce']) page[name] = () => {};
      page.pageEl = main;
      main.className = 'chats-page';
      page.viewEl = d.createElement('section');
      page.viewEl.className = 'chat-view';
      page.linkNoteEl = d.createElement('p');
      main.replaceChildren(page.viewEl);
      const open = id => {
        life.tryQuery('work/chats', 'c=telegram:' + id);
        page.view.list = [${JSON.stringify(message)}, 'https://example.invalid', '~~~\\nskip\\n~~~'].map((text, i) =>
          ({ id: 'row-' + i, text, side: 'left', attachments: [] }));
        page.paintBubbles(page.view);
      };
      const menu = () => d.querySelector('.chat-bubble .chat-msg-menu');
      const stop = () => d.querySelector('.chat-meta .chat-read-stop');
      const choose = () => {
        menu().click();
        const choice = [...d.querySelectorAll('.sheet-body button')].find(b => b.textContent === 'Read aloud');
        choice.click();
      };
      open(1);
      const hidden = !menu() && !stop();
      voices.push(other, local);
      speech.dispatchEvent(new w.Event('voiceschanged'));
      const count = d.querySelectorAll('.chat-bubble .chat-msg-menu').length;
      if (!menu()) return { hidden, count };
      const idle = !stop() && !main.textContent.includes('Read aloud');
      choose();
      const closed = !d.querySelector('.sheet');
      const box = stop().getBoundingClientRect();
      const fits = box.width > 0 && box.height >= 44 && box.left >= 0 && box.right <= w.innerWidth;
      const first = last, reading = stop().textContent;
      stop().click();
      const stopped = !stop();
      choose();
      first.onend();
      const stillReading = stop().textContent;
      open(2);
      choose();
      last.onerror();
      const reset = !stop();
      voices = [remote];
      choose();
      const gone = !menu() && !stop();
      voices.push(local);
      speech.dispatchEvent(new w.Event('voiceschanged'));
      choose();
      life.dispose();
      return { hidden, count, idle, closed, fits, reading, stopped, stillReading, reset, gone, calls };
    })()`);
    const words = 'Visit the garden\nBring mint.';
    expect(result).toEqual({ hidden: true, count: 1, idle: true, closed: true, fits: true, reading: 'Stop reading',
      stopped: true, stillReading: 'Stop reading', reset: true, gone: true, calls: [words, 'stop', words, 'stop', words, words, 'stop'] });
  }, 60_000);

  const measureMilestone = (width: number, words: string, measureLine: string) => {
    longCondition = true;
    return browser.runInPage<any>(`(async () => {
      localStorage.setItem('instar_token', 'made-up');
      const f = document.createElement('iframe');
      f.style.cssText = 'border:0;width:${width}px;height:844px';
      f.src = '/dashboard/console/#/work/board';
      document.body.replaceChildren(f);
      const until = Date.now() + 15000;
      while (!f.contentDocument?.querySelector('.project-row')) {
        if (Date.now() > until) throw new Error('no project');
        await new Promise(r => requestAnimationFrame(r));
      }
      const doc = f.contentDocument;
      f.contentWindow.fetch = async () => new Response(JSON.stringify({ view: 'full', complete: true,
        momentum: { nodes: [{ title: 'Plan the beds', status: 'active', doneItemId: 'private-check', result: ${JSON.stringify(words)} }] } }));
      const section = doc.querySelector('.projects-section');
      section.querySelector('.project-row').open = true;
      while (!section.querySelector('.project-milestones li')) {
        if (Date.now() > until) throw new Error('no milestone');
        await new Promise(r => requestAnimationFrame(r));
      }
      await doc.fonts.ready;
      const settle = async () => {
        for (let i = 0; i < 3; i++) await new Promise(r => f.contentWindow.requestAnimationFrame(r));
      };
      await settle();
      const resultLine = () => section.querySelector('.milestone-result');
      const plain = () => {
        const line = resultLine();
        const control = 'button, [role="button"], [aria-expanded]';
        return !!line && line.tabIndex < 0 && !line.matches(control) && !line.querySelector(control) &&
          line.scrollHeight <= line.clientHeight + 1;
      };
      ${measureLine}
    })()`);
  };

  it('keeps request links and their states inside the phone after expansion', async () => {
    const result = await browser.runInPage<any>(`(async () => {
      const f = document.createElement('iframe');
      f.style.cssText = 'border:0;width:390px;height:844px';
      const loaded = new Promise(resolve => f.onload = resolve);
      f.srcdoc = '<!doctype html><link rel="stylesheet" href="/dashboard/console/console.css"><main></main>' +
        '<script type="module">import { projectsSection } from "/dashboard/console/projects.js";' +
        'window.projectsSection = projectsSection;</script>';
      document.body.replaceChildren(f);
      await loaded;
      const w = f.contentWindow, doc = f.contentDocument;
      const key = 'telegram:42';
      const board = { viewer: { role: 'owner' }, projects: [{ key, title: 'Garden', conversationName: 'Spring' + 'x'.repeat(90) }] };
      const source = { kind: 'new-request', at: '2026-06-04T12:00:00Z', sourceKey: 's', conversationKey: key };
      const r = { id: 'a', createdAt: source.at, link: { project: key }, state: 'done', requesterRole: 'owner', sources: [source] };
      w.fetch = async url => new Response(JSON.stringify(url === '/projects' ? { items: [], count: 0 }
        : url === '/work/projects' ? board : url.startsWith('/intent/requests?') ? { count: 1, requests: [r] }
        : url === '/intent/requests/a' ? { request: { ...r, sources: [{ ...source, words: { quotes: ['W'.repeat(300)] } }] } } : {}));
      const section = w.projectsSection(board, { openKey: key });
      doc.querySelector('main').append(section);
      await doc.fonts.ready;
      const frame = () => new Promise(resolve => w.requestAnimationFrame(resolve));
      await frame();
      await frame();
      const summary = section.querySelector('.rq-fold > summary');
      if (!summary) return { found: false };
      summary.click();
      for (let i = 0; i < 60 && !section.querySelector('.rq-excerpt'); i++) {
        section.querySelector('.rq-row')?.scrollIntoView();
        await frame();
      }
      const link = section.querySelector('a.rq-row'), excerpt = section.querySelector('.rq-excerpt');
      if (!link || !excerpt) return { expanded: false };
      return { open: section.querySelector('.project-row').open,
        fits: doc.documentElement.scrollWidth <= doc.documentElement.clientWidth,
        taps: summary.offsetHeight >= 44 && link.offsetHeight >= 44,
        below: link.querySelector('.rq-state').getBoundingClientRect().top >= link.querySelector('small').getBoundingClientRect().bottom,
        clamped: excerpt.clientHeight > 0 && excerpt.clientHeight <= 2 * parseFloat(w.getComputedStyle(excerpt).lineHeight) + 1 && excerpt.scrollHeight > excerpt.clientHeight };
    })()`);
    expect(result).toEqual({ open: true, fits: true, taps: true, below: true, clamped: true });
  }, 60_000);

  it('wraps the linked condition inside a phone without exposing the check key', async () => {
    const result = await measureMilestone(390, '', `
      const condition = section.querySelector('.milestone-condition');
      // A scrollbar can narrow the frame. Clipped text need not widen the document.
      const page = doc.documentElement;
      const text = doc.createRange();
      text.selectNodeContents(condition);
      const fits = () => page.scrollWidth <= page.clientWidth && text.getBoundingClientRect().right <= page.clientWidth;
      const wrapped = fits();
      condition.style.whiteSpace = 'nowrap';
      return { label: condition.textContent, exposed: section.textContent.includes('private-check'), wrapped, forcedLine: fits() };
    `);
    expect(result).toEqual({ label: 'Check passed · ' + 'A'.repeat(180), exposed: false, wrapped: true, forcedLine: false });
  }, 60_000);

  it.each([390, 1280])('folds the project result to two lines and expands it on tap at %i px', async width => {
    const words = 'The beds have labels. ' + 'W'.repeat(360);
    const measured = await measureMilestone(width, words, `
      const line = resultLine();
      const button = line?.matches('button') ? line : line?.querySelector('button');
      if (!button) return null;
      const height = () => line.getBoundingClientRect().height;
      const limit = 2 * parseFloat(f.contentWindow.getComputedStyle(line).lineHeight);
      const folded = height();
      button.click();
      const span = button.querySelector('span');
      const whole = button.getAttribute('aria-expanded') === 'true' && height() > limit &&
        span.scrollHeight <= span.clientHeight + 1 && doc.documentElement.scrollWidth <= doc.documentElement.clientWidth;
      button.click();
      return { label: line.textContent, folded: Math.abs(folded - limit) <= 1, whole,
        restored: height() === folded && button.getAttribute('aria-expanded') === 'false' };
    `);
    expect(measured).toEqual({ label: 'Done when · Set by the project · ' + words, folded: true, whole: true, restored: true });
  }, 60_000);

  it.each([390, 1280])('leaves a short result plain beside the linked check at %i px', async width => {
    const measured = await measureMilestone(width, 'All beds drain.', `
      if (!plain()) return null;
      const style = node => f.contentWindow.getComputedStyle(node);
      const line = resultLine();
      const check = section.querySelector('.milestone-condition');
      return { label: line.textContent, quiet: ['color', 'fontSize', 'fontWeight'].every(k => style(line)[k] === style(check)[k]) };
    `);
    expect(measured).toEqual({ label: 'Done when · Set by the project · All beds drain.', quiet: true });
  }, 60_000);

  it('folds on narrowing and keeps focus on the opened result when widening removes the button', async () => {
    const words = 'Each seed tray has a label with the variety and planting date. The garden log records when the first shoots appeared.';
    const measured = await measureMilestone(1280, words, `
      if (!plain()) return null;
      f.style.width = '390px';
      await settle();
      const button = resultLine()?.querySelector('button');
      if (button?.getAttribute('aria-expanded') !== 'false') return null;
      button.focus();
      button.click();
      const opened = button.getAttribute('aria-expanded') === 'true';
      f.style.width = '1280px';
      await settle();
      return { opened, plain: plain(), focused: doc.activeElement === resultLine(), label: resultLine()?.textContent };
    `);
    expect(measured).toEqual({ opened: true, plain: true, focused: true, label: 'Done when · Set by the project · ' + words });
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
