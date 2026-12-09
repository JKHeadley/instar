/**
 * threadline-machine-local-pairing-policy, enforcement item 6 — the lifeline's operator notice for
 * the supervisor's pairing-policy hold.
 *
 * The supervisor emits `policyHold` (once per distinct decision) and `policyHoldCleared`. The
 * lifeline stays up and tells the operator in plain words: one fixed notice per distinct incident,
 * one when the hold lifts, never a file path, version or code. It also records a security-class
 * degradation and resolves it on lift.
 *
 * No Telegram call is made: `send` is a fake. One case drives the REAL ServerSupervisor's hold
 * entry/exit (temp state dir, no tmux, no spawn) to prove the event shapes line up.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  wirePolicyHoldAlerts,
  policyHoldIncidentKey,
  POLICY_HOLD_MESSAGE,
  POLICY_HOLD_CLEARED_MESSAGE,
  POLICY_HOLD_DEGRADATION_FEATURE,
} from '../../src/lifeline/policyHoldAlert.js';
import { ServerSupervisor, type PairingPolicyHoldIncident } from '../../src/lifeline/ServerSupervisor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { findPlainNoticeProblems } from '../../src/messaging/plainNoticeCheck.js';

function incident(over: Partial<PairingPolicyHoldIncident> = {}): PairingPolicyHoldIncident {
  return {
    severity: 'security',
    kind: 'machine-pairing-policy-hold',
    stage: 'restore',
    buildPackageJson: '/agents/x/.instar/shadow-install.previous/node_modules/instar/package.json',
    buildVersion: '1.3.2200',
    at: new Date().toISOString(),
    message: 'internal detail',
    ...over,
  };
}

function harness() {
  const sup = new EventEmitter();
  const sent: string[] = [];
  const send = vi.fn(async (text: string) => { sent.push(text); });
  const reportDegradation = vi.fn();
  const resolveDegradation = vi.fn();
  const log = vi.fn();
  const handle = wirePolicyHoldAlerts(sup, { send, reportDegradation, resolveDegradation, log });
  return { sup, sent, send, reportDegradation, resolveDegradation, handle };
}

/** Plain-words contract for anything the operator sees. */
function assertPlainWords(text: string): void {
  expect(text).not.toMatch(/\//); // no file paths
  expect(text).not.toMatch(/\.(json|jsonl|cjs|js|ts)\b/i);
  expect(text).not.toMatch(/shadow-install|package\.json|node_modules|capabilit/i);
  expect(text).not.toMatch(/\b\d+\.\d+\.\d+\b/); // no version numbers
  expect(text).not.toMatch(/machine-pairing-policy|policy-hold|restore|spawn|stage/i); // no codes or stage names
}

const tmpDirs: string[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const d of tmpDirs.splice(0)) {
    try { SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/lifeline-policy-hold-alert.test.ts:cleanup' }); } catch { /* ignore */ }
  }
});

describe('lifeline pairing-policy hold notice', () => {
  it('sends one plain-words notice per distinct incident and records a security degradation', () => {
    const h = harness();
    h.sup.emit('policyHold', incident());
    h.sup.emit('policyHold', incident({ at: new Date(Date.now() + 1000).toISOString() })); // same decision, re-emitted

    expect(h.send).toHaveBeenCalledTimes(1);
    expect(h.sent[0]).toBe(POLICY_HOLD_MESSAGE);
    expect(h.reportDegradation).toHaveBeenCalledTimes(1);
    expect(h.reportDegradation.mock.calls[0][0]).toMatchObject({ feature: POLICY_HOLD_DEGRADATION_FEATURE });
    expect(String(h.reportDegradation.mock.calls[0][0].reason)).toMatch(/^security:/);
    expect(h.handle.alertedKey()).toBe(policyHoldIncidentKey(incident()));
  });

  it('a different decision (other stage or build) is a new incident and is sent again', () => {
    const h = harness();
    h.sup.emit('policyHold', incident());
    h.sup.emit('policyHold', incident({ stage: 'spawn', buildPackageJson: '/agents/x/.instar/shadow-install/node_modules/instar/package.json' }));
    expect(h.send).toHaveBeenCalledTimes(2);
    expect(h.reportDegradation).toHaveBeenCalledTimes(2);
  });

  it('the notice says the four things in plain words and carries no path, version or code', () => {
    const t = POLICY_HOLD_MESSAGE;
    assertPlainWords(t);
    expect(t).toMatch(/server on this machine is on hold/i);
    expect(t).toMatch(/does not carry this machine's pairing lock/i);
    expect(t).toMatch(/messages still reach me through this lifeline/i);
    expect(t).toMatch(/jobs on this machine wait/i);
    expect(t).toMatch(/installing a build that carries the pairing lock clears the hold/i);
    // The incident's internal detail never reaches the operator.
    const h = harness();
    h.sup.emit('policyHold', incident({ message: 'SECRET-DETAIL /x/y.json v9.9.9' }));
    expect(h.sent[0]).not.toContain('SECRET-DETAIL');
  });

  it('sends one cleared notice on lift, resolves the degradation, and raises again on a recurrence', () => {
    const h = harness();
    h.sup.emit('policyHold', incident());
    h.sup.emit('policyHoldCleared');
    h.sup.emit('policyHoldCleared'); // a second lift with nothing open sends nothing

    expect(h.sent).toEqual([POLICY_HOLD_MESSAGE, POLICY_HOLD_CLEARED_MESSAGE]);
    assertPlainWords(POLICY_HOLD_CLEARED_MESSAGE);
    expect(h.resolveDegradation).toHaveBeenCalledTimes(1);
    expect(h.resolveDegradation).toHaveBeenCalledWith(POLICY_HOLD_DEGRADATION_FEATURE);
    expect(h.handle.alertedKey()).toBeNull();

    h.sup.emit('policyHold', incident()); // same decision after a lift = a new incident
    expect(h.sent).toHaveLength(3);
    expect(h.sent[2]).toBe(POLICY_HOLD_MESSAGE);
  });

  it('both notices pass the shared plain-notice check (UX standard Rule 8)', () => {
    expect(findPlainNoticeProblems(POLICY_HOLD_MESSAGE)).toEqual([]);
    expect(findPlainNoticeProblems(POLICY_HOLD_CLEARED_MESSAGE)).toEqual([]);
  });

  it('a cleared event with no hold notice sent says nothing', () => {
    const h = harness();
    h.sup.emit('policyHoldCleared');
    expect(h.send).not.toHaveBeenCalled();
    expect(h.resolveDegradation).not.toHaveBeenCalled();
  });

  it('a failing send or degradation reporter never throws into the supervisor', async () => {
    const sup = new EventEmitter();
    const send = vi.fn(async () => { throw new Error('telegram down'); });
    const reportDegradation = vi.fn(() => { throw new Error('reporter down'); });
    const log = vi.fn();
    wirePolicyHoldAlerts(sup, { send, reportDegradation, log });
    expect(() => sup.emit('policyHold', incident())).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect(send).toHaveBeenCalledTimes(1);
    expect(log.mock.calls.some((c) => /could not send/.test(String(c[0])))).toBe(true);
  });

  it('works against the real ServerSupervisor hold events (once per decision, cleared on lift)', () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lifeline-policy-hold-')));
    tmpDirs.push(dir);
    const s: any = new ServerSupervisor({ projectDir: dir, projectName: 'policy-hold-alert-test', port: 59996, stateDir: dir });
    const sent: string[] = [];
    wirePolicyHoldAlerts(s, { send: async (t) => { sent.push(t); }, log: () => {} });
    try {
      const pkg = path.join(dir, 'shadow-install.previous', 'node_modules', 'instar', 'package.json');
      s.enterPolicyHold('restore', pkg, '1.3.2200');
      s.enterPolicyHold('restore', pkg, '1.3.2200'); // the timer's re-check path: no second event
      expect(sent).toEqual([POLICY_HOLD_MESSAGE]);
      expect(s.getPolicyHold()).toMatchObject({ severity: 'security', stage: 'restore' });
      s.clearPolicyHold();
      expect(sent).toEqual([POLICY_HOLD_MESSAGE, POLICY_HOLD_CLEARED_MESSAGE]);
    } finally {
      s.stopPolicyHoldTimer?.();
    }
  });

  it('TelegramLifeline wires the supervisor events through its fixed-notice path and the degradation reporter', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../src/lifeline/TelegramLifeline.ts'), 'utf-8');
    const at = src.indexOf('wirePolicyHoldAlerts(this.supervisor');
    expect(at).toBeGreaterThan(-1);
    const block = src.slice(at, at + 600);
    expect(block).toMatch(/sendFixedNotice\(this\.lifelineTopicId \?\? 1/);
    expect(block).toMatch(/DegradationReporter\.getInstance\(\)\.report/);
    expect(block).toMatch(/resolveFeature/);
  });
});
