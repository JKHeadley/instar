/**
 * GeminiCliIntelligenceProvider — IntelligenceProvider using the Gemini CLI.
 *
 * Sibling of ClaudeCliIntelligenceProvider + CodexCliIntelligenceProvider.
 * Routes judgment calls through the Gemini CLI's verified one-shot
 * (`gemini -m <model> --approval-mode default -p <prompt>`) for gemini-cli
 * installs. Same fast/balanced/capable tier mapping the Gemini adapter uses;
 * same timeout semantics; same fail-loudly behavior so callers can fall back.
 *
 * Apprenticeship Step 2 (keystone Face 1): this is the THIRD IntelligenceProvider
 * implementation and the ALIVE path for the gemini body. `server.ts` registers
 * no provider-registry adapters, so the registry adapter
 * (src/providers/adapters/gemini-cli/) is the parity-harness surface; THIS
 * class — constructed by `buildIntelligenceProvider({ framework: 'gemini-cli' })`
 * — is what reviewers, sentinels, reflect, and route actually call.
 *
 * It carries a thin parallel spawn (mirroring CodexCliIntelligenceProvider's
 * structure) but factors the security-critical pieces through the registry
 * adapter's single source of transport truth — the canonical argv builder
 * and the env allowlist + billing-var hard-delete live in
 * providers/adapters/gemini-cli/transport/geminiSpawn.ts, imported here so
 * the alive path and the registry adapter can never diverge on safety.
 *
 * CANNOT-SURFACE-USAGE (token-audit-completeness, documented exemption):
 * this provider NEVER invokes options.onUsage — the gemini CLI's one-shot
 * plain-text output carries no per-call token usage block, so there is
 * nothing to parse. gemini-cli is therefore an `exempt: true` row in
 * /metrics/features usageCoverage. If a future gemini CLI gains a usage
 * surface, remove the exemption in FeatureMetricsLedger.USAGE_EXEMPT_FRAMEWORKS
 * and wire the parse — the provider usage-contract test pins this contract.
 */

import type { IntelligenceProvider, IntelligenceOptions } from './types.js';
import { resolveCliModelFlag } from '../providers/adapters/gemini-cli/models.js';
import {
  buildGeminiChildEnv,
  buildGeminiOneShotArgv,
  spawnGeminiAndWait,
} from '../providers/adapters/gemini-cli/transport/geminiSpawn.js';
import { boundedHead, BOUNDED_INPUT_MIN_CHARS } from './boundedInput.js';
import {
  decideGeminiCapacityPolicy,
  parseGeminiRetryAfterMs,
  getGeminiCapacityGate,
  recordGeminiCapacityDeferral,
  type GeminiCapacityPolicyConfig,
} from '../providers/adapters/gemini-cli/observability/geminiCapacityPolicy.js';
import {
  buildGeminiToolFreeArgv,
  createGeminiToolFreeScratch,
  geminiSupportsToolFree,
  type GeminiToolFreeProbeDeps,
} from './geminiToolFreeProfile.js';

/** Thrown before any spawn when a tool-free call (`noLocalTools`) cannot be enforced on this machine. */
export class GeminiToolFreeUnavailableError extends Error {
  constructor(readonly reason: string, detail?: string) {
    super(`Gemini tool-free mode unavailable: ${reason}${detail ? ` (${detail})` : ''}`);
    this.name = 'GeminiToolFreeUnavailableError';
  }
}

const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * How much Gemini stderr an error MESSAGE carries. Derived: the 600 characters
 * of stderr the message always held (enough for the circuit breaker's
 * rate-limit wording to show), plus room for the in-band disclosure, so a cut
 * now says it is a cut instead of reading as the whole error. The capacity
 * decision does not depend on this number; it reads the full stderr.
 */
const GEMINI_STDERR_MESSAGE_CHARS = 600 + BOUNDED_INPUT_MIN_CHARS;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export interface GeminiCliIntelligenceProviderOptions {
  /** Absolute path to the `gemini` CLI binary. */
  geminiPath: string;
  /**
   * Retained for API compatibility with the other providers' factories.
   * Gemini one-shot judgment calls don't depend on cwd content (the prompt
   * carries the full context), so this is currently unused — but the factory
   * forwards it, so it is accepted.
   */
  workingDirectory?: string;
  /** Optional override for the captured-output byte cap (per stream). */
  maxOutputBytes?: number;
  capacityPolicy?: GeminiCapacityPolicyConfig;
  /** Test seam for the tool-free support probe. */
  toolFreeProbe?: GeminiToolFreeProbeDeps;
}

export class GeminiCliIntelligenceProvider implements IntelligenceProvider {
  private readonly geminiPath: string;
  private readonly maxOutputBytes: number | undefined;
  private readonly capacityPolicy: GeminiCapacityPolicyConfig | undefined;
  private readonly toolFreeProbe: GeminiToolFreeProbeDeps | undefined;

  constructor(options: GeminiCliIntelligenceProviderOptions) {
    this.geminiPath = options.geminiPath;
    this.maxOutputBytes = options.maxOutputBytes;
    this.capacityPolicy = options.capacityPolicy;
    this.toolFreeProbe = options.toolFreeProbe;
    // options.workingDirectory is intentionally not stored — one-shot judgment
    // calls carry their full context in the prompt and don't read cwd content.
  }

  /**
   * `noLocalTools: true` runs the call tool-free (geminiToolFreeProfile.ts): a deny-all admin policy, no extensions,
   * no MCP servers, the prompt on stdin from an empty scratch folder. When this machine cannot enforce that, the call
   * throws GeminiToolFreeUnavailableError BEFORE anything is spawned; it never falls back to the ordinary one-shot.
   */
  async evaluate(prompt: string, options?: IntelligenceOptions): Promise<string> {
    if (options?.noLocalTools !== true) return this.run(prompt, options, null);
    const support = await geminiSupportsToolFree(this.geminiPath, this.toolFreeProbe);
    if (!support.ok) throw new GeminiToolFreeUnavailableError(support.reason, support.detail);
    const scratch = createGeminiToolFreeScratch();
    try {
      return await this.run(prompt, options, scratch);
    } finally {
      scratch.cleanup();
    }
  }

  private async run(prompt: string, options: IntelligenceOptions | undefined, toolFree: { dir: string; policyPath: string } | null): Promise<string> {
    const model = resolveCliModelFlag(options?.model);
    let currentModel = model;
    const gate = getGeminiCapacityGate();
    if (!gate.allow) {
      throw new Error(
        `Gemini capacity deferred; retry after ${Math.ceil(gate.retryAfterMs / 1000)}s` +
          (gate.reason ? ` — ${gate.reason}` : ''),
      );
    }

    // Rule-1a analog: env allowlist + UNCONDITIONAL hard-delete of the
    // Google/Gemini billing vars (never inherit process.env wholesale).
    const childEnv = buildGeminiChildEnv();

    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
    const args = toolFree ? buildGeminiToolFreeArgv(currentModel, toolFree.policyPath) : buildGeminiOneShotArgv(currentModel, prompt);
    // Observable Intelligence: surface the model actually being run this attempt
    // (currentModel can change across capacity-retries) so the funnel records the
    // provider/model that produced the result.
    try { options?.onModel?.({ model: currentModel, framework: 'gemini-cli' }); } catch { /* @silent-fallback-ok: onModel is pure observability — a throw must never break the LLM path */ }
    const result = await spawnGeminiAndWait(this.geminiPath, args, {
      timeoutMs: options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      env: childEnv,
      ...(toolFree ? { cwd: toolFree.dir, stdin: prompt } : {}),
      ...(this.maxOutputBytes !== undefined ? { maxOutputBytes: this.maxOutputBytes } : {}),
    }).catch((err: Error & { stderr?: string }) => {
      // Generous stderr slice so the circuit breaker's rate-limit classifier
      // can see usage/limit language. Fail loudly so callers can fall back.
      const stderr = typeof err.stderr === 'string' ? err.stderr : '';
      throw new Error(
        `Gemini CLI error: ${err.message}` + (stderr ? ` — ${boundedHead(stderr, GEMINI_STDERR_MESSAGE_CHARS)}` : ''),
      );
    });

    if (result.exitCode !== 0) {
      // The benign `Loaded cached credentials` stderr line only appears on a
      // SUCCESSFUL (exit 0) call; a non-zero exit means a real failure.
      const message = `Gemini CLI exited ${result.exitCode}` +
        (result.stderr ? ` — ${boundedHead(result.stderr, GEMINI_STDERR_MESSAGE_CHARS)}` : '');
      // The capacity decision (retry / switch model / defer) reads the FULL
      // stderr, as the transport adapter's twin already does
      // (providers/adapters/gemini-cli/transport/oneShotCompletion.ts). It used to
      // read the 600-char head, so a quota or retry-after line printed after a
      // long preamble was invisible and the call failed instead of retrying.
      const capacity = decideGeminiCapacityPolicy({
        errorMessage: `${message}\n${result.stderr ?? ''}`,
        attempt,
        model: currentModel,
        config: this.capacityPolicy,
      });
      if (capacity.action === 'retry' && capacity.retryAfterMs !== undefined && options?.strictModelPin === true) {
        // One model attempt per call: a strict pin never sleeps and retries or swaps model here; the caller decides.
        // The hint is Gemini's own reset time. A model-switch decision's short pause is not a wait for THIS model,
        // so without a parsed reset time a switch carries no hint at all.
        const parsed = parseGeminiRetryAfterMs(`${message}\n${result.stderr ?? ''}`);
        const hintMs = parsed ?? (capacity.model === currentModel ? capacity.retryAfterMs : undefined);
        const hint = hintMs !== undefined ? `; retry after ${Math.ceil(hintMs / 1000)}s` : '';
        throw new Error(`Gemini capacity refused (strict pin, no retry)${hint} — ${message}`);
      }
      if (capacity.action === 'retry' && capacity.retryAfterMs !== undefined) {
        currentModel = capacity.model;
        attempt += 1;
        await sleep(capacity.retryAfterMs);
        continue;
      }
      if (capacity.action === 'defer' && capacity.retryAfterMs !== undefined) {
        recordGeminiCapacityDeferral({
          retryAfterMs: capacity.retryAfterMs,
          reason: capacity.reason ?? message,
          model: currentModel,
          quotaStateFile: this.capacityPolicy?.quotaStateFile,
        });
        throw new Error(
          `${capacity.reason}; retry after ${Math.ceil(capacity.retryAfterMs / 1000)}s — ${message}`,
        );
      }
      throw new Error(message);
    }

    return result.stdout.trim();
    }
  }
}
