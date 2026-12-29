/**
 * intelligenceProviderFactory — pick the right IntelligenceProvider
 * implementation for a configured framework.
 *
 * Provider-portability v1.0.0: until v0.x, ClaudeCliIntelligenceProvider
 * was the ONLY implementation, and every reviewer/sentinel/canary
 * routed through `claude -p`. This factory lets the composition root
 * pick `claude-code`, `codex-cli`, or another framework's implementation
 * at startup based on `INSTAR_FRAMEWORK` env var or the agent's
 * configured `primaryFramework`.
 *
 * When the configured framework's binary isn't installed, the factory
 * returns null. The composition root decides whether that's a fatal
 * error or a "fall back to whatever IS installed" situation.
 */

import type { IntelligenceProvider } from './types.js';
import { detectClaudePath, detectCodexPath, detectGeminiPath, detectPiPath } from './Config.js';
import { ClaudeCliIntelligenceProvider } from './ClaudeCliIntelligenceProvider.js';
import { CodexCliIntelligenceProvider } from './CodexCliIntelligenceProvider.js';
import { GeminiCliIntelligenceProvider } from './GeminiCliIntelligenceProvider.js';
import { PiCliIntelligenceProvider } from './PiCliIntelligenceProvider.js';
import { wrapIntelligenceWithCircuitBreaker } from './CircuitBreakingIntelligenceProvider.js';
import { wrapIntelligenceWithSpawnCap } from './SpawnCapIntelligenceProvider.js';
import type { LlmCircuitBreaker } from './LlmCircuitBreaker.js';
import { resolveFrameworkAlias } from './frameworkFacts.js';
import {
  AnthropicSubscriptionRouter,
  type SubscriptionPathMode,
  type SubscriptionRouteInfo,
  type SubscriptionDegradeInfo,
} from './AnthropicSubscriptionRouter.js';
import { InteractivePoolIntelligenceProvider } from './InteractivePoolIntelligenceProvider.js';
import type { ProviderAdapter } from '../providers/registry.js';
import type { AgentSdkCreditSnapshot } from '../providers/primitives/observability/usageMeterProvider.js';

/**
 * Stable framework identifiers the factory recognizes. Adding a new
 * framework requires (a) extending this union and (b) wiring up a case
 * in `buildIntelligenceProvider`.
 *
 * NOTE (apprenticeship Step 2): extending this union is the ONLY
 * compiler-forced wiring — it forces the `never`-exhaustive switch below
 * and every `Record<IntelligenceFramework, …>` map. The ~10 parallel
 * hardcoded `'claude-code' | 'codex-cli'` unions across the tree are NOT
 * related to this type by the compiler; they are a hand-audit checklist
 * (see APPRENTICESHIP-STEP2-GEMINI-RUNTIME-ADAPTER-SPEC §4.3).
 */
export type IntelligenceFramework = 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | 'antigravity-cli';

export interface BuildIntelligenceProviderOptions {
  /**
   * Which framework's CLI to route through. Defaults to 'claude-code'
   * for backwards-compat — v0.x behavior is preserved when the field
   * is unset.
   */
  framework?: IntelligenceFramework;
  /**
   * Explicit binary path override. When unset, detection runs.
   */
  binaryPath?: string;
  /**
   * Optional working directory (currently used only by Codex).
   */
  workingDirectory?: string;
  /**
   * Optional circuit breaker to wrap the provider with. When omitted, the
   * account-global singleton is used (today's behavior). The IntelligenceRouter
   * passes a DISTINCT breaker per framework so per-framework rate-limit isolation
   * actually holds (docs/specs/per-component-framework-routing.md, D3).
   */
  breaker?: LlmCircuitBreaker;
  /**
   * The wait for a host spawn-cap slot when the operator set none (see
   * SpawnCapProviderDeps.fallbackAcquireMs). Omitted ⇒ the ordinary 5000 ms default.
   */
  spawnCapFallbackAcquireMs?: number;
  /**
   * Optional quota-state path for providers whose live capacity signal is only
   * available after invoking the CLI. Currently used by gemini-cli to persist
   * CLI-reported usage-limit windows into the existing quota gate.
   */
  quotaStateFile?: string;
  /**
   * Anthropic subscription-path routing (June-15 readiness, spec 04 Rule 1).
   * claude-code framework only; ignored for codex/gemini. When present, the
   * ClaudeCliIntelligenceProvider is wrapped in an AnthropicSubscriptionRouter
   * (SDK-credit `claude -p` ⟷ interactive REPL pool) BEFORE the circuit
   * breaker. When absent (config mode 'off' / unset), the claude-code path is
   * byte-for-byte today's behavior.
   */
  subscriptionPath?: {
    mode: SubscriptionPathMode;
    /** The registered anthropic-interactive-pool adapter (bootRegistration). */
    poolAdapter: ProviderAdapter;
    /** Real credit reader (bootRegistration.buildReadSdkCredit). */
    readSdkCredit: () => Promise<AgentSdkCreditSnapshot | null>;
    safetyMarginFraction?: number;
    onRoute?: (info: SubscriptionRouteInfo) => void;
    onDegrade?: (info: SubscriptionDegradeInfo) => void;
  };
  /**
   * pi-cli only (PI-HARNESS-INTEGRATION-SPEC §4.4): the REQUIRED pi model
   * pattern (`provider/id`, e.g. 'openai-codex/gpt-5.5'). Sourced from
   * frameworkDefaultModels['pi-cli'] at the wiring site. Without it the
   * pi-cli case degrades to null (the subscription guard denies
   * pattern-less pi calls by design).
   */
  piModel?: string;
  /**
   * pi-cli only (spec §4.3): explicit opt-in for Anthropic-routed patterns.
   * Sourced from `.instar/config.json` → `piCli.allowAnthropicProviders`.
   * Even when true, allowed calls are audit-logged with a cost warning.
   */
  piAllowAnthropicProviders?: boolean;
  /**
   * codex-cli only (token-audit-completeness): per-call kill-switch read for
   * exec-json mode. Construction sites with config thread
   * `createCodexExecJsonConfigResolver()`; absent, the provider falls back to
   * env `INSTAR_CODEX_EXEC_JSON !== '0'` so config-less sites keep a working
   * rollback lever.
   */
  resolveExecJson?: () => boolean;
  /**
   * codex-cli only: which pool account an internal call runs under (null ⇒ the
   * ambient login). Wired by the server to pick the Codex account with the most
   * room, so one walled login no longer takes every background check down with it.
   */
  resolveAccount?: (check?: import('./CodexCliIntelligenceProvider.js').CodexShortCheck) => import('./CodexCliIntelligenceProvider.js').CodexCallAccount | null;
  /** codex-cli only: per-call account observation (see CodexCliIntelligenceProviderOptions.onCallObserved). */
  onCallObserved?: (sample: import('./CodexCliIntelligenceProvider.js').CodexCallSample) => void;
}

/**
 * Build an IntelligenceProvider for the given framework. Returns null
 * if the required binary can't be located. The caller decides what
 * happens next — fatal error, fall-back to a different framework, or
 * disable LLM-backed paths entirely.
 *
 * @example
 *   const intel = buildIntelligenceProvider({ framework: 'codex-cli' });
 *   if (intel === null) {
 *     console.warn('Codex CLI not found — LLM-backed paths disabled.');
 *   }
 */
/**
 * Apply the two universal funnel wrappers in the correct order: the spawn cap
 * INSIDE the circuit breaker (so a breaker-open shed never holds a spawn slot),
 * then the breaker OUTSIDE. Both are per-`evaluate()` wrappers, so the acquire
 * is per-call — load-bearing for CoherenceGate's shared-instance fan-out.
 * No-ops on null (passes a possibly-null factory result through unchanged).
 */
function wrapForFunnel(
  provider: IntelligenceProvider | null,
  breaker: LlmCircuitBreaker | undefined,
  fallbackAcquireMs?: number,
): IntelligenceProvider | null {
  return wrapIntelligenceWithCircuitBreaker(
    wrapIntelligenceWithSpawnCap(provider, fallbackAcquireMs !== undefined ? { fallbackAcquireMs } : undefined),
    breaker,
  );
}

export function buildIntelligenceProvider(
  options: BuildIntelligenceProviderOptions = {},
): IntelligenceProvider | null {
  const framework = options.framework ?? 'claude-code';

  // Every provider the factory hands out is wrapped with TWO universal funnels
  // (Structure > Willpower — every consumer inherits both from one place):
  //   1. the host-wide SPAWN CAP (SpawnCapIntelligenceProvider) — the SIMPLE
  //      fork-bomb prevention P1 chokepoint. Layered INSIDE the breaker so a
  //      breaker-open shed never even reaches the spawn-cap acquire (no slot is
  //      held for a call that won't spawn); the cap binds the ACTUAL spawn.
  //   2. the account-global LLM circuit breaker (CircuitBreakingIntelligenceProvider).
  //      A closed breaker is a transparent passthrough; it only acts on a
  //      usage/rate limit. See LlmCircuitBreaker for the why.
  // `wrapForFunnel` applies both in the correct order at EVERY return arm so a
  // new framework case can't accidentally ship un-capped.
  switch (framework) {
    case 'claude-code': {
      const path = options.binaryPath ?? detectClaudePath();
      if (!path) return null;
      const headless = new ClaudeCliIntelligenceProvider(path);
      // Subscription-path routing (spec 04 Rule 1): when configured, route
      // each call between the SDK-credit `claude -p` path and the
      // subscription interactive pool. The router sits INSIDE the breaker
      // wrap so a rate-limit on the surviving path still trips the breaker.
      // Absent option ⇒ plain provider, byte-for-byte today's behavior.
      if (options.subscriptionPath) {
        const sp = options.subscriptionPath;
        const routed = new AnthropicSubscriptionRouter({
          headless,
          pool: new InteractivePoolIntelligenceProvider(sp.poolAdapter),
          mode: sp.mode,
          readSdkCredit: sp.readSdkCredit,
          ...(sp.safetyMarginFraction !== undefined
            ? { safetyMarginFraction: sp.safetyMarginFraction }
            : {}),
          ...(sp.onRoute ? { onRoute: sp.onRoute } : {}),
          ...(sp.onDegrade ? { onDegrade: sp.onDegrade } : {}),
        });
        return wrapForFunnel(routed, options.breaker, options.spawnCapFallbackAcquireMs);
      }
      return wrapForFunnel(headless, options.breaker, options.spawnCapFallbackAcquireMs);
    }
    case 'codex-cli': {
      const path = options.binaryPath ?? detectCodexPath();
      if (!path) return null;
      return wrapForFunnel(
        new CodexCliIntelligenceProvider({
          codexPath: path,
          ...(options.workingDirectory ? { workingDirectory: options.workingDirectory } : {}),
          ...(options.resolveExecJson ? { resolveExecJson: options.resolveExecJson } : {}),
          ...(options.resolveAccount ? { resolveAccount: options.resolveAccount } : {}),
          ...(options.onCallObserved ? { onCallObserved: options.onCallObserved } : {}),
        }),
        options.breaker,
        options.spawnCapFallbackAcquireMs,
      );
    }
    case 'gemini-cli': {
      const path = options.binaryPath ?? detectGeminiPath();
      if (!path) return null;
      return wrapForFunnel(
        new GeminiCliIntelligenceProvider({
          geminiPath: path,
          ...(options.workingDirectory ? { workingDirectory: options.workingDirectory } : {}),
          ...(options.quotaStateFile ? { capacityPolicy: { quotaStateFile: options.quotaStateFile } } : {}),
        }),
        options.breaker,
        options.spawnCapFallbackAcquireMs,
      );
    }
    case 'pi-cli': {
      // PI-HARNESS-INTEGRATION-SPEC §4.4. Two preconditions, both degrading
      // to null (caller falls back, never a boot failure):
      //   1. the pi binary must be detectable, AND
      //   2. an explicit model pattern must be configured
      //      (frameworkDefaultModels['pi-cli'] → options.piModel) — the
      //      subscription guard denies pattern-less pi calls by design, so
      //      constructing a provider without one would fail every call.
      const path = options.binaryPath ?? detectPiPath();
      if (!path) return null;
      if (!options.piModel) {
        console.warn(
          `[intelligenceProviderFactory] pi-cli routing requested but no model pattern is configured — ` +
          `set frameworkDefaultModels['pi-cli'] (e.g. "openai-codex/gpt-5.5"). Degrading to default framework.`,
        );
        return null;
      }
      try {
        return wrapForFunnel(
          new PiCliIntelligenceProvider({
            piPath: path,
            model: options.piModel,
            ...(options.piAllowAnthropicProviders !== undefined
              ? { allowAnthropicProviders: options.piAllowAnthropicProviders }
              : {}),
            ...(options.workingDirectory ? { workingDirectory: options.workingDirectory } : {}),
          }),
          options.breaker,
          options.spawnCapFallbackAcquireMs,
        );
      } catch (err) {
        // @silent-fallback-ok — NOT a silent fallback: a PiAnthropicRouteError
        // at construction (a misconfigured Anthropic pattern without the
        // override) degrades to null LOUDLY (console.warn below), and the
        // caller (IntelligenceRouter) treats null as "framework unavailable →
        // route to the default framework" with its own DegradationReporter
        // emission. Reporting here too would double-count the same degrade.
        console.warn(`[intelligenceProviderFactory] pi-cli provider refused: ${err instanceof Error ? err.message : err}`);
        return null;
      }
    }
    case 'grok-build': {
      // DELIBERATELY not constructible for internal background routing
      // (grok-build framework integration spec §6.1/§14): the weekly pool is
      // unobservable in advance (1.3M tokens registered 0% on the usage
      // meter), so blanket internal calls — sentinels, gates, extractors —
      // must not drain a pool no brake can see. Explicit, bounded grok use
      // goes through the provider-registry adapter (deliberate opt-in per
      // callsite) and the cross-model reviewer family instead. Returning
      // null routes the caller to the default framework, loudly.
      console.warn(
        `[intelligenceProviderFactory] grok-build is not eligible for internal ` +
        `background routing (unobservable weekly pool — spec §6.1). ` +
        `Degrading to default framework.`,
      );
      return null;
    }
    case 'antigravity-cli': {
      // REFUSED, by Google's terms — not a capacity choice. Antigravity terms
      // clause 6 bars "repurposing the Antigravity harness to act as a raw
      // model proxy for an external agent loop or inference backend". Every
      // caller of this factory is exactly that: an Instar-internal LLM call
      // (gate, classifier, routing chain, summary). agy runs only as the agent
      // itself (interactive topic sessions, scheduled jobs) and in the
      // read-only review lane — never here. Returning null routes the caller
      // to the internal route order, loudly (P21: it is not "the default framework",
      // which on an Antigravity-only agent would be the very engine refused here).
      console.warn(
        `[intelligenceProviderFactory] no internal provider from antigravity-cli; using the internal route order ` +
        `(Antigravity terms clause 6: no raw-model-proxy use).`,
      );
      return null;
    }
    default: {
      // Exhaustiveness check — extending IntelligenceFramework without
      // adding a case here is a type error.
      const _exhaustive: never = framework;
      void _exhaustive;
      return null;
    }
  }
}

/**
 * Convenience: read the framework selection from the environment.
 * Returns null when no framework is explicitly selected, leaving
 * the caller to apply the default (`claude-code`) or its own logic.
 */
export function frameworkFromEnv(env: NodeJS.ProcessEnv = process.env): IntelligenceFramework | null {
  // ROUND-21: this used to be its own three-arm chain, which silently
  // disagreed with Config's resolver on pi-cli and grok-build — the same
  // variable meaning different things depending on which resolver read it.
  // Both now share one table.
  return resolveFrameworkAlias(env['INSTAR_FRAMEWORK']);
}
