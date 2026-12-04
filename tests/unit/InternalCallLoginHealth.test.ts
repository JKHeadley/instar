/**
 * CMT-110 — InternalCallLoginHealth says once, per login, that the server's own checks have lost
 * their login, closes the episode on the next good call, and never fires on a key agent.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { InternalCallLoginHealth, MIN_REPORT_GAP_MS, REALERT_AFTER_MS, type InternalCallLoginReport } from '../../src/monitoring/InternalCallLoginHealth.js';

function rig(opts: { key?: boolean } = {}) {
  const reports: InternalCallLoginReport[] = [];
  const logs: string[] = [];
  const clock = { t: 1_000_000 };
  const h = new InternalCallLoginHealth({
    report: (e) => reports.push(e),
    hasConfiguredKey: () => Boolean(opts.key),
    machineName: 'mac',
    now: () => clock.t,
    log: (m) => logs.push(m),
    defaultHomePath: '/Users/x/.claude',
  });
  return { h, reports, logs, clock };
}

const DEFAULT = { configHome: null, source: 'internal-call' as const };

describe('InternalCallLoginHealth', () => {
  it('reports an expired default login once, however many calls fail', () => {
    const { h, reports } = rig();
    for (let i = 0; i < 50; i++) h.noteOutcome('expired', DEFAULT);
    expect(reports).toHaveLength(1);
    expect(reports[0].feature).toBe('InternalCallLogin');
    expect(reports[0].reason).toContain('the default login (~/.claude) has expired');
    expect(reports[0].reason).toContain('On mac');
    expect(h.state()).toEqual([expect.objectContaining({ configHome: 'the default login (~/.claude)', outcome: 'expired', failures: 50 })]);
  });

  it('a good call closes the episode, and a later failure reports again once an hour has passed', () => {
    const { h, reports, logs, clock } = rig();
    h.noteOutcome('expired', DEFAULT);
    h.noteOutcome('ok', DEFAULT);
    expect(h.state()).toEqual([]);
    expect(logs.join('\n')).toContain('works again');
    clock.t += MIN_REPORT_GAP_MS;
    h.noteOutcome('no-auth', DEFAULT);
    expect(reports).toHaveLength(2);
    expect(reports[1].reason).toContain('is not signed in');
  });

  it('an unreliable login that flips between working and failing reports once an hour at most', () => {
    const { h, reports, clock } = rig();
    for (let i = 0; i < 20; i++) {
      h.noteOutcome('rejected', DEFAULT);
      h.noteOutcome('ok', DEFAULT);
      clock.t += 60_000;
    }
    expect(reports).toHaveLength(1);
    clock.t += MIN_REPORT_GAP_MS;
    h.noteOutcome('rejected', DEFAULT);
    expect(reports).toHaveLength(2);
  });

  it('a config home that is the default login counts as the default login', () => {
    const { h, reports } = rig();
    h.noteOutcome('expired', DEFAULT);
    h.noteOutcome('expired', { configHome: '/Users/x/.claude/', source: 'internal-call' });
    expect(reports).toHaveLength(1);
    expect(h.state()).toHaveLength(1);
  });

  it('keeps logins apart: each home has its own episode', () => {
    const { h, reports } = rig();
    h.noteOutcome('expired', DEFAULT);
    h.noteOutcome('signed-out', { configHome: '/pool/a', source: 'pool-poller' });
    h.noteOutcome('ok', { configHome: '/pool/b', source: 'internal-call' });
    expect(reports.map((r) => r.reason)).toEqual([
      expect.stringContaining('the default login'),
      expect.stringContaining('the login at /pool/a reads signed out'),
    ]);
    h.noteOutcome('ok', DEFAULT);
    expect(h.state().map((s) => s.configHome)).toEqual(['/pool/a']);
  });

  it('reports again once a day while the login stays broken', () => {
    const { h, reports, clock } = rig();
    h.noteOutcome('expired', DEFAULT);
    clock.t += REALERT_AFTER_MS - 1;
    h.noteOutcome('expired', DEFAULT);
    expect(reports).toHaveLength(1);
    clock.t += 2;
    h.noteOutcome('expired', DEFAULT);
    expect(reports).toHaveLength(2);
    expect(reports[1].reason).toContain('still, a day later');
  });

  it('stays silent on a key agent: ClaudeKeyHealth owns that case', () => {
    const { h, reports } = rig({ key: true });
    h.noteOutcome('expired', DEFAULT);
    h.noteOutcome('rejected', DEFAULT);
    expect(reports).toEqual([]);
  });

  it('a good call with nothing open does nothing', () => {
    const { h, reports, logs } = rig();
    h.noteOutcome('ok', DEFAULT);
    expect(reports).toEqual([]);
    expect(logs).toEqual([]);
  });

  it('never throws into the model call, even when reporting fails', () => {
    const h = new InternalCallLoginHealth({
      report: () => { throw new Error('reporter down'); },
      hasConfiguredKey: () => false,
      machineName: 'mac',
    });
    expect(() => h.noteOutcome('expired', DEFAULT)).not.toThrow();
  });

  it('the report carries no CLI text, only the outcome and the login path', () => {
    const { h, reports } = rig();
    h.noteOutcome('expired', { configHome: '/Users/x/.claude-followme-a', source: 'internal-call' });
    const text = JSON.stringify(reports[0]);
    expect(text).not.toMatch(/claude auth login|setup-token|CLAUDE_CODE_OAUTH_TOKEN/);
  });

  it('is wired at server start beside ClaudeKeyHealth (wiring integrity)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf-8');
    expect(src).toMatch(/new InternalCallLoginHealth\(\{[\s\S]{0,400}report: \(event\) => DegradationReporter\.getInstance\(\)\.report\(event\)/);
    expect(src).toMatch(/addClaudeCallOutcomeListener\(\(outcome, context\) => internalCallLoginHealth\.noteOutcome\(outcome, context\)\)/);
  });

  it('the provider reports which login each call used (wiring integrity)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/core/ClaudeCliIntelligenceProvider.ts'), 'utf-8');
    expect(src).toContain("const callContext = { configHome: childEnv.CLAUDE_CONFIG_DIR || null, source: 'internal-call' as const };");
    expect(src).toContain('reportClaudeCallOutcome(authFailure, callContext)');
    expect(src).toContain("reportClaudeCallOutcome('ok', callContext)");
  });
});

describe('a scoped report (the fold on one pool account)', () => {
  it('says what actually stops instead of "the server\'s safety checks are not running"', () => {
    const { h, reports } = rig();
    const impact = { scope: 'The fold check on pool account acct-a', fallback: 'Fold calls skip account acct-a until it changes', advice: 'Re-sign acct-a in.' };
    h.noteOutcome('rejected', { configHome: '/pool/acct-a', source: 'internal-call', impact });
    expect(reports).toHaveLength(1);
    expect(reports[0].primary).toBe('The fold check on pool account acct-a runs on a working Claude login');
    expect(reports[0].fallback).toBe(impact.fallback);
    expect(reports[0].impact).toBe(impact.advice);
    expect(reports[0].reason).toContain('On mac, the login at /pool/acct-a');
    expect(reports[0].reason).not.toContain('Every internal check call');
    expect(JSON.stringify(reports[0])).not.toContain("safety checks are not running");
  });
});
