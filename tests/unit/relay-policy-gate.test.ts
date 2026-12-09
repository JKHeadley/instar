/**
 * The relay policy gate (docs/specs/threadline-machine-local-pairing-policy.md, items 3–4):
 * `createPolicyRelayPredicate` (the factory server wiring calls) and `createRelayPolicyWatcher`
 * (the refuse → allow transition the listener daemon restarts on and the server's tick re-runs
 * `decideDaemonHandlingRelay()` on, once). Pure: no files, no sockets.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  createPolicyRelayPredicate,
  createRelayPolicyWatcher,
  relayAllowedBy,
  relayPolicyWord,
  socketMismatchDegradation,
} from '../../src/threadline/client/relayPolicyGate.js';
import type { PairingPolicyResult } from '../../src/threadline/MachineLocalPairingPolicy.js';

function result(relay: 'allow' | 'never-acquire', extra: Partial<PairingPolicyResult> = {}): PairingPolicyResult {
  return {
    pairing: relay === 'allow' ? 'allow' : 'refuse', relay, source: relay === 'allow' ? 'none' : 'file', problem: null,
    requiredMode: false, generation: null, pendingTransition: null, fastPath: relay === 'allow',
    policy: null, marker: null, observation: null, lastUnenrollment: null,
    catchUp: { replicationCatchUpRequired: false, replicationMainCursor: null, replicationRevocationCursor: null, replicationMissingRange: null },
    relayWithheldByCatchUp: false, conditions: [], degradations: [], cleared: [], readAt: '2026-12-08T00:00:00.000Z',
    ...extra,
  };
}

describe('relayAllowedBy', () => {
  it('allows only a plain allow; never-acquire, the catch-up flag and a missing result refuse', () => {
    expect(relayAllowedBy(result('allow'))).toBe(true);
    expect(relayAllowedBy(result('never-acquire'))).toBe(false);
    expect(relayAllowedBy(result('allow', { relayWithheldByCatchUp: true }))).toBe(false);
    expect(relayAllowedBy(null)).toBe(false);
    expect(relayAllowedBy(undefined)).toBe(false);
    expect(relayPolicyWord(null)).toBe('never-acquire');
    expect(relayPolicyWord(result('allow'))).toBe('allow');
  });
});

describe('createPolicyRelayPredicate', () => {
  it('acquire re-reads the files on every call when a fresh reader is given', () => {
    const readNow = vi.fn(() => result('allow'));
    const gate = createPolicyRelayPredicate(() => result('allow'), readNow);
    expect(gate.acquireAllowed()).toBe(true);
    expect(gate.acquireAllowed()).toBe(true);
    expect(readNow).toHaveBeenCalledTimes(2);
  });

  it('acquire refuses when the fresh read refuses even though the last tick allowed', () => {
    const gate = createPolicyRelayPredicate(() => result('allow'), () => result('never-acquire'));
    expect(gate.acquireAllowed()).toBe(false);
  });

  it('the tick refusal stands until the tick itself sees allow (it hands control back to the owner logic)', () => {
    const gate = createPolicyRelayPredicate(() => result('never-acquire'), () => result('allow'));
    expect(gate.acquireAllowed()).toBe(false);
  });

  it('before the first tick, the fresh read decides both acquire and send', () => {
    expect(createPolicyRelayPredicate(() => null, () => result('allow')).acquireAllowed()).toBe(true);
    expect(createPolicyRelayPredicate(() => null, () => result('allow')).sendAllowed()).toBe(true);
    expect(createPolicyRelayPredicate(() => null, () => result('never-acquire')).sendAllowed()).toBe(false);
  });

  it('fails closed: no evidence, or readers that throw, refuse', () => {
    expect(createPolicyRelayPredicate(() => null).acquireAllowed()).toBe(false);
    expect(createPolicyRelayPredicate(() => null).sendAllowed()).toBe(false);
    const boom = () => { throw new Error('unreadable'); };
    expect(createPolicyRelayPredicate(boom, boom).acquireAllowed()).toBe(false);
    expect(createPolicyRelayPredicate(boom, boom).sendAllowed()).toBe(false);
    expect(createPolicyRelayPredicate(() => result('allow'), boom).acquireAllowed()).toBe(false);
  });

  it('send reads only the last tick result (cheap), never the files, once a tick exists', () => {
    const readNow = vi.fn(() => result('never-acquire'));
    const gate = createPolicyRelayPredicate(() => result('allow'), readNow);
    expect(gate.sendAllowed()).toBe(true);
    expect(readNow).not.toHaveBeenCalled();
  });

  it('the catch-up flag is an effective never-acquire for both reads', () => {
    const flagged = result('never-acquire', { relayWithheldByCatchUp: true, pairing: 'allow' });
    const gate = createPolicyRelayPredicate(() => flagged, () => flagged);
    expect(gate.acquireAllowed()).toBe(false);
    expect(gate.sendAllowed()).toBe(false);
  });
});

describe('createRelayPolicyWatcher', () => {
  it('a first allow is not a transition; a first refuse withholds', () => {
    const onAllow = vi.fn(); const onWithhold = vi.fn();
    const w = createRelayPolicyWatcher({ onAllow, onWithhold });
    expect(w.current).toBeNull();
    w.observe(result('allow'));
    expect(onAllow).not.toHaveBeenCalled();
    expect(onWithhold).not.toHaveBeenCalled();
    const w2 = createRelayPolicyWatcher({ onAllow, onWithhold });
    w2.observe(result('never-acquire'));
    expect(onWithhold).toHaveBeenCalledTimes(1);
  });

  it('decideDaemonHandlingRelay is re-run exactly once per refuse → allow change', () => {
    const decideDaemonHandlingRelay = vi.fn(() => false);
    const w = createRelayPolicyWatcher({ onAllow: () => { decideDaemonHandlingRelay(); } });
    for (const r of ['allow', 'never-acquire', 'never-acquire', 'allow', 'allow', 'allow'] as const) w.observe(result(r));
    expect(decideDaemonHandlingRelay).toHaveBeenCalledTimes(1);
    w.observe(result('never-acquire'));
    w.observe(result('allow'));
    expect(decideDaemonHandlingRelay).toHaveBeenCalledTimes(2);
  });

  it('a failed read (null) is a refusal; a throwing handler does not stop the watcher', () => {
    const onError = vi.fn();
    const w = createRelayPolicyWatcher({ onWithhold: () => { throw new Error('boom'); }, onError });
    expect(w.observe(null)).toBe('never-acquire');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(w.current).toBe('never-acquire');
    expect(w.observe(result('allow'))).toBe('allow');
  });
});

describe('socketMismatchDegradation', () => {
  it('is the security-class machinePolicy:socket-mismatch condition, deduped per machine', () => {
    const d = socketMismatchDegradation('m_mini');
    expect(d.key).toBe('machinePolicy:socket-mismatch');
    expect(d.severity).toBe('security');
    expect(d.feature).toBe('Threadline.machinePolicy');
    expect(d.dedupeKey).toContain('m_mini');
  });
});
