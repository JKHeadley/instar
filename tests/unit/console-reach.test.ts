// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * The console's Who can reach me page (docs/specs/team-roles-and-access.md §3.10): plain headline,
 * a partial pool read never reads as complete, and the page is reachable from the People group.
 */
import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { buildReachPage, personRow, reachHeadline, tierWords } from '../../dashboard/console/reach-model.js';
import { GROUPS, NATIVE_PAGES, tabHref } from '../../dashboard/console/nav-model.js';

describe('Who can reach me', () => {
  it('words the headline for one person, several, and anyone', () => {
    expect(reachHeadline({ count: 1, privacyOn: false }).text).toBe('Only you can reach this agent.');
    expect(reachHeadline({ count: 1, privacyOn: false }).tone).toBeUndefined();
    expect(reachHeadline({ count: 3, privacyOn: true }).text).toBe('3 people can reach this agent.');
    expect(reachHeadline({ count: 'anyone', privacyOn: true }).text).toBe('Anyone can reach this agent.');
    const risky = reachHeadline({ count: 2, privacyOn: false });
    expect(risky.text).toBe('2 people can reach this agent.');
    expect(risky.sub).toContain('Memory privacy is off');
    expect(risky.tone).toBe('warn');
  });

  it('never reads a partial pool answer as complete', () => {
    expect(reachHeadline({ count: 2, privacyOn: true, pool: { complete: false } }).sub).toContain('may be incomplete');
    const page = buildReachPage({ ok: true, data: { count: 2, privacyOn: true, people: [], pool: { complete: false, failed: [{ machineId: 'm2' }] } } });
    expect(page.notes).toContain("Couldn't reach a machine with no name yet (for how long is not known); not known whether anything is fixing it.");
  });

  it.each([[1, 'At least 1 person can reach this agent.'], [3, 'At least 3 people can reach this agent.']])('with a machine that did not answer, %s known is the least there can be', (count, text) => {
    expect(reachHeadline({ count, privacyOn: true, pool: { complete: false } }).text).toBe(text);
  });

  it('with every answer the number is said as it is, and "Anyone" stays "Anyone"', () => {
    expect(reachHeadline({ count: 1, privacyOn: true, pool: { complete: true } }).text).toBe('Only you can reach this agent.');
    expect(reachHeadline({ count: 3, privacyOn: true, pool: { complete: true } }).text).toBe('3 people can reach this agent.');
    expect(reachHeadline({ count: 'anyone', privacyOn: true, pool: { complete: false } }).text).toBe('Anyone can reach this agent.');
  });

  it('the drawn page never promises "Only you" while a machine is silent', async () => {
    const dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/people/reach' });
    vi.stubGlobal('window', dom.window);
    vi.stubGlobal('document', dom.window.document);
    vi.stubGlobal('location', dom.window.location);
    vi.stubGlobal('Node', dom.window.Node);
    vi.stubGlobal('localStorage', dom.window.localStorage);
    try {
      const { renderReach } = await import('../../dashboard/console/reach.js');
      const main = dom.window.document.querySelector('main');
      const people = { count: 1, privacyOn: true, people: [{ key: 'k', name: 'Example owner', tier: 'owner', reach: [{ detail: 'Telegram' }] }], pool: { complete: false, failed: [{ machineId: 'm2' }] } };
      await renderReach(main, { get: async (path) => (path.startsWith('/team/people') ? { ok: true, data: people } : { ok: false, status: 404, reason: 'the server answered 404' }) });
      expect(main.querySelector('h1')?.textContent).toBe('At least 1 person can reach this agent.');
      expect(main.textContent).toContain('Some machines did not answer, so this list may be incomplete.');
      expect(main.textContent).toContain('Example owner');
    } finally {
      vi.unstubAllGlobals();
      dom.window.close();
    }
  });

  it('labels tiers and the MSP relationship', () => {
    expect(tierWords({ tier: 'admin', relationship: 'msp' })).toBe('Admin (MSP)');
    expect(tierWords({ tier: 'nonsense' })).toBe('Not on your people list');
  });

  it('gives the owner the next step when privacy is off, and only then', () => {
    const off = buildReachPage({ ok: true, data: { count: 2, privacyOn: false, people: [] } });
    expect(off.notes[0]).toContain('turn on memory privacy');
    expect(buildReachPage({ ok: true, data: { count: 1, privacyOn: false, people: [] } }).notes).toEqual([]);
  });

  it('says it cannot tell rather than showing nobody', () => {
    expect(buildReachPage({ ok: false, reason: 'switched off on this agent' })).toEqual({ ok: false, reason: 'switched off on this agent' });
  });

  it('shapes a row', () => {
    expect(personRow({ key: 'k', name: 'Sam', tier: 'member', reach: [{ detail: 'Slack' }, { detail: 'Phone: X' }], sees: 'S', warnings: ['w'] }))
      .toEqual({ key: 'k', title: 'Sam', tier: 'Member', reach: 'Slack, Phone: X', sees: 'S', warnings: ['w'] });
  });

  it('is a tile in the People group', () => {
    const people = GROUPS.find((g) => g.id === 'people');
    expect(people?.tabs.some((t) => t.id === 'reach')).toBe(true);
    expect(NATIVE_PAGES.reach).toBe('#/people/reach');
    expect(tabHref('reach')).toBe('#/people/reach');
  });
});
