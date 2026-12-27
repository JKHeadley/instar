// @vitest-environment jsdom
/// <reference lib="dom" />
/** The document page fills the screen with one button, and goes back. Drives the real page script on a rendered document. */
import { afterEach, describe, expect, it, vi } from 'vitest';

const DOC = '3f0c1d52-8a3e-4c57-9b1e-6f2f3a4b5c6d';
const doc = document as unknown as Record<string, unknown>;
const btn = () => document.getElementById('doc-full-screen');
const words = () => btn()?.textContent ?? null;

/** jsdom has no full screen: a small browser that keeps the state and tells the page, as a real one does. */
function browser(enabled: boolean, refusals = 0) {
  let on: Element | null = null;
  const change = (to: Element | null) => { on = to; document.dispatchEvent(new Event('fullscreenchange')); };
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, get: () => enabled });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => on });
  const enter = vi.fn(async function (this: Element) { if (refusals-- > 0) throw new TypeError('not allowed'); change(this); });
  (document.documentElement as unknown as Record<string, unknown>).requestFullscreen = enter;
  const leave = vi.fn(async () => { change(null); });
  doc.exitFullscreen = leave;
  return { enter, leave, escape: () => change(null), shown: () => on };
}

async function open(inApp = false) {
  vi.resetModules();
  document.body.innerHTML = '<main id="doc"></main>';
  window.history.replaceState(null, '', `/docs/${DOC}`);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  if (inApp) vi.stubGlobal('webkit', { messageHandlers: { instarDocs: { postMessage() {} } } });
  const page = {
    title: 'A plan', agentName: 'Echo', me: { key: 'owner', canComment: false }, primary: { name: 'Plans' }, comments: [],
    versions: [{ id: 'v1', label: '1' }, { id: 'v2', label: '2' }], version: { id: 'v2', label: '2', latest: true },
    blocks: [{ kind: 'para', start: 0, end: 5, runs: [{ text: 'Words' }] }],
  };
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(page), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  // @ts-expect-error a plain browser module without types
  await import('../../dashboard/docs/doc-page.js');
  await vi.waitFor(() => expect(document.querySelector('.doc-header h1')?.textContent).toBe('A plan'));
}

afterEach(async () => {
  // The page places its comments in the next frame: let that frame run while matchMedia is still there.
  await new Promise((done) => requestAnimationFrame(done));
  vi.unstubAllGlobals();
  for (const k of ['fullscreenEnabled', 'fullscreenElement', 'exitFullscreen']) delete doc[k];
  delete (document.documentElement as unknown as Record<string, unknown>).requestFullscreen;
});

describe('the document page and the full screen', () => {
  it('one tap fills the screen with the whole page, the next one goes back', async () => {
    const b = browser(true);
    await open();
    expect(words()).toBe('Full screen');
    btn()!.click();
    await vi.waitFor(() => expect(words()).toBe('Leave full screen'));
    expect(b.shown()).toBe(document.documentElement);
    btn()!.click();
    await vi.waitFor(() => expect(words()).toBe('Full screen'));
    expect(b.leave).toHaveBeenCalledTimes(1);
  });

  it('after Escape the button offers full screen again, and works', async () => {
    const b = browser(true);
    await open();
    expect(words()).toBe('Full screen');
    btn()!.click();
    await vi.waitFor(() => expect(words()).toBe('Leave full screen'));
    b.escape();
    expect(words()).toBe('Full screen');
    btn()!.click();
    await vi.waitFor(() => expect(b.enter).toHaveBeenCalledTimes(2));
  });

  it('the page drawn again in full screen keeps the right words', async () => {
    browser(true);
    await open();
    expect(words()).toBe('Full screen');
    btn()!.click();
    await vi.waitFor(() => expect(words()).toBe('Leave full screen'));
    Array.from(document.querySelectorAll('button')).find((x) => x.textContent === 'Compare')!.click();
    expect(words()).toBe('Leave full screen');
  });

  it('a refusal is said in words until a tap works, and the button keeps telling the truth', async () => {
    browser(true, 1);
    await open();
    expect(words()).toBe('Full screen');
    btn()!.click();
    await vi.waitFor(() => expect(document.getElementById('doc-notice')?.textContent).toBe('Your browser did not change the full screen view. Try again.'));
    expect(words()).toBe('Full screen');
    expect(document.getElementById('doc-notice')!.hidden).toBe(false);
    btn()!.click();
    await vi.waitFor(() => expect(words()).toBe('Leave full screen'));
    expect(document.getElementById('doc-notice')!.hidden).toBe(true);
  });

  it('an app that allows it shows the same button', async () => {
    browser(true);
    await open(true);
    expect(words()).toBe('Full screen');
  });

  it('where full screen is not possible there is no button', async () => {
    browser(false);
    await open();
    expect(btn()).toBeNull();
    browser(false);
    await open(true);
    expect(btn()).toBeNull();
  });
});
