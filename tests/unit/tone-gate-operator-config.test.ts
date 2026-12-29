import { describe, it, expect } from 'vitest';
import { resolveToneGateOperatorConfig } from '../../src/core/MessagingToneGate.js';

/**
 * Wiring-integrity tests for the tone-gate operator-config resolver — the
 * single point where config.json reaches the gate's live getter.
 *
 * Regression class (2026-07-24 candidate-body wiring gap): the construction
 * site read `config.messaging?.toneGate` (structurally dead — `messaging` is
 * an ARRAY of adapter configs) and whitelisted only three of the four knobs,
 * so `recordCandidateBody: true` never reached the gate and zero candidate
 * bodies were ever captured despite the feature merging green.
 */
describe('resolveToneGateOperatorConfig', () => {
  it('passes every knob through from the top-level toneGate block (realistic config shape)', () => {
    const config = {
      // messaging is an ARRAY in every real config — the shape that killed the
      // legacy messaging.toneGate read.
      messaging: [{ type: 'telegram', config: { token: 'x' } }],
      toneGate: {
        failClosedOnExhaustion: false,
        failClosedMode: 'tiered' as const,
        toneTierDryRun: true,
        recordCandidateBody: true,
        advisoryMigration: true,
      },
    };
    expect(resolveToneGateOperatorConfig(config)).toEqual({
      failClosedOnExhaustion: false,
      failClosedMode: 'tiered',
      toneTierDryRun: true,
      recordCandidateBody: true,
      advisoryMigration: true,
      // No developmentAgent on this config: the replay capture resolves dark.
      strongCheck: { enabled: false },
      replayInput: { enabled: false },
    });
  });

  it('resolves every knob undefined when the block is absent (gate defaults preserved)', () => {
    const resolved = resolveToneGateOperatorConfig({ messaging: [] });
    expect(resolved.failClosedOnExhaustion).toBeUndefined();
    expect(resolved.failClosedMode).toBeUndefined();
    expect(resolved.toneTierDryRun).toBeUndefined();
    expect(resolved.recordCandidateBody).toBeUndefined();
  });

  it('recordCandidateBody specifically survives the resolver (the knob the old whitelist dropped)', () => {
    const resolved = resolveToneGateOperatorConfig({ toneGate: { recordCandidateBody: true } });
    expect(resolved.recordCandidateBody).toBe(true);
  });

  it('does NOT resurrect the structurally-dead messaging.toneGate location', () => {
    // A hand-authored object-shaped messaging block must stay a dead key:
    // no config ever worked from there, and honoring it now would create a
    // second, conflicting source of truth.
    const resolved = resolveToneGateOperatorConfig({
      messaging: { toneGate: { recordCandidateBody: true, failClosedOnExhaustion: false } },
    } as unknown);
    expect(resolved.recordCandidateBody).toBeUndefined();
    expect(resolved.failClosedOnExhaustion).toBeUndefined();
  });

  it('tolerates null/undefined config without throwing (live getter runs on every review)', () => {
    expect(resolveToneGateOperatorConfig(null)).toEqual({
      failClosedOnExhaustion: undefined,
      failClosedMode: undefined,
      toneTierDryRun: undefined,
      recordCandidateBody: undefined,
      // A config-less install is a FLEET install by definition: the dev-agent
      // gate resolves the migration dark, never undefined-and-therefore-truthy.
      advisoryMigration: false,
      strongCheck: { enabled: false },
      replayInput: { enabled: false },
    });
    expect(resolveToneGateOperatorConfig(undefined)).toEqual({
      failClosedOnExhaustion: undefined,
      failClosedMode: undefined,
      toneTierDryRun: undefined,
      recordCandidateBody: undefined,
      advisoryMigration: false,
      strongCheck: { enabled: false },
      replayInput: { enabled: false },
    });
  });

  describe('replayInput dev-agent gate', () => {
    it('is live on a development agent and dark on the fleet when unset', () => {
      expect(resolveToneGateOperatorConfig({ developmentAgent: true }).replayInput).toEqual({ enabled: true });
      expect(resolveToneGateOperatorConfig({ developmentAgent: false }).replayInput).toEqual({ enabled: false });
      expect(resolveToneGateOperatorConfig({ messaging: [] }).replayInput).toEqual({ enabled: false });
    });

    it('an explicit off is respected and an explicit on cannot enable fleet capture', () => {
      expect(resolveToneGateOperatorConfig({ developmentAgent: true, toneGate: { replayInput: { enabled: false } } }).replayInput)
        .toEqual({ enabled: false });
      expect(resolveToneGateOperatorConfig({ developmentAgent: false, toneGate: { replayInput: { enabled: true } } }).replayInput)
        .toEqual({ enabled: false });
    });
  });

  describe('advisoryMigration dev-agent gate', () => {
    it('resolves LIVE on a development agent when the knob is omitted', () => {
      expect(resolveToneGateOperatorConfig({ developmentAgent: true }).advisoryMigration).toBe(true);
    });

    it('resolves DARK on a fleet agent when the knob is omitted', () => {
      expect(resolveToneGateOperatorConfig({ developmentAgent: false }).advisoryMigration).toBe(false);
      expect(resolveToneGateOperatorConfig({ messaging: [] }).advisoryMigration).toBe(false);
    });

    it('an explicit false is the operator rollback and BEATS the dev-agent gate', () => {
      // The rollback must work on the very agent the gate would otherwise flip
      // live — otherwise a dev agent could not turn the migration back off
      // without a deploy, which is the point of a live-read kill switch.
      const resolved = resolveToneGateOperatorConfig({
        developmentAgent: true,
        toneGate: { advisoryMigration: false },
      });
      expect(resolved.advisoryMigration).toBe(false);
    });

    it('an explicit true is the fleet flip and beats a non-dev agent', () => {
      const resolved = resolveToneGateOperatorConfig({
        developmentAgent: false,
        toneGate: { advisoryMigration: true },
      });
      expect(resolved.advisoryMigration).toBe(true);
    });
  });
});
