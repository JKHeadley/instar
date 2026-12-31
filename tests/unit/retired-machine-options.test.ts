import { describe, expect, it } from 'vitest';
import { evaluateMachineIdentityActivation } from '../../src/core/MachineIdentityActivationGate.js';
import { DEV_GATED_FEATURES } from '../../src/core/devGatedFeatures.js';
import { COHERENCE_CRITICAL_FLAGS } from '../../src/core/machineCoherenceManifest.js';
import { computeOwnLastingEndpoints } from '../../src/core/MeshUrlAdvertiser.js';
import type { MachineCapacity } from '../../src/core/types.js';

describe('older machine settings during an upgrade', () => {
  const now = Date.parse('2026-12-29T20:00:00Z');
  const localModes = {
    'identityReannounce.enabled': 'live', 'recoveryKeyEscrow.enabled': 'live',
    'observedEndpoints.enabled': 'live',
  } as const;
  function evaluate(overrides: Record<string, string>) {
    const peer = {
      machineId: 'peer', online: true, coherenceAdvertReceivedAt: new Date(now).toISOString(),
      coherenceAdvert: { instarVersion: '1.3.1217', flags: { ...localModes, ...overrides } },
    } as MachineCapacity;
    return evaluateMachineIdentityActivation({ selfMachineId: 'self', now, localModes, capacities: [peer] });
  }
  it('accepts an older observation mode without relaxing either identity check', () => {
    expect(evaluate({ 'observedEndpoints.enabled': 'dry-run' }).allowed).toBe(true);
    for (const flag of ['identityReannounce.enabled', 'recoveryKeyEscrow.enabled']) {
      expect(evaluate({ [flag]: 'dry-run' })).toEqual({ allowed: false, reasons: ['peer:flag-skew:' + flag] });
    }
  });
  it('neither activates nor requires agreement on dormant switches', () => {
    const paths = [...DEV_GATED_FEATURES, ...COHERENCE_CRITICAL_FLAGS].map(row => row.configPath);
    for (const suffix of ['observedEndpoints.enabled', 'deferRoleRestartOnSelfLapse', 'seamlessness.ws43JournalLease']) {
      expect(paths).not.toContain('multiMachine.' + suffix);
    }
    expect(paths).toContain('multiMachine.seamlessness.ws43RoleGuard');
  });
  it('keeps a fixed route when detection is unavailable and prefers the current address', async () => {
    const cfg = { multiMachine: {
      meshTransport: { tailscaleEnabled: false },
      observedEndpoints: { enabled: false, advertisedAddress: 'https://old.example.org' },
    } };
    expect(await computeOwnLastingEndpoints(cfg)).toContainEqual(expect.objectContaining({ url: 'https://old.example.org' }));
    const meshTransport = { tailscaleEnabled: false, advertisedAddress: 'https://new.example.org' };
    const routes = await computeOwnLastingEndpoints({ multiMachine: { ...cfg.multiMachine, meshTransport } });
    expect(routes.map(r => r.url)).toContain('https://new.example.org');
    expect(routes.map(r => r.url)).not.toContain('https://old.example.org');
  });
});
