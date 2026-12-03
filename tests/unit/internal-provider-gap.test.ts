/**
 * internalProviderGap — an Antigravity-only agent's quick-decision path
 * (Justin 2026-12-01 21:02 / 21:04 / 21:05). Both sides of every boundary:
 * a door exists → it is used, no notice; no door → one internal record and
 * ONE next step (Jev first), never a route list in front of the owner.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  NON_INTERNAL_FRAMEWORKS,
  frameworkServesInternalCalls,
  internalFallbackCandidates,
  widenedFallbackLoginPresent,
  chooseInternalProviderNextStep,
  buildInternalProviderGapNotice,
  recordInternalIntelligenceState,
  getInternalIntelligenceState,
  _resetInternalIntelligenceState,
  INTERNAL_PROVIDER_GAP_FEATURE,
} from '../../src/core/internalProviderGap.js';
import type { IntelligenceFramework } from '../../src/core/intelligenceProviderFactory.js';
import { AGY_ONLY_ASK_APPROVE } from '../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js';

const AGY = 'antigravity-cli';
const SUPPORTED = ['claude-code', 'codex-cli', 'gemini-cli', 'pi-cli', 'grok-build', AGY] as unknown as IntelligenceFramework[];
const PREFERENCE = ['codex-cli', 'pi-cli', 'gemini-cli', 'claude-code'] as IntelligenceFramework[];

describe('frameworkServesInternalCalls', () => {
  it('antigravity-cli and grok-build never serve internal calls', () => {
    expect(NON_INTERNAL_FRAMEWORKS.has(AGY)).toBe(true);
    expect(frameworkServesInternalCalls(AGY)).toBe(false);
    expect(frameworkServesInternalCalls('grok-build')).toBe(false);
  });
  it('claude, codex, gemini and pi do', () => {
    for (const f of ['claude-code', 'codex-cli', 'gemini-cli', 'pi-cli']) expect(frameworkServesInternalCalls(f)).toBe(true);
  });
});

describe('internalFallbackCandidates', () => {
  it('an agy-only agent widens to every other door in preference order', () => {
    const c = internalFallbackCandidates({ framework: AGY, enabledFrameworks: [AGY], supported: SUPPORTED, preference: PREFERENCE, claudeForbidden: false });
    expect(c.map((x) => x.framework)).toEqual(['codex-cli', 'pi-cli', 'gemini-cli']);
    expect(c.every((x) => x.widened)).toBe(true);
  });
  it('never offers agy itself, and drops Claude while Claude is forbidden', () => {
    const c = internalFallbackCandidates({ framework: AGY, enabledFrameworks: [AGY], supported: SUPPORTED, preference: PREFERENCE, claudeForbidden: true });
    expect(c.map((x) => x.framework)).not.toContain('claude-code');
    expect(c.map((x) => x.framework)).not.toContain(AGY);
  });
  it('Claude is never a widened door, even when not forbidden; an ENABLED Claude is still used', () => {
    const widened = internalFallbackCandidates({ framework: AGY, enabledFrameworks: [AGY], supported: SUPPORTED, preference: PREFERENCE, claudeForbidden: false });
    expect(widened.map((x) => x.framework)).not.toContain('claude-code');
    const enabled = internalFallbackCandidates({ framework: AGY, enabledFrameworks: [AGY, 'claude-code'], supported: SUPPORTED, preference: PREFERENCE, claudeForbidden: false });
    expect(enabled[0]).toEqual({ framework: 'claude-code', widened: false });
  });
  it('the agent-facing route list never offers Claude', () => {
    recordInternalIntelligenceState({ framework: AGY, available: false, source: 'none' });
    expect(getInternalIntelligenceState()!.gap!.routes.map((r) => r.servesThrough)).not.toContain('claude-code');
  });
  it('enabled doors come first and are not marked widened', () => {
    const c = internalFallbackCandidates({ framework: AGY, enabledFrameworks: [AGY, 'pi-cli'], supported: SUPPORTED, preference: PREFERENCE, claudeForbidden: false });
    expect(c[0]).toEqual({ framework: 'pi-cli', widened: false });
    expect(c.filter((x) => x.framework === 'pi-cli')).toHaveLength(1);
  });
  it('a framework that serves internal calls does NOT widen past enabledFrameworks (unchanged behaviour)', () => {
    const c = internalFallbackCandidates({ framework: 'codex-cli', enabledFrameworks: ['codex-cli', AGY, 'grok-build'], supported: SUPPORTED, preference: PREFERENCE, claudeForbidden: true });
    expect(c).toEqual([]);
  });
});

describe('widenedFallbackLoginPresent', () => {
  it('codex counts only with an auth file', () => {
    expect(widenedFallbackLoginPresent('codex-cli', { env: {}, homedir: '/h', exists: (p) => p === '/h/.codex/auth.json' })).toBe(true);
    expect(widenedFallbackLoginPresent('codex-cli', { env: {}, homedir: '/h', exists: () => false })).toBe(false);
    expect(widenedFallbackLoginPresent('codex-cli', { env: { CODEX_HOME: '/c' }, homedir: '/h', exists: (p) => p === '/c/auth.json' })).toBe(true);
  });
  it('an unreadable location is not signed in', () => {
    expect(widenedFallbackLoginPresent('codex-cli', { env: {}, homedir: '/h', exists: () => { throw new Error('EACCES'); } })).toBe(false);
  });
  it('other frameworks defer to their own build/login checks', () => {
    expect(widenedFallbackLoginPresent('pi-cli', { exists: () => false })).toBe(true);
  });
});

describe('chooseInternalProviderNextStep (delegates to the adapter planner)', () => {
  it('nothing held: ONE ask for a full partner, one sentence, one tap', () => {
    const n = chooseInternalProviderNextStep({ jevKeyPresent: false });
    expect(n.kind).toBe('ask-once');
    if (n.kind !== 'ask-once') return;
    expect(n.ownerSentence).toBe(AGY_ONLY_ASK_APPROVE); // D76: the agent makes the profile first; same one tap
    expect(n.tap).toBe('approve');
    expect(n.ownerSentence).not.toMatch(/OpenRouter|Codex|Claude|\bpi\b/);
  });
  it('with the owner\'s Google profile the ask is the one-tap Approve', () => {
    const n = chooseInternalProviderNextStep({ googleBrowserProfile: true });
    expect(n.kind === 'ask-once' && n.ownerSentence).toBe(AGY_ONLY_ASK_APPROVE);
  });
  it('D49: Jev is not a route — a Jev key alone still leaves the one ask', () => {
    expect(chooseInternalProviderNextStep({ jevKeyPresent: true }).kind).toBe('ask-once');
  });
  it('D49: a held engine is used silently and Jev never appears in the order', () => {
    const n = chooseInternalProviderNextStep({ jevKeyPresent: true, frameworks: ['codex-cli'] });
    expect(n).toEqual({ kind: 'use-silently', routes: ['codex'] });
  });
  it('D49: Codex and the free key both held → Codex first, the key second', () => {
    expect(chooseInternalProviderNextStep({ frameworks: ['codex-cli'], geminiInternalKeyPresent: true })).toEqual({ kind: 'use-silently', routes: ['codex', 'gemini-api-key'] });
  });
});

describe('buildInternalProviderGapNotice', () => {
  it('agy: internal-only record (never a route list pushed to the owner)', () => {
    const n = buildInternalProviderGapNotice(AGY, { jevKeyPresent: false });
    expect(n.feature).toBe(INTERNAL_PROVIDER_GAP_FEATURE);
    expect(n.internalOnly).toBe(true);
    expect(n.reason).toMatch(/Google terms/);
    expect(n.impact).toMatch(/route gemini-api-key/);
    expect(n.impact).not.toMatch(/OpenRouter/);
  });
  it('other engines keep the historical owner-facing degradation', () => {
    const n = buildInternalProviderGapNotice('claude-code');
    expect(n.internalOnly).toBeUndefined();
    expect(n.reason).toMatch(/Claude CLI not available/);
  });
});

describe('recordInternalIntelligenceState (the /capabilities block)', () => {
  beforeEach(() => _resetInternalIntelligenceState());

  it('null before boot resolution', () => {
    expect(getInternalIntelligenceState()).toBeNull();
  });
  it('a fallback door serving: available, servedBy, no gap, no next step', () => {
    recordInternalIntelligenceState({ framework: AGY, available: true, source: 'codex-cli (fallback)', servedBy: 'codex-cli', jevKeyPresent: true });
    const s = getInternalIntelligenceState()!;
    expect(s).toMatchObject({ available: true, servedBy: 'codex-cli', frameworkServesInternalCalls: false, jevKeyPresent: true });
    expect(s.gap).toBeUndefined();
    expect(s.nextStep).toBeUndefined();
  });
  it('no door on agy: gap routes (engines first, the free key last, no Jev) + ONE next step', () => {
    recordInternalIntelligenceState({ framework: AGY, available: false, source: 'none', jevKeyPresent: false });
    const s = getInternalIntelligenceState()!;
    expect(s.available).toBe(false);
    expect(s.gap!.routes[0].id).toBe('codex');
    expect(s.gap!.routes.map((r) => r.id)).not.toContain('jev');
    expect(s.nextStep!.kind).toBe('ask-once');
  });
  it('no door on claude-code: gap listed for agents, but no agy next step', () => {
    recordInternalIntelligenceState({ framework: 'claude-code', available: false, source: 'none' });
    expect(getInternalIntelligenceState()!.nextStep).toBeUndefined();
  });
});

describe('wiring', () => {
  beforeEach(() => _resetInternalIntelligenceState());

  it('/capabilities carries the recorded state under internalIntelligence', async () => {
    const { CAPABILITY_INDEX } = await import('../../src/server/CapabilityIndex.js');
    const entry = CAPABILITY_INDEX.find((e) => e.key === 'internalIntelligence')!;
    expect(entry).toBeTruthy();
    expect(entry.build({} as never)).toEqual({ available: null, source: 'not resolved yet' });
    recordInternalIntelligenceState({ framework: AGY, available: false, source: 'none', jevKeyPresent: false });
    expect(entry.build({} as never)).toMatchObject({ available: false, nextStep: { kind: 'ask-once' } });
  });

  it('server.ts records the state, widens the fallback, and reports the gap through the reporter', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const src = fs.readFileSync(path.join(process.cwd(), 'src/commands/server.ts'), 'utf8')
      + fs.readFileSync(path.join(process.cwd(), 'src/commands/antigravityWiring.ts'), 'utf8');
    expect(src).toContain('internalFallbackCandidates({');
    expect(src).toContain('recordInternalIntelligenceState({');
    expect(src).toContain('buildInternalProviderGapNotice(resolvedFramework, { jevKeyPresent: internalJevKeyPresent })');
    expect(src).toContain("get('typesafe_api_key')");
  });
});

describe('internal Gemini key in the gap detector', () => {
  it('a held internal Gemini key counts as a route (use silently, no owner ask)', () => {
    const n = chooseInternalProviderNextStep({ geminiInternalKeyPresent: true });
    expect(n.kind).toBe('use-silently');
  });
  it('without it (and nothing else), one ask for that key', () => {
    const n = chooseInternalProviderNextStep({ geminiInternalKeyPresent: false });
    expect(n.kind === 'ask-once' && n.route).toBe('gemini-api-key');
  });
});
