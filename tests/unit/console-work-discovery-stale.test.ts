// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * Find earlier work: a result never stands under a search it does not belong to. The button used to stay off while a
 * search ran, so a second search was never sent and the first one's answer appeared under the new text.
 * Every search here is sent by a click on the real button, which a disabled button refuses (Enter does the same).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { workDiscoveryPanel } from '../../dashboard/console/work-discovery.js';

let dom: JSDOM;
beforeEach(() => {
  dom = new JSDOM('<main></main>', { url: 'http://localhost/dashboard/console/#/work/board' });
  vi.stubGlobal('document', dom.window.document);
});
afterEach(() => { dom.window.close(); vi.unstubAllGlobals(); });

const hit = (title) => ({ kind: 'pull-request', repository: 'JKHeadley/instar', number: 1, state: 'MERGED', title });
const found = (...titles) => ({ status: 200, data: { version: 1, status: 'partial', candidates: titles.map(hit), coverage: {} } });

/** The shipped panel; each search waits until the case answers it by its number. */
function open() {
  let token = 'dst_example';
  let leave;
  const answers = [];
  const send = vi.fn(() => new Promise((resolve) => { answers.push(resolve); }));
  const child = workDiscoveryPanel({ send, sessionToken: () => token, isCurrent: () => true, onDispose: (fn) => { leave = fn; } });
  dom.window.document.querySelector('main').append(child);
  const input = child.querySelector('input');
  const button = child.querySelector('button');
  const type = (text) => { input.value = text; input.dispatchEvent(new dom.window.Event('input')); };
  return {
    input, button, send, type,
    search: (text) => { type(text); button.click(); },
    answer: async (number, value) => { answers[number - 1](value); await new Promise((resolve) => setTimeout(resolve, 0)); },
    said: () => child.querySelector('[role="status"]').textContent,
    titles: () => [...child.querySelectorAll('.work-discovery-hit a')].map((a) => a.textContent),
    busy: () => child.querySelector('form').getAttribute('aria-busy'),
    sent: () => send.mock.calls.map((call) => call[1].query),
    leave: () => leave(),
    signOut: () => { token = ''; },
  };
}

describe('Find earlier work: a second search while the first one runs', () => {
  it.each([
    ['empty', found()],
    ['with a match', found('First result')],
    ['a failure', { status: 0, data: {} }],
    ['a refused sign-in', { status: 401, data: {} }],
  ])('is sent, and the late first answer (%s) changes nothing', async (_name, late) => {
    const p = open();
    p.search('first example');
    p.search('second example');
    expect(p.sent()).toEqual(['first example', 'second example']);
    expect(p.send.mock.calls[0][2].aborted).toBe(true);
    await p.answer(1, late);
    expect(p.said()).toBe('Searching for earlier work…');
    expect(p.titles()).toEqual([]);
    expect(p.busy()).toBe('true');
    expect(p.button.disabled).toBe(true);
    expect(p.input.value).toBe('second example');
    expect(p.send.mock.calls[1][2].aborted).toBe(false);
    await p.answer(2, found('Second result'));
    expect(p.titles()).toEqual(['Second result']);
    expect(p.said()).toBe('1 match for “second example” in the sources searched.');
    expect(p.busy()).toBeNull();
    expect(p.button.disabled).toBe(false);
  });

  it('keeps its own result when the first answer comes last', async () => {
    const p = open();
    p.search('first example');
    p.search('second example');
    expect(p.sent()).toEqual(['first example', 'second example']);
    await p.answer(2, found());
    await p.answer(1, found('First result'));
    expect(p.titles()).toEqual([]);
    expect(p.said()).toBe('No matches for “second example” in the sources searched.');
  });

  it('signing out during it clears the text and every trace of both searches', async () => {
    const p = open();
    p.search('first example');
    p.search('second example');
    expect(p.sent()).toEqual(['first example', 'second example']);
    p.signOut();
    await p.answer(2, found('Second result'));
    expect(p.input.value).toBe('');
    expect(p.titles()).toEqual([]);
    expect(p.said()).toBe('Sign in to the private console to search earlier work.');
  });
});

describe('Find earlier work: one search', () => {
  it('names its search, so text that was typed but not sent has no result of its own', async () => {
    const p = open();
    p.search('first example');
    p.type('second example');
    await p.answer(1, found('One', 'Two'));
    expect(p.sent()).toEqual(['first example']);
    expect(p.input.value).toBe('second example');
    expect(p.said()).toBe('2 matches for “first example” in the sources searched.');
    expect(p.button.disabled).toBe(false);
  });

  it('leaving the page clears the line that names the search', async () => {
    const p = open();
    p.search('first example');
    await p.answer(1, found());
    expect(p.said()).toContain('No matches');
    p.leave();
    expect(p.said()).toBe('');
    expect(p.input.value).toBe('');
  });

  it('the same text is sent once, also after other text was typed and taken back', async () => {
    const p = open();
    p.search('first example');
    p.search(' first example ');
    p.type('second example');
    p.search('first example');
    expect(p.sent()).toEqual(['first example']);
    expect(p.button.disabled).toBe(true);
  });

  it('after an answer the same text can be searched again', async () => {
    const p = open();
    p.search('first example');
    await p.answer(1, found());
    expect(p.button.disabled).toBe(false);
    p.search('first example');
    expect(p.sent()).toEqual(['first example', 'first example']);
  });
});
