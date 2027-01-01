import path from 'node:path';
import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const key = 'telegram:42';
const at = '2026-06-04T12:00:00Z';
const source = { kind: 'new-request', at, sourceKey: 'seed', nativeId: '7', conversationKey: 'telegram:8' };
const project = { key, title: 'Garden beds', state: 'moving', stateWords: 'Moving' };
const registry = [{ id: 'herbs', title: 'Herbs', telegramTopicId: '42' }];
const request = (id: string, state = 'open', linked: string | null = 'herbs') => ({
  id, state, requesterRole: 'owner', link: { project: linked }, createdAt: at, conversationKey: key, sources: [source],
});
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
const page = (requests: unknown[]) => ok({ requests, count: requests.length });
const tick = () => new Promise<void>(resolve => setTimeout(resolve, 0));
const all = (selector: string) => Array.from(document.querySelectorAll<HTMLElement>(selector));
const counts = () => all('.rq-key strong').map(n => n.textContent);
const details: string[] = [];
const reads: string[] = [];
let visible: Map<Element, () => void>;
let role: string;
let viewerWait: Promise<void> | undefined;
let answer: (url: string, signal: AbortSignal) => unknown;

beforeEach(() => {
  vi.resetModules();
  const w = new JSDOM('<body></body>', { url: 'http://localhost/#/work/board' }).window;
  visible = new Map();
  Object.assign(w, { IntersectionObserver: class {
    constructor(private notify: (entries: unknown[]) => void) {}
    observe(target: Element) { visible.set(target, () => this.notify([{ target, isIntersecting: true }])); }
    unobserve(target: Element) { visible.delete(target); }
    disconnect() { visible.clear(); }
  } });
  vi.stubGlobal('window', w);
  vi.stubGlobal('document', w.document);
  vi.stubGlobal('localStorage', w.localStorage);
  vi.stubGlobal('location', w.location);
  role = 'owner';
  viewerWait = undefined;
  reads.length = details.length = 0;
  vi.stubGlobal('fetch', async (url: string, options: { signal: AbortSignal }) => {
    if (url === '/work/projects') {
      await viewerWait;
      return ok({ viewer: { role }, projects: [project] });
    }
    if (url.startsWith('/work/')) return ok({ view: 'neutral' });
    if (url.startsWith('/mobile/')) return ok({ conversations: [{ platform: 'telegram', id: '8', title: 'Potting notes' }] });
    if (url.startsWith('/intent/requests/')) details.push(url);
    else reads.push(url);
    return answer(url, options.signal);
  });
});

afterEach(() => {
  window.dispatchEvent(new window.Event('pagehide'));
  window.close();
  vi.unstubAllGlobals();
});

async function board(list: (query: URLSearchParams) => unknown, detail: typeof answer = () => ok({}), items: unknown[] = registry) {
  answer = (url, signal) => url === '/projects' ? ok({ items, count: items.length })
    : url.startsWith('/intent/requests?') ? list(new URL(url, 'http://localhost').searchParams) : detail(url, signal);
  const { projectsSection } = await import(path.resolve(__dirname, '../../dashboard/console/projects.js'));
  document.body.replaceChildren(projectsSection({ viewer: { role }, projects: [project] }, { openKey: key }));
  await tick();
}

async function expand() {
  expect(all('.rq-fold').length).toBeGreaterThan(0);
  for (const fold of all('.rq-fold')) fold.setAttribute('open', '');
  await tick();
}
const reveal = async () => { for (const show of [...visible.values()]) show(); await tick(); };

it('uses current links across pages and keeps shared records separate', async () => {
  const first = { ...request('first'), aliases: ['old'], conversationKey: 'telegram:8' };
  await board(q => {
    switch (q.get('project')) {
      case 'herbs': return q.has('offset') ? pageWithTail() : ok({ count: 6, requests: [first], notShown: 5, next: '/intent/requests?project=herbs&limit=1&offset=1' });
      case 'former': return page([request('closed', 'done', 'former')]);
      case 'bulbs': return page([request('second', 'stalled', 'bulbs')]);
      case key: return page([request('direct', 'done', key)]);
      default: return page([]);
    }
  }, undefined, [...registry, { id: 'bulbs', title: 'Bulbs', telegramTopicId: 42 },
    { id: 'former', telegramTopicId: '9', links: [{ ref: 'now-part-of:herbs' }] },
    { id: 'child', telegramTopicId: '4', parentProjectId: 'herbs' }]);
  function pageWithTail() {
    return ok({ count: 6, requests: [request('another'), request('here', 'done', 'elsewhere'), { ...request('moved', 'done', 'child'), projectTag: 'herbs' },
      request('free', 'open', null), { ...request('private'), requesterRole: 'member' }] });
  }
  expect(all('.project-requests h3').map(n => n.textContent)).toEqual(['Herbs', 'Bulbs', project.title]);
  expect(counts()).toEqual(['2', '0', '1', '0', '1', '0', '0', '0', '1']);
  expect(reads.some(u => u.includes('project=child'))).toBe(false);
  await expand();
  expect(all('.rq-row')).toHaveLength(5);
});

it('counts an unassigned stall once and orders stuck requests by the start of the wait', async () => {
  await board(() => page([request('a', 'stalled'), { ...request('b', 'stalled'), waitsSince: '2026-06-03T12:00:00Z' },
    { ...request('c', 'unknown'), waitsSince: '2026-06-05T12:00:00Z' }, request('d', 'in-progress'),
    request('e', 'landed-not-live'), request('f', 'unknown'), request('g', 'done'),
    request('h', 'withdrawn'), request('i', 'standing-rule'), request('j', 'over')]));
  expect(counts()).toEqual(['3', '3', '1']);
  await expand();
  expect(all('.rq-state').map(n => n.textContent)).toEqual(['In progress', 'Awaiting release', 'Status unknown',
    'Nobody is on it yet', 'Stalled', 'Nobody is on it yet', 'Finished by our records', 'Withdrawn', 'Standing rule', 'Ended']);
  expect(all('.rq-fold summary')[0].textContent).toContain('3 other requests');
});

it('reads only visible original words and keeps markup literal and the destination stable', async () => {
  const later = { ...source, sourceKey: 'later', at: '2026-07-01T12:00:00Z', conversationKey: key, words: { quotes: ['Later.'] } };
  const sources = [{ ...later, kind: 'check-in' }, later, { ...source, kind: 'standing-rule' }];
  const r = { ...request('a', 'standing-rule'), sources };
  await board(() => page([r, { ...request('b', 'over'), sources: [{ ...source, conversationKey: 'unsafe' }] }]),
    url => ok({ request: url.endsWith('/a') ? { ...r, sources: [...sources.slice(0, 2),
      { ...sources[2], words: { quotes: ['Plant <b>mint</b>. Then water it.', 'Skip.'] } }] }
      : { ...request('b', 'over'), sources: [{ ...source, conversationKey: 'unsafe', words: null }] } }));
  expect(details).toEqual([]);
  await expand();
  expect(details).toEqual([]);
  expect(counts()).toEqual([]);
  const link = all('a.rq-row')[0];
  expect(link.getAttribute('href')).toBe('#/work/chats?c=telegram%3A8&m=7');
  expect(link.textContent).toContain('Potting notes');
  expect(link.textContent).toContain(new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }));
  await reveal();
  expect(all('a.rq-row')[0]).toBe(link);
  expect(all('.rq-excerpt').map(n => n.textContent)).toEqual(['Plant <b>mint</b>.']);
  expect(all('.rq-excerpt b, .rq-row[title]')).toHaveLength(0);
  expect(all('div.rq-row')[0].textContent).toContain('Conversation unavailable');
  all('.rq-fold')[0].removeAttribute('open');
  await tick();
  expect(link.textContent).not.toContain('mint');
});

it('limits simultaneous detail reads and cancels queued and late answers on collapse', async () => {
  const rows = Array.from({ length: 23 }, (_, i) => request('r' + i));
  const signals: AbortSignal[] = [];
  const release: (() => void)[] = [];
  await board(() => page(rows), (url, signal) => new Promise(resolve => {
    signals.push(signal);
    release.push(() => resolve(ok({ request: { ...request(url.split('/').pop()!), sources: [{ ...source, words: { quotes: ['Late.'] } }] } })));
  }));
  await expand();
  await reveal();
  expect(details).toHaveLength(20);
  release[0]();
  await tick();
  expect(details).toHaveLength(21);
  const links = all('.rq-row');
  all('.rq-fold')[0].removeAttribute('open');
  await tick();
  expect(signals.every(s => s.aborted)).toBe(true);
  release.forEach(go => go());
  await tick();
  expect(details).toHaveLength(21);
  expect(links.some(n => n.textContent?.includes('Late.'))).toBe(false);
});

it('drops a delayed first list when the current reader loses owner access', async () => {
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await board(async q => {
    if (q.get('project') !== key) return page([]);
    await pending;
    return page([request('a', 'open', key)]);
  });
  expect(all('.project-requests').map(n => n.textContent)).toEqual(['Checking requests…']);
  role = 'member';
  release();
  await tick();
  expect(all('.project-requests')).toHaveLength(0);
});

it('withholds rows without quotes when the reader loses owner access before opening', async () => {
  const r = request('a');
  await board(() => page([r]), () => ok({ request: r }));
  expect(counts()).toEqual(['1', '0', '0']);
  role = 'member';
  let release!: () => void;
  viewerWait = new Promise<void>(resolve => { release = resolve; });
  await expand();
  expect(all('.rq-fold > div').map(n => n.textContent)).toEqual(['Checking requests…']);
  expect(all('.rq-row')).toHaveLength(0);
  release();
  await tick();
  expect(all('.project-requests')).toHaveLength(0);
  expect(details).toEqual([]);
});

it('drops a delayed excerpt when the current reader loses owner access', async () => {
  let release!: () => void;
  const r = request('a');
  await board(() => page([r]), () => new Promise(resolve => {
    release = () => resolve(ok({ request: { ...r, sources: [{ ...source, words: { quotes: ['Private.'] } }] } }));
  }));
  await expand();
  await reveal();
  role = 'member';
  release();
  await tick();
  expect(all('.project-requests')).toHaveLength(0);
});

it.each(['move', 'merge', 'missing request'])('removes stale counts and rereads after a %s', async fault => {
  const r = request('a');
  let changed = false;
  await board(() => page(changed ? [] : [r]), () => {
    changed = true;
    return fault === 'missing request' ? { ok: false, status: 404 } : ok({ request: {
      ...request(fault === 'merge' ? 'new' : 'a', 'open', fault === 'move' ? 'other' : 'herbs'),
      sources: [{ ...source, words: { quotes: ['Wrong.'] } }],
    } });
  });
  await expand();
  await reveal();
  expect(reads.filter(u => u === '/projects')).toHaveLength(2);
  expect(all('.project-requests')).toHaveLength(0);
});

it('reports an incomplete read instead of showing partial counts', async () => {
  await board(q => q.has('offset') ? { ok: false, status: 503 } :
    ok({ count: 2, requests: [request('a')], notShown: 1, next: '/intent/requests?project=herbs&limit=1&offset=1' }));
  expect(document.body.textContent).toContain('I couldn’t check all the requests for this project.');
  expect(counts()).toEqual([]);
});

it('rejects a continuation that repeats the previous offset', async () => {
  const next = '/intent/requests?project=herbs&limit=1&offset=1';
  await board(q => q.has('offset') ? ok({ count: 3, requests: [request('b')], notShown: 1, next })
    : ok({ count: 3, requests: [request('a')], notShown: 2, next }));
  expect(document.body.textContent).toContain('I couldn’t check all the requests for this project.');
  expect(reads.filter(u => u === next)).toHaveLength(1);
  expect(counts()).toEqual([]);
});

it('leaves out an empty result and never reads the ledger for a member', async () => {
  role = 'member';
  await board(() => page([request('a')]));
  expect(reads).toEqual([]);
  expect(all('.project-requests')).toHaveLength(0);
  role = 'owner';
  await board(() => page([]));
  expect(reads).toContain('/projects');
  expect(all('.project-requests')).toHaveLength(0);
});
