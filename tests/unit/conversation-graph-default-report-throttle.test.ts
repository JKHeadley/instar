import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { createReportThrottle, GRAPH_DEFAULT_REPORT_WINDOW_MS, discoveryReportKey, restoreFailureCode, GRAPH_DEFAULT_ERROR_CODES } from '../../src/server/ConversationGraphDefault.js';

describe('Conversations.ownedDefault degradation: once per cause and machine per window', () => {
  it('reports the first time, stays quiet inside the window, reports again after it', () => {
    let t = 0; const should = createReportThrottle(1000, () => t);
    expect(should('graph-bootstrap-publication-unknown|m_a')).toBe(true);
    t = 999; expect(should('graph-bootstrap-publication-unknown|m_a')).toBe(false);
    t = 1000; expect(should('graph-bootstrap-publication-unknown|m_a')).toBe(true);
  });
  it('a different machine or cause is its own entry', () => {
    const t = 0; const should = createReportThrottle(1000, () => t);
    expect(should('graph-bootstrap-publication-unknown|m_a')).toBe(true);
    expect(should('graph-bootstrap-publication-unknown|m_b')).toBe(true);
    expect(should(discoveryReportKey('graph-bootstrap-publication-unknown', 'm_a', true))).toBe(true);
    expect(should('graph-bootstrap-publication-unknown|m_a')).toBe(false);
  });
  it('the 2026-11-28 flood shape (two peers every 18 s for 15 minutes) makes two entries, not a hundred', () => {
    let t = 0; let reported = 0; const should = createReportThrottle(GRAPH_DEFAULT_REPORT_WINDOW_MS, () => t);
    for (; t < GRAPH_DEFAULT_REPORT_WINDOW_MS; t += 18_000) for (const m of ['m_a', 'm_b']) if (should(`graph-bootstrap-publication-unknown|${m}`)) reported++;
    expect(reported).toBe(2);
  });
  it('keeps at most max keys, dropping the oldest', () => {
    const t = 0; const should = createReportThrottle(1000, () => t, 2);
    should('a'); should('b'); should('c');
    expect(should('a')).toBe(true); // evicted, so seen again as new
    expect(should('c')).toBe(false);
  });
});

describe('discovery report key', () => {
  it('separates peers and refused from unconfirmed', () => {
    const keys = new Set([discoveryReportKey('r', 'm_a', false), discoveryReportKey('r', 'm_a', true), discoveryReportKey('r', 'm_b', false)]);
    expect(keys.size).toBe(3);
  });
});

describe('boot restore failure code', () => {
  it('copies the graph codes this module throws', () => {
    for (const code of ['graph-default-identity-recovery-required', 'graph-bootstrap-established-publication-missing', 'graph-default-existing-native-recovery-required', 'graph-control-framing-frames-not-initialized', 'graph-control-framing-runtime-not-initialized', 'graph-control-framing-custody-authority-pending']) {
      expect(restoreFailureCode(new Error(code))).toBe(code);
    }
  });
  it('never copies free text, digits, a non-graph code, an error name or a non-error', () => {
    for (const value of [new Error('ENOENT: no such file /Users/x/.instar/secret'), new Error('graph-deadbeef0123456789'), new Error('token-abcdef'), new Error('graph-owner-token-hunter'), new Error('graph-' + 'a'.repeat(90)), Object.assign(new Error('x'), { name: 'graph-leak' }), 'graph-default-identity-recovery-required', null]) {
      expect(restoreFailureCode(value)).toBe('unrecognized-error');
    }
  });
});

describe('boot restore code list', () => {
  it('holds exactly the fixed codes the module throws', () => {
    const source = fs.readFileSync('src/server/ConversationGraphDefault.ts', 'utf8');
    // A code thrown with options (new Error('graph-x', { cause })) still counts.
    const thrown = new Set([...source.matchAll(/new Error\('(graph-[a-z-]+)'[,)]/g)].map((m) => m[1]));
    expect([...GRAPH_DEFAULT_ERROR_CODES].sort()).toEqual([...thrown].sort());
  });
});
