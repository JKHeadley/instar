/**
 * CircuitBreakingIntelligenceProvider — wraps any IntelligenceProvider with the
 * account-global LlmCircuitBreaker.
 *
 * This is the structural chokepoint that makes the breaker universal: every
 * IntelligenceProvider built by the factory (and at the few direct construction
 * sites) is wrapped once, so EVERY consumer — current and future — is protected
 * without having to remember to consult the breaker (Structure > Willpower).
 *
 * Behaviour:
 *   - Before delegating, ask the breaker. If it's open, throw
 *     LlmCircuitOpenError WITHOUT spawning the underlying provider — this is
 *     what actually stops the bleeding: no `claude -p` subprocess, no tokens.
 *   - On success, tell the breaker the provider responded (closes it).
 *   - On a rate-limit error, trip the breaker and re-throw a typed
 *     RateLimitError so callers/telemetry can distinguish it.
 *   - On any other error, close the breaker (the limit isn't the cause) and
 *     re-throw the original error unchanged so existing fallback paths behave
 *     exactly as before.
 *
 * Callers that already swallow provider errors (e.g. PromptGate's silent
 * fallback) will swallow LlmCircuitOpenError too — which is precisely the
 * desired behaviour: skip the LLM step while the breaker is open and fall back
 * to heuristics, at zero subprocess cost.
 */

import { NoEligibleLoginError, AccountUsageLimitedError } from './internalCallLogin.js';
import type { IntelligenceProvider, IntelligenceOptions } from './types.js';
import {
  LlmCircuitBreaker,
  LlmCircuitOpenError,
  RateLimitError,
  getLlmCircuitBreaker,
  classifyRateLimit,
} from './LlmCircuitBreaker.js';
import {
  DECISION_CORRELATION_ID,
  DECISION_MINT_MARKER,
  mintBreakerCorrelationId,
  bumpProvenanceStrippedAtBreaker,
  bumpInboundCorrelationIdDiscarded,
} from './decisionQualityTypes.js';
import { classifyLlmError, withoutSentText } from './llmErrorClass.js';

/**
 * Minimal structural recorder the funnel writes per-call metrics to. Kept as a
 * local interface (not an import of FeatureMetricsLedger) so core/ never depends
 * on monitoring/ — the concrete ledger is injected at runtime via
 * setFeatureMetricsRecorder(). FeatureMetricsLedger.record() satisfies this.
 */
export interface FeatureMetricsRecorder {
  record(entry: {
    feature: string;
    kind?: 'llm' | 'event';
    outcome: 'fired' | 'noop' | 'unclassified' | 'error' | 'shed';
    latencyMs?: number;
    waited?: boolean;
    waitMs?: number;
    /**
     * Per-call token usage (Iris-audit item 1). Surfaced by the underlying
     * provider via IntelligenceOptions.onUsage and forwarded here so
     * /metrics/features reports real cost instead of always-0. The ledger
     * stores null when omitted (e.g. the circuit was open and no call ran).
     */
    tokensIn?: number;
    tokensOut?: number;
    /**
     * Cache-read input tokens — an informational SUBSET of tokensIn
     * (token-audit-completeness). Fresh cost = tokensIn − tokensCached.
     */
    tokensCached?: number;
    /**
     * Observable Intelligence: the resolved model + framework that actually
     * served this call, surfaced by the provider via IntelligenceOptions.onModel.
     * Recorded independently of token usage so codex/gemini/pi calls (which
     * report no tokens) are still attributable to a provider.
     */
    model?: string;
    framework?: string;
    /** Pool account that served the call, when the provider named one (CMT-2876). */
    accountId?: string;
    /** Correlates a 'fired' verdict to a downstream record (e.g. a commitment id). */
    verdictId?: string;
    /** CMT-2289: fixed error class on an 'error' row (llmErrorClass.ts). Never message text. */
    errorClass?: string;
    /** Job-cost attribution (job-cost-reduction §9.1), passed through from options.attribution. */
    jobSlug?: string;
    machineId?: string;
    runId?: string;
  }): void;
}

// Module-level recorder — set once by AgentServer at startup. Every wrapped
// provider reads it, so a single injection point instruments ALL LLM features
// (the same single-funnel pattern the breaker itself uses). Null = no recording
// (e.g. CLI commands without a server), which is a clean no-op.
let _featureMetricsRecorder: FeatureMetricsRecorder | null = null;
export function setFeatureMetricsRecorder(recorder: FeatureMetricsRecorder | null): void {
  _featureMetricsRecorder = recorder;
}
export function getFeatureMetricsRecorder(): FeatureMetricsRecorder | null {
  return _featureMetricsRecorder;
}

// ── unified usage ledger invocation sink (docs/specs/unified-usage-ledger.md, Slice 2) ──
//
// One `invocation` record per funnel call that actually ran (never for a shed
// call). Kept structural so core/ never imports monitoring/. The sink must be a
// bounded, non-blocking enqueue; a throw here is swallowed and can never change
// what evaluate() returns.
export interface UsageInvocationRecord {
  feature: string;
  framework: string | null;
  model: string | null;
  startedAt: number;
  endedAt: number;
  outcome: 'ok' | 'error';
  usage: import('./types.js').IntelligenceUsageDetail | null;
  jobSlug: string | null;
  runId: string | null;
}
let _usageInvocationSink: ((rec: UsageInvocationRecord) => void) | null = null;
export function setUsageInvocationSink(sink: ((rec: UsageInvocationRecord) => void) | null): void {
  _usageInvocationSink = sink;
}
/**
 * Record one usage-ledger row from outside the funnel (Antigravity round-9 D97: each
 * call the internal Gemini door SHED is a row with outcome 'error'). Same sink, same
 * swallow-on-throw contract.
 */
export function recordUsageInvocation(rec: UsageInvocationRecord): void {
  emitUsageInvocation(rec);
}
function emitUsageInvocation(rec: UsageInvocationRecord): void {
  const sink = _usageInvocationSink;
  if (!sink) return;
  try { sink(rec); } catch { /* @silent-fallback-ok: usage recording is observational and must never affect the call */ }
}

// ── unlabeled-call runtime backstop (token-audit-completeness, Slice 3) ─────
//
// With the attribution baseline driven to zero (every funnel callsite tagged
// + the lint ratchet), ANY unlabeled llm row is a real escape — conditional
// attribution or helper-wrapper indirection the lexical lint can't see.
// Emission is gated to ONCE PER PROCESS LIFETIME: the DegradationReporter
// legacy path files an external feedback report per event with no
// feedback-side cooldown, so per-call emission would be fleet-spam (P17).
// The durable surfaces are unlabeledCallShare / unlabeledTokenShare in
// /metrics/features. The feature string is a FIXED CONSTANT (the Telegram
// dedup key — a fixed constant prevents the P17 unique-source dodge).
const UNLABELED_LLM_CALL_FEATURE = 'unlabeled-llm-call';
let emittedUnlabeledLlmCall = false;

function emitUnlabeledLlmCallOnce(): void {
  if (emittedUnlabeledLlmCall) return;
  emittedUnlabeledLlmCall = true;
  // Lazy import: core/ stays constructible without the monitoring layer.
  void import('../monitoring/DegradationReporter.js')
    .then(({ DegradationReporter }) => {
      DegradationReporter.getInstance().report({
        feature: UNLABELED_LLM_CALL_FEATURE,
        primary: 'every funnel LLM call carries attribution.component (zero-baseline ratchet)',
        fallback: 'an LLM call recorded under the "unlabeled" bucket',
        reason: 'a funnel callsite reached evaluate() without attribution.component',
        impact:
          'token spend is unattributable for that caller; see unlabeledCallShare/unlabeledTokenShare in /metrics/features',
      });
    })
    .catch(() => {
      /* @silent-fallback-ok: the backstop is a signal, never a gate */
    });
}

/** Test-only seam. */
export function _resetUnlabeledEmissionForTest(): void {
  emittedUnlabeledLlmCall = false;
}

/** A call cut off sooner than this had too little time to show whether the provider answers. */
const SHORT_CALL_MS = 10_000;

export class CircuitBreakingIntelligenceProvider implements IntelligenceProvider {
  get singleSubscription(): boolean { return this.inner.singleSubscription === true; }
  get frameworkId(): string | undefined { return this.inner.frameworkId; }
  constructor(
    private readonly inner: IntelligenceProvider,
    private readonly breaker: LlmCircuitBreaker = getLlmCircuitBreaker(),
  ) {}

  /**
   * Record one funnel call to the per-feature metrics ledger (Phase 1b). Pure
   * side-channel: it MUST never throw into the LLM path (observability must not
   * break what it observes — the Close the Loop principle applied to itself).
   * outcome here separates result completion from verdict interpretation:
   * 'unclassified' = the call completed without a usable classifier;
   * 'fired'/'noop' = the classifier reported acted/not-acted; 'error' = failed;
   * 'shed' = the circuit was open so NO call ran (no token cost, no network
   * round-trip). Keeping 'shed' distinct from 'noop' is what makes the metric
   * honest: 'calls' minus 'shed' = real round-trips, so the breaker shedding
   * load can't masquerade as completed work (the 0ms-latency confound).
   */
  private recordMetric(
    feature: string,
    outcome: 'fired' | 'noop' | 'unclassified' | 'error' | 'shed',
    latencyMs: number,
    waited: boolean,
    waitMs: number | undefined,
    extra?: {
      tokensIn?: number;
      tokensOut?: number;
      tokensCached?: number;
      model?: string;
      framework?: string;
      accountId?: string;
      verdictId?: string;
      errorClass?: string;
    },
    options?: IntelligenceOptions,
  ): void {
    // Runtime backstop: an unlabeled llm row is a real escape past the
    // zero-baseline attribution ratchet. Signal-only, once per process.
    if (feature === 'unlabeled') emitUnlabeledLlmCallOnce();
    const rec = _featureMetricsRecorder;
    if (!rec) return;
    try {
      const job = options?.attribution;
      // Keep the one settlement row and its actual cost even if the caller already timed out.
      if (outcome !== 'shed' && options?.callerDeadlineSignal?.aborted) {
        outcome = 'error';
        extra = { ...extra, errorClass: 'timeout' };
      }
      rec.record({
        feature, kind: 'llm', outcome, latencyMs,
        waited, waitMs: waited ? waitMs : undefined,
        tokensIn: extra?.tokensIn, tokensOut: extra?.tokensOut,
        tokensCached: extra?.tokensCached,
        model: extra?.model, framework: extra?.framework,
        ...(extra?.accountId ? { accountId: extra.accountId } : {}),
        verdictId: extra?.verdictId,
        ...(extra?.errorClass ? { errorClass: extra.errorClass } : {}),
        ...(job?.jobSlug ? { jobSlug: job.jobSlug, machineId: job.machineId, runId: job.runId } : {}),
      });
    } catch {
      /* never break the LLM path on a metrics write */
    }
  }

  /**
   * Decision-quality correlation floor (llm-decision-quality-meter §5.1.2,
   * FD1/FD8). An INBOUND correlation id is honored ONLY when it carries the
   * router's per-call mint marker, which is CONSUMED single-use on acceptance —
   * a reused options object cannot replay a stale marked id into a later
   * decision's chain (the second use is discarded and re-minted locally). Any
   * unmarked / marker-less inbound id is discarded (+counted); router-bypassing
   * callers get a local `b-<machineId8>-<uuid>` mint. The accepted-or-minted id
   * lands on EVERY `kind:'llm'` metric row's `verdict_id` — always-on, ungated
   * (§5.1.3): provenance-of-mint is derivable from the id prefix alone.
   */
  private acceptOrMintCorrelationId(options: IntelligenceOptions | undefined): string {
    const bag = options as Record<PropertyKey, unknown> | undefined;
    const inbound = bag?.[DECISION_CORRELATION_ID];
    if (typeof inbound === 'string' && inbound.length > 0) {
      if (bag && bag[DECISION_MINT_MARKER] === true) {
        try {
          delete bag[DECISION_MINT_MARKER]; // consume single-use on acceptance
          return inbound;
        } catch {
          /* frozen/exotic options — the marker cannot be consumed, so refuse the
             inbound id (fail toward a local mint, never toward replayability) */
        }
      }
      bumpInboundCorrelationIdDiscarded();
    }
    return mintBreakerCorrelationId();
  }

  async evaluate(prompt: string, options?: IntelligenceOptions): Promise<string> {
    const feature = options?.attribution?.component ?? 'unlabeled';
    const startedAt = Date.now();
    // Accepted at entry so even 'shed' rows (no call ran) carry the decision's id.
    const correlationId = this.acceptOrMintCorrelationId(options);
    let waited = false;
    let gate = this.breaker.acquire(options?.alwaysAsk === true);
    if (!gate.allow) {
      // Coherence-critical callers set rateLimitWaitMs: wait (bounded) for the
      // window to clear instead of failing open immediately. Best-effort callers
      // omit it — behavior is byte-identical to the instant throw below.
      const waitMs = options?.rateLimitWaitMs;
      if (typeof waitMs === 'number' && waitMs > 0 && !gate.notAnswering) {
        waited = true;
        gate = await this.breaker.acquireOrWait(waitMs);
      }
      if (!gate.allow) {
        // Circuit open, no LLM call ran (no cost) — but the throttle itself is a
        // signal worth measuring per feature (how often a gate hits the open
        // window). Recorded as 'shed' (NOT 'noop'): no round-trip happened, so it
        // must not count toward real calls. `waited` marks whether a bounded wait
        // was engaged.
        this.recordMetric(feature, 'shed', Date.now() - startedAt, waited, options?.rateLimitWaitMs, {
          verdictId: correlationId,
        }, options);
        throw new LlmCircuitOpenError(gate.retryAfterMs, gate.notAnswering);
      }
    }
    // CMT-3286: a caller-named login has its own breaker. While it is open this call is shed
    // (the router then tries the next position) instead of calling into that login again;
    // the framework slot goes back unchanged, so other logins keep running.
    const namedLogin = typeof options?.accountOverride?.accountId === 'string' && options.accountOverride.accountId.length > 0
      ? options.accountOverride.accountId : null;
    const namedLoginBreaker = this.loginBreakerFor(namedLogin, true);
    if (namedLoginBreaker) {
      let loginGate = namedLoginBreaker.acquire();
      const waitMs = options?.rateLimitWaitMs;
      if (!loginGate.allow && typeof waitMs === 'number' && waitMs > 0) {
        waited = true;
        loginGate = await namedLoginBreaker.acquireOrWait(waitMs);
      }
      if (!loginGate.allow) {
        this.breaker.release(gate.probe);
        this.recordMetric(feature, 'shed', Date.now() - startedAt, waited, options?.rateLimitWaitMs, {
          verdictId: correlationId,
        }, options);
        throw new LlmCircuitOpenError(loginGate.retryAfterMs);
      }
    }

    // Capture token usage the underlying provider surfaces, composing with
    // any caller-supplied onUsage so we don't clobber it. This is the only
    // path token cost reaches the metrics ledger (Iris-audit item 1).
    let usage: { inputTokens: number; outputTokens: number; cachedTokens?: number; detail?: import('./types.js').IntelligenceUsageDetail } | undefined;
    // Observable Intelligence: capture the resolved provider/model the same
    // way, composing with any caller-supplied onModel. Recorded for EVERY
    // provider, including those that report no token usage. Declared outside the
    // try so the error path can attribute a failed call to its provider too.
    let resolved: { model: string; framework?: string; accountId?: string } | undefined;
    const calledAt = Date.now();
    try {
      const callerOnUsage = options?.onUsage;
      const callerOnModel = options?.onModel;
      const innerOptions: IntelligenceOptions = {
        ...(options ?? {}),
        onUsage: (u) => {
          usage = u;
          callerOnUsage?.(u);
        },
        onModel: (info) => {
          resolved = info;
          callerOnModel?.(info);
        },
      };
      // Strip the provenance block + correlation plumbing before the inner
      // adapter sees the options (llm-decision-quality-meter §5.1.6 — the
      // cannot-leak claim holds at BOTH layers, not just the router's): a
      // router-BYPASSED call that carries `options.provenance` gets it
      // stripped-and-counted here, and the marker/id can never escape below the
      // funnel into an adapter that might store-and-replay its options.
      if (innerOptions.provenance !== undefined) {
        bumpProvenanceStrippedAtBreaker();
        delete innerOptions.provenance;
      }
      delete (innerOptions as Record<PropertyKey, unknown>)[DECISION_CORRELATION_ID];
      delete (innerOptions as Record<PropertyKey, unknown>)[DECISION_MINT_MARKER];
      const result = await this.inner.evaluate(prompt, innerOptions);
      this.breaker.onResolved();
      // The login that answered is healthy again: close its breaker (frees a half-open probe).
      this.closeLoginBreakers(resolved?.accountId, namedLogin, namedLoginBreaker);
      // Observable Intelligence: let the caller classify whether the system ACTED
      // on this call (fired) vs took no action (noop). Pure side-channel — a
      // throw here must never change what evaluate() returns.
      // NOTE (llm-decision-quality-meter FD8): a caller-supplied
      // `classifyVerdict.verdictId` NO LONGER lands in the metric row —
      // `verdict_id` on kind:'llm' rows is single-writer for the correlation id
      // (the router's settlement seam relocates the caller's value to
      // `callerRef` inside the provenance context when a provenance row is
      // written; it is dropped for llm rows otherwise). Event-kind rows keep
      // their existing semantic verdictId use untouched.
      let outcome: 'fired' | 'noop' | 'unclassified' = 'unclassified';
      if (options?.classifyVerdict) {
        try {
          const v = options.classifyVerdict(result);
          outcome = v?.acted ? 'fired' : 'noop';
        } catch {
          /* @silent-fallback-ok: a verdict-classification throw stays explicitly unclassified; never break the observed path */
        }
      }
      this.recordMetric(
        feature, outcome, Date.now() - startedAt, waited, options?.rateLimitWaitMs,
        {
          tokensIn: usage?.inputTokens,
          tokensOut: usage?.outputTokens,
          tokensCached: usage?.cachedTokens,
          model: resolved?.model,
          framework: resolved?.framework,
          accountId: resolved?.accountId,
          verdictId: correlationId,
        },
        options,
      );
      emitUsageInvocation({
        feature, framework: resolved?.framework ?? this.inner.frameworkId ?? null, model: resolved?.model ?? null,
        startedAt, endedAt: Date.now(), outcome: 'ok',
        usage: usage ? (usage.detail ?? { input: Math.max(0, usage.inputTokens - (usage.cachedTokens ?? 0)), cacheRead: usage.cachedTokens ?? null, cacheWrite: null, output: usage.outputTokens }) : null,
        jobSlug: options?.attribution?.jobSlug ?? null, runId: options?.attribution?.runId ?? null,
      });
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const errorClass = classifyLlmError(err, prompt);
      // A fold call that never started (no eligible login) or whose pool account alone is out of
      // usage says nothing about the provider: no round-trip ran for a refusal, so it is a 'shed'
      // row, not an error of the feature, and the slot goes back without closing a half-open
      // breaker or tripping a closed one (spec internal-call-pool-login §2.2).
      if (err instanceof NoEligibleLoginError || err instanceof AccountUsageLimitedError) {
        this.recordMetric(feature, err instanceof NoEligibleLoginError ? 'shed' : 'error', Date.now() - startedAt, waited, options?.rateLimitWaitMs, {
          tokensIn: usage?.inputTokens, tokensOut: usage?.outputTokens, tokensCached: usage?.cachedTokens,
          model: resolved?.model, framework: resolved?.framework, accountId: resolved?.accountId, verdictId: correlationId,
          errorClass,
        }, options);
        this.breaker.release(gate.probe);
        namedLoginBreaker?.release();
        throw err;
      }
      // Error rows carry already-burned cost (token-audit-completeness): a
      // provider that parsed usage before failing (timeout-killed codex sweep,
      // post-success extraction failure) invoked onUsage before rejecting, so
      // the captured `usage` is in scope here. Dropping it would systematically
      // under-report flaky features' true cost — the inversion of auditability.
      this.recordMetric(feature, 'error', Date.now() - startedAt, waited, options?.rateLimitWaitMs, {
        tokensIn: usage?.inputTokens,
        tokensOut: usage?.outputTokens,
        tokensCached: usage?.cachedTokens,
        model: resolved?.model,
        framework: resolved?.framework,
        accountId: resolved?.accountId,
        verdictId: correlationId,
        // CMT-2289: WHY it failed, as a fixed label — the message itself is never stored.
        // A call the caller cancelled through its signal (a deadline such as the Telegram
        // origin diagnosis's 30 s cap) is a timeout, whatever words the provider's abort
        // error happens to use: Codex rejects with "Codex exec-json aborted", which the
        // message classifier read as 'parse' (the word JSON). Label only; the thrown
        // error and every decision are unchanged.
        errorClass: options?.signal?.aborted === true ? 'timeout' : errorClass,
      }, options);
      emitUsageInvocation({
        feature, framework: resolved?.framework ?? this.inner.frameworkId ?? null, model: resolved?.model ?? null,
        startedAt, endedAt: Date.now(), outcome: 'error',
        usage: usage ? (usage.detail ?? { input: Math.max(0, usage.inputTokens - (usage.cachedTokens ?? 0)), cacheRead: usage.cachedTokens ?? null, cacheWrite: null, output: usage.outputTokens }) : null,
        jobSlug: options?.attribution?.jobSlug ?? null, runId: options?.attribution?.runId ?? null,
      });
      if (errorClass === 'rate-limit') {
        const { retryAfterMs } = classifyRateLimit(withoutSentText(message, prompt));
        // CMT-3286: a limit from a known login opens that login's breaker only, so one bad
        // login never pauses every call on this framework; the framework slot goes back
        // unchanged. An unknown login keeps today's per-framework trip.
        const limitedLogin = this.loginBreakerFor(resolved?.accountId ?? namedLogin, true);
        // Pass the parsed retry-after hint through so the breaker can shorten
        // the open window when the provider told us when it resets.
        if (limitedLogin) {
          limitedLogin.onRateLimited(message, retryAfterMs);
          this.breaker.release(gate.probe);
          // A different reported login took the trip: give the named login's probe back, or
          // that login stays shed until restart.
          if (namedLoginBreaker && limitedLogin !== namedLoginBreaker) namedLoginBreaker.release();
        } else {
          this.breaker.onRateLimited(message, retryAfterMs);
        }
        if (err instanceof RateLimitError) throw err;
        throw new RateLimitError(message, err);
      }
      // Limit words that all stand in our own text too: an echo, or the provider's refusal in the
      // same words. Nobody knows which, so this neither starts a pause nor ends one. A time limit
      // is known without those words and keeps its own way below.
      if (errorClass !== 'timeout' && classifyLlmError(err) === 'rate-limit') {
        this.breaker.release(gate.probe);
        namedLoginBreaker?.release();
        throw err;
      }
      // The caller ended the call itself, or the call was only given a short time: that says
      // nothing about the provider. A time limit is not an answer: the breaker counts it and opens
      // when nothing is answered any more. Any other failure (parse error, network blip, …) is not
      // the breaker's concern. The original error goes to the caller's fallback every time.
      const timedOut = errorClass === 'timeout';
      if (options?.signal?.aborted === true || (timedOut && Date.now() - calledAt < SHORT_CALL_MS)) {
        if (gate.probe) this.breaker.onTrialCutShort();
      } else if (timedOut) {
        this.breaker.onTimedOut(gate.probe);
      } else {
        this.breaker.onResolved(false, gate.probe);
      }
      // A login's own breaker only knows usage limits, and this was none.
      this.closeLoginBreakers(resolved?.accountId, namedLogin, namedLoginBreaker);
      throw err;
    }
  }

  /**
   * Close the breaker of the login that served the call and, when the provider reported a
   * different login, the named login's too: otherwise the named login's half-open probe is
   * never released and that login stays shed until restart.
   */
  private closeLoginBreakers(
    reported: string | null | undefined,
    namedLogin: string | null,
    namedLoginBreaker: LlmCircuitBreaker | null,
  ): void {
    const served = reported ?? namedLogin;
    this.loginBreakerFor(served, false)?.onResolved();
    if (namedLoginBreaker && served !== namedLogin) namedLoginBreaker.onResolved();
  }

  /**
   * The breaker of the login that served (or was named for) this call, or null when the
   * login is unknown. `make` false only reads an existing one, so successes on logins that
   * never hit a limit add nothing.
   */
  private loginBreakerFor(accountId: string | null | undefined, make: boolean): LlmCircuitBreaker | null {
    if (typeof accountId !== 'string' || accountId.length === 0) return null;
    // A breaker stand-in without per-login support keeps the per-framework behaviour
    // instead of throwing on every call.
    const b = this.breaker as Partial<Pick<LlmCircuitBreaker, 'forLogin' | 'peekLogin'>>;
    if (typeof b.forLogin !== 'function' || typeof b.peekLogin !== 'function') return null;
    return (make ? b.forLogin.call(this.breaker, accountId) : b.peekLogin.call(this.breaker, accountId)) ?? null;
  }
}

/**
 * Wrap a provider with the shared circuit breaker. No-ops on null (so callers
 * can pass a possibly-null factory result through unchanged) and is idempotent
 * (never double-wraps).
 */
export function wrapIntelligenceWithCircuitBreaker(
  provider: IntelligenceProvider | null | undefined,
  breaker?: LlmCircuitBreaker,
): IntelligenceProvider | null {
  if (!provider) return null;
  if (provider instanceof CircuitBreakingIntelligenceProvider) return provider;
  // breaker===undefined ⇒ the constructor default (the account-global singleton)
  // applies, preserving today's behavior. A caller (the IntelligenceRouter) passes
  // a DISTINCT breaker per framework so one framework's trip can't pause another.
  return new CircuitBreakingIntelligenceProvider(provider, breaker);
}
