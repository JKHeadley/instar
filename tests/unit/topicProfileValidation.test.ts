/**
 * Unit tests — topicProfileValidation (TOPIC-PROFILE-SPEC §10.2 / §11).
 *
 * Closed-enum reject cases (newline, shell metachar, off-enum, >64 chars,
 * cross-framework id) for ALL fields, not only model; the §4 model+modelTier
 * hard refusal; clamped rejected-value audit fields (§10.3 — never verbatim).
 */

import { describe, it, expect } from 'vitest';
import {
  validateProfileFields,
  validateModelId,
  modelTierMutualExclusionError,
  clampRejectedValue,
  billingLaneError,
  PER_TOKEN_LANE_MODEL_IDS,
  THINKING_MODES,
} from '../../src/core/topicProfileValidation.js';
import { KNOWN_MODEL_IDS } from '../../src/core/ModelTierEscalation.js';
import { spawnModelAllowlist } from '../../src/server/routes.js';

describe('validateModelId (§10.2 closed-enum clamp)', () => {
  it('accepts a known claude id', () => {
    expect(validateModelId('claude-opus-4-8', 'claude-code')).toBeNull();
    expect(validateModelId('opus', 'claude-code')).toBeNull();
  });

  it('accepts a known codex id against codex-cli', () => {
    expect(validateModelId('gpt-5.5', 'codex-cli')).toBeNull();
  });

  it('accepts the GA GPT-5.6 family against codex-cli (allowlist mirror)', () => {
    expect(validateModelId('gpt-5.6-sol', 'codex-cli')).toBeNull();
    expect(validateModelId('gpt-5.6-terra', 'codex-cli')).toBeNull();
    expect(validateModelId('gpt-5.6-luna', 'codex-cli')).toBeNull();
  });

  it('accepts the GPT-6 family against codex-cli (allowlist mirror)', () => {
    expect(validateModelId('gpt-6-astra', 'codex-cli')).toBeNull();
  });

  it('accepts the Claude 5 family against claude-code (live-verified)', () => {
    // Verified against `claude --model <id> -p` on claude-code CLI 2.1.263
    // (2026-09-06). These shipped absent purely because the enum lagged a
    // generation — not as a policy exclusion.
    expect(validateModelId('claude-fable-5-1', 'claude-code')).toBeNull();
    expect(validateModelId('claude-opus-5', 'claude-code')).toBeNull();
    expect(validateModelId('claude-opus-5-5', 'claude-code')).toBeNull();
    // CLI 2.1.354, 2026-12-21.
    expect(validateModelId('claude-opus-5-6', 'claude-code')).toBeNull();
    expect(validateModelId('claude-sonnet-5-6', 'claude-code')).toBeNull();
    expect(validateModelId('claude-sonnet-5', 'claude-code')).toBeNull();
  });

  it("accepts the 'fable' CLI tier alias alongside its three siblings", () => {
    // opus/sonnet/haiku were present and fable was not — the same lag one
    // layer down, which made the alias surface silently asymmetric.
    for (const alias of ['fable', 'opus', 'sonnet', 'haiku']) {
      expect(validateModelId(alias, 'claude-code'), `alias ${alias}`).toBeNull();
    }
  });

  it('still fails closed on an unverified claude sibling id', () => {
    // Same discipline as the gpt-6 sibling case below: only live-verified ids
    // are listed, so a plausible-looking typo cannot strand a topic on a model
    // the CLI will reject at launch.
    expect(validateModelId('claude-fable-6', 'claude-code')?.failure).toBe('off-enum');
    expect(validateModelId('claude-opus-6', 'claude-code')?.failure).toBe('off-enum');
  });

  it('the Claude 5 family stays inside the subscription billing lane', () => {
    // §10.2 — membership in the enum proves an id is RECOGNIZED, not that it
    // rides the subscription envelope. These launch via the subscription-authed
    // CLI, so the claude-code deny-set stays empty and must not refuse them.
    for (const id of ['claude-fable-5-1', 'claude-opus-5-6', 'claude-sonnet-5-6', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5']) {
      expect(billingLaneError(id, 'claude-code'), `billing lane ${id}`).toBeNull();
    }
  });

  it('still fails closed on an unverified sibling gpt-6 id', () => {
    // Only LIVE-VERIFIED ids are listed — a plausible-looking sibling that was
    // never observed working must still be refused, so a typo cannot strand a
    // topic on a model the CLI will reject at launch.
    expect(validateModelId('gpt-6-nova', 'codex-cli')?.failure).toBe('off-enum');
  });

  it('the spawn ROUTE accepts every id the pin validator does, for every framework', () => {
    // Reads spawnModelAllowlist — the spawn route's OWN accepted set — NOT the
    // enum. An earlier version of this guard iterated KNOWN_MODEL_IDS and
    // asserted validateModelId, which is tautological (the validator reads that
    // same map) and blind to the route: a negative control that re-split the
    // route to a literal dropping 6 of 9 codex ids left the whole suite green.
    // Asserting through the route's exported list is what makes drift fail HERE.
    // pi-cli is omitted: its enum is CLOSED-EMPTY by design, so both loops
    // would be vacuous. grok-build is included precisely because ROUND-21's
    // original bug was grok-build being enumerated against Claude ids — the
    // framework with history is the one that most needs the guard.
    for (const framework of ['codex-cli', 'claude-code', 'gemini-cli', 'grok-build'] as const) {
      const generic = ['fast', 'balanced', 'capable'];
      const routeIds = spawnModelAllowlist(framework).filter((m) => !generic.includes(m));
      // The route must not accept an id the pin validator refuses — that split
      // is exactly the spawn-accepted / pin-refused bug this closes.
      for (const model of routeIds) {
        expect(validateModelId(model, framework), `${framework} route id ${model}`).toBeNull();
      }
      // …and it must not silently DROP ids the validator accepts, which is the
      // direction a re-introduced literal fails in.
      for (const model of KNOWN_MODEL_IDS[framework]) {
        expect(routeIds, `${framework} pinnable id ${model} missing from the spawn route`).toContain(model);
      }
    }
  });

  it('rejects a newline-bearing id (regex failure class)', () => {
    const err = validateModelId('opus\nrm -rf /', 'claude-code');
    expect(err?.failure).toBe('regex');
  });

  it('rejects a shell-metachar id', () => {
    const err = validateModelId('opus;echo pwned', 'claude-code');
    expect(err?.failure).toBe('regex');
  });

  it('rejects an over-64-char id (length failure class)', () => {
    const err = validateModelId('a'.repeat(65), 'claude-code');
    expect(err?.failure).toBe('length');
  });

  it('rejects an off-enum id with a named reason', () => {
    const err = validateModelId('gpt-7-ultra', 'claude-code');
    expect(err?.failure).toBe('off-enum');
    expect(err?.reason).toContain('not a known');
  });

  it('rejects a cross-framework id (claude id against codex)', () => {
    const err = validateModelId('claude-opus-4-8', 'codex-cli');
    expect(err?.failure).toBe('off-enum');
  });

  it('refuses ALL pi ids (closed-empty enumeration)', () => {
    const err = validateModelId('gpt-5.5', 'pi-cli');
    expect(err?.failure).toBe('cross-framework-id');
  });
});

describe('validateProfileFields — every field clamped (§10.2)', () => {
  it('accepts a fully-valid patch', () => {
    const result = validateProfileFields(
      { framework: 'codex-cli', thinkingMode: 'high', escalationOverride: 'inherit' },
      'claude-code',
    );
    expect(result.ok).toBe(true);
  });

  it('accepts a Fable 5.1 pin arriving on a topic currently resolved to codex-cli', () => {
    // The exact production refusal (topic 36966, 2026-09-06): the operator
    // pinned framework+model together while the topic still resolved to
    // codex-cli. The model must validate against the PATCH's framework, not
    // the topic's current one, and 'claude-fable-5-1' must be known.
    const result = validateProfileFields(
      { framework: 'claude-code', model: 'claude-fable-5-1' },
      'codex-cli',
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.patch.framework).toBe('claude-code');
      expect(result.patch.model).toBe('claude-fable-5-1');
    }
  });

  it('rejects an off-enum framework', () => {
    const result = validateProfileFields({ framework: 'cursor-cli' }, 'claude-code');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.field).toBe('framework');
  });

  it('rejects an off-enum thinkingMode (it becomes a launch arg — injection surface)', () => {
    const result = validateProfileFields({ thinkingMode: 'xhigh; rm -rf /' }, 'claude-code');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.field).toBe('thinkingMode');
      expect(result.error.failure).toBe('off-enum');
      // §10.3 — the rejected value is never stored verbatim.
      expect(result.error.rejectedPrefix).not.toContain(';');
    }
  });

  it('rejects an off-enum escalationOverride', () => {
    const result = validateProfileFields({ escalationOverride: 'always' }, 'claude-code');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.field).toBe('escalationOverride');
  });

  it('rejects an off-enum modelTier', () => {
    const result = validateProfileFields({ modelTier: 'ultra' }, 'claude-code');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.field).toBe('modelTier');
  });

  it('validates the model against the PATCH framework when both are set', () => {
    const ok = validateProfileFields({ framework: 'codex-cli', model: 'gpt-5.5' }, 'claude-code');
    expect(ok.ok).toBe(true);
    const bad = validateProfileFields({ framework: 'codex-cli', model: 'claude-opus-4-8' }, 'claude-code');
    expect(bad.ok).toBe(false);
  });

  it('validates the model against the effective framework when the patch sets none', () => {
    const result = validateProfileFields({ model: 'gpt-5.5' }, 'claude-code');
    expect(result.ok).toBe(false);
  });

  it('null fields are CLEAR requests and always valid', () => {
    const result = validateProfileFields(
      { framework: null, model: null, modelTier: null, thinkingMode: null, escalationOverride: null },
      'claude-code',
    );
    expect(result.ok).toBe(true);
  });

  it('accepts persistent thinking only on Codex with the concrete Astra model', () => {
    const patch = { thinkingMode: 'persistent' };
    expect(validateProfileFields({ ...patch, model: 'gpt-6.3-astra' }, 'codex-cli')).toMatchObject({ ok: true, patch });
    for (const model of [undefined, null, 'gpt-6-luna', 'gpt-6.2-astra', 'gpt-6.3-astra-preview']) {
      expect(validateProfileFields({ ...patch, model }, 'codex-cli')).toMatchObject({
        ok: false, error: { field: 'thinkingMode', reason: expect.stringContaining('Codex with GPT-6.3 Astra') },
      });
    }
    expect(validateProfileFields({ effort: 'persistent' }, 'claude-code').ok).toBe(false);
  });

  it('covers every thinking mode in the closed enum', () => {
    for (const mode of THINKING_MODES) {
      expect(validateProfileFields({ thinkingMode: mode }, 'claude-code').ok).toBe(String(mode) !== 'persistent');
      expect(validateProfileFields({ model: 'gpt-6.3-astra', thinkingMode: mode }, 'codex-cli').ok).toBe(true);
    }
  });
});

describe('billing lane (§10.2 — a pin can never introduce a per-token path)', () => {
  it('subscription-lane ids pass (both sides: the allow side of the boundary)', () => {
    expect(billingLaneError('claude-opus-4-8', 'claude-code')).toBeNull();
    expect(billingLaneError('gpt-5.5', 'codex-cli')).toBeNull();
  });

  it('refuses a per-token-lane id with the named failure class (injected deny set)', () => {
    const err = billingLaneError('claude-opus-4-8', 'claude-code', ['claude-opus-4-8']);
    expect(err?.failure).toBe('per-token-lane');
    expect(err?.field).toBe('model');
    expect(err?.reason).toContain('per-token');
    expect(err?.reason).toContain('subscription');
  });

  it('the shipped deny sets are empty AND every known id rides the subscription envelope', () => {
    // The seam is honest: today every closed-enum member is subscription-lane.
    // The moment a per-token id joins a known-ids enum, it must be classified
    // in PER_TOKEN_LANE_MODEL_IDS — this test pins the current truth so that
    // change is a deliberate, reviewed edit (the refusal then wins).
    for (const [framework, known] of Object.entries(KNOWN_MODEL_IDS)) {
      const deny = PER_TOKEN_LANE_MODEL_IDS[framework as keyof typeof PER_TOKEN_LANE_MODEL_IDS] ?? [];
      for (const id of known) {
        expect(deny.includes(id)).toBe(false);
      }
    }
  });

  it('validateModelId runs the billing-lane arm after the enum check', () => {
    // The default tables are empty, so the wired arm passes — assert the wire
    // exists by checking a valid id still validates null (no throw), and the
    // injectable predicate refuses. (validateModelId uses the shipped table;
    // the refusal side is covered through billingLaneError directly.)
    expect(validateModelId('claude-fable-5', 'claude-code')).toBeNull();
    expect(billingLaneError('claude-fable-5', 'claude-code', ['claude-fable-5'])?.failure).toBe('per-token-lane');
  });
});

describe('modelTierMutualExclusionError (§4 hard refusal)', () => {
  it('refuses model+modelTier both set', () => {
    const err = modelTierMutualExclusionError({ model: 'opus', modelTier: 'default' });
    expect(err?.failure).toBe('model-and-tier-both-set');
    expect(err?.reason).toContain('pick one');
  });

  it('allows either alone or neither', () => {
    expect(modelTierMutualExclusionError({ model: 'opus', modelTier: null })).toBeNull();
    expect(modelTierMutualExclusionError({ model: null, modelTier: 'escalated' })).toBeNull();
    expect(modelTierMutualExclusionError({})).toBeNull();
  });
});

describe('clampRejectedValue (§10.3 stored-prompt-injection guard)', () => {
  it('clamps charset and truncates to 32 chars, recording the true length', () => {
    const raw = '<script>alert(1)</script>' + 'x'.repeat(100);
    const { prefix, length } = clampRejectedValue(raw);
    expect(prefix.length).toBeLessThanOrEqual(32);
    expect(prefix).not.toContain('<');
    expect(length).toBe(raw.length);
  });
});
