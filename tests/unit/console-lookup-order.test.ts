// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * The two look-ups of "How I'm doing inside", "Look up a memory's sources" and "Look up an entry by its id": a result only ever stands beside the id, the kind and the audience it was asked for.
 * A late answer used to replace a newer one, and a lookup as "me" stayed on the page under another audience, as if
 * those people could see it. The shipped page is driven by its own controls; the case gives every answer.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

let dom: JSDOM;
afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

const sources = (...ids) => ({ ok: true, status: 200, data: { evidence: ids.map((sourceId) => ({ kind: 'commit', sourceId })) } });
const memories = (...names) => ({ ok: true, status: 200, data: { entities: names.map((name) => ({ id: name, name, type: 'fact', content: 'made up' })) } });
const failed = { ok: false, status: 500, reason: 'the server answered 500', data: null };
const hidden = { ok: false, status: 404, reason: 'the server answered 404', data: null };

async function open() {
  dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/settings/inside?s=lookup' });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => {};
  for (const [k, v] of Object.entries({ window: w, document: w.document, location: w.location, history: w.history, localStorage: w.localStorage, Node: w.Node, HTMLElement: w.HTMLElement, requestAnimationFrame: (f) => setTimeout(f, 0) })) vi.stubGlobal(k, v);
  vi.resetModules();
  const { renderInside } = await import('../../dashboard/console/inside.js');
  const lookups = [];
  const get = (url) => (/^\/(memory|shared-state\/chain)\//.test(url) ? new Promise((resolve) => { lookups.push({ url, resolve }); }) : Promise.resolve(hidden));
  const main = w.document.querySelector('main');
  await renderInside(main, { get });
  const q = (sel) => main.querySelector(`#sec-lookup ${sel}`);
  const choose = (sel, value) => { q(sel).value = value; q(sel).dispatchEvent(new w.Event('change', { bubbles: true })); };
  return {
    asked: () => lookups.map((l) => l.url),
    type: (id) => { q('[data-lookup-input]').value = id; q('[data-lookup-input]').dispatchEvent(new w.Event('input', { bubbles: true })); },
    press: () => q('[data-lookup-go]').click(),
    as: (scope) => choose('[data-lookup-scope]', scope),
    kind: (kind) => choose('[data-lookup-kind]', kind),
    answer: async (place, value) => { lookups[place - 1].resolve(value); await new Promise((resolve) => setTimeout(resolve, 0)); },
    said: () => q('.inside-lookup-out').textContent,
    rows: () => [...main.querySelectorAll('#sec-lookup .inside-lookup-out button.row')],
    box: () => q('[data-lookup-input]').value,
    typeEntry: (id) => { const i = main.querySelector('[data-chain-input]'); i.value = id; i.dispatchEvent(new w.Event('input', { bubbles: true })); },
    pressEntry: () => main.querySelector('[data-chain-go]').click(),
    entrySaid: () => main.querySelector('.inside-chain-out').textContent,
  };
}
const look = (p, id) => { p.type(id); p.press(); };
const byMemory = (id, scope = 'private') => `/memory/evidence/by-entity/${id}?viewerScope=${scope}`;

describe('a memory lookup answered late', () => {
  it.each([['sources', sources('first')], ['a failure', failed]])('an older lookup that ends last with %s changes nothing', async (_name, late) => {
    const p = await open();
    look(p, 'memory-one');
    look(p, 'memory-two');
    expect(p.asked()).toEqual([byMemory('memory-one'), byMemory('memory-two')]);
    await p.answer(2, sources('second', 'third'));
    const shown = p.said();
    expect(shown).toContain('Based on 2 sources');
    await p.answer(1, late);
    expect(p.said()).toBe(shown);
  });

  it('an older lookup that ends first does not stand in for the newer one', async () => {
    const p = await open();
    look(p, 'memory-one');
    look(p, 'memory-two');
    await p.answer(1, sources('first'));
    expect(p.said()).toBe('Looking…');
    await p.answer(2, sources('second', 'third'));
    expect(p.said()).toContain('Based on 2 sources');
  });

  it('an audience chosen meanwhile, also when chosen back, ends the lookup', async () => {
    const p = await open();
    look(p, 'memory-one');
    p.as('shared-topic');
    expect(p.said()).toBe('');
    p.as('private');
    await p.answer(1, sources('first'));
    expect(p.said()).toBe('');
  });
});

describe('a memory lookup and what it was asked for', () => {
  it('what I may see never stands under another audience', async () => {
    const p = await open();
    look(p, 'memory-one');
    await p.answer(1, sources('first'));
    expect(p.said()).toContain('Based on 1 source');
    p.as('shared-topic');
    expect(p.said()).toBe('');
    expect(p.asked()).toHaveLength(1);
    p.press();
    expect(p.asked()[1]).toBe(byMemory('memory-one', 'shared-topic'));
    await p.answer(2, hidden);
    expect(p.said()).toBe('Nothing is visible to people in this topic.');
  });

  it('another id or another kind takes the old result away', async () => {
    const p = await open();
    look(p, 'memory-one');
    await p.answer(1, sources('first'));
    p.type('memory-two');
    expect(p.said()).toBe('');
    p.press();
    await p.answer(2, sources('second'));
    expect(p.said()).toContain('Based on 1 source');
    p.kind('commit');
    expect(p.said()).toBe('');
  });

  it('a tap from a source to the memories that rely on it, and back, still works', async () => {
    const p = await open();
    look(p, 'memory-one');
    await p.answer(1, sources('first-source'));
    p.rows()[0].click();
    expect(p.box()).toBe('first-source');
    expect(p.asked()[1]).toBe('/memory/entities/by-evidence?kind=commit&sourceId=first-source&viewerScope=private');
    await p.answer(2, memories('memory-three'));
    expect(p.said()).toContain('1 memory relies on this source');
    p.rows()[0].click();
    expect(p.asked()[2]).toBe(byMemory('memory-three'));
    await p.answer(3, sources('other'));
    expect(p.said()).toContain('Based on 1 source');
  });

  it('a failed lookup is said', async () => {
    const p = await open();
    look(p, 'memory-one');
    await p.answer(1, failed);
    expect(p.said()).toContain('the server answered 500');
  });
});

const ENTRY_ONE = 'aaaaaaaaaaaa';
const ENTRY_TWO = 'bbbbbbbbbbbb';
const entry = (id, subject) => ({ ok: true, status: 200, data: { chain: [{ id, subject, kind: 'decision', t: '2026-12-20T10:00:00Z' }] } });
const lookEntry = (p, id) => { p.typeEntry(id); p.pressEntry(); };

describe('an entry looked up by its id', () => {
  it.each([['an entry', entry(ENTRY_ONE, 'First example')], ['a failure', failed]])('an older lookup that ends last with %s changes nothing', async (_name, late) => {
    const p = await open();
    lookEntry(p, ENTRY_ONE);
    lookEntry(p, ENTRY_TWO);
    expect(p.asked()).toEqual([`/shared-state/chain/${ENTRY_ONE}`, `/shared-state/chain/${ENTRY_TWO}`]);
    await p.answer(2, entry(ENTRY_TWO, 'Second example'));
    const shown = p.entrySaid();
    expect(shown).toContain('Second example');
    await p.answer(1, late);
    expect(p.entrySaid()).toBe(shown);
  });

  it('another id takes the old entry away, also one still on its way', async () => {
    const p = await open();
    lookEntry(p, ENTRY_ONE);
    await p.answer(1, entry(ENTRY_ONE, 'First example'));
    expect(p.entrySaid()).toContain('First example');
    p.pressEntry();
    p.typeEntry(ENTRY_TWO);
    expect(p.entrySaid()).toBe('');
    await p.answer(2, entry(ENTRY_ONE, 'First example'));
    expect(p.entrySaid()).toBe('');
  });

  it('one lookup shows its entry, and a wrong id is said without a request', async () => {
    const p = await open();
    lookEntry(p, 'not an id');
    expect(p.entrySaid()).toContain('That is not an entry id');
    expect(p.asked()).toEqual([]);
    lookEntry(p, ENTRY_TWO);
    expect(p.entrySaid()).toBe('Looking…');
    await p.answer(1, entry(ENTRY_TWO, 'Second example'));
    expect(p.entrySaid()).toContain('Second example');
  });
});
