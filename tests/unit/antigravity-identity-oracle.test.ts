/**
 * The composite identity oracle speaks for an Antigravity (`agy`) slot (antigravity
 * parity, Helper 4). The slot is recognised by its login file's EXISTENCE only — the
 * token is never read (Google terms clause 6) — and its identity comes from agy's own
 * run log via the injected probe. Both sides of each boundary: an agy slot resolves,
 * a signed-out agy slot is unavailable (never handed to Anthropic), and a non-agy slot
 * never runs the agy probe.
 */
import { describe, it, expect } from 'vitest';
import { CompositeCredentialIdentityOracle } from '../../src/core/CompositeCredentialIdentityOracle.js';
import type { IdentityOracleResult } from '../../src/core/CredentialLocationLedger.js';
import type { CodexSlotIdentity } from '../../src/providers/adapters/openai-codex/codexSlotIdentity.js';

const noCodex: CodexSlotIdentity = { email: null, accountId: null, planType: null, unavailable: true, reason: 'auth-file-missing' };

function make(opts: { agySlot: boolean; agyEmail: string | null; anthropicCalls?: string[]; probeCalls?: string[]; probeThrows?: boolean }) {
  return new CompositeCredentialIdentityOracle({
    anthropic: {
      async resolveSlotTenant(slot: string): Promise<IdentityOracleResult> {
        opts.anthropicCalls?.push(slot);
        return { email: 'anthropic@example.com' };
      },
    },
    readCodex: () => noCodex,
    isAgySlot: () => opts.agySlot,
    probeAgy: async (home) => {
      opts.probeCalls?.push(home);
      if (opts.probeThrows) throw new Error('boom');
      return { email: opts.agyEmail, authMethod: opts.agyEmail ? 'consumer' : null };
    },
  });
}

describe('CompositeCredentialIdentityOracle — antigravity slots', () => {
  it('resolves an agy slot from agy\'s own identity probe and never asks Anthropic', async () => {
    const anthropicCalls: string[] = [];
    const probeCalls: string[] = [];
    const r = await make({ agySlot: true, agyEmail: 'owner@example.com', anthropicCalls, probeCalls }).resolveSlotTenant('/slots/agy');
    expect(r).toEqual({ email: 'owner@example.com' });
    expect(probeCalls).toEqual(['/slots/agy']);
    expect(anthropicCalls).toEqual([]);
  });

  it('a signed-out agy slot is unavailable, not passed to the Anthropic oracle', async () => {
    const anthropicCalls: string[] = [];
    const r = await make({ agySlot: true, agyEmail: null, anthropicCalls }).resolveSlotTenant('/slots/agy');
    expect(r.unavailable).toBe(true);
    expect(r.reason).toBe('antigravity-not-signed-in');
    expect(anthropicCalls).toEqual([]);
  });

  it('a failing probe is unavailable, never a pass', async () => {
    const r = await make({ agySlot: true, agyEmail: 'x@example.com', probeThrows: true }).resolveSlotTenant('/slots/agy');
    expect(r).toEqual({ unavailable: true, reason: 'antigravity-identity-probe-failed' });
  });

  it('CONTROL: a non-agy slot never runs the agy probe and still reaches Anthropic', async () => {
    const probeCalls: string[] = [];
    const anthropicCalls: string[] = [];
    const r = await make({ agySlot: false, agyEmail: 'owner@example.com', probeCalls, anthropicCalls }).resolveSlotTenant('/slots/claude');
    expect(r.email).toBe('anthropic@example.com');
    expect(probeCalls).toEqual([]);
    expect(anthropicCalls).toEqual(['/slots/claude']);
  });
});
