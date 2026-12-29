// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
/**
 * quotaBrakes: a nearly full Claude account stops the parts that run on Claude, not the ones on another engine.
 * Real tracker over a real quota file and the real router; only the engines' answers are invented.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { quotaBrakes } from '../../src/monitoring/quotaBrake.js';
import { QuotaTracker } from '../../src/monitoring/QuotaTracker.js';
import { IntelligenceRouter } from '../../src/core/IntelligenceRouter.js';
import type { IntelligenceProvider } from '../../src/core/types.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

const PARTS = ['TopicIntentExtractor', 'Usher', 'server:correction-learning'];

describe('quotaBrakes', () => {
  const dirs: string[] = [];
  afterEach(() => { for (const d of dirs.splice(0)) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/quota-brake.test.ts' }); });

  function tracker(usagePercent: number, source?: string): QuotaTracker {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quota-brake-')); dirs.push(dir);
    const quotaFile = path.join(dir, 'quota-state.json');
    fs.writeFileSync(quotaFile, JSON.stringify({ usagePercent, ...(source ? { source } : {}), lastUpdated: new Date().toISOString() }));
    return new QuotaTracker({ quotaFile, thresholds: { normal: 50, elevated: 60, critical: 80, shutdown: 95 } });
  }
  function router(cfg: () => object, failing: string[] = []) {
    const served: string[] = [];
    const engine = (name: string): IntelligenceProvider => ({ evaluate: async () => { served.push(name); if (failing.includes(name)) throw new Error('engine down'); return '{}'; } });
    const r = new IntelligenceRouter({
      defaultProvider: engine('claude-code'), defaultFramework: 'claude-code', resolveConfig: () => cfg() as never,
      buildProvider: (fw) => (fw === 'gemini-cli' ? null : engine(fw)), nonGatingFailureSwap: { enabled: true },
    });
    return { r, served };
  }

  it('a full Claude account does not stop a part on another engine, and that part really runs there', async () => {
    const { r, served } = router(() => ({ default: 'codex-cli' }));
    for (const part of PARTS) {
      for (const used of [85, 97]) expect(quotaBrakes(tracker(used, 'anthropic-oauth'), r, part), part).toBe(false);
      await r.evaluate('p', { attribution: { component: part } });
    }
    expect(served).toEqual(['codex-cli', 'codex-cli', 'codex-cli']);
  });

  it('a part that runs on Claude, or may reach it through another program, stops as before', () => {
    for (const engine of ['claude-code', 'pi-cli']) {
      const { r } = router(() => ({ default: engine }));
      for (const used of [85, 97]) expect(quotaBrakes(tracker(used, 'anthropic-oauth'), r, 'TopicIntentExtractor'), engine).toBe(true);
      expect(quotaBrakes(tracker(70, 'anthropic-oauth'), r, 'TopicIntentExtractor'), engine).toBe(false);
    }
  });

  it('an engine that cannot be named, or a reading not known to be from Claude, stops as before', () => {
    const { r: missing } = router(() => ({ default: 'gemini-cli' }));
    const { r: codex } = router(() => ({ default: 'codex-cli' }));
    expect(quotaBrakes(tracker(97, 'anthropic-oauth'), missing, 'Usher')).toBe(true);
    expect(quotaBrakes(tracker(97, 'anthropic-oauth'), { evaluate: async () => '' }, 'Usher')).toBe(true);
    expect(quotaBrakes(tracker(97, 'anthropic-oauth'), null, 'Usher')).toBe(true);
    expect(quotaBrakes(tracker(97), codex, 'Usher')).toBe(true);
    expect(quotaBrakes(tracker(97, 'codex-rollout'), codex, 'Usher')).toBe(true);
    expect(quotaBrakes(undefined, codex, 'Usher')).toBe(false);
  });

  it('the engine is asked anew at each look', () => {
    let engine = 'codex-cli';
    const { r } = router(() => ({ overrides: { TopicIntentExtractor: engine } }));
    const t = tracker(97, 'anthropic-oauth');
    expect(quotaBrakes(t, r, 'TopicIntentExtractor')).toBe(false);
    engine = 'claude-code';
    expect(quotaBrakes(t, r, 'TopicIntentExtractor')).toBe(true);
  });

  it('when the other engine fails, the call ends there and does not move to the full Claude account', async () => {
    const { r, served } = router(() => ({ default: 'codex-cli', failureSwap: ['claude-code'] }), ['codex-cli']);
    for (const part of PARTS) await expect(r.evaluate('p', { attribution: { component: part } })).rejects.toThrow('engine down');
    expect(served).toEqual(['codex-cli', 'codex-cli', 'codex-cli']);
  });
});
