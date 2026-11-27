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

import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { SafeFsExecutor } from './SafeFsExecutor.js';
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
  getGeminiCapacityGate,
  recordGeminiCapacityDeferral,
  type GeminiCapacityPolicyConfig,
} from '../providers/adapters/gemini-cli/observability/geminiCapacityPolicy.js';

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
   * The caller's project directory. Used to keep a trusted temporary review
   * outside the project. Ordinary evaluations inherit their previous cwd.
   */
  workingDirectory?: string;
  /** Optional override for the captured-output byte cap (per stream). */
  maxOutputBytes?: number;
  capacityPolicy?: GeminiCapacityPolicyConfig;
  /**
   * Pass `--skip-trust` on the one-shot ("Trust the current workspace for this
   * session"). gemini CLI >= ~0.40 refuses a headless run outside a trusted
   * folder with exit 55; the flag trusts the cwd for THIS invocation only — no
   * global gemini setting and no trust env var is touched. Off by default, so
   * only callers that opt in (today: the cross-model spec reviewer, which hands
   * the CLI a prompt and never a workspace to act on) change behaviour.
   *
   * Older CLIs (measured: 0.35.0) do not know the flag and their strict argv
   * parser exits 1 with `Unknown arguments: skip-trust`. Those CLIs also have
   * no trust gate, so on that exact refusal the call is retried ONCE without
   * the flag rather than regressing every agent still on an old gemini.
   */
  skipTrust?: boolean;
}

/** gemini's strict yargs refusal of a flag it predates (measured on 0.35.0). */
const UNKNOWN_SKIP_TRUST_RE = /Unknown arguments?:[^\n]*skip-?trust/i;

export class GeminiCliIntelligenceProvider implements IntelligenceProvider {
  private readonly geminiPath: string;
  private readonly maxOutputBytes: number | undefined;
  private readonly capacityPolicy: GeminiCapacityPolicyConfig | undefined;
  private readonly skipTrust: boolean;
  private readonly workingDirectory: string | undefined;

  constructor(options: GeminiCliIntelligenceProviderOptions) {
    this.geminiPath = options.geminiPath;
    this.skipTrust = options.skipTrust === true;
    this.maxOutputBytes = options.maxOutputBytes;
    this.capacityPolicy = options.capacityPolicy;
    this.workingDirectory = options.workingDirectory;
  }

  async evaluate(prompt: string, options?: IntelligenceOptions): Promise<string> {
    if (!this.skipTrust) return this.evaluateInDirectory(prompt, options);

    // The opt-in can trust only a fresh directory owned by this invocation.
    const root = realpathSync(tmpdir());
    for (const folder of [process.cwd(), this.workingDirectory]) {
      if (!folder) continue;
      const project = realpathSync(folder);
      if (dirname(project) === project) continue; // A filesystem root is not a project boundary.
      const fromProject = relative(project, root);
      if (!isAbsolute(fromProject) && fromProject !== '..' && !fromProject.startsWith(`..${sep}`)) {
        throw new Error('Gemini reviewer needs a temporary directory outside the working folder');
      }
    }
    const cwd = mkdtempSync(join(root, 'instar-gemini-review-'));
    try {
      return await this.evaluateInDirectory(prompt, options, cwd);
    } finally {
      try {
        SafeFsExecutor.safeRmSync(cwd, {
          recursive: true, force: true, operation: 'GeminiCliIntelligenceProvider:review-directory',
        });
      } catch (err) {
        // @silent-fallback-ok: logged, and cleanup cannot hide the CLI outcome.
        console.warn('[gemini-review] temporary directory cleanup failed:', err);
      }
    }
  }

  private async evaluateInDirectory(prompt: string, options?: IntelligenceOptions, cwd?: string): Promise<string> {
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
    let skipTrust = this.skipTrust;
    // eslint-disable-next-line no-constant-condition
    while (true) {
    const baseArgs = buildGeminiOneShotArgv(currentModel, prompt);
    const args = skipTrust ? ['--skip-trust', ...baseArgs] : baseArgs;
    // Observable Intelligence: surface the model actually being run this attempt
    // (currentModel can change across capacity-retries) so the funnel records the
    // provider/model that produced the result.
    try { options?.onModel?.({ model: currentModel, framework: 'gemini-cli' }); } catch { /* @silent-fallback-ok: onModel is pure observability — a throw must never break the LLM path */ }
    const result = await spawnGeminiAndWait(this.geminiPath, args, {
      timeoutMs: options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      env: childEnv,
      cwd,
      ...(this.maxOutputBytes !== undefined ? { maxOutputBytes: this.maxOutputBytes } : {}),
    }).catch((err: Error & { stderr?: string }) => {
      // Generous stderr slice so the circuit breaker's rate-limit classifier
      // can see usage/limit language. Fail loudly so callers can fall back.
      const stderr = typeof err.stderr === 'string' ? err.stderr : '';
      throw new Error(
        `Gemini CLI error: ${err.message}` + (stderr ? ` — ${boundedHead(stderr, GEMINI_STDERR_MESSAGE_CHARS)}` : ''),
      );
    });

    if (result.exitCode !== 0 && skipTrust && UNKNOWN_SKIP_TRUST_RE.test(result.stderr)) {
      // An old CLI that predates both the flag and the trust gate. Retry once
      // without it; `skipTrust` is now false so this branch cannot loop.
      skipTrust = false;
      continue;
    }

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
