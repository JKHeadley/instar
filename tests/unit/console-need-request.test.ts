import { describe, expect, it, vi, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { JSDOM } from 'jsdom';
import { needsHref, parseNeedsHref } from '../../dashboard/console/needs-link.js';
import { readRequest, renderNeedRequest } from '../../dashboard/console/need-request.js';

const ref = createHash('sha256').update('instar-need-v1\nwork:wc_0123456789abcdef:question:q1').digest('hex').slice(0, 32);
const href = '#/needs?ref=' + ref;
const id = 'wc_0123456789abcdef';
const titleHash = 'a'.repeat(64);
const materialHash = 'b'.repeat(64);
const title = 'Cedar';
const text = 'Allow Mira to view Cedar?';
const options = ['Decline', 'Allow access'];
const question = { id: 'q1', text, options };
const card = { id, title, titleHash, materialHash, status: 'waiting-on-person', question };
const detail = { cardId: id, cardRead: '/work-board/cards/' + id, cardTitle: title, question: text, titleHash };
const action = { kind: 'answer', cardId: id, questionId: question.id, options, titleHash };
const item = { title, source: 'workBoard', presentation: 'work-card-question', detail, action, linkRef: ref };
const legacy = { title, source: 'workBoard', legacy: true, parser: 'legacy-v1', linkRef: ref, action: { kind: 'href', href: '#/work/board?card=' + id } };
const hrefFor = (a: {href?:string}) => a?.href;
function context(row: unknown = item, value: unknown = card, state = 'open', role = 'owner') {
  const get = vi.fn(async (path: string) => {
    if (path === '/needs?ref=' + ref) return { ok: true, data: { schemaVersion: 2, viewer: { role }, request: { state, item: row } } };
    if (path === detail.cardRead) return { ok: true, data: { card: value } };
    throw new Error(path);
  });
  return { get, hrefFor };
}
const dispose: Array<() => void> = [];
afterEach(() => { while (dispose.length) dispose.pop()!(); vi.unstubAllGlobals(); });
function dom() {
  const d = new JSDOM('<main></main>', { url: 'https://example.invalid/' + href, pretendToBeVisual: true });
  for (const key of ['window','document','location'] as const) vi.stubGlobal(key, d.window[key]);
  dispose.push(() => d.window.close());
  return d.window.document.querySelector('main')!;
}

describe('one request from a notification', () => {
  it('round trips only a canonical reference', () => {
    expect(needsHref(ref)).toBe(href);
    expect(parseNeedsHref(href)).toBe(ref);
    for (const bad of [ref.slice(1), ref + '0', ref.toUpperCase(), ref + '\n', ref + '&ref=' + ref, 'mira@example.invalid', [ref], null]) {
      expect(needsHref(bad)).toBeNull();
      if (typeof bad === 'string') expect(parseNeedsHref('#/needs?ref=' + bad)).toBeNull();
    }
    expect(parseNeedsHref(href + '&approve=1')).toBeNull();
  });
  it.each(['ours', 'settled', 'not-found', 'could-not-check'])('preserves %s without reading cards or pages', async state => {
    const ctx = context(item, card, state);
    expect(await readRequest(ref, ctx)).toEqual({ state });
    expect(ctx.get.mock.calls).toEqual([['/needs?ref=' + ref]]);
  });
  it('offers only choices verified on the current card', async () => {
    expect(await readRequest(ref, context())).toMatchObject({ title: text, buttons: options });
    for (const mismatch of [{ titleHash: materialHash }, { question: null }, { question: { ...question, id: 'replacement' } },
      { question: { ...question, options: ['Yes'] } }, { phoneOnly: true }, { status: 'done' }]) {
      expect(await readRequest(ref, context(item, { ...card, ...mismatch }))).not.toHaveProperty('buttons');
    }
    expect(await readRequest(ref, context(item, card, 'open', 'member'))).not.toHaveProperty('buttons');
  });
  it('binds legacy answer buttons to the current open question and owner', async () => {
    expect(await readRequest(ref, context(legacy))).toMatchObject({ kind: 'answer', buttons: options, card });
    expect(await readRequest(ref, context(legacy, { ...card, question: { ...question, id: 'q2' } })))
      .toEqual({ state: 'changed' });
    for (const change of [{ phoneOnly: true }, { done: true }, { holds: [{}] }, { archives: [{}] },
      { removed: true }, { closeout: {} }, { titleHash: '' }, { question: { ...question, options: [''] } }]) {
      expect(await readRequest(ref, context(legacy, { ...card, ...change }))).not.toHaveProperty('buttons');
    }
    expect(await readRequest(ref, context(legacy, card, 'open', 'member'))).not.toHaveProperty('buttons');
    expect(await readRequest(ref, context({ ...legacy, localAction: false }))).not.toHaveProperty('buttons');
    vi.stubGlobal('crypto', {});
    expect(await readRequest(ref, context(legacy))).toMatchObject({ label: 'Open the question', href: legacy.action.href });
  });
  it.each(['plum', 'mint'])('names the %s account and its computer without opening Details', async account => {
    const main = dom();
    const dest = '#/capacity/accounts?s=needs&account=' + account + '&machine=mac1';
    const ctx = context({ ...legacy, source: 'attention', title: 'Sign in to Claude?', action: { kind: 'href', href: dest } });
    const get = async (path: string) => path === '/pool'
      ? { ok: true, data: { machines: [{ machineId: 'mac1', nickname: 'Studio' }] } } : ctx.get(path);
    await renderNeedRequest(main, { get, hrefFor, signedIn: () => true, isCurrent: () => true, selfRefreshing() {}, onReconnect() {},
      onDispose: (fn: () => void) => dispose.push(fn) });
    expect(main.querySelector('h1 + p')?.textContent).toBe(account + ' on Studio');
    expect(main.querySelector('a')?.getAttribute('href')).toBe(dest);
    expect(location.hash).toBe(href);
  });
  it('binds an approval to the material hash', async () => {
    const row = { ...item, presentation: 'work-card-approval', detail: { ...detail, materialHash },
      action: { kind: 'approval', requestId: 'card:' + id + ':approve:' + materialHash } };
    const value = { ...card, status: 'needs-approval', question: null };
    expect(await readRequest(ref, context(row, value))).toMatchObject({ kind: 'approve' });
    expect(await readRequest(ref, context(row, { ...value, materialHash: titleHash }))).toEqual({ state: 'changed' });
  });
  it('keeps folded actions on the other reference and ordinary input on its own card', async () => {
    const other = 'c'.repeat(32);
    const ctx = context({ ...item, linkRef: other });
    expect(await readRequest(ref, ctx)).toMatchObject({ state: 'folded', href: needsHref(other) });
    expect(ctx.get).toHaveBeenCalledTimes(1);
    expect(await readRequest(ref, context(legacy, { ...card, question: { ...question, options: null } })))
      .toMatchObject({ title: text, href: legacy.action.href, label: 'Write your answer' });
  });
  it('does not treat a broken lookup or an old list as a closed request', async () => {
    for (const result of [{ ok: false }, { ok: true, data: { items: [], complete: true } }]) {
      expect(await readRequest(ref, { get: async () => result, hrefFor })).toEqual({ state: 'could-not-check' });
    }
  });
  it('rechecks on click before presenting a decision and never auto-submits', async () => {
    const main = dom();
    const ctx = context();
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await renderNeedRequest(main, { ...ctx, signedIn: () => true, isCurrent: () => true, selfRefreshing() {}, onReconnect() {},
      onDispose: (fn: () => void) => dispose.push(fn) });
    expect(main.querySelectorAll('button')).toHaveLength(2);
    ctx.get.mockImplementation(context(item, { ...card, question: { ...question, id: 'q2' } }).get);
    main.querySelector('button')!.click();
    await vi.waitFor(() => expect(main.textContent).toContain('This request changed'));
    expect(fetch).not.toHaveBeenCalled();
  });
  it('keeps credentials out of ordinary text entry and checks destinations', async () => {
    const row = { ...legacy, source: 'secrets', action: { kind: 'href', href: '#/people/secrets?s=waiting' } };
    expect(await readRequest(ref, context(row))).toMatchObject({ label: 'Open the protected form', href: row.action.href });
    for (const href of ['https://example.invalid', '//example.invalid', '#/needs?ref=' + ref]) {
      expect(await readRequest(ref, context({ ...row, action: { kind: 'href', href } }))).toEqual({ state: 'unavailable' });
    }
  });
  it('resolves Attention on cold entry without loading the list', async () => {
    const row = { ...legacy, source: 'attention', action: { kind: 'attention' } };
    const ctx = context(row);
    const get = async (path: string) => {
      if (path === '/telegram/system-topics') return { ok: true, data: { topics: { attention: 4 } } };
      if (path === '/pool') return { ok: true, data: { machines: [{ isSelf: true, servesChannels: { telegram: { chatIds: ['-100123'] } } }] } };
      return ctx.get(path);
    };
    expect(await readRequest(ref, { get, hrefFor })).toMatchObject({ href: 'https://t.me/c/123/4' });
  });
});
