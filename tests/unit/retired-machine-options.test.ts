import { describe, expect, it } from 'vitest';
import { DEV_GATED_FEATURES } from '../../src/core/devGatedFeatures.js';
import { COHERENCE_CRITICAL_FLAGS } from '../../src/core/machineCoherenceManifest.js';
import { computeOwnLastingEndpoints } from '../../src/core/MeshUrlAdvertiser.js';

describe('older machine settings during an upgrade', () => {
  it('neither activates nor requires agreement on dormant switches', () => {
    const paths = [...DEV_GATED_FEATURES, ...COHERENCE_CRITICAL_FLAGS].map(row => row.configPath);
    for (const suffix of ['deferRoleRestartOnSelfLapse', 'seamlessness.ws43JournalLease']) {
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
