/**
 * Paste sheet: a good answer clears only what was sent. It used to empty both boxes, so a text or label written
 * while the paste was on its way was lost.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { JSDOM } from 'jsdom';

describe('a paste that is answered late', () => {
  let dom: JSDOM;
  afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

  /** The shipped sheet with two sessions and "first" / "label one" on its way; the case gives the answer. */
  async function sendFirst(firstLabel = 'label one') {
    dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost:4040/dashboard/console/#/work/sessions' });
    const w = dom.window;
    const posts: Array<Record<string, unknown>> = [];
    let answer!: (status: number, body: unknown) => void;
    for (const [k, v] of Object.entries({
      window: w, document: w.document, location: w.location, localStorage: w.localStorage, requestAnimationFrame: (f: () => void) => setTimeout(f, 0),
      fetch: (_url: string, opts: { body: string }) => { posts.push(JSON.parse(opts.body)); return new Promise((resolve) => { answer = (status, body) => resolve({ ok: status < 400, status, json: async () => body }); }); },
    })) vi.stubGlobal(k, v);
    vi.resetModules();
    const { openPasteSheet } = await import('../../dashboard/console/paste.js');
    const row = (name: string, title: string, at: string) => ({ key: name, title, session: { name, startedAt: at } });
    const get = vi.fn(async () => ({ ok: true, data: { pastes: [], stats: { retentionDays: 7 } } }));
    openPasteSheet({ ctx: { get }, rows: [row('one', 'Session one', '2026-12-25T11:00:00Z'), row('two', 'Session two', '2026-12-25T10:00:00Z')], openHref: () => '#' });
    const q = (sel: string) => w.document.querySelector(sel) as HTMLElement;
    const text = q('.paste-text') as HTMLTextAreaElement;
    const label = q('input[type="text"]') as HTMLInputElement;
    const target = q('select') as HTMLSelectElement;
    const put = (box: HTMLTextAreaElement | HTMLInputElement, value: string) => { box.value = value; box.dispatchEvent(new w.Event('input')); };
    put(text, 'first'); put(label, firstLabel);
    const send = q('[data-paste-send]') as HTMLButtonElement;
    send.click();
    expect(send.disabled).toBe(true);
    const said = () => q('.paste-result').textContent;
    const reply = async (status: number, body: unknown) => { answer(status, body); await vi.waitFor(() => expect(send.disabled).toBe(false), { timeout: 5000, interval: 10 }); };
    return { q, text, label, target, put, posts, get, said, reply, pick: (v: string) => { target.value = v; target.dispatchEvent(new w.Event('change')); }, delivered: () => reply(201, { ok: true, status: 'notified', sessionName: 'one', pasteId: 'p1', contentLength: 5 }) };
  }

  it('a text written meanwhile stays, is counted and is not sent by itself', async () => {
    const p = await sendFirst();
    p.put(p.text, 'second text');
    await p.delivered();
    expect(p.text.value).toBe('second text');
    expect(p.label.value).toBe('');
    expect(p.q('.paste-count').textContent).toContain('11 characters');
    expect(p.said()).toBe('Delivered 5 characters to Session one. Your new text hasn’t been sent.');
    expect(p.posts).toEqual([{ content: 'first', label: 'label one', targetSession: 'one' }]);
    expect(p.get).toHaveBeenCalledTimes(2); // recent pastes are still read again
  });

  it('a label written meanwhile stays, and the sent text goes', async () => {
    const p = await sendFirst();
    p.put(p.label, 'label two');
    await p.delivered();
    expect(p.label.value).toBe('label two');
    expect(p.text.value).toBe('');
    expect(p.said()).toBe('Delivered 5 characters to Session one.');
  });

  it('a whole next draft for another session stays, and goes there on the next press', async () => {
    const p = await sendFirst();
    p.pick('two');
    p.put(p.text, 'second text'); p.put(p.label, 'label two');
    await p.delivered();
    expect([p.target.value, p.text.value, p.label.value]).toEqual(['two', 'second text', 'label two']);
    p.q('[data-paste-send]').click();
    expect(p.posts[1]).toEqual({ content: 'second text', label: 'label two', targetSession: 'two' });
  });

  it('only the target switched: the boxes are emptied, the choice stays, and the answer names the session that got it', async () => {
    const p = await sendFirst();
    p.pick('two');
    await p.delivered();
    expect([p.target.value, p.text.value, p.label.value]).toEqual(['two', '', '']);
    expect(p.said()).toBe('Delivered 5 characters to Session one.');
  });

  it('a label with spaces around it counts as unchanged', async () => {
    const p = await sendFirst('  label one ');
    await p.delivered();
    expect(p.posts[0].label).toBe('label one');
    expect(p.label.value).toBe('');
  });

  it('a queued paste clears what was sent and keeps what was written since', async () => {
    const p = await sendFirst();
    p.put(p.text, 'second text');
    await p.reply(201, { ok: true, status: 'queued', pasteId: 'p1', contentLength: 5 });
    expect([p.text.value, p.label.value]).toEqual(['second text', '']);
    expect(p.said()).toContain('No session was ready');
    expect(p.said()).toContain('Your new text hasn’t been sent.');
  });

  it('a failed send keeps everything', async () => {
    const p = await sendFirst();
    p.put(p.text, 'second text');
    await p.reply(503, {});
    expect([p.text.value, p.label.value]).toEqual(['second text', 'label one']);
    expect(p.said()).toContain('Not sent');
  });

  it('nothing written meanwhile: both boxes are emptied', async () => {
    const p = await sendFirst();
    await p.delivered();
    expect([p.text.value, p.label.value]).toEqual(['', '']);
    expect(p.q('.paste-count').textContent).toBe('Nothing pasted yet.');
    expect(p.said()).toBe('Delivered 5 characters to Session one.');
  });
});
