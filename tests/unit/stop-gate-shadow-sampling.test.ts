import { describe, expect, it } from 'vitest';
import { decideShadowSampling } from '../../src/server/stopGateShadowSampling.js';

describe('S1325 shadow sampling', () => {
  it('always judges a live named unattended run without drawing', () => {
    let draws = 0;
    expect(decideShadowSampling({ deferred: true, alwaysJudge: true, draw: () => { draws++; return false; } }))
      .toEqual({ judge: true, chance: 'always' });
    expect(draws).toBe(0);
  });

  it('uses the injected draw for an autonomous turn without a live goal', () => {
    expect(decideShadowSampling({ deferred: true, alwaysJudge: false, draw: () => false }))
      .toEqual({ judge: false, chance: '1-in-50' });
    expect(decideShadowSampling({ deferred: true, alwaysJudge: false, draw: () => true }))
      .toEqual({ judge: true, chance: '1-in-50' });
  });

  it('does not alter enforce mode', () => {
    expect(decideShadowSampling({ deferred: false, alwaysJudge: false, draw: () => false }))
      .toEqual({ judge: true, chance: null });
  });

  it('makes one decision that callers can share', () => {
    let draws = 0;
    const result = decideShadowSampling({ deferred: true, alwaysJudge: false, draw: () => { draws++; return true; } });
    expect(result.judge).toBe(true);
    expect(draws).toBe(1);
  });
});
