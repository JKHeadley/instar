/**
 * CodexCliIntelligenceProvider — IntelligenceProvider using the OpenAI Codex CLI.
 *
 * Sibling of ClaudeCliIntelligenceProvider. Routes judgment calls through
 * `codex exec` for non-Claude installs. Same fast/balanced/capable tier
 * mapping the Codex adapter uses for first-class calls; same timeout
 * semantics; same fail-loudly behavior so callers can fall back.
 *
 * Provider-portability v1.0.0: this is the second IntelligenceProvider
 * implementation. Reviewers, sentinels, canaries, and JobReflector now
 * have a non-Claude path. The composition root picks the right
 * implementation based on the agent's configured framework.
 *
 * token-audit-completeness: by default calls run as `codex exec --json`
 * (streaming event parse → per-call token usage via onUsage; result read
 * ONLY from the --output-last-message file). The kill-switch
 * `intelligence.codexExecJson: false` (or env `INSTAR_CODEX_EXEC_JSON=0`)
 * restores the previous plain-output invocation byte-for-byte.
 */

import { codexToolFreeArgs } from './codexToolFreeProfile.js';
import { execFile } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IntelligenceProvider, IntelligenceOptions } from './types.js';
import {
  CODEX_CHATGPT_FALLBACK_MODEL,
  resolveCliModelFlag,
} from '../providers/adapters/openai-codex/models.js';
import { classifyCodexErrorMessage } from '../providers/adapters/openai-codex/observability/eventNormalizer.js';
import { codexModelForCliAsync } from './codexCapabilities.js';
import { KNOWN_CODEX_MODEL_IDS } from './ModelTierEscalation.js';
import {
  buildCodexChildEnv,
  spawnCodexExecJson,
  createCodexOutDir,
  cleanupCodexOutDir,
  maybeSweepStaleCodexOutDirs,
} from '../providers/adapters/openai-codex/transport/codexSpawn.js';
import { CodexUsageAccumulator } from '../providers/adapters/openai-codex/transport/codexUsageParser.js';
import { scrubForStore } from './durableSecretScrub.js';
import { AccountUsageLimitedError, NoEligibleLoginError } from './internalCallLogin.js';
import { execFailureWithoutCommand } from './safeErrorDetail.js';

const DEFAULT_TIMEOUT_MS = 30_000;

const INTELLIGENCE_SCRATCH_DIR_PREFIX = 'instar-codex-intel-scratch-';

/**
 * Fail-loudly ceiling for the --output-last-message file. The old execFile
 * path had a 1 MB maxBuffer; with that gone, an unbounded read into a string
 * is the replacement hazard — so the file is size-checked before read.
 */
const MAX_RESULT_FILE_BYTES = 16 * 1024 * 1024;

let cachedScratchDir: string | null = null;

/**
 * Lazily create and return an EMPTY scratch directory used as the `--cd`
 * for every judgment call.
 *
 * Running `codex exec` in the agent's project directory loads the full
 * ~26 KB `AGENTS.md` identity AND fires the project's `.codex/hooks.json`
 * hooks (session_start / user_prompt_submit / stop) on every call — turning
 * a one-word classification into a full agent boot. An empty, hook-free
 * scratch dir gives these calls the clean-notepad guarantee that
 * `ClaudeCliIntelligenceProvider` gets via `--setting-sources user`:
 * no project doc, and no project hooks.
 *
 * SECURITY (why mkdtemp, not a fixed name): Codex discovers hooks by walking
 * UP from the cwd and fires any `.codex/hooks.json` it finds — and
 * `project_doc_max_bytes=0` does NOT cover hooks. On Linux `os.tmpdir()` is
 * the world-writable `/tmp`, so a fixed, guessable dir name could be
 * pre-created (or symlinked) by another local user with a planted
 * `.codex/hooks.json`, re-introducing hook execution under our identity.
 * `mkdtempSync` defeats this: it appends an unguessable random suffix, creates
 * the dir with mode 0700 owned by this process, and refuses to follow a
 * pre-existing path — so nothing can be planted in the cwd these calls run in.
 *
 * The dir is re-verified each call: a tmp-reaper may delete it during a
 * long-lived process, so we recreate it if it has gone missing.
 *
 * NOTE: model output is NEVER written into or read from this dir — its
 * `existsSync` reuse branch does not re-verify ownership/mode. The
 * --output-last-message file lives in a fresh per-call dir instead
 * (createCodexOutDir).
 *
 * Bug (2026-05-26): ~1,550 such judgment spawns/day were re-injecting the
 * identity + firing session_start, causing notification spam and spawn-storm
 * delivery failures. Spec: CODEX-INTELLIGENCE-PROVIDER-CLEAN-CALL-SPEC.md.
 */
function resolveIntelligenceScratchDir(): string {
  if (cachedScratchDir && existsSync(cachedScratchDir)) return cachedScratchDir;
  cachedScratchDir = mkdtempSync(join(tmpdir(), INTELLIGENCE_SCRATCH_DIR_PREFIX));
  return cachedScratchDir;
}

/** Both recovery levers, named in every unknown-flag error (the kill-switch
 * contract: a recovery instruction that is false on the path emitting it is
 * a broken rollback contract). */
const EXEC_JSON_RECOVERY_LEVERS =
  'If this codex CLI predates --json/--output-last-message (< 0.20), disable exec-json mode via ' +
  '`intelligence.codexExecJson: false` in .instar/config.json or env INSTAR_CODEX_EXEC_JSON=0.';

/**
 * One line, at most 240 chars, secrets redacted — safe to carry inside a
 * thrown Error. Scrubs a 3,000-char window FIRST, then cuts, so a secret
 * straddling the cut is still recognised whole (same order as outputExcerpt).
 */
function boundedErrorEvent(message: string): string {
  return scrubForStore(message.replace(/\s+/g, ' ').trim().slice(0, 3_000), { maxBytes: 8_192 }).text.slice(0, 240);
}

function unknownFlagHint(stderrTail: string): string {
  return /unexpected argument|unrecognized option|unknown (option|flag)/i.test(stderrTail)
    ? ` ${EXEC_JSON_RECOVERY_LEVERS}`
    : '';
}

/** Env-only default for exec-json mode (default ON). Used when no config
 * closure was threaded (config-less construction sites keep a working
 * rollback lever). */
function execJsonEnvDefault(): boolean {
  return process.env.INSTAR_CODEX_EXEC_JSON !== '0';
}

let warnedConfigParseFailure = false;

/**
 * Build the per-call kill-switch resolver for construction sites that have a
 * project dir. Pinned closure body (spec): a TTL-cached (30 s) raw
 * `readFileSync` + `JSON.parse` of `.instar/config.json` reading ONLY
 * `intelligence.codexExecJson` — never `loadConfig()` (which drags a
 * synchronous SecretStore keychain execFileSync onto every judgment call),
 * and never a boot-time closure over the in-memory config object (no config
 * hot-reload exists, so it would never see a disk flip).
 *
 * Resolution order: the config key wins when the file parses AND the key is
 * present; otherwise — including parse/read failure — fall through to the
 * env lever (itself default-on). An operator hand-editing config under
 * pressure who leaves a JSON slip gets a once-per-process parse-failure
 * warning and a still-working env lever, not a silently-ignored kill-switch.
 * A config flip applies within 30 s, no restart.
 */
export function createCodexExecJsonConfigResolver(
  configPath: string = join(process.cwd(), '.instar', 'config.json'),
  ttlMs: number = 30_000,
): () => boolean {
  let cachedAt = 0;
  let cached: boolean | null = null;
  return () => {
    const now = Date.now();
    if (cached !== null && now - cachedAt < ttlMs) return cached;
    cachedAt = now;
    let raw: string | null = null;
    try {
      raw = readFileSync(configPath, 'utf-8');
    } catch {
      // @silent-fallback-ok: missing/unreadable config is NORMAL for
      // config-less installs — resolution falls through to the env lever
      // below, which is the designed default, not a degradation
      raw = null;
    }
    if (raw !== null) {
      try {
        const parsed = JSON.parse(raw) as { intelligence?: { codexExecJson?: unknown } };
        const v = parsed?.intelligence?.codexExecJson;
        if (typeof v === 'boolean') {
          cached = v;
          return v;
        }
      } catch (err) {
        // @silent-fallback-ok: NOT silent — warns once per process; an
        // operator JSON slip keeps a working env lever instead of a
        // silently-ignored kill-switch (the spec's pinned resolution order)
        if (!warnedConfigParseFailure) {
          warnedConfigParseFailure = true;
          console.warn(
            `[CodexCliIntelligenceProvider] .instar/config.json failed to parse (${(err as Error).message}) — ` +
              `intelligence.codexExecJson unavailable; falling back to env INSTAR_CODEX_EXEC_JSON`,
          );
        }
      }
    }
    cached = execJsonEnvDefault();
    return cached;
  };
}

// ── usage-parse drift tripwire ──────────────────────────────────────────────
//
// Emission is gated to ONCE PER PROCESS LIFETIME (module-level flag):
// DegradationReporter's legacy path files an external feedback report per
// event with no feedback-side cooldown, so an hourly emission would spam the
// maintainer webhook ~24×/day/machine forever (P17). Once-per-boot is
// sufficient: the durable, always-current surface is usageCoverage in
// /metrics/features, not the event. The feature string is a FIXED CONSTANT —
// it is the Telegram dedup key, and a fixed constant prevents the P17
// unique-source dodge.
const CODEX_USAGE_DRIFT_FEATURE = 'codex-usage-parse-drift';
let emittedUsageDrift = false;

function emitUsageDriftOnce(reasons: string[]): void {
  if (emittedUsageDrift) return;
  emittedUsageDrift = true;
  // Lazy import keeps the provider constructible in contexts where the
  // monitoring layer isn't initialized (CLI one-shots).
  void import('../monitoring/DegradationReporter.js')
    .then(({ DegradationReporter }) => {
      DegradationReporter.getInstance().report({
        feature: CODEX_USAGE_DRIFT_FEATURE,
        primary: 'codex exec --json per-call token usage parsed into the feature metrics ledger',
        fallback: 'call completed but token usage was not (fully) recorded',
        reason: reasons.join(','),
        impact:
          'codex-routed calls may be token-blind in /metrics/features (usageCoverage shows the live ratio)',
      });
    })
    .catch(() => {
      /* @silent-fallback-ok: drift reporting must never break the judgment path */
    });
}

/** Test-only seam. */
export function _resetUsageDriftEmissionForTest(): void {
  emittedUsageDrift = false;
  warnedConfigParseFailure = false;
}

/**
 * Parse one `codex exec --json` line for the two fields the exec-json result
 * path needs to settle EARLY under the codex 0.144 shutdown-linger regression
 * (see codexSpawn.ts `settleOnTerminalLine`): the agent's final answer text
 * (`item.completed` → `agent_message` → `text`) and whether the turn terminally
 * completed (`turn.completed`).
 *
 * SECURITY / SIGNAL-vs-AUTHORITY: this is a TYPED, top-level `JSON.parse` with
 * explicit shape checks — the SAME trust surface the usage parser already
 * applies to `turn.completed.usage` (never substring/regex matching, which
 * model content embedded in a string field could match). The `agent_message`
 * `text` field is codex's OWN structured final-answer channel — it carries the
 * IDENTICAL bytes codex writes to `--output-last-message` (codex writes that
 * file FROM the same last message). It is used as the result ONLY on the
 * early-terminal-settle path (when the child lingered past the grace and the
 * file has not yet been written); a promptly-exiting CLI still reads the file
 * as the authority, unchanged.
 */
function tryParseCodexResultEvent(
  line: string,
): { agentMessageText?: string; turnCompleted?: boolean; errorMessage?: string } | null {
  const t = line.trim();
  if (!t.startsWith('{') || !t.endsWith('}')) return null;
  // Perf pre-filter — decides only whether to ATTEMPT the parse; it cannot
  // extract values (extraction is strictly the top-level JSON.parse below).
  if (!t.includes('turn.completed') && !t.includes('agent_message') && !t.includes('"error"') && !t.includes('turn.failed')) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(t);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  if (p['type'] === 'turn.completed') return { turnCompleted: true };
  // In --json mode codex reports WHY a run failed on stdout, not stderr: a
  // top-level `error` event (`{"type":"error","message":…}`) or a
  // `turn.failed` carrying `error.message` (e.g. "exceeded retry limit, last
  // status: 429 Too Many Requests"). Without this the thrown Error read only
  // "exit 1" — the 2026-10-14 four-day sorter pause looked like a mystery.
  if (p['type'] === 'error' && typeof p['message'] === 'string') return { errorMessage: p['message'] };
  if (p['type'] === 'turn.failed') {
    const err = p['error'];
    if (typeof err === 'object' && err !== null && typeof (err as Record<string, unknown>)['message'] === 'string') {
      return { errorMessage: (err as Record<string, unknown>)['message'] as string };
    }
  }
  if (p['type'] === 'item.completed') {
    const item = p['item'];
    if (
      typeof item === 'object' &&
      item !== null &&
      (item as Record<string, unknown>)['type'] === 'agent_message' &&
      typeof (item as Record<string, unknown>)['text'] === 'string'
    ) {
      return { agentMessageText: (item as Record<string, unknown>)['text'] as string };
    }
  }
  return null;
}

export interface CodexCliIntelligenceProviderOptions {
  /** Absolute path to the `codex` CLI binary. */
  codexPath: string;
  /**
   * Optional sandbox mode. Defaults to `read-only` — judgment calls
   * should never need to write to disk; if they do, the caller has a
   * design problem, not a sandbox problem.
   */
  sandboxMode?: 'read-only' | 'workspace-write' | 'danger-full-access';
  /**
   * Retained for API compatibility. NOTE: this is intentionally NOT used as
   * the `codex exec --cd` for judgment calls. Those always run in an empty
   * instar-managed scratch dir (see `resolveIntelligenceScratchDir`) so the
   * agent's project identity + hooks never load. These calls don't depend on
   * cwd content, so ignoring this value is safe.
   */
  workingDirectory?: string;
  /**
   * Per-call kill-switch read for exec-json mode (token-audit-completeness).
   * The IntelligenceRouter caches built providers, so a PER-CALL closure read
   * is what survives that caching. Construction sites with config thread
   * `createCodexExecJsonConfigResolver()`; absent the closure, the provider
   * resolves env `INSTAR_CODEX_EXEC_JSON !== '0'` so config-less sites keep a
   * working rollback lever.
   */
  resolveExecJson?: () => boolean;
  /**
   * Optional per-call resolver naming WHICH pool account this call runs on.
   *
   * Internal Codex calls have never chosen an account: the child inherits the
   * ambient `CODEX_HOME`, so every one of them lands on the default login. That
   * is why "swap a degrading Codex session onto the other Codex account" has no
   * mechanism behind it for internal calls — there is only ever one account in
   * play, and nothing records which.
   *
   * This supplies the missing degree of freedom. It is a per-call CLOSURE, not a
   * constructor value, for the same reason `resolveExecJson` is: the router
   * caches built providers, so a value captured at construction would freeze the
   * first answer forever.
   *
   * ABSENT OR NULL ⇒ ambient behaviour, byte-identical to today. The account is
   * only ever narrowed when a caller deliberately supplies one, so wiring this
   * is a separate, deliberate act — nothing changes by adding the capability.
   *
   * The resolver must not throw; if it does, the call falls back to ambient
   * rather than failing, because losing every internal Codex call would be
   * strictly worse than losing account selection for one of them.
   */
  resolveAccount?: (check?: CodexShortCheck) => CodexCallAccount | null;
  /**
   * Optional observer for per-account health: reports how each call actually
   * went, so "is THIS account unwell" has a measurement behind it.
   *
   * Instar records LLM metrics against the COMPONENT that asked, never the
   * account that answered — the right shape for cost, the wrong shape for a
   * degradation trigger. This supplies the missing dimension.
   *
   * Called ONLY when an account was actually named. With no account there is
   * nothing to attribute a sample to, and attributing it to "the default" would
   * invent a measurement. Must not throw; a throwing observer is swallowed
   * rather than allowed to break the call it is measuring.
   */
  onCallObserved?: (sample: CodexCallSample) => void;
}

/** One internal Codex call, as reported to `onCallObserved`. */
export interface CodexCallSample {
  accountId: string;
  latencyMs: number;
  ok: boolean;
  /** True when the call failed because that account hit its Codex usage limit (CMT-2876). */
  usageLimited?: boolean;
  /** The model, for a short check only: a long call is slow by nature and says nothing about the account. */
  shortCheckModel?: string;
  /** The call failed because its time ran out: a deadline, not another error or a cancelled call. */
  timedOut?: boolean;
  /** Handed back from the pick (CodexCallAccount.tryToken). */
  tryToken?: object;
}

/** What the account pick needs to know about a short check. */
export interface CodexShortCheck {
  /** The model that will really run. */
  model: string;
  /** Never answer with `useLightModel`: the model is pinned, or it is the light one already. */
  keepModel?: boolean;
}

/**
 * True when a failed Codex call's error text says the account hit its usage limit
 * ("You've hit your usage limit…", `usage_limit_reached`). Narrow on purpose: a 429 or
 * a timeout says nothing about the account being walled, so it never moves a call.
 */
export function isCodexUsageLimitMessage(message: string): boolean {
  return /usage[ _-]?limit/i.test(message);
}

/** Below this much of the call's deadline left, a usage-limit retry is not attempted. */
const USAGE_LIMIT_RETRY_MIN_MS = 5_000;

/** Which pool account an internal Codex call should run under. */
export interface CodexCallAccount {
  /** Pool account id — recorded so a later reading can be attributed to it. */
  accountId: string;
  /** That account's credential slot; becomes the child's `CODEX_HOME`. */
  configHome: string;
  /**
   * Force the subscription-only child (file credentials, no proxy or key escape hatch), as
   * `requiredRoute` does. The provider sets it on its usage-limit failover attempt so that
   * attempt runs on the selected account and nowhere else (CMT-2876).
   */
  subscriptionOnly?: boolean;
  /** Two different accounts just ran out of time on the requested model (codexAccountSpeed.ts). */
  useLightModel?: boolean;
  /** This call is the one that tries a login after its rest; the sample hands the token back. */
  tryToken?: object;
}

/** True when this attempt must use the subscription account's file credentials only. */
function isSubscriptionOnly(options: IntelligenceOptions | undefined, account: CodexCallAccount | null): boolean {
  return options?.singleSubscription === true || options?.requiredRoute !== undefined || account?.subscriptionOnly === true;
}

/** A check that gives itself no more than the usual time. */
function isShortCheck(options: IntelligenceOptions | undefined): boolean {
  return (options?.timeoutMs ?? DEFAULT_TIMEOUT_MS) <= DEFAULT_TIMEOUT_MS;
}

/** Plain-mode errors whose child was stopped by its own time limit. Their text does not say so. */
const plainTimeouts = new WeakSet<object>();

/**
 * True when a deadline ended the call: the program's own limit, or the caller's signal with the
 * standard `TimeoutError` reason. A caller that simply cancels gives no such reason.
 */
function ranOutOfTime(error: unknown, signal: AbortSignal | undefined): boolean {
  if (signal?.aborted) return (signal.reason as { name?: unknown } | undefined)?.name === 'TimeoutError';
  return error instanceof Error && (error.name === 'CodexExecJsonTimeoutError' || plainTimeouts.has(error));
}

/** The neutral account-scoped wall: the breaker records it without opening (CMT-2876). */
function poolAccountWalled(cause: unknown): AccountUsageLimitedError {
  return Object.assign(new AccountUsageLimitedError(), { cause });
}

export class CodexCliIntelligenceProvider implements IntelligenceProvider {
  /**
   * Whether the login a call would use now has a stored subscription sign-in. Codex starts whenever
   * its program is installed, so without this a signed-out Codex took a call that may run only once.
   */
  get singleSubscription(): boolean {
    try {
      const home = this.accountForCall()?.configHome || process.env.CODEX_HOME || join(homedir(), '.codex');
      const auth = JSON.parse(readFileSync(join(home, 'auth.json'), 'utf8')) as { tokens?: { access_token?: unknown; refresh_token?: unknown } };
      return [auth?.tokens?.access_token, auth?.tokens?.refresh_token].some((t) => typeof t === 'string' && t.length > 0);
    } catch {
      return false; // @silent-fallback-ok: no readable login, or every account is resting, means "cannot serve now"
    }
  }
  readonly frameworkId = 'codex-cli';
  private readonly codexPath: string;
  /** @see CodexCliIntelligenceProviderOptions.resolveAccount */
  private readonly resolveAccount: ((check?: CodexShortCheck) => CodexCallAccount | null) | undefined;
  /** @see CodexCliIntelligenceProviderOptions.onCallObserved */
  private readonly onCallObserved: ((sample: CodexCallSample) => void) | undefined;
  private readonly sandboxMode: 'read-only' | 'workspace-write' | 'danger-full-access';
  private readonly resolveExecJson: () => boolean;

  /**
   * Resolve the account for this call, or null for ambient.
   *
   * Never throws: a broken resolver degrades to the ambient default rather than
   * failing the call. Losing account SELECTION is a small loss; losing every
   * internal Codex call is not.
   */
  private accountForCall(options?: IntelligenceOptions, check?: CodexShortCheck): CodexCallAccount | null {
    // A per-call override wins over the provider's resolver. The failure tail uses
    // it to retry ONE call on the sibling account — a decision that belongs to that
    // attempt, not to the provider, and that a provider-level closure cannot express.
    const override = options?.accountOverride;
    if (options?.requiredRoute && !override) {
      throw new Error('CodexCliIntelligenceProvider: required subscription account missing');
    }
    if (options?.requiredRoute && override &&
      (typeof override.accountId !== 'string' || override.accountId.length === 0 ||
        typeof override.configHome !== 'string' || override.configHome.length === 0)) {
      throw new Error('CodexCliIntelligenceProvider: invalid required account override');
    }
    if (override && typeof override.configHome === 'string' && override.configHome.length > 0) {
      return { accountId: override.accountId, configHome: override.configHome };
    }
    if (!this.resolveAccount) return null;
    try {
      const a = this.resolveAccount(isShortCheck(options) ? check : undefined);
      if (!a || typeof a.configHome !== 'string' || a.configHome.length === 0) return null;
      return a;
    } catch (error) {
      // CMT-2876: every pool account is held after a usage-limit reply. That is a pooled
      // wall, not "selection is off": running ambient would hit the same wall and open the
      // shared breaker, so the neutral no-eligible refusal goes to the caller instead.
      if (error instanceof NoEligibleLoginError) throw error;
      /* @silent-fallback-ok: degrade to ambient. Documented on the option; the
         alternative is failing calls that would otherwise have succeeded. */
      return null;
    }
  }

  constructor(options: CodexCliIntelligenceProviderOptions) {
    this.codexPath = options.codexPath;
    this.sandboxMode = options.sandboxMode ?? 'read-only';
    this.resolveExecJson = options.resolveExecJson ?? execJsonEnvDefault;
    this.resolveAccount = options.resolveAccount;
    this.onCallObserved = options.onCallObserved;
    // options.workingDirectory is intentionally NOT stored: judgment calls
    // always run in an empty scratch dir (resolveIntelligenceScratchDir), so
    // the agent's project identity + hooks never load. The option is retained
    // on the type for API compatibility (the factory still forwards it).
    try {
      if (!this.resolveExecJson()) {
        console.warn(
          '[CodexCliIntelligenceProvider] codex exec-json disabled — codex calls are token-blind ' +
            '(usageCoverage for codex-cli will read 0)',
        );
      }
    } catch {
      /* @silent-fallback-ok: a throwing resolver must never block construction; evaluate() re-reads per call */
    }
  }

  /** Hygiene args shared by BOTH modes (clean-call spec; pinned by the
   * both-modes unit test). */
  private hygieneArgs(model: string, scratchDir: string, account: CodexCallAccount | null, noLocalTools = false, leaveNoRecord = false): string[] {
    return [
      // A read-only sandbox can still read local files, so a call carrying outside text
      // asks for no tools at all (docs/specs/ecosystem-idea-pipeline.md §1).
      // The tool-free profile also turns off web search, which Codex leaves on by default (SEC-175).
      ...(noLocalTools ? codexToolFreeArgs() : []),
      '--model',
      model,
      '--sandbox',
      this.sandboxMode,
      // Run judgment calls in an empty scratch dir, NOT the agent's project
      // dir. The project dir loads the full ~26 KB AGENTS.md identity AND
      // fires the project's .codex/hooks.json (session_start /
      // user_prompt_submit / stop) on every call. The scratch dir is the
      // Codex analog of ClaudeCliIntelligenceProvider's `--setting-sources
      // user`. See resolveIntelligenceScratchDir + the spec.
      '--cd',
      scratchDir,
      // Belt-and-suspenders: hard-disable project-doc (AGENTS.md) loading
      // even if a stray doc ever lands at or above the scratch path.
      '-c',
      'project_doc_max_bytes=0',
      // Reviewer/sentinel/canary calls are deterministic short prompts
      // that don't depend on the cwd being a trusted git repo. Codex
      // CLI's default behavior is to refuse to run when --cd points at
      // a non-git directory (it surfaces as
      //   "Not inside a trusted directory and --skip-git-repo-check was not specified")
      // which breaks every Codex-based agent whose state directory
      // isn't a git checkout. Skip the check — these calls are bounded
      // and never modify the cwd.
      '--skip-git-repo-check',
      // Codex otherwise saves every call as a session, prompt included: gigabytes nobody
      // resumes. A call on the ambient login stays saved: an agent without an account pool
      // reads its usage limits only from its newest saved session, and stops work without one.
      // A caller that asks for no record gets none on any login.
      ...(account || leaveNoRecord ? ['--ephemeral'] : []),
    ];
  }

  async evaluate(prompt: string, options?: IntelligenceOptions): Promise<string> {
    // Older-CLI safety: a CLI known to be below 0.166.0 runs the previous
    // GPT-6 id instead of a GPT-6.2 one. An unreadable version keeps the
    // requested id (the retirement self-heal below still catches a refusal),
    // and a strict pin is never swapped: its caller checks the exact id.
    const requestedModel = resolveCliModelFlag(options?.model);
    const askedModel = options?.strictModelPin
      ? requestedModel
      : await codexModelForCliAsync(requestedModel, this.codexPath, 'keep');
    // Resolve the account ONCE and thread it down, rather than re-reading it at
    // each spawn site. If the recorded account could differ from the account
    // actually used, the health gauge would be quietly wrong — and a gauge that
    // can disagree with reality is worse than no gauge, because a trigger would
    // act on it with confidence.
    const { account, model, fastPaused } = await this.pickForCall(options, askedModel);
    // Observable Intelligence: surface the resolved provider/model (and the account
    // that serves it, when one was named — CMT-2876) up front so the metrics funnel
    // attributes the call on every path (including failures and the plain mode,
    // which surfaces no token usage).
    this.reportModel(options, model, account, fastPaused);

    let execJson: boolean;
    try {
      execJson = options?.singleSubscription || this.resolveExecJson();
    } catch {
      execJson = execJsonEnvDefault(); // a throwing resolver must not take the call down
    }

    const startedAtMs = Date.now();
    try {
      return await this.observedAttempt(prompt, options, model, execJson, account);
    } catch (error) {
      // CMT-2876: a usage-limit reply on the account the resolver picked fails over ONCE
      // to another account. The observer above has already been told this account is
      // usage-limited (the server holds it out of the pick), so re-resolving names a
      // different account or none. Without this a gate call on a walled account fails
      // (and opens the shared breaker) while another Codex account has room.
      // Never for a caller-named account (accountOverride / requiredRoute): that choice
      // belongs to the caller. Never on ambient or the same account: same wall.
      if (options?.singleSubscription || !account || options?.accountOverride || options?.signal?.aborted) throw error;
      if (!isCodexUsageLimitMessage(error instanceof Error ? error.message : String(error))) throw error;
      // From here the pooled account is walled. Every way out that is not a successful
      // retry throws the neutral account-scoped error, so one account's limit never opens
      // the shared breaker for every call.
      const remainingMs = (options?.timeoutMs ?? DEFAULT_TIMEOUT_MS) - (Date.now() - startedAtMs);
      if (remainingMs < USAGE_LIMIT_RETRY_MIN_MS) throw poolAccountWalled(error);
      let picked: { account: CodexCallAccount | null; model: string; fastPaused: boolean } | null = null;
      try {
        picked = await this.pickForCall(options, model);
      } catch {
        /* @silent-fallback-ok: every other account is held too; reported as the wall below. */
      }
      const next = picked?.account;
      if (!picked || !next || next.accountId === account.accountId) throw poolAccountWalled(error);
      // The retry runs on the selected account only: file credentials and no proxy or key
      // escape hatch, exactly as a requiredRoute call (the metric names this account).
      const retryAccount: CodexCallAccount = { ...next, subscriptionOnly: true };
      this.reportModel(options, picked.model, retryAccount, fastPaused || picked.fastPaused);
      try {
        return await this.observedAttempt(prompt, { ...options, timeoutMs: remainingMs }, picked.model, execJson, retryAccount);
      } catch (retryError) {
        if (!options?.signal?.aborted &&
          isCodexUsageLimitMessage(retryError instanceof Error ? retryError.message : String(retryError))) {
          throw poolAccountWalled(retryError);
        }
        throw retryError;
      }
    }
  }

  /**
   * The account for the model that will really run. When two different accounts just ran out of
   * time on the asked model, the light one answers for a few minutes, and the pick is made again
   * for it: another account may be the slow one there. A pinned model is never replaced.
   */
  private async pickForCall(
    options: IntelligenceOptions | undefined,
    model: string,
  ): Promise<{ account: CodexCallAccount | null; model: string; fastPaused: boolean }> {
    const account = this.accountForCall(options, { model, keepModel: options?.strictModelPin === true });
    if (!account?.useLightModel) return { account, model, fastPaused: false };
    const light = await codexModelForCliAsync(resolveCliModelFlag('fast'), this.codexPath, 'keep');
    return { account: this.accountForCall(options, { model: light, keepModel: true }), model: light, fastPaused: light !== model };
  }

  /** onModel with the serving account. Pure observability: a throw never breaks the call. */
  private reportModel(
    options: IntelligenceOptions | undefined,
    model: string,
    account: CodexCallAccount | null,
    fastPaused = false,
  ): void {
    try {
      options?.onModel?.({ model, framework: 'codex-cli', ...(account ? { accountId: account.accountId } : {}), ...(fastPaused ? { fastPaused: true } : {}) });
    } catch { /* @silent-fallback-ok: onModel is pure observability — a throw must never break the LLM path */ }
  }

  /** One attempt on one account, reported to onCallObserved when an account was named. */
  private async observedAttempt(
    prompt: string,
    options: IntelligenceOptions | undefined,
    model: string,
    execJson: boolean,
    account: CodexCallAccount | null,
  ): Promise<string> {
    const startedAtMs = Date.now();
    let ok = false;
    let usageLimited = false;
    let timedOut = false;
    try {
      const result = await this.evaluateWithModelObserved(prompt, options, model, execJson, account);
      ok = true;
      return result;
    } catch (error) {
      usageLimited = isCodexUsageLimitMessage(error instanceof Error ? error.message : String(error));
      timedOut = ranOutOfTime(error, options?.signal);
      throw error;
    } finally {
      // Per-account health is recorded ONLY when an account was actually named.
      // With no account there is nothing to attribute the sample to, and
      // attributing it to "the default" would invent a measurement.
      if (account && this.onCallObserved) {
        try {
          this.onCallObserved({
            accountId: account.accountId,
            latencyMs: Date.now() - startedAtMs,
            ok,
            ...(usageLimited ? { usageLimited: true } : {}),
            ...(isShortCheck(options) ? { shortCheckModel: model } : {}),
            ...(timedOut ? { timedOut: true } : {}),
            ...(account.tryToken ? { tryToken: account.tryToken } : {}),
          });
        } catch {
          /* @silent-fallback-ok: observation is a gauge. A throwing observer must
             never break the call it is measuring. */
        }
      }
    }
  }

  /** The pre-existing evaluate body: model-retirement self-heal around the call. */
  private async evaluateWithModelObserved(
    prompt: string,
    options: IntelligenceOptions | undefined,
    model: string,
    execJson: boolean,
    account: CodexCallAccount | null,
  ): Promise<string> {
    try {
      return await this.evaluateWithModel(prompt, options, model, execJson, account);
    } catch (error) {
      if (
        !options?.singleSubscription && !options?.strictModelPin &&
        model !== CODEX_CHATGPT_FALLBACK_MODEL &&
        classifyCodexErrorMessage((error as Error).message) === 'unsupported' &&
        KNOWN_CODEX_MODEL_IDS.includes(CODEX_CHATGPT_FALLBACK_MODEL)
      ) {
        // @silent-fallback-ok — deliberate, bounded self-heal for Codex's
        // exact ChatGPT-account model-retirement signature. The retry uses a
        // live-verified known-good floor and is never recursively retried.
        try { options?.onModel?.({ model: CODEX_CHATGPT_FALLBACK_MODEL, framework: 'codex-cli' }); } catch { /* @silent-fallback-ok: onModel is pure observability */ }
        return this.evaluateWithModel(
          prompt,
          options,
          CODEX_CHATGPT_FALLBACK_MODEL,
          execJson,
          account,
        );
      }
      throw error;
    }
  }

  private evaluateWithModel(
    prompt: string,
    options: IntelligenceOptions | undefined,
    model: string,
    execJson: boolean,
    account: CodexCallAccount | null,
  ): Promise<string> {
    return execJson
      ? this.evaluateExecJson(prompt, options, model, account)
      : this.evaluatePlain(prompt, options, model, account);
  }

  /**
   * Kill-switch path — the pre-exec-json invocation, byte-for-byte (result
   * semantics included: stdout.trim(), empty answer resolves '').
   *
   * SECURITY NOTE (disclosed tradeoff, not a regression): this legacy path
   * passes the prompt as a positional argv element (ps-visible to local
   * users) and execFile's error.message embeds the full command line —
   * including the prompt — into thrown Errors. The exec-json path fixes
   * both (prompt via stdin; errors carry only a bounded stderr tail).
   * Flipping the kill-switch therefore re-opens this pre-existing
   * prompt-disclosure channel in addition to going token-blind.
   */
  private async evaluatePlain(
    prompt: string,
    options: IntelligenceOptions | undefined,
    model: string,
    account: CodexCallAccount | null,
  ): Promise<string> {
    const scratchDir = resolveIntelligenceScratchDir();
    if (options?.signal?.aborted || (options?.launchGuard && !(await options.launchGuard()))) throw new Error('CodexCliIntelligenceProvider: launch guard refused');

    return new Promise((resolve, reject) => {
      const args = [
        'exec',
        ...(account && isSubscriptionOnly(options, account) ? ['-c', 'cli_auth_credentials_store="file"'] : []),
        ...this.hygieneArgs(model, scratchDir, account, options?.noLocalTools === true, options?.leaveNoRecord === true),
        // Pass the prompt as a positional arg. Codex CLI reads stdin
        // for very long prompts but the positional path is fine for the
        // narrow prompts reviewers/sentinels send (a few hundred tokens
        // at most).
        prompt,
      ];

      // Spec 12 Rule 1a — Codex spawns MUST use the allowlist-built env,
      // never inherit `process.env` wholesale. The previous {...process.env}
      // approach leaked OPENAI_API_KEY into the Codex child whenever any
      // process in echo's env happened to set it (e.g., a sibling agent's
      // test fixture), silently billing the wrong account. This callsite
      // was missed in the cycle 1.1 audit (caught by the fresh second-pass
      // reviewer); routing through buildCodexChildEnv closes it.
      //
      // CLAUDECODE / CLAUDE_SESSION_ID are not in the allowlist so they
      // are dropped automatically — the prior explicit deletes are now
      // redundant but the hygiene intent is preserved by the allowlist.
      const childEnv = buildCodexChildEnv(
        account ? { codexHome: account.configHome, subscriptionOnly: isSubscriptionOnly(options, account) }
          : { subscriptionOnly: isSubscriptionOnly(options, null) },
      );

      if (options?.signal?.aborted) {
        reject(new Error('CodexCliIntelligenceProvider: launch guard refused'));
        return;
      }

      let aborted = false;
      let forceKillTimer: ReturnType<typeof setTimeout> | undefined;
      const child = execFile(
        this.codexPath,
        args,
        {
          // Honor a caller-supplied per-call budget (IntelligenceOptions.timeoutMs);
          // fall back to the 30s default so every caller that omits it is unchanged.
          timeout: options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
          maxBuffer: 1024 * 1024,
          env: childEnv,
        },
        (error, stdout, stderr) => {
          options?.signal?.removeEventListener('abort', onAbort);
          if (forceKillTimer) clearTimeout(forceKillTimer);
          // execFile invokes its callback after the child has closed. Retain
          // the caller's capacity slot until then, even if SIGTERM was ignored.
          if (aborted) {
            reject(new Error('Codex CLI call aborted'));
            return;
          }
          if (error) {
            // Generous stderr slice so the circuit breaker's rate-limit
            // classifier can see usage/limit language past the first 200 chars.
            // The prompt is a positional argv element here, so execFile's
            // "Command failed: <command line>" message carries it: keep only
            // the exit values from that part (stderr stays for the classifier).
            const failure = new Error(
              `Codex CLI error: ${execFailureWithoutCommand(error)}` +
                (stderr ? ` — ${stderr.slice(0, 600)}` : ''),
            );
            // execFile kills its child for two reasons only: the time limit and too much output.
            if (error.killed && String(error.code) !== 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') plainTimeouts.add(failure);
            reject(failure);
            return;
          }
          resolve(stdout.trim());
        },
      );
      const onAbort = (): void => {
        if (aborted) return;
        aborted = true;
        child.kill('SIGTERM');
        forceKillTimer = setTimeout(() => child.kill('SIGKILL'), 2_000);
        forceKillTimer.unref();
      };
      options?.signal?.addEventListener('abort', onAbort, { once: true });
      if (options?.signal?.aborted) onAbort();

      // Stdin must be explicitly closed or Codex hangs waiting for EOF
      // even when the prompt was passed as a positional. Same bug class
      // we fixed in the openai-codex adapter's transport/codexSpawn.ts.
      child.stdin?.end();
    });
  }

  /**
   * Default path — `codex exec --json` with streaming usage parse. The
   * result is read from the --output-last-message file, AND ONLY from there
   * (stdout events never become the result: injection surface; Signal vs
   * Authority — events are observability signal, the file is the authority).
   */
  private async evaluateExecJson(
    prompt: string,
    options: IntelligenceOptions | undefined,
    model: string,
    account: CodexCallAccount | null,
  ): Promise<string> {
    const scratchDir = resolveIntelligenceScratchDir();
    const outDir = createCodexOutDir();
    // Pinned ABSOLUTE: a relative path would resolve against --cd — i.e.
    // into the long-lived cached scratch dir, which must never hold model
    // output. createCodexOutDir returns an absolute mkdtemp path.
    const outFile = join(outDir, 'last-message.txt');
    const acc = new CodexUsageAccumulator();
    let exitedZero = false;
    // The LAST `error` / `turn.failed` message seen on stdout — the only place
    // codex says WHY a --json run failed (stderr is empty); carried into the
    // thrown Error, bounded + scrubbed, when the child exits non-zero.
    let lastErrorEvent: string | null = null;
    // Early-terminal-settle capture (codex 0.144 shutdown-linger regression):
    // codex writes --output-last-message and exits ~16-30s AFTER emitting
    // turn.completed, which trips the 30s timeout on an ALREADY-COMPLETED call.
    // We capture the agent's final answer from the structured event stream so
    // the call can settle on the result it already holds. See
    // spawnCodexExecJson `settleOnTerminalLine` + `tryParseCodexResultEvent`.
    let agentMessageText: string | null = null;
    let sawTerminalTurn = false;

    try {
      const args = [
        'exec',
        ...(options?.singleSubscription ? ['-c', 'forced_login_method="chatgpt"', '-c', 'model_provider="openai"'] : []),
        ...((account || options?.singleSubscription) && isSubscriptionOnly(options, account) ? ['-c', 'cli_auth_credentials_store="file"'] : []),
        '--json',
        '--output-last-message',
        outFile,
        ...this.hygieneArgs(model, scratchDir, account, options?.noLocalTools === true, options?.leaveNoRecord === true),
        // The prompt moves OFF argv in --json mode (argv is world-readable
        // via `ps`; macOS ARG_MAX ~1 MB would hard-fail large prompts). The
        // positional becomes `-` and the prompt is written to stdin.
        '-',
      ];

      if (options?.signal?.aborted) throw new Error('CodexCliIntelligenceProvider: launch guard refused');
      const launchAllowed = !options?.launchGuard || await options.launchGuard();
      if (options?.signal?.aborted || !launchAllowed) {
        throw new Error('CodexCliIntelligenceProvider: launch guard refused');
      }
      const result = await spawnCodexExecJson(this.codexPath, args, {
        timeoutMs: options?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
        signal: options?.signal,
        env: buildCodexChildEnv(
          account ? { codexHome: account.configHome, subscriptionOnly: isSubscriptionOnly(options, account) }
            : { subscriptionOnly: isSubscriptionOnly(options, null) },
        ), // Spec 12 Rule 1a — both modes
        prompt,
        onLine: (line) => {
          acc.feedLine(line);
          const ev = tryParseCodexResultEvent(line);
          if (ev?.agentMessageText != null) agentMessageText = ev.agentMessageText;
          if (ev?.turnCompleted) sawTerminalTurn = true;
          if (ev?.errorMessage != null) lastErrorEvent = ev.errorMessage;
        },
        onOversizedLine: () => acc.noteOversizedDiscard(),
        // Settle EARLY once the terminal turn completed AND we hold its final
        // message — the codex 0.144 process may then linger ~16-30s before
        // writing the file and exiting. Requiring BOTH signals means a turn
        // that produced no message never early-settles (it falls through to
        // the file/exit path below), and a turn.failed (never turn.completed)
        // is still a genuine failure.
        settleOnTerminalLine: () => sawTerminalTurn && agentMessageText !== null,
      });

      if (result.terminalCompletion) {
        // The turn terminally completed and we hold its result via the
        // structured agent_message event; the child was reaped instead of
        // waiting for codex 0.144 to write the file and exit (which trips the
        // timeout on an already-completed call and holds the spawn-cap slot).
        // The turn completed successfully → finalize usage as a success.
        exitedZero = true;
        return (agentMessageText ?? '').trim();
      }

      if (result.exitCode === 0) exitedZero = true;
      if (result.exitCode !== 0) {
        // Bounded stderr tail plus the LAST error/turn.failed message from the
        // event stream (bounded + secret-scrubbed) — JSONL payloads are never
        // concatenated wholesale into thrown Errors.
        throw new Error(
          `Codex CLI error (exec --json, exit ${result.exitCode})` +
            (result.stderrTail ? ` — ${result.stderrTail}` : '') +
            (lastErrorEvent ? ` — last event: ${boundedErrorEvent(lastErrorEvent)}` : '') +
            unknownFlagHint(result.stderrTail),
        );
      }

      // Result extraction — file only. Missing file after exit 0 rejects:
      // resolving '' would silently mask --output-last-message argument rot,
      // the worse failure (documented asymmetry vs plain mode's empty '').
      let size: number;
      try {
        size = statSync(outFile).size;
      } catch {
        throw new Error(
          'Codex CLI error: --output-last-message file missing after exit 0 ' +
            '(possible argument rot in the codex CLI).' +
            ` ${EXEC_JSON_RECOVERY_LEVERS}`,
        );
      }
      if (size > MAX_RESULT_FILE_BYTES) {
        throw new Error(
          `Codex CLI error: result file is ${size} bytes (cap ${MAX_RESULT_FILE_BYTES}) — refusing unbounded read`,
        );
      }
      // Empty-after-trim with exit 0 resolves '' (mode-equivalent with plain).
      return readFileSync(outFile, 'utf-8').trim();
    } finally {
      // Usage accounting runs BEFORE evaluate()'s promise settles (async
      // finally semantics), so the funnel's error row carries already-burned
      // tokens even on timeout/reject. onUsage fires exactly once whenever
      // usage was parsed — independent of whether the call succeeded.
      try {
        const { usage, driftReasons } = acc.finalize({ success: exitedZero });
        if (usage) {
          try {
            options?.onUsage?.({
              inputTokens: usage.inputTokens,
              outputTokens: usage.outputTokens,
              cachedTokens: usage.cachedTokens,
              // Unified usage ledger (Slice 2): Codex input_tokens includes cached input.
              detail: {
                // An unsaved call has no session file. Naming its id would leave the usage
                // ledger waiting for one: an open pair per call, re-read on every round.
                sessionId: account ? null : acc.threadId,
                input: Math.max(0, usage.inputTokens - (usage.cachedTokens ?? 0)),
                cacheRead: usage.cachedTokens ?? null,
                cacheWrite: null,
                output: usage.outputTokens,
                reasoning: null,
                reportedUsd: null,
                reportedBasis: null,
              },
            });
          } catch {
            /* @silent-fallback-ok: onUsage is pure observability */
          }
        }
        if (driftReasons.length > 0) emitUsageDriftOnce(driftReasons);
      } finally {
        // finally-cleanup covers ALL outcomes; the bounded stale sweep is the
        // crashed-process backstop. Fire-and-forget — never awaited.
        cleanupCodexOutDir(outDir);
        maybeSweepStaleCodexOutDirs();
      }
    }
  }
}
