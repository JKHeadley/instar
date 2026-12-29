/**
 * frameworkSessionLaunch — per-framework launch arg builders for
 * Instar-managed tmux sessions.
 *
 * Provider-portability v1.0.0: before this module, `SessionManager`
 * hardcoded the Claude CLI's flag set directly inline (Telegram-driven
 * interactive sessions used `claude --dangerously-skip-permissions
 * [--resume <id>]`). That left Codex sessions and future frameworks
 * unreachable from the Telegram topic flow.
 *
 * Adding a framework: implement a builder below and register it in
 * `BUILDERS`. The exhaustiveness check in `buildInteractiveLaunch`
 * forces a compile error if a case is missed.
 */

import { jobModeSettingsJson } from '../scheduler/jobModeLaunch.js';
import { isSafeSessionRef } from './claudeResumeTranscript.js';
import { CODEX_TOOL_TIMEOUT_SEC } from './threadlineMcpSpawn.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IntelligenceFramework } from './intelligenceProviderFactory.js';
import type { LaunchFeature, LaunchDrop, LaunchAdvisorModel, LaunchCodeMode } from './types.js';
import { clampCodeMode, CODE_MODE_ENV } from './jobCodeMode.js';
export { CODE_MODE_SETTINGS, CODE_MODE_ENV, CODE_MODE_CONSENT_FLAGS, clampCodeMode } from './jobCodeMode.js';
import { clampAdvisorModel } from './advisorModel.js';
export { ADVISOR_MODELS, clampAdvisorModel } from './advisorModel.js';
import { codexSupportsHookTrustBypass } from './codexCapabilities.js';
import { GROK_ONESHOT_DENIED_TOOLS } from '../providers/adapters/grok-build/transport/grokSpawn.js';
import { resolveGrokBinaryPath } from '../providers/adapters/grok-build/config.js';
import { resolveAgyBinaryPath } from '../providers/adapters/antigravity-cli/config.js';
import { AGY_FORBIDDEN_ENV_VARS } from '../providers/adapters/antigravity-cli/policy.js';
import { buildAgyInteractiveCommand } from '../providers/adapters/antigravity-cli/transport/agyInteractive.js';
import { buildAgyHeadlessJobLaunch } from '../providers/adapters/antigravity-cli/transport/agyHeadless.js';
import { ANTIGRAVITY_CLI_FRAMEWORK, CLAUDE_CODE_FRAMEWORK, CODEX_CLI_FRAMEWORK } from './frameworkFacts.js';
import { EFFORT_LEVELS, THINKING_MODES, persistentThinkingError, type EffortLevel, type ThinkingMode } from './topicProfileValidation.js';

/**
 * Cross-framework generic model tiers. Higher-level code (UpgradeNotify,
 * StallTriage, etc.) should think in tiers, not in framework-specific
 * names — each framework maps the tier to its own preferred model via
 * `resolveModelForFramework`. The legacy Claude-only tier names
 * ('haiku'|'sonnet'|'opus') still resolve correctly for back-compat.
 */
export type GenericModelTier = 'fast' | 'balanced' | 'capable';

/**
 * Map a generic tier or framework-specific name to the concrete model
 * string that should be passed to the framework's CLI. Pass-through for
 * anything that isn't a recognized generic tier (so callers can still
 * provide a raw model id when needed).
 *
 * Claude tier names ('haiku'|'sonnet'|'opus') ARE generic to claude-code
 * (the CLI accepts them as `--model` aliases) so we let them pass
 * through verbatim there.
 */
export function resolveModelForFramework(
  framework: IntelligenceFramework,
  modelOrTier: string | undefined,
): string | undefined {
  if (!modelOrTier) return undefined;
  const key = modelOrTier.toLowerCase();

  if (framework === 'claude-code') {
    // fast/balanced/capable → haiku/sonnet/opus for the Claude CLI's
    // `--model` flag. Anything else (already-correct tier name or raw
    // model id like 'claude-sonnet-4-6') passes straight through.
    if (key === 'fast') return 'haiku';
    if (key === 'balanced') return 'sonnet';
    if (key === 'capable') return 'opus';
    return modelOrTier;
  }
  if (framework === 'codex-cli') {
    // Generic tiers map to the empirically-working subscription-path
    // defaults from src/providers/adapters/openai-codex/models.ts.
    // Claude-style tier names from legacy callers also map to a
    // sensible Codex equivalent (haiku→fast, sonnet→balanced,
    // opus→capable) so an unported call site doesn't immediately
    // crash for a Codex agent.
    // Light/medium/heavy mapping. NOTE (2026-09-09): OpenAI retired the whole
    // gpt-5.4/5.5 generation from the ChatGPT-account Codex surface — including
    // gpt-5.4-mini, which the 2026-06-03 gpt-5.2 retirement had moved `fast`
    // onto. 2026-09-23: moved to the GPT-6 family — gpt-6-luna (light),
    // gpt-6-sol (medium), gpt-6-astra (heavy). Keep this in lockstep with
    // src/providers/adapters/openai-codex/models.ts (the single source of the
    // full rationale + the live-probe record).
    // 2026-09-23: light → gpt-6-luna, medium → gpt-6-sol (live-probed on codex
    // CLI 0.156.1; older CLIs refuse both — see models.ts header).
    // 2026-11-17: medium → gpt-6.2-sol, heavy → gpt-6.2-astra (CLI >= 0.166.0;
    // SessionManager.resolveCodexLaunchModel swaps in gpt-6-sol / gpt-6-astra on
    // an older CLI). No gpt-6.2-luna exists, so light stays gpt-6-luna.
    // 2026-12-11: heavy → gpt-6.3-astra (CLI >= 0.177.1; an older CLI launches
    // gpt-6.2-astra, or gpt-6-astra below 0.166.0).
    if (key === 'fast' || key === 'haiku') return 'gpt-6-luna';      // light tier
    if (key === 'balanced' || key === 'sonnet') return 'gpt-6.2-sol';  // medium
    if (key === 'capable' || key === 'opus') return 'gpt-6.3-astra';  // heavy — frontier
    return modelOrTier;
  }
  if (framework === 'gemini-cli') {
    // Generic tiers map to the verified-working Gemini model ids (kept in sync
    // with src/providers/adapters/gemini-cli/models.ts — single source of truth).
    // Claude-style tier names from legacy callers map to a sensible Gemini
    // equivalent so an unported call site doesn't crash for a Gemini agent.
    // gemini-2.5-flash is the verified one-shot default (v0.25.2, cached-OAuth).
    if (key === 'fast' || key === 'haiku') return 'gemini-2.5-flash';
    if (key === 'balanced' || key === 'sonnet') return 'gemini-2.5-flash';
    if (key === 'capable' || key === 'opus') return 'gemini-3.1-pro-preview';
    return modelOrTier;
  }
  if (framework === 'grok-build') {
    // ADDED 2026-08-16, and the omission was NOT harmless. Without this row a
    // job declaring the generic tier `haiku` handed the literal string "haiku"
    // to grok, which answers:
    //
    //   Couldn't set model 'haiku': Invalid params: "unknown model id"
    //
    // …and EXITS 0. So instar recorded `result: "success"` for jobs that did
    // nothing — the exit-0-empty class this framework's own stall-coverage doc
    // names. Opening the headless lane without this row converted a LOUD failure
    // into a silent one, which is strictly worse than the refusal it replaced.
    //
    // Verified against the live CLI: `grok models` lists exactly grok-4.6
    // (default) and grok-4.5. There is no cheap tier to map `fast` onto, so all
    // three generic tiers resolve to the default rather than inventing an id —
    // a wrong id is not a cheaper model, it is a dead job.
    if (key === 'fast' || key === 'haiku') return 'grok-4.6';
    if (key === 'balanced' || key === 'sonnet') return 'grok-4.6';
    if (key === 'capable' || key === 'opus') return 'grok-4.6';
    return modelOrTier;
  }
  if (framework === ANTIGRAVITY_CLI_FRAMEWORK) {
    // agy exposes its models only as display labels (e.g. "Gemini 4 Neon
    // (High)" in the run log) and the set changes server-side. There is no
    // verified id to map a generic tier onto, and a wrong id is a dead run,
    // not a cheaper one — so every generic / Claude-style tier resolves to
    // UNDEFINED (no --model flag: agy's own selection applies). A raw model
    // string still passes through verbatim.
    if (
      key === 'fast' || key === 'balanced' || key === 'capable'
      || key === 'haiku' || key === 'sonnet' || key === 'opus'
    ) {
      return undefined;
    }
    return modelOrTier;
  }
  if (framework === 'pi-cli') {
    // pi is multi-provider by design — its `--model` flag takes a
    // `provider/id` pattern and the PROVIDER is the agent's config choice
    // (frameworkDefaultModels['pi-cli'], e.g. 'openai-codex/gpt-5.5' or a
    // models.json custom provider). Generic tiers therefore have no
    // universal mapping here; they resolve inside the configured provider's
    // own vocabulary downstream. Everything passes through verbatim — an
    // invalid pattern fails loudly in pi's own model resolution, never
    // silently on a wrong provider (PI-HARNESS-INTEGRATION-SPEC §2.2).
    return modelOrTier;
  }
  return modelOrTier;
}

/**
 * Concrete model an interactive launch will use after applying the builder's
 * own default. Keep user-facing post-spawn reporting on this same seam so a
 * defaulted model is never guessed independently from the argv builder.
 */
export function resolveInteractiveLaunchModel(
  framework: IntelligenceFramework,
  configuredModel: string | undefined,
  codexLocalProvider?: 'ollama' | 'lmstudio',
): string | undefined {
  if (framework === 'codex-cli') {
    if (codexLocalProvider) return configuredModel ?? 'llama3.2:latest';
    // No configured model → the `balanced` tier, looked up rather than
    // hardcoded so the default can never drift from the tier map.
    return resolveModelForFramework(framework, configuredModel ?? 'balanced') ?? 'gpt-6.2-sol';
  }
  if (framework === 'gemini-cli') {
    return resolveModelForFramework(framework, configuredModel) ?? 'gemini-2.5-flash';
  }
  return resolveModelForFramework(framework, configuredModel);
}

/**
 * Build the Codex `-c` config overrides that pin the threadline MCP server to
 * a specific agent's stdio entry. This wins over whatever `[mcp_servers."threadline"]`
 * the SHARED ~/.codex/config.toml currently holds — fixing the multi-agent
 * last-writer-wins collision where the most-recently-booted codex agent's
 * registration clobbered everyone else's. Empty when no override is requested
 * (e.g. claude-code launches, or codex agents without threadline configured).
 */
/**
 * Suppress codex's blocking startup update prompt.
 *
 * Codex 0.147 (and every release since it shipped the prompt) opens an interactive
 * session with a menu it will not proceed past:
 *
 *     Update available! 0.147.0 -> 0.149.0
 *     > 1. Update now (runs `npm install -g @openai/codex`)
 *       2. Skip
 *       3. Skip until next version
 *     Press enter to continue
 *
 * Nothing on instar's side can safely answer it. The focused default RUNS
 * `npm install -g @openai/codex`, which makes codex exit — so an Enter (from the
 * inject path, or from any watcher that presses the focused option) KILLS the
 * session rather than clearing the prompt. That is exactly what happened on
 * 2026-08-22: readiness misread the menu as a ready prompt, the first user message
 * was injected with a trailing Enter, and the pane died ~18s after spawn.
 *
 * The readiness-probe fix (`claudeReadinessProbe.SELECTOR_GLYPHS`) stops instar
 * TYPING into the menu, which converts the death into a visible stall. This flag is
 * the other half: it stops the menu from being drawn at all, so a codex session is
 * usable rather than merely visibly stuck. Both halves are wanted — the probe fix
 * covers menus we have not seen, this covers the one we have.
 *
 * `check_for_update_on_startup` is codex's own config key (verified against codex
 * 0.149: a session launched with it boots straight to the input box). Passed via
 * `-c` rather than written into the SHARED `~/.codex/config.toml`, so instar never
 * mutates a file every codex agent on the machine reads.
 *
 * Interactive launches only. `codex exec` has no TUI to draw a menu in, so the
 * headless builder is deliberately left alone rather than carrying an unverified
 * flag.
 */
const CODEX_NO_UPDATE_PROMPT_FLAGS = ['-c', 'check_for_update_on_startup=false'];

/**
 * Codex offers, near an account's usage limit, to move a running session to a smaller model ("Approaching
 * rate limits ... Uses fewer credits for upcoming turns / Keep current model"). Anything typed into the
 * pane can answer it, and an answered switch stays for the life of the session: on 2026-12-11 four builder
 * sessions were found on the small model three days after such a switch, while their record still showed
 * the launch model. Hiding the nudge (the "Hide future rate limit reminders" choice, set at launch) means
 * no keystroke can lower a session. Accepted by Codex's strict config parser (0.177.x); older versions
 * ignore it. Both launch modes carry it.
 */
const CODEX_NO_MODEL_NUDGE_FLAGS = ['-c', 'notice.hide_rate_limit_model_nudge=true'];

/**
 * TMUX names the machine's shared tmux server and wins over TMUX_TMPDIR, so a script with "its own" tmux
 * folder ended the real sessions (2026-12-26, 2026-12-27). Shell commands of a session go without it; the
 * program and its hooks keep it. The Claude half is `shellCommandSetupLine` in PostUpdateMigrator.
 * Empty instead of `exclude`: that option would replace a person's own list of hidden variables.
 */
const CODEX_NO_TMUX_IN_SHELL_FLAGS = ['-c', 'shell_environment_policy.set.TMUX=""', '-c', 'shell_environment_policy.set.TMUX_PANE=""'];

function codexThreadlineMcpFlags(mcp?: { command: string; args: string[] }): string[] {
  if (!mcp) return [];
  return [
    '-c', `mcp_servers.threadline.command=${JSON.stringify(mcp.command)}`,
    '-c', `mcp_servers.threadline.args=${JSON.stringify(mcp.args)}`,
    // No `kind` override: a server with a `command` is stdio already, and Codex CLI 0.177.x refuses
    // `-c mcp_servers.*.kind` ("unknown configuration field"), which killed every new Codex launch on
    // 2026-12-11. Checked on 0.172.0: with or without it, the launch behaves the same, including when
    // the shared config already holds an HTTP entry of the same name.
    // Long waits (docs/specs/threadline-mcp-local-http.md "Bounds", deadline 5):
    // threadline_send may wait up to 300 s for a reply; the client must outlast
    // the server-side deadlines. Ships live for the stdio helper too.
    '-c', `mcp_servers.threadline.tool_timeout_sec=${CODEX_TOOL_TIMEOUT_SEC}`,
    // Codex starts a stdio server with a short, filtered environment. Without this the helper never saw
    // which session it works for, and every letter of a Codex session left without the one-voice check.
    // The name only: nothing else of the session's environment is needed. An unset name is ignored.
    '-c', 'mcp_servers.threadline.env_vars=["INSTAR_SESSION_NAME"]',
  ];
}

/**
 * The threadline MCP wiring for a Codex launch: the HTTP entry (which REPLACES
 * the stdio override) when the launcher chose HTTP, else today's stdio override.
 */
function codexThreadlineWiringFlags(options: { codexThreadlineMcp?: { command: string; args: string[] }; codexThreadlineHttpArgs?: string[] }): string[] {
  if (Array.isArray(options.codexThreadlineHttpArgs) && options.codexThreadlineHttpArgs.length > 0) {
    return [...options.codexThreadlineHttpArgs];
  }
  return codexThreadlineMcpFlags(options.codexThreadlineMcp);
}

export interface InteractiveLaunchOptions {
  /** Absolute path to the CLI binary for the selected framework. */
  binaryPath: string;
  /**
   * Optional session ID to resume into. Claude uses `--resume <id>` (flag).
   * Codex uses `resume <id>` (subcommand inserted right after the binary);
   * unsupported frameworks may ignore.
   */
  resumeSessionId?: string;
  /**
   * Codex requires a sandbox mode. Defaults to `danger-full-access` for
   * agentic sessions — these run autonomously and need the same
   * permission scope Claude gets via `--dangerously-skip-permissions`.
   */
  codexSandboxMode?: 'read-only' | 'workspace-write' | 'danger-full-access';
  /**
   * Optional model override for the launched session. Accepts a generic
   * tier ('fast'|'balanced'|'capable'), a framework-specific tier name,
   * or a raw model id. Resolution per-framework happens in the builder.
   * When unset, each builder uses its own subscription-safe default
   * ('balanced' for Codex; Claude inherits its CLI's account default).
   */
  defaultModel?: string;
  /**
   * Phase 6 local-model adapter — when set on a codex-cli launch, emits
   * `--oss --local-provider <provider>` so the interactive session
   * talks to a local Ollama/LM Studio instance.
   */
  codexLocalProvider?: 'ollama' | 'lmstudio';
  /**
   * Per-spawn Codex threadline MCP override. When set on a codex-cli launch,
   * emits `-c mcp_servers.threadline.{command,args}=...` so THIS agent's codex
   * session uses ITS OWN threadline MCP regardless of which agent last won the
   * SHARED ~/.codex/config.toml (last-writer-wins collision). See
   * resolveThreadlineMcpEntry / CODEX-MULTIAGENT-THREADLINE-SPEC.
   */
  codexThreadlineMcp?: { command: string; args: string[] };
  /**
   * Threadline MCP over local HTTP (docs/specs/threadline-mcp-local-http.md D3):
   * the `-c` overrides that add the `threadline_local` HTTP server (and disable
   * the shared stdio entry when one was detected). When set they REPLACE
   * `codexThreadlineMcp`. Built by the in-server wiring; absent ⇒ stdio.
   */
  codexThreadlineHttpArgs?: string[];
  /**
   * Warm-session A2A (claude-code only): when set, the interactive claude
   * session is launched with `--session-id <uuid>` so its transcript is created
   * at a deterministic id. The warm keep-alive worker uses this so an eviction
   * mid-thread can fall back losslessly to `--resume <uuid>` (#746). Mutually
   * exclusive with `resumeSessionId` (resume wins — you cannot set a new id when
   * reloading an existing transcript). No effect on non-claude frameworks.
   */
  sessionId?: string;
  /**
   * pi-cli only: directory pi persists its session JSONL files into
   * (`--session-dir`). SessionManager pins this to the agent's state dir so
   * pi transcripts are durable + reap-log-coherent instead of landing in
   * pi's per-cwd default location (PI-HARNESS-INTEGRATION-SPEC §2.2).
   * No effect on non-pi frameworks.
   */
  piSessionDir?: string;
  /**
   * grok-build interactive opt-in (grok-build spec §7 round-8): the SAME
   * enabledFrameworks flag that opens the reviewer would otherwise open
   * interactive sessions too — a reviewer-only agent must be expressible.
   * Threaded from `sessions.grokInteractiveSessions`; absent ⇒ refused.
   */
  grokInteractiveOptIn?: boolean;
  /**
   * antigravity-cli only: the working directory the agy TUI is started in
   * (tmux already sets the pane cwd; this is what the agy command builder is
   * told). Absent ⇒ the server process cwd. No effect on other frameworks.
   */
  cwd?: string;
  /**
   * Subscription & Auth Standard P1.3: the per-account config home for this
   * session. When set, the builder injects the framework's home variable —
   * `CLAUDE_CONFIG_DIR` for claude-code, `CODEX_HOME` for codex-cli, `HOME` for
   * antigravity-cli (agy reads its login from `$HOME/.gemini/antigravity-cli`) — so the
   * launched session authenticates under THAT account's login instead of
   * inheriting the parent agent's. This is the swap mechanism — selecting/swapping
   * an account = launching (or resuming) with that account's home. No effect on
   * other frameworks. NEVER a token — just the login location.
   *
   * codex-cli was missing until 2026-11-18: a swap or pin onto a Codex account
   * tagged the session with that account while Codex ran on the server's default
   * login, so the wrong account's quota was spent under the right account's name.
   */
  configHome?: string;
  /**
   * Dynamic MCP Lifecycle (claude-code only): the MCP-config CLI flags this
   * session should launch with — e.g. `['--strict-mcp-config', '--mcp-config',
   * '<filtered.json>']` to launch with only a lean subset of `.mcp.json`. Built
   * by `SessionManager.buildSessionMcpFlags` (state-file/baseline resolution,
   * fail-safe to `[]`). An empty/absent array ⇒ no flags ⇒ Claude reads the full
   * project `.mcp.json` exactly as today (the dark default). No effect on
   * non-claude frameworks (their builders ignore it — MCP `--mcp-config` is
   * Claude-Code-specific). See DYNAMIC-MCP-LIFECYCLE-SPEC.
   */
  mcpFlags?: string[];
  /**
   * Topic Profile §6 — per-topic thinking mode. Mapped per framework:
   *  - claude-code: `--effort <low|medium|high|max>` (the live CLI's verified
   *    launch flag); `off` → MAX_THINKING_TOKENS=0 via envOverrides (the flag
   *    has no off level).
   *  - codex-cli: `-c model_reasoning_effort=<low|medium|high|xhigh>`;
   *    `max` → xhigh; `off` → low (Codex reasoning models have no off — the
   *    caller discloses the remap once, §4).
   *  - gemini-cli / pi-cli: strict no-op (no reasoning knob shipped).
   */
  thinkingMode?: ThinkingMode;
  /**
   * Per-job advisor model (docs/specs/job-advisor-model.md), passed only by the rerouted job
   * lane. Claude Code gets `--advisor <model>` appended; other engines record `not-supported`.
   */
  advisorModel?: string;
  /** Per-job Code Mode (docs/specs/job-code-mode.md), passed only by the rerouted job lane. */
  codeMode?: string;
  /**
   * Topic Profile — per-topic Claude Code `--effort` level pin (a DIRECT pin
   * of the CLI flag value: low|medium|high|xhigh|max). When set, the
   * claude-code builder pushes `--effort <level>` at spawn. Validated against
   * the closed enum INSIDE the builder (defense in depth) — an unknown value
   * is dropped, never passed to the CLI. Strict no-op on non-claude
   * frameworks. Distinct from `thinkingMode` (which the builders MAP onto the
   * reasoning knob); `effort` is the launch flag verbatim.
   */
  effort?: EffortLevel;
  /**
   * antigravity-cli only: the per-session agy run log (`--log-file`) — in the
   * slot's 0700 run-logs folder (D12), from
   * which the session's conversation id is captured for resume-by-id
   * (observability/sessionId.ts agySessionLogPath / captureAgyConversationId).
   */
  agyLogFile?: string;
}

export interface InteractiveLaunchSpec {
  /** Args to append after the tmux env-var block, starting with the binary path. */
  argv: string[];
  /**
   * Framework-specific environment-variable additions/clears the caller
   * should merge into the tmux `-e` flags. Keys map to values; an empty
   * string clears the variable in the spawned session.
   */
  envOverrides: Record<string, string>;
}

/** Launch intent record entries (job-launch-intent-record §2, D5); the shapes live in core/types.ts. */
export type { LaunchFeature, LaunchDrop } from './types.js';
/** What a launch builder applied and dropped (always present on the public builders' result). */
export interface LaunchIntentOutcome {
  applied: LaunchFeature[];
  dropped: LaunchDrop[];
}

/**
 * Clamp an untrusted `thinkingMode` to the closed enum (spec §2, mirroring
 * `validateEffortLevel`). Absent → `{}`; a member → `{ mode }`; anything else → `{ invalid: true }`.
 * `null` counts as absent on purpose: topic profiles store a cleared setting as `thinkingMode: null`
 * and share this clamp, so treating it as invalid would record a false `invalid` drop on every
 * interactive launch of a topic with no pin. Job definitions never carry `null` (loaders drop it).
 */
export function clampThinkingMode(value: unknown): { mode?: ThinkingMode; invalid?: true } {
  if (value === undefined || value === null) return {};
  if (typeof value === 'string' && (THINKING_MODES as readonly string[]).includes(value)) {
    return { mode: value as ThinkingMode };
  }
  return { invalid: true };
}

/** One engine's translation of a valid thinking mode: the flags/env to add and the record. */
interface ThinkingTranslation extends LaunchIntentOutcome {
  argv: string[];
  env: Record<string, string>;
}
// The saved intent may outlive a model or account switch. Strip it before
// translation (in particular, Claude must not interpret it as thinking off).
function supportedThinkingMode(mode: ThinkingMode | undefined, framework: IntelligenceFramework,
  model: string | undefined, localProvider: string | undefined): ThinkingMode | undefined {
  if (mode !== 'persistent') return mode;
  return persistentThinkingError(mode, framework, resolveModelForFramework(framework, model), localProvider !== undefined)
    ? undefined : mode;
}

type ThinkingTranslator = (mode: ThinkingMode, directEffortPin: EffortLevel | null) => ThinkingTranslation;

/**
 * Claude Code: `--effort <level>` (argv), or for `off` `MAX_THINKING_TOKENS=0` (env, D1).
 * A valid direct `--effort` pin wins and the mode is recorded as overridden (D3), including the
 * `off` env channel — the interactive builder's established precedence.
 */
const claudeThinkingTranslator: ThinkingTranslator = (mode, directEffortPin): ThinkingTranslation => {
  if (directEffortPin) {
    return { argv: [], env: {}, applied: [], dropped: [{ feature: 'thinkingMode', requestedValue: mode, reason: 'overridden-by-effort-pin' }] };
  }
  const level = claudeEffortForThinkingMode(mode);
  if (level) {
    return { argv: ['--effort', level], env: {}, applied: [{ feature: 'thinkingMode', requestedValue: mode, value: level, channel: 'argv' }], dropped: [] };
  }
  return {
    argv: [],
    env: { MAX_THINKING_TOKENS: '0' },
    applied: [{ feature: 'thinkingMode', requestedValue: mode, value: 'MAX_THINKING_TOKENS=0', channel: 'env' }],
    dropped: [],
  };
};

/** Codex: `-c model_reasoning_effort="<level>"`, with the existing `off`→low / `max`→xhigh remap (D2).
 *  The direct effort pin is a Claude flag and has no effect here. */
const codexThinkingTranslator: ThinkingTranslator = (mode): ThinkingTranslation => {
  const level = codexReasoningEffortForThinkingMode(mode) ?? 'low';
  return {
    argv: ['-c', `model_reasoning_effort=${JSON.stringify(level)}`],
    env: {},
    applied: [{ feature: 'thinkingMode', requestedValue: mode, value: level, channel: 'argv' }],
    dropped: [],
  };
};

/**
 * Finish a builder's result with the launch record. A builder that handled the mode returns its
 * own `applied`/`dropped`; one that did not (an engine with no native setting) gets
 * `not-supported`. An out-of-enum value was never passed to the builder and is recorded `invalid`.
 */
function withLaunchIntent<S extends { argv: string[]; envOverrides: Record<string, string> }>(
  spec: S & Partial<LaunchIntentOutcome>,
  clamp: { mode?: ThinkingMode; invalid?: true },
  incompatible: boolean,
): S & LaunchIntentOutcome {
  if (incompatible) return { ...spec, applied: [], dropped: [{ feature: 'thinkingMode', requestedValue: clamp.mode, reason: 'not-supported' }] };
  if (clamp.invalid) return { ...spec, applied: [], dropped: [{ feature: 'thinkingMode', reason: 'invalid' }] };
  if (!clamp.mode) return { ...spec, applied: [], dropped: [] };
  if (spec.applied && spec.dropped) return spec as S & LaunchIntentOutcome;
  return { ...spec, applied: [], dropped: [{ feature: 'thinkingMode', requestedValue: clamp.mode, reason: 'not-supported' }] };
}

type Builder = (options: InteractiveLaunchOptions) => InteractiveLaunchSpec & Partial<LaunchIntentOutcome>;

const claudeCodeBuilder: Builder = (options) => {
  const argv: string[] = [options.binaryPath, '--dangerously-skip-permissions'];
  // Topic Profile — direct `--effort` pin, emitted right after
  // --dangerously-skip-permissions. Validated against the closed enum INSIDE
  // the builder (defense in depth): an unknown value is dropped, never passed
  // to the CLI. A direct pin WINS over the thinkingMode→effort mapping below
  // (the thinkingMode branch is skipped when a direct effort is present so
  // `--effort` is never emitted twice).
  const directEffort = validateEffortLevel(options.effort);
  if (directEffort) {
    argv.push('--effort', directEffort);
  }
  if (options.resumeSessionId && !isSafeSessionRef(options.resumeSessionId)) {
    console.warn('[session-launch] ignored a resume id that is not a plain session id');
  } else if (options.resumeSessionId) {
    argv.push('--resume', options.resumeSessionId);
  } else if (options.sessionId) {
    // Warm-session A2A: pin a deterministic conversation id (claude-only) so an
    // eviction mid-thread can `--resume <uuid>` losslessly (#746). Mutually
    // exclusive with --resume (resume reloads an existing transcript; you can't
    // also set a new id), so this only fires when not resuming.
    argv.push('--session-id', options.sessionId);
  }
  // Honor the configured default model when one is set. Previously this
  // builder silently dropped options.defaultModel — unlike the Codex and
  // Gemini builders, which both push --model — so frameworkDefaultModels
  // ['claude-code'] had NO effect on interactive Claude sessions (they
  // always ran the CLI's account default). That contradicted the documented
  // contract on InteractiveLaunchOptions.defaultModel ("Claude inherits its
  // CLI's account default" only WHEN UNSET). When a default IS set we resolve
  // the tier→model alias (fast/balanced/capable → haiku/sonnet/opus; raw ids
  // pass through) and pin it via --model. When unset we push nothing, so the
  // CLI's own account default is preserved — the user can still /model-switch
  // within the session.
  const resolvedModel = resolveModelForFramework('claude-code', options.defaultModel);
  if (resolvedModel) {
    argv.push('--model', resolvedModel);
  }
  const envOverrides: Record<string, string> = {
    // Prevent nested Claude Code detection when Echo runs inside Claude.
    CLAUDECODE: '',
  };
  // Topic Profile §6 — thinking mode. The live CLI's `--effort` flag carries
  // low/medium/high/max; `off` has no flag level, so it rides the
  // MAX_THINKING_TOKENS=0 env channel (thinking disabled). Skipped when a
  // direct effort pin already emitted `--effort` (the pin wins; no duplicate).
  // The mode reaching here was already clamped to the enum by buildInteractiveLaunch.
  const thinking = options.thinkingMode ? claudeThinkingTranslator(options.thinkingMode, directEffort) : null;
  if (thinking) {
    argv.push(...thinking.argv);
    Object.assign(envOverrides, thinking.env);
  }
  // Subscription & Auth Standard P1.3: when a per-account config home is given,
  // launch this Claude session under THAT account's login (the swap mechanism).
  // The login location only — never a token.
  if (options.configHome) {
    envOverrides.CLAUDE_CONFIG_DIR = options.configHome;
  }
  // Dynamic MCP Lifecycle (claude-code only): launch with a lean/explicit MCP set
  // when SessionManager.buildSessionMcpFlags resolved one. Empty/absent ⇒ no flags
  // ⇒ full project .mcp.json (the dark default). The caller already fail-safed to
  // [] on any error, so a bad resolution can never strand the launch here.
  if (Array.isArray(options.mcpFlags) && options.mcpFlags.length > 0) {
    argv.push(...options.mcpFlags);
  }
  return thinking ? { argv, envOverrides, applied: thinking.applied, dropped: thinking.dropped } : { argv, envOverrides };
};

const codexCliBuilder: Builder = (options) => {
  // Claude's `--dangerously-skip-permissions` means BOTH "no approval
  // prompts" AND "no sandbox on shell exec." Codex splits these into
  // two flags. Initial attempts used `--sandbox workspace-write
  // --ask-for-approval never` to silence approvals, but that leaves
  // Codex's seatbelt sandbox in place — which blocks the agent from
  // reaching localhost (where the instar server lives, where
  // telegram-reply relays through) and blocks writes outside the
  // project (which the relay script needs for its outbox). Codex's
  // single-flag parity for "autonomous, no guardrails on exec" is
  // `--dangerously-bypass-approvals-and-sandbox`. Use that as the
  // default for instar's autonomous agent topics. Callers wanting a
  // safer profile can override via codexSandboxMode (which switches
  // back to the flag-pair form below).
  // Codex CLI's default model is `gpt-5.2-codex`, which OpenAI retired
  // from ChatGPT-subscription auth on 2026-04-14 (Community thread
  // 1378986). Sessions launched without an explicit model on
  // subscription auth fail with "not supported when using Codex with a
  // ChatGPT account." `gpt-5.3-codex` is the coding-specialist tier
  // that empirically works on the subscription path (see
  // providers/adapters/openai-codex/models.ts for the full map). API-
  // key users can still override by editing ~/.codex/config.toml or
  // setting CODEX_MODEL — passing the flag here only sets the default
  // for this session.
  // Resolve via the shared tier-mapper so callers can pass a generic
  // tier OR a raw model id from config. Default to the subscription-
  // safe 'balanced' tier when nothing is specified — matches the prior
  // hardcoded 'gpt-5.3-codex' behavior but now reads from config.
  // Phase 6: when codexLocalProvider is set, skip the tier resolver
  // (local models like 'llama3.2:latest' don't share OpenAI's
  // vocabulary) and pass the model verbatim. Builder also appends
  // --oss --local-provider <p> below.
  const isLocal = options.codexLocalProvider !== undefined;
  const resolvedModel = resolveInteractiveLaunchModel(
    'codex-cli',
    options.defaultModel,
    options.codexLocalProvider,
  )!;

  // Codex's `resume` is a subcommand (`codex resume <SESSION_ID>`), not a
  // flag. When resuming, insert it as the first argument after the binary
  // path — every other flag (`--model`, `--sandbox`, etc.) is accepted by
  // the `resume` subcommand and behaves the same as on a fresh launch
  // (verified against codex 0.130 `codex resume --help`). When not
  // resuming, argv stays in the original fresh-launch shape.
  //
  // Stale-id handling: if the tracked SESSION_ID no longer exists in
  // Codex's session store (~/.codex/sessions/...), `codex resume` exits
  // non-zero at startup and the tmux pane shows an error. SessionManager's
  // respawn logic catches the dead pane and the route handler can clear
  // the stale resume id (per existing PR #248 framework-swap pattern).
  // We don't pre-validate filesystem presence here to avoid coupling the
  // launch helper to Codex's on-disk session layout.
  const resumePrefix: string[] = options.resumeSessionId && isSafeSessionRef(options.resumeSessionId)
    ? ['resume', options.resumeSessionId]
    : [];

  const argv: string[] = [
    options.binaryPath,
    ...resumePrefix,
    '--model', resolvedModel,
  ];
  if (isLocal) {
    argv.push('--oss', '--local-provider', options.codexLocalProvider!);
  }
  if (options.codexSandboxMode) {
    argv.push('--sandbox', options.codexSandboxMode, '--ask-for-approval', 'never');
  } else {
    argv.push('--dangerously-bypass-approvals-and-sandbox');
  }
  // Run instar's own safety hooks (installCodexHooks) without the interactive
  // "trust these hooks?" prompt that would otherwise freeze an unattended
  // session. Gated on a capability probe — codex <0.133 lacks the flag and would
  // reject it. Safe-by-construction: instar writes the hooks and owns the launch.
  if (codexSupportsHookTrustBypass(options.binaryPath)) {
    argv.push('--dangerously-bypass-hook-trust');
  }
  argv.push(...CODEX_NO_UPDATE_PROMPT_FLAGS);
  argv.push(...CODEX_NO_MODEL_NUDGE_FLAGS);
  argv.push(...CODEX_NO_TMUX_IN_SHELL_FLAGS);
  argv.push(...codexThreadlineWiringFlags(options));
  // Topic Profile §6 — thinking mode → codex reasoning effort. `max` → xhigh;
  // `off` → low (codex reasoning models have no off level; the profile write
  // path disclosed the remap once, §4).
  const thinking = options.thinkingMode ? codexThinkingTranslator(options.thinkingMode, null) : null;
  if (thinking) {
    argv.push(...thinking.argv);
  }
  return {
    argv,
    envOverrides: {
      // Codex doesn't honor CLAUDECODE; we still clear it as
      // defense-in-depth so a Codex session can't be mis-detected as
      // a Claude one by downstream tooling that grep's env vars.
      CLAUDECODE: '',
      // The account the session is tagged with is the account it runs on: the
      // login location only, never a token. Unset = the inherited default login.
      ...(options.configHome ? { CODEX_HOME: options.configHome } : {}),
    },
    ...(thinking ? { applied: thinking.applied, dropped: thinking.dropped } : {}),
  };
};

const geminiCliBuilder: Builder = (options) => {
  // Gemini CLI interactive launch (apprenticeship Step 2 minimal body).
  // Resume is a FLAG (`--resume latest|<index>`), unlike Codex's `resume`
  // subcommand.
  //
  // APPROVAL MODE — the agentic launch auto-approves, exactly like the rest of
  // the fleet: Claude agents launch with `--dangerously-skip-permissions` and
  // codex agents with `--dangerously-bypass-approvals-and-sandbox`. A Gemini
  // *agent* doing autonomous work (Codey drives it through real tasks in the
  // apprenticeship's Step 4) must not block on per-tool confirmation, so the
  // interactive autonomous launch uses `--yolo` (Gemini's equivalent of
  // skip-permissions/bypass). This is the SESSION path. The lockdown
  // (`--approval-mode default`, no tools) lives ONLY on the one-shot
  // intelligence-provider EVALUATION path (GeminiCliIntelligenceProvider —
  // the analog of `codex exec --sandbox read-only`), never here.
  const resolvedModel = resolveInteractiveLaunchModel('gemini-cli', options.defaultModel)!;
  const argv: string[] = [options.binaryPath, '-m', resolvedModel, '--yolo'];
  if (options.resumeSessionId && isSafeSessionRef(options.resumeSessionId)) {
    // Gemini resumes by `latest` or a numeric index. The tracked resume id is
    // passed through verbatim (callers store whatever --list-sessions surfaced).
    argv.push('--resume', options.resumeSessionId);
  }
  return {
    argv,
    envOverrides: {
      // Defense-in-depth: clear CLAUDECODE so a Gemini session can't be
      // mis-detected as a Claude one by env-grepping tooling.
      CLAUDECODE: '',
    },
  };
};

const piCliBuilder: Builder = (options) => {
  // pi interactive launch (PI-HARNESS-INTEGRATION-SPEC §2.2). pi has NO
  // permission system at all (YOLO by design — containment is the harness
  // wrapper's job, same posture as Claude's --dangerously-skip-permissions
  // fleet default), so there is no approval flag to pass.
  const argv: string[] = [options.binaryPath];
  if (options.piSessionDir) {
    // Durable transcripts: pin the session store into the agent state dir
    // instead of pi's per-cwd default.
    argv.push('--session-dir', options.piSessionDir);
  }
  // Resume and fresh-pin both map to `--session-id <id>` — pi's flag is
  // create-or-resume (deterministic id), verified hands-on in the P0.1 eval.
  // Resume wins when both are set, mirroring the claude-code builder.
  const pinnedId = options.resumeSessionId ?? options.sessionId;
  if (pinnedId) {
    argv.push('--session-id', pinnedId);
  }
  // Model is a `provider/id` pattern (pass-through resolution — see
  // resolveModelForFramework). When unset, pi uses its own configured
  // default provider/model, which keeps parity with Claude's
  // "inherit the CLI's account default" behavior.
  const resolvedModel = resolveModelForFramework('pi-cli', options.defaultModel);
  if (resolvedModel) {
    argv.push('--model', resolvedModel);
  }
  return {
    argv,
    envOverrides: {
      // Defense-in-depth: clear CLAUDECODE so a pi session can't be
      // mis-detected as a Claude one by env-grepping tooling.
      CLAUDECODE: '',
    },
  };
};


/**
 * The grok interactive DUAL-GATE conjunction (grok-build spec §7 step 3),
 * extracted as a pure function so the seam between "the levers reach the
 * sessions slice" (the file-load test) and "a pre-computed flag opens the
 * builder" (the builder test) is itself testable (lessons-aware round-8):
 * an ||-for-&& regression here would open interactive grok on the reviewer
 * lever alone with every flanking test green. BOTH levers required:
 * enabledFrameworks admits the framework at all; grokInteractiveSessions
 * is the DISTINCT interactive opt-in (strict === true — absent is refuse).
 */
export function computeGrokInteractiveOptIn(cfg: {
  enabledFrameworks?: string[];
  grokInteractiveSessions?: boolean;
}): boolean {
  return (
    (cfg.enabledFrameworks ?? []).includes('grok-build') &&
    cfg.grokInteractiveSessions === true
  );
}

const grokBuildBuilder: Builder = (options) => {
  // grok interactive launch (grok-build framework integration spec §4.2).
  // FRESH-SPAWN-ONLY until the resume probe lands (decision-completeness
  // round-3 finding 5): grok's -r/--resume semantics are UNVERIFIED (wrong
  // resume can attach to the wrong session or lose history while claiming
  // continuity), so resumeSessionId is deliberately IGNORED — every launch
  // is a new session, pinned to a fresh deterministic id when given.
  // `--always-approve` is NOT passed — tool approval stays interactive
  // until the ACP permission contract is probed (capabilities.ts note).
  // STRUCTURAL step-3 gate (integration round-8): enabledFrameworks alone
  // must not open interactive sessions — that flag is the reviewer lever,
  // and a reviewer-only opt-in must stay reviewer-only. Interactive grok
  // requires the DISTINCT `sessions.grokInteractiveSessions` opt-in
  // (Groky-class agents set it deliberately, accepting the named
  // residuals: retention probe pending, no per-session budget brake).
  if (!options.grokInteractiveOptIn) {
    throw new Error(
      'grok-interactive-ungated: interactive grok-build sessions require the ' +
      'sessions.grokInteractiveSessions opt-in (grok-build spec §7/§4.2; CMT-1317)',
    );
  }
  // NO --session-id either (adversarial round-6): the flag's create-vs-
  // resume semantics are UNVERIFIED, and a reused deterministic id could
  // silently RESUME a stored transcript — the same false-continuity hazard
  // fresh-spawn-only exists to prevent. Grok mints its own session id;
  // both sessionId and resumeSessionId are deliberately ignored until the
  // §4.2 probe lands.
  const argv: string[] = [options.binaryPath];
  const resolvedModel = resolveModelForFramework('grok-build', options.defaultModel);
  if (resolvedModel) {
    argv.push('-m', resolvedModel);
  }
  return {
    argv,
    envOverrides: {
      // Defense-in-depth: clear CLAUDECODE so a grok session can't be
      // mis-detected as a Claude one by env-grepping tooling.
      CLAUDECODE: '',
      // BILLING LOCKDOWN ON THE SESSION LANE TOO (adversarial round-5 HIGH):
      // tmux sessions inherit the operator's full shell env, so the vendor
      // kill switch is FORCED and the metered keys are scrubbed here exactly
      // as the adapter lane does — the composed billing invariant must hold
      // on every lane that can spawn a grok process.
      GROK_DISABLE_API_KEY_AUTH: '1',
      XAI_API_KEY: '',
      GROK_DEPLOYMENT_KEY: '',
    },
  };
};

/**
 * tmux `-e` MERGES into the inherited environment, so the agy billing scrub
 * has to CLEAR each forbidden variable explicitly (an empty value) rather than
 * omit it — the same reason the grok lane clears XAI_API_KEY here.
 */
function agyEnvClears(): Record<string, string> {
  const clears: Record<string, string> = {};
  for (const key of AGY_FORBIDDEN_ENV_VARS) clears[key] = '';
  return clears;
}

const antigravityCliBuilder: Builder = (options) => {
  // Interactive agy topic session. Gated only by enabledFrameworks containing
  // antigravity-cli (Justin 2026-12-01 20:50: no second interactive opt-in).
  // The command shape (TUI flags, resume, model) is owned by the adapter's
  // transport/agyInteractive.ts; this builder only adapts it to the tmux launch
  // contract: run the adapter's command line through /bin/sh (the adapter
  // returns one shell-ready line), with the billing scrub and HOME applied as
  // tmux -e overrides.
  //
  // HOME = the account's signed-in home (configHome, the per-account swap
  // mechanism every framework uses). Absent ⇒ the inherited HOME's own agy
  // login. agy's OAuth token is never touched here (terms clause 6).
  const home = options.configHome ?? process.env['HOME'] ?? os.homedir();
  const resolvedModel = resolveModelForFramework(ANTIGRAVITY_CLI_FRAMEWORK, options.defaultModel);
  // agy's --effort takes the same enum as Claude's (low|medium|high|xhigh|max).
  // A direct pin wins; else thinkingMode maps like Claude's, with off → low
  // (agy has no off level). The adapter drops any out-of-enum value.
  const agyEffort = validateEffortLevel(options.effort)
    ?? (options.thinkingMode
      ? (claudeEffortForThinkingMode(options.thinkingMode) ?? (options.thinkingMode === 'off' ? 'low' : undefined))
      : undefined);
  const built = buildAgyInteractiveCommand({
    bin: options.binaryPath,
    home,
    cwd: options.cwd ?? process.cwd(),
    ...(resolvedModel ? { model: resolvedModel } : {}),
    // Resume only by explicit conversation id (never `-c`, which picks the most
    // recent conversation in a HOME several topics share). The adapter drops a
    // resume whose id has no store file and reports why in resumeDropped.
    ...(options.resumeSessionId ? { resume: true, conversationId: options.resumeSessionId } : {}),
    ...(options.agyLogFile ? { logFile: options.agyLogFile } : {}),
    ...(agyEffort ? { effort: agyEffort } : {}),
  });
  return {
    // D25: the pane runs agy through `env -i` with only the allowlisted variables, so the
    // tmux server's environment (a metered key under any name) never reaches agy.
    argv: ['/bin/sh', '-c', built.isolatedCommand],
    envOverrides: {
      CLAUDECODE: '',
      ...agyEnvClears(),
      ...built.env,
      HOME: home,
      AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
    },
  };
};

const BUILDERS: Record<IntelligenceFramework, Builder> = {
  'claude-code': claudeCodeBuilder,
  'codex-cli': codexCliBuilder,
  'gemini-cli': geminiCliBuilder,
  'pi-cli': piCliBuilder,
  'grok-build': grokBuildBuilder,
  [ANTIGRAVITY_CLI_FRAMEWORK]: antigravityCliBuilder,
};

/**
 * Build the argv + env overrides for a Telegram/Slack-driven
 * interactive session in the given framework.
 *
 * @example
 *   const spec = buildInteractiveLaunch('codex-cli', { binaryPath: '/usr/local/bin/codex' });
 *   // → spec.argv = ['/usr/local/bin/codex', '--sandbox', 'danger-full-access']
 *   // → spec.envOverrides = { CLAUDECODE: '' }
 */
export function buildInteractiveLaunch(
  framework: IntelligenceFramework,
  options: InteractiveLaunchOptions,
): InteractiveLaunchSpec & LaunchIntentOutcome {
  const builder = BUILDERS[framework];
  if (!builder) {
    throw new Error(`No interactive launch builder registered for framework "${framework}"`);
  }
  // Clamp first (spec §2): an out-of-enum value never reaches a builder or the record.
  const clamp = clampThinkingMode(options.thinkingMode);
  const thinkingMode = supportedThinkingMode(clamp.mode, framework, options.defaultModel, options.codexLocalProvider);
  const spec = withLaunchIntent(builder({ ...options, thinkingMode }), clamp, thinkingMode !== clamp.mode);
  const withAdv = withAdvisor(spec, builder === claudeCodeBuilder ? 'interactive' : null, clampAdvisorModel(options.advisorModel));
  return withCodeMode(withAdv, builder === claudeCodeBuilder ? 'interactive' : null, clampCodeMode(options.codeMode));
}

/**
 * Resolve which framework an interactive session should run under,
 * given a per-call override (e.g., from telegramTopicMap.framework),
 * the agent-level `sessions.framework` config field, and the
 * `INSTAR_FRAMEWORK` env var. First match wins.
 */
export function resolveInteractiveFramework(input: {
  perCall?: IntelligenceFramework;
  configFramework?: IntelligenceFramework;
  envFramework?: IntelligenceFramework | null;
}): IntelligenceFramework {
  return input.perCall ?? input.configFramework ?? input.envFramework ?? 'claude-code';
}

/**
 * Resolve a framework's launch binary, with the NON-CLAUDE IMPERSONATION FENCE
 * (grok-build spec §2.0; PI-HARNESS-INTEGRATION-SPEC §0.1).
 *
 * `config.claudePath` holds a CLAUDE binary on a claude-code install, so a bare
 * `frameworkBinaryPaths[fw] ?? claudePath` silently launches Claude with another
 * framework's argv when that framework's binary is missing — a mislabelled
 * session spending the WRONG account's quota. Every non-Claude framework must
 * therefore fall back to its OWN conventional binary and fail loudly in the pane
 * instead.
 *
 * Round-9 (adversarial): this exists as ONE function precisely because the fence
 * had been applied at two sites and MISSED at the third (the headless resolution
 * in SessionManager.spawnSession), which the `grok-headless-cwd-ungated` throw
 * masked only incidentally — lifting that unrelated gate would have re-opened
 * impersonation with nothing testing the path. A shared resolver makes a FOURTH
 * divergence impossible by construction rather than by review vigilance.
 */
/**
 * Is this framework's HEADLESS lane structurally closed (its builder refuses
 * unconditionally)? Callers use this to fall back BEFORE constructing a launch,
 * so a framework whose interactive lane works can still be an agent's default
 * without breaking every job spawn. Kept beside the builders so the two cannot
 * drift: a lane that opens must be removed here in the same edit.
 */
export function headlessLaneIsClosed(framework: IntelligenceFramework): boolean {
  // OPENED 2026-08-16 (operator decision). grok's headless lane no longer
  // refuses wholesale; the bound moved to the spawn site, which refuses only a
  // grok job whose cwd is an instar SOURCE tree. See grokBuildHeadlessBuilder.
  // (Historical note kept because the refusal name still appears in old logs:)
  // grok-build: refused with `grok-headless-cwd-ungated` until the scratch-cwd
  // wiring lands (grok-build spec §4.3 lane 3).
  //
  // No framework's headless lane is closed today. Kept (rather than deleted)
  // because it is the seam a future closed lane plugs into, and because the
  // fallback-substitution logic that consumes it is still load-bearing.
  void framework;
  return false;
}

/**
 * Pick the framework a CLOSED headless lane should fall back to — or null when
 * there is no honest choice, in which case the caller must let the lane's own
 * refusal stand.
 *
 * Round-13 (adversarial): the first version of this fallback hardcoded
 * `claude-code` with no check of `enabledFrameworks` and no launchability
 * probe, which is the opposite of the §5.2 pattern its own comment claimed to
 * mirror. On the operator's actual deliverable — a Grok-primary agent that may
 * never have enabled claude-code — every job would have spawned `claudePath`
 * (always populated) pointing at a binary that can be absent or unauthed. A
 * fallback that swaps one failure for a less legible one is not a fallback.
 */
export function resolveHeadlessFallbackFramework(input: {
  requested: IntelligenceFramework;
  enabledFrameworks?: ReadonlyArray<string>;
  frameworkBinaryPaths?: Partial<Record<IntelligenceFramework, string>>;
  claudePath?: string;
  binaryExists: (candidatePath: string) => boolean;
  env?: NodeJS.ProcessEnv;
  /**
   * Closed-lane predicate. Defaults to the live `headlessLaneIsClosed`.
   *
   * Injected because NO lane is closed today (grok's opened 2026-08-16), which
   * made the selection logic below unreachable — and unreachable logic whose
   * tests still pass is precisely the "guard that guards nothing" shape. The
   * seam stays exercised: callers that matter use the default, and the tests
   * state the closed-ness they are testing instead of depending on a global that
   * currently answers false to everything.
   */
  isClosed?: (framework: IntelligenceFramework) => boolean;
}): IntelligenceFramework | null {
  const isClosed = input.isClosed ?? headlessLaneIsClosed;
  if (!isClosed(input.requested)) return input.requested;
  // Prefer the agent's own enabled frameworks, in their declared order, and
  // only ever a framework whose headless lane is OPEN and whose binary is
  // actually present. claude-code is the last resort, not the assumption.
  // Round-14 (adversarial): `enabledFrameworks` is cast straight from JSON with
  // no membership filter, so a typo'd value arrived here verbatim, was returned
  // as the chosen framework, and turned a legible `grok-headless-cwd-ungated`
  // refusal into an unrelated "no builder registered" throw plus a disclosure
  // line naming a framework that does not exist. No impersonating spawn — the
  // builder lookup fails — but the failure stops naming itself.
  const KNOWN: ReadonlyArray<IntelligenceFramework> = [
    'claude-code', 'codex-cli', 'gemini-cli', 'pi-cli', 'grok-build', ANTIGRAVITY_CLI_FRAMEWORK,
  ];
  // Round-17 (adversarial): `'claude-code'` was appended UNCONDITIONALLY, so
  // the normative contract's "runs on an ENABLED framework" was false on
  // exactly this spec's deliverable shape — a grok-only agent that
  // deliberately did NOT enable claude-code still had its scheduled job
  // spawns land on the Claude account. That is a billing consequence chosen
  // by a fallback, not by the operator. claude-code is now a candidate only
  // when it is genuinely enabled (or when no list is configured at all, which
  // is the pre-existing single-framework default shape and must keep working).
  // When nothing qualifies the lane's own named refusal stands, which the
  // spec already calls the honest outcome on a single-framework machine.
  const enabled = ((input.enabledFrameworks ?? []) as IntelligenceFramework[]).filter((f) =>
    KNOWN.includes(f),
  );
  const noListConfigured = (input.enabledFrameworks ?? []).length === 0;
  const candidates: IntelligenceFramework[] = [
    ...enabled,
    ...(noListConfigured || enabled.includes('claude-code') ? (['claude-code'] as const) : []),
  ];
  for (const candidate of candidates) {
    if (headlessLaneIsClosed(candidate)) continue;
    // EXPLICIT FRAMEWORK-KEYED BINARY ONLY (round-15 adversarial + security).
    // Round-14's guard closed the direction it was written for and left the
    // INVERSE open, which is worse: on a grok-primary agent `config.claudePath`
    // holds the GROK binary (Config sets it from the configured framework), and
    // the guard exempted `claude-code` — so the fallback resolved label
    // claude-code onto the grok binary and spawned it through the CLAUDE
    // builder, which supplies none of the grok lane's controls: no forced
    // GROK_DISABLE_API_KEY_AUTH, no metered-key scrub, no auth preflight, no
    // tool deny-list, no scratch cwd, no budget record. That defeats invariant 1
    // on the exact shape this spec calls its deliverable. A bare command name
    // (pi's `pi`) was likewise accepted with NO presence evidence, pre-empting a
    // working framework.
    //
    // The rule that closes both: a fallback candidate must have its OWN
    // explicitly-keyed binary path, present on disk. Nothing inferred, nothing
    // compat-shared. When no candidate qualifies the function returns null and
    // the closed lane's own named refusal stands — which is the honest outcome
    // on a single-framework machine, not a regression.
    const bin = input.frameworkBinaryPaths?.[candidate];
    if (!bin || !bin.includes('/')) continue;
    // Round-14 (lessons) found the first half of this: a candidate that looked
    // "present" only because the CLAUDE binary exists. The explicit-keyed rule
    // above subsumes it — an entry in `frameworkBinaryPaths[candidate]` is only
    // written when THAT framework's CLI was detected or the operator set it.
    if (input.binaryExists(bin)) return candidate;
  }
  return null;
}

/**
 * Does a resolved framework binary actually exist on disk?
 *
 * Round-17 (security) found the grok "binary present" gates were DEAD CODE:
 * `resolveGrokBinaryPath` is TOTAL — it always falls through to a
 * $GROK_HOME-relative path — so `if (!grokPath)` could never fire, and an
 * operator who enabled grok-build without installing the CLI got a green
 * "registered" line instead of the install prompt. That is the round-11 fix's
 * inverse: routing every caller through one canonical resolver was right, and
 * it silently removed the resolver's ability to report ABSENCE.
 *
 * Keeping the resolver total is correct (a session lane WANTS a path so the
 * pane fails loudly and visibly). Absence belongs at the GATE sites, which is
 * what this is for.
 *
 * Tri-state on purpose. `false` means "looked, genuinely not there" — the only
 * value a gate should act on. `'unknown'` means the probe itself could not
 * answer (unreadable PATH, fs error); a gate must NOT refuse on that, because
 * refusing on a broken prober turns a diagnostic into an outage. Only an
 * explicit `false` earns the refusal.
 */
export function frameworkBinaryExists(bin: string | undefined): boolean | 'unknown' {
  if (!bin) return false;
  try {
    if (bin.includes('/')) return fs.existsSync(bin);
    const pathEntries = (process.env.PATH ?? '').split(':').filter(Boolean);
    if (pathEntries.length === 0) return 'unknown';
    return pathEntries.some((dir) => fs.existsSync(`${dir}/${bin}`));
  } catch {
    // @silent-fallback-ok: a prober failure is not evidence of absence.
    return 'unknown';
  }
}

export function resolveFrameworkBinaryPath(input: {
  framework: IntelligenceFramework;
  frameworkBinaryPaths?: Partial<Record<IntelligenceFramework, string>>;
  claudePath?: string;
  /**
   * The agent's RESOLVED runtime framework (round-16 security). `claudePath` is
   * only the Claude binary when the agent is claude-primary — `Config` sets it
   * from the CONFIGURED framework, so on a grok-primary agent it holds the GROK
   * binary. Without this input the `claude-code` arm returned grok's binary
   * under Claude's label, and `TopicProfileResolver.isLaunchable` (which calls
   * this same resolver) then reported the pin LAUNCHABLE, fired no § 5.2 notice,
   * and spawned grok through the Claude builder — the round-15 inverse, one
   * label over. Absent ⇒ the historical behaviour, so existing callers are
   * unchanged.
   */
  configuredFramework?: IntelligenceFramework;
  env?: NodeJS.ProcessEnv;
}): string | undefined {
  const env = input.env ?? process.env;
  // Round-10 (decision-completeness): grok has TWO operator levers and each
  // consumer used to honour only ONE — the adapter read `GROK_BUILD_PATH` and
  // never `frameworkBinaryPaths`; this fence read `frameworkBinaryPaths` and
  // never `GROK_BUILD_PATH`. Setting either lever therefore relocated one lane
  // while the other resolved elsewhere: precisely the split-roots failure
  // § 2.1's normative order exists to make impossible. Grok now delegates to
  // the ONE canonical resolver rather than reimplementing the ladder here.
  if (input.framework === 'grok-build') {
    return resolveGrokBinaryPath({
      env,
      configuredPath: input.frameworkBinaryPaths?.['grok-build'],
    });
  }
  if (input.framework === ANTIGRAVITY_CLI_FRAMEWORK) {
    // ONE canonical agy resolver (config lever → detection → Homebrew path).
    // Fenced like every non-Claude framework: when nothing resolves, the bare
    // `agy` name fails loudly in the pane instead of running claudePath.
    return resolveAgyBinaryPath(input.frameworkBinaryPaths?.[ANTIGRAVITY_CLI_FRAMEWORK]) ?? 'agy';
  }
  const configured = input.frameworkBinaryPaths?.[input.framework];
  if (configured) return configured;
  switch (input.framework) {
    case 'pi-cli':
      // A bare name lets PATH resolution work when detection missed an install.
      return 'pi';
    case 'codex-cli':
    case 'gemini-cli':
      // FENCED (round-16 lessons). These kept the historical `claudePath`
      // fallback for two rounds on the reasoning that fencing them was another
      // spec's scope. Round 15 produced the evidence that overturns it: on a
      // grok-primary agent `config.claudePath` is set to the GROK binary, so
      // this arm was not "fall back to Claude" at all — a codex- or
      // gemini-pinned topic on that machine resolved to grok, was reported
      // LAUNCHABLE by the §5.2 probe, and would have spawned grok under another
      // framework's builder with none of the grok lane's billing or confinement
      // controls. Fencing therefore CLOSES an impersonation rather than
      // introducing a behaviour change, which is the opposite of the earlier
      // rationale. A bare name lets PATH resolution work where the CLI is
      // installed but undetected; a missing binary then fails loudly in the
      // pane instead of running someone else's.
      return input.framework === 'codex-cli' ? 'codex' : 'gemini';
    default:
      // claude-code: `claudePath` is trustworthy ONLY on a claude-primary
      // agent. When the agent runs another framework and Claude was never
      // detected (so there is no keyed entry above), returning claudePath hands
      // back THAT framework's binary under the claude-code label. A bare
      // `claude` lets PATH resolution work where Claude is installed but
      // undetected, and fails loudly in the pane otherwise.
      if (input.configuredFramework && input.configuredFramework !== 'claude-code') {
        return 'claude';
      }
      return input.claudePath;
  }
}

/**
 * Options for a headless (prompt-and-exit) launch. Mirrors the shape
 * SessionManager.spawnSession passes when invoking the CLI with a
 * one-shot prompt — Claude uses `-p <prompt>`, Codex uses
 * `exec --json <prompt>`.
 */
export interface HeadlessLaunchOptions {
  /** Absolute path to the CLI binary for the selected framework. */
  binaryPath: string;
  /** The one-shot prompt to send. */
  prompt: string;
  /**
   * Optional model identifier passed straight through to the CLI's
   * model flag. For Claude this is a tier name (opus/sonnet/haiku) or
   * a full id; for Codex this is a Codex model id (gpt-5.3-codex etc.).
   * Caller is responsible for picking the right shape — see
   * intelligenceProviderFactory's resolveModelId for tier-to-model
   * mapping per framework.
   */
  model?: string;
  /**
   * Codex sandbox mode override. When set → `-s <mode> --ask-for-approval
   * never`. When absent, the headless default is `-s workspace-write` (jobs
   * stay sandboxed) unless `codexAllowMcpTools` is set, which selects
   * `--dangerously-bypass-approvals-and-sandbox` for reply workers.
   */
  codexSandboxMode?: 'read-only' | 'workspace-write' | 'danger-full-access';
  /**
   * Phase 6 local-model adapter — when set, the codex-cli builder
   * emits `--oss --local-provider <provider>` so the spawn talks to a
   * local Ollama/LM Studio instance instead of OpenAI. The model field
   * becomes the local model id (e.g. `llama3.2:latest`,
   * `qwen2.5-coder:7b`). The `defaultModel` (for raw tier resolution)
   * is bypassed since local models don't share OpenAI's tier
   * vocabulary.
   */
  codexLocalProvider?: 'ollama' | 'lmstudio';
  /**
   * Per-spawn Codex threadline MCP override — see InteractiveLaunchOptions.
   * Emits `-c mcp_servers.threadline.{command,args}=...` so this agent's
   * headless codex worker (notably Threadline inbound-reply spawns) uses ITS
   * OWN threadline MCP, not whichever agent last won the shared config.
   */
  codexThreadlineMcp?: { command: string; args: string[] };
  /** Threadline MCP over local HTTP — see InteractiveLaunchOptions.codexThreadlineHttpArgs. */
  codexThreadlineHttpArgs?: string[];
  /**
   * When true, a codex-cli headless spawn launches with
   * `--dangerously-bypass-approvals-and-sandbox` so it can make MCP tool calls
   * (e.g. threadline_send to reply). Required for Threadline inbound-reply
   * workers — codex cancels MCP calls under any sandbox. Leave false for jobs:
   * they keep the workspace-write sandbox (they ingest external content and
   * don't use MCP). No effect on non-codex frameworks.
   */
  codexAllowMcpTools?: boolean;
  /**
   * Topic Profile — per-topic Claude Code `--effort` level pin (a DIRECT pin
   * of the CLI flag value: low|medium|high|xhigh|max). When set, the
   * claude-code headless builder pushes `--effort <level>` right after the
   * `--model` block and before the `-p` prompt. Validated against the closed
   * enum INSIDE the builder — an unknown value is dropped. No-op on non-claude
   * frameworks.
   */
  effort?: EffortLevel;
  /** Claude Code dynamic-workflow opt-in. Claude deliberately does not expose
   * ultracode as a `--effort` value; the supported programmatic surface is the
   * `ultracode` prompt keyword. Strict no-op on non-Claude frameworks. */
  ultracode?: boolean;
  /**
   * Per-job thinking mode (docs/specs/job-launch-intent-record.md §2). Clamped to the enum by
   * `buildHeadlessLaunch` (anything else is dropped as `invalid`), then mapped exactly as the
   * interactive builder maps it: claude-code `--effort <level>` or, for `off`,
   * MAX_THINKING_TOKENS=0; codex-cli `-c model_reasoning_effort=...` before `-m`; engines with
   * no reasoning knob record `not-supported`. A direct `effort` pin wins (D3).
   */
  thinkingMode?: ThinkingMode;
  /**
   * Per-job advisor model (docs/specs/job-advisor-model.md). Clamped to ADVISOR_MODELS by
   * `buildHeadlessLaunch`. Claude Code gets `--advisor <model>` before the `-p` positional; every
   * other engine has no advisor and records `not-supported`, so a run that falls back to another
   * framework shows the setting as dropped. Off unless a job sets it.
   */
  advisorModel?: string;
  /** Per-job Code Mode (docs/specs/job-code-mode.md): never runs headless; recorded `headless-lane`. */
  codeMode?: string;
  /**
   * antigravity-cli only: the account's signed-in home, used as HOME for the
   * agy child (the per-account swap mechanism). Absent ⇒ the inherited HOME.
   */
  configHome?: string;
  /** antigravity-cli only: `--print-timeout` for a headless job, in seconds (default 3600). */
  agyTimeoutSec?: number;
  /**
   * antigravity-cli only: the job's run log (`--log-file`) in the slot's 0700
   * run-logs folder (slotFolder.createAgyRunLog, D12). Absent ⇒ the job's private
   * scratch dir.
   */
  agyLogFile?: string;
  /**
   * antigravity-cli only: where the job's private scratch dir (0600 prompt file, agy
   * output) is created — the slot's 0700 job-scratch folder (slotFolder.ensureAgyJobScratchRoot).
   * Absent ⇒ the system temp dir.
   */
  agyScratchRoot?: string;
}

export interface HeadlessLaunchSpec {
  /** Args to append after the tmux env-var block, starting with the binary path. */
  argv: string[];
  /**
   * Framework-specific environment-variable additions/clears. Caller
   * merges these into the tmux `-e` flags alongside the universal
   * INSTAR_* / DATABASE_URL clearing block.
   */
  envOverrides: Record<string, string>;
}

type HeadlessBuilder = (options: HeadlessLaunchOptions) => HeadlessLaunchSpec & Partial<LaunchIntentOutcome>;

export function withClaudeUltracodePrompt(prompt: string, enabled?: boolean): string {
  return enabled ? `ultracode\n\n${prompt}` : prompt;
}

const claudeCodeHeadlessBuilder: HeadlessBuilder = (options) => {
  const argv: string[] = [options.binaryPath, '--dangerously-skip-permissions'];
  const resolved = resolveModelForFramework('claude-code', options.model);
  if (resolved) {
    argv.push('--model', resolved);
  }
  // Topic Profile — direct `--effort` pin, emitted right after the --model
  // block and before the `-p` prompt positional. Validated against the closed
  // enum INSIDE the builder (defense in depth): an unknown value is dropped.
  const headlessEffort = validateEffortLevel(options.effort);
  if (headlessEffort) {
    argv.push('--effort', headlessEffort);
  }
  // Per-job thinking mode, already clamped by buildHeadlessLaunch; same translation and pin
  // precedence as the interactive builder, placed with the pin before the `-p` positional.
  const thinking = options.thinkingMode ? claudeThinkingTranslator(options.thinkingMode, headlessEffort) : null;
  if (thinking) argv.push(...thinking.argv);
  argv.push('-p', withClaudeUltracodePrompt(options.prompt, options.ultracode));
  const envOverrides: Record<string, string> = {
    // Same nested-detection prevention as interactive launches.
    CLAUDECODE: '',
    ...(thinking?.env ?? {}),
  };
  return thinking ? { argv, envOverrides, applied: thinking.applied, dropped: thinking.dropped } : { argv, envOverrides };
};

const codexCliHeadlessBuilder: HeadlessBuilder = (options) => {
  // Mirror the openai-codex adapter's transport spawn shape:
  //   `codex exec --json --skip-git-repo-check <approval/sandbox> -m <model> <prompt>`
  // The `--json` flag makes Codex emit a JSONL event stream on stdout
  // instead of TUI output — same data the agenticSessionHeadless path
  // already consumes for normalization.
  // Phase 6 local-provider branch — when codexLocalProvider is set,
  // emit `--oss --local-provider <p>` and pass the model verbatim
  // (local models like `llama3.2:latest` don't map through the
  // OpenAI tier vocabulary). Otherwise, the OpenAI/ChatGPT-subscription
  // path with the standard tier resolver.
  const isLocal = options.codexLocalProvider !== undefined;
  const model = isLocal
    ? (options.model ?? 'llama3.2:latest')
    : (resolveModelForFramework('codex-cli', options.model ?? 'balanced') ?? 'gpt-6.2-sol');
  const argv: string[] = [
    options.binaryPath,
    'exec',
    '--json',
    '--skip-git-repo-check',
  ];
  if (isLocal) {
    argv.push('--oss', '--local-provider', options.codexLocalProvider!);
  }
  // Sandbox/approval selection:
  //   • explicit codexSandboxMode  → `-s <mode> --ask-for-approval never`
  //   • codexAllowMcpTools (reply)  → `--dangerously-bypass-approvals-and-sandbox`
  //   • default (jobs)              → `-s workspace-write`
  //
  // Why bypass is required for MCP: under ANY `-s <sandbox>` + `--ask-for-
  // approval never`, `codex exec` cancels MCP tool calls ("user cancelled MCP
  // tool call"), AND the sandbox blocks the MCP server's localhost transport —
  // both verified against codex 0.133. So a Threadline reply worker (which MUST
  // call threadline_send) can only succeed under full bypass. We scope that to
  // reply spawns (codexAllowMcpTools) and keep scheduled JOBS sandboxed under
  // workspace-write, since jobs ingest external content and don't use MCP.
  if (options.codexSandboxMode) {
    argv.push('-s', options.codexSandboxMode, '--ask-for-approval', 'never');
  } else if (options.codexAllowMcpTools) {
    argv.push('--dangerously-bypass-approvals-and-sandbox');
  } else {
    argv.push('-s', 'workspace-write');
    // Codex's workspace-write policy defaults network access OFF. Instar's
    // headless workers must be able to reach their own agent API for capability
    // discovery and grounded verification, so opt in at the invocation (not in
    // the operator's machine-local ~/.codex/config.toml). This preserves the
    // filesystem sandbox and wins deterministically over either value in the
    // user config. CODEX_SANDBOX_NETWORK_DISABLED remains Codex's diagnostic
    // control: if a host/policy removes this grant, commands inside the worker
    // see it set rather than having to infer sandbox denial from curl's 000.
    argv.push('-c', 'sandbox_workspace_write.network_access=true');
    // Codex 0.180.0 turned automatic approval review ON for workspace-write runs: a job could ask to
    // leave the sandbox and be let out with nobody there. `never` was `codex exec`'s behaviour before.
    // Set as config: `codex exec` has no --ask-for-approval flag.
    argv.push('-c', 'approval_policy="never"');
  }
  // Run instar's own safety hooks without a persisted-trust requirement (same
  // rationale as the interactive builder; capability-gated for codex <0.133).
  if (codexSupportsHookTrustBypass(options.binaryPath)) {
    argv.push('--dangerously-bypass-hook-trust');
  }
  // -c overrides must precede the positional prompt in `codex exec`.
  argv.push(...codexThreadlineWiringFlags(options));
  // Per-job thinking mode (spec §2): the `-c model_reasoning_effort` pair, like every -c
  // override, goes before `-m <model> <prompt>` — with or without the --oss local provider.
  const thinking = options.thinkingMode ? codexThinkingTranslator(options.thinkingMode, null) : null;
  if (thinking) argv.push(...thinking.argv);
  // After the sandbox and network overrides, before the positional prompt.
  argv.push(...CODEX_NO_MODEL_NUDGE_FLAGS);
  argv.push(...CODEX_NO_TMUX_IN_SHELL_FLAGS);
  argv.push('-m', model, options.prompt);
  return {
    ...(thinking ? { applied: thinking.applied, dropped: thinking.dropped } : {}),
    argv,
    envOverrides: {
      // Spec 12 Rule 1a is enforced inside Codex CLI's process tree via
      // the env-allowlist helper. The tmux -e block here adds session-
      // level overrides; the canonical OPENAI_API_KEY scrubbing happens
      // when SessionManager merges these with the universal block AND
      // the framework-specific provider-env logic.
      CLAUDECODE: '',
    },
  };
};

const geminiCliHeadlessBuilder: HeadlessBuilder = (options) => {
  // Gemini CLI headless (prompt-and-exit) — the CANONICAL one-shot argv:
  //   gemini -m <model> --approval-mode default -p <prompt>
  // This mirrors the gemini adapter's transport (buildGeminiOneShotArgv).
  // --approval-mode default is pinned (NEVER --yolo / --approval-mode yolo on
  // this path); the prompt is exactly one argv element (the value of -p), so a
  // leading-dash prompt can't be re-parsed as a flag.
  const model = resolveModelForFramework('gemini-cli', options.model) ?? 'gemini-2.5-flash';
  const argv: string[] = [
    options.binaryPath,
    '-m', model,
    '--approval-mode', 'default',
    '-p', options.prompt,
  ];
  return {
    argv,
    envOverrides: {
      // The canonical Google/Gemini billing-var scrubbing happens when
      // SessionManager merges these with the universal block + the
      // framework-specific provider-env logic (the Rule-1a analog lives in
      // providers/adapters/gemini-cli/transport/geminiSpawn.ts for the
      // direct-spawn path). Clear CLAUDECODE as defense-in-depth.
      CLAUDECODE: '',
    },
  };
};

const piCliHeadlessBuilder: HeadlessBuilder = (options) => {
  // pi headless (prompt-and-exit) — the canonical one-shot argv, verified
  // hands-on in the P0.1 eval (pi 0.78.1):
  //   pi -p --mode json --no-session --offline [--model provider/id] <prompt>
  // `--mode json` emits a JSONL event stream on stdout (message/tool events
  // with usage + cost on message_end) — same consumption shape as
  // `codex exec --json`. `--no-session` keeps one-shots ephemeral.
  // `--offline` skips pi's startup network operations (first-boot fd/ripgrep
  // downloads, update checks) so a job spawn can't stall on GitHub.
  // The prompt is exactly one argv element, so a leading-dash prompt can't
  // be re-parsed as a flag (same hardening note as the gemini builder).
  const argv: string[] = [options.binaryPath, '-p', '--mode', 'json', '--no-session', '--offline'];
  const resolvedModel = resolveModelForFramework('pi-cli', options.model);
  if (resolvedModel) {
    argv.push('--model', resolvedModel);
  }
  argv.push(options.prompt);
  return {
    argv,
    envOverrides: {
      // Same nested-detection prevention as the other builders.
      CLAUDECODE: '',
    },
  };
};



/**
 * Env overrides for a grok HEADLESS job spawn.
 *
 * Mirrors the one-shot adapter's billing containment rather than reinventing it:
 * a metered API key must never be reachable, so the api-key path is force-killed
 * per spawn regardless of what the parent environment carries. The adapter's
 * `buildGrokChildEnv` is an allow-list over a fresh env, which does not fit the
 * tmux `-e` model here (tmux MERGES these into the inherited environment), so
 * this sets the kill switch and CLEARS the billing vars explicitly.
 */
function buildGrokHeadlessEnvOverrides(): Record<string, string> {
  return {
    // The switch the adapter forces on every spawn: no API-key auth, session only.
    GROK_DISABLE_API_KEY_AUTH: '1',
    // Cleared, not merely unset — tmux inherits the server env otherwise.
    XAI_API_KEY: '',
    GROK_API_KEY: '',
  };
}

/**
 * Materialise a grok headless prompt into a private file and return its path.
 *
 * WHY A FILE AND NOT `-p <prompt>`. argv is world-readable: `ps` shows the full
 * command line of every process on the machine to any local principal, so a
 * prompt passed as an argument is legible to anything running on the box for the
 * lifetime of the job. The adapter lane established `--prompt-file` for exactly
 * this reason, and the standing instruction for this integration is prompts via
 * `--prompt-file`, never argv. The first cut of the headless builder used `-p`
 * anyway, under a self-granted carve-out for "internal scheduler-authored
 * prompts" — but job prompts carry task context, and the exposure does not care
 * who authored the string.
 *
 * Measured before adopting: `grok --model grok-4.6 --prompt-file <path>` prints
 * the response to stdout and exits 0 in ~3.4s, the same behaviour class as `-p`.
 *
 * Lifecycle: 0600, inside a `mkdtemp` dir whose name is unpredictable and
 * per-call-owned (a fixed shared subdir under tmpdir is pre-creatable by another
 * principal). Deliberately the SAME `grok-scratch-` prefix the adapter lane uses,
 * so the crash-orphan sweeper that already exists there collects these too. grok
 * reads the prompt at startup, so the file is unneeded after spawn and the
 * sweeper's one-hour staleness gate cannot pull it from under a running job.
 */
export function writeGrokPromptFile(prompt: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grok-scratch-'));
  const file = path.join(dir, 'prompt.txt');
  // `wx` fails rather than truncating if the path somehow already exists.
  fs.writeFileSync(file, prompt, { mode: 0o600, flag: 'wx' });
  return file;
}

/**
 * CMT-169 (car 1 of CMT-136): frameworks whose headless CLI reads the prompt from stdin, and what
 * stands in the prompt's argv slot when it does. null = drop it (`claude -p` with no positional
 * reads stdin, measured on claude 2.1.340); '-' = `codex exec … -` (codex exec --help, 0.172.0).
 * Any framework not listed keeps the prompt in argv. Undo: make this map empty.
 */
export const HEADLESS_STDIN_PROMPT_ARG: Partial<Record<IntelligenceFramework, string | null>> = {
  [CLAUDE_CODE_FRAMEWORK]: null,
  [CODEX_CLI_FRAMEWORK]: '-',
};

/**
 * Opens the prompt file as stdin, deletes it and its private directory, then execs the CLI: the
 * pane process is the CLI itself with no prompt in its argv, and the file is gone before the CLI
 * starts. `$0` is the file, `"$@"` the CLI argv; both travel as positional parameters, never
 * spliced into the script text.
 */
export const HEADLESS_STDIN_WRAPPER_SCRIPT = 'exec <"$0" && rm -f -- "$0" && rmdir -- "${0%/*}" && exec "$@"';

/**
 * Take the prompt out of a FINAL headless argv (after every flag insertion) and deliver it on
 * stdin through HEADLESS_STDIN_WRAPPER_SCRIPT. Claude: the value after `-p`. Codex: the last
 * element, which must equal `prompt`. Returns null (argv unchanged) for any other framework or
 * when the prompt is not where it is expected, so a shape this does not recognise keeps working
 * as before rather than losing its prompt.
 */
export function moveHeadlessPromptToStdin(
  framework: IntelligenceFramework,
  argv: readonly string[],
  prompt: string,
  tmpRoot: string = os.tmpdir(),
): { argv: string[]; promptFile: string } | null {
  if (!Object.prototype.hasOwnProperty.call(HEADLESS_STDIN_PROMPT_ARG, framework)) return null;
  const slot = HEADLESS_STDIN_PROMPT_ARG[framework];
  if (slot === undefined) return null;
  let at: number;
  if (slot === null) {
    at = argv.indexOf('-p') + 1;
    if (at <= 0 || at >= argv.length) return null;
  } else {
    at = argv.length - 1;
    if (at < 0 || argv[at] !== prompt) return null;
  }
  const text = argv[at];
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'instar-prompt-'));
  const promptFile = path.join(dir, 'prompt.txt');
  fs.writeFileSync(promptFile, text, { mode: 0o600, flag: 'wx' });
  const rest = slot === null ? [...argv.slice(0, at), ...argv.slice(at + 1)] : [...argv.slice(0, at), slot];
  return { argv: ['/bin/sh', '-c', HEADLESS_STDIN_WRAPPER_SCRIPT, promptFile, ...rest], promptFile };
}

const grokBuildHeadlessBuilder: HeadlessBuilder = (options) => {
  // grok headless one-shot (spec §4.1). The prompt goes through a private file,
  // never argv — see writeGrokPromptFile for why, and for what was measured
  // before switching.
  //
  // OPENED 2026-08-16 on an operator decision, and the bound MOVED rather than
  // being dropped. It previously refused outright, pending "a scratch cwd at the
  // SessionManager spawn site". Measuring what instar jobs actually do showed a
  // scratch cwd would have made the lane useless: job bodies read
  // `.instar/config.json` and `.instar/state/*` by RELATIVE path, so an empty
  // temp dir breaks most of the 33 shipped jobs while satisfying the letter of
  // the old note.
  //
  // The REAL concern in that note was narrower than the remedy: "running a
  // self-updating CLI with the repo as its working tree". For an ordinary agent
  // the spawn cwd is its own agent home (config + state), not an instar
  // checkout — the source-tree case only arises on a DEV agent. So the refusal
  // is now scoped to exactly that case, at the spawn site, via the detector
  // instar already has (`isInstarSourceTree`, which fails CLOSED). A job on an
  // ordinary agent runs; a grok job that would open a self-updating CLI onto an
  // instar source checkout still refuses, by name.
  const argv = [options.binaryPath];
  // Map the GENERIC tier to a real grok model id. Passing `options.model`
  // straight through is what shipped the exit-0-empty bug: a job declaring the
  // tier `haiku` handed grok the literal "haiku", grok answered "unknown model
  // id" and EXITED 0, and instar recorded `result: "success"` for a job that did
  // nothing. Every other headless builder already routes through this resolver;
  // this one did not, which is exactly why it was the one that broke.
  const resolved = resolveModelForFramework('grok-build', options.model);
  if (resolved) argv.push('--model', resolved);
  // WITHOUT THIS FLAG THE LANE IS WORSE THAN CLOSED. Measured against grok 1.x
  // on 2026-08-16: a headless run silently DROPS any tool call that would need
  // approval, then exits 0. Asked to create a file, grok answers "I'll create
  // made.txt…", creates nothing, and reports success — so every job that writes
  // anything would have been recorded as successful while doing no work. Reads
  // are unaffected (a read of a marker file returned the real contents), which
  // is exactly why this is invisible: a job that only reads looks healthy.
  //
  // Measured per mode, same prompt, file-created as the only success signal:
  //   (none) / acceptEdits / dontAsk → NOT created, exit 0
  //   auto / bypassPermissions       → created
  // `dontAsk` is the trap: it reads as the obvious choice and does not work.
  //
  // bypassPermissions over auto because `auto`'s boundary is uncharacterized. An
  // under-permissive mode fails SILENTLY here — a dropped tool call still exits 0
  // — so a mode that might approve only some operations reintroduces the exact
  // invisible failure. Jobs on other frameworks already run unattended with full
  // machine access (claude uses --dangerously-skip-permissions), and the lane's
  // own bound still refuses an instar source checkout.
  argv.push('--permission-mode', 'bypassPermissions');
  argv.push('--prompt-file', writeGrokPromptFile(options.prompt));
  return { argv, envOverrides: buildGrokHeadlessEnvOverrides() };
};

/** Default `--print-timeout` for an agy headless job (seconds). */
export const AGY_HEADLESS_DEFAULT_TIMEOUT_SEC = 3600;

const antigravityCliHeadlessBuilder: HeadlessBuilder = (options) => {
  // Scheduled-job lane. The whole launch shape (NDJSON prompt file on stdin
  // via `/bin/sh -c 'exec "$@" < "$0"'`, `--mode accept-edits
  // --dangerously-skip-permissions --output-format stream-json`, `-p=` last) is
  // owned by the adapter's transport/agyHeadless.ts and was measured on agy
  // 1.5.21 (Helper 3): `accept-edits` alone auto-denies every shell command and
  // still exits 0. The read-only `--mode plan --sandbox` form belongs to the
  // REVIEW lane only (crossModelReviewer), never here (Justin 2026-12-01 20:50).
  // argv[0] is /bin/sh; `exec` replaces it, so the live process IS agy.
  const resolvedModel = resolveModelForFramework(ANTIGRAVITY_CLI_FRAMEWORK, options.model);
  const job = buildAgyHeadlessJobLaunch({
    binaryPath: options.binaryPath,
    prompt: options.prompt,
    ...(resolvedModel ? { model: resolvedModel } : {}),
    timeoutSec: options.agyTimeoutSec ?? AGY_HEADLESS_DEFAULT_TIMEOUT_SEC,
    ...(options.agyLogFile ? { logFile: options.agyLogFile } : {}),
    ...(options.agyScratchRoot ? { tmpRoot: options.agyScratchRoot } : {}),
  });
  return {
    argv: job.argv,
    envOverrides: {
      ...job.envOverrides,
      CLAUDECODE: '',
      ...agyEnvClears(),
      ...(options.configHome ? { HOME: options.configHome } : {}),
      AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
    },
  };
};

const HEADLESS_BUILDERS: Record<IntelligenceFramework, HeadlessBuilder> = {
  'claude-code': claudeCodeHeadlessBuilder,
  'codex-cli': codexCliHeadlessBuilder,
  'gemini-cli': geminiCliHeadlessBuilder,
  'pi-cli': piCliHeadlessBuilder,
  'grok-build': grokBuildHeadlessBuilder,
  [ANTIGRAVITY_CLI_FRAMEWORK]: antigravityCliHeadlessBuilder,
};

/**
 * Build the argv + env overrides for a headless (one-shot prompt)
 * session in the given framework. Companion to `buildInteractiveLaunch`
 * for the prompt-and-exit path that backs SessionManager.spawnSession,
 * UpgradeNotifyManager, PipeSessionSpawner, and any future code that
 * needs an agent to handle a single prompt without staying interactive.
 *
 * @example
 *   const spec = buildHeadlessLaunch('codex-cli', {
 *     binaryPath: '/usr/local/bin/codex',
 *     prompt: 'summarize this thread',
 *     model: 'gpt-5.3-codex',
 *   });
 *   // → spec.argv = ['/usr/local/bin/codex', 'exec', '--json',
 *   //                '--skip-git-repo-check', '-s', 'workspace-write',
 *   //                '-m', 'gpt-5.3-codex', 'summarize this thread']
 */
export function buildHeadlessLaunch(
  framework: IntelligenceFramework,
  options: HeadlessLaunchOptions,
): HeadlessLaunchSpec & LaunchIntentOutcome {
  const builder = HEADLESS_BUILDERS[framework];
  if (!builder) {
    throw new Error(`No headless launch builder registered for framework "${framework}"`);
  }
  // Clamp first (spec §2): an out-of-enum value never reaches a builder or the record.
  const clamp = clampThinkingMode(options.thinkingMode);
  const thinkingMode = supportedThinkingMode(clamp.mode, framework, options.model, options.codexLocalProvider);
  const spec = withLaunchIntent(builder({ ...options, thinkingMode }), clamp, thinkingMode !== clamp.mode);
  const withAdv = withAdvisor(spec, builder === claudeCodeHeadlessBuilder ? 'headless' : null, clampAdvisorModel(options.advisorModel));
  return withCodeMode(withAdv, builder === claudeCodeHeadlessBuilder ? 'headless' : null, clampCodeMode(options.codeMode));
}

/**
 * Add the advisor to a finished launch spec and its launch record (job-advisor-model). Only
 * Claude Code has an advisor. Headless: `--advisor <model>` goes immediately before the `-p`
 * prompt positional (the prompt must stay last). Interactive (the rerouted job lane): the argv
 * carries flags only, so it is appended. Any other engine records `not-supported`; an
 * out-of-enum value records `invalid` and sends nothing.
 */
function withAdvisor<S extends { argv: string[] } & LaunchIntentOutcome>(
  spec: S,
  lane: 'headless' | 'interactive' | null,
  clamp: { model?: LaunchAdvisorModel; invalid?: true },
): S {
  if (clamp.invalid) {
    return { ...spec, dropped: [...spec.dropped, { feature: 'advisorModel', reason: 'invalid' }] };
  }
  if (!clamp.model) return spec;
  const promptAt = spec.argv.indexOf('-p'); // the first '-p' is the flag; the prompt text after it may be anything
  if (lane === null || (lane === 'headless' && promptAt < 0)) {
    return { ...spec, dropped: [...spec.dropped, { feature: 'advisorModel', requestedValue: clamp.model, reason: 'not-supported' }] };
  }
  const argv = lane === 'headless'
    ? [...spec.argv.slice(0, promptAt), '--advisor', clamp.model, ...spec.argv.slice(promptAt)]
    : [...spec.argv, '--advisor', clamp.model];
  return {
    ...spec,
    argv,
    applied: [...spec.applied, { feature: 'advisorModel', requestedValue: clamp.model, value: clamp.model, channel: 'argv' }],
  };
}

/**
 * Whether this framework's interactive launch can run Code Mode (job-code-mode): keyed off the
 * builder table, so no engine name is spelled out here or at the call site.
 */
export function interactiveLaunchRunsCodeMode(framework: IntelligenceFramework): boolean {
  return BUILDERS[framework] === claudeCodeBuilder;
}

/**
 * Add Code Mode to a finished launch spec and its record (job-code-mode). Only an interactive
 * Claude Code launch can run it: the env channel gets CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1.
 * Headless Claude Code records `headless-lane` (Code Mode never starts under `-p`); any other
 * engine records `not-supported`; `off` sends nothing and records nothing beyond the request;
 * an out-of-enum value records `invalid`.
 */
function withCodeMode<S extends { envOverrides: Record<string, string> } & LaunchIntentOutcome>(
  spec: S,
  lane: 'headless' | 'interactive' | null,
  clamp: { mode?: LaunchCodeMode; invalid?: true },
): S {
  if (clamp.invalid) return { ...spec, dropped: [...spec.dropped, { feature: 'codeMode', reason: 'invalid' }] };
  if (clamp.mode !== 'on') return spec;
  if (lane !== 'interactive') {
    return { ...spec, dropped: [...spec.dropped, { feature: 'codeMode', requestedValue: 'on', reason: lane === 'headless' ? 'headless-lane' : 'not-supported' }] };
  }
  return {
    ...spec,
    envOverrides: { ...spec.envOverrides, [CODE_MODE_ENV]: '1' },
    applied: [...spec.applied, { feature: 'codeMode', requestedValue: 'on', value: `${CODE_MODE_ENV}=1`, channel: 'env' }],
  };
}

/** Per-engine thinking-mode translators, keyed by the engine's headless builder (so this table
 *  names no framework id: the builders are already keyed by engine). */
const THINKING_TRANSLATORS = new Map<HeadlessBuilder, ThinkingTranslator>([
  [claudeCodeHeadlessBuilder, claudeThinkingTranslator],
  [codexCliHeadlessBuilder, codexThinkingTranslator],
]);

/**
 * The `applied` entry a launch on `framework` would record for `mode` with no effort pin, or
 * null when the engine has no native setting (or the framework is unknown). Pure: it runs only
 * the translation, never a builder. Used by the dev-rung graduation counter to check that a
 * recorded native value is the launched engine's real mapping.
 */
export function expectedThinkingModeApplied(framework: string, mode: ThinkingMode, model?: unknown): LaunchFeature | null {
  const builder = (HEADLESS_BUILDERS as Record<string, HeadlessBuilder | undefined>)[framework];
  if (persistentThinkingError(mode, framework, model)) return null;
  const translate = builder ? THINKING_TRANSLATORS.get(builder) : undefined;
  return translate ? translate(mode, null).applied[0] ?? null : null;
}

/**
 * Extra claude-code headless flags spliced before the `-p` prompt positional:
 *  - `--allowedTools <list>` — the per-session tool-scope allowlist.
 *  - `--strict-mcp-config --mcp-config {"mcpServers":{}}` — the no-project-MCP
 *    spawn: a headless one-shot `claude -p` session that inherits the project
 *    `.mcp.json` HANGS on boot when that set includes interactively-authenticated
 *    remote MCP servers (they can't complete OAuth headless), so it never
 *    processes its prompt. An empty strict MCP config makes claude ignore the
 *    project config and start with zero MCP servers (verified live: a mentor
 *    autonomous-fix loop session stalled ~4.5 min at 0.1% CPU on MCP init; with
 *    this flag a headless spawn boots in ~9s).
 *
 * Returns `[]` for non-claude frameworks or when neither option is requested, so
 * the caller can splice unconditionally. Pure + order-stable for testing.
 */
/**
 * Defense-in-depth clamp for the direct `--effort` pin: returns the value
 * verbatim when it is a member of the closed enum, else null (the builder
 * drops it). The resolver already fails-open, but the builder is a second
 * untrusted entry point — an unknown value must never reach the CLI. Exported
 * for unit tests.
 */
export function validateEffortLevel(value: string | undefined | null): EffortLevel | null {
  if (value != null && (EFFORT_LEVELS as readonly string[]).includes(value)) {
    return value as EffortLevel;
  }
  return null;
}

/**
 * Topic Profile §6 — map the generic thinking-mode enum to the Claude CLI's
 * `--effort` levels. `off` returns null (it rides the MAX_THINKING_TOKENS=0
 * env channel instead — the flag has no off level). Exported for the L5
 * canary + unit tests.
 */
export function claudeEffortForThinkingMode(
  mode: ThinkingMode | undefined,
): 'low' | 'medium' | 'high' | 'max' | null {
  switch (mode) {
    case 'low':
      return 'low';
    case 'medium':
      return 'medium';
    case 'high':
      return 'high';
    case 'max':
      return 'max';
    default:
      return null; // off / unset — no flag emitted
  }
}

/**
 * Topic Profile §6 — map the generic thinking-mode enum to codex
 * `model_reasoning_effort` levels. `max` → xhigh; `off` → low (codex has no
 * off — the §4 write path discloses the remap once). Exported for the L5
 * canary + unit tests.
 */
export function codexReasoningEffortForThinkingMode(
  mode: ThinkingMode | undefined,
): 'low' | 'medium' | 'high' | 'xhigh' | 'persistent' | null {
  switch (mode) {
    case 'persistent':
      return 'persistent';
    case 'off':
    case 'low':
      return 'low';
    case 'medium':
      return 'medium';
    case 'high':
      return 'high';
    case 'max':
      return 'xhigh';
    default:
      return null; // unset — codex uses its configured default
  }
}

export function claudeHeadlessExtraFlags(opts: {
  framework: IntelligenceFramework | string;
  allowedTools?: string[];
  disableProjectMcp?: boolean;
  /** Feedback executor confinement adapter: the policy `--settings` file, loaded with only the
   *  `local` setting source so no user or project hooks run in the confined session. */
  confinementSettingsPath?: string;
  /** Job-mode instructions (docs/specs/job-mode-instructions.md, Change 4): exclude the agent home's
   *  CLAUDE.md, AGENTS.md and .claude/CLAUDE.md, turn auto-memory off, append the rendered job-mode
   *  text, and pin the Claude session id so the transcript can be checked. Never combined with a
   *  confinement settings file (the caller skips job-mode for restricted spawns; this guard keeps a
   *  second `--settings` impossible). */
  jobMode?: { agentHome: string; text: string; sessionId: string };
}): string[] {
  if (opts.framework !== 'claude-code') return [];
  const flags: string[] = [];
  if (opts.confinementSettingsPath) {
    flags.push('--settings', opts.confinementSettingsPath, '--setting-sources', 'local');
  } else if (opts.jobMode) {
    flags.push(
      '--settings', jobModeSettingsJson(opts.jobMode.agentHome),
      '--append-system-prompt', opts.jobMode.text,
      '--session-id', opts.jobMode.sessionId,
    );
  }
  if (opts.allowedTools && opts.allowedTools.length > 0) {
    flags.push('--allowedTools', opts.allowedTools.join(','));
  }
  if (opts.disableProjectMcp) {
    flags.push('--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}');
  }
  return flags;
}
