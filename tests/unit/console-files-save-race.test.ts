/**
 * Files page: the answer to a save counts only for the edit that was sent. The page used to close the editor on
 * every good answer, so text typed while the save ran was lost under the word "Saved.", and the saved text could
 * appear under the name of another file.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

type Answer = { status: number; body: Record<string, unknown> };
const saved = (modified: string): Answer => ({ status: 200, body: { success: true, modified } });

describe('a save that is answered late', () => {
  let dom: JSDOM;
  afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

  /** The shipped page with docs/a.txt open in the editor; every save waits until the case answers it. */
  async function openEditor() {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/settings/files?path=docs%2Fa.txt' });
    const w = dom.window;
    const files: Record<string, string> = { 'docs/a.txt': 'first', 'docs/b.txt': 'other file' };
    const saves: Array<{ path: string; content: string; expectedModified?: string }> = [];
    const waiting: Array<(a: Answer) => void> = [];
    const reply = (status: number, body: unknown) => ({ ok: status < 400, status, json: async () => body });
    for (const [k, v] of Object.entries({
      window: w, document: w.document, location: w.location, history: w.history, localStorage: w.localStorage, sessionStorage: w.sessionStorage,
      requestAnimationFrame: (f: () => void) => setTimeout(f, 0),
      fetch: async (url: string, opts?: { method?: string; body?: string }) => {
        const u = new URL(url, 'http://localhost:4040');
        const p = u.searchParams.get('path') || '';
        if (u.pathname === '/api/files/save') {
          saves.push(JSON.parse(opts!.body!));
          const a = await new Promise<Answer>((resolve) => { waiting.push(resolve); });
          return reply(a.status, a.body);
        }
        if (u.pathname === '/api/files/config') return reply(200, { allowedPaths: ['docs/'], editablePaths: ['docs/'], maxFileSize: 1_048_576, maxEditableFileSize: 204_800 });
        if (u.pathname === '/api/files/list' && p === '') return reply(200, { path: '', entries: [{ name: 'docs', type: 'directory' }] });
        if (u.pathname === '/api/files/read' && p in files) return reply(200, { path: p, content: files[p], size: files[p].length, modified: 'm1', editable: true });
        return reply(404, { error: 'Path not found' });
      },
    })) vi.stubGlobal(k, v);
    vi.resetModules();
    const { renderFiles } = await import('../../dashboard/console/files.js');
    const main = w.document.querySelector('main')!;
    const render = () => renderFiles(main, { get: async () => ({ ok: false }) });
    await render();
    const q = (sel: string) => w.document.querySelector(sel) as HTMLElement | null;
    const editor = () => q('.files-editor') as HTMLTextAreaElement | null;
    const until = (check: () => void) => vi.waitFor(check, { timeout: 2000, interval: 10 });
    const type = (text: string) => { editor()!.value = text; editor()!.dispatchEvent(new w.Event('input')); };
    q('[data-edit]')!.click();
    type('sent');
    return {
      q, editor, until, type, saves,
      said: () => q('.files-status')!.textContent,
      stash: () => Object.values({ ...w.sessionStorage }).join(),
      keySave: () => w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 's', ctrlKey: true, bubbles: true, cancelable: true })),
      /** Answers the oldest open save. */
      answer: async (a: Answer) => { await until(() => expect(waiting.length).toBeGreaterThan(0)); waiting.shift()!(a); await new Promise((r) => setTimeout(r, 30)); },
      show: async (p: string) => { w.location.hash = `#/settings/files?path=${encodeURIComponent(p)}`; await render(); },
    };
  }

  it.each(['the Save button', 'the keyboard'])('typed on after %s: the newer text stays, is not called saved, and saves on the new base', async (how) => {
    const p = await openEditor();
    if (how === 'the keyboard') p.keySave(); else p.q('[data-save]')!.click();
    p.type('sent and more');
    const box = p.editor()!;
    box.setSelectionRange(5, 8);
    await p.answer(saved('m2'));
    expect(p.editor()?.value).toBe('sent and more');
    expect(p.editor()).toBe(box); // the same box: cursor and selection stay
    expect([box.selectionStart, box.selectionEnd]).toEqual([5, 8]);
    expect(p.said()).toBe('Saved, except what you typed since.');
    p.q('[data-save]')!.click();
    await p.answer(saved('m3'));
    expect(p.saves).toEqual([
      { path: 'docs/a.txt', content: 'sent', expectedModified: 'm1' },
      { path: 'docs/a.txt', content: 'sent and more', expectedModified: 'm2' },
    ]);
    expect(p.editor()).toBeNull();
    expect(p.said()).toBe('Saved.');
  });

  it('saved again while the first save runs: the newest text follows after the answer', async () => {
    const p = await openEditor();
    p.keySave();
    p.type('sent and more');
    p.keySave();
    expect(p.saves).toHaveLength(1);
    await p.answer(saved('m2'));
    await p.answer(saved('m3'));
    expect(p.saves.map((s) => [s.content, s.expectedModified])).toEqual([['sent', 'm1'], ['sent and more', 'm2']]);
    expect(p.said()).toBe('Saved.');
  });

  it('another file opened meanwhile keeps its own text, and the answer names the saved file', async () => {
    const p = await openEditor();
    p.q('[data-save]')!.click();
    await p.show('docs/b.txt');
    await p.answer(saved('m2'));
    expect(p.q('.files-name')!.textContent).toBe('b.txt');
    expect(p.q('.files-code')!.textContent).toBe('other file');
    expect(p.said()).toBe('Saved a.txt.');
  });

  it('an edit begun in another file meanwhile is not closed', async () => {
    const p = await openEditor();
    p.q('[data-save]')!.click();
    await p.show('docs/b.txt');
    p.q('[data-edit]')!.click();
    p.type('other file, edited');
    await p.answer(saved('m2'));
    expect(p.editor()?.value).toBe('other file, edited');
    expect(p.said()).toBe('Saved a.txt.');
  });

  it('a sign-out during the save keeps the newest text', async () => {
    const p = await openEditor();
    p.q('[data-save]')!.click();
    p.type('sent and more');
    await p.answer({ status: 401, body: {} });
    expect(p.editor()?.value).toBe('sent and more');
    expect(p.stash()).toContain('"sent and more"');
  });

  it('a conflict: nothing is sent again by itself, and "Overwrite with mine" sends the newest text', async () => {
    const p = await openEditor();
    p.keySave();
    p.type('sent and more');
    p.keySave();
    await p.answer({ status: 409, body: { currentModified: '2026-12-25T10:00:00.000Z' } });
    expect(p.saves).toHaveLength(1);
    p.q('[data-overwrite]')!.click();
    expect(p.saves[1]).toEqual({ path: 'docs/a.txt', content: 'sent and more' });
  });

  it('a failed save keeps the newest text on its old base', async () => {
    const p = await openEditor();
    p.q('[data-save]')!.click();
    p.type('sent and more');
    await p.answer({ status: 500, body: {} });
    expect(p.editor()?.value).toBe('sent and more');
    p.q('[data-save]')!.click();
    expect(p.saves[1]).toEqual({ path: 'docs/a.txt', content: 'sent and more', expectedModified: 'm1' });
  });

  it('nothing typed since: the editor closes and the page says "Saved."', async () => {
    const p = await openEditor();
    p.q('[data-save]')!.click();
    await p.answer(saved('m2'));
    expect(p.editor()).toBeNull();
    expect(p.said()).toBe('Saved.');
    expect(p.q('.files-code')!.textContent).toBe('sent');
  });
});
