/**
 * Server-side pieces of the machine-local pairing policy
 * (docs/specs/threadline-machine-local-pairing-policy.md: enforcement items 1 and 6, the policy
 * tick, the readback, and the config fence helpers).
 *
 * Real policy files on a real temp dir, read by the real default engine (reset per test).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  pairingPolicyPaths,
  POLICY_MIN_VERSION,
  _resetDefaultPairingPolicyEngineForTests,
} from '../../../src/threadline/MachineLocalPairingPolicy.js';
import {
  buildPairingPolicyReadback,
  checkPairingPolicy,
  createPairingPolicyDowngradeGuard,
  createPairingPolicyBeforeDowngrade,
  pairingPolicyFenceState,
  relayWithheldDegradation,
  PairingPolicyTick,
  RELAY_WITHHELD_FEATURE,
  setPairingPolicyServerReporter,
} from '../../../src/threadline/pairingPolicyServer.js';
import {
  mergeConfigPatchOneLevel,
  pairingPolicySwitchesTurnedOn,
  bearerConfigWriteRefusal,
} from '../../../src/config/bearerConfigWrite.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

let sd: string;
const writeJson = (file: string, obj: unknown) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(obj)); };
const writePolicy = (pairing: 'allow' | 'refuse', relay: 'allow' | 'never-acquire') =>
  writeJson(pairingPolicyPaths(sd).policy, { schema: 1, pairing, relay, reason: 't', setAt: '2026-12-08T00:00:00Z' });
const writeMarker = () =>
  writeJson(pairingPolicyPaths(sd).marker, { schema: 1, generation: 'a'.repeat(32), enrolledAt: '2026-12-08T00:00:00Z', by: 'Stewardship GO-1' });

beforeEach(() => {
  sd = fs.mkdtempSync(path.join(os.tmpdir(), 'policy-server-'));
  _resetDefaultPairingPolicyEngineForTests();
});
afterEach(() => {
  setPairingPolicyServerReporter(undefined);
  _resetDefaultPairingPolicyEngineForTests();
  SafeFsExecutor.safeRmSync(sd, { recursive: true, force: true, operation: 'tests/unit/threadline/pairing-policy-server.test.ts' });
});

describe('route-side check', () => {
  it('never-enrolled allows; a refuse file refuses; relay-only withhold refuses only with relayToo', () => {
    expect(checkPairingPolicy(sd, 'x')).toBeNull();
    writePolicy('allow', 'never-acquire');
    expect(checkPairingPolicy(sd, 'x')).toBeNull();
    expect(checkPairingPolicy(sd, 'x', { relayToo: true })?.code).toBe('machine-pairing-policy-refuses');
    writePolicy('refuse', 'never-acquire');
    expect(checkPairingPolicy(sd, 'x')?.httpStatus).toBe(403);
  });

  it('fence state: refusing when either decision withholds', () => {
    expect(pairingPolicyFenceState(sd)).toEqual({ refusing: false, catchUpRequired: false });
    writePolicy('allow', 'never-acquire');
    expect(pairingPolicyFenceState(sd).refusing).toBe(true);
  });
});

describe('version guard (registered with add* only)', () => {
  it('refuses a target below the policy minimum on a restricted host, with the typed refusal; allows otherwise', () => {
    const restricted = createPairingPolicyDowngradeGuard(sd, () => true);
    const verdict = restricted('1.3.2000', POLICY_MIN_VERSION, 'rollback' as never);
    expect(verdict).toMatchObject({ refusal: { code: 'machine-pairing-policy-refuses', httpStatus: 403 } });
    expect(restricted(POLICY_MIN_VERSION, '9.9.9', 'rollback' as never)).toBeNull();
    expect(createPairingPolicyDowngradeGuard(sd, () => false)('1.3.2000', POLICY_MIN_VERSION, 'rollback' as never)).toBeNull();
    // Fail closed: an unreadable restriction counts as restricted.
    expect(createPairingPolicyDowngradeGuard(sd, () => { throw new Error('x'); })('1.3.2000', POLICY_MIN_VERSION, 'rollback' as never)).not.toBeNull();
  });

  it('the before-downgrade hook throws in the same case only', () => {
    expect(() => createPairingPolicyBeforeDowngrade(sd, () => true)('1.3.2000', POLICY_MIN_VERSION)).toThrow(/pairing policy/);
    expect(() => createPairingPolicyBeforeDowngrade(sd, () => false)('1.3.2000', POLICY_MIN_VERSION)).not.toThrow();
  });

  it('the real restriction predicate: an enrolled host is restricted, a never-enrolled one is not', () => {
    const g = createPairingPolicyDowngradeGuard(sd);
    expect(g('1.3.2000', POLICY_MIN_VERSION, 'rollback' as never)).toBeNull();
    writeMarker();
    writePolicy('allow', 'allow');
    expect(g('1.3.2000', POLICY_MIN_VERSION, 'rollback' as never)).not.toBeNull();
  });
});

describe('readback', () => {
  it('is pure: an unlatched marker reads refuse with pendingTransition latch and nothing is written', () => {
    writeMarker();
    writePolicy('refuse', 'never-acquire');
    const r = buildPairingPolicyReadback(sd, { machineId: 'm1', relayHeld: () => false, holdsLease: () => true });
    expect(r).toMatchObject({ machineId: 'm1', requiredMode: true, pairing: 'refuse', relay: 'never-acquire', pendingTransition: 'latch', daemonReported: 'absent', holdsLease: true });
    expect(fs.existsSync(pairingPolicyPaths(sd).localDir)).toBe(false);
  });

  it('daemonReported reads a fresh listener health file', () => {
    writeJson(path.join(sd, 'listener-health.json'), { state: 'connected', policy: { relay: 'never-acquire' } });
    expect(buildPairingPolicyReadback(sd, { machineId: 'm', relayHeld: () => false, holdsLease: () => false }).daemonReported).toBe('idle-withheld');
    writeJson(path.join(sd, 'listener-health.json'), { state: 'connected' });
    expect(buildPairingPolicyReadback(sd, { machineId: 'm', relayHeld: () => true, holdsLease: () => false })).toMatchObject({ daemonReported: 'connected', relayHeld: true });
  });
});

describe('relayWithheld text', () => {
  it('is built from the agent and preferred machine names, never hard-coded', () => {
    const d = relayWithheldDegradation({ agentName: 'Nova', preferredMachineName: 'Kitchen Mac', machineId: 'm9', byCatchUp: false });
    expect(d.impact).toContain('Other agents cannot reach Nova right now.');
    expect(d.impact).toContain('It reopens by itself when Kitchen Mac is back in charge.');
    expect(d.feature).toBe(RELAY_WITHHELD_FEATURE);
    const c = relayWithheldDegradation({ agentName: 'Nova', preferredMachineName: 'Kitchen Mac', machineId: 'm9', byCatchUp: true });
    expect(c.impact).toContain('full pairing resync');
  });
});

describe('policy tick', () => {
  function makeTick(over: Partial<ConstructorParameters<typeof PairingPolicyTick>[0]> = {}) {
    const reports: Array<{ feature: string; reason: string }> = [];
    const resolved: Array<{ feature: string; reason?: string }> = [];
    const events: string[] = [];
    let holds = true;
    const tick = new PairingPolicyTick({
      stateDir: sd,
      machineId: () => 'm1',
      agentName: () => 'Nova',
      preferredMachineName: () => 'Studio',
      holdsLease: () => holds,
      relayWanted: () => true,
      sink: { report: (e) => { reports.push({ feature: e.feature, reason: e.reason }); }, resolveFeature: (f, r) => { resolved.push({ feature: f, reason: r }); return 1; } },
      onFirstRefusal: () => events.push('first-refusal'),
      onRelayDecisionChange: (relay) => events.push(`relay:${relay}`),
      onRelax: () => events.push('relax'),
      ...over,
    });
    return { tick, reports, resolved, events, setHolds: (v: boolean) => { holds = v; } };
  }
  const withheldCount = (reports: Array<{ feature: string }>) => reports.filter((r) => r.feature === RELAY_WITHHELD_FEATURE).length;

  it('never-enrolled: no degradation, relay allow, no refusal hooks', () => {
    const h = makeTick();
    h.tick.tick();
    expect(h.reports).toEqual([]);
    // The first allow is passed on (the boot read may have refused); the resume path itself is a
    // no-op while the client is active, so this never opens a second socket.
    expect(h.events).toEqual(['relay:allow']);
  });

  it('withheld on the lease holder: raised once on the first tick, cleared when the lease moves away', () => {
    writePolicy('refuse', 'never-acquire');
    const h = makeTick();
    h.tick.tick();
    h.tick.tick();
    expect(withheldCount(h.reports)).toBe(1);
    expect(h.events).toEqual(['first-refusal', 'relay:never-acquire']);
    h.setHolds(false);
    h.tick.tick();
    expect(h.resolved.some((r) => r.feature === RELAY_WITHHELD_FEATURE)).toBe(true);
  });

  it('refuse → allow fires onRelax once and resolves relayWithheld', () => {
    writePolicy('refuse', 'never-acquire');
    const h = makeTick();
    h.tick.tick();
    writePolicy('allow', 'allow');
    h.tick.tick();
    h.tick.tick();
    expect(h.events).toEqual(['first-refusal', 'relay:never-acquire', 'relay:allow', 'relax']);
    expect(h.resolved.some((r) => r.feature === RELAY_WITHHELD_FEATURE)).toBe(true);
  });

  it('socket mismatch: reported once and the relay closed on every mismatching tick', () => {
    writePolicy('refuse', 'never-acquire');
    let closes = 0;
    const h = makeTick({ relayHeld: () => true, closeRelay: () => { closes++; } });
    h.tick.tick();
    h.tick.tick();
    expect(h.reports.filter((r) => r.reason.includes('socket-mismatch'))).toHaveLength(1);
    expect(closes).toBe(2);
  });

  it('start() attaches the server reporter, so a condition first seen by a route read is still reported', () => {
    const h = makeTick();
    h.tick.start();
    h.tick.stop();
    // An invalid policy is an abnormal condition the engine raises once; a route read sees it first.
    writeJson(pairingPolicyPaths(sd).policy, { schema: 1, pairing: 'maybe' });
    expect(checkPairingPolicy(sd, 'route')).not.toBeNull();
    expect(h.reports.some((r) => r.feature.startsWith('Threadline.machinePolicy'))).toBe(true);
  });
});

describe('config fence helpers', () => {
  const refusing = { refusing: true, catchUpRequired: false };

  it('one-level merge matches PATCH /config (a nested block replaces, siblings stay)', () => {
    const before = { threadline: { relayEnabled: true, verifiedPairing: { enabled: true, dryRun: true } } };
    expect(mergeConfigPatchOneLevel(before, { threadline: { verifiedPairing: {} } })).toEqual({ threadline: { relayEnabled: true, verifiedPairing: {} } });
  });

  it('turning a fenced switch on is caught; off and unchanged are not', () => {
    const off = { developmentAgent: false, threadline: { relayEnabled: false, verifiedPairing: { enabled: false }, listener: { enabled: false } } };
    expect(pairingPolicySwitchesTurnedOn(off, mergeConfigPatchOneLevel(off, { threadline: { relayEnabled: true } }), refusing)).toEqual(['threadline.relayEnabled']);
    expect(pairingPolicySwitchesTurnedOn(off, mergeConfigPatchOneLevel(off, { threadline: { listener: { enabled: true } } }), refusing)).toEqual(['threadline.listener.enabled']);
    const on = { threadline: { relayEnabled: true, verifiedPairing: { enabled: true } } };
    expect(pairingPolicySwitchesTurnedOn(on, mergeConfigPatchOneLevel(on, { threadline: { relayEnabled: false } }), refusing)).toEqual([]);
    expect(pairingPolicySwitchesTurnedOn(on, mergeConfigPatchOneLevel(on, { threadline: { visibility: 'unlisted' } }), refusing)).toEqual([]);
    expect(pairingPolicySwitchesTurnedOn(off, mergeConfigPatchOneLevel(off, { updates: { autoApply: true } }), refusing)).toEqual([]);
  });

  it('the development-agent default counts: becoming a development agent with pairing unset turns it on', () => {
    const before = { developmentAgent: false, threadline: {} };
    expect(pairingPolicySwitchesTurnedOn(before, { ...before, developmentAgent: true }, refusing)).toEqual(['threadline.verifiedPairing.enabled']);
  });

  it('a non-refusing policy fences nothing, except pin replication while the catch-up flag is set', () => {
    const before = { threadline: { relayEnabled: false } };
    const after = { threadline: { relayEnabled: true }, multiMachine: { stateSync: { threadlinePairing: { enabled: true } } } };
    expect(pairingPolicySwitchesTurnedOn(before, after, { refusing: false, catchUpRequired: false })).toEqual([]);
    expect(pairingPolicySwitchesTurnedOn(before, after, { refusing: false, catchUpRequired: true })).toEqual(['multiMachine.stateSync.threadlinePairing.enabled']);
  });

  it('a refusing host also refuses turning pin replication on, so a bearer call can never set the catch-up flag', () => {
    const before = { multiMachine: { stateSync: { threadlinePairing: { enabled: false } } } };
    const after = { multiMachine: { stateSync: { threadlinePairing: { enabled: true } } } };
    expect(pairingPolicySwitchesTurnedOn(before, after, { refusing: true, catchUpRequired: false })).toEqual(['multiMachine.stateSync.threadlinePairing.enabled']);
    // Turning it off is always allowed.
    expect(pairingPolicySwitchesTurnedOn(after, before, { refusing: true, catchUpRequired: true })).toEqual([]);
  });

  it('bearerConfigWriteRefusal refuses a single-path write that turns the relay on under a refusing policy', () => {
    const fileConfig = { threadline: { relayEnabled: false } };
    const base = { fileConfig, profile: undefined as never, patchableKeys: new Set(['threadline']), operatorOnlySessionKeys: [] };
    expect(bearerConfigWriteRefusal('threadline.relayEnabled', true, { ...base, pairingPolicy: () => refusing })).toMatch(/pairing policy/);
    expect(bearerConfigWriteRefusal('threadline.relayEnabled', false, { ...base, pairingPolicy: () => refusing }) ?? '').not.toMatch(/pairing policy/);
    expect(bearerConfigWriteRefusal('threadline.relayEnabled', true, { ...base, pairingPolicy: () => { throw new Error('x'); } })).toMatch(/pairing policy/);
  });
});
