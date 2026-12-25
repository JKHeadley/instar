// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * "Message footer": what the form calls saved is what it shows. A tick or a conversation chosen while a save was
 * running used to stand under "Saved." without having been sent, and the timer after a save closed whatever form was
 * open by then. The shipped page is driven by its own controls; each case answers the save itself.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const AFTER_SAVE_MS = 1000;
let dom: JSDOM;
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); dom?.window.close(); });

const settle = () => vi.advanceTimersByTimeAsync(20);

/** The shipped page with one conversation that has its own settings; a save waits until the case answers it. */
async function open() {
  vi.useFakeTimers();
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/people/messages' });
  const w = dom.window;
  const server = {
    defaults: { enabled: true, machine: true, harness: false, model: false },
    revision: 'r1',
    topics: [{ id: 101, name: 'Example garden', revision: 't1', display: { enabled: false, machine: false, harness: false, model: false } }],
  };
  const sent = [];
  const waiting = [];
  let reads = 0;
  const reply = (status, data) => ({ ok: status < 400, status, json: async () => structuredClone(data) });
  const fetch = async (path, opts = {}) => {
    if (path === '/telegram/origins/status') return reply(200, { held: [] });
    if (path !== '/telegram/origin-display') return reply(404, {});
    if (opts.method !== 'POST') { reads += 1; return reply(200, server); }
    sent.push(JSON.parse(opts.body));
    return new Promise((done) => waiting.push(done));
  };
  for (const [k, v] of Object.entries({ window: w, document: w.document, location: w.location, history: w.history, localStorage: w.localStorage, Node: w.Node, HTMLElement: w.HTMLElement, fetch, requestAnimationFrame: (f) => setTimeout(f, 0) })) vi.stubGlobal(k, v);
  vi.resetModules();
  const { renderMessages } = await import('../../dashboard/console/messages.js');
  const { sheet } = await import('../../dashboard/console/ui.js');
  const main = w.document.querySelector('main');
  await renderMessages(main, { get: async () => ({ ok: false, status: 404, reason: 'the server answered 404', data: null }) });
  const form = () => w.document.querySelector('.sheet');
  const box = (key) => form().querySelector(`#od-${key}`);
  const scope = () => form().querySelector('select');
  const openForm = () => main.querySelector('.acct-row').click();
  openForm();
  return {
    sent,
    sheet,
    form,
    box,
    scope,
    openForm,
    reads: () => reads,
    status: () => form().querySelector('.action-status').textContent,
    close: () => form().querySelector('.sheet-close').click(),
    // A click does nothing on a locked tick, as in a browser.
    tick: (key) => box(key).click(),
    // A browser does not open the list of a locked choice.
    choose: (value) => {
      if (scope().disabled) return;
      scope().value = value;
      scope().dispatchEvent(new w.Event('change', { bubbles: true }));
    },
    save: async () => { form().querySelector('.btn-primary').click(); await settle(); },
    answer: async (status = 200) => { waiting.shift()(reply(status, {})); await settle(); },
    shown: () => ({ enabled: box('enabled').checked, machine: box('machine').checked, harness: box('harness').checked, model: box('model').checked }),
  };
}

describe('Message footer: "Saved." speaks of what is on screen', () => {
  it('a tick pressed while the save runs', async () => {
    const p = await open();
    p.tick('harness');
    await p.save();
    p.tick('model');
    await p.answer();
    expect(p.status()).toContain('Saved.');
    expect(p.sent).toHaveLength(1);
    expect(p.shown()).toEqual(p.sent[0].display);
  });

  it('another conversation chosen while the save runs', async () => {
    const p = await open();
    p.tick('harness');
    await p.save();
    p.choose('101');
    await p.answer();
    expect(p.status()).toContain('Saved.');
    expect(p.sent[0].topicId).toBeUndefined();
    expect(p.scope().value).toBe('');
    expect(p.shown()).toEqual(p.sent[0].display);
  });

  it('a tick pressed after the answer, in the second before the form closes', async () => {
    const p = await open();
    p.tick('harness');
    await p.save();
    await p.answer();
    p.tick('model');
    expect(p.status()).toContain('Saved.');
    expect(p.shown()).toEqual(p.sent[0].display);
  });

  it('after a failure everything stands as it was, can be changed, and saves', async () => {
    const p = await open();
    p.tick('harness');
    await p.save();
    await p.answer(500);
    expect(p.status()).toBe('Not saved: the server answered 500.');
    expect(p.shown()).toEqual({ enabled: true, machine: true, harness: true, model: false });
    p.tick('model');
    await p.save();
    await p.answer();
    expect(p.sent).toHaveLength(2);
    expect(p.sent[1].display).toEqual({ enabled: true, machine: true, harness: true, model: true });
    expect(p.shown()).toEqual(p.sent[1].display);
    expect(p.status()).toContain('Saved.');
  });
});

describe('Message footer: the timer after a save closes its own form only', () => {
  it('the form closed and opened again keeps a new tick', async () => {
    const p = await open();
    p.tick('harness');
    await p.save();
    await p.answer();
    p.close();
    p.openForm();
    p.tick('model');
    await vi.advanceTimersByTimeAsync(AFTER_SAVE_MS + 100);
    expect(p.form()).not.toBeNull();
    expect(p.box('model').checked).toBe(true);
  });

  it('another form that is open by then stays', async () => {
    const p = await open();
    await p.save();
    await p.answer();
    p.close();
    p.sheet({ title: 'Another form' });
    await vi.advanceTimersByTimeAsync(AFTER_SAVE_MS + 100);
    expect(p.form()?.getAttribute('aria-label')).toBe('Another form');
  });

  it('an ordinary save closes its form and reads the page again', async () => {
    const p = await open();
    const before = p.reads();
    p.tick('model');
    await p.save();
    expect(p.status()).toBe('Saving…');
    await p.answer();
    expect(p.form()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(AFTER_SAVE_MS + 100);
    expect(p.form()).toBeNull();
    expect(p.reads()).toBe(before + 1);
  });

  it('a form closed after a save still lets the page read the new settings', async () => {
    const p = await open();
    const before = p.reads();
    p.tick('model');
    await p.save();
    await p.answer();
    p.close();
    await vi.advanceTimersByTimeAsync(AFTER_SAVE_MS + 100);
    expect(p.reads()).toBe(before + 1);
  });
});
