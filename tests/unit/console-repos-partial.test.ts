// @ts-nocheck: tests exercise the deployed browser-native ES modules.
/**
 * Repositories page: its first line gives the all clear only for what somebody has looked at. A machine that did not
 * answer, one shown from its last shared state, one whose list is switched off, and a search that is still running here
 * used to stand under the same "No overdue unpushed work found" as a complete reading.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';
import { buildReposPage } from '../../dashboard/console/repos-model.js';
import { renderRepos } from '../../dashboard/console/repos.js';

const repo = (path) => ({ displayPath: path, state: 'ok', remotes: [{ name: 'origin', host: 'example.com', ownerAccount: 'team', offMachine: true }], hasOffMachineRemote: true, pastGrace: false,
  singleCopy: { commits: 0, branches: 0 }, uncommitted: { files: 0, complete: true } });
const need = (id) => ({ key: `repos:unpushed:${id}`, kind: 'unpushed', machineId: id, machineName: `Machine ${id}`, title: `Unpushed work on Machine ${id}`, detail: '', repos: ['example'] });
const peer = {
  answered: { source: 'live', repos: [repo('example-two')] },
  silent: { source: 'unknown', error: 'timeout', repos: [] },
  'last shared': { source: 'replicated', error: 'timeout', repos: [repo('example-two')] },
  'switched off': { source: 'live', error: 'switched-off', repos: [] },
};
const answer = (peers, { repos = [repo('example')], defects = [], scan = 'complete' } = {}) => ({ ok: true, status: 200, data: { scope: 'pool', defects, scan: { state: scan },
  machines: [{ machineId: 'A', machineName: 'Machine A', source: 'self', repos }, ...peers.map((k, i) => ({ machineId: `P${i}`, machineName: `Machine P${i}`, ...peer[k] }))] } });
const first = (...a) => { const p = buildReposPage(answer(...a)); return [p.headline, p.tone]; };
const two = [need('A'), need('C')];

describe('nothing is flagged, and something was not looked at', () => {
  it.each(['silent', 'last shared', 'switched off'])('a machine that is %s: the all clear is for the others only', (kind) => {
    expect(first([kind])).toEqual(['No overdue unpushed work found on the machines I could check', 'muted']);
  });

  it.each(['silent', 'switched off'])('no repository known, and a machine that is %s', (kind) => {
    expect(first([kind], { repos: [] })).toEqual(['No repositories found yet on the machines I could check', 'muted']);
  });

  it('the search on this machine is not finished: so far', () => {
    expect(first(['answered'], { scan: 'partial' })).toEqual(['No overdue unpushed work found so far', 'muted']);
    expect(first([], { scan: 'partial', repos: [] })).toEqual(['No repositories found so far', 'muted']);
  });

  it('several gaps at once: one line that is true for all of them', () => {
    expect(first(['silent', 'last shared', 'switched off'], { scan: 'partial' })).toEqual(['No overdue unpushed work found so far on the machines I could check', 'muted']);
  });
});

describe('several things are flagged, and something was not looked at', () => {
  it.each([['a silent machine', ['silent'], 'complete'], ['a machine that is switched off', ['switched off'], 'complete'], ['an unfinished search', ['answered'], 'partial']])('%s: at least', (_name, peers, scan) => {
    expect(first(peers, { defects: two, scan })).toEqual(['At least 2 things need copying off a machine', 'attn']);
  });

  it.each([['alone', ['last shared']], ['beside a silent machine', ['silent', 'last shared']]])('a last shared state %s: a count of the reports, not of today', (_name, peers) => {
    expect(first(peers, { defects: two })).toEqual(['2 items flagged in the available reports', 'attn']);
  });
});

describe('what stays', () => {
  it('with every answer the words are the ones of before', () => {
    expect(first(['answered'])).toEqual(['No overdue unpushed work found', 'ok']);
    expect(first([], { repos: [] })).toEqual(['No repositories found yet', 'ok']);
    expect(first(['answered'], { defects: two })).toEqual(['2 things need copying off a machine', 'attn']);
  });

  it('one flagged thing leads with its own words, whatever was not looked at', () => {
    for (const k of Object.keys(peer)) expect(first([k], { defects: [need('A')] })).toEqual(['Unpushed work on Machine A', 'attn']);
  });

  it('a gap changes neither the flagged things nor the cards and the note of a machine', () => {
    const full = buildReposPage(answer(['answered'], { defects: two }));
    const gap = buildReposPage(answer(['silent'], { defects: two, scan: 'partial' }));
    expect(gap.needs).toEqual(full.needs);
    expect(gap.machines[0]).toEqual(full.machines[0]);
    expect(gap.machines[1].note).toBe('I couldn’t reach it and have nothing it shared, so I can’t say what is there.');
  });
});

describe('the drawn page', () => {
  let dom;
  afterEach(() => { vi.unstubAllGlobals(); dom?.window.close(); });

  it('says it in its first line, because the note about the silent machine is behind a tap', async () => {
    dom = new JSDOM('<!doctype html><html><body><main></main></body></html>', { url: 'http://localhost:4040/dashboard/console/#/capacity/repos' });
    for (const k of ['window', 'document', 'location', 'history']) vi.stubGlobal(k, k === 'window' ? dom.window : dom.window[k]);
    const main = dom.window.document.querySelector('main');
    await renderRepos(main, { get: async () => answer(['silent']) });
    expect([...main.querySelectorAll('details')].map((d) => d.open)).toEqual([false, false]);
    expect(main.querySelector('.page-title').textContent).toBe('No overdue unpushed work found on the machines I could check');
    expect(main.querySelector('.page-hero').getAttribute('data-tone')).toBe('muted');
  });
});
