/**
 * D18 — the setup engine census: installed AND signed in, one shared rule.
 */
import { describe, it, expect, vi } from 'vitest';
import { takeEngineCensus, type EngineCensusDeps } from '../../src/commands/setup-wizard/engineCensus.js';
import { antigravityOnlyFromCensus } from '../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js';

function deps(over: { installed?: Partial<Record<'claude' | 'codex' | 'gemini' | 'pi' | 'grok' | 'agy', boolean>>; signed?: Partial<EngineCensusDeps['signedIn']> } = {}): EngineCensusDeps {
  const inst = { claude: false, codex: false, gemini: false, pi: false, grok: false, agy: true, ...over.installed };
  const at = (k: keyof typeof inst) => () => (inst[k] ? `/bin/${k}` : null);
  return {
    detect: { claude: at('claude'), codex: at('codex'), gemini: at('gemini'), pi: at('pi'), grok: at('grok'), agy: at('agy') },
    signedIn: {
      claude: async () => 'signed-in', codex: async () => 'signed-in', gemini: () => true, pi: () => true, grok: () => true,
      ...over.signed,
    },
  };
}

describe('takeEngineCensus', () => {
  it('agy alone → Antigravity-only', async () => {
    expect(antigravityOnlyFromCensus(await takeEngineCensus(deps()))).toBe(true);
  });

  it('a signed-out Claude left installed does not count; a signed-in one does', async () => {
    expect(antigravityOnlyFromCensus(await takeEngineCensus(deps({ installed: { claude: true }, signed: { claude: async () => 'signed-out' } })))).toBe(true);
    expect(antigravityOnlyFromCensus(await takeEngineCensus(deps({ installed: { claude: true } })))).toBe(false);
  });

  it('an unreadable sign-in counts as signed in (unknown, never passed over)', async () => {
    const c = await takeEngineCensus(deps({ installed: { codex: true }, signed: { codex: async () => { throw new Error('boom'); } } }));
    expect(c['codex-cli']).toEqual({ installed: true, signedIn: 'unknown' });
    expect(antigravityOnlyFromCensus(c)).toBe(false);
    const g = await takeEngineCensus(deps({ installed: { gemini: true }, signed: { gemini: () => { throw new Error('x'); } } }));
    expect(g['gemini-cli']).toEqual({ installed: true, signedIn: 'unknown' });
  });

  it('pi signed in ends Antigravity-only; pi signed out does not', async () => {
    expect(antigravityOnlyFromCensus(await takeEngineCensus(deps({ installed: { pi: true } })))).toBe(false);
    expect(antigravityOnlyFromCensus(await takeEngineCensus(deps({ installed: { pi: true }, signed: { pi: () => false } })))).toBe(true);
  });

  it('sign-in is only checked for installed engines; agy is never opened', async () => {
    const claude = vi.fn(async () => 'signed-in' as const);
    const c = await takeEngineCensus(deps({ signed: { claude } }));
    expect(claude).not.toHaveBeenCalled();
    expect(c['antigravity-cli']).toEqual({ installed: true, signedIn: 'unknown' });
  });

  it('no agy installed → never Antigravity-only', async () => {
    expect(antigravityOnlyFromCensus(await takeEngineCensus(deps({ installed: { agy: false } })))).toBe(false);
  });
});
