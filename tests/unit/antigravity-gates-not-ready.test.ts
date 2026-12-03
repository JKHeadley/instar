/**
 * Fresh-reviewer objections (helper C):
 *   B3 — with Antigravity enabled, unconfigured spawn gates REFUSE ('antigravity-gates-not-ready');
 *        only a unit context (never told the framework is on) admits. The wiring's catch installs
 *        configureAgySpawnGatesRefuseAll(reason).
 *   Should-fix (1) — the identity oracle's default agy probe never runs a binary that fails the
 *        D24 signature check against a signed-in home.
 */
import { describe, it, expect, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  agyBinaryVerifiedForAccountUse,
  agySpawnGatesConfigured,
  configureAgySpawnGates,
  configureAgySpawnGatesRefuseAll,
  confirmAgyChosenIdentity,
  expectAgySpawnGates,
  resetAgySpawnGatesForTests,
  runAgySpawnGates,
} from '../../src/providers/adapters/antigravity-cli/admission.js';
import { defaultProbeAgy } from '../../src/core/CompositeCredentialIdentityOracle.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-gates-not-ready-'));
afterAll(() => SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'agy-gates-not-ready-test-cleanup' }));
afterEach(() => resetAgySpawnGatesForTests());

let seq = 0;
const freshMachine = (): string => { const d = path.join(root, `machine-${++seq}`); fs.mkdirSync(d, { recursive: true }); return d; };
const minimalCfg = () => ({ agentId: 't', instarMcpServers: [], launchPath: () => '/x', machineDir: freshMachine(), repair: () => undefined });
const job = { account: null, lane: 'job' as const };

describe('B3: unconfigured gates', () => {
  it('unit context (framework never declared enabled): admits, identity not enforced, but the binary is NEVER counted as verified', async () => {
    expect(agySpawnGatesConfigured()).toBe(false);
    expect(runAgySpawnGates(job)).toEqual({ admit: true });
    expect(await confirmAgyChosenIdentity({ bin: '/x', account: { id: 'a', email: 'a@x' }, lane: 'job' }))
      .toMatchObject({ ok: true, probed: false });
    // reviewer round 2: fail closed — no gate config means no accepted record to match
    expect(agyBinaryVerifiedForAccountUse('/x')).toBe(false);
  });

  it('binary check, both sides: false with no config; with config, true only for the accepted binary', () => {
    expect(agyBinaryVerifiedForAccountUse('/x')).toBe(false);
    configureAgySpawnGates(minimalCfg()); // a fresh machine dir: nothing accepted
    expect(agyBinaryVerifiedForAccountUse('/x')).toBe(false);
    // the accepted-binary true side is covered in antigravity-spawn-gates.test.ts (D24 acceptedCask)
  });

  it('expectAgySpawnGates(false) is still the unit context', () => {
    expectAgySpawnGates(false);
    expect(runAgySpawnGates(job)).toEqual({ admit: true });
  });

  it('Antigravity enabled, gates not installed yet (boot window): every lane refuses, nothing to repair', async () => {
    expectAgySpawnGates(true);
    for (const lane of ['job', 'session', 'reviewer'] as const) {
      expect(runAgySpawnGates({ account: null, lane })).toMatchObject({
        admit: false, reason: 'antigravity-gates-not-ready', repairBy: 'none',
        detail: expect.stringContaining('still starting'),
      });
    }
    // the no-spend floor and every other gate are bypassed by NOTHING: an account row refuses too
    expect(runAgySpawnGates({ account: { id: 'acct', email: 'a@x', configHome: '/nowhere' }, lane: 'session' }))
      .toMatchObject({ admit: false, reason: 'antigravity-gates-not-ready' });
    expect(await confirmAgyChosenIdentity({ bin: '/x', account: { id: 'a', email: 'a@x' }, lane: 'session' }))
      .toMatchObject({ ok: false, reason: 'antigravity-gates-not-ready' });
    expect(agyBinaryVerifiedForAccountUse('/x')).toBe(false);
  });

  it('wiring threw: configureAgySpawnGatesRefuseAll refuses with the plain cause, agent-repairable', async () => {
    configureAgySpawnGatesRefuseAll('could not read the accepted-binary record');
    const d = runAgySpawnGates(job);
    expect(d).toMatchObject({ admit: false, reason: 'antigravity-gates-not-ready', repairBy: 'agent' });
    expect(!d.admit && d.detail).toContain('could not read the accepted-binary record');
    expect(await confirmAgyChosenIdentity({ bin: '/x', account: null, lane: 'job' }))
      .toMatchObject({ ok: false, reason: 'antigravity-gates-not-ready' });
    expect(agyBinaryVerifiedForAccountUse('/x')).toBe(false);
  });

  it('refuse-all even without an expect call, and an empty reason still gets a plain cause', () => {
    configureAgySpawnGatesRefuseAll('');
    const d = runAgySpawnGates(job);
    expect(d).toMatchObject({ admit: false, reason: 'antigravity-gates-not-ready' });
    expect(!d.admit && d.detail).toContain('did not start');
  });

  it('a later successful configure clears refuse-all; the real gates decide again', () => {
    configureAgySpawnGatesRefuseAll('boom');
    configureAgySpawnGates(minimalCfg());
    const d = runAgySpawnGates(job);
    expect(d.admit ? 'admit' : d.reason).not.toBe('antigravity-gates-not-ready');
  });

  it('configure(null) while Antigravity is enabled refuses again (never silently opens)', () => {
    expectAgySpawnGates(true);
    configureAgySpawnGates(minimalCfg());
    expect((runAgySpawnGates(job) as { reason?: string }).reason).not.toBe('antigravity-gates-not-ready');
    configureAgySpawnGates(null);
    expect(runAgySpawnGates(job)).toMatchObject({ admit: false, reason: 'antigravity-gates-not-ready' });
  });
});

describe('Should-fix (1): the oracle never runs an unverified agy against a signed-in home', () => {
  const unavailable = { email: null, authMethod: null };

  it('signature check fails (e.g. a PATH-planted agy): unavailable, the binary is never run', async () => {
    const probe = vi.fn(async () => ({ email: 'x@y', authMethod: 'oauth' }) as never);
    expect(await defaultProbeAgy('/slot/tools', { resolveBin: () => '/tmp/planted/agy', binaryVerified: () => false, probe })).toEqual(unavailable);
    expect(probe).not.toHaveBeenCalled();
  });

  it('signature check throws: unavailable, never run', async () => {
    const probe = vi.fn(async () => ({ email: 'x@y', authMethod: 'oauth' }) as never);
    expect(await defaultProbeAgy('/slot/tools', { resolveBin: () => '/b/agy', binaryVerified: () => { throw new Error('codesign'); }, probe })).toEqual(unavailable);
    expect(probe).not.toHaveBeenCalled();
  });

  it('no binary at all: unavailable', async () => {
    const probe = vi.fn();
    expect(await defaultProbeAgy('/slot/tools', { resolveBin: () => null, binaryVerified: () => true, probe: probe as never })).toEqual(unavailable);
    expect(probe).not.toHaveBeenCalled();
  });

  it('verified binary: the probe runs with that binary and home', async () => {
    const probe = vi.fn(async () => ({ email: 'owner@x', authMethod: 'oauth' }) as never);
    const verified = vi.fn(async () => true);
    expect(await defaultProbeAgy('/slot/tools', { resolveBin: () => '/b/agy', binaryVerified: verified, probe })).toEqual({ email: 'owner@x', authMethod: 'oauth' });
    expect(verified).toHaveBeenCalledWith('/b/agy');
    expect(probe).toHaveBeenCalledWith('/b/agy', '/slot/tools');
  });

  it('default check, no gates installed and Antigravity NOT enabled (boot window on any agent): nothing runs', async () => {
    const probe = vi.fn(async () => ({ email: 'x@y', authMethod: 'oauth' }) as never);
    expect(await defaultProbeAgy('/slot/tools', { resolveBin: () => '/b/agy', probe })).toEqual(unavailable);
    expect(probe).not.toHaveBeenCalled();
  });

  it('default check is the D24 gate: with Antigravity enabled and gates not installed, nothing runs', async () => {
    expectAgySpawnGates(true);
    const probe = vi.fn(async () => ({ email: 'x@y', authMethod: 'oauth' }) as never);
    expect(await defaultProbeAgy('/slot/tools', { resolveBin: () => '/b/agy', probe })).toEqual(unavailable);
    expect(probe).not.toHaveBeenCalled();
  });
});
