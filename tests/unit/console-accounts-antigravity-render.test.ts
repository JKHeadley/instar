// @ts-nocheck — the console modules are browser-native JavaScript.
/**
 * Accounts page, rendered: an Antigravity account's model-group rows use short labels
 * ("Gemini · 5-hour"), an unknown window shows the word "unknown" and no bar at all (spec
 * §6.3), the row says where the reading came from and adds one plain line only when a home or
 * a recent refusal is not fine, and the details panel carries the full detail. The Antigravity
 * read fails soft: without it the page renders as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { renderAccounts } from '../../dashboard/console/accounts.js';
import { createLifecycle } from '../../dashboard/console/page-lifecycle.js';
import { closeSheet } from '../../dashboard/console/ui.js';
import { endPage } from '../helpers/endPage.js';

const AGY_PATH = '/subscription-pool/antigravity/quota';
const mins = (m) => new Date(Date.now() + m * 60_000).toISOString();
let dom, main, life, ctx;

function agyRow() {
  return {
    id: 'agy-1', nickname: 'Google AI Pro', email: 'owner@example.com', framework: 'antigravity-cli',
    status: 'active', loginCheck: 'ok', machineId: 'm1', machineNickname: 'Mac Studio',
    lastQuota: {
      source: 'antigravity-usage-page', measuredAt: mins(-8),
      sevenDay: { utilizationPct: 22, resetsAt: mins(4000) },
      groups: {
        gemini: { fiveHour: { utilizationPct: 18, resetsAt: mins(95) }, sevenDay: { utilizationPct: 22, resetsAt: mins(4000) } },
        'claude-gpt': { fiveHour: { utilizationPct: 64, resetsAt: mins(170) }, sevenDay: { unknown: true } },
      },
    },
  };
}
const agyBody = { accounts: [{
  accountId: 'agy-1',
  homes: { review: { state: 'verified' }, work: { state: 'not-signed-in' } },
  lastRefusal: { at: mins(-5), lane: 'job', reason: 'antigravity-work-home-not-signed-in' },
}] };

function reads(agy) {
  return vi.fn(async (path) => {
    if (path.startsWith('/subscription-pool?')) return { ok: true, data: { enabled: true, accounts: [agyRow()], pool: { failed: [] } } };
    if (path.startsWith('/subscription-relogin?')) return { ok: true, data: { enabled: true, episodes: [], blockers: [] } };
    if (path === '/pool') return { ok: true, data: { machines: [] } };
    if (path === AGY_PATH) return agy;
    return { ok: false, reason: 'not in fixture' };
  });
}

beforeEach(() => {
  dom = new JSDOM('<main></main>', { url: 'https://fixture.invalid/dashboard/console/#/capacity/accounts', pretendToBeVisual: true });
  for (const key of ['window', 'document', 'location', 'localStorage']) vi.stubGlobal(key, dom.window[key]);
  vi.stubGlobal('requestAnimationFrame', (callback) => setTimeout(callback, 0));
  main = document.querySelector('main');
  life = createLifecycle();
  ctx = life.begin('capacity/accounts');
});
afterEach(async () => {
  life.dispose();
  closeSheet();
  await endPage(dom);
});

function detailsPanel() {
  main.querySelector('button.acct-row').click();
  const panel = document.querySelector('[role=dialog]');
  expect(panel).toBeTruthy();
  const terms = [...panel.querySelectorAll('dl.story dt')].map((dt) => dt.textContent);
  const text = (term) => [...panel.querySelectorAll('dl.story dt')].find((dt) => dt.textContent === term)?.nextElementSibling?.textContent ?? null;
  return { panel, terms, text };
}

describe('Accounts page with an Antigravity account', () => {
  it('reads the Antigravity quota route and shows short group labels, the tightest number and a muted unknown', async () => {
    const get = reads({ ok: true, data: agyBody });
    await renderAccounts(main, { ...ctx, get });
    expect(get.mock.calls.map(([path]) => path)).toContain(AGY_PATH);
    const row = main.querySelector('button.acct-row');
    expect([...row.querySelectorAll('.acct-win-label')].map((l) => l.textContent)).toEqual([
      'Gemini · 5-hour', 'Gemini · weekly', 'Claude & GPT · 5-hour', 'Claude & GPT · weekly',
    ]);
    expect(main.textContent.match(/64%/g)).toHaveLength(1);
    expect(row.textContent).toContain('64% used');
    const unknown = row.querySelectorAll('.acct-win.unknown');
    expect(unknown).toHaveLength(1);
    expect(unknown[0].querySelector('.acct-win-pct').textContent).toBe('unknown');
    expect(row.querySelector('.acct-win:not(.unknown) .acct-win-pct').textContent).toBe('18% used');
  });

  it('an unknown window has no bar at all (an empty slot keeps the columns); a known one has its bar', async () => {
    await renderAccounts(main, { ...ctx, get: reads({ ok: true, data: agyBody }) });
    const unknown = main.querySelector('.acct-win.unknown');
    expect(unknown.querySelector('.acct-bar')).toBeNull();
    expect(unknown.querySelector('.acct-bar-slot')).toBeTruthy();
    expect(unknown.children).toHaveLength(4);
    const known = [...main.querySelectorAll('.acct-win:not(.unknown)')];
    expect(known).toHaveLength(3);
    for (const w of known) expect(w.querySelector('.acct-bar > span').style.width).toMatch(/%$/);
    expect(main.querySelectorAll('.acct-bar-slot')).toHaveLength(1);
  });

  it('the row says where the reading came from and adds one plain line when a home is not signed in', async () => {
    await renderAccounts(main, { ...ctx, get: reads({ ok: true, data: agyBody }) });
    const row = main.querySelector('button.acct-row');
    expect(row.querySelector('.acct-source').textContent).toMatch(/^Read on Mac Studio, /);
    expect(row.querySelector('.acct-attention').textContent).toBe('Work home not signed in yet; the agent is signing it in.');
    expect(row.querySelectorAll('.acct-attention')).toHaveLength(1);
  });

  it('when both homes are fine and nothing was turned away lately, the row has only the source line', async () => {
    const fine = { accounts: [{ accountId: 'agy-1', homes: { review: { state: 'verified' }, work: { state: 'unverified' } },
      lastRefusal: { at: mins(-60 * 30), lane: 'job', reason: 'quota-reserve' } }] };
    await renderAccounts(main, { ...ctx, get: reads({ ok: true, data: fine }) });
    const row = main.querySelector('button.acct-row');
    expect(row.querySelector('.acct-source')).toBeTruthy();
    expect(row.querySelector('.acct-attention')).toBeNull();
    expect([...row.querySelectorAll('.acct-line')].map((l) => l.textContent)).toEqual([expect.stringMatching(/^Read on Mac Studio, /)]);
  });

  it('a refusal in the last 24 h, with healthy homes, gives the one extra line', async () => {
    const refused = { accounts: [{ accountId: 'agy-1', homes: { review: { state: 'verified' }, work: { state: 'verified' } },
      lastRefusal: { at: mins(-5), lane: 'job', reason: 'antigravity-work-home-not-signed-in' } }] };
    await renderAccounts(main, { ...ctx, get: reads({ ok: true, data: refused }) });
    expect(main.querySelector('.acct-attention').textContent).toBe('Last turned away 5 min ago: its work home was not signed in yet.');
  });

  it('the details panel names each home, the last refusal and where the reading came from, in plain words', async () => {
    await renderAccounts(main, { ...ctx, get: reads({ ok: true, data: agyBody }) });
    const { panel, text } = detailsPanel();
    expect(text('Homes')).toBe('Review home: signed in and checked. Work home: not signed in.');
    expect(text('Last turned away')).toMatch(/^A job: its work home was not signed in yet \(the agent signs it in\), /);
    expect(text('Reading')).toMatch(/^Read on Mac Studio, /);
    expect(text('Usage')).toMatch(/^Gemini models: 5-hour 18% used/);
    const story = panel.querySelector('dl.story').textContent;
    expect(story).not.toMatch(/agy-1|antigravity-|not-signed-in|work-home/);
  });

  it.each([
    ['404', { ok: false, status: 404, reason: 'the server answered 404' }],
    ['503', { ok: false, reason: 'switched off on this agent' }],
  ])('fails soft when the Antigravity read answers %s: rows render, no home or refusal lines', async (_code, agy) => {
    await renderAccounts(main, { ...ctx, get: reads(agy) });
    expect(main.querySelector('.page-title').textContent).toBe('Account usage');
    expect(main.querySelectorAll('button.acct-row')).toHaveLength(1);
    expect(main.querySelectorAll('.acct-win')).toHaveLength(4);
    expect(main.querySelector('.acct-attention')).toBeNull();
    expect(main.querySelector('.acct-source').textContent).toMatch(/^Read on Mac Studio, /);
    const { terms, text } = detailsPanel();
    expect(terms).not.toContain('Homes');
    expect(terms).not.toContain('Last turned away');
    expect(text('Reading')).toMatch(/^Read on Mac Studio, /);
  });

  it('a Claude account shows no Antigravity lines, even with the quota route answering', async () => {
    const claude = { id: 'c1', nickname: 'Claude Max', email: 'c@example.com', framework: 'claude-code', status: 'active', loginCheck: 'ok',
      machineId: 'm1', machineNickname: 'Mac Studio', lastQuota: { measuredAt: mins(-2), sevenDay: { utilizationPct: 40, resetsAt: mins(3000) } } };
    const get = vi.fn(async (path) => path.startsWith('/subscription-pool?')
      ? { ok: true, data: { enabled: true, accounts: [claude], pool: { failed: [] } } }
      : path === AGY_PATH ? { ok: true, data: agyBody } : { ok: true, data: {} });
    await renderAccounts(main, { ...ctx, get });
    expect([...main.querySelectorAll('.acct-win-label')].map((l) => l.textContent)).toEqual(['Weekly']);
    expect(main.querySelector('.acct-source')).toBeNull();
    expect(main.querySelector('.acct-attention')).toBeNull();
    const { terms, text } = detailsPanel();
    expect(terms).not.toContain('Homes');
    expect(text('Reading')).toMatch(/^from /);
  });
});
