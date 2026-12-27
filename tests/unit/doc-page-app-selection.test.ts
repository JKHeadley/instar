// @vitest-environment jsdom
/**
 * Selecting text in a document inside the apps only selects. The app opens its comment editor as soon as it gets the page's
 * `selection` message, so the page may send it only when Comment is tapped. Drives the real page script on a rendered document.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const DOC = '3f0c1d52-8a3e-4c57-9b1e-6f2f3a4b5c6d';
const TEXT = 'Select these words and copy them';
type Sent = { type: string; [k: string]: unknown };

describe('the document page inside an app', () => {
  let sent: Sent[]; let canComment: boolean;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const pill = () => document.querySelector<HTMLButtonElement>('.pill');
  const shown = () => { const p = pill(); return Boolean(p && !p.hidden); };
  const selections = () => sent.filter((m) => m.type === 'selection');

  function select(from: number, to: number) {
    const node = document.createTreeWalker(document.getElementById('doc-body')!, NodeFilter.SHOW_TEXT).nextNode()!;
    const range = document.createRange();
    range.setStart(node, from); range.setEnd(node, to);
    const sel = window.getSelection()!;
    sel.removeAllRanges(); sel.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  }

  beforeEach(() => { sent = []; canComment = true; });
  async function open() {
    vi.resetModules();
    document.body.innerHTML = '<main id="doc"></main>';
    window.history.replaceState(null, '', `/docs/${DOC}`);
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal('webkit', { messageHandlers: { instarDocs: { postMessage: (m: Sent) => { sent.push(m); } } } });
    Range.prototype.getBoundingClientRect = () => ({ top: 200, bottom: 220, left: 40, right: 140, width: 100, height: 20, x: 40, y: 200, toJSON: () => ({}) });
    const page = {
      title: 'A plan', agentName: 'Echo', me: { key: 'owner', canComment }, primary: { name: 'Plans' }, comments: [], versions: [{ id: 'v1', label: '1' }],
      version: { id: 'v1', label: '1', latest: true }, blocks: [{ kind: 'para', start: 0, end: TEXT.length, runs: [{ text: TEXT }] }],
    };
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(page), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    // @ts-expect-error a plain browser module without types
    await import('../../dashboard/docs/doc-page.js');
    await vi.waitFor(() => expect(sent.some((m) => m.type === 'ready')).toBe(true));
  }
  afterEach(async () => {
    window.getSelection()?.removeAllRanges();
    // The page places its comments in the next frame: let that frame run while matchMedia is still there.
    await new Promise((done) => requestAnimationFrame(done));
    vi.unstubAllGlobals();
  });

  it('selecting text sends nothing and shows Comment; clearing the selection takes it away', async () => {
    await open();
    select(7, 18);
    await wait(500);
    expect(selections()).toEqual([]);
    expect(shown()).toBe(true);
    window.getSelection()!.removeAllRanges();
    document.dispatchEvent(new Event('selectionchange'));
    await vi.waitFor(() => expect(shown()).toBe(false));
    expect(selections()).toEqual([]);
  });

  it('a tap on Comment sends the selection once, in the form the released apps read, and again for the same words later', async () => {
    await open();
    select(7, 18);
    await vi.waitFor(() => expect(shown()).toBe(true));
    pill()!.click();
    expect(selections()).toEqual([{ type: 'selection', docId: DOC, start: 7, end: 18 }]);
    expect(shown()).toBe(false);
    expect(document.querySelector('textarea')).toBeNull(); // the app has its own sheet
    select(7, 18); // the reader cancelled there and selects the same words again
    await vi.waitFor(() => expect(shown()).toBe(true));
    pill()!.click();
    expect(selections()).toHaveLength(2);
  });

  it('a reader who may not comment selects without a button', async () => {
    canComment = false;
    await open();
    select(7, 18);
    await wait(500);
    expect(shown()).toBe(false);
    expect(selections()).toEqual([]);
  });
});
