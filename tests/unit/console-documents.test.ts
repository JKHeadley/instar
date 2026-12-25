/** The console's Documents list (instar-document-viewer §3.6): words only, never document content. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
// @ts-expect-error — plain browser module
import { conversationWords, renderDocuments, rowWords } from '../../dashboard/console/documents.js';
// @ts-expect-error — plain browser module
import { GROUPS, CONSOLE_ONLY_TABS, NATIVE_PAGES } from '../../dashboard/console/nav-model.js';

describe('console documents list', () => {
  it('names a row by title, version, open comments and its conversation', () => {
    expect(rowWords({ title: 'Plan', version: 3, openComments: 2, primary: 'telegram:7' })).toEqual({ title: 'Plan', sub: 'version 3, 2 open comments · A Telegram conversation' });
    expect(rowWords({ title: 'Plan', version: 3, openComments: 2, primary: 'telegram:7' }, { 7: 'Dashboard makeover' }).sub).toBe('version 3, 2 open comments · Telegram: Dashboard makeover');
    // The topic id never stands in for the conversation's name.
    expect(conversationWords('telegram:145840')).not.toMatch(/145840/);
    expect(rowWords({ title: null, version: 1, openComments: 1, primary: 'app:x' }).title).toContain('only its conversation can read it');
    expect(conversationWords('app:abc')).toBe('App conversation');
  });
  it('is a Work tile that hides itself when documents are off', () => {
    const tab = GROUPS.find((g: { id: string }) => g.id === 'work').tabs.find((t: { id: string }) => t.id === 'documents');
    expect(tab.probe).toBe('/docs/health');
    expect(CONSOLE_ONLY_TABS).toContain('documents');
    expect(NATIVE_PAGES.documents).toBe('#/work/documents');
  });
});

describe('the Documents page reads its two lists apart', () => {
  let dom: JSDOM;
  beforeEach(() => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/documents' });
    for (const [k, v] of Object.entries({ window: dom.window, document: dom.window.document, location: dom.window.location, history: dom.window.history })) vi.stubGlobal(k, v);
  });
  afterEach(() => { vi.unstubAllGlobals(); dom.window.close(); });

  const got = (...documents: unknown[]) => ({ ok: true, data: { documents } });
  const failed = (reason: string, status?: number) => ({ ok: false, reason, status });
  const PLAN = { id: 'made-up-1', title: 'Garden plan', version: 1, openComments: 0, primary: 'app:x' };
  const ASK = { id: 'made-up-2', title: 'Fence colour', question: 'Green or brown?' };
  const UNSURE = 'Couldn’t check whether a document waits for your decision';
  /** The page with these two answers: its text, its open decisions and whether it says that something was not read. */
  async function page(docs: unknown, decisions: unknown) {
    const main = dom.window.document.querySelector('main')!;
    const get = async (path: string) => (path === '/docs' ? docs : path === '/docs/decisions/waiting' ? decisions : failed('no answer'));
    await renderDocuments(main, { get });
    return { text: main.textContent!, asks: [...main.querySelectorAll('[data-operator-need]')].map((n) => n.textContent) };
  }

  it('both answer: the decision leads, then the documents, and nothing is in doubt', async () => {
    const p = await page(got(PLAN), got(ASK));
    expect(p.asks).toEqual(['Decide: Fence colourGreen or brown?']);
    expect(p.text).toContain('1 document, no open comments.');
    expect(p.text).not.toContain('Couldn’t');
  });

  it('the documents fail: the decision that arrived is still shown', async () => {
    const p = await page(failed('no answer within 20 seconds, twice'), got(ASK));
    expect(p.asks).toEqual(['Decide: Fence colourGreen or brown?']);
    expect(p.text).toContain('Couldn’t read the documents: no answer within 20 seconds, twice.');
    expect(p.text).not.toContain('No documents yet.');
    expect(p.text).not.toContain(UNSURE);
  });

  it('the decisions fail: the documents are shown, and the page says what it could not check', async () => {
    const p = await page(got(PLAN), failed('the server answered 500, twice', 500));
    expect(p.text).toContain(`${UNSURE}: the server answered 500, twice.`);
    expect(p.text).toContain('Garden plan');
  });

  it('both fail: both are said', async () => {
    const p = await page(failed('the server could not be reached, twice'), failed('the server could not be reached, twice'));
    expect(p.text).toContain('Couldn’t read the documents');
    expect(p.text).toContain(UNSURE);
  });

  it('an answer without a list is not an empty list', async () => {
    const p = await page({ ok: true, data: {} }, { ok: true, data: {} });
    expect(p.text).toContain('Couldn’t read the documents: the answer had no list.');
    expect(p.text).toContain(`${UNSURE}: the answer had no list.`);
    expect(p.text).not.toContain('No documents yet.');
  });

  it('both lists really empty: no documents, no doubt', async () => {
    const p = await page(got(), got());
    expect(p.text).toContain('No documents yet.');
    expect(p.text).not.toContain('Couldn’t');
  });

  it('somebody who may not decide: the documents, and no line about decisions', async () => {
    const p = await page(got(PLAN), failed('the server answered 404', 404));
    expect(p.text).toContain('1 document, no open comments.');
    expect(p.text).not.toContain('Couldn’t');
  });

  // The console reads a failed list again and then adds ", twice"; the other list may have arrived meanwhile.
  describe.each(['', ', twice'])('the answer is final, reason ending in "%s"', (again) => {
    it('documents switched off: the page says only that', async () => {
      const p = await page(failed(`switched off on this agent${again}`), got(ASK));
      expect(p.text).toBe('DocumentsDocuments are not switched on for this agent.');
    });
    it('documents, signed out: the page says only that', async () => {
      const p = await page(failed(`not signed in${again}`, 401), got(ASK));
      expect(p.text).toBe(`Can’t tellnot signed in${again}`);
    });
    it.each(['switched off on this agent', 'not signed in'])('decisions, %s: the documents, and no line about decisions', async (why) => {
      const p = await page(got(PLAN), failed(`${why}${again}`));
      expect(p.text).toContain('1 document, no open comments.');
      expect(p.text).not.toContain('Couldn’t');
    });
  });
});
