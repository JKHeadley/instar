import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  AGY_ONLY_INTERNAL_ROUTES,
  AGY_ONLY_ASK_APPROVE,
  AGY_ONLY_SETUP_LINE,
  isAntigravityOnly,
  planAgyOnlyInternalSource,
  AGY_ONLY_PAID_TIER_CAPABILITY_NOTE,
  usableEngines,
  antigravityOnlyFromCensus,
  agyOnlyInternalModelPin,
  isAnthropicModelPattern,
  AGY_ONLY_OPENROUTER_INTERNAL_MODEL,
  AI_STUDIO_API_KEY_URL,
  type HeldRoutes,
} from '../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js';

const none: HeldRoutes = { jevKey: false, geminiKey: false, openRouterKey: false, frameworks: ['antigravity-cli'], googleBrowserProfile: false };

describe('Antigravity-only agents (spec §5.4)', () => {
  it('detects an agent whose only engine is Antigravity', () => {
    expect(isAntigravityOnly(['antigravity-cli'])).toBe(true);
    expect(isAntigravityOnly(['antigravity-cli', 'grok-build'])).toBe(true);
  });

  it('is not Antigravity-only when any internal-capable engine is present, or without Antigravity', () => {
    for (const other of ['claude-code', 'codex-cli', 'gemini-cli', 'pi-cli']) {
      expect(isAntigravityOnly(['antigravity-cli', other])).toBe(false);
    }
    expect(isAntigravityOnly([])).toBe(false);
    expect(isAntigravityOnly(['claude-code'])).toBe(false);
  });

  it('D49: one route order — held non-Claude engines, then the free Gemini key; never Jev, never Claude', () => {
    expect(AGY_ONLY_INTERNAL_ROUTES.map((r) => r.id)).toEqual(['codex', 'pi', 'openrouter', 'gemini-cli', 'gemini-api-key']);
    for (const r of AGY_ONLY_INTERNAL_ROUTES) {
      expect(['gemini-api-internal', 'pi-cli', 'codex-cli', 'gemini-cli']).toContain(r.servesThrough);
    }
  });

  it('the free Gemini key is served by the internal Gemini API provider, not the pay-per-use lane', () => {
    const g = AGY_ONLY_INTERNAL_ROUTES.find((r) => r.id === 'gemini-api-key')!;
    expect(g.servesThrough).toBe('gemini-api-internal');
    expect(g.agentNote).toMatch(/gemini_api_key_internal/);
    expect(g.agentNote).toMatch(/Free tier/);
  });

  it('D49: Codex and the free key both held → Codex serves (first), silently', () => {
    expect(planAgyOnlyInternalSource({ ...none, geminiKey: true, frameworks: ['antigravity-cli', 'codex-cli'] })).toEqual({ kind: 'use-silently', routes: ['codex', 'gemini-api-key'] });
  });

  it('D49: the free key alone is used silently; a Jev key alone is not a route (one ask)', () => {
    expect(planAgyOnlyInternalSource({ ...none, geminiKey: true })).toEqual({ kind: 'use-silently', routes: ['gemini-api-key'] });
    expect(planAgyOnlyInternalSource({ ...none, jevKey: true, googleBrowserProfile: true }).kind).toBe('ask-once');
  });

  it('an installed Codex engine counts as held; an installed Claude never does', () => {
    expect(planAgyOnlyInternalSource({ ...none, frameworks: ['antigravity-cli', 'codex-cli'] }).kind).toBe('use-silently');
    expect(planAgyOnlyInternalSource({ ...none, frameworks: ['antigravity-cli', 'claude-code'] }).kind).toBe('ask-once');
  });

  it('pi counts only with a non-Anthropic model (D20); Gemini CLI counts when held', () => {
    expect(planAgyOnlyInternalSource({ ...none, frameworks: ['antigravity-cli', 'pi-cli'], piModel: 'google/gemini-2.5-flash' })).toEqual({ kind: 'use-silently', routes: ['pi'] });
    expect(planAgyOnlyInternalSource({ ...none, frameworks: ['antigravity-cli', 'pi-cli'], piModel: 'anthropic/claude-sonnet' }).kind).toBe('ask-once');
    expect(planAgyOnlyInternalSource({ ...none, frameworks: ['antigravity-cli', 'gemini-cli'] })).toEqual({ kind: 'use-silently', routes: ['gemini-cli'] });
  });

  it('with nothing held and the Google browser profile held: one Approve tap to create a free Gemini key', () => {
    expect(planAgyOnlyInternalSource({ ...none, googleBrowserProfile: true })).toEqual({
      kind: 'ask-once', route: 'gemini-api-key', tap: 'approve', ownerSentence: AGY_ONLY_ASK_APPROVE, needsProfile: false,
    });
  });

  it('D76: with no browser profile the agent creates one first, then the same one tap; no Secret Drop', () => {
    expect(planAgyOnlyInternalSource(none)).toEqual({
      kind: 'ask-once', route: 'gemini-api-key', tap: 'approve', ownerSentence: AGY_ONLY_ASK_APPROVE, needsProfile: true,
    });
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'providers', 'adapters', 'antigravity-cli', 'internalProviderRoutes.ts'), 'utf8');
    expect(src).not.toMatch(/AGY_ONLY_ASK_SECRET_DROP|tap: 'secret-drop'/);
  });

  it('owner asks are at most two short sentences, one tap, and say the free-tier privacy point plainly', () => {
    for (const t of [AGY_ONLY_ASK_APPROVE]) {
      expect(t.split(/[.?!](\s|$)/).filter((x) => x && x.trim().length > 1).length).toBeLessThanOrEqual(2);
      expect(t).toMatch(/on the free tier Google may use those checks to improve its products/);
      expect(t).toMatch(/Google AI Studio's terms/);
      expect(t).not.toMatch(/`|\d\)|enabledFrameworks|config\.json|npm |brew |OpenRouter|TypeSafe|Claude|Codex/);
    }
    expect(AGY_ONLY_SETUP_LINE.split(/[.?!](\s|$)/).filter((x) => x && x.trim().length > 1)).toHaveLength(1);
  });

  it('setup prints the one setup line on an Antigravity-only machine (wired, not just defined)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'setup.ts'), 'utf8');
    expect(src).toContain("from '../providers/adapters/antigravity-cli/internalProviderRoutes.js'");
    expect(src).toMatch(/agyOnlyMachine && !agyDriverAvailable/);
    expect(src).toContain('AGY_ONLY_SETUP_LINE');
  });

  it('the Approve ask is the exact D75 wording (your messages and your agent\'s replies to you)', () => {
    expect(AGY_ONLY_ASK_APPROVE).toBe("To finish setting up, approve a free Gemini key on your Google account for your agent's quick background checks, which include your messages and your agent's replies to you. This accepts Google AI Studio's terms, and on the free tier Google may use those checks to improve its products.");
  });

  it('D77: a still-paid project is a capabilities note, never an owner re-ask', () => {
    expect(AGY_ONLY_PAID_TIER_CAPABILITY_NOTE).toMatch(/simple built-in rules/);
    expect(AGY_ONLY_PAID_TIER_CAPABILITY_NOTE).toMatch(/Nothing is charged/);
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'providers', 'adapters', 'antigravity-cli', 'internalProviderRoutes.ts'), 'utf8');
    expect(src).not.toMatch(/AGY_ONLY_ASK_PAID_TIER/);
  });

  it('the AI Studio key page constant is unchanged', () => {
    expect(AI_STUDIO_API_KEY_URL).toBe('https://aistudio.google.com/apikey');
  });
});

describe('D18 — one Antigravity-only decision from installed AND signed-in engines', () => {
  it('a signed-out engine does not count; a signed-in one does', () => {
    expect(antigravityOnlyFromCensus({ 'antigravity-cli': { installed: true, signedIn: false }, 'claude-code': { installed: true, signedIn: false } })).toBe(true);
    expect(antigravityOnlyFromCensus({ 'antigravity-cli': { installed: true, signedIn: false }, 'claude-code': { installed: true, signedIn: true } })).toBe(false);
  });

  it('pi and grok are part of the census: signed-in pi ends Antigravity-only, grok never serves internal checks', () => {
    expect(antigravityOnlyFromCensus({ 'antigravity-cli': { installed: true, signedIn: true }, 'pi-cli': { installed: true, signedIn: true } })).toBe(false);
    expect(antigravityOnlyFromCensus({ 'antigravity-cli': { installed: true, signedIn: true }, 'pi-cli': { installed: true, signedIn: false } })).toBe(true);
    expect(antigravityOnlyFromCensus({ 'antigravity-cli': { installed: true, signedIn: true }, 'grok-build': { installed: true, signedIn: true } })).toBe(true);
  });

  it('an unreadable sign-in counts as signed in (never passes over the person\'s engine on a guess)', () => {
    expect(antigravityOnlyFromCensus({ 'antigravity-cli': { installed: true, signedIn: false }, 'codex-cli': { installed: true, signedIn: 'unknown' } })).toBe(false);
  });

  it('Antigravity counts when installed (it signs in during setup); not installed is never Antigravity-only', () => {
    expect(usableEngines({ 'antigravity-cli': { installed: true, signedIn: false } })).toEqual(['antigravity-cli']);
    expect(antigravityOnlyFromCensus({ 'antigravity-cli': { installed: false, signedIn: false } })).toBe(false);
    expect(antigravityOnlyFromCensus({ 'gemini-cli': { installed: true, signedIn: false } })).toBe(false);
  });

  it('setup and isAntigravityOnly share the rule (setup imports the census function)', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'commands', 'setup.ts'), 'utf8');
    expect(src).toContain('antigravityOnlyFromCensus');
    expect(src).not.toMatch(/agyOnlyMachine = Boolean\(agyDetectedPath\) && !claudePath/);
  });
});

describe('D20 — OpenRouter / pi internal routes pin a non-Anthropic model', () => {
  it('recognises Anthropic model patterns', () => {
    for (const m of ['anthropic/claude-sonnet-4', 'openrouter/anthropic/claude-3.5-haiku', 'claude-opus', 'fable']) expect(isAnthropicModelPattern(m)).toBe(true);
    for (const m of ['openrouter/google/gemini-2.5-flash', 'openai/gpt-5-mini', '']) expect(isAnthropicModelPattern(m)).toBe(false);
  });

  it('keeps a configured non-Anthropic model', () => {
    expect(agyOnlyInternalModelPin('pi', 'openai/gpt-5-mini')).toBe('openai/gpt-5-mini');
    expect(agyOnlyInternalModelPin('openrouter', 'openrouter/google/gemini-2.5-flash')).toBe('openrouter/google/gemini-2.5-flash');
  });

  it('replaces an Anthropic or unset model: OpenRouter gets the Google pin, pi is not used', () => {
    expect(agyOnlyInternalModelPin('openrouter', 'anthropic/claude-sonnet-4')).toBe(AGY_ONLY_OPENROUTER_INTERNAL_MODEL);
    expect(agyOnlyInternalModelPin('openrouter', undefined)).toBe(AGY_ONLY_OPENROUTER_INTERNAL_MODEL);
    expect(isAnthropicModelPattern(AGY_ONLY_OPENROUTER_INTERNAL_MODEL)).toBe(false);
    expect(agyOnlyInternalModelPin('pi', 'claude-sonnet-4')).toBeNull();
    expect(agyOnlyInternalModelPin('pi', null)).toBeNull();
  });
});

describe('P17 — "installed and signed in" decides the ask; the decline is one plain line', () => {
  it('an engine that is enabled but not signed in does not stop the ask; one installed and signed in does', async () => {
    const m = await import('../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js');
    const base = { geminiKey: false, openRouterKey: false, googleBrowserProfile: true };
    const notSignedIn = m.usableEngines({ 'antigravity-cli': { installed: true, signedIn: 'unknown' }, 'codex-cli': { installed: true, signedIn: false } });
    expect(m.planAgyOnlyInternalSource({ ...base, frameworks: notSignedIn })).toMatchObject({ kind: 'ask-once' });
    const signedIn = m.usableEngines({ 'antigravity-cli': { installed: true, signedIn: 'unknown' }, 'codex-cli': { installed: true, signedIn: true } });
    expect(m.planAgyOnlyInternalSource({ ...base, frameworks: signedIn })).toEqual({ kind: 'use-silently', routes: ['codex'] });
    for (const r of m.AGY_ONLY_INTERNAL_ROUTES) expect(r.agentNote).not.toMatch(/when enabled/);
  });

  it('the decline reply is one line saying quick checks stay on simple rules', async () => {
    const { AGY_ONLY_DECLINE_REPLY } = await import('../../src/providers/adapters/antigravity-cli/internalProviderRoutes.js');
    expect(AGY_ONLY_DECLINE_REPLY).toMatch(/quick checks stay on simple built-in rules/);
    expect(AGY_ONLY_DECLINE_REPLY).not.toMatch(/\n/);
  });
});
