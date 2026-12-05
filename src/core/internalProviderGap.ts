/**
 * internalProviderGap — what serves Instar's INTERNAL LLM calls (tone gate,
 * sentinels, classifiers, summaries) when the agent's own framework cannot.
 *
 * Two frameworks are never internal providers:
 *   - antigravity-cli: Google's Antigravity terms (clause 6) bar using the
 *     Antigravity harness "as a raw model proxy for an external agent loop or
 *     inference backend". agy runs as the agent itself (topic sessions,
 *     scheduled jobs) and in the read-only review lane — never for gates.
 *   - grok-build: its weekly pool is unreadable in advance (grok spec §6.1).
 *
 * So an agent whose ONLY enabled framework is antigravity-cli still boots and
 * runs every session and job on agy, but its quick-decision calls need another
 * door. Justin (2026-12-01 21:02): support an antigravity-only agent, give it
 * a path for those calls through any other route, and make sure the person who
 * installed it is told about the gap with a suggested way to fill it.
 *
 * This module is pure (no I/O) apart from a process-level snapshot of the
 * resolved state, which `/capabilities` reads (same singleton shape as
 * claudeForbiddenGuard: one agent per process, fixed at boot).
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { IntelligenceFramework } from './intelligenceProviderFactory.js';
import {
  AGY_ONLY_INTERNAL_ROUTES,
  planAgyOnlyInternalSource,
  type AgyOnlyPlan,
  type AgyOnlyRoute,
  type HeldRoutes,
} from '../providers/adapters/antigravity-cli/internalProviderRoutes.js';
import {
  ANTIGRAVITY_CLI_FRAMEWORK,
  CLAUDE_CODE_FRAMEWORK,
  CODEX_CLI_FRAMEWORK,
  FRAMEWORK_DISPLAY_NAMES,
  GROK_BUILD_FRAMEWORK,
} from './frameworkFacts.js';

/** Frameworks that can run the agent but never serve internal LLM calls. */
export const NON_INTERNAL_FRAMEWORKS: ReadonlySet<string> = new Set<string>([
  ANTIGRAVITY_CLI_FRAMEWORK,
  GROK_BUILD_FRAMEWORK,
]);

/** True when this framework's provider may serve Instar's internal LLM calls. */
export function frameworkServesInternalCalls(framework: string): boolean {
  return !NON_INTERNAL_FRAMEWORKS.has(framework);
}

/**
 * Ordered fallback candidates for the shared internal provider when the
 * configured framework produced none.
 *
 *  1. Other ENABLED frameworks that can serve internal calls (declared order).
 *  2. Only when the configured framework is one that NEVER serves internal
 *     calls (antigravity-cli, grok-build): every other framework in the
 *     internal preference chain, because the person chose an engine that
 *     structurally needs a second door. The caller still requires each
 *     candidate to BUILD (binary present, model configured) and, for this
 *     widened tier, to hold a usable sign-in — nothing is assumed.
 *  claude-code is never a candidate while Claude is forbidden on this agent.
 */
export function internalFallbackCandidates(input: {
  framework: string;
  enabledFrameworks?: ReadonlyArray<string> | null;
  supported: ReadonlyArray<IntelligenceFramework>;
  preference: ReadonlyArray<IntelligenceFramework>;
  claudeForbidden: boolean;
}): Array<{ framework: IntelligenceFramework; widened: boolean }> {
  const ok = (f: string): f is IntelligenceFramework =>
    f !== input.framework
    && frameworkServesInternalCalls(f)
    && (input.supported as readonly string[]).includes(f)
    && !(f === CLAUDE_CODE_FRAMEWORK && input.claudeForbidden);
  const out: Array<{ framework: IntelligenceFramework; widened: boolean }> = [];
  const seen = new Set<string>();
  for (const f of input.enabledFrameworks ?? []) {
    if (ok(f) && !seen.has(f)) { seen.add(f); out.push({ framework: f, widened: false }); }
  }
  if (!frameworkServesInternalCalls(input.framework)) {
    for (const f of input.preference) {
      // Claude is never a WIDENED door: an owner who did not choose Claude does
      // not get Claude used on their behalf (Echo decision 2026-12-01, same basis
      // as the codex-only guard, Justin 2026-05-23). An ENABLED claude-code
      // above is still used.
      if (f === CLAUDE_CODE_FRAMEWORK) continue;
      if (ok(f) && !seen.has(f)) { seen.add(f); out.push({ framework: f, widened: true }); }
    }
  }
  return out;
}

/**
 * Extra sign-in evidence for a WIDENED candidate (a framework the person did
 * not enable, considered only because the configured engine never serves
 * internal calls). A provider that merely BUILDS is not enough there: Codex
 * builds whenever its binary exists, signed in or not, and a signed-out door
 * would fail every quick check while looking chosen. Existence checks only.
 * Frameworks without a known login file answer true (their own build already
 * requires configuration — pi needs an explicit model pattern; gemini-cli's
 * sign-in is checked by hasUsableInternalLogin).
 */
export function widenedFallbackLoginPresent(
  framework: string,
  deps: { env?: NodeJS.ProcessEnv; homedir?: string; exists?: (p: string) => boolean } = {},
): boolean {
  const env = deps.env ?? process.env;
  const home = deps.homedir ?? os.homedir();
  const exists = deps.exists ?? ((p: string) => fs.existsSync(p));
  try {
    if (framework === CODEX_CLI_FRAMEWORK) {
      return exists(path.join(env['CODEX_HOME'] || path.join(home, '.codex'), 'auth.json'));
    }
    return true;
  } catch {
    // @silent-fallback-ok — an unreadable login location is "not signed in" (deny-safe).
    return false;
  }
}

/**
 * The ONE next step for an Antigravity-only agent with no door (Justin
 * 2026-12-01 21:05: never a list of routes in front of the owner). The
 * decision itself lives in the adapter's pure planner
 * (planAgyOnlyInternalSource): a route already held is used silently; with
 * none held, the agent sets up the single best route itself and asks the owner
 * at most one sentence with one tap. Round-7 D49 sets ONE order: a held
 * non-Claude engine, then the internal Gemini free key, then the deterministic
 * floor. Jev is not a route in that order (it answers fixed yes/no question
 * sets); its existing detectors keep using it wherever its key is held.
 */
export type InternalProviderNextStep = AgyOnlyPlan;

export function chooseInternalProviderNextStep(
  held: Partial<HeldRoutes> & { jevKeyPresent?: boolean; geminiInternalKeyPresent?: boolean },
): AgyOnlyPlan {
  return planAgyOnlyInternalSource({
    // The internal Gemini door's own key (gemini_api_key_internal), never the payg key.
    geminiKey: held.geminiKey ?? held.geminiInternalKeyPresent === true,
    openRouterKey: held.openRouterKey ?? false,
    frameworks: held.frameworks ?? [],
    ...(held.piModel !== undefined ? { piModel: held.piModel } : {}),
    // Not known at boot: the agent checks /playwright-profiles; with none it
    // creates the profile via subscription-signin first (D76), then the one tap.
    googleBrowserProfile: held.googleBrowserProfile ?? false,
  });
}

/** The boot-time record when no door serves quick-decision calls. */
export interface InternalProviderGapNotice {
  feature: string;
  primary: string;
  fallback: string;
  reason: string;
  impact: string;
  /** True: recorded and logged for the agent, never pushed to the owner as-is. */
  internalOnly?: boolean;
}

/** Stable feature key — the DegradationReporter / attention dedupe key. */
export const INTERNAL_PROVIDER_GAP_FEATURE = 'SharedIntelligenceProvider';

function displayName(framework: string): string {
  return (FRAMEWORK_DISPLAY_NAMES as Record<string, string>)[framework] ?? framework;
}

/** The full route list, for agents and /capabilities ONLY (never an owner message). */
export function describeInternalProviderRoutes(): string {
  return AGY_ONLY_INTERNAL_ROUTES.map((r) => r.agentNote).join(' ');
}

/**
 * Build the boot-time record. For an engine that never serves internal calls
 * (antigravity-cli) the record is INTERNAL ONLY: it is logged and kept on disk
 * so the fallback to simple rules is never silent, and the agent acts on it
 * (the next step is on /capabilities). The owner hears at most one sentence,
 * and only when the agent cannot finish the setup itself. Other engines keep
 * the historical owner-facing degradation.
 */
export function buildInternalProviderGapNotice(
  framework: string,
  opts: { jevKeyPresent?: boolean } = {},
): InternalProviderGapNotice {
  if (!frameworkServesInternalCalls(framework)) {
    const name = displayName(framework);
    const next = chooseInternalProviderNextStep({ jevKeyPresent: opts.jevKeyPresent === true });
    return {
      feature: INTERNAL_PROVIDER_GAP_FEATURE,
      primary: 'A small model for quick background checks (message review, safety checks, summaries)',
      fallback: 'Simple built-in rules for those checks until a helper model is added',
      reason: framework === ANTIGRAVITY_CLI_FRAMEWORK
        ? `${name} runs conversations and jobs but may not power internal checks (Google terms), and no other model door was found.`
        : `${name} runs conversations and jobs but cannot power internal checks, and no other model door was found.`,
      impact: next.kind === 'ask-once'
        ? `Agent next step: set up route ${next.route} yourself${next.needsProfile ? ' (create the owner\'s Google browser profile through subscription-signin first; the owner only for a physical step)' : ''}; ask the owner only the one ${next.tap} sentence if a step truly needs them.`
        : `Agent next step: use the held route(s) ${next.routes.join(', ')}.`,
      internalOnly: true,
    };
  }
  return {
    feature: INTERNAL_PROVIDER_GAP_FEATURE,
    primary: 'Shared LLM provider (Claude CLI subscription path)',
    fallback: 'Heuristic-only operation for LLM-gated features',
    reason: 'Claude CLI not available on this machine (see local startup logs for detail).',
    impact: 'LLM-gated features degraded; defense-in-depth reduced. See local logs for the affected feature list.',
  };
}

/** What `/capabilities` reports about the internal provider. */
export interface InternalIntelligenceState {
  /** True when some provider serves internal LLM calls. */
  available: boolean;
  /** Plain description of the serving door, or why there is none. */
  source: string;
  /** The agent's configured framework. */
  framework: string;
  /** True when the configured framework itself never serves internal calls. */
  frameworkServesInternalCalls: boolean;
  /** Set when a fallback door (not the configured framework) is serving. */
  servedBy?: string;
  /** Set when nothing serves: the suggested routes. */
  gap?: { routes: ReadonlyArray<AgyOnlyRoute> };
  /** True when the vault holds a TypeSafe key, so Jev-first yes/no points can answer. */
  jevKeyPresent?: boolean;
  /** True when the vault holds gemini_api_key_internal (the internal Gemini door's key). */
  geminiInternalKeyPresent?: boolean;
  /** Set when nothing serves and the engine never serves internal calls: the ONE next step. */
  nextStep?: InternalProviderNextStep;
}

let _state: InternalIntelligenceState | null = null;

/** Record the boot-time resolution (server.ts, once). */
export function recordInternalIntelligenceState(input: {
  framework: string;
  available: boolean;
  source: string;
  servedBy?: string;
  jevKeyPresent?: boolean;
  geminiInternalKeyPresent?: boolean;
  /** The agent holds a registered Google browser profile, so it can create the key itself (Approve ask). */
  googleBrowserProfile?: boolean;
}): InternalIntelligenceState {
  const serves = frameworkServesInternalCalls(input.framework);
  _state = {
    available: input.available,
    source: input.source,
    framework: input.framework,
    frameworkServesInternalCalls: serves,
    ...(input.servedBy ? { servedBy: input.servedBy } : {}),
    ...(input.jevKeyPresent !== undefined ? { jevKeyPresent: input.jevKeyPresent } : {}),
    ...(input.geminiInternalKeyPresent !== undefined ? { geminiInternalKeyPresent: input.geminiInternalKeyPresent } : {}),
    ...(input.available ? {} : { gap: { routes: AGY_ONLY_INTERNAL_ROUTES } }),
    ...(!input.available && !serves
      ? { nextStep: chooseInternalProviderNextStep({ jevKeyPresent: input.jevKeyPresent === true, geminiInternalKeyPresent: input.geminiInternalKeyPresent === true, googleBrowserProfile: input.googleBrowserProfile === true }) }
      : {}),
  };
  return _state;
}

/** The recorded state, or null before boot resolution ran. */
export function getInternalIntelligenceState(): InternalIntelligenceState | null {
  return _state;
}

/** Test-only reset. */
export function _resetInternalIntelligenceState(): void {
  _state = null;
}
