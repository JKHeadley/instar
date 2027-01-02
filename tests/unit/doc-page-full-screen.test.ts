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

async function open(inApp = false, extra: Record<string, unknown> = {}) {
  vi.resetModules();
  document.body.innerHTML = '<main id="doc"></main>';
  window.history.replaceState(null, '', `/docs/${DOC}`);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  if (inApp) vi.stubGlobal('webkit', { messageHandlers: { instarDocs: { postMessage() {} } } });
  const page = {
    title: 'A plan', agentName: 'Echo', me: { key: 'owner', canComment: false }, primary: { name: 'Plans' }, comments: [],
    versions: [{ id: 'v1', label: '1' }, { id: 'v2', label: '2' }], version: { id: 'v2', label: '2', latest: true },
    blocks: [{ kind: 'para', start: 0, end: 5, runs: [{ text: 'Words' }] }], ...extra,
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

it('a reader can retry a refused copy without losing spaces or opening a comment', async () => {
  const writeText = vi.fn(async (_value: string) => undefined).mockRejectedValueOnce(new Error('denied'));
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  vi.doMock('../../dashboard/console/browser-device.js', () => ({
    readAllRecords: async () => [{ deviceId: 'test-browser', host: location.host, status: 'active', privateKey: 'fixture' }],
    createClock: () => ({ now: () => 1, observeDateHeader() {} }),
  }));
  try {
    await open(false, { blocks: [{ kind: 'para', start: 0, end: 9, runs: [{ text: 'A leafy B' }] }] });
  } finally {
    vi.doUnmock('../../dashboard/console/browser-device.js');
  }
  const range = document.createRange();
  const node = document.createTreeWalker(document.getElementById('doc-body')!, NodeFilter.SHOW_TEXT).nextNode()!;
  range.setStart(node, 1);
  range.setEnd(node, 8);
  range.getBoundingClientRect = () => new DOMRect(10, 200, 80, 20);
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
  const controls = () => Array.from(document.querySelectorAll<HTMLButtonElement>('.selection-menu button'));
  await vi.waitFor(() => expect(controls().map(b => b.textContent)).toEqual(['Copy']));
  expect(writeText).not.toHaveBeenCalled();
  const copy = controls()[0];
  copy.click();
  await vi.waitFor(() => expect(copy.textContent).toBe('Copy failed'));
  expect(selection.toString()).toBe(' leafy ');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
  expect(document.querySelector('.sheet')).toBeNull();
  copy.click();
  await vi.waitFor(() => expect(copy.textContent).toBe('Copied'));
  expect(writeText.mock.calls).toEqual([[' leafy '], [' leafy ']]);
  selection.removeAllRanges();
  document.dispatchEvent(new Event('selectionchange'));
  await vi.waitFor(() => expect(controls()).toHaveLength(0));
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

it('shows five other names on one line and opens server destinations only for the owner', async () => {
  const primary = { name: 'Beds', href: 'https://t.me/c/42/9' };
  const discussions = ['Ash', 'Birch', 'Cedar', 'Elm', 'Fir', 'Pine', 'Yew'].map((name, i) =>
    ({ name, href: 'https://t.me/c/42/' + (12 + i) }));
  for (const isOwner of [false, true]) {
    await open(false, { primary, discussions, me: { isOwner } });
    expect(Array.from(document.querySelectorAll('.discussed'), p => p.textContent)).toEqual([
      'Discussed in: Beds', 'Also in: Ash, Birch, Cedar, Elm, Fir and 2 more',
    ]);
    // No send address means this reader may not send, not that the conversation is gone.
    expect(document.querySelector<HTMLButtonElement>('.bar .btn.primary')?.title).toBe('');
    const anchors = Array.from(document.querySelectorAll('.discussed a'));
    expect(anchors.map(a => a.getAttribute('href'))).toEqual(isOwner ? [primary, ...discussions.slice(0, 5)].map(d => d.href) : []);
    for (const a of anchors) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener');
    }
    // One tap names the rest, so the owner reaches each of them.
    document.querySelector<HTMLButtonElement>('.discussed button')!.click();
    expect(document.querySelectorAll('.discussed')[1].textContent).toBe('Also in: Ash, Birch, Cedar, Elm, Fir, Pine, Yew');
    expect(document.querySelectorAll('.discussed a')).toHaveLength(isOwner ? 8 : 0);
    expect(document.querySelector('.discussed button')).toBeNull();
  }
});

describe('reading the page again', () => {
  afterEach(() => { vi.doUnmock('../../dashboard/console/browser-device.js'); });
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  const title = () => document.querySelector('.doc-header h1')?.textContent;
  const NEW = { title: 'New plan', version: { id: 'v2', label: '2', latest: true } };
  /** Every request waits for its answer here; one that the page stops ends like in a browser. */
  const hold = () => {
    const asked: Array<{ what: string; answer: (status: number, page?: Record<string, unknown>) => Promise<unknown> }> = [];
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => new Promise((done, stop) => {
      init?.signal?.addEventListener('abort', () => stop(new Error('stopped')));
      asked.push({ what: url.split('/').pop()!, answer: (status, page = {}) => {
        done({ ok: status === 200, status, headers: new Headers(), json: async () => ({ me: { isOwner: true }, comments: [], blocks: [],
          versions: [{ id: 'v1', label: '1' }, { id: 'v2', label: '2' }], primary: { name: 'Plans' }, ...page }) });
        return frame();
      } });
    }));
    return asked;
  };
  const pick = (id: string) => {
    const select = document.getElementById('doc-version') as HTMLSelectElement;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    return frame();
  };

  it('keeps the newest read when an older one answers late, and a refresh keeps the version just picked', async () => {
    for (const late of [200, 401, 500]) {
      await open(true);
      const asked = hold();
      await pick('v1');
      await pick('v2');
      await asked[1].answer(200, NEW);
      await asked[0].answer(late, { title: 'Old plan', version: { id: 'v1', label: '1' }, discussions: [{ name: 'Old beds', href: 'https://t.me/c/42/12' }] });
      expect(title()).toBe('New plan');
      // This answer has neither further conversations nor addresses, as an older server gives it.
      expect(Array.from(document.querySelectorAll('.discussed'), p => p.textContent)).toEqual(['Discussed in: Plans']);
      expect(document.querySelector('.discussed a')).toBeNull();
      expect(document.getElementById('doc-notice')?.hidden).toBe(true);
    }
    await open(true);
    const asked = hold();
    const refresh = () => { window.dispatchEvent(new CustomEvent('instar-docs', { detail: { type: 'refresh' } })); return frame(); };
    const first = () => asked.filter(a => a.what.endsWith('?version=v1'));
    await pick('v1');
    await refresh();
    expect(first()).toHaveLength(2);
    // A failed read leaves the shown version in place, also for the next refresh.
    await first()[1].answer(500);
    await refresh();
    expect(first()).toHaveLength(2);
  });

  it('a version picked during a new sign-in is read once that is done, and a refused sign-in keeps its words', async () => {
    vi.doMock('../../dashboard/console/browser-device.js', () => ({
      readAllRecords: async () => [{ deviceId: 'fern-computer', host: location.host, status: 'active', privateKey: 'made-up' }],
      createClock: () => ({ now: () => 1, observeDateHeader() {} }),
      newRequestId: () => 'request-1', sha256Hex: async () => 'ab', signText: async () => 'signed', b64url: () => 'words',
    }));
    for (const signIn of [200, 500]) {
      await open();
      const asked = hold();
      const what = () => asked.map(a => a.what);
      await pick('v1');
      await asked[0].answer(401);
      expect(what()).toEqual(['page-data?version=v1', 'session']);
      await pick('v2');
      expect(what()).toEqual(['page-data?version=v1', 'session']);
      await asked[1].answer(signIn);
      if (signIn === 200) {
        expect(what().slice(2)).toEqual(['page-data?version=v2']);
        await asked[2].answer(200, NEW);
        expect(title()).toBe('New plan');
      } else {
        expect(what()).toHaveLength(2);
        expect(document.querySelector('.page-message.bad')).not.toBeNull();
      }
    }
  });
});
