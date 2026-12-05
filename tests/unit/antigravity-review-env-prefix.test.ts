/**
 * Fresh-reviewer nit (helper C): the review allowlist drops every name prefix that could
 * match an INSTAR* variable — narrower ('INSTAR_X') and broader ('I', 'INS') alike — while
 * the work allowlist keeps the INSTAR_ session variables (Claude/Codex parity).
 */
import { describe, it, expect, vi } from 'vitest';

vi.mock('../../src/providers/adapters/antigravity-cli/policy.js', async (orig) => ({
  ...(await orig<typeof import('../../src/providers/adapters/antigravity-cli/policy.js')>()),
  AGY_ENV_ALLOWED_PREFIXES: Object.freeze(['LC_', 'INSTAR_', 'INSTAR_X', 'INSTARX', 'INS', 'I', 'XDG_']),
}));

const { agyEnvAllowlist, agyEnvNameAllowed, filterAgyEnv } = await import('../../src/providers/adapters/antigravity-cli/transport/agyEnvIsolation.js');

describe('agyEnvAllowlist review prefix filter', () => {
  it('review: no prefix that overlaps INSTAR survives; unrelated prefixes do', () => {
    const r = agyEnvAllowlist('review');
    expect(r.prefixes).toEqual(['LC_', 'XDG_']);
    for (const n of ['INSTAR_AUTH_TOKEN', 'INSTAR_X', 'INSTAR_XYZ', 'INSTARX_1']) expect(agyEnvNameAllowed(n, r)).toBe(false);
    expect(agyEnvNameAllowed('LC_ALL', r)).toBe(true);
    expect(agyEnvNameAllowed('XDG_CONFIG_HOME', r)).toBe(true);
    expect(Object.keys(filterAgyEnv({ INSTAR_AUTH_TOKEN: 's', INSTAR_XYZ: 's', LC_ALL: 'C', PATH: '/bin' }, r)).sort()).toEqual(['LC_ALL', 'PATH']);
  });

  it('work: every listed prefix is kept, so INSTAR_ session variables pass', () => {
    const w = agyEnvAllowlist('work');
    expect(w.prefixes).toEqual(['LC_', 'INSTAR_', 'INSTAR_X', 'INSTARX', 'INS', 'I', 'XDG_']);
    expect(agyEnvNameAllowed('INSTAR_AUTH_TOKEN', w)).toBe(true);
  });
});
