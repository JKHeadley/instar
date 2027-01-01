// Governed by (docs/STANDARDS-REGISTRY.md cites this file as enforcement of):
//   *Observable Intelligence — No Autonomous LLM Action Is Unauditable*

/**
 * Core type definitions for instar.
 *
 * These types define the contracts between all modules.
 * Everything flows from these — sessions, jobs, users, messaging.
 */

// Type-only import (erased at compile time — types.ts stays runtime-import-free).
import type { DecisionProvenanceBlock } from './decisionQualityTypes.js';
import type { AnomalyDecl } from '../scheduler/jobScriptProtocol.js';
import type { IntelligenceFramework } from './intelligenceProviderFactory.js';
import type { AntigravityCliFramework } from './frameworkFacts.js';

// ── Provider Credentials ────────────────────────────────────────────

/**
 * The kind of credential a provider accepts. Influences which env var
 * the SessionManager injects when spawning a subprocess.
 *
 *   - `oauth-token`: subscription path (Anthropic CLAUDE_CODE_OAUTH_TOKEN,
 *     OpenAI sub OAuth, Google ADC).
 *   - `api-key`: pay-per-call path (ANTHROPIC_API_KEY, OPENAI_API_KEY, etc.).
 */
export type ProviderCredentialKind = 'oauth-token' | 'api-key';

/**
 * A credential for a single provider. Carries enough information for
 * SessionManager to inject the correct env vars at spawn time.
 *
 * Provider-portability v1.0.0: replaces the single `anthropicApiKey`
 * field on SessionManagerConfig. Keys in the parent `credentials` map
 * are provider ids (e.g. 'anthropic', 'openai', 'google').
 */
export interface ProviderCredential {
  /** Which auth mode this credential represents. */
  kind: ProviderCredentialKind;
  /** The credential string (token or API key). */
  value: string;
  /**
   * Optional API base URL override. Used by translation-proxy installs
   * (e.g. ANTHROPIC_BASE_URL pointed at a local proxy) and OSS deployments.
   */
  baseUrl?: string;
}

// ── Session Management ──────────────────────────────────────────────

/** The neutral per-job / per-topic thinking-mode enum (mirrors THINKING_MODES in topicProfileValidation). */
export type LaunchThinkingMode = 'off' | 'low' | 'medium' | 'high' | 'max' | 'persistent';

/** The per-job advisor model (job-advisor-model): a Claude model tier the executor may consult.
 *  Mirrors ADVISOR_MODELS in core/frameworkSessionLaunch. */
export type LaunchAdvisorModel = 'opus' | 'sonnet' | 'haiku' | 'fable';

/** The per-job Code Mode setting (job-code-mode). Mirrors CODE_MODE_SETTINGS in core/jobCodeMode. */
export type LaunchCodeMode = 'on' | 'off';

/**
 * Launch intent record (docs/specs/job-launch-intent-record.md §2/§4, D5 — FROZEN field names,
 * published through GET /jobs/:slug/history). Defined here, in the dependency-free type module,
 * so Session, the builders and JobRunHistory share one shape without new import edges.
 * `applied` means "sent on this launch" (in the argv, or the env as `NAME=value`), never that the
 * engine honoured it. Every enum is additive-only; readers must tolerate values they don't know.
 */
export type LaunchFeature =
  | {
    feature: 'thinkingMode';
    requestedValue: LaunchThinkingMode;
    value: string;
    channel: 'argv' | 'env';
  }
  | {
    /** job-advisor-model: `--advisor <model>` sent to Claude Code. */
    feature: 'advisorModel';
    requestedValue: LaunchAdvisorModel;
    value: string;
    channel: 'argv';
  }
  | {
    /** job-code-mode: CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1 in an interactive Claude Code launch. */
    feature: 'codeMode';
    requestedValue: LaunchCodeMode;
    value: string;
    channel: 'env';
  };
/** A requested launch feature that was NOT sent. `requestedValue` is omitted for `invalid`. */
export type LaunchDrop =
  | {
    feature: 'thinkingMode';
    requestedValue?: LaunchThinkingMode;
    reason: 'not-supported' | 'overridden-by-effort-pin' | 'invalid';
  }
  | {
    /** job-advisor-model: an engine with no advisor (every framework but Claude Code), or a bad value. */
    feature: 'advisorModel';
    requestedValue?: LaunchAdvisorModel;
    reason: 'not-supported' | 'invalid';
  }
  | {
    /** job-code-mode: `headless-lane` = Code Mode cannot start under `claude -p` (the interactive
     *  reroute was refused or unavailable); `not-supported` = not Claude Code. */
    feature: 'codeMode';
    requestedValue?: LaunchCodeMode;
    reason: 'not-supported' | 'headless-lane' | 'invalid';
  };
/** The run row's / session's launch record. The row's own framework/model are the only copy of those. */
export interface JobRunLaunch {
  /** Parsed semver (≤64 chars), or 'unknown' until/unless the async probe patches it. */
  cliVersion: string;
  /** The validated requested value only — never raw text. */
  requested: { thinkingMode?: LaunchThinkingMode; advisorModel?: LaunchAdvisorModel; codeMode?: LaunchCodeMode };
  /** ≤8 entries. */
  applied: LaunchFeature[];
  /** ≤8 entries. */
  dropped: LaunchDrop[];
  /** Entries beyond 8 across both arrays, removed from the record and counted here. */
  omitted?: number;
}

export interface Session {
  id: string;
  name: string;
  status: SessionStatus;
  /** The job that spawned this session, if any */
  jobSlug?: string;
  /** tmux session name */
  tmuxSession: string;
  /** Telegram topic routing ID, retained with the session so display-name reads can verify its title. */
  telegramTopicId?: number;
  /** The Slack channel this session serves, when it serves one. */
  slackChannelId?: string;
  /** When the session was created */
  startedAt: string;
  /** When the session ended (if completed) */
  endedAt?: string;
  /** The session stands at a question of its own program since then; on an ended session: it ended there. Never the words. */
  openQuestion?: { since: string; kind: 'permission' | 'menu' };
  /** User who triggered the session, if any */
  triggeredBy?: string;
  /** Model tier (or raw model id) requested for this session.
   *  May be a Claude tier ('opus'|'sonnet'|'haiku'), a generic
   *  cross-framework tier ('fast'|'balanced'|'capable'), or a raw
   *  model id. Per-framework resolution happens in the headless/
   *  interactive launch builders, not at the session-state level. */
  model?: ModelTier | string;
  /** The AI framework/engine powering this session. Carried so the dashboard
   *  renders engine-aware (a Codex session must not display as a Claude one).
   *  Populated at spawn from the resolved framework; undefined on legacy records. */
  framework?: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework;
  /** EVO-008: the tool list this session was CONFINED to (no bypass flag; dontAsk +
   *  --tools). Set by SessionManager only after the final launch argv passed the whole
   *  confinement contract on a Claude lane; unset on every other launch and on old records. */
  confinedTools?: string[];
  /** The initial prompt/instruction sent to the framework's CLI */
  prompt?: string;
  /** A new Codex conversation started without a text: its first message has yet to come. Removed when that one is typed. */
  startedWithoutText?: boolean;
  /** Maximum duration in minutes before the session is killed */
  maxDurationMinutes?: number;
  /** Claude Code's own session UUID (from hook events). Populated lazily on first hook event. */
  claudeSessionId?: string;
  /** Confined (feedback executor) sessions only: the Claude config home the session writes its
   *  transcript under (`<home>/projects/<key>/<--session-id>.jsonl`), so trusted code can judge the
   *  sandbox canary by what actually reached the model. */
  confinedConfigHome?: string;
  /** Confined sessions on the rerouted interactive lane only: when the fixed prompt line was typed
   *  (docs/specs/confined-spawn-subscription-reroute.md, Restart boundary). Absent on a surviving
   *  confined rerouted session ⇒ its startup never completed, and boot reconciliation kills it. */
  confinedDeliveredAt?: string;
  /** Subscription & Auth Standard P1.3: which subscription-pool account this
   *  session is running under (the account whose config home it launched/resumed
   *  with). Set at spawn + updated on a quota-aware account swap. Undefined on
   *  legacy records and single-account agents. */
  subscriptionAccountId?: string;
  /** Design routing (frontier-design-review-standard §2): the work kind this session was started for. */
  workKind?: 'design' | 'build' | 'other' | 'unknown';
  /** How the work kind was known: declared by the caller, classified from the brief, or unknown. */
  workKindSource?: 'declared' | 'classified' | 'unknown';
  /** What design routing decided at spawn, and why (absent when the standard was off). */
  designRouting?: {
    decision: 'explicit-model' | 'remote-not-routed' | 'suppressed' | 'not-design' | 'lane-refused' | 'design-lane';
    reason?: 'not-confirmed' | 'not-on-plan' | 'no-room';
    model: string | null;
  };
  /** Memory privacy: the audience this session was started for (`audienceKey`). */
  memoryAudience?: string;
  /** Memory privacy: this session's own folder; set only inside the boundary. */
  memoryScopeDir?: string;
  /** Memory privacy: the launch settings file, removed at session end. */
  memorySettingsPath?: string;
  /** Memory privacy: what the place was computed from, so a recheck uses the same inputs. */
  memoryPlaceInput?: import('../users/MemoryPrivacy.js').SessionPlaceInput;
  /** Why the session ended. Set by the single-writer terminateSession() path
   *  (e.g. 'idle-zombie', 'reaped-idle', 'manual-kill'). Undefined on records
   *  ended before this field existed. */
  endedReason?: string;
  /** True when the kill interrupted evidenced work (reap-notify spec R2.1:
   *  any non-marker work evidence at kill time). Stamped by terminateSession
   *  alongside the sessionReaped emission. Undefined on legacy records. */
  endedMidWork?: boolean;
  /** The clamped work-evidence names behind endedMidWork (enum-clamped at the
   *  chokepoint — see src/core/WorkEvidence.ts). */
  endedWorkEvidence?: string[];
  /** When this session was first observed idle at a prompt (ISO-8601), persisted
   *  so the idle clock survives a server restart. `SessionManager.idlePromptSince`
   *  is in-memory, so without this an agent that restarts more often than the
   *  topic-bound idle threshold (240m) can never close an idle conversation and
   *  fills its session slots (sagemind, 2026-10-22: 20/20, 17 sessions idle
   *  17-64h). Cleared the moment the session is observed active. Absent on
   *  legacy records and on sessions that have never been seen idle; seeding from
   *  it is corroborated against the framework transcript — see
   *  src/core/idleSincePersistence.ts. */
  idleSince?: string;
  /** Working directory the session was spawned with (reap-notify R2.8/L13 —
   *  recorded so a resume-queue entry can revive the session in ITS tree).
   *  Absent on legacy records ⇒ the module project dir. */
  cwd?: string;
  /** Ghost-record supersession (one-running-record-per-tmux invariant): when a
   *  NEW record registers as running for a tmux session name, any OTHER record
   *  still marked running/starting for that same name is closed with this field
   *  set to the new record's id. tmux names are unique among live sessions, so
   *  two live records for one name are definitionally stale — the leak that
   *  showed N "duplicate sessions" on the dashboard after crisis respawns
   *  (2026-06-11 Mac Mini: 5 records × 1 tmux session). */
  supersededBy?: string;
  /**
   * How this session signals task completion (june15-headless-spawn-reroute, PR2).
   * - undefined/'exit': today's behavior — a headless one-shot signals completion
   *   by process exit; the monitor loop relies on exit detection. Byte-for-byte
   *   unchanged for the default lane.
   * - 'pattern': a rerouted-interactive session never exits, so completion is
   *   detected by scanning the captured pane for this session's own
   *   `completionPatterns` (the injected sentinel). The monitor loop branches on
   *   this field. See docs/specs/june15-headless-spawn-reroute.md ("Completion
   *   detection is the crux"). */
  completionMode?: 'exit' | 'pattern';
  /**
   * Per-session completion patterns (june15-headless-spawn-reroute, PR2). Only
   * consulted when completionMode === 'pattern'. The default
   * SessionManagerConfig.completionPatterns are session-DEATH phrases an
   * interactive REPL never prints on task success — the reroute supplies its own
   * deterministic sentinel here (`INSTAR_JOB_COMPLETE_<id-suffix>`). */
  completionPatterns?: string[];
  /**
   * Which billing lane this session launched on (june15-headless-spawn-reroute,
   * PR2 finding O4 — positive-lane observability). 'headless' = today's
   * `claude -p` one-shot (Agent SDK pot post-June-15); 'rerouted-interactive' =
   * launched as an interactive REPL on the subscription path. Always populated
   * now for claude-code spawns; surfaced in GET /sessions and the reap-log so the
   * soak's success criterion (zero 'headless' under force) is machine-checkable. */
  launchLane?: 'headless' | 'rerouted-interactive';
  /**
   * The launch record (docs/specs/job-launch-intent-record.md §3/§4): built from the FINAL argv and
   * `-e` env actually passed to tmux, immediately before the spawn, on both the headless and the
   * rerouted-interactive lanes. `cliVersion` is the cached value or 'unknown' at spawn time.
   * Also recorded for interactive sessions requesting persistent thinking.
   */
  launch?: JobRunLaunch;
  /**
   * Job-mode instructions (docs/specs/job-mode-instructions.md): whether the short job-mode launch
   * was applied, or why not. Records the marker version and text length, never the text.
   */
  jobMode?: {
    applied: boolean; lane?: 'headless' | 'rerouted-interactive';
    /** The project folder the launcher built the exclusions from (the check uses the same one). */
    agentHome?: string;
    reason?: string;
    claudeSessionId?: string;
    configHome?: string;
    markerVersion: string;
    textBytes: number;
  };
  /**
   * Threadline MCP over local HTTP (docs/specs/threadline-mcp-local-http.md D4):
   * the transport this session's Threadline tools were given at spawn. Persisted
   * so `/health`'s transport counts survive a restart; absent on a record that
   * predates the feature (counted as unknown) and on a stripped spawn.
   */
  threadlineMcpTransport?: 'http' | 'stdio';
  /**
   * Credential provenance (live-credential-repointing-rebalancer §2.10). Records,
   * at spawn, WHERE this session's Anthropic credential comes from:
   * - 'store' — the per-`CLAUDE_CONFIG_DIR` credential store (steerable by the
   *   live re-pointing mechanism; the swap takes effect on its next API call).
   * - 'env'   — an env-token launch (`CLAUDE_CODE_OAUTH_TOKEN` / `ANTHROPIC_API_KEY`
   *   set from a non-empty `config.anthropicApiKey`); the session ignores the store
   *   and is INVISIBLE to re-pointing (the §0.b applicability precondition).
   * - 'account-token' — the own long-lived token of the account in `subscriptionAccountId`
   *   (accountSetupToken.ts). It belongs to that account wherever its stored login lies, so it needs no
   *   steering and does not refuse re-pointing for the others.
   *
   * SINGLE SOURCE OF TRUTH: derived at the spawn site from the IDENTICAL expression
   * that selects the session's Anthropic env block —
   * `(config.anthropicApiKey ?? '') !== '' ? 'env' : 'store'` — NEVER an independent
   * recomputation (a later recompute re-creates the spawn-time staleness class this
   * spec exists to kill). Default 'store'; only set on claude-code launch lanes
   * (the only lanes that build an Anthropic env block). Undefined on legacy records
   * and non-claude-code sessions; the env-token gate's fleet scan treats undefined
   * as 'store' (the safe, non-refusing direction). */
  credentialSource?: 'store' | 'env' | 'account-token';
  /**
   * Hard lifetime ceiling in minutes for a rerouted-interactive session
   * (june15-headless-spawn-reroute, PR2 finding O1 belt-and-suspenders). An
   * interactive REPL never exits, so if the model phrases its finish differently
   * than the sentinel the session would leak onto the 5h window. On expiry the
   * session is killed + timeout DegradationReporter-reported. Unset on the
   * headless lane (it exits on its own). */
  maxLifetimeMinutes?: number;
}

export type SessionStatus = 'starting' | 'running' | 'completed' | 'failed' | 'killed';

export type ModelTier = 'opus' | 'sonnet' | 'haiku';

export interface SessionManagerConfig {
  /** Actual agent state directory; inbound attachments may live outside projectDir/.instar. */
  stateDir?: string;
  /** Project name used as the stable local agent id for auth-bound calls. */
  projectName: string;
  /**
   * durable-conversation-identity §7 (R4-M3): mint the per-session
   * SELF-AUTHENTICATING bind token delivered through the spawn env
   * (`INSTAR_BIND_TOKEN` in the tmux -e block — never over a route). The
   * payload carries the session's authenticated bootstrap conversation ids;
   * a durable-state open on a minted id is validated against that set.
   * Absent → no token env is injected (legacy spawns).
   */
  mintBindToken?: (sessionName: string, bootstrapConversationIds: number[]) => string | null;
  /** Path to tmux binary */
  tmuxPath: string;
  /**
   * Override for Claude Code's own internal retry count
   * (CLAUDE_CODE_MAX_RETRIES env), injected at spawn. When set, raises how
   * long Claude rides out a transient throttle/overload before surfacing the
   * error to the RateLimitSentinel. Unset by default (Claude's default of 10
   * stands) so genuine outages aren't masked. Future-spawn only.
   */
  claudeCodeMaxRetries?: number;
  /**
   * Resume Follows the Account (docs/specs/resume-follows-account.md §3.4).
   * `enabled: false` turns off transcript placement at launch and the
   * dead-pane checks, restoring the previous behaviour. Absent = on.
   */
  resumeFollowsAccount?: { enabled?: boolean };
  /**
   * Retained per-version Claude Code executable (CMT-798). claude-code
   * sessions launch from `<dir>/<version>/claude` (a one-time copy per
   * version) instead of the mutable npm path, so a Claude Code update can no
   * longer unlink a live session's executable and leak kernel memory on
   * macOS. Absent = ON. `dir` defaults to `<projectDir>/.instar/state/claude-bin`;
   * `pruneGraceMs` (default 6 h) is how long an unused old version must sit
   * idle before it is a prune candidate (prune never removes a mapped one).
   */
  retainedClaudeBinary?: { enabled?: boolean; dir?: string; pruneGraceMs?: number };
  /** Path to the framework CLI binary for the agent's primary framework.
   *  Misnamed for v0.x compat — actually holds whichever framework binary
   *  was selected (claude OR codex OR …). New code should consult
   *  `frameworkBinaryPaths` for per-framework lookups.
   *  @deprecated naming — value semantics correct; prefer `frameworkBinaryPaths`. */
  claudePath: string;
  /**
   * Per-agent Codex threadline MCP override `{command, args}`. When set, codex
   * spawns receive `-c mcp_servers.threadline.{command,args}=...` so this
   * agent's codex sessions use THEIR OWN threadline MCP rather than whichever
   * agent last wrote the shared `~/.codex/config.toml`
   * (`[mcp_servers."threadline"]`, last-writer-wins). Computed once at server
   * boot via resolveThreadlineMcpEntry when the agent has threadline + codex.
   * Ignored by non-codex launches. See CODEX-MULTIAGENT-THREADLINE-SPEC. */
  codexThreadlineMcp?: { command: string; args: string[] };
  /**
   * Per-framework binary path map. Populated from detection at load
   * time so spawnInteractiveSession can dispatch to any framework
   * without re-running detection. Missing keys mean that framework
   * isn't installed.
   */
  frameworkBinaryPaths?: { 'claude-code'?: string; 'codex-cli'?: string; 'gemini-cli'?: string; 'pi-cli'?: string; 'grok-build'?: string } & Partial<Record<AntigravityCliFramework, string>>;
  /**
   * Per-framework default model override. Lets the agent's
   * `instar.config.json` choose a specific Codex / Claude model id
   * without code changes. Accepts generic tier names
   * ('fast'|'balanced'|'capable'), framework-specific tier names, or
   * raw model ids. Missing keys fall back to each builder's hardcoded
   * subscription-safe default.
   */
  frameworkDefaultModels?: { 'claude-code'?: string; 'codex-cli'?: string; 'gemini-cli'?: string; 'pi-cli'?: string; 'grok-build'?: string } & Partial<Record<AntigravityCliFramework, string>>;
  /**
   * grok-build interactive step-3 opt-in (grok-build spec §7): DISTINCT
   * from enabledFrameworks (the reviewer/registration lever) so a
   * reviewer-only opt-in stays reviewer-only. Absent ⇒ interactive grok
   * launches refuse with grok-interactive-ungated. Lifted from
   * `fileConfig.sessions.grokInteractiveSessions` in loadConfig — the
   * fourth documented load-path-gap lift.
   */
  grokInteractiveSessions?: boolean;
  /**
   * Copy of the top-level enabledFrameworks (loadConfig lifts it into this
   * slice because SessionManager's grok interactive gate reads it here —
   * the slice is all SessionManager receives).
   */
  enabledFrameworks?: ('claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework)[];
  /**
   * pi-cli only (PI-HARNESS-INTEGRATION-SPEC §4.3): explicit opt-in for
   * Anthropic-routed pi model patterns. Sourced from `.instar/config.json`
   * → top-level `piCli.allowAnthropicProviders` at Config.load. Default
   * (absent/false) means the structural subscription guard DENIES
   * Anthropic-via-pi — third-party-harness Claude usage bills as extra
   * usage, not plan limits.
   */
  piCliAllowAnthropicProviders?: boolean;
  /**
   * Per-component framework routing (docs/specs/per-component-framework-routing.md):
   * route different INTERNAL LLM-driven components (sentinels, gates, …) to
   * different frameworks — e.g. all sentinels on Codex while the agent stays on
   * Claude — to move that LLM chatter off the Claude rate-limit budget. ABSENT by
   * default ⇒ behavior is identical to today (one framework for everything). This
   * is TYPE-ONLY and intentionally NOT added to ConfigDefaults: applyDefaults
   * deep-merges, so a default here would inject the block into every existing
   * config and break the absent-equals-unchanged guarantee. Governs internal
   * component calls ONLY — spawned interactive sessions stay governed by
   * topicFrameworks/resolveTopicFramework.
   */
  componentFrameworks?: {
    default?: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build';
    categories?: Partial<Record<'sentinel' | 'gate' | 'job' | 'reflector' | 'other', 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build'>>;
    overrides?: Record<string, 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build'>;
    fallback?: 'default' | 'none';
    /**
     * Ordered fallback frameworks a SAFETY-GATING call tries when its primary
     * provider fails at runtime, before failing closed (provider-fallback-default-policy.md).
     * The provider-fallback DEFAULT POLICY computes this automatically from the active
     * set (sentinel/gate/reflector → first active off-Claude, remaining active as the
     * tail) when this whole block is unset; an operator who sets the block supplies it.
     */
    failureSwap?: Array<'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build'>;
  };
  /**
   * The agent's resolved runtime framework — the single source of
   * truth for which CLI a spawned session uses when no per-call
   * override is given. Derived at config-load time from
   * (sessions.framework | enabledFrameworks[0] | INSTAR_FRAMEWORK |
   * 'claude-code'). Both spawnSession and spawnInteractiveSession
   * consult this so a codex-cli-only agent spawns Codex sessions on
   * EVERY path — scheduled jobs AND user messages. Before this
   * field existed, spawnInteractiveSession hardcoded 'claude-code',
   * so messaging a Codex-only agent spawned a Claude session. */
  framework?: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework;
  /**
   * Dynamic MCP Lifecycle (DYNAMIC-MCP-LIFECYCLE-SPEC). When enabled, a
   * claude-code interactive session launches with a lean MCP subset
   * (`keepWarm`) instead of the full `.mcp.json`, and heavy servers load on
   * demand / offload when idle. ABSENT by default ⇒ full `.mcp.json` (today's
   * behavior). TYPE-ONLY and intentionally NOT in ConfigDefaults (a default here
   * would inject the block into every existing config and break the
   * absent-equals-unchanged guarantee). Consumed only by the claude-code spawn
   * path; other frameworks ignore it. */
  dynamicMcp?: import('./dynamicMcpConfig.js').DynamicMcpConfig;
  /**
   * S4 — Nature-Axis Routing (docs/specs/nature-axis-routing.md). Resolves the internal
   * LLM router's `(door, model)` selection by a call's TASK NATURE + a door-availability
   * chain, instead of only its category. TYPE-ONLY and intentionally NOT in ConfigDefaults
   * (a default here would deep-merge into every config and break absent-equals-unchanged);
   * `migrateConfig` seeds it DARK on update.
   *
   * MATURATION LADDER (FD11): `enabled` is OMITTED from the shipped config so it rides
   * `resolveDevAgentGate` — LIVE (in dryRun) on a development agent, DARK on the fleet.
   * Absent OR `enabled:false` ⇒ the nature router is inert and routing is BYTE-IDENTICAL
   * to today. `dryRun` (default true on first enable) observes + logs the resolved plan
   * without re-routing. `metered.goLive` is Increment B (metered doors + PIN money gate)
   * — DEFERRED; it stays false and does nothing in this increment.
   */
  natureRouting?: {
    /** Config schema version for versioned chain-forward migration (Int2). */
    schemaVersion?: number;
    /** OMITTED in the shipped config so the dev-agent gate decides (LIVE-dev / DARK-fleet). */
    enabled?: boolean;
    /** Observe-only (default true): compute + log the plan; do NOT re-route. */
    dryRun?: boolean;
    /**
     * Optional per-chain wholesale override of the built-in v3 defaults. A chain left
     * unset keeps its default. (The FD4 resolve-time validation of an override is a
     * tracked A2.2 remainder; the FD4 runtime allowlist clamp already keeps the banned
     * harness-door route closed on every resolved position regardless.)
     */
    chains?: Partial<
      Record<
        'FAST' | 'SORT' | 'JUDGE' | 'WRITE',
        Array<{
          door:
            | 'pi-cli'
            | 'grok-build'
            | 'codex-cli'
            | 'gemini-cli'
            | 'claude-code'
            | 'gemini-api'
            | 'openrouter-api'
            | 'groq-api';
          model: string;
          keyRef?: string;
          moneyGated?: boolean;
          injectionSafe?: boolean;
          claudeBanned?: boolean;
        }>
      >
    >;
    /** Increment B — metered-door money/PIN go-live. DEFERRED; stays false in A2. */
    metered?: { goLive?: boolean };
  };
  /** Project directory (where CLAUDE.md lives) */
  projectDir: string;
  /** Maximum concurrent sessions */
  maxSessions: number;
  /** Protected session names that should never be reaped */
  protectedSessions: string[];
  /**
   * Standing sessions: long-lived coordinators (e.g. a desk that drives a build
   * pipeline) that must never be ended by an AUTONOMOUS lifecycle path — idle
   * reaping, the age limit, completion-pattern / sentinel-complete detection —
   * yet must stay RESTARTABLE. Unlike `protectedSessions` (never touch: it also
   * refuses `killSession`, so a refresh/respawn fails), a standing session is
   * still killable by an explicit kill-to-respawn (`/sessions/refresh`, inbound
   * respawn, operator close), and a topic-moved closeout still closes it.
   * Each entry is a tmux session name (`echo-desk`) or a Telegram topic
   * (`topic:52075`). Optional; absent ⇒ none. Snapshotted at boot.
   */
  standingSessions?: string[];
  /**
   * Finished-session registry retention (session-listing hygiene, CMT-1936).
   * Bounds how long TERMINAL session records (completed / failed / killed)
   * stay in the on-disk registry after they end, and hard-caps how many are
   * retained at once. All optional; absence preserves the shipped defaults
   * (killed/failed 60 min, completed background 60 min, completed interactive
   * 24 h, cap 50). SessionManager snapshots config at boot — a change here
   * takes effect at the next server restart.
   */
  retention?: {
    /** Minutes a killed OR failed record is retained (default 60). */
    killedTtlMinutes?: number;
    /** Minutes a completed BACKGROUND record is retained — a scheduler job
     *  (`jobSlug`) or a headless one-shot (`launchLane === 'headless'`, e.g.
     *  the mentor Stage-A compose runs). Default 60. */
    completedJobTtlMinutes?: number;
    /** Hours a completed INTERACTIVE record is retained (default 24). */
    completedTtlHours?: number;
    /** Hard cap on retained terminal records regardless of age — oldest-ended
     *  pruned first (default 50). The unbounded-accumulation backstop. */
    maxFinished?: number;
  };
  /** Patterns in tmux output that indicate session completion */
  completionPatterns: string[];
  /** Auth token for the Instar server — passed to sessions as INSTAR_AUTH_TOKEN
   *  so HTTP hooks can authenticate when posting events back to the server. */
  authToken?: string;
  /** Server port — used to construct INSTAR_SERVER_URL for HTTP hooks */
  port?: number;
  /**
   * Respawn build-context restore (mentor-onboarding hardening).
   * When enabled, SessionManager records each live session's tmux pane cwd and,
   * on a resumed respawn, prepends a continuation note when the session had
   * navigated into an agent worktree. Undefined stays dark unless server boot
   * resolves it through the developmentAgent gate.
   */
  respawnBuildContext?: {
    enabled?: boolean;
    maxAgeMs?: number;
  };
  /**
   * Per-provider credentials. Keys are provider ids
   * (e.g. 'anthropic', 'openai', 'google'). Values declare the
   * credential kind and value, plus an optional base-URL override
   * (used for translation-proxy / OSS routing).
   *
   * Replaces the v0.x single-provider `anthropicApiKey` field. When
   * `credentials` is unset, the legacy fields are read at load time
   * and migrated into `credentials.anthropic` for backwards-compat.
   */
  credentials?: Record<string, ProviderCredential>;
  /**
   * @deprecated v1.0.0 — use `credentials.anthropic` instead.
   * Anthropic API key for spawned sessions (e.g., 'x' for meridian proxy).
   * Still readable for backwards-compat; new code should consult
   * `credentials` via `getProviderCredential()`.
   */
  anthropicApiKey?: string;
  /** Off switch for handing the sign-in key to server-side `claude` children (spec cloud-key-internal-calls). */
  claudeChildAuth?: { enabled?: boolean };
  /**
   * Which login the fold's three Claude calls use (spec internal-call-pool-login). Omitted ⇒ the pool
   * login resolver is live on a development agent and dark on the fleet (resolveDevAgentGate); the
   * locked-down launch applies whatever this says. Off returns the calls to today's login choice.
   */
  internalCallLogin?: { enabled?: boolean };
  /** The pool account the fold's calls use first, by id (operator-only: it chooses who pays). */
  internalCallLoginAccount?: string;
  /** Off switch for dead-key detection and recovery (spec cloud-key-internal-calls). */
  claudeKeyHealth?: { enabled?: boolean };
  /**
   * @deprecated v1.0.0 — use `credentials.anthropic.baseUrl` instead.
   * Anthropic base URL for spawned sessions.
   */
  anthropicBaseUrl?: string;
  /** Minutes of idle-at-prompt before a non-protected session is killed (default: 15) */
  idlePromptKillMinutes?: number;
  /** Minutes of idle-at-prompt before killing a session bound to a live Telegram/Slack/iMessage
   *  topic. Topic-bound sessions are agents *waiting* for the next user message — "idle at
   *  prompt" is the healthy state, not a zombie. Default: 240 (4h) — long enough that
   *  conversational pauses through a workday don't kill the session, short enough to release
   *  resources from sessions the user has truly abandoned. The bridge will detect truly-dead
   *  Claude processes via isSessionAlive on the next message and respawn cleanly. */
  idlePromptKillMinutesBoundToTopic?: number;
  /** Absolute maximum session duration in minutes — safety net for sessions
   *  without an explicit timeout (default: 240) */
  defaultMaxDurationMinutes?: number;
  /** Minutes the age-gate backs off re-requesting a kill for a session whose kill the
   *  KEEP-guard just vetoed (recent user message / topic-bound / commitment). Stops the
   *  every-5s re-ask flood; the KEEP-guard remains the sole authority over WHICH sessions
   *  die. Default 10; 0 disables (legacy every-tick behavior). */
  ageKillBackoffMinutes?: number;
  /** Tri-state liveness-oracle tuning (UNIFIED-SESSION-LIFECYCLE §P1). Partial —
   *  unset fields fall back to DEFAULT_LIVENESS_CONFIG. Validated at startup so a
   *  sub-floor probe timeout (which would re-create the 2026-05-27 false-purge)
   *  is rejected loudly. */
  liveness?: Partial<import('./SessionLivenessOracle.js').SessionLivenessOracleConfig>;
  /**
   * Headless-spawn reroute mode (june15-headless-spawn-reroute, PR2). Mirrors
   * `intelligence.subscriptionPath.mode` — threaded from server boot so
   * spawnSession's claude-code headless branch knows whether to reroute a
   * `claude -p` one-shot onto the interactive (subscription) lane. Absent/'off'
   * ⇒ today's behavior, byte-for-byte. 'force' ⇒ always reroute claude-code
   * headless spawns; 'auto' ⇒ reroute only when the shared decideSdkVsSubscription
   * says subscription (SDK pot pressure). See spec "The core switch". */
  subscriptionPathMode?: 'off' | 'auto' | 'force';
  /**
   * Max concurrent rerouted-interactive sessions across all spawn classes
   * (june15-headless-spawn-reroute PR2, findings S1/O2). Threaded from
   * `intelligence.subscriptionPath.maxRerouted` (default 3). */
  subscriptionMaxRerouted?: number;
  /**
   * Hard lifetime ceiling (minutes) stamped onto each rerouted-interactive
   * session (june15-headless-spawn-reroute PR2, finding O1). Threaded from
   * `intelligence.subscriptionPath.maxReroutedLifetimeMinutes` (default 45). */
  subscriptionReroutedLifetimeMinutes?: number;
}

// ── Job Scheduling ──────────────────────────────────────────────────

export interface JobDefinition {
  slug: string;
  name: string;
  description: string;
  /** Cron expression (e.g., "0 0/4 * * *" for every 4 hours) */
  schedule: string;
  /** Priority level — higher priority jobs run first and survive quota pressure */
  priority: JobPriority;
  /** Expected duration in minutes (for scheduling decisions) */
  expectedDurationMinutes: number;
  /** Model tier to use */
  model: ModelTier;
  /** Benchmark-backed session pin. Both fields must be present; otherwise the
   *  job stays on its existing default model and framework. */
  framework?: IntelligenceFramework;
  frameworkModel?: string;
  /** Opt-in to reviewed, non-safety session-start context omissions. */
  leanContext?: boolean;
  /** Per-job thinking mode (docs/specs/job-launch-intent-record.md): the neutral
   *  `off|low|medium|high|max|persistent` intent each engine's launch builder translates or drops with a
   *  recorded reason. Absent → the engine's default, argv/env unchanged. For agentmd jobs the
   *  manifest value is authority. */
  thinkingMode?: LaunchThinkingMode;
  /** Per-job advisor model (docs/specs/job-advisor-model.md): Claude Code launches get
   *  `--advisor <model>`; other engines record it as not supported. Absent → no advisor. */
  advisorModel?: LaunchAdvisorModel;
  /** Per-job Code Mode (docs/specs/job-code-mode.md): `on` launches a Claude Code job on the
   *  interactive job lane with Code Mode switched on; elsewhere it is recorded as not applied. */
  codeMode?: LaunchCodeMode;
  /** What a time missed over a lease takeover becomes. Absent: caught up once, unless the job comes again within the hour. */
  catchUpPolicy?: 'skip' | 'run-once' | 'ask';
  /** Explicit project-relative prerequisites. Never interpreted as commands. */
  requiredPaths?: string[];
  /** Source intent to offer this user job for private peer transfer; execution still requires exact-root approval. */
  portable?: boolean;
  /** Whether this job is currently enabled */
  enabled: boolean;
  /** The skill or prompt to execute */
  execute: JobExecution;
  /** Pre-flight gate command — runs before spawning a session.
   *  If the command exits non-zero, the job is skipped (nothing to do).
   *  Zero-token pre-screening that prevents unnecessary Claude sessions.
   *  Example: `curl -sf http://localhost:3000/updates | python3 -c "import sys,json; exit(0 if json.load(sys.stdin).get('updateAvailable') else 1)"`
   */
  gate?: string;
  /** Reap-notify spec R2.2 — opt this job INTO the mid-work resume queue.
   *  Default false: jobs already have cron recurrence as their recovery path,
   *  and instar jobs carry no idempotency contract, so a reap-triggered early
   *  re-run must be a deliberate per-job choice. Older agents' job parsers
   *  ignore unknown fields (additive-safe). */
  resumeOnReap?: boolean;
  /** MULTI-MACHINE-SEAMLESSNESS-SPEC §WS4.3 role-guard-at-spawn — opt this job
   *  IN as a STATE-WRITING job. A state-writing job mutates shared/replicated
   *  state that only the writable owner (the lease-holder) may touch; it must
   *  NOT spawn on a read-only standby. When `multiMachine.seamlessness.ws43RoleGuard`
   *  is on and this machine does not hold the lease, the scheduler refuses the
   *  spawn at the spawn boundary (the TOCTOU re-check — a machine awake at boot
   *  can demote mid-run while its cron tasks keep firing). The writable owner's
   *  own scheduler runs the job (the cron fires on every machine; only the
   *  owner's pass clears the guard), so the refusal re-routes by construction.
   *  Default-absent = NOT state-writing → never guarded (additive-safe; older
   *  agents' parsers ignore the unknown field). */
  writesState?: boolean;
  /** DOORWAY-MODEL-KNOWLEDGE-REGISTRY-SPEC §2.8 / Frontloaded Decision D11 —
   *  run this job on EVERY machine independently, skipping the global
   *  `jobSlug`-keyed claim/lease negotiation (the same way `script`-type jobs
   *  skip it). Needed for a per-machine scan whose result is a physical fact of
   *  THAT machine's disk (the doorway scan), which the lease would otherwise
   *  elect exactly one machine to run — silently starving the others.
   *
   *  ⚠ MISUSE WARNING (load-bearing): setting this `true` means EVERY machine
   *  runs the job on every fire, UNTRACKED by the lease — so the job MUST be
   *  per-machine-idempotent and cheap. A scan that only reads local disk +
   *  writes local scan-state qualifies. A job that mutates shared/canonical
   *  state, spends metered budget on the cadence, or spawns duplicated
   *  cross-machine side-effects must NOT set it. Default-absent = `false` =
   *  today's exact claim/lease behavior (additive-safe; older parsers ignore
   *  the unknown field). */
  perMachineIndependent?: boolean;
  /** Tags for filtering/grouping */
  tags?: string[];
  /** Telegram topic ID this job reports to (auto-created if not set) */
  topicId?: number;
  /** Controls when this job sends Telegram notifications.
   *  - true: always notify on completion (legacy behavior)
   *  - false: never notify (no topic created)
   *  - 'on-alert': only notify on failure or when session signals [ATTENTION] (DEFAULT)
   *  When undefined, defaults to 'on-alert' — jobs are quiet unless they have
   *  something that needs the user's attention. */
  telegramNotify?: boolean | 'on-alert';
  /**
   * Where a report this job would send goes (docs/specs/backup-email-sending.md). Absent means Telegram only, as
   * before. `['email']` emails the report that would have gone to Telegram; `['telegram', 'email']` does both.
   * Never overrides a quiet job. Refused on script jobs (their runner has no report text).
   */
  deliver?: Array<'telegram' | 'email'>;
  /** Grounding configuration — what context this job needs at session start */
  grounding?: JobGrounding;
  /** LLM supervision tier — see docs/LLM-SUPERVISED-EXECUTION.md */
  supervision?: SupervisionTier;
  /** Jev job-completion audit eligibility (spec: jev-job-supervision.md).
   *  Deliberately SEPARATE from `supervision` — audit eligibility must not
   *  overload the constitutional execution-tier field.
   *  'excluded' = never audited · absent/'eligible' = auditable ·
   *  'priority' = audited first from the reserved cap slice. */
  completionAudit?: 'excluded' | 'eligible' | 'priority';
  /** Repo-relative paths (jailed to the job's working directory) the job is
   *  expected to produce — the audit's deterministic corroboration signal. */
  declaredEffects?: string[];
  /** Repo-relative paths (same jail) the job produces ONLY when it did work.
   *  Verified by the audit only if the run CLAIMS them on stdout with an
   *  `EFFECT: <path>` line — so a legitimate quiet run is never a false
   *  failure, and a run that claims work it did not do is the strongest
   *  false-success signal the audit can record. Spec:
   *  docs/specs/jev-audit-claimed-effects.md */
  conditionalEffects?: string[];
  /** MCP access for the spawned job session (claude-code spawns only).
   *  - 'none': spawn with `--strict-mcp-config --mcp-config '{"mcpServers":{}}'`
   *    so the headless session starts with ZERO project MCP servers. Right for
   *    bash/curl-only jobs (health-check & friends) — they pay MCP boot cost
   *    (and the auth-required-remote-MCP hang hazard, see
   *    docs/specs/LOOP-SESSION-NO-MCP-SPEC.md) for servers they never use.
   *  - 'project' or absent: inherit the project .mcp.json (legacy behavior).
   *  Non-claude frameworks ignore this (the flag builder returns []). */
  mcpAccess?: 'project' | 'none';
  /** Living Skills — opt-in execution journaling and pattern detection (PROP-229) */
  livingSkills?: LivingSkillsConfig;
  /** Machine scope — restrict this job to specific machines.
   *  Values can be machine IDs (m_...) or machine names (case-insensitive).
   *  If omitted or empty, the job runs on ALL machines (default behavior).
   *  Example: ["m_abc123...", "justins-macbook"] */
  machines?: string[];
  /** How much this job asks of a machine (docs/specs/resource-aware-placement.md §5).
   *  `heavy` (builds, full test runs, simulators) never runs on a machine below the
   *  heavy-work size floor unless `machines` explicitly names that machine.
   *  Absent = `standard` (today's behaviour). */
  workWeight?: 'light' | 'standard' | 'heavy';
  /** Common blockers — pre-confirmed resolution patterns for this job.
   *  Injected into working memory at session start and used by the
   *  EscalationResolutionReviewer to catch unnecessary human escalations. */
  commonBlockers?: Record<string, CommonBlocker>;
  /** Origin marker — distinguishes instar-default jobs from user-authored.
   *  Populated by the JobLoader from per-slug manifest entries. Legacy
   *  jobs.json entries do NOT carry this field (left undefined). See
   *  docs/specs/INSTAR-JOBS-AS-AGENTMD-SPEC.md §"Two namespaces". */
  origin?: 'instar' | 'user';
  /** Job-mode instructions (docs/specs/job-mode-instructions.md, Change 3): a jobs.json entry's
   *  own choice of `"job-mode"` (short launch instructions) or `"full"`. Not accepted in Markdown
   *  job frontmatter; those jobs use `scheduler.instructionsOverrides`. */
  instructions?: 'job-mode' | 'full';
  /** Cached markdown body for execute.type === "agentmd" entries.
   *  Populated once at load time so buildPrompt never opens a file. */
  body?: string;
  /** Parsed YAML frontmatter for execute.type === "agentmd" entries.
   *  Closed-set whitelist of keys, validated via Zod preprocessors. */
  frontmatter?: Record<string, unknown>;
  /** Paired flag for toolAllowlist: "*" — see spec §5. Phase 1a stores
   *  the value but does not act on it (scheduler dispatch lands in 1b).
   *  Phase 1b enforces: `toolAllowlist === "*"` requires this to be `true`
   *  or the allowlist is clamped to `["Read"]`. */
  unrestrictedTools?: boolean;
  /** Monotonic counter for optimistic concurrency on save and
   *  observability. Sourced from the per-slug manifest. Absent for
   *  legacy jobs.json entries. */
  manifestVersion?: number;
  /** Absolute path that the agentmd body was resolved from. Populated
   *  by the loader for `execute.type === "agentmd"` entries; absent for
   *  legacy entries. Surfaced into the run-record. */
  resolvedPath?: string;
  /** Lock-file trust outcome for instar-origin agentmd entries. Set by the
   *  Phase 1c loader after the lock-file consumer hash-checks `body` +
   *  `frontmatter` against the signed lock-file. Possible values:
   *
   *  - 'trusted' — origin:instar AND lock-file present AND signature OK AND
   *    body/frontmatter hash matches the locked entry. Full trust elevation
   *    applies: grounding-audit exemption, allowlist default lookup, etc.
   *  - 'untrusted-no-lockfile' — origin:instar but no lock-file shipped yet
   *    (pre-Phase-1c-build state). Treat as user-origin for trust decisions.
   *  - 'untrusted-bad-signature' — lock-file is present but its signature
   *    failed Ed25519 verification. Degraded mode; alert the operator.
   *  - 'untrusted-not-in-lockfile' — origin:instar but the slug is not in
   *    the locked default set. This is the "forged default" attack — the
   *    runtime refuses to elevate trust.
   *  - 'untrusted-hash-mismatch' — slug IS in the lock-file but the
   *    on-disk body/frontmatter hash does not match. Skip-until-ack.
   *
   *  Absent for legacy entries and for origin:user entries. */
  lockTrust?:
    | 'trusted'
    | 'untrusted-no-lockfile'
    | 'untrusted-bad-signature'
    | 'untrusted-not-in-lockfile'
    | 'untrusted-hash-mismatch';
  /** Job cost reduction §5.1 — `'script'` makes an instar-origin template run
   *  its shipped node script (`scriptFile`) with no session. Accepted ONLY on
   *  instar-origin templates in v1; user-origin `execute.type: 'script'` jobs
   *  keep their shell behaviour. */
  runner?: 'script';
  /** Bare filename of the shipped script (`<slug>.mjs`, `^[a-z0-9-]+\.mjs$`).
   *  Never a command line — the scheduler rebuilds the absolute path. */
  scriptFile?: string;
  /** The script's real bound; the execution timeout is twice this. */
  scriptTimeoutMinutes?: number;
  /** Declared anomaly kinds (§5.3). Undeclared kinds are ignored + logged. */
  anomalies?: AnomalyDecl[];
  /** Supervision class for a script job (§5.6.1). */
  scriptSupervision?: 'triage' | 'deterministic';
  /** Triage evidence projection (§5.6.2, F17). */
  triageEvidence?: 'full' | 'structured-only';
  /** Allowed `JOB_FIELD` keys (§5.2). */
  triageFields?: string[];
  /** Exact `JOB_RESULT ok` summaries that are bare-ok (no triage call). */
  triageBareOk?: string[];
  /** Skipped reason codes that are bare (no triage call). */
  triageBareSkipped?: string[];
  /** The signed lock-file's scriptHash for this job, set by the loader only
   *  when the job is `trusted`. The scheduler re-hashes the script against it
   *  immediately before every execution. */
  scriptHashExpected?: string;
}

/** A pre-confirmed resolution for a common blocker pattern. */
export interface CommonBlocker {
  /** Human-readable description of the blocker pattern */
  description: string;
  /** How to resolve this blocker without human intervention */
  resolution: string;
  /** Confirmation status: 'confirmed' means tested and working */
  status?: 'confirmed' | 'pending' | 'expired';
  /** Tools needed to execute the resolution */
  toolsNeeded?: string[];
  /** Credential sources needed (string or array) */
  credentials?: string | string[];
  /** ISO timestamp when this blocker resolution was last confirmed */
  confirmedAt?: string;
  /** ISO timestamp after which this resolution should be re-verified */
  expiresAt?: string;
  /** ISO timestamp when this blocker was last used */
  lastUsedAt?: string;
  /** Number of times this resolution has been successfully applied */
  successCount?: number;
  /** Who resolved this blocker ('agent' | 'research-agent' | 'human') */
  resolvedBy?: string;
  /** Session ID that added this blocker (for learning loop provenance) */
  addedFrom?: string;
  /** ISO timestamp when this blocker was added */
  addedAt?: string;
}

/** Machine-readable description of what an agent CAN do. */
export interface CapabilityRegistry {
  /** Authentication methods available, keyed by service name */
  authentication?: Record<string, { tool: string; platforms: string[] }>;
  /** Tools available to the agent, keyed by tool category */
  tools?: Record<string, { tool: string; capabilities: string[] }>;
  /** Accounts/platforms the agent has access to, keyed by platform */
  accountsOwned?: Record<string, { handle?: string; authMethod: string }>;
  /** Credential infrastructure availability */
  credentials?: { hasEnvFile?: boolean; hasSecretStore?: boolean; hasBitwarden?: boolean };
}

export interface JobGrounding {
  /** Whether this job requires identity grounding before execution */
  requiresIdentity: boolean;
  /** Whether this job processes external/untrusted input (requires security screening) */
  processesExternalInput?: boolean;
  /** Additional context files to inject at job start (relative to .instar/) */
  contextFiles?: string[];
  /** Custom grounding questions the agent must answer before proceeding */
  questions?: string[];
}

/**
 * LLM-Supervised Execution Standard — supervision tier for jobs.
 *
 * Every critical pipeline should have at minimum Tier 1 supervision.
 * See docs/LLM-SUPERVISED-EXECUTION.md for the full standard.
 *
 * - tier0: Raw programmatic — no LLM validation. Fast, cheap, silent failures.
 * - tier1: LLM-supervised — lightweight model (Haiku) validates each step. Observed failures.
 * - tier2: Full intelligent — capable model (Sonnet/Opus) handles reasoning. Handled failures.
 */
export type SupervisionTier = 'tier0' | 'tier1' | 'tier2';

export type JobPriority = 'critical' | 'high' | 'medium' | 'low';

export interface JobExecution {
  /** Type of execution.
   *  - "skill" / "prompt" / "script": legacy inline forms.
   *  - "agentmd": resolves to .instar/jobs/<origin>/<slug>.md whose body
   *    is the prompt. The execution block carries no `value` — the body
   *    lives in the markdown file and is cached on JobDefinition.body.
   *    See docs/specs/INSTAR-JOBS-AS-AGENTMD-SPEC.md. */
  type: 'skill' | 'prompt' | 'script' | 'agentmd';
  /** The skill name, prompt text, or script path.
   *  Required for legacy types; absent for "agentmd". */
  value?: string;
  /** Additional arguments */
  args?: string;
}

/** Execute block for the new agentmd format. The markdown body and its
 *  parsed frontmatter are loaded from disk into JobDefinition.body and
 *  JobDefinition.frontmatter — they are NOT stored on the execute block. */
export interface AgentMdExecute {
  type: 'agentmd';
}

export interface JobState {
  slug: string;
  /**
   * When this job was first REGISTERED with the scheduler (ISO). Distinct from
   * `lastRun`: it answers "how long has this job existed?" for a job that has
   * never run.
   *
   * WHY IT EXISTS: the startup missed-job sweep treated every job with no
   * `lastRun` as overdue, so a brand-new job whose first window was months away
   * fired immediately on the next boot (ACT-724 defect (a) — an annual reminder
   * discharged itself the day it was created). The intended rule was already
   * written in the comment above that branch — "trigger on startup if their
   * first expected run time has already passed" — but nothing recorded when the
   * job started existing, so the condition was uncheckable and the code simply
   * fired everything. This is the missing fact.
   */
  firstSeenAt?: string;
  lastRun?: string;
  /** `skipped` (job-cost-reduction §5.2): a script reported nothing to do.
   *  It neither raises nor resets consecutiveFailures. */
  lastResult?: 'success' | 'failure' | 'timeout' | 'pending' | 'skipped';
  /** Why the last run did not do its work; present only while lastResult is `skipped`. */
  lastSkipReason?: string;
  /** Error message from the last failure (cleared on success) */
  lastError?: string;
  /** Handoff notes from the last successful run — claims to verify, not facts */
  lastHandoff?: string;
  /** Source-reported measurement state from the last script run, when present. */
  lastAssessment?: import('./InstrumentAssessment.js').InstrumentAssessment;
  /** A scheduled retry survives a server restart until consumed or superseded by the next cron window. */
  pendingRetry?: { dueAt: number; attempt: number; reason: string };
  nextScheduled?: string;
  consecutiveFailures: number;
}

export interface JobSchedulerConfig {
  /**
   * Test-agent leak guard: a throwaway-located agent refuses every scheduled
   * job (it cannot prove a session would not use the operator's real login).
   * true is the explicit override for a test that arranged its own login.
   */
  allowOnThrowawayAgent?: boolean;
  /** Path to jobs definition file */
  jobsFile: string;
  /** Whether the scheduler is active */
  enabled: boolean;
  /** Maximum parallel job sessions */
  maxParallelJobs: number;
  /** Quota thresholds for load shedding */
  quotaThresholds: {
    /** Below this: all jobs run */
    normal: number;
    /** Above this: only high+ priority */
    elevated: number;
    /** Above this: only critical */
    critical: number;
    /** Above this: no jobs */
    shutdown: number;
  };
  /** Grace period (ms) before first missed-job evaluation, allowing HTTP server to start.
   *  Defaults to 5000ms. Set to 0 to disable. */
  startupGraceMs?: number;
  /** Number of gate retry attempts before skipping. Defaults to 3. */
  gateRetries?: number;
  /** Delay between gate retries in ms. Defaults to 5000. */
  gateRetryDelayMs?: number;
  /** Auth token exposed to gate shell commands as $INSTAR_AUTH_TOKEN so gates can call authenticated localhost endpoints. */
  authToken?: string;
  /** Project name exposed as $INSTAR_AGENT_ID so gate shells can bind bearer auth to this agent. */
  projectName?: string;
  /** Agent HTTP port exposed to script-runner jobs as $INSTAR_PORT
   *  (job-cost-reduction §5.1). Falls back to `.instar/config.json` port. */
  port?: number;
  /** Session told once per outage when a job keeps failing and names no owner (tag `owner:SESSION`)
   *  or its owner is not running. Unset: only named owners are told. Read live. */
  failureOwnerSession?: string;
  /** Wake-time job reaper — closes runs left pending after the host wakes from sleep. */
  wakeReaper?: {
    /** Minimum sleep duration (seconds) to trigger a reap pass. Defaults to 60. */
    minSleepSeconds?: number;
    /** Multiple of `expectedDurationMinutes` past which a pending run is considered stuck. Defaults to 2 — same threshold the scheduler already uses for claim TTL. */
    thresholdMultiplier?: number;
  };
}

// ── User Management ─────────────────────────────────────────────────

/** Attribution paper trail settings (docs/specs/attribution-paper-trail.md section 6). */
export interface AttributionConfig {
  enabled?: boolean;
  mode?: 'record' | 'enforce';
  /** Extra notes in scope, confined to roots under the agent home. Lanes are opt-in here. */
  paths?: string[];
  /** Date ranges whose records are known to be missing. A ref inside one is `unverifiable`. */
  recordGaps?: Array<{ from: string; to: string }>;
}

export interface UserProfile {
  id: string;
  name: string;
  /** Communication channels this user is reachable on */
  channels: UserChannel[];
  /** What this user is allowed to do */
  permissions: string[];
  /** How the agent should interact with this user */
  preferences: UserPreferences;
  /** Interaction history summary (auto-generated from conversations) */
  context?: string;
  /** Short bio or description provided during onboarding */
  bio?: string;
  /** User's interests or topics they care about */
  interests?: string[];
  /** How this user relates to the agent/project (e.g., "project lead", "beta tester") */
  relationshipContext?: string;
  /** Custom profile fields defined by agent's onboarding config */
  customFields?: Record<string, string>;
  /** Consent record (GDPR compliance) */
  consent?: ConsentRecord;
  /** What data categories are stored for this user */
  dataCollected?: DataCollectedManifest;
  /** Whether this user's Telegram topic is pending creation */
  pendingTelegramTopic?: boolean;
  /** ISO timestamp of when the user was created */
  createdAt?: string;
  /** Telegram numeric user ID (canonical identifier for identity binding) */
  telegramUserId?: number;
  /** Slack workspace user ID (U…) — canonical identifier for Slack identity binding (mirrors telegramUserId). */
  slackUserId?: string;
  /**
   * Organizational role for the Slack permission system
   * (guest | member | contributor | operator | admin | owner). Optional — when
   * absent it is derived from `permissions`. See src/permissions/SlackPrincipalResolver.ts.
   */
  orgRole?: string;
  /**
   * Signed override allowing a profile that legitimately COLLIDES with a
   * `TEST_IDENTITY_MARKERS` fixture id to persist + load (silent-loss-refusal-
   * conservation §2.D). Minted only on a dashboard-PIN-authed request; the load
   * path VERIFIES the HMAC (no PIN). On the WS2.6 field-clamp denylist — a
   * legitimately-overridden fixture-collision profile does NOT replicate its
   * marker (re-mint on the peer if it ever occurs). NOT a bare boolean.
   */
  allowTestIdentity?: { marker: string; sig: string };
}

export interface UserChannel {
  /** Channel type (telegram, slack, discord, email, etc.) */
  type: string;
  /** Channel-specific identifier (topic ID, Slack user ID, email address, etc.) */
  identifier: string;
}

export interface UserPreferences {
  /** Communication style (e.g., "technical and direct", "prefers explanations") */
  style?: string;
  /** Whether to auto-execute or confirm with this user */
  autonomyLevel?: 'full' | 'confirm-destructive' | 'confirm-all';
  /** Timezone for scheduling */
  timezone?: string;
}

/**
 * Structured user context block for session injection.
 * This is what gets injected into the session prompt so the agent
 * knows who it's talking to. Bounded by maxContextTokens.
 *
 * CRITICAL: permissions are injected as structured data that the
 * LLM cannot override via social engineering (Gap 8 requirement).
 */
export interface UserContextBlock {
  /** User's display name */
  name: string;
  /** User's unique ID */
  userId: string;
  /** Structured permissions (NOT natural language — cannot be overridden) */
  permissions: string[];
  /** Communication preferences */
  preferences?: {
    style?: string;
    autonomyLevel?: string;
    timezone?: string;
  };
  /** Short bio */
  bio?: string;
  /** Interests */
  interests?: string[];
  /** Relationship to agent/project */
  relationshipContext?: string;
  /** Interaction history summary */
  context?: string;
  /** Custom fields from agent-specific onboarding */
  customFields?: Record<string, string>;
}

// ── Messaging ───────────────────────────────────────────────────────

export interface Message {
  /** Unique message ID */
  id: string;
  /** User who sent the message */
  userId: string;
  /** The message content */
  content: string;
  /** Channel the message came from */
  channel: UserChannel;
  /** When the message was received */
  receivedAt: string;
  /** Message metadata (platform-specific) */
  metadata?: Record<string, unknown>;
}

export interface OutgoingMessage {
  /** User to send to */
  userId: string;
  /** Message content */
  content: string;
  /** Specific channel to use (optional — uses default if omitted) */
  channel?: UserChannel;
}

/**
 * Messaging adapter interface.
 * Implement this for each platform (Telegram, Slack, Discord, etc.)
 */
/**
 * An adapter's durable "where I left off" marker (spec §Channel Seamlessness
 * Contract). Telegram = the long-poll update_id offset; Slack = the
 * per-conversation lastTs cursor. Serializable into synced state.
 */
export interface IngressPosition {
  platform: string;
  /** Opaque, adapter-specific resumable cursor (e.g. update_id offset, lastTs). */
  cursor: string | number | null;
  /** When this position was captured (ISO). */
  capturedAt: string;
  /** Optional per-conversation cursors (Slack channelResumeMap). */
  perConversation?: Record<string, string | number>;
}

export interface MessagingAdapter {
  /** Platform name (e.g., "telegram", "slack") */
  platform: string;
  /** Start listening for messages */
  start(): Promise<void>;
  /** Stop listening */
  stop(): Promise<void>;
  /** Send a message to a user. Returns platform-specific delivery info. */
  send(message: OutgoingMessage): Promise<void | unknown>;
  /** Register a handler for incoming messages */
  onMessage(handler: (message: Message) => Promise<void>): void;
  /** Resolve a platform-specific identifier to a user ID */
  resolveUser(channelIdentifier: string): Promise<string | null>;

  // ── Channel Seamlessness Contract (spec §, optional — opt-in per adapter) ──
  // An adapter is "seamless-ready" only once it implements these AND passes the
  // §10 contract-conformance suite. Optional so existing adapters compile
  // unchanged; the seamless handoff path checks for their presence.
  /** The adapter's durable resumable position, serializable into synced state. */
  getIngressPosition?(): IngressPosition;
  /** Stop the inbound loop, drain/discard in-flight deterministically, return the durable position AFTER stop. */
  stopConsuming?(): Promise<IngressPosition>;
  /** Resume the inbound loop from exactly the given position. */
  resumeConsuming?(position: IngressPosition): Promise<void>;
  /**
   * A stable provider-level identity for an inbound raw event (Telegram
   * update_id; Slack event_id/client_msg_id), used by the message-processing
   * ledger so a redelivered event is recognized and not re-acted-on.
   */
  dedupeKey?(rawEvent: unknown): string;
}

// ── Monitoring ──────────────────────────────────────────────────────

export interface QuotaState {
  /** Current weekly usage percentage (0-100) */
  usagePercent: number;
  /** 5-hour rolling rate limit utilization (0-100), if available */
  fiveHourPercent?: number;
  /** Provider/framework that produced this quota snapshot, if known */
  source?: 'anthropic-oauth' | 'claude-jsonl' | 'gemini-cli-capacity' | 'codex-rollout';
  /** Provider model whose capacity window is currently blocked, if known */
  model?: string;
  /** When a provider-specific capacity block is expected to clear */
  blockedUntil?: string;
  /** Human-readable reason from the provider capacity signal */
  blockReason?: string;
  /** Provider reading is unavailable/incomplete; framework policy decides conservatively. */
  quotaUnknown?: boolean;
  /** When usage data was last updated */
  lastUpdated: string;
  /** Per-account breakdown if multi-account */
  accounts?: AccountQuota[];
  /** Recommended action based on usage */
  recommendation?: 'normal' | 'reduce' | 'critical' | 'stop';
}

export interface AccountQuota {
  email: string;
  usagePercent: number;
  /** 5-hour rolling rate limit utilization for this account */
  fiveHourPercent?: number;
  isActive: boolean;
  lastUpdated: string;
}

/** Cause of a session's death, as classified by QuotaExhaustionDetector */
export type SessionDeathCause =
  | 'quota_exhaustion'   // Ran into rate limit or quota cap
  | 'context_exhausted'  // Context window full
  | 'crash'              // Unexpected error/crash
  | 'timeout'            // Killed by session timeout
  | 'normal_exit'        // Completed normally
  | 'unknown';           // Could not determine

export interface SessionDeathClassification {
  cause: SessionDeathCause;
  confidence: 'high' | 'medium' | 'low';
  detail: string;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  components: Record<string, ComponentHealth>;
  timestamp: string;
}

export interface ComponentHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  message?: string;
  lastCheck: string;
}

// ── Intelligence Provider ───────────────────────────────────────────

/**
 * Optional LLM intelligence for judgment calls.
 *
 * Any module that makes decisions beyond simple lookups can declare
 * `intelligence?: IntelligenceProvider` in its config. This is the
 * structural pattern that prevents defaulting to brittle heuristics.
 *
 * The contract: heuristics narrow candidates, the provider decides.
 * When no provider is configured, modules fall back to heuristic-only
 * behavior — functional but less accurate.
 *
 * Born from the "heuristics are pre-filters, not decision-makers" lesson.
 */
export interface IntelligenceProvider {
  /** Can honor an explicit single subscription attempt with no metered fallback. */
  readonly singleSubscription?: boolean;
  /** Optional concrete implementation identity for callers that require an exact route. */
  frameworkId?: string;
  /** Can this engine answer a single subscription call? For a provider that chooses between engines. */
  subscriptionOn?(framework: IntelligenceFramework): boolean;
  /** The engine the agent itself runs on, for a provider that chooses between engines. */
  readonly defaultFramework?: IntelligenceFramework;
  /**
   * Ask the LLM to evaluate a judgment call.
   * Returns a structured response that the caller parses.
   *
   * @param prompt - The judgment to make, with full context
   * @param options - Optional configuration for this call
   * @returns The LLM's response text
   */
  evaluate(prompt: string, options?: IntelligenceOptions): Promise<string>;
}

/**
 * Unified usage ledger (docs/specs/unified-usage-ledger.md, Slice 2): the split,
 * disjoint token parts and the provider session id a one-shot returned, carried
 * alongside the folded `inputTokens`/`outputTokens` so existing consumers are
 * byte-identical. Every field is optional; null/absent means "not reported".
 */
export interface IntelligenceUsageDetail {
  /** Provider session id: Claude `session_id`, Codex `thread_id`, Grok `sessionId`. */
  sessionId?: string | null;
  /** Fresh (uncached) input only. */
  input?: number | null;
  cacheRead?: number | null;
  cacheWrite?: number | null;
  /** Output including reasoning. */
  output?: number | null;
  /** Subset of output (display only). */
  reasoning?: number | null;
  reportedUsd?: number | null;
  reportedBasis?: 'actual' | 'plan-rate' | null;
}

export interface IntelligenceOptions {
  /** Optional shared-queue cancellation signal for preemptible background work. */
  signal?: AbortSignal;
  /** Metrics only. The caller stopped waiting at its deadline. Never cancel provider work with this signal. */
  callerDeadlineSignal?: AbortSignal;
  /** Model tier preference (implementations may override based on availability) */
  model?: 'fast' | 'balanced' | 'capable';
  /**
   * Reviewer inbound-safety hardening (REVIEWER-DOOR-REWIRING §1.4). When set,
   * `ClaudeCliIntelligenceProvider` runs the call LOCKED DOWN for reviewing
   * untrusted spec text: EMPTY allowed-tools (`--allowedTools ''`, an allow-list
   * — NOT a denylist), `--strict-mcp-config` (no user MCP servers), a NEUTRAL
   * scratch cwd, the prompt via STDIN (not ps-visible argv), and an env
   * ALLOWLIST that strips agent secrets (e.g. `INSTAR_AUTH_TOKEN`). `model` is
   * the CONCRETE resolved pin the review must run on (never a tier word — a tier
   * word resolves to opus, the penalized pair). Other providers ignore this
   * field (they are already hardened by their own scratch/stdin/env allowlist).
   */
  reviewerHardening?: { model: string; jsonSchema?: string; noTools?: boolean; subscriptionOnly?: boolean };
  /** Codex: run with its local tools disabled, for a call whose prompt holds outside text. */
  noLocalTools?: boolean;
  /** Audited decisions require one CLI model attempt per durable call row. */
  strictModelPin?: boolean;
  /** Exactly one subscription attempt. Only an explicitly supporting provider may receive it. */
  singleSubscription?: boolean;
  /** Execute this call only on the named CLI door and exact model, without router fallbacks. */
  requiredRoute?: { framework: 'codex-cli'; modelId: string };
  /**
   * Keep this call on one provider family: no category or nature routing and no
   * failure swap. If that framework is unavailable the call throws; it never moves
   * to another vendor (context-budget §9: conversation content stays on its family).
   */
  pinnedFramework?: IntelligenceFramework;
  /**
   * The prompt holds words that must be removable (an agreed report): the program that answers must
   * not save the call as a session file. An engine that cannot promise that refuses the call.
   */
  leaveNoRecord?: boolean;
  /** Codex: awaited immediately before the child is spawned. Pair with requiredRoute for strict routing. */
  launchGuard?: () => boolean | Promise<boolean>;
  /** Maximum tokens for the response */
  maxTokens?: number;
  /** Temperature (0-1, lower = more deterministic) */
  temperature?: number;
  /** Per-call timeout in milliseconds; provider should honor or surface as throw. */
  timeoutMs?: number;
  /**
   * If set and the LLM circuit breaker is open, wait up to this many ms
   * (bounded) for the window to clear before failing. Coherence-critical
   * callsites set this; best-effort callsites omit it (instant fail-open).
   */
  rateLimitWaitMs?: number;
  /**
   * Ask even while the breaker is open because the provider is not answering. Only for the
   * check whether a person's message is a stop. A usage limit still refuses the call.
   */
  alwaysAsk?: boolean;
  /**
   * Attribution context for the burn-detection-and-self-heal system (Phase 1
   * of docs/specs/token-burn-detection-and-self-heal.md). Optional; missing
   * attribution lands under the `unknown::*` fallback keys so existing
   * callers keep working unchanged. New callers should set it.
   */
  /**
   * Force THIS call onto a specific provider account (its credential slot).
   *
   * Used by the failure tail: when a Codex call fails, the next thing tried should
   * be the SIBLING Codex account, not the main subscription the second provider
   * exists to protect. That retry has to name an account for one call only, which
   * a provider-level resolver cannot express.
   *
   * Absent ⇒ the provider's own account resolution (usually: the ambient login).
   * Honoured only by providers that support account selection; ignored elsewhere.
   */
  accountOverride?: { accountId: string; configHome: string };
  attribution?: {
    /** Stable source-side component label, e.g. "InputDetector", "MessagingToneGate". */
    component: string;
    /**
     * Optional explicit category for per-component framework routing
     * (docs/specs/per-component-framework-routing.md). When omitted, the router
     * derives the category from `component` via the central componentCategories
     * registry — so most callers never set this. Set it only to override the
     * registry for an ad-hoc label.
     */
    category?: 'sentinel' | 'gate' | 'job' | 'reflector' | 'other';
    /**
     * SAFETY-GATING marker. When true, this LLM call gates a real action/message,
     * so on a provider failure the IntelligenceRouter tries the configured
     * `componentFrameworks.failureSwap` frameworks (each circuit-checked) before
     * the error propagates — letting the caller fail CLOSED rather than silently
     * degrade to a brittle heuristic. Only gating calls swap, keeping the herd
     * small. Advisory (non-gating) calls keep today's propagate-to-heuristic
     * behavior. See docs/specs/no-silent-degradation-to-brittle-fallback.md.
     */
    gating?: boolean;
    /**
     * DEFERRABLE marker (Resilient Degradation Ladder, docs/specs/resilient-degradation-ladder.md).
     * When true, this is BACKGROUND work the caller is NOT synchronously awaiting (a sentinel /
     * reflector / sweep), so the degradation ladder may slow it down (backoff) and queue it on a
     * rate-limit rather than degrade. A `gating:true` call is ALWAYS treated as non-deferrable (an
     * awaited gate can never be queued) — the router enforces this structurally. Omitted ⇒ false
     * (today's behavior: no backoff/queue rung).
     */
    deferrable?: boolean;
    /**
     * S4 A2 — OPT-IN, TIGHTENING-ONLY task nature (docs/specs/nature-axis-routing.md FD3).
     * When the nature router is enabled, a caller MAY declare the call's nature to RAISE
     * its routing tier (the safe direction, `E,B ≥ D ≥ A`): a same-tier or lower value is
     * ignored (the static `LLM_ROUTING_NATURE` map wins) and a value outside {A,B,D,E} is
     * ignored. It can only ever tighten (route a call onto the more-careful JUDGE ladder),
     * never widen. MUST originate from callsite CODE, never from model/user content (Sec4
     * trust boundary). Omitted ⇒ the static map is authoritative. Inert unless nature
     * routing is enabled.
     */
    nature?: 'A' | 'B' | 'D' | 'E';
    /**
     * S4 FD5b — OPT-IN, TIGHTENING-ONLY injection-exposure flag
     * (docs/specs/nature-axis-routing.md §289). When the nature router is enabled,
     * a caller MAY declare `true` to mark an otherwise-statically-trusted call as
     * carrying untrusted / injection-bearing content — so the door-availability walk
     * SKIPS any non-injection-safe door (`injectionSafe: false`) for this call. It can
     * only ever TIGHTEN: `true` raises exposure; it can NEVER relax a component that is
     * statically `exposed: true` in LLM_ROUTING_INJECTION_EXPOSURE (fail-safe). MUST
     * originate from callsite CODE, never from model/user content (Sec4 trust boundary).
     * Omitted ⇒ the static exposure map is authoritative. Inert unless nature routing is enabled.
     */
    injectionExposed?: boolean;
    /**
     * F5 RESERVATION LANE (docs/specs/spawn-cap-interactive-priority.md).
     * `interactive` requests the user-facing reserved headroom in the host spawn cap
     * — set ONLY by a synchronous, user-blocking seam (the operator-facing tone gate /
     * operator-inbound sentinel). It is HONORED only when the caller's component is on
     * `INTERACTIVE_LANE_ALLOWLIST` AND interactive-priority is enabled; otherwise it is
     * downgraded to `background` (the safe default). Omitted ⇒ background.
     */
    lane?: 'interactive' | 'background';
    /**
     * WHO WROTE THE TEXT (antigravity round-7 D30). Set ONLY by callsite CODE, and only when
     * every byte of people's or model text in the prompt was written by the verified owner
     * ('owner'), by this agent itself — its own drafts and its own summaries ('agent') — or by
     * both ('owner-and-agent'). Text from anyone else (members, third parties, peer agents,
     * inbound email, web or page content, terminal/tool output) means the field is left unset.
     * Read by the internal Gemini door, which accepts only such text. Omitted = unknown author.
     */
    authorship?: 'owner' | 'agent' | 'owner-and-agent';
    /**
     * Job-cost attribution (docs/specs/job-cost-reduction.md §9.1): set ONLY by a
     * call made FOR a scheduled job (anomaly narrator, triage referee, backup check,
     * supervision pass). Recorded on the feature-metrics row so GET /jobs/cost can
     * total per-slug spend exactly. Content-free labels; no routing effect.
     */
    jobSlug?: string;
    machineId?: string;
    /** The run id or anomaly-episode id the call was made for. */
    runId?: string;
  };
  /**
   * Optional token-usage callback (Iris-audit item 1, spec
   * iris-audit-session-observability.md; contract widened by
   * token-audit-completeness). When the underlying provider can surface
   * usage — e.g. ClaudeCliIntelligenceProvider parsing `claude -p
   * --output-format json`, or CodexCliIntelligenceProvider parsing the
   * `codex exec --json` event stream — it invokes this EXACTLY ONCE PER CALL
   * WHENEVER USAGE WAS PARSED, INCLUDING CALLS THAT SUBSEQUENTLY REJECT
   * (a timeout-killed call's already-burned tokens must still reach the
   * ledger's error row — under-reporting failed-call cost is the inversion
   * of auditability). `cachedTokens` is an informational SUBSET of
   * `inputTokens` (cache-read tokens; fresh cost = inputTokens −
   * cachedTokens). ADDITIVE and OPTIONAL: evaluate() still returns
   * Promise<string>, so every existing caller is byte-identical. The wrapper
   * CircuitBreakingIntelligenceProvider sets it to feed per-feature token
   * counts into the metrics ledger (/metrics/features).
   */
  onUsage?: (usage: { inputTokens: number; outputTokens: number; cachedTokens?: number; detail?: IntelligenceUsageDetail }) => void;
  /**
   * Observable Intelligence standard (docs/specs/observable-intelligence.md):
   * surface the resolved provider/model so the per-feature metrics funnel can
   * record WHICH provider + model actually ran on this call. Distinct from
   * onUsage on purpose — onUsage only fires when a provider can parse token
   * counts (claude, codex in exec-json mode, and pi can; gemini and the
   * interactive pool cannot), so tying model to it would leave the providers
   * we most need to audit unlabeled. Every provider invokes onModel once per
   * call regardless of whether it can report tokens.
   * ADDITIVE + OPTIONAL: evaluate() still returns Promise<string>; existing
   * callers are byte-identical. The wrapper CircuitBreakingIntelligenceProvider
   * sets it to feed model/framework into the metrics ledger.
   */
  onModel?: (info: {
    model: string;
    framework?: string;
    /** Pool account that served the call, when the provider named one (codex-cli, CMT-2876). */
    accountId?: string;
    /** The light model stands in because two accounts were slow on the requested one. */
    fastPaused?: true;
  }) => void;
  /** Provider-reported served model, when the CLI response exposes one. */
  onServedModel?: (info: { model: string; framework?: string }) => void;
  /**
   * Observable Intelligence standard: let the caller classify whether THIS call
   * led the system to ACT (fired) vs take no action (noop). The funnel calls it
   * on the successful result string and records 'fired' or 'noop' accordingly,
   * so /metrics/features reports real effectiveness
   * (fireRate = fired / (fired + noop))
   * instead of every completed call reading as noop. OPTIONAL: when omitted (or
   * when it throws), the outcome is `unclassified`, so the API reports no
   * fire-rate denominator instead of manufacturing 0%. The callback must be pure and
   * cheap — it runs inside the funnel and is wrapped in try/catch so a throw can
   * never break the observed path (it may be invoked more than once per call —
   * the funnel classifies the metric outcome and the router's settlement seam
   * classifies the decision row).
   *
   * `verdictId` (llm-decision-quality-meter FD8): a caller-supplied verdictId NO
   * LONGER lands in `feature_metrics.verdict_id` on `kind:'llm'` rows — that
   * column is single-writer for the seam-minted correlation id (`d-`/`b-`
   * prefixed) on llm rows, always-on. If supplied, the router's settlement seam
   * records it as `callerRef` inside the provenance row's context when a
   * provenance row is being written (an enrolled call), and DROPS it for llm
   * rows otherwise. Event-kind rows (`recordEvent`) keep their existing
   * semantic verdictId use untouched.
   */
  classifyVerdict?: (result: string) => { acted: boolean; verdictId?: string };
  /**
   * LLM-Decision Quality Meter — Layer B provenance enrollment
   * (docs/specs/llm-decision-quality-meter.md §5.1.4). An enrolling callsite
   * supplies this block so its decision can later be reconstructed and graded.
   * CONSUMED by the seam: the IntelligenceRouter strips it before every
   * per-attempt option spread, and the CircuitBreaking funnel wrapper ALSO
   * strips it before `inner.evaluate` — it never reaches an inner adapter on
   * any path. `onCorrelationId` fires synchronously at mint, exactly once per
   * `evaluate()` invocation (including calls that later throw), never after
   * settlement; a throw in it is contained + counted. A router-BYPASSED call
   * has the block stripped-and-counted at the breaker and fires no callback
   * (such decision points are census-`pending` by rule, §5.6).
   */
  provenance?: DecisionProvenanceBlock;
}

// ── Drift Checker ───────────────────────────────────────────────────
//
// PROJECT-SCOPE-SPEC Phase 1.4. The drift checker emits a *signal* only —
// authority for round-start lives in ProjectRoundRunner. Verdicts are
// recorded on the round (lastDriftVerdict) and surfaced in the digest.

/**
 * A verified excerpt from a referenced file at the time of the drift check.
 * The LLM proposes citations; the checker re-opens the file, confirms the
 * byteRange is in bounds, and renders the slice itself — the LLM-claimed
 * text is never displayed. Citations that fail verification are dropped.
 */
export interface VerifiedCitation {
  /** Path relative to targetRepoPath. */
  file: string;
  /** [start, end] byte offsets into the file, validated server-side. */
  byteRange: [number, number];
  /** Verified slice (truncated to 240 chars for digest display). */
  excerpt: string;
}

/**
 * The verdict returned by ProjectDriftChecker.run().
 * `manual-review-required` is the catch-all for any failure mode that
 * means the verdict cannot be trusted — over-budget, deleted files,
 * timeout, schema-fail, citation-verification-fail. Callers route it
 * to user attention rather than treating it as a soft pass.
 */
export type DriftVerdict =
  | { verdict: 'no-drift'; rationale: string; evidenceCitations: VerifiedCitation[] }
  | { verdict: 'minor-drift'; rationale: string; evidenceCitations: VerifiedCitation[] }
  | { verdict: 'premise-violated'; rationale: string; evidenceCitations: VerifiedCitation[] }
  | {
      verdict: 'manual-review-required';
      reason:
        | 'over-budget'
        | 'deleted-files'
        | 'empty-spec'
        | 'missing-frontmatter'
        | 'timeout'
        | 'failed-citation-verification'
        | 'schema-fail'
        | 'no-provider'
        | 'path-jail-fail';
      rationale?: string;
    };

// ── Relationship Tracking ───────────────────────────────────────────

export interface RelationshipRecord {
  /** Unique identifier for this person */
  id: string;
  /** Display name */
  name: string;
  /** Known identifiers across platforms */
  channels: UserChannel[];
  /** When the agent first interacted with this person */
  firstInteraction: string;
  /** When the agent last interacted with this person */
  lastInteraction: string;
  /** Total number of interactions */
  interactionCount: number;
  /** Key topics discussed across conversations */
  themes: string[];
  /** Agent's notes about this person — observations, preferences, context */
  notes: string;
  /** Communication style preferences the agent has observed */
  communicationStyle?: string;
  /** How significant this relationship is (0-10, auto-derived from frequency and depth) */
  significance: number;
  /** Brief summary of the relationship arc */
  arcSummary?: string;
  /** Relationship category (e.g., 'collaborator', 'community_member', 'kindred_ai') */
  category?: string;
  /** Freeform tags for flexible categorization */
  tags?: string[];
  /** Per-interaction log (last N interactions, kept compact) */
  recentInteractions: InteractionSummary[];
}

export interface InteractionSummary {
  /** When this interaction happened */
  timestamp: string;
  /** Which platform/channel */
  channel: string;
  /** Brief summary of what was discussed */
  summary: string;
  /** Topics touched on */
  topics?: string[];
}

export interface RelationshipManagerConfig {
  /** Directory to store relationship files */
  relationshipsDir: string;
  /**
   * The agent state dir. When set, every delete/merge appends a deletion intent under
   * `<stateDir>/state/reconcile/intents/` so the deletion replicates even from a process
   * with no replication emitter (writer-agnostic reconciler). Absent ⇒ no intent written.
   */
  deletionIntentStateDir?: string;
  /** Maximum recent interactions to keep per relationship */
  maxRecentInteractions: number;
  /**
   * Optional LLM intelligence that confirms suspected duplicate records.
   * When absent, suspected duplicates are returned unconfirmed. It never
   * decides whose record a message belongs to.
   */
  intelligence?: IntelligenceProvider;
}

// ── Skip Ledger & Auto-Tune ─────────────────────────────────────────

export type SkipReason =
  | 'disabled'        // Job has enabled: false
  | 'paused'          // Scheduler is paused
  | 'quota'           // Quota constraints
  | 'memory-pressure' // Memory gate blocked the job (distinct from quota)
  | 'overload'        // Machine overloaded: admission closed to new automatic work (trustworthy-machine-load C1)
  | 'capacity'        // No available session slots (queued instead of skipped, but tracked)
  | 'claimed'         // Another machine already claimed this job (Phase 4C — Gap 5)
  | 'machine-scope'   // Job is scoped to a different machine
  | 'machine-too-small' // A `workWeight: 'heavy'` job on a machine below the heavy-work size floor (resource-aware placement §5)
  | 'already-running' // A live session already holds this jobSlug (june15-headless-spawn-reroute O3: per-slug double-run guard)
  | 'role-guard'      // WS4.3: state-writing job refused on a read-only standby (not the lease-holder)
  | 'throwaway-agent' // test-agent-leak-guard: agent lives in a temp folder / sandboxed HOME
  | 'script-cap'      // job-cost-reduction F8: 3 scripts already running on this server (retried in 1 min)
  | 'script-supervision-census-unavailable'
  | 'definition-changed' // The job's definition changed while its gate ran; the next fire uses the new one
  | 'part-off'       // This job needs a part of the local server that is switched off
  | 'gate';           // The pre-flight check did not start the job; `SkipEvent.noWork` says why

/**
 * Result of a canRunJob gate check. The callback may return a plain boolean
 * (legacy) or this richer form so the scheduler can log/track the actual
 * gating reason instead of always reporting 'quota'.
 */
export interface CanRunJobResult {
  allowed: boolean;
  reason?: SkipReason;
  detail?: string;
}

export interface SkipEvent {
  slug: string;
  timestamp: string;       // ISO timestamp
  reason: SkipReason;
  scheduledAt?: string;    // When this run was scheduled
  noWork?: boolean;        // Reason 'gate' only: true = the check answered "nothing to do", false = the check itself broke
}

export interface WorkloadSignal {
  slug: string;
  timestamp: string;       // ISO timestamp — when the run completed
  duration: number;        // Seconds the job actually ran
  skipFast: boolean;       // Did the job exit early with nothing to do?
  itemsFound: number;      // How many work items were discovered
  itemsProcessed: number;  // How many were actually processed
  saturation: number;      // itemsProcessed / itemsFound (0-1, or 0 if none found)
  notes?: string;          // Optional context from the job
}

export interface AutoTuneState {
  slug: string;
  baseSchedule: string;         // Original cron expression
  effectiveSchedule: string;    // Current (possibly adjusted) cron expression
  tuneFactor: number;           // Multiplier: <1 = faster, >1 = slower
  lastTuned: string;            // ISO timestamp
  recentSkipFastRate: number;   // % of recent runs that skip-fasted (0-1)
  recentSaturation: number;     // Average saturation of recent runs (0-1)
  windowSize: number;           // How many recent runs to consider
}

// ── Activity Tracking ───────────────────────────────────────────────

export interface ActivityEvent {
  type: string;
  summary: string;
  /** Which session generated this event */
  sessionId?: string;
  /** Which user triggered this, if any */
  userId?: string;
  /** Originating machine ID (Phase 4D — Gap 6: machine-prefixed state) */
  machineId?: string;
  timestamp: string;
  metadata?: Record<string, unknown>;
}

// ── Feedback Loop ───────────────────────────────────────────────────

export interface FeedbackItem {
  /** Unique feedback ID */
  id: string;
  /** Feedback type */
  type: 'bug' | 'feature' | 'improvement' | 'question' | 'hallucination' | 'other';
  /** Short title/summary */
  title: string;
  /** Detailed description */
  description: string;
  /** Agent name that submitted this */
  agentName: string;
  /** Pseudonymized agent identifier — stable hash, not reversible without shared secret */
  agentPseudonym?: string;
  /** Instar version the agent is running */
  instarVersion: string;
  /** Node.js version */
  nodeVersion: string;
  /** Operating system */
  os: string;
  /** When this feedback was submitted */
  submittedAt: string;
  /** Whether this has been forwarded to the webhook */
  forwarded: boolean;
  /** Additional context (error messages, config snippets, etc.) */
  context?: string;
}

export interface FeedbackConfig {
  /** Whether feedback is enabled */
  enabled: boolean;
  /** Webhook URL to forward feedback to (default: CANONICAL_FEEDBACK_URL in core/canonicalFeedback.ts) */
  webhookUrl: string;
  /** Local feedback storage file */
  feedbackFile: string;
  /** Instar version — sent in User-Agent and X-Instar-Version headers for endpoint auth */
  version?: string;
  /** Shared secret for HMAC-SHA256 request signing. Generated during init. */
  sharedSecret?: string;
  /** A throwaway agent (temp folder, recorded expiry, .instar/test-deploys/) keeps feedback off unless this is true. */
  allowOnThrowawayAgent?: boolean;
  /**
   * This agent collects the report texts other owners approved one by one. Default off. On ONE machine of the agent
   * only: another machine could confirm a withdrawal without holding the text. The others stay silent, and the sender
   * tries again until the collecting machine has the relay.
   */
  receiveTexts?: boolean;
}

export interface UpdateInfo {
  /** Currently installed version */
  currentVersion: string;
  /** Latest available version on npm */
  latestVersion: string;
  /** Whether an update is available */
  updateAvailable: boolean;
  /** When this check was performed */
  checkedAt: string;
  /** Changelog URL if available */
  changelogUrl?: string;
  /** Human-readable summary of what changed (fetched from GitHub releases) */
  changeSummary?: string;
}

export interface UpdateResult {
  /** Whether the update was successfully applied */
  success: boolean;
  /** Version before the update */
  previousVersion: string;
  /** Version after the update */
  newVersion: string;
  /** Human-readable description of what happened */
  message: string;
  /** Whether a restart is needed to use the new version */
  restartNeeded: boolean;
  /** Health check result after update */
  healthCheck?: 'healthy' | 'degraded' | 'unhealthy' | 'skipped';
  /** Set when the update was refused on purpose rather than failing: 'custody' = the previous install is under custody */
  refused?: 'custody';
}

// ── Evolution System ────────────────────────────────────────────────

/**
 * Evolution proposal — a staged self-improvement suggestion.
 *
 * Unlike direct self-modification (editing jobs.json, creating skills),
 * proposals are staged for review before implementation. This gives
 * the agent (and optionally the user) a chance to evaluate whether
 * the change is wise before it takes effect.
 *
 * Born from Portal's EVOLUTION_QUEUE pattern (100+ completed proposals).
 */
export interface EvolutionProposal {
  /** Unique ID (e.g., "EVO-001") */
  id: string;
  /** Short title describing the proposed change */
  title: string;
  /** Where this proposal came from */
  source: string;
  /** Full description of what to change and why */
  description: string;
  /** Category of change */
  type: EvolutionType;
  /** Expected impact if implemented */
  impact: 'high' | 'medium' | 'low';
  /** Estimated effort to implement */
  effort: 'high' | 'medium' | 'low';
  /** Current status */
  status: EvolutionStatus;
  /** Who or what proposed this */
  proposedBy: string;
  /** When proposed */
  proposedAt: string;
  /** When implemented (if status is 'implemented') */
  implementedAt?: string;
  /** Implementation notes */
  resolution?: string;
  /** Tags for categorization */
  tags?: string[];
  /**
   * Optional MemoryEntity id for the cluster's pattern entity.
   * Populated by Phase 2 WikiClaim evidence integration when SemanticMemory is
   * wired into EvolutionManager. Stable across the proposal's lifetime; older
   * proposals (created before Phase 2 wiring) leave this undefined.
   *
   * See docs/specs/OPENCLAW-IMPORT-WIKICLAIM-EVIDENCE-SPEC.md § Producers.
   */
  entityId?: string;
}

export type EvolutionType =
  | 'capability'     // New ability the agent should have
  | 'infrastructure' // Change to jobs, hooks, scripts
  | 'voice'          // Communication style improvement
  | 'workflow'       // Process/pipeline improvement
  | 'philosophy'     // Deeper understanding or principle
  | 'integration'    // New platform or service connection
  | 'performance';   // Efficiency improvement

export type EvolutionStatus =
  | 'proposed'       // Identified but not yet evaluated
  | 'approved'       // Evaluated and approved for implementation
  | 'in_progress'    // Currently being implemented
  | 'implemented'    // Done
  | 'rejected'       // Evaluated and decided against
  | 'deferred';      // Good idea but not now

/**
 * Structured learning entry — an insight captured from interaction.
 *
 * Unlike freeform MEMORY.md entries, these are structured, searchable,
 * cross-referenceable, and trackable (applied vs unapplied).
 */
export interface LearningEntry {
  /** Unique ID (e.g., "LRN-001") */
  id: string;
  /** Short title */
  title: string;
  /** Category of learning */
  category: string;
  /** Full description of the insight */
  description: string;
  /** Where this learning came from */
  source: LearningSource;
  /** Tags for cross-referencing */
  tags: string[];
  /** Has this learning been applied to improve the agent? */
  applied: boolean;
  /** What it was applied to (e.g., "EVO-003", "MEMORY.md") */
  appliedTo?: string;
  /** How relevant this is to agent evolution (freeform) */
  evolutionRelevance?: string;
}

export interface LearningSource {
  /** Who/what taught this */
  agent?: string;
  /** Platform where discovered */
  platform?: string;
  /** Content reference (post ID, thread ID, etc.) */
  contentId?: string;
  /** When discovered */
  discoveredAt: string;
  /** Session that captured this */
  session?: string;
}

/**
 * Capability gap — something the agent can't do but should.
 *
 * Extends self-diagnosis from "is my infrastructure broken?" to
 * "is my infrastructure sufficient?"
 */
export interface CapabilityGap {
  /** Unique ID (e.g., "GAP-001") */
  id: string;
  /** Short title */
  title: string;
  /** Category of gap */
  category: GapCategory;
  /** How critical this gap is */
  severity: 'critical' | 'high' | 'medium' | 'low';
  /** Full description of the gap */
  description: string;
  /** How the gap was discovered */
  discoveredFrom: {
    context: string;
    platform?: string;
    discoveredAt: string;
    session?: string;
  };
  /** What the agent currently does (or doesn't) */
  currentState: string;
  /** What should be built to close the gap */
  proposedSolution?: string;
  /** Current status */
  status: 'identified' | 'addressed' | 'wont_fix';
  /** How it was resolved */
  resolution?: string;
  /** When addressed */
  addressedAt?: string;
}

export type GapCategory =
  | 'skill'          // Missing skill or capability
  | 'knowledge'      // Missing knowledge or context
  | 'integration'    // Missing platform or service connection
  | 'workflow'       // Inefficient or missing workflow
  | 'communication'  // Communication limitation
  | 'monitoring'     // Missing observability
  | 'custom';        // Agent-defined category

/**
 * Action/commitment item — something the agent promised to do.
 *
 * Tracks commitments made during interactions so they don't get lost.
 * Stale commitments are escalated automatically.
 */
export interface ActionItem {
  /** Unique ID (e.g., "ACT-001") */
  id: string;
  /** What was committed */
  title: string;
  /** Full description */
  description: string;
  /** Priority level */
  priority: 'critical' | 'high' | 'medium' | 'low';
  /** Current status */
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  /** Who this commitment was made to */
  commitTo?: string;
  /** When this was created */
  createdAt: string;
  /** When this should be done by (ISO date) */
  dueBy?: string;
  /** Explicit reason this action was created without a due date. */
  followThroughOptOutReason?: string;
  /** When completed */
  completedAt?: string;
  /** How it was resolved */
  resolution?: string;
  /** Where this commitment was made */
  source?: {
    platform?: string;
    contentId?: string;
    context?: string;
  };
  /** Tags for categorization */
  tags?: string[];
  /** CMT-1132: exempts this action from auto-expiry until cleared. */
  autoExpiryHold?: AutoExpiryHold;
}

/**
 * A per-record exemption from auto-expiry (CMT-1132). Age proves nothing about
 * a row a person or a review has said is still live, so a hold stops every
 * expiry branch until it is cleared. No expiry date by design: a hold that
 * lapsed by itself would hand the row back to the sweep unreviewed.
 */
export interface AutoExpiryHold {
  reason: string;
  setAt: string;
}

/** One action the auto-expiry sweep took out of the queue, with everything needed to put it back. */
export interface ActionArchiveEntry {
  /** The action exactly as it stood when it left the queue. */
  action: ActionItem;
  archivedAt: string;
  ageDays: number;
  class: string;
  reason?: string;
  /** Set when the action went back to the queue; the entry stays as history. */
  restoredAt?: string;
}

/**
 * One row of the evolution fast-track lane — a dated action item that the
 * session-start forcing function surfaces until it is resolved.
 *
 * Two populations share the lane:
 *   - `overdue`   — any pending/in_progress action whose `dueBy` has passed. For
 *                   7 days after the deadline; a critical one or one with the
 *                   `fast-track` tag until it is closed.
 *   - `in-window` — opt-in. Carries the `fast-track` tag, deadline still ahead.
 *                   This is the "nag me BEFORE it slips" mark.
 */
export interface FastTrackItem {
  /** Action id (e.g. "ACT-014"). */
  id: string;
  title: string;
  priority: ActionItem['priority'];
  status: ActionItem['status'];
  /** ISO deadline. Rows without one are not in the lane. */
  dueBy: string;
  state: 'overdue' | 'in-window';
  /** Whole hours past the deadline. Present on `overdue` rows only. */
  hoursOverdue?: number;
  /** Whole hours left before the deadline. Present on `in-window` rows only. */
  hoursRemaining?: number;
  /** Why this cannot wait, read from `ActionItem.source.context`. Cut after 200 characters, then it ends in "…". */
  blocking?: string;
  /** True when the row carries the explicit `fast-track` tag. */
  marked: boolean;
}

/**
 * What the session-start hook reads. `lines` is rendered here rather than in
 * bash so the surfacing text has one home and cannot drift per hook copy.
 */
export interface EvolutionSessionBrief {
  /** Lane rows past their deadline. Counts all of them, also those beyond the cap of `items`. */
  overdueCount: number;
  /** Fast-track-marked rows still inside their window. Full count. */
  inWindowCount: number;
  /**
   * Pending/in_progress actions that carry a `dueBy` at all. Liveness signal:
   * it separates "nothing is overdue" from "nothing has a deadline, so this
   * lane could never fire" — a zero that means NEVER ATTEMPTED.
   */
  datedPendingCount: number;
  /** Lane rows, overdue first, at most 20. */
  items: FastTrackItem[];
  /**
   * Deadline follow-through over completed, dated actions: did past deadlines
   * mean anything? `null` when none have completed yet — an honest absence
   * rather than a 0% or 100% computed from nothing.
   */
  onTimeRate: { met: number; total: number; rate: number } | null;
  /** Pre-rendered surfacing text. Empty when the lane is empty. */
  lines: string[];
}

/**
 * Evolution manager configuration.
 */
export interface EvolutionManagerConfig {
  /** Directory for evolution state files */
  stateDir: string;
  /** Whether auto-implementation of approved proposals is enabled */
  autoImplement?: boolean;
  /** Stable archive origin identity, supplied by the server machine identity. */
  archiveOrigin?: string;
  /** Soft TOTAL retention targets; active work is always exempt. Zero is preserved. */
  retentionTargets?: { proposals?: number; learnings?: number; gaps?: number; actions?: number };
  /** @deprecated Use retentionTargets.proposals (soft total target). */
  maxProposals?: number;
  /** @deprecated Use retentionTargets.learnings (soft total target). */
  maxLearnings?: number;
  /** @deprecated Use retentionTargets.gaps (soft total target). */
  maxGaps?: number;
  /** @deprecated Use retentionTargets.actions (soft total target). */
  maxActions?: number;
  /** Conservative stale pending-action cleanup. Server defaults are dry-run-first. */
  autoExpiry?: {
    enabled?: boolean;
    maxAgeDays?: number;
    sweepIntervalMs?: number;
    dryRun?: boolean;
  };
}

// ── Living Skills (PROP-229) ─────────────────────────────────────────

/**
 * Configuration for Living Skills on a job.
 * Opt-in only — no journaling occurs unless explicitly enabled.
 */
export interface LivingSkillsConfig {
  /** Whether execution journaling is enabled for this job */
  enabled: boolean;
  /** Named steps the job definition says should be executed */
  definedSteps?: Array<string | DefinedStepConfig>;
  /** Run per-job LLM reflection after each run. Default: true (set false to disable) */
  perJobReflection?: boolean;
  /** Model for per-job reflection. Default: opus */
  reflectionModel?: ModelTier | null;
  /** Frequency threshold for pattern proposals (0.0-1.0). Default: 0.6 */
  patternThreshold?: number;
  /** Enable IntegrationGate (blocks queue drain until learning captured). Default: true when livingSkills enabled */
  integrationGate?: boolean;
  /** Timeout in ms for IntegrationGate evaluation. Default: 30000 */
  integrationGateTimeoutMs?: number;
}

export interface DefinedStepConfig {
  step: string;
  /** If true, this step is protected from omission-detection removal proposals */
  required?: boolean;
}

/** A single captured execution step within a job run */
export interface ExecutionStep {
  /** Human-readable step identifier (e.g., "check-redis", "deploy-staging") */
  step: string;
  /** ISO timestamp when this step was captured */
  timestamp: string;
  /** Whether captured by hook (authoritative) or reported by agent (advisory) */
  source: ExecutionStepSource;
  /** Optional notes about what happened */
  notes?: string;
  /** The raw command that triggered capture (sanitized) */
  command?: string;
  /** Whether this step was in the job's definedSteps */
  inDefinition?: boolean;
}

export type ExecutionStepSource = 'hook' | 'agent' | 'reconciled';

/** A deviation from the expected job definition */
export interface ExecutionDeviation {
  type: 'addition' | 'omission' | 'modification';
  step: string;
  reason?: string;
}

/**
 * A single execution record in the journal.
 * One entry per job run, written to JSONL on session finalization.
 */
export interface ExecutionRecord {
  /** Unique execution ID (e.g., "exec-20260304-abc123") */
  executionId: string;
  /** Job slug this belongs to */
  jobSlug: string;
  /** Session ID that ran this job */
  sessionId: string;
  /** Agent identity for multi-agent namespacing */
  agentId: string;
  /** ISO timestamp of job start */
  timestamp: string;
  /** Steps the job definition says should run */
  definedSteps: string[];
  /** Steps actually captured during the run */
  actualSteps: ExecutionStep[];
  /** Deviations from defined steps */
  deviations: ExecutionDeviation[];
  /** How the job ended */
  outcome: 'success' | 'failure' | 'timeout' | 'unknown';
  /** Actual duration in minutes */
  durationMinutes?: number;
  /** Whether this record has been finalized */
  finalized: boolean;
}

/**
 * A pending step captured during execution.
 * Accumulated by the hook in _pending.{sessionId}.jsonl,
 * then merged into a full ExecutionRecord on finalization.
 */
export interface PendingStep {
  sessionId: string;
  jobSlug: string;
  timestamp: string;
  command: string;
  source: 'hook';
  stepLabel?: string;
}

// ── Decision Journal ────────────────────────────────────────────────

/**
 * Decision journal entry — records intent-relevant decisions for alignment analysis.
 *
 * The decision journal is the measurement foundation for intent engineering.
 * Without observing real agent decisions, intent definitions are speculation.
 * Zero-config: logging activates automatically when an Intent section exists in AGENT.md.
 *
 * Storage: per-agent JSONL file (.instar/decision-journal.jsonl)
 */
export interface DecisionJournalEntry {
  /** ISO 8601 timestamp */
  timestamp: string;
  /** Session ID that made the decision */
  sessionId: string;
  /** Telegram topic ID if applicable */
  topicId?: number;
  /** Job slug if this decision was made during a job */
  jobSlug?: string;
  /** What was decided */
  decision: string;
  /** What alternatives were considered */
  alternatives?: string[];
  /** Which AGENT.md principle or intent guided the choice */
  principle?: string;
  /** Agent's confidence in alignment with stated intent (0-1) */
  confidence?: number;
  /** Relevant context at decision time */
  context?: string;
  /** Whether this decision conflicted with an org-level constraint */
  conflict?: boolean;
  /** Tags for categorization */
  tags?: string[];
  /**
   * Evidence supporting this decision (WikiClaim Phase 3).
   *
   * REQUIRED at write time when DecisionJournal is wired with SemanticMemory
   * (the producer bridge promotes the entry to a `decision` MemoryEntity).
   * Spec § Producers line 227 allows DecisionJournal to write evidence kinds:
   *   `message` | `commit` | `ledger-entry` | `session`
   * Mismatched kinds reject with `EvidencePolicyError`.
   *
   * On read, this field is read-through from the JSONL row — entries written
   * before Phase 3 have `evidence: undefined` (legacy), entries written after
   * with SemanticMemory unwired retain whatever the caller passed (defaults
   * to `[]`).
   *
   * See docs/specs/OPENCLAW-IMPORT-WIKICLAIM-EVIDENCE-SPEC.md § Producers
   * line 258 (Decision journal) and line 339 (Phase 3).
   */
  evidence?: MemoryEvidence[];
  /**
   * MemoryEntity id of the `decision` entity promoted from this journal row
   * by the DecisionJournal→SemanticMemory bridge (Phase 3). Present when
   * SemanticMemory was wired at log time; absent otherwise. Acts as the
   * back-reference for inverse-traceability queries.
   */
  entityId?: string;
}

/**
 * Dispatch-specific decision journal entry.
 * Extends the base DecisionJournalEntry with dispatch integration fields.
 * This is the foundation for the Discernment Layer — logging every dispatch
 * integration decision for observability, harvesting, and identity formation.
 *
 * In Milestone 1, all entries are `{ dispatchDecision: 'accept', reasoning: 'auto-applied' }`.
 * Intelligence comes in Milestone 4 (LLM evaluation).
 */
export interface DispatchDecisionEntry extends DecisionJournalEntry {
  /** Discriminator tag for dispatch decisions */
  type: 'dispatch';
  /** The dispatch ID this decision applies to */
  dispatchId: string;
  /** Dispatch type (lesson, strategy, configuration, etc.) */
  dispatchType: string;
  /** Dispatch priority */
  dispatchPriority: string;
  /** The integration decision */
  dispatchDecision: 'accept' | 'adapt' | 'defer' | 'reject';
  /** Why this decision was made */
  reasoning: string;
  /** Whether this was auto-evaluated (structural only) or LLM-evaluated */
  evaluationMethod: 'structural' | 'contextual';
  /** Adaptation summary if decision was 'adapt' */
  adaptationSummary?: string;
  /** Post-adaptation scope validation result */
  adaptationScopeResult?: 'passed' | 'failed' | 'skipped';
  /** Evaluator prompt version (for tracking drift) */
  promptVersion?: string;
  /** Whether the dispatch was successfully applied after acceptance */
  applied?: boolean;
  /** Error message if application failed */
  applicationError?: string;
}

// ── Agent Context Snapshot (Discernment Layer) ──────────────────────

/**
 * Structured snapshot of agent state for contextual dispatch evaluation.
 * Used by the Discernment Layer to provide the LLM evaluator with
 * agent context. Designed with data minimization — only structural
 * metadata, no sensitive operational details.
 *
 * Hard truncation rules (from spec v3):
 * - identity.intent: max 200 tokens (~800 chars), truncated with [truncated]
 * - recentDecisions: max 20 entries, each decision string max 100 chars
 * - activeJobs: max 20 entries
 * - appliedDispatchSummary: counts only, no content
 * - Total snapshot MUST fit in 800 tokens
 */
export interface AgentContextSnapshot {
  /** Agent name and description */
  identity: {
    name: string;
    description: string;
    intent?: string;
  };
  /** Enabled features and platform bindings */
  capabilities: {
    platforms: string[];
    features: string[];
    disabledFeatures: string[];
  };
  /** Active job slugs and descriptions */
  activeJobs: Array<{ slug: string; description: string }>;
  /** Recent decision patterns (last 20 entries, summarized) */
  recentDecisions: Array<{ decision: string; principle?: string; tags?: string[] }>;
  /** Current autonomy profile level */
  autonomyLevel: AutonomyProfileLevel;
  /** Count and types of already-applied dispatches */
  appliedDispatchSummary: { count: number; byType: Record<string, number> };
  /** Self-knowledge tree metadata (if tree is configured) */
  selfKnowledge?: {
    treeVersion: string;
    totalNodes: number;
    lastSearchQuery?: string;
    lastSearchTimestamp?: string;
  };
  /** Snapshot generation timestamp */
  generatedAt: string;
}

// ── Multi-Machine ───────────────────────────────────────────────────

export interface MachineIdentity {
  /** Unique machine ID: "m_" + 32 random hex chars (128 bits) */
  machineId: string;
  /** Base64-encoded Ed25519 public key (for signing commits, API requests) */
  signingPublicKey: string;
  /** Base64-encoded X25519 public key (for encryption, ECDH key agreement) */
  encryptionPublicKey: string;
  /** Human-friendly machine name (auto-detected or user-provided) */
  name: string;
  /** Platform identifier, e.g. "darwin-arm64", "linux-x64" */
  platform: string;
  /** ISO timestamp of identity creation */
  createdAt: string;
  /** What this machine can do */
  capabilities: MachineCapability[];
  /** Monotonic signing-key generation. Legacy identities read as epoch 0. */
  keyEpoch?: number;
  /** Base64-encoded Ed25519 recovery public key. Absent means PIN/corroboration fallback. */
  recoveryPublicKey?: string;
  /** Monotonic recovery-key generation, independent from keyEpoch. */
  recoveryEpoch?: number;
  /** Whether this peer established the recovery key directly or learned a replicated copy. */
  recoveryAnchorProvenance?: 'first-hand' | 'replicated';
  /** ISO timestamp of a local signing-key rotation, when known. */
  keysRotatedAt?: string;
  /** Bounded machine-generated reason for the local signing-key rotation. */
  keysRotatedReason?: string;
}

export type MachineCapability = 'telegram' | 'jobs' | 'tunnel' | 'sessions';

export type MachineStatus = 'active' | 'revoked' | 'pending';
export type MachineRole = 'awake' | 'standby';

/**
 * Coordination mode for multi-machine setups.
 * - 'primary-standby': One awake, others standby with failover (default)
 * - 'independent': Both machines active with separate Telegram groups (Gap 1)
 */
export type CoordinationMode = 'primary-standby' | 'independent';

/**
 * multi-transport-mesh-comms — one reachable endpoint a machine advertises about
 * itself. The resolver tries them best-first with hedged failover. `kind` drives
 * priority (tailscale<lan<cloudflare) and the per-kind URL-shape validation +
 * health keying. Spec: docs/specs/multi-transport-mesh-comms.md.
 */
export interface MeshEndpoint {
  kind: 'tailscale' | 'lan' | 'cloudflare';
  /** http://100.x:PORT | http://192.168.x:PORT | https://<tunnel-host> */
  url: string;
  /** Locally-observed endpoints are never accepted from peer advertisements. */
  origin?: 'advertised' | 'observed';
  /** Promotion time for a locally corroborated endpoint. */
  observedAt?: string;
}

/** One replacement: which old machine, by its key at that time, when, and on which machine it was decided. */
export interface MachineReplacement {
  machineId: string;
  signingPublicKey: string;
  at: string;
  by: string;
}

export interface MachineRegistryEntry {
  /** Human-friendly machine name (auto-detected hostname at pairing; static). */
  name: string;
  /**
   * User-facing, EDITABLE nickname — the handle a user types in "run this on
   * <nickname>" / "move this to <nickname>" (Multi-Machine Session Pool §L2).
   * Auto-assigned at registration via NicknameAssigner (idempotent — kept if
   * already set), editable via PATCH /pool/machines/:id, unique within the pool.
   * Optional for backward-compat with registries written before §L2.
   */
  nickname?: string;
  /**
   * Where `nickname` came from. `user`: typed by a person (never replaced automatically).
   * `auto-self`: the machine's own friendly name (macOS ComputerName / Linux pretty hostname).
   * `auto-derived`: derived from another machine's view of the hostname (e.g. at pairing); the
   * machine itself upgrades it to its own friendly name on boot. Absent on older registries:
   * treated like `user` (never replaced) when a nickname is present.
   */
  nicknameSource?: 'user' | 'auto-self' | 'auto-derived';
  /**
   * Self-attested static hardware properties (Session Pool §L2) — captured by
   * the machine from `os` and recorded into ITS OWN registry entry, then synced
   * to peers via the registry. Surfaced on the Machines dashboard tab + GET /pool.
   * Optional (absent until the machine records it).
   */
  hardware?: MachineHardware;
  /** Current trust status */
  status: MachineStatus;
  /** Current operational role */
  role: MachineRole;
  /** ISO timestamp of when this machine was paired */
  pairedAt: string;
  /** ISO timestamp of last heartbeat or activity */
  lastSeen: string;
  /** Last known reachable URL (tunnel URL) — for cross-machine relay */
  lastKnownUrl?: string;
  /**
   * multi-transport-mesh-comms — the ordered set of endpoints this machine
   * advertises it is reachable at (Tailscale / LAN / Cloudflare), self-computed
   * and published INSIDE the machine-auth-signed heartbeat body (the registry
   * mirror is additive and tolerated by un-upgraded peers; the signed heartbeat
   * is authoritative). Absent ⇒ the peer resolves to the single `lastKnownUrl`
   * (byte-for-byte today's single-rope behavior). Spec:
   * docs/specs/multi-transport-mesh-comms.md.
   */
  endpoints?: MeshEndpoint[];
  /**
   * routing-control-room-spend Increment C (FD-6 rung 2, pool-published half):
   * the auto-created "💰 Routing & Spend Alerts" Telegram topic id this machine
   * created/adopted — a CONTENT-FREE number riding the same replicated-registry
   * path as `lastKnownUrl`, so every peer and any FUTURE serving-lease holder
   * resolves the SAME id instead of re-creating (Telegram mints a fresh id per
   * createForumTopic, so last-writer-wins can never merge two creations).
   */
  routingSpendAlertTopicId?: number;
  /** The machine whose list this entry came from; absent when paired directly or added before this was kept. */
  learnedFrom?: string;
  /** When this machine was last paired with the other one directly; a replacement decided earlier never removes it. */
  lastPairedAt?: string;
  /** The old machine this one replaces, as its owner said when it was paired. */
  replaces?: MachineReplacement;
  /** ISO timestamp of revocation (if revoked) */
  revokedAt?: string;
  /** Machine ID that revoked this one */
  revokedBy?: string;
  /** Human-readable revocation reason */
  revokeReason?: string;
  /** Whether the owner removed this machine or swapped it for a new one. Absent on machines removed before this was kept. */
  removedAs?: 'removal' | 'replacement';
  /** The removal of the machine this one was only known through: it waits (`pending`) until the owner decides. */
  heldFor?: { machineId: string; revokedAt?: string };
  // ── Cross-Machine Seamlessness (spec v1) ──────────────────────────
  /**
   * Per-author monotonic sequence. Each authority-bearing registry write
   * by this machine increments it. A pulled commit whose syncSequence is
   * not strictly greater than the last applied for its author is discarded
   * (replay/freshness guard, spec §8 G2).
   */
  syncSequence?: number;
  /**
   * leaseEpoch this entry was authored under. A pulled commit whose
   * leaseEpoch is lower than the current committed epoch is discarded —
   * catches a wiped/re-keyed machine whose per-author sequence reset to 0.
   */
  authoredUnderEpoch?: number;
  /**
   * Mesh protocol version this machine speaks. A machine below the
   * fenced-lease protocol version is ineligible for the awake lease
   * during a seamless handoff (partial-migration safety, spec §11).
   */
  protocolVersion?: number;
  /**
   * Set true on the FIRST commit from a re-keyed / freshly-joined machine.
   * Such a first commit is accepted only if role is 'standby' + rejoined
   * (spec §8 G2 unknown-key-first-commit constraint).
   */
  rejoined?: boolean;
}

/**
 * Fenced lease — the single coordination primitive for "exactly one holder,
 * safe under clock skew and partition" (spec §6). awake = holds the lease.
 */
export interface LeaseRecord {
  /** machineId of the current holder */
  holder: string;
  /** Fencing token: monotonically increasing integer, the authority clock */
  epoch: number;
  /** ISO timestamp of acquisition (display/audit only — never election authority) */
  acquiredAt: string;
  /**
   * Holder-local expiry (acquiredAt + leaseTtlMs). Used for the liveness
   * heuristic and display; authority is the epoch, not this clock.
   */
  expiresAt: string;
  /** Ed25519 signature over the canonical {holder,epoch,acquiredAt,expiresAt,nonce} */
  signature: string;
  /**
   * Per-holder monotonic nonce. A tunnel lease message replaying a
   * previously-seen nonce for the same holder is detected and ignored
   * (spec §6 replay protection).
   */
  nonce: number;
  /**
   * Tombstone flag (multi-machine-lease-self-heal F3). When `true`, this record
   * declares "epoch N RELEASED, not held" — a machine demoted to silent standby
   * relinquishing a lease it held, so peers stop deferring to a zombie. The bit
   * is COVERED by the Ed25519 signature (canonicalize appends it ONLY when true,
   * omit-when-false, so legacy 5-field leases verify byte-for-byte). A verified
   * `released` record advances the nonce watermark but yields currentHolder=null
   * for that epoch and is NEVER folded as an authoritative current-holder; a
   * higher-epoch takeover always strictly dominates. Absent ⇒ a normal held lease.
   */
  released?: boolean;
}

export interface MachineRegistry {
  /** Schema version for future migrations */
  version: number;
  /** Map of machineId -> registry entry */
  machines: Record<string, MachineRegistryEntry>;
  /**
   * The current fenced lease (spec §6). Authority-bearing — only the lease
   * holder may advance it via CAS. Absent on a fresh single-machine mesh.
   */
  lease?: LeaseRecord;
}

// ── Machine-Pool Registry (Multi-Machine Session Pool §L2) ───────────

/**
 * Static hardware properties of a machine, captured once at registration (cheap,
 * stable `os` reads) and surfaced on the Machines dashboard tab + as placement
 * signal (§L2). Self-reported → advisory for display, never authority.
 */
export interface MachineHardware {
  /** os.platform() — e.g. "darwin", "linux", "win32". */
  platform: string;
  /** os.arch() — e.g. "arm64", "x64". */
  arch: string;
  /** os.cpus()[0].model — e.g. "Apple M2". */
  cpuModel: string;
  /** os.cpus().length. */
  cpuCores: number;
  /** os.totalmem() in bytes. */
  totalMemBytes: number;
  /** os.hostname(). */
  hostname: string;
  /** The instar version this machine reported. */
  instarVersion?: string;
}

/**
 * Clock-skew quarantine state (§L2). An explicit three-value FSM so every
 * implementation + recovery path is identical. A SINGLE divergent heartbeat
 * never removes a machine; removal requires 2 consecutive divergent beats;
 * re-admission requires 2 consecutive in-tolerance beats.
 */
export type ClockSkewStatus = 'ok' | 'divergence-detected-once' | 'suspect-clock-removed';

/**
 * Live per-machine capacity record (§L2) — the input to placement and the
 * Machines dashboard tab. Assembled by MachinePoolRegistry from the machine
 * registry (nickname), MachineHeartbeat (liveness), `os` (hardware/load), and
 * SessionManager diagnostics (sessions/memPressure). Liveness + freshness key
 * on `routerReceivedAt` (the router's own clock), NEVER the machine's
 * self-reported timestamp (clock-skew safety).
 */
export interface MachineCapacity {
  machineId: string;
  /** User-facing nickname (§L2), mirrored from the registry entry. */
  nickname?: string;
  /** Liveness, computed as (now(router) − routerReceivedAt) < failoverThreshold. */
  online: boolean;
  /**
   * Honest display liveness (trustworthy-machine-load spec A2): live /
   * unreachable / stale / unknown, with the age and source of its evidence.
   * DISPLAY ONLY — `online` keeps its existing placement semantics.
   */
  liveness?: import('./machineLiveness.js').MachineLiveness;
  /** Load average carried by the last DIRECT contact, with that contact's time (A3). */
  lastDirectLoadAvg?: { value: number; at: string };
  /** Round-trip time of the last successful direct pull, ms (B3). */
  lastPullRttMs?: number;
  /** Multi-signal load report from the machine itself (trustworthy-machine-load B1). */
  loadReport?: import('./machineLoadReport.js').MachineLoadReport;
  loadReportReceivedAt?: string;
  /** The report's own age: sampleAgeMs + time since receipt. */
  loadReportAgeMs?: number;
  /** The machine's verdict (B2) while its report is fresh (≤60 s); `unknown` otherwise. */
  loadVerdict?: import('./machineLoadReport.js').LoadVerdict;
  /** The machine's own last-heartbeat timestamp (ISO) — debugging only. */
  selfReportedLastSeen?: string;
  /** When the router last observed this machine, on the ROUTER's clock (ISO). */
  routerReceivedAt?: string;
  /** 1-minute OS load average from the machine (os.loadavg()[0]). */
  loadAvg?: number;
  /** Memory pressure bucket from SessionManager diagnostics. */
  memPressure?: 'low' | 'moderate' | 'high' | 'critical';
  /** Active session count on the machine. */
  activeSessionCount?: number;
  /** Configured max sessions. */
  maxSessions?: number;
  /** Capabilities (e.g. "gpu", "local-model:llama3", "fast-cpu"). */
  capabilities?: string[];
  /** Local models available. */
  modelsAvailable?: string[];
  /** Agents resident on the machine (multi-agent-per-machine, §L6). */
  agentsResident?: string[];
  /** Static hardware properties (§L2). */
  hardware?: MachineHardware;
  /** Clock-skew quarantine state (§L2 FSM). */
  clockSkewStatus: ClockSkewStatus;
  /** The machine's LLM-account quota/rate-limit state, self-reported in its
   *  capacity heartbeat (2026-06-05, quota-aware placement). `blocked: true`
   *  means a NEW session on this machine could not work right now (provider
   *  block in effect or the 5-hour window is exhausted) — placement avoids it
   *  unless every machine is blocked or the user hard-pinned here. Absent =
   *  unknown = treated as not blocked (heartbeats from older versions). */
  quotaState?: { blocked: boolean; blockedUntil?: string; reason?: string };
  /** B5 (multimachine-lease-poll-robustness, Decision 11) — whether this machine's
   *  lifeline is ACTUALLY polling Telegram (the truth, from lifeline-poll-active).
   *  Absent = unknown (older peer) → exactly-one-listener guard reports indeterminate. */
  pollingActive?: boolean;
  /** Platform/workspace reachability — which channels this machine's adapters are CONNECTED to
   *  (spec: placement-platform-workspace-aware). ADAPTER-DERIVED at heartbeat time (NOT config):
   *  a slack workspaceId appears only because the Socket-Mode adapter is genuinely connected to that
   *  team; cleared immediately on adapter disconnect. Consumed by placement (machineServesChannel) so
   *  a channel is never owned by a machine whose adapter can't reach it. Absent = older heartbeat
   *  (placement treats as `unknown`/fail-open). */
  servesChannels?: import('./machineServesChannel.js').ServesChannels;
  /** Durable Inbound Message Queue (spec §5.1): self-reported custody state —
   *  consumed by the survivor's loss-SUSPECTED item + capped re-placement arm
   *  and the supersede-dedupe episode key (machineId + tenure). Absent =
   *  older peer or queue dark — "a mesh-less peer's depth is honestly
   *  unknown and the item says so". topK is bounded (K=10). */
  inboundQueue?: {
    queueDepth: number;
    oldestQueuedAt: string | null;
    tenure: string | null;
    topK: Array<{ sessionKey: string; depth: number }>;
  };
  /** WS1.1 (MULTI-MACHINE-SEAMLESSNESS-SPEC invariant 5): bounded summary of
   *  this machine's seamlessness capabilities, advertised in the capacity
   *  heartbeat (rides the same authenticated envelope as the rest of the
   *  report). ABSENT = the peer predates this spec OR the feature is dark =
   *  non-participant for every gated workstream (the conservative side —
   *  senders never forward to a peer that cannot durably receive; the journal
   *  applier's silently-drop-unknown-kinds behavior is the named skew-failure
   *  mode this gate prevents). Fixed-size values only — never an inventory. */
  /** RECEIVER-side receipt time (ISO) of the last beat that actually CARRIED seamlessnessFlags. Carry-forward
   *  on a coarse beat must never impersonate a fresh report (app-conversations-in-the-pool §2.6). */
  seamlessnessFlagsReceivedAt?: string;
  seamlessnessFlags?: {
    /** May this machine lead, and could it answer if it did (takeoverReadiness)? ABSENT = an older version = unknown, never ready. */
    takeover?: import('./takeoverReadiness.js').TakeoverAdvert;
    /** document-decisions §6: this build reads the decision row kinds (advertised whatever the documents switch says). */
    documentsDecisionRows?: boolean;
    /** agent-withdraw-own-card: this build's work-card reader accepts an agent archive / unarchive tap (a build
     *  capability, always advertised). The agent's withdraw writes only when every other machine advertises it. */
    agentArchiveReader?: boolean;
    /** Understands an agent archive that identifies where started work is recorded. */
    agentDestinationReader?: boolean;
    /** work-front-doors §3.1: this build verifies Chief of Staff tree import receipts (`cos-tree-import`) in the
     *  conversation graph. A build capability, advertised whatever the import switch says; the importer runs only
     *  when every other graph member advertises it (older builds refuse such receipts). */
    conversationGraphImportAuthority?: boolean;
    /** This build reads chat placements in the Chief of Staff tree (ChatPlacements.ts); a build capability, always advertised. */
    chatPlacements?: boolean;
    /** This build keeps and checks "this message answers that one" (quotedReply.ts); a build capability, always advertised. */
    quotedReplies?: boolean;
    /** member-browser-any-computer §5: this build reads the computer-* team-log rows (advertised whatever the switches say). Sticky on peers while unreachable. */
    teamLogComputerRows?: boolean;
    /** member-browser-any-computer §3.6: this machine's own document address (its named tunnel origin), display only. */
    documentsOrigin?: string | null;
    /** signed-helper-placement: this machine accepts a `helper-placement` mesh command right now (handler
     *  wired AND its switch on). Selects transport only; the receiver still decides admission. Absent = cannot. */
    signedHelperPlacement?: boolean;
    /** This machine can durably RECEIVE forwarded inbound messages (the
     *  'deliverMessage' receiver handler + live durable queue). */
    ws11DeliverReceive?: boolean;
    /** dashboard-new-session-machine-choice §3.4 — this machine can run the
     *  owner-side dashboard-create start (pool not dark, Telegram configured,
     *  topic-profile context wired). */
    dashboardCreateReceive?: boolean;
    /** WS1.2: this machine can execute the owner-side `drain` verb (bounded
     *  turn-boundary drain + claim handoff for an active-topic transfer).
     *  ABSENT/false → the transfer sender degrades to today's pin-and-
     *  idle-closeout path — never a doomed drain order. */
    ws12DrainReceive?: boolean;
    /** app-conversations-in-the-pool §2.6: this machine runs that part, with its durable ownership
     *  store and placement replication both active. ABSENT/false keeps every app record out of the pool. */
    appConversationsPool?: boolean;
    /** app-conversations-in-the-pool §2.5: memory privacy is on and its sandbox is ready here. */
    memoryPrivacyEnforced?: boolean;
    /** SEC-170: this machine enforces its share of the agent's PIN budget (security.pinBudget.poolWide resolved on). */
    pinBudgetPoolWide?: boolean;
    /** SEC-170: this machine's current unknown-browser PIN share per 5-minute window (null = no provider). Display only. */
    pinShare?: number | null;
    /** WS4.4 (§WS4.4 / F6): this machine can SERVE the holder side of a
     *  cross-machine pool-view-fetch — answer the existence probe AND verify a
     *  pool-link user-auth assertion before serving a held view body. ABSENT/false
     *  → a fronting peer never proxies a /view to it (it stays local-only there).
     *  Advertised only when the dark ws44PoolLinks flag resolved on. */
    ws44PoolLinks?: boolean;
    /** WS4.3 (§WS4.3 "Cutover discipline"): this machine claims scheduled jobs
     *  via the durable, epoch-fenced JOURNAL LEASE rather than the legacy AgentBus
     *  broadcast. The cutover engages pool-wide ONLY when EVERY online peer
     *  advertises this — a peer that does not (older version, flag off there)
     *  keeps the whole pool on the bus (invariant-5 flag coherence). ABSENT/false
     *  = non-participant (the conservative side). Advertised only when the dark
     *  ws43JournalLease flag is on AND not dry-run. */
    ws43JournalLease?: boolean;
    /** WS4.4 (f) global pool-cache unification (§WS4.4 clause (f)): this machine
     *  routes its pool-scope per-peer fan-out through the shared PoolPollCache.
     *  Advertised only when the dark ws44PoolCache flag resolved on; ABSENT/false
     *  → the surfaces fan out per-route (today's behavior). */
    ws44PoolCache?: boolean;
    /** Proposed stable owner for the undated-action cooldown ledger. This is
     *  NOT authority by itself: the controller engages only when every registered
     *  pool member's latest authenticated heartbeat advertises the same machine id. `null`
     *  means deliberately unconfigured and therefore fail-closed. */
    undatedActionStateOwnerMachineId?: string | null;
    /** WS2 replicated-store foundation (§10.2 capability advert). Per-store
     *  receive capability: `stateSyncReceive[store] === true` means this machine
     *  can durably RECEIVE + apply that store's replicated journal kind. ABSENT
     *  (older peer, or the store dark here) = non-participant for that store (the
     *  conservative side — a sender NEVER forwards a store's kind to a peer that
     *  does not advertise it, since the journal applier silently drops an unknown
     *  kind: the NAMED data-loss skew mode this advert prevents). Keyed by the
     *  same `store` key the stateSync config + registry use, so a store added
     *  later needs no change here. Self-reported from machinery presence in the
     *  capacity heartbeat (the ws11DeliverReceive/ws44PoolLinks pattern). */
    stateSyncReceive?: Record<string, boolean>;
  };
  /** Compact guard-posture summary self-reported in the capacity heartbeat
   *  (GUARD-POSTURE-ENDPOINT-SPEC §2.3). Bound to the AUTHENTICATED sender at
   *  ingestion (a body-claimed machineId can never overwrite another machine's
   *  row); displayed age derives from `guardPostureReceivedAt` (receiver-side
   *  clock), never the block's own `generatedAt`. Absent = the machine has
   *  never reported posture ("guards: unknown", never "0 on / 0 off"). */
  guardPosture?: GuardPostureSummary;
  /** RECEIVER-side receipt time (ISO) of the posture block — survives local
   *  restarts via the durable last-known store, so a dark peer renders with
   *  its honest age. */
  guardPostureReceivedAt?: string;
  /** Machine-coherence advert (machine-coherence-guard §3.2): running version,
   *  protocol version, manifest hash, the guard's own posture, and the
   *  manifest-resolved effective flag values. Emission is UNCONDITIONAL (M3 —
   *  ships live with the code; only the evaluator/alarm are dev-gated); absent
   *  = the peer predates the guard (classified `unknown` → version-class after
   *  grace). Receive side is CLAMPED (M4) — a rejected advert is replaced by
   *  `coherenceAdvertRejected`, never carried forward as current posture. */
  coherenceAdvert?: import('./machineCoherenceAdvert.js').CoherenceAdvert;
  /** RECEIVER-side receipt time (ISO) of the LAST beat that actually CARRIED a
   *  coherenceAdvert (M5): carry-forward must never impersonate freshness — the
   *  evaluator degrades an advert older than `advertStaleMs` to `advert-stale`
   *  even while liveness (`routerReceivedAt`) stays fresh via git beats. */
  coherenceAdvertReceivedAt?: string;
  /** Clamp-rejection marker (M4): set when the peer's LAST advert failed the
   *  receive clamp. REPLACES the stored advert for evaluation purposes
   *  (rejected ≠ absent — surfaced as `advert-rejected`, a LOUD named
   *  condition, never silence); cleared by the next clean advert. */
  coherenceAdvertRejected?: { atMs: number; reason: string };
}

/** The compact posture block that rides the capacity heartbeat
 *  (GUARD-POSTURE-ENDPOINT-SPEC §2.3). Counts plus bounded per-key detail for
 *  the read surfaces that must not collapse an absent class into all-clear. */
export interface GuardPostureSummary {
  onConfirmed: number;
  onUnverified: number;
  onStale: number;
  /** Optional for wire back-compat: absent means the peer cannot report this class. */
  onBlind?: number;
  onDryRun: number;
  offDeviant: number;
  offDeviantKeys: string[];
  offRuntimeDivergent: number;
  offRuntimeDivergentKeys: string[];
  divergedPendingRestart: number;
  errored: number;
  missing: number;
  /** G3 (g3-dark-but-load-bearing-guards §2.6): load-bearing key-lists riding the
   *  heartbeat so a peer gap is visible fleet-wide. Optional for wire back-compat —
   *  an un-upgraded peer omits them and the probe Array.isArray-guards the read. */
  loadBearingGapKeys?: string[];
  /** Full count plus at most 16 deterministic keys. Read-surface context only:
   *  probes and pool notifications deliberately ignore these fields because
   *  the underlying missing/errored/stale/divergent classes already alarm. */
  loadBearingUninspectable?: number;
  loadBearingUninspectableKeys?: string[];
  loadBearingSoakingKeys?: string[];
  loadBearingAcceptedKeys?: string[];
  generatedAt: string;
}

/**
 * multi-machine-lease-self-heal config (one consolidated namespace under
 * `multiMachine.leaseSelfHeal`). F1 ships ENABLED (safe self-heal); F2/F3 ship
 * DARK; F4 is opt-in (preferredAwakeMachineId null = off). All numeric factors
 * are range-validated at startup. Spec: docs/specs/multi-machine-lease-self-heal.md.
 */
export interface LeaseSelfHealConfig {
  /** F1 — bounded-await + monotonic tick watchdog. Ships enabled. */
  tickWatchdog?: {
    /** Default true. Read live each watchdog fire (disable takes effect without restart). */
    enabled?: boolean;
    /** Stall threshold = HEARTBEAT_CHECK_INTERVAL_MS × this. Default 5 (10 min). Min 2. */
    staleFactorMissedTicks?: number;
    /** Per-tick-network-call timeout (F1a). Default 20000. Min 1000. */
    awaitTimeoutMs?: number;
    /** Self-disarm + Attention above this re-arm count in a rolling hour. Default 6. Min 2. */
    maxReArmsPerHour?: number;
  };
  /** F2 — take over a non-renewing holder (locally-clocked monotonic signal). DARK. */
  staleHolderTakeover?: {
    enabled?: boolean;
    /** Non-renewal threshold = ttlMs × this (observer monotonic). Default 6. Min 1. */
    nonRenewalMissedObservations?: number;
  };
  /** F3 — a silent standby relinquishes a held lease (level-triggered). DARK. */
  silentStandbyRelinquish?: { enabled?: boolean };
  /**
   * B3 (multimachine-lease-poll-robustness) — a dedicated renew timer sized
   * SHORTER than the lease TTL so the holder renews (same epoch) before the lease
   * lapses, instead of re-acquiring at epoch+1 every heartbeat tick (the
   * epoch-climb root: default TTL 60s < tick 120s). OMIT `enabled` so it resolves
   * via the developmentAgent gate (live-on-dev / dark-on-fleet). Pure timing —
   * never relaxes the monotonic self-fence; only prevents a needless epoch bump.
   */
  resilientRenew?: { enabled?: boolean };
  /**
   * B4 (multimachine-lease-poll-robustness, Decision 10) — derive lease peer
   * liveness (presumedDeadHolders / allPeersPresumedGone) from the SKEW-IMMUNE
   * router-observed clock (MachinePoolRegistry routerReceivedAt) instead of the
   * peer's skew-contaminated `lastSeen`. Closes the flap's root trigger: under
   * clock skew, lastSeen makes a slow peer look dead (false failover) / a fast
   * peer look alive (delayed failover). OMIT `enabled` ⇒ developmentAgent gate.
   * Conservative + falls back to lastSeen when the peer isn't yet observed.
   */
  skewImmuneLiveness?: { enabled?: boolean };
  /**
   * multi-transport-mesh-comms Layer 3 — the preferred stationary captain holds
   * its lease (same epoch, no re-acquire) instead of self-suspending ONLY when
   * its peer is presumed-gone by liveness-silence (`presumedDeadHolders()`),
   * F4-agreed preferred, and no higher epoch is observed. The monotonic
   * self-fence stays armed otherwise. DARK + opt-in; no-op when no preferred
   * machine is set. Spec: docs/specs/multi-transport-mesh-comms.md.
   */
  /**
   * `requireLastingLink`, `pairRole` and `pairedWith` are written only at a first pairing. Until a machine has
   * proved a connection to its peer that survives a restart, the inviter serves as it always did
   * and the joiner never takes the lease (session-pool-takeover-at-pairing).
   */
  soloCaptainHold?: { enabled?: boolean; requireLastingLink?: boolean; pairRole?: 'inviter' | 'joiner'; pairedWith?: string };
  /**
   * U4.4 (docs/specs/u4-4-lease-handback.md) — the reconciler for the F4
   * preference: after a failover, the serving lease is handed BACK to the
   * preferred captain once continuously healthy for `healthWindowMs`, at a
   * clean boundary, claim-before-release via a signed single-use consent
   * token. ACTION-BEARING lease authority: ships HARD-DARK (`enabled:false` +
   * `dryRun:true`, DARK_GATE_EXCLUSIONS) like its F2/F3/L3 siblings;
   * `dryRun:false` additionally REQUIRES pollFollowsLease live (validated at
   * boot — a lease/ingress split is refused loudly).
   */
  preferredCaptainHandback?: {
    enabled?: boolean;
    /** Default true — logs would-hand-back without minting/sending offers. */
    dryRun?: boolean;
    /** Continuous preferred-captain health required to arm. Default 600000 (10m). */
    healthWindowMs?: number;
    /** Continuous deferral before ONE notice + boundary relaxation. Default 7200000 (2h). */
    deferralCeilingMs?: number;
    /** Operator-flip latch TTL (written BY the flip action). Default 86400000 (24h). */
    operatorLatchMs?: number;
    /** Episode cap (offers + hand-backs) per rolling windowMs. Default 2. */
    maxPerWindow?: number;
    /** Episode-cap rolling window. Default 21600000 (6h). */
    windowMs?: number;
  };
  /**
   * F4 — preferred-awake machine (opt-in). null = off (today's behavior). When
   * set, the named (SAS-verified) machine wins ties ONLY while healthy, applied
   * only on cross-machine agreement; disagreement falls back to lower-machineId.
   */
  preferredAwakeMachineId?: string | null;
  /**
   * Lease-participation mode, decoupled from telegramPolling (M3). null ⇒ derived
   * (telegramPolling===false ⇒ 'observe-only', else 'active'). Migration seeds the
   * concrete resolved value so the overload derivation is retired for migrated agents.
   */
  leaseRole?: 'active' | 'observe-only' | 'deferential' | null;
  /**
   * Shared epoch-churn (F2) + preferred-flapping (F4) detector. B2
   * (multimachine-lease-poll-robustness, Decision 8) wires the consumer (the
   * ChurnBreaker): on >maxFlipsPerWindow role flips it latches deterministically
   * to the preferred-awake role. OMIT `enabled` ⇒ developmentAgent gate;
   * `dryRun` (default true) observes/logs the would-latch without applying it.
   */
  churnDetector?: {
    /** OMIT ⇒ developmentAgent gate (live-on-dev / dark-on-fleet). */
    enabled?: boolean;
    /** When true (default), record + log the latch verdict WITHOUT applying the role. */
    dryRun?: boolean;
    /** Default 4. Min 2. */
    maxFlipsPerWindow?: number;
    /** Default 600000 (10 min). Min 60000. */
    windowMs?: number;
    /** Latches per trailing hour that EXHAUST the breaker (then no auto-reset). Default 3. */
    maxLatchesPerHour?: number;
  };
}

/**
 * multi-transport-mesh-comms config (FLAT knobs under multiMachine.meshTransport).
 * Spec: docs/specs/multi-transport-mesh-comms.md §Frontloaded Decisions.
 */
export interface MeshTransportConfig {
  /** Master switch for Layers 0-2 + the 0.0.0.0 server bind. Default true; single-machine no-op. */
  enabled?: boolean;
  /** Hedge delay before firing the remaining ropes in parallel (Decision 3). Default 1500ms. Min 0. */
  hedgeDelayMs?: number;
  /** Endpoint priorities (lower = preferred, Decision 2). Defaults 10/20/30. Distinct positive ints. */
  priorityTailscale?: number;
  priorityLan?: number;
  priorityCloudflare?: number;
  /** Advertise/consume the Tailscale rope (Decision 16). Default true. */
  tailscaleEnabled?: boolean;
  /** Dial a peer's LAN endpoint only when same-subnet (Decision 8). Default true. */
  lanSubnetGate?: boolean;
  /** Consecutive-failure count before a rope is deprioritized (Decision 5). Default 3. Min 1. */
  unhealthyAfterFailures?: number;
  /** Evict an endpoint absent from the latest advertised set after this (Decision 4). Default 3600000. */
  endpointEvictionMs?: number;
  /** Exponential-backoff cap for probing a deprioritized rope (Decision 5). Default 300000. */
  maxProbeBackoffMs?: number;
  /** Bind host override (Decision 17). Default: '0.0.0.0' when enabled else '127.0.0.1'. */
  bindHost?: string;

  // ── U4.3 — traffic-independent rope-health recovery probe (flat knobs,
  //    docs/specs/u4-3-breaker-recovery-probe.md §5). ──
  /**
   * Recovery-probe master switch. DELIBERATELY OMITTED from ConfigDefaults so the
   * developmentAgent gate resolves it (live-on-dev in dry-run day one, dark on
   * the fleet) — see DEV_GATED_FEATURES `ropeRecoveryProbe`.
   */
  recoveryProbeEnabled?: boolean;
  /** Dry-run SENDS real probes (harmless typed-refusal contract) and logs
   *  would-close verdicts but never mutates the HealthRecord. Default true. */
  recoveryProbeDryRun?: boolean;
  /** P19 floor cadence for a permanently-dead / slow-but-alive rope. Default 900000 (15 min). */
  recoveryProbeFloorMs?: number;
  /** Consecutive probe failures before the exhaustion transition + escalate-once. Default 20. */
  recoveryProbeExhaustAttempts?: number;
  /** A probe-close→re-death inside this window counts as a probe failure for backoff. Default 600000. */
  recoveryProbeReopenEpisodeWindowMs?: number;
  /** Mid-recovery episode cadence (never the resolver's trivially-true ~5s). Default 45000. */
  recoveryProbeMidIntervalMs?: number;
  /** Consecutive successful probes WITHOUT lastKnownGood reclaim before floor cadence. Default 20. */
  recoveryProbeMaxUnreclaimedSuccesses?: number;
}

export interface MultiMachineConfig {
  /** N73 rollout: endpoint is always available; enable send-time generation
   * binding only after the receiving pool supports it. Absent/false is off. */
  messageSessionGeneration?: { enabled?: boolean };
  /** Storage prerequisite only; never enables the Conversations read/UI increment. */
  conversationGraph?: {
    /** Release switches: leave absent/off until increment-A acceptance. Storage
     * enablement alone does not expose even an opt-in read API. */
    readEnabled?: boolean;
    correctionsEnabled?: boolean;
    /** work-front-doors §3.1: import Chief of Staff tree placements into the graph (import tier). Absent = live on a
     *  development agent, off on the fleet; even when on it waits until every graph member runs a build that
     *  verifies import receipts. */
    cosTreeImport?: boolean;
    /** Machine ids to sign when the graph is first created. Absent means every paired machine. Has no effect afterwards. */
    genesisMembers?: string[];
    /** True lets the shared record rest on this machine while it holds none of it: nothing opens it, no machine is asked
     *  for it, and Conversations answers from the project list. Absent or false: as always. Read at start. */
    sharedRecordRests?: boolean;
    storage?: { enabled: boolean; /** Resource budget only; per-record/proof wire caps remain fixed. Default 32 MiB. */ stagingDiskQuotaBytes?: number };
    agentId?: string;
    membership?: import('./GraphMembershipTypes.js').GraphMembershipEpoch;
    ownerPublicKey?: string;
    /** SecretStore key names, never bearer values in project configuration. */
    peerBearerSecret?: string;
    witness?: { baseUrl: string; witnessId: string; publicKey: string; failureDomain: string; bearerSecret?: string; historicalPublicKeys?: Record<string,string> };
  };
  /** Whether multi-machine is enabled */
  enabled: boolean;
  /** Private, approved user-job transfer. Dark until paired-machine proof. */
  jobDefinitionSync?: { enabled?: boolean; dryRun?: boolean };
  /** Whether to auto-promote standby when awake goes silent */
  autoFailover: boolean;
  /** Minutes of silence before auto-failover (default: 15) */
  failoverTimeoutMinutes: number;
  /** Live rollback switches for the lease-flap incident fix. Absent means on. */
  leaseFlapFix?: {
    liveness?: boolean;
    mediumCheck?: boolean;
    unconfirmedWriteAlert?: boolean;
  };
  /** Whether to require human confirmation before auto-failover */
  autoFailoverConfirm: boolean;
  /** Independent server-down recovery; requires owner enrollment before any host mutation. */
  serverDownRecovery?: { enabled?: boolean };
  /** Restricted mutual SSH-subsystem proof. Enabled is dev-gated; dryRun ships first. */
  mutualSsh?: {
    enabled?: boolean;
    dryRun?: boolean;
    requiredForEmployeeRole?: boolean;
    freshnessMs?: number;
    cadenceMs?: number;
    probeDeadlineMs?: number;
    concurrency?: number;
    /** Machine ids SSH may connect, both ends included, the same list on each. No list means none. */
    machineIds?: string[];
  };
  /** Standing peer execution via this agent account's authorized_keys. Dev-gated and dry-run-first. */
  peerExecution?: {
    enabled?: boolean;
    dryRun?: boolean;
    requiredForReadiness?: boolean;
    port?: number;
  };
  /** Cryptographically-bound signing-key recovery. Dev-gated and dry-run first. */
  identityReannounce?: {
    enabled?: boolean;
    dryRun?: boolean;
    /** Agent-wide recovery-route credential, minted once and conveyed only by
     * the code-authenticated pairing response. Distinct from each machine's
     * ordinary local API token. */
    sharedBearerToken?: string;
  };
  /** Local-first direct endpoint observation. Dev-gated and dry-run first. */
  observedEndpoints?: {
    enabled?: boolean;
    dryRun?: boolean;
    /** Optional operator-known stable address for a machine whose network
     * namespace cannot see its externally reachable Tailscale/LAN address. */
    advertisedAddress?: string;
    corroborationObservations?: number;
    corroborationWindowMinutes?: number;
    ttlDays?: number;
    rotationQuarantineHours?: number;
  };
  /** Keychain-only recovery private-key escrow. Dev-gated and dry-run first. */
  recoveryKeyEscrow?: { enabled?: boolean; dryRun?: boolean };
  /**
   * Coordination mode (Gap 1 — Active/Active support).
   * - 'primary-standby': One awake, others standby with failover (default)
   * - 'independent': Both machines active with separate Telegram groups
   */
  coordinationMode?: CoordinationMode;

  // ── Cross-Machine Seamlessness (spec v1 §9 Tunability) ────────────
  // All optional with sane defaults; renamed to avoid collision with the
  // 30-min MachineHeartbeat and 60s Threadline ConnectionManager intervals.
  /** How often the lease holder refreshes its liveness/lease over the tunnel. Default 30s. */
  ingressHeartbeatMs?: number;
  /** Debounce window for committing DURABLE registry changes to git. Default 10s. */
  registrySyncDebounceMs?: number;
  /**
   * Standby git-pull cadence. Default auto = failoverThresholdMs/4, validated
   * against the < failoverThresholdMs/3 AND < leaseTtlMs invariants on startup.
   */
  standbyPullIntervalMs?: number;
  /**
   * Cross-Machine Coherence — active lease-PULL cadence over the low-latency
   * tunnel (POST /api/lease/pull). A standby asks each peer for its current
   * lease at this constant interval REGARDLESS of holder liveness, so a quiet
   * or one-way (NAT) network can't blind it to a takeover or a same-epoch
   * split-brain. Distinct from standbyPullIntervalMs (the durable git pull).
   * Default 5000ms. Jittered ±20% to de-synchronize peers.
   */
  leasePullIntervalMs?: number;
  /** Lease expiry; bounds worst-case transfer overlap. Default 180s, at most half of failoverTimeoutMinutes, at least 2 × ingressHeartbeatMs. */
  leaseTtlMs?: number;
  /** Live-tail transport: 'tunnel' (low-latency) | 'git' (durable-only, cheaper N>3). Default 'tunnel'. */
  liveTailTransport?: 'tunnel' | 'git';
  /** RPO: max staleness of the standby's persisted live tail. Default 5s. */
  liveTailMaxStalenessMs?: number;
  /** How often the holder pushes a tail flush. Invariant: ≤ liveTailMaxStalenessMs. */
  liveTailPushRateMs?: number;
  /** How long the standby holds an out-of-order flush before declaring the gap unfillable. Default = leaseTtlMs if set, else 2 × ingressHeartbeatMs. */
  liveTailOutOfOrderTimeoutMs?: number;
  /** Memory/bandwidth cap per topic; drop-oldest on overflow. Default 256KB. */
  liveTailMaxBytesPerTopic?: number;
  /** Max wait for a verified "caught up" ack before aborting graceful handoff. Default 5s. */
  handoffAckTimeoutMs?: number;
  /** Anti-oscillation floor (protects CONTINUATION LLM cost). Default 60s. */
  minHandoffIntervalMs?: number;
  /** After this, stop re-escalating an unresolved partition until the user acts. Default 5min. */
  splitBrainEscalationCooldownMs?: number;
  /** 'near-instant' (continuous tail buffer) | 'relaxed' (catch-up pull at handoff). Default 'near-instant'. */
  handoffBar?: 'near-instant' | 'relaxed';
  /** A message-ledger entry left 'processing' past this is re-runnable by the new holder. Default 5min. */
  maxProcessingMs?: number;
  /**
   * Exactly-once ingress gate (spec §8 G3a). DEFAULT false — when true, inbound
   * Telegram forwards are deduped via the MessageProcessingLedger and replies
   * commit reply_committed. Ships dark; flip ON only after live test-as-self.
   */
  exactlyOnceIngress?: boolean;
  /**
   * Mesh protocol version override. Normally left unset (the build constant
   * SEAMLESSNESS_PROTOCOL_VERSION applies); present so migrations/tests can pin it.
   */
  protocolVersion?: number;
  /**
   * Multi-Machine Session Pool (spec docs/specs/MULTI-MACHINE-SESSION-POOL-SPEC.md).
   * Active-active per-session placement + transfer on top of the router lease.
   * Ships DARK: the entire layer is inert unless `enabled` is true AND the
   * graduated `stage` has been advanced past 'dark' (the stage is written ONLY
   * by StageAdvancer — Track H — gated on a green E2E result). Independent of
   * the single-awake seamlessness model above; a 1-machine agent is a no-op.
   */
  sessionPool?: SessionPoolConfig;
  /**
   * Standby-Write Reconciliation + Typed Refusal
   * (docs/specs/standby-write-reconciliation.md §7): ownership-scoped write
   * admission replacing the blanket lease-boolean standby guard. Dev-gated
   * dark (`enabled` OMITTED from defaults → resolveDevAgentGate) and dry-run
   * FIRST: while `dryRun` is true the layer only evaluates + logs
   * would-verdicts and the LEGACY blanket guard keeps enforcing (§9.6).
   * Refusal authority additionally requires the wave-2 write-surface
   * inventory latch (WRITE_SURFACE_INVENTORY_COMPLETE, §9.14).
   */
  writeAdmission?: WriteAdmissionConfig;
  /**
   * Cross-machine secret-sync (spec Phase 4): a secret given to the agent on one
   * machine becomes usable on its other machines automatically (encrypted to the
   * recipient machine's X25519 key, never on disk in plaintext, only ever pushed
   * to registered peers). Ships DARK; on the dev agent it defaults on via the
   * `developmentAgent` gate. Backs GET /secrets/sync-status + POST /secrets/sync-now.
   *
   * A manual missingOnly request may fill peer gaps even in receive-only mode. Rotation (boot +
   * POST /secrets/sync-now) is gated SEPARATELY on `pushEnabled` (default false), so a
   * machine with a stale/divergent store cannot auto-push and clobber peers' good secrets.
   * Set `pushEnabled: true` only on the machine whose secret store is authoritative.
   */
  secretSync?: { enabled?: boolean; pushEnabled?: boolean };
  /**
   * Whether THIS machine's lifeline owns the Telegram long-poll. Telegram allows
   * exactly one getUpdates poller per bot token, so a second machine that also
   * polls causes a permanent 409-conflict war and nondeterministic message
   * delivery (the 2026-05-29 duplicate-poller incident). A standby machine MUST
   * set this false so it runs the full server + joins the session pool WITHOUT
   * polling Telegram — only the awake/primary machine polls.
   *
   * DEFAULT (undefined) = poll, so every existing single-machine agent is
   * unchanged. Only a machine that explicitly sets `false` suppresses its poll.
   * This is a per-machine LOCAL flag (read from this machine's own config); it
   * does not require any shared/git-synced coordination, so a credential-less
   * standby can honor it. Consumed by TelegramLifeline.start().
   */
  telegramPolling?: boolean;
  /**
   * B1 (multimachine-lease-poll-robustness, Decisions 4-7) — tie Telegram
   * poll-ownership to the fenced lease at runtime (the server writes a poll-intent
   * file; the lifeline reconciles). OMIT `enabled` ⇒ developmentAgent gate;
   * `dryRun` (default true) logs the would-action without changing ingress (the
   * live flip is gated on the Phase-4 two-host proof + B2/B5 live).
   */
  pollFollowsLease?: { enabled?: boolean; dryRun?: boolean };
  /**
   * lease-lapse-deferred-role-restart — after a pure self-lapse with no other holder, defer the role
   * restart within a bounded paused-time budget. Dev-gated: omitted means live on a development
   * agent and dark on the fleet; an explicit false restores the shipped path byte for byte. Read at
   * every deferral decision and re-check.
   */
  deferRoleRestartOnSelfLapse?: boolean;
  /** Paused-time budget per lapse episode, ms (default 300000, clamped to [240000, 900000]); read at boot. */
  deferredRoleRestartGraceMs?: number;
  /**
   * B1 — explicit operator poll override (LOCAL config floor above the lease
   * intent). 'force-mute' = never poll (Phase-0 telegramPolling:false also maps
   * here); 'force-poll' = always poll. Absent = follow the lease.
   */
  pollOverride?: 'force-poll' | 'force-mute';
  /**
   * multi-machine-lease-self-heal — F1 lease-tick self-heal (ENABLED: bounded
   * await + monotonic watchdog), F2 stale-holder takeover (DARK), F3 silent-
   * standby relinquish (DARK), F4 preferred-awake (opt-in). All under one
   * namespace. See docs/specs/multi-machine-lease-self-heal.md.
   */
  leaseSelfHeal?: LeaseSelfHealConfig;
  /**
   * takeover-ready-pool (docs/specs/takeover-ready-pool.md) — losing any machine never
   * silences a multi-machine agent. `enabled: false` turns every part off (the rollback);
   * each part rides the development-agent gate (live on a development agent, dark on the
   * fleet) unless set explicitly.
   */
  takeoverReadyPool?: {
    enabled?: boolean;
    /**
     * stall-wake-lease-reconfirm (fb-fdb55c1c-a79): after a gap in this machine's awake clock
     * (a long main-thread stall or a sleep, above 30% of the lease TTL by default), a claim on a
     * lapsed-looking lease waits for evidence gathered after the gap: a full TTL awake with a pull
     * round started after the gap and completed, or the ten-TTL chain cap. Dark: only an explicit
     * `enabled: true` turns it on; `takeoverReadyPool.enabled: false` turns it off.
     */
    stallReconfirm?: {
      enabled?: boolean;
      /** Running time lost within one TTL that opens an episode, in ms (clamped to 1000..TTL/2). Default 30% of the lease TTL, floor 5 s. */
      stallGapMs?: number;
    };
    /**
     * takeover-witness: this machine takes over another machine's lapsed lead only when another
     * machine has answered for two minutes and names no live leader, or when nobody answers and Telegram has held
     * unfetched messages for five minutes. Off: only an explicit `enabled: true` turns it on.
     */
    takeoverWitness?: { enabled?: boolean };
    /**
     * R1 boot claim safety (fb-2bf6ccd0-705): a restarted machine never claims from its own
     * lapsed lease before asking its peers, never claims while the named preferred machine
     * answers, and claims only after the preferred machine (every known peer when none is
     * named) has been silent on `silentProbes` probes spanning `silentSpanMs`.
     */
    bootClaimSafety?: {
      enabled?: boolean;
      /** Default 3. */
      silentProbes?: number;
      /** Default 45000. */
      silentSpanMs?: number;
    };
    /**
     * survivor-report: a machine that does not read Telegram tells the person once when the leading
     * machine has been silent for five minutes, and once when somebody leads again. Off: only an
     * explicit `enabled: true` turns it on.
     */
    survivorReport?: { enabled?: boolean };
    /**
     * planned-restart-keeps-lead (fb-135e3043-add): while a restart of this server is pending, a
     * holder's renewals carry a bounded window as their expiry and are persisted, so the lead
     * survives its own boot; at boot a window lease is held only after a peer confirms. Rides the
     * development-agent gate; `takeoverReadyPool.enabled: false` is the rollback.
     */
    plannedRestartLeaseContinuity?: {
      enabled?: boolean;
      /** Require a fresh authenticated holder confirmation before a planned supervised restart. Off by default. */
      admissionEnabled?: boolean;
      /** Replaces the measured base of the window (still under the peer-enforced caps). */
      windowMs?: number;
    };
  };
  /**
   * multi-transport-mesh-comms — multi-rope mesh transport (Tailscale/LAN/
   * Cloudflare failover). Ships ENABLED (Layers 0-2 are strictly additive); a
   * single-machine agent is a no-op. FLAT knobs to dodge the one-level-deep
   * applyDefaults merge hazard. Spec: docs/specs/multi-transport-mesh-comms.md.
   */
  meshTransport?: MeshTransportConfig;
  /**
   * Coherence Journal (COHERENCE-JOURNAL-SPEC §3.7) — per-machine append-only
   * event streams (topic-placement / session-lifecycle / autonomous-run) +
   * first-hop peer replication. DARK-SHIP: `enabled` deliberately resolves
   * `enabled ?? !!developmentAgent` at runtime (omit it in defaults — live on
   * the dev agent, dark on the fleet). Single-machine agents: writer on,
   * replication a clean no-op.
   */
  coherenceJournal?: CoherenceJournalUserConfig;
  /**
   * Ownership Follows Live Work (docs/specs/ownership-follows-live-work.md) — the
   * defense-in-depth correction that makes the SessionOwnership RECORD track where
   * the live work actually is: a session that COMPLETES releases (Part A), an
   * autonomous session that SPAWNS claims (Part B), and a non-router recovery path
   * gates on per-topic ownership before re-running (Part D). DELIBERATELY OMITTED
   * from ConfigDefaults so resolveDevAgentGate decides at runtime (LIVE on a dev
   * agent / DARK on the fleet) — a literal `false` would force-dark the dev agent.
   * OFF (or single-machine, `_meshSelfId` null) = byte-identical legacy behavior:
   * no release-on-complete, no claim-on-spawn, recovery runs its existing logic.
   * Every new ownership write is the existing fenced-epoch CAS, best-effort, never
   * forced; Part D's `ownerOf` read is a SIGNAL (forward-vs-rerun), never a new
   * authority. Registered in DEV_GATED_FEATURES (not DARK_GATE_EXCLUSIONS).
   */
  ownershipFollowsLiveWork?: boolean;
  /**
   * Replicated-store foundation (multi-machine-replicated-store-foundation.md
   * §10). The substrate that lets independent stores (preferences, relationships,
   * learnings, …) replicate via flag-gated, flag-coherence-gated journal-kind
   * emission. Ships DARK per store: each `stateSync.<store>.enabled` defaults
   * false, so the default preserves today's behavior exactly (no replicated
   * kinds emitted). The per-store flags ARE the foundation's on-switch, store by
   * store — there is no foundation-level master enable. The foundation-level
   * knobs (the journal budget, the HLC drift ceiling, the snapshot-cache bounds)
   * are validated at startup by validateStateSyncInvariants() — a bad value is
   * REJECTED, not silently coerced. A single-machine install is a strict no-op
   * (emission is gated on a peer advertising the matching capability).
   */
  stateSync?: StateSyncConfig;
  /**
   * Cross-Machine Seamlessness graduated-rollout flags (MULTI-MACHINE-
   * SEAMLESSNESS-SPEC). Each workstream's dark flag lives here. All optional;
   * ABSENT = today's behavior preserved exactly. Resolved through the
   * developmentAgent gate (dark on the fleet, live on the dev agent) at the
   * wiring callsite, NOT here, so a single source of truth for the rollout posture.
   */
  seamlessness?: {
    /** WS3 one-voice speaker election (default false → unconditional speak). */
    ws3OneVoice?: boolean;
    /** WS3 dwell window (ms) before the election re-evaluates. Default 60000. */
    ws3DwellMs?: number;
    /** WS1.3 ownership reconcile (bounded pin/owner convergence). Dev-gated
     *  (resolveDevAgentGate) — OMITTED default. Post-U4.1 an explicit `false`
     *  is the operator's DURABLE rollback lever (survives migration). */
    ws13Reconcile?: boolean;
    /** WS1.3 dry-run (logs intended CAS actions without performing them). Default true. */
    ws13DryRun?: boolean;
    /** WS1.3 reconcile tick cadence (ms). Default 30000 (floor 5000). */
    ws13TickMs?: number;
    /** WS1.3 pin replication (the topic-pin-record advisory stream + fold read).
     *  Dev-gated (resolveDevAgentGate) — OMITTED default. */
    ws13PinReplicate?: boolean;
    /** U4.1 §2.G: pin-stability debounce (ms) before the owner acts on a pin —
     *  exposes the reconciler's existing debounceMs dep. Default 30000. */
    ws13DebounceMs?: number;
    /** U4.1 §2.G: transfer deadline (ms) before the owner aborts a transfer
     *  toward an unreachable target (N4 abort). Default 120000. */
    ws13TransferDeadlineMs?: number;
    /** U4.1 §2.G: sustained-online hysteresis (ms) gating pin fulfilment AND
     *  Case-A initiation toward a returning machine. Default 120000 (4 ticks). */
    ws13SustainedOnlineMs?: number;
    /** U4.1 §2.G: pending-pin age bound (ms) → the ONE deduped fulfil-or-unpin
     *  attention item (`u41:pin-pending-aged`). Default 86400000 (24h). */
    ws13PendingPinMaxAgeMs?: number;
    /** U4.1 §2.G: bounded move-initiations per reconciler tick — a lease flap
     *  can never trigger a transfer storm. Default 2. */
    ws13MaxMovesPerTick?: number;
    /** U4.1 §2.G: divergence window (ms) of persistent desired≠actual before
     *  `pinState: diverged` + its attention item. Default 600000 (10min). */
    ws13DivergedWindowMs?: number;
    /** U4.1 §2.G (R-r3-3): fold byte-guard — on breach the pin fold truncates
     *  NEWEST-FIRST and raises `u41:pin-fold-truncated` (never silent).
     *  Default 67108864 (64MB). */
    ws13FoldMaxBytes?: number;
    /**
     * WS4.4 "links that survive machine boundaries" (§WS4.4 / F6). When on, the
     * tunnel-fronting machine resolves the actual HOLDER of a `/view/:id` it does
     * NOT hold and proxies the request to it, carrying a short-lived, audience-
     * bound, single-use, mesh-signed USER-AUTH assertion — never the raw PIN /
     * view token. The holder makes the authorization decision (dumb relay at the
     * edge). DEFAULT (undefined/false) = local-only `/view`, no proxy — today's
     * exact behavior. Resolved via resolveDevAgentGate(): dark on the fleet, live
     * on the dev agent. Single-machine = strict no-op. DELIBERATELY OMITTED from
     * config defaults (the gate decides) — a literal `false` would force-dark dev.
     */
    ws44PoolLinks?: boolean;
    /**
     * WS4.3 role-guard-at-spawn (§WS4.3 / F8, F21; CMT-1416). When on, the
     * scheduler refuses to spawn a STATE-WRITING job (JobDefinition.writesState)
     * on a machine that does NOT hold the lease — the spawn-boundary TOCTOU
     * re-check that closes the window where a machine awake at boot demotes to a
     * read-only standby mid-run while its cron tasks keep firing. DEFAULT
     * (undefined/false) = strict no-op (byte-for-byte today's behavior). The
     * writable owner's own scheduler runs the job; a refusal raises ONE deduped
     * attention item. Single-machine agents always hold the lease → never fires.
     */
    ws43RoleGuard?: boolean;
    /**
     * WS4.3 journal-lease cutover (§WS4.3, "Cutover discipline"). When on AND
     * the pool is flag-coherent (every online peer advertises ws43JournalLease),
     * job claims upgrade from the best-effort AgentBus broadcast to a durable,
     * epoch-fenced lease over the replicated journal. The cutover gate
     * (JobLeaseCutoverGate) guarantees the two mechanisms are NEVER both live for
     * a job set (the named migration hazard). DEFAULT (undefined/false) = strict
     * no-op (legacy bus path). A mixed/older pool, or single-machine, also stays
     * on the bus — degrade conservatively.
     */
    ws43JournalLease?: boolean;
    /**
     * WS4.3 journal-lease DRY-RUN (the WS-wide "log intended claims" posture).
     * When coherent-but-dry-run, the intended journal claim is LOGGED but the
     * legacy bus path still runs. DEFAULT (undefined→true via ConfigDefaults) =
     * dry-run, the first rung of the rollout ladder.
     */
    ws43JournalLeaseDryRun?: boolean;
    /**
     * WS4.4 (f) load-shed: when the fronting machine is over this 1-min
     * load-per-core threshold, holder-resolution serves the last-cached
     * resolution with an explicit staleness tag instead of re-fanning-out
     * (load-shed, honestly labeled). Default 1.5 (mirrors the SessionReaper
     * cpuCriticalLoadPerCore default). Set 0 to disable load-shed (always fan out).
     */
    ws44LoadShedLoadPerCore?: number;
    /**
     * WS4.4 (f) global pool-cache unification (§WS4.4 clause (f); CMT-1416). When
     * on, every pool-scope surface (sessions/jobs/attention/guards/…) routes its
     * per-peer fan-out through ONE shared PoolPollCache so a dashboard polling
     * several tabs hits each peer ONCE per interval instead of once per surface
     * per client; over the load-shed threshold the cache serves last-cached
     * (stale-tagged) instead of re-fanning. Resolved via resolveDevAgentGate():
     * dark on the fleet, live on the dev agent. DELIBERATELY OMITTED from config
     * defaults (the gate decides) — a literal `false` would force-dark dev. When
     * off (or single-machine), surfaces keep their direct per-peer fetch
     * (byte-for-byte today's behavior).
     */
    ws44PoolCache?: boolean;
    /**
     * WS4.4 (f) shared poll interval (ms): within this window a (peer, route)
     * pair is served from the shared pool-cache without a network call. A
     * tunable, not a gate. Default 3000 (matches the per-route pool caches).
     */
    ws44PoolCacheTtlMs?: number;
  };
}

/**
 * Per-store stateSync flags (multi-machine-replicated-store-foundation §10.2).
 * Each replicated store carries its OWN on-switch + dry-run, so stores ship dark
 * INDEPENDENTLY. `enabled` (default false) is the §4 flag-gated-emission switch:
 * when false the store NEVER emits its kind (strict no-op). `dryRun` (default
 * true on first enable) logs intended merges/applies WITHOUT mutating store
 * state — the `dark → dryRun → live` rollout ladder (§10.1).
 */
export interface StoreStateSyncConfig {
  enabled?: boolean;
  dryRun?: boolean;
}

/**
 * The `multiMachine.stateSync` block (multi-machine-replicated-store-foundation
 * §10). FOUNDATION-LEVEL knobs (shared by every replicated store) are named
 * fields; PER-STORE flag blocks live as additional keys (e.g. `pref`,
 * `relationship`) and are typed via the index signature, so a store added later
 * (WS2.1+) needs no change to this interface. ALL optional — ABSENT preserves
 * today's behavior exactly. The foundation knobs are validated at startup by
 * validateStateSyncInvariants(); a per-store `enabled` is the dark-by-default
 * on-switch and is NOT range-validated.
 */
export interface StateSyncConfig {
  /** Aggregate journal byte budget across all replicated kinds (§10.2). Default 64 MiB. */
  aggregateJournalBudgetBytes?: number;
  /** The HLC bounded-drift ceiling (§3.4 / §10.2). Must be within [60s, 15min]. Default 5min. */
  maxDriftMs?: number;
  /** Snapshot-cache count ceiling (§8.2). Default 16. */
  maxCachedSnapshots?: number;
  /** Snapshot-cache byte ceiling (§8.2). Default 32 MiB. */
  maxCacheBytes?: number;
  /** Per-store on-switches (e.g. `pref`, `relationship`, …) — added by the store PRs. */
  [store: string]: StoreStateSyncConfig | number | undefined;
}

/**
 * Coherence Journal USER-config block (.instar/config.json — COHERENCE-JOURNAL-SPEC §3.7).
 * Distinct from CoherenceJournal.ts's constructor-options interface of a similar name.
 */
export interface CoherenceJournalUserConfig {
  /** Resolved `enabled ?? !!developmentAgent` at runtime (dark-ship pattern). */
  enabled?: boolean;
  /** Background flusher cadence for batched appends + fdatasync. Default 250ms. */
  flushIntervalMs?: number;
  /** Autonomous-run journal scanner cadence (§3.3). Default 60s. */
  scannerIntervalMs?: number;
  /**
   * Replication tunables. NOTE: replication SEND/drive requires the EXPLICIT
   * `enabled === true` (never the `?? developmentAgent` dark-ship gate) — and
   * the working-set feature below activates IFF this same gate is on
   * (WORKING-SET-HANDOFF-SPEC §3.7: the pull is meaningless without
   * replication's mesh path and must never out-activate it).
   */
  replication?: {
    enabled?: boolean;
    maxBatchBytes?: number;
    /** Explicit one-shot replicated-record journal compaction. Disabled by default;
     * when enabled it still defaults to dry-run until deliberately flipped. */
    compaction?: { run?: boolean; dryRun?: boolean };
  };
  /**
   * Working-Set Handoff tunables (WORKING-SET-HANDOFF-SPEC §3.7). All
   * optional; ConfigDefaults carries the shipped literal. Gated on
   * `replication.enabled === true` — there is no separate enable flag.
   */
  workingSet?: {
    maxFileBytes?: number;
    headlineFileBytes?: number;
    maxFiles?: number;
    maxTotalBytes?: number;
    pullMaxBatchBytes?: number;
    pullOnMove?: boolean;
    pendingPullTtlDays?: number;
    chunkRestartCap?: number;
    chunksPerTick?: number;
    serveConcurrency?: number;
    rearmConcurrency?: number;
    busyRetryCap?: number;
  };
  /**
   * Commitments Coherence tunables (COMMITMENTS-COHERENCE-SPEC §3.6). Gated
   * on `replication.enabled === true` — no separate enable flag.
   */
  commitments?: {
    syncPageBytes?: number;
    maxSyncPagesPerTick?: number;
    replicaStaleWarnMs?: number;
    pendingMutationTtlDays?: number;
    maxPendingOpsPerCommitment?: number;
    maxPendingOpsPerOwner?: number;
    opKeyTtlDays?: number;
  };
  /** WS2.1 preferences pool — independent page-sizing dials (MULTI-MACHINE-SEAMLESSNESS-SPEC §WS2.1). */
  preferences?: {
    syncPageBytes?: number;
    maxSyncPagesPerTick?: number;
    replicaStaleWarnMs?: number;
    maxReplicatedPreferences?: number;
  };
  /**
   * Per-kind retention. rotateKeep N>0 = rotate at maxFileBytes, keep N
   * archives, delete older; 0 = rotate at maxFileBytes but NEVER delete
   * (bounded files, history forever — the topic-placement setting).
   */
  retention?: Record<string, { maxFileBytes?: number; rotateKeep?: number }>;
}

/**
 * Multi-Machine Session Pool config block. All optional with safe dark defaults
 * (see ConfigDefaults `SHARED_DEFAULTS.multiMachine.sessionPool`). Tunables for
 * later layers (placement, transfer, registry, clock-skew) are added to this
 * interface by their tracks as they land.
 */
/**
 * Standby-Write Reconciliation config (docs/specs/standby-write-reconciliation.md §7).
 */
export interface WriteAdmissionConfig {
  /** OMITTED by default → resolveDevAgentGate: LIVE on a development agent,
   *  DARK on the fleet (house Maturation Path). */
  enabled?: boolean;
  /** Dry-run FIRST even on dev (FD-7 telemetry pattern). Default true. While
   *  true, the legacy blanket guard keeps enforcing; the new layer only logs
   *  would-verdicts (§9.6). */
  dryRun?: boolean;
  /** ≥N refusals of one (route/op, code) within the window ⇒ ONE deduped
   *  aggregate attention item (§6 — never per-event). Default 5. */
  refusalAggregateThreshold?: number;
}

export interface SessionPoolConfig {
  /** App conversations move between machines (docs/specs/app-conversations-in-the-pool.md). Unset: on for a development agent, off for the fleet (DEV_GATED_FEATURES). */
  appConversations?: { enabled?: boolean };
  /** Master switch. Default false — the entire session-pool layer is inert when false. */
  enabled?: boolean;
  /**
   * Promotion activation selector. `off` is the fleet default; `auto-climb`
   * drives one green-gated step per cadence; `operator` exposes only the manual
   * one-step route. The manual route also remains available in auto-climb mode.
   */
  promotionModel?: 'auto-climb' | 'operator' | 'off';
  /** Highest stage either promotion model may reach. Default dark (fail-closed). */
  promotionCeiling?: 'dark' | 'shadow' | 'live-transfer' | 'rebalance';
  /**
   * Telegram topics the rebalance proof may move (session-pool-rebalancing-finish). Empty ⇒
   * POST /session-pool/rebalance-proof refuses everything. Listed topics are never shed.
   */
  rebalanceProofTopics?: number[];
  /** Auto-climb cadence in ms; runtime floor 60000. Default 60000. */
  promotionTickMs?: number;
  /**
   * Graduated rollout stage (spec §Rollout). 'dark' (code shipped, placement
   * dry-run, always local) → 'shadow' (real placement: a conversation can start on another machine; no moves of running ones)
   * → 'live-transfer' (failover + pin transfers) → 'rebalance' (load-driven).
   * Written ONLY by StageAdvancer via a Config.ts write-guard (Track H);
   * a direct write is rejected. Default 'dark'.
   */
  stage?: 'dark' | 'shadow' | 'live-transfer' | 'rebalance';
  /** When sharing was turned on at a first pairing. Absent on every other pool. */
  activatedAtPairing?: string;
  /** `false` keeps a first pairing from turning sharing on. */
  autoActivate?: boolean;
  /**
   * When true, the placement engine LOGS the decision it would make but always
   * places locally (Stage-0 behavior). Default true.
   */
  dryRun?: boolean;
  /**
   * Clock-skew divergence tolerance (ms) — a machine whose self-reported vs
   * router-observed timestamps diverge beyond this on 2 consecutive heartbeats
   * is quarantined from placement (§L2). Default 300000 (5 min). Must be
   * ≥ 2× maxExpectedNtpDriftMs (validated at startup).
   */
  clockSkewToleranceMs?: number;
  /**
   * Max expected NTP drift (ms) on a healthy host. `clockSkewToleranceMs` must
   * be ≥ 2× this. Default 250.
   */
  maxExpectedNtpDriftMs?: number;
  /**
   * How long an offline machine's capacity record is retained before eviction
   * (ms). Default 86400000 (24h) — a briefly-offline machine keeps its
   * nickname/hardware/history for fast re-placement.
   */
  machineRecordEvictionMs?: number;
  /**
   * Durable Inbound Message Queue (docs/specs/durable-inbound-message-queue.md
   * §Config). Ships dark (enabled:false + dryRun:true). Canonical defaults +
   * field semantics live in src/core/inboundQueueConfig.ts.
   */
  inboundQueue?: Partial<import('./inboundQueueConfig.js').InboundQueueConfig>;
  /** Hold-for-stability policy (same spec §4) — trails inboundQueue one
   *  rollout stage behind by operator discipline. */
  holdForStability?: Partial<import('./inboundQueueConfig.js').HoldForStabilityConfig>;
  /**
   * U4.2 (docs/specs/u4-2-stale-owner-release.md §5) — the CMT-1786
   * auto-failover: the serving-lease holder force-claims a provably-dead
   * owner's topics behind the §2.2 evidence bar. `enabled` DELIBERATELY
   * OMITTED from ConfigDefaults (developmentAgent gate — dev-live-in-dryRun,
   * dark fleet; DEV_GATED_FEATURES). Subordinate to sessionPool being live
   * AND ≥2 registered machines. The §2.3 TTL-ordering invariant
   * (deathEvidenceMs > selfFenceTtlMs + tick + skew) is validated at startup.
   */
  staleOwnerRelease?: {
    enabled?: boolean;
    /** Default true — logs would-claims without landing a CAS. */
    dryRun?: boolean;
    /** Death-evidence bound (observer monotonic). Default 180000. */
    deathEvidenceMs?: number;
    /** Per-endpoint authenticated-probe timeout. Default 8000 (< lease 30s). */
    probeTimeoutMs?: number;
    /** Ambiguity escalates after this × deathEvidenceMs. Default 3. */
    ambiguityCeilingMultiple?: number;
    /** P19 per-tick claim cap. Default 2. */
    maxClaimsPerTick?: number;
    /** Unroutable-owner release: claims from a revoked / unregistered-silent owner land even in dryRun. Default true. */
    unroutableOwnerLive?: boolean;
    /** Machines never emptied while silent, for one that sleeps by nature (a laptop). One removed for good is still released. Default none. */
    leaveOutMachineIds?: string[];
    /** Bootstrap (R-r2-2): never-observed-since-boot expiry multiple. Default 3. */
    bootstrapNonObservationMultiple?: number;
    /** The owner self-fence TTL the §2.3 ordering invariant checks against. Default 60000. */
    selfFenceTtlMs?: number;
  };
  /**
   * Ownership-gated spawn seam (ownership-gated-spawn-and-judgment-within-floors
   * spec §3.1 — Layer A). `enabled` DELIBERATELY OMITTED from ConfigDefaults
   * (developmentAgent gate; DEV_GATED_FEATURES). dryRun:true = observe-only
   * (journal would-block verdicts, never refuse a spawn). Structural invariant
   * (§3.1 item 6): enforcement additionally REQUIRES the durable inbound queue
   * live on this machine — dryRun:false alone cannot block a spawn.
   */
  ownershipGatedSpawn?: {
    enabled?: boolean;
    dryRun?: boolean;
    /** Bind a verified live-other-owner refusal when durable custody is live. */
    enforceLiveOwner?: boolean;
  };
  /**
   * Duplicate-session reconciler (same spec §3.2 — Layer B). `enabled` OMITTED
   * (dev gate; DEV_GATED_FEATURES). Runs on the serving-lease holder only;
   * refuses to arm on an in-memory ownership store (§3.2.0 substrate gate).
   */
  duplicateReconciler?: {
    enabled?: boolean;
    /** Default true — logs intended convergence writes, lands no CAS. */
    dryRun?: boolean;
    /** Tick cadence on the lease holder. Default 60000. */
    reconcilerTickMs?: number;
    /** P17 per-tick cap on topics reconciled. Default 3. */
    maxReconcilesPerTick?: number;
    /** P17 per-tick cap on convergence record writes. Default 5. */
    maxConvergenceWritesPerTick?: number;
    /** Peer-echo confirmation window, in reconciler ticks. Default 4. */
    echoConfirmTicks?: number;
    /** P19: re-duplications per topic per window before the breaker trips. Default 3. */
    breakerThreshold?: number;
    /** P19 breaker window. Default 86400000 (24h). */
    breakerWindowMs?: number;
  };
  /**
   * J1/J2 LLM arbiters (same spec §3.4 — Increment 3+). `enabled` OMITTED
   * (dev gate; DEV_GATED_FEATURES). shadowMode:true = decide-and-log, never act.
   */
  judgmentArbiters?: {
    enabled?: boolean;
    dryRun?: boolean;
    shadowMode?: boolean;
  };
  /**
   * SessionPoolFailoverRunner boot-wiring (§Rollout, Track H) — the in-agent
   * PRODUCER of a real failover-E2E green so a DEPLOYED dev agent can promote its
   * own sessionPool stage instead of sitting at `shadow` forever. `enabled` is
   * DELIBERATELY OMITTED from ConfigDefaults (developmentAgent gate — dev-live,
   * dark fleet; DEV_GATED_FEATURES). Ships dryRun:true FIRST: the runner runs the
   * real two-node failover E2E subprocess and records its verdict, but a recorded
   * green PROMOTES the stage (real authority), so while dryRun holds the verdict
   * lands in a SIDE store the promotion path never reads — nothing promotes until
   * a deliberate dryRun:false. Config resolver + defaults live in
   * `src/core/sessionPoolFailoverRunnerConfig.ts`.
   */
  failoverRunner?: {
    enabled?: boolean;
    /** Default true — record to a SIDE store, never the promotion store. */
    dryRun?: boolean;
    /** Slow cadence the heavy E2E runs on (ms). Default 3600000 (1h), floored at 60000. */
    tickIntervalMs?: number;
    /** Bounded wall-clock budget for the failover E2E subprocess (ms). Default 180000. */
    checkTimeoutMs?: number;
  };
  /**
   * MeshRpc (§L0) command timestamp tolerance (ms) — a signed command whose
   * timestamp is outside |now - ts| is rejected `stale-timestamp`. Default 30000.
   */
  meshRpcClockToleranceMs?: number;
  /**
   * §L4 deliverMessage per-attempt timeout (ms) — the router treats a forward that
   * does not ACK within this as failed and retries. Default 5000.
   */
  deliverMessageTimeoutMs?: number;
  /**
   * §L4 max deliverMessage retries before the router falls back to owner-dead
   * re-placement. Default 3.
   */
  deliverMessageMaxRetries?: number;
  /**
   * §L4 placement stickiness margin — the current owner is kept unless another
   * machine is better by more than this score delta (prevents flapping). Default 0.15.
   */
  placementHysteresisDelta?: number;
  /**
   * §L3 max per-session ownership CAS retries on non-fast-forward contention before
   * the router queues the message. Default 5.
   */
  ownershipCasMaxRetries?: number;
  /**
   * §L5 max time (ms) the source drains an in-flight reply before cancelling and
   * proceeding with the transfer — a long reply/tool-call must not block. Default 30000.
   */
  transferDrainTimeoutMs?: number;
  /**
   * §L5 output-exclusion window (ms): the source emits no NEW output after entering
   * `transferring` and the target holds its CONTINUATION until this elapses, so the
   * two emission windows are disjoint (no double-send). Default 1000.
   */
  transferOutputCutoffMs?: number;
  /**
   * §L4 cool-down (ms) after a transfer before a session is eligible for re-placement
   * (a hard user-pin bypasses it). Default 300000.
   */
  placementCooldownMs?: number;
  /**
   * §L4 minimum interval (ms) between placement updates per topic — defeats rapid-fire
   * transfers. Default 10000.
   */
  topicPlacementUpdateMinIntervalMs?: number;
}

// ── Agent Autonomy ──────────────────────────────────────────────────

export type AgentAutonomyLevel = 'supervised' | 'collaborative' | 'autonomous';

export type UserRegistrationPolicy = 'open' | 'invite-only' | 'admin-only';

export interface AgentAutonomyCapabilities {
  /** Agent adds context to admin join-request notifications */
  assessJoinRequests: boolean;
  /** Agent suggests resolution before escalating conflicts */
  proposeConflictResolution: boolean;
  /** Agent surfaces usage-based config recommendations */
  recommendConfigChanges: boolean;
  /** Agent enables jobs it previously ran on another machine */
  autoEnableVerifiedJobs: boolean;
  /** Agent notices and reports degraded states proactively */
  proactiveStatusAlerts: boolean;
  /** Agent approves joins for pre-announced users (autonomous only) */
  autoApproveKnownContacts: boolean;
}

export interface AgentAutonomyConfig {
  /** How much the agent handles on its own */
  level: AgentAutonomyLevel;
  /** Fine-grained capability toggles */
  capabilities: AgentAutonomyCapabilities;
}

export interface RecoveryKeyConfig {
  /** bcrypt hash of the recovery key */
  keyHash: string;
  /** ISO timestamp of creation */
  createdAt: string;
  /** ISO timestamp of last use, or null */
  lastUsedAt: string | null;
  /** Number of times the recovery key has been used */
  usageCount: number;
}

export interface ConsentRecord {
  /** Whether consent was given */
  consentGiven: boolean;
  /** ISO timestamp of consent */
  consentDate: string;
  /** Version of the privacy notice consented to */
  consentNoticeVersion?: string;
}

export interface DataCollectedManifest {
  name: boolean;
  telegramId: boolean;
  communicationPreferences: boolean;
  conversationHistory: boolean;
  memoryEntries: boolean;
  machineIdentities: boolean;
}

// ── Onboarding Configuration ────────────────────────────────────────

/**
 * Agent-configurable onboarding settings.
 * Controls what data is collected during user registration beyond the minimum
 * (name + consent). All fields are optional — agents can progressively enhance
 * onboarding depth.
 */
export interface OnboardingConfig {
  /** Whether to collect a short bio during onboarding (default: false) */
  collectBio?: boolean;
  /** Whether to collect interests/topics (default: false) */
  collectInterests?: boolean;
  /** Whether to collect timezone (default: false) */
  collectTimezone?: boolean;
  /** Whether to collect communication style preference (default: false) */
  collectStyle?: boolean;
  /** Whether to collect relationship context — how the user relates to the agent/project (default: false) */
  collectRelationshipContext?: boolean;
  /** Custom onboarding questions defined by the agent operator */
  customQuestions?: OnboardingQuestion[];
  /** Custom consent disclosure text (overrides default) */
  consentDisclosure?: string;
  /** Max tokens for per-user context injection into sessions (default: 500) */
  maxContextTokens?: number;
}

/**
 * A custom onboarding question defined by the agent operator.
 * Answers are stored in UserProfile.customFields keyed by `fieldName`.
 */
export interface OnboardingQuestion {
  /** Storage key in UserProfile.customFields */
  fieldName: string;
  /** Human-readable prompt shown to the user */
  prompt: string;
  /** Whether this question is required (default: false) */
  required?: boolean;
  /** Placeholder text / example answer */
  placeholder?: string;
}

export interface VerificationCode {
  /** The hashed code */
  codeHash: string;
  /** ISO timestamp of creation */
  createdAt: string;
  /** Minutes until expiry */
  expiryMinutes: number;
  /** Max attempts before lockout */
  maxAttempts: number;
  /** Current attempt count */
  attempts: number;
  /** Whether this code has been used */
  used: boolean;
  /** Target user ID (for Telegram push) or machine ID (for pairing) */
  targetId: string;
  /** Code type */
  type: 'telegram-push' | 'pairing-code' | 'recovery-key';
}

export interface JoinRequest {
  /** Unique request ID */
  requestId: string;
  /** Display name from the requester */
  name: string;
  /** Telegram user ID of the requester */
  telegramUserId: number;
  /** Agent's contextual assessment (from conversation history) */
  agentAssessment: string | null;
  /** Approval code for this request */
  approvalCode: string;
  /** ISO timestamp */
  requestedAt: string;
  /** Status */
  status: 'pending' | 'approved' | 'denied' | 'expired';
  /** Who approved/denied (user ID) */
  resolvedBy?: string;
  /** ISO timestamp of resolution */
  resolvedAt?: string;
}

// ── External Operation Safety ────────────────────────────────────────

export interface ExternalOperationsConfig {
  /** Whether external operation safety is enabled (default: true) */
  enabled: boolean;
  /** Message Sentinel configuration */
  sentinel?: {
    /** Whether the sentinel is enabled (default: true) */
    enabled: boolean;
    /**
     * A possible stop in Telegram is judged together with up to three messages before it, which then go
     * to the same models as the message itself (default: false, the message alone).
     */
    readConversation?: boolean;
  };
  /** Per-service permissions (structural floor) */
  services?: Record<string, ExternalServicePermissions>;
  /** Services that are completely read-only (no mutations allowed) */
  readOnlyServices?: string[];
  /** Trust configuration */
  trust?: {
    /** Trust floor — never auto-escalate past this (default: 'collaborative') */
    floor: 'supervised' | 'collaborative';
    /** Whether auto-elevation is enabled (default: true) */
    autoElevateEnabled: boolean;
    /** Successes before suggesting elevation (default: 5) */
    elevationThreshold: number;
  };
}

export interface ExternalServicePermissions {
  /** Allowed operation types */
  permissions: string[];
  /** Blocked operation types (hard gate — no override) */
  blocked?: string[];
  /** Operations that require approval regardless of trust level */
  requireApproval?: string[];
  /** Maximum items per batch operation */
  batchLimit?: number;
}

// ── Server Configuration ────────────────────────────────────────────

export interface InstarConfig {
  /** Needs You shows only what the owner must do. On when absent; `enabled: false` brings back the unfiltered list. */
  needsYou?: { ownerAdmission?: { enabled?: boolean } };
  /**
   * Voice transcription (docs/specs/backup-on-machine-voice.md). `local: false` turns off the free
   * on-machine transcriber (whisper.cpp); absent means on. Read on every transcription.
   */
  voiceTranscription?: { local?: boolean };
  /**
   * PR links in outbound replies (src/messaging/prLinkReviewRequest.ts): when a reply links an open PR
   * this agent authored, the reviewer is requested on GitHub and read back before the reply goes out.
   * On by default. `reviewer` is a GitHub login; absent → the repository owner when that owner is a user.
   */
  prLinkReviewRequest?: { enabled?: boolean; reviewer?: string };
  /** Memory privacy (docs/specs/memory-privacy.md). On only when `enabled` is true. */
  memoryPrivacy?: import('../users/MemoryPrivacy.js').MemoryPrivacyConfig;
  /**
   * Attribution paper trail (docs/specs/attribution-paper-trail.md). `enabled` is omitted so
   * resolveDevAgentGate decides: live on a development agent, dark on the fleet. `mode` defaults to
   * `record`, which never refuses anything; `enforce` is opt-in for every existing agent.
   */
  attribution?: AttributionConfig;
  /**
   * message-origin-all-platforms §5: the agent-wide origin display bits for an agent with no
   * enabled Telegram entry (with one, the Telegram entry's messageOrigin.display is the setting),
   * and the operator exception for the Slack recording refusal (§3). Absent ⇒ shown, fail-closed.
   */
  messageOrigin?: {
    display?: { enabled?: boolean; machine?: boolean; harness?: boolean; model?: boolean };
    recording?: { slackFailClosed?: boolean };
  };
  /** Project apps (docs/specs/project-apps.md): a project's own app one tap from its Work row and
   *  conversation. `enabled` is dev-gated (omit it to follow the gate); it also needs the Chief of
   *  Staff, which is where projects come from. */
  projectApps?: {
    enabled?: boolean;
    /** Part 2 custom apps (docs/specs/project-apps-sandbox.md §9): dev-gated; omit to follow the gate. */
    custom?: { enabled?: boolean };
  };
  /** Chief of Staff (docs/specs/chief-of-staff-topic.md): the always-on go-to conversation and
   *  its check-in loop. `enabled` is dev-gated (omit it to follow the gate). Every setting is
   *  owner-tunable at the agent level; per-project values live on the binding. */
  chiefOfStaff?: {
    enabled?: boolean;
    /** Enables the read-only project binding batch preview. Defaults off. */
    bindingBatchPreview?: boolean;
    /** Project roster daily record (docs/specs/project-roster-shadow-inventory.md). Signal only; read live. Defaults off. */
    rosterInventoryJournal?: boolean;
    displayName?: string;
    tickMinutes?: number;
    defaultCadenceHours?: number;
    maxRunHours?: number;
    operatorLeaseHours?: number;
    noteCadenceHours?: number;
    noteTime?: string;
    maxRestartsWithoutProgress?: number;
    breakerRestartsPerWeek?: number;
    /** The projects whose work the loop may start again by itself (`telegram:<topic>`). Not set: every
     *  tracked project on a development agent, none on any other (its owner names or resumes a project).
     *  `telegram:<topic>@YYYY-MM-DD` also says on the Work page that the owner started it again that day. */
    restartProjects?: string[];
    immediateMessagesPerDay?: number;
    judgeDailyCents?: number;
    excludedAuthors?: string[];
  };
  /** Machine self-maintenance (docs/specs/machine-self-maintenance.md). A missing `enabled` is on for every agent; only `false` is off. The owner-facing parts need the development agent or a set `byItself` (machine-self-maintenance-fleet.eli16.md). */
  machineMaintenance?: {
    enabled?: boolean;
    cadenceDays?: number;
    window?: { start: string; end: string };
    maxIntervalDays?: number;
    maxEpisodeDelayMinutes?: number;
    /** tmux sessions that are not agent work: exact name, or a prefix ending in `*`. Default empty. */
    nonAgentTmuxSessions?: string[];
    /** Restarts without a new tap after the owner's one yes for this machine: 'on', 'dry-run' (only written down) or 'off'. Default 'dry-run'.
     *  Setting 'on' or 'dry-run' also builds the judging parts here, on any agent, with the next server start (fleetScope.ts). */
    byItself?: 'on' | 'dry-run' | 'off';
    /** Browser care (Part B): the sweep asks finished browsers this agent opened to quit, never by force. */
    browserCare?: {
      enabled?: boolean;
      /** True: only note what would be closed. Default false. */
      dryRun?: boolean;
      maxPerAgent?: number;
      maxPerHost?: number;
      idleMinutes?: number;
      ttlMinutes?: number;
      /** Profile ids (folders under playwright-profiles) the sweep never picks. */
      keepProfiles?: string[];
    };
  };
  /** Operator-initiated native desktop access. Explicit opt-in on a
   * development agent only; omitted and false both leave every route dark. */
  remoteDesktop?: {
    enabled?: boolean;
    frontMachineId?: string;
    /** macOS: keep one helper copy per Mac so an update with unchanged helper source keeps its grant. Default true. */
    retainedHelper?: boolean;
    /** Native Linux: the X display to share, e.g. ":1". Absent: this user's own lowest-numbered X server. */
    linuxDisplay?: string;
    /** Set when Remote Desktop was turned off on this machine itself: a peer cannot turn it back on. */
    peerClaimRefused?: boolean;
    /** Guided setup (docs/specs/desktop-guided-setup.md). `enabled` omitted ⇒ live on a development agent, dark on the fleet. */
    guidedSetup?: { enabled?: boolean };
    /** Windows: H.264 video from the companion instead of pictures. `enabled` omitted ⇒ live on a development agent, dark on the fleet. */
    windowsVideo?: { enabled?: boolean };
    /** Absent is off everywhere. Set only by the PIN route, never PATCH /config. */
    lockedScreen?: { enabled?: boolean; browserBox?: boolean; chime?: boolean };
  };
  /** Project name (used in logging, tmux session names, etc.) */
  projectName: string;
  /** Project root directory */
  projectDir: string;
  /** Where instar stores its runtime state */
  stateDir: string;
  /** HTTP server port */
  port: number;
  /** HTTP server bind address (default: '127.0.0.1' for security) */
  host?: string;
  /**
   * Marks this agent as a DEVELOPMENT agent (e.g. echo — the dogfooding/proving
   * ground). Dark-by-default features consult this so they ship ENABLED on a dev
   * agent (proven live first) while staying dark on production agents, then roll
   * out. Per-feature opt-in: a gate resolves `explicitConfig ?? (developmentAgent
   * ? enabled : dark)`. Default unset/false = production (dark). NOT a blanket
   * "enable everything" — each feature decides whether dev-default-enable is safe.
   * (Introduced 2026-06-02 — Justin's ask, topic 13481.)
   */
  developmentAgent?: boolean;
  /**
   * Lifeline ingress secret (docs/specs/telegram-internal-route-lifeline-secret.md).
   * `POST /internal/telegram-forward` and `/internal/telegram-callback` require
   * a secret only the lifeline and the server hold; the Bearer token alone is
   * not proof. `enforce` OMITTED (the shipped default) ⇒ enforce on a
   * development agent; on the fleet, observe (accept + count would-refuse)
   * until the observe exit rule is met, then enforce. Explicit `false` pins
   * observe (the rollback lever); explicit `true` enforces. Read live.
   * Enforce only ever refuses after the running lifeline has proven it sends
   * the secret.
   */
  telegramIngress?: {
    lifelineSecret?: {
      enforce?: boolean;
      /**
       * Full rollback: `true` restores the pre-change handling of every
       * request on the internal Telegram routes (accepted, sender trusted,
       * taps accepted). The check still runs and counts, and each unverified
       * request is reported. File edit only; read live.
       */
      bypass?: boolean;
    };
  };
  /** Crash-safe inbound observer rollout. Absence is dark; explicit false is preserved by migration. */
  codexSessionLifecycle?: {
    ledgerObserverEnabled?: boolean;
    /** Explicit pre-release dogfood only; ignored unless developmentAgent=true. */
    candidateCanaryEnabled?: boolean;
    /** Set only after a build-bound signed RC passes; activation occurs on restart. */
    stageBPendingActivation?: boolean;
    /** Independently dark Stage C: exhausted-delivery server refresh/replay. */
    stageCRecoveryEnabled?: boolean;
  };
  /** Unified work-intake registry rollout; omitted resolves live only on dev agents. */
  workQueue?: { enabled?: boolean };
  /** Capability registry read surface; omitted resolves via the dev-agent gate. */
  capabilityRegistry?: { enabled?: boolean };
  /**
   * Session Boot Self-Knowledge (spec: session-boot-self-knowledge.md) — the
   * deterministic "what I already have" block injected at session start: vault
   * secret NAMES (never values) + self-asserted operational facts. DISTINCT
   * from the SelfKnowledgeTree metadata on AgentContextSnapshot (different
   * type, different system — a type-distinctness test pins this).
   */
  selfKnowledge?: {
    sessionContext?: {
      /** Available by default on every agent; explicit false disables boot injection. */
      enabled?: boolean;
      /** Byte bound for the injected block (default 2000). */
      maxInjectedBytes?: number;
    };
    /**
     * Durable per-agent/per-machine operational facts. Written by
     * POST/DELETE /self-knowledge/facts (stamped {fact, updatedAt, machine});
     * bare strings (hand-authored/legacy) are accepted by the reader.
     * Per-machine by design — config.json does not sync across machines.
     */
    operationalFacts?: Array<string | { fact: string; updatedAt?: string; machine?: string }>;
  };
  commitments?: {
    autoExpiry?: {
      enabled?: boolean;
      maxAgeDays?: number;
      sweepIntervalMs?: number;
      dryRun?: boolean;
    };
    /**
     * attention-lifecycle-close-on-cause §3.5: a commitment waiting on the
     * operator (owner:user / blocked on user-input or user-authorization)
     * expires after `maxAgeDays` (default 14) instead of waiting forever.
     * Own `dryRun`, default false. Rides the auto-expiry sweep cadence.
     */
    operatorWait?: {
      enabled?: boolean;
      maxAgeDays?: number;
      dryRun?: boolean;
    };
    /** promise-review-and-priority — `enabled` omitted ⇒ developmentAgent gate. */
    promiseReview?: {
      enabled?: boolean;
      closureDryRun?: boolean;
      oldAfterDays?: number;
      batchSize?: number;
      maxClosuresPerRun?: number;
      maxClosuresPerDay?: number;
      rereviewAfterDays?: number;
      highRereviewAfterDays?: number;
      reopenWindowDays?: number;
    };
    agentOwnedFollowthrough?: {
      enabled?: boolean;
      dryRun?: boolean;
      externalBlockWindowMs?: number;
      externalBlockCeilingMs?: number;
      externalBlockSweepMs?: number;
    };
  };
  evolutionActions?: {
    autoExpiry?: EvolutionManagerConfig['autoExpiry'];
    /**
     * Bounded resurfacing for pending high/critical actions with no dueBy.
     * `enabled` is dev-gated when omitted; user-facing emission remains
     * dry-run-first until deliberately promoted.
     */
    undatedResurfacer?: {
      enabled?: boolean;
      dryRun?: boolean;
      runIntervalMs?: number;
      cooldownMs?: number;
      maxHighAgeMs?: number;
      maxRaises?: number;
      dispositionThreshold?: number;
      maxLedgerBytes?: number;
      /**
       * Proposed stable owner of the machine-local cooldown ledger on a
       * multi-machine agent. Every registered pool member's latest authenticated
       * advert must carry the same proposal; absence or disagreement fails closed.
       */
      stateOwnerMachineId?: string;
    };
  };
  /**
   * Apprenticeship-program gates (docs/specs/framework-stall-coverage-matrix.md
   * §3.4). `stallCoverageGate` is read LIVE at the gate callsite — no restart.
   * Absence resolves to the inline code default {enabled: true, dryRun: true};
   * a malformed block resolves to the safe default with a loud log line.
   * Deliberately NO migrateConfig entry (absence = default, spec §3.4).
   */
  apprenticeship?: {
    stallCoverageGate?: {
      enabled?: boolean;
      dryRun?: boolean;
    };
  };
  /**
   * Feedback-factory operated-instance config (docs/specs/feedback-factory-migration.md).
   * `receiverPersistence` is the Option-B receiving end: the canonical front (Vercel)
   * writes accepted reports to a durable Blob inbox; the InboxDrainer on THIS machine
   * ingests them into the durable canonical JsonlFeedbackStore. Ships DARK
   * (enabled !== true ⇒ no drainer, route 503s). The Blob token is read from the env
   * var named by `blobTokenEnv` (default FEEDBACK_INBOX_BLOB_TOKEN), else from the
   * encrypted vault key named by `blobTokenVaultKey` (default feedback_inbox_blob_token)
   * — never stored in config.json.
   */
  feedbackFactory?: {
    /** Sole machine-registry owner of the canonical feedback drain. Nonowners
     * proxy one authenticated hop to this machine and never execute locally. */
    operatedHostMachineId?: string;
    receiverPersistence?: {
      /** Master switch. Dark default — nothing runs unless explicitly true. */
      enabled?: boolean;
      /** Env var holding the Vercel Blob read-write token. Default FEEDBACK_INBOX_BLOB_TOKEN. */
      blobTokenEnv?: string;
      /** Vault key holding the token when the env var is unset. Default feedback_inbox_blob_token. */
      blobTokenVaultKey?: string;
      /** Override the Blob API base (tests / fake server). */
      blobApiBase?: string;
      /** Drain poll cadence (default 60000). */
      pollIntervalMs?: number;
      /** Canonical store directory (default <stateDir>/state/feedback-factory/store). */
      dataDir?: string;
    };
    /**
     * Processing wiring (feedback-factory-migration spec §191 — "the processor
     * job is actually constructed and scheduled, not dead code"). Turns the
     * already-parity'd `processUnprocessed` clustering pass into a real
     * triggerable capability: `GET /feedback-factory/stats` (read-only counts)
     * + `POST /feedback-factory/process` (one clustering pass over the canonical
     * store) + a cadenced built-in job that drives the trigger.
     *
     * DEV-GATED dark feature: `enabled` is OMITTED from ConfigDefaults so
     * `resolveDevAgentGate` decides — LIVE on a development agent, DARK on the
     * fleet (both routes 503 + the job exits silently when off). An explicit
     * `enabled` in config always wins (false force-darks, true fleet-flips).
     */
    processing?: {
      /** Dark-gate flag. OMITTED in defaults so the devAgentGate decides. */
      enabled?: boolean;
      /** Canonical store directory (default mirrors receiverPersistence:
       *  <stateDir>/state/feedback-factory/store). */
      dataDir?: string;
    };
    /** Operated durable readiness/outbox drain. Dev-live, fleet-dark. */
    drain?: {
      enabled?: boolean;
      /** Canonical SQLite path; defaults beside the canonical feedback store. */
      dbPath?: string;
      maxReadyScansPerTick?: number;
      maxClaimsPerTick?: number;
      maxWallClockMs?: number;
      /** Candidates per readiness model call (default 10); a tick makes several calls up to the authority's maxBatch. */
      readinessChunkSize?: number;
    };
    /**
     * Which subscription account serves feedback readiness calls. Without `account`, readiness
     * follows `triage.accountSelectionMode` (off = the shared provider, as before). With `account`
     * (a subscription pool account id), readiness runs on exactly that verified account or is
     * refused with a named reason, never on another account. Read live per readiness call.
     */
    readiness?: {
      account?: string;
    };
    /** Initiative handoff consumer. Dev-live in simulation until promoted. */
    consumer?: {
      enabled?: boolean;
      dryRun?: boolean;
      maxClaimsPerTick?: number;
    };
    /**
     * Feedback triage (docs/specs/feedback-triage-and-execution.md §1–§3, §5–§7): a registered
     * frontier-model authority decides work/hold/ignore for each feedback Initiative within
     * deterministic floors. DEV-GATED: `enabled` is OMITTED in defaults so resolveDevAgentGate
     * decides (live on a development agent, dark on the fleet). Read live per tick.
     */
    triage?: {
      enabled?: boolean;
      /** Staged account-specific quota selection. Missing or invalid values resolve to off. */
      accountSelectionMode?: 'off' | 'observe' | 'on';
      /** Explicit kill switch over a PIN-approved live ignore; true alone never turns ignore live. */
      ignoreLive?: boolean;
      maxBatchChars?: number;
      reportsPerItem?: number;
      charsPerReport?: number;
      maxCallsPerDay?: number;
    };
    /**
     * Feedback executor (§4). DEV-GATED: `enabled` is OMITTED in defaults so resolveDevAgentGate
     * decides. `dryRun` (default true) evaluates admission and records the attempt it would start
     * without spawning, pushing or merging. `actionTopicId` is also the daily action list's
     * destination (the Attention hub when unset). Read live per tick.
     */
    execute?: {
      enabled?: boolean;
      dryRun?: boolean;
      /** Which work may be started: the sorted `reports` (default), or only `own-faults`: faults this server's own code reported. A live start from `reports` is refused until the executor asks for their senders' permission. */
      source?: 'reports' | 'own-faults';
      actionTopicId?: number;
      /** The source checkout the feedback is about (default: the agent home when it is an instar source checkout). */
      sourceRepoPath?: string;
      maxConcurrent?: number;
      maxStartsPerDay?: number;
      maxOpenPrs?: number;
      /** The lint gate run confined in the attempt workspace (default `npm run lint`). */
      lintCommand?: string;
      /** A small unit smoke the base canary runs once per canary stamp. */
      baseSmokeTests?: string[];
      /** Build-session wall clock in minutes (≤ the 6 h lease; default 300). */
      maxDurationMinutes?: number;
      /**
       * The fork (`owner/name`) attempt branches are pushed to; PRs are opened from it against the
       * canonical repository. Unset, or equal to the canonical repository, publication is refused.
       */
      publishRepo?: string;
    };
  };
  /**
   * Model-routing config. `tierEscalation` is the Model-Tier Escalation
   * Policy (docs/specs/FABLE-MODEL-ESCALATION-SPEC.md §9): default every
   * session to its framework's default model, escalate to the framework's
   * ultra model (first populated entry: claude-fable-5) only for the two
   * spec-defined work-modes. Ships `enabled:false` fleet-wide; dev agents
   * (Echo/Codey) ship enabled behind dryRun + the live-swap canary. Partial
   * shapes are normalized at read time (normalizeTierEscalationConfig);
   * PostUpdateMigrator backfills add-missing-only and NEVER overwrites an
   * operator's `enabled`/`dryRun`.
   */
  models?: {
    tierEscalation?: Partial<import('./ModelTierEscalation.js').TierEscalationConfig>;
  };
  /**
   * Maintenance jobs config (docs/specs/DOORWAY-MODEL-KNOWLEDGE-REGISTRY-SPEC.md §D6).
   * `doorwayScan` tunes the recurring doorway-scan job. NOTE `enabled` is DELIBERATELY
   * omitted from the seeded defaults and default-absent: whether the scan RUNS is governed
   * by the job-manifest `enabled` flag (seeded true); `maintenance.doorwayScan.enabled` is a
   * master kill-switch with DENY-WINS semantics (the scan runs iff the job manifest is enabled
   * AND `config.enabled !== false`). A seeded `false` would make `false !== false` false and
   * permanently block the scan even after the job is enabled — the round-2/round-5 bug — so the
   * migration seeds every field EXCEPT `enabled`.
   */
  maintenance?: {
    doorwayScan?: {
      /** Master kill-switch (deny-wins). Absent/undefined by default; NEVER seeded false. */
      enabled?: boolean;
      /** 'free-probes' (default; zero metered spend) | '+liveness' | '+web-verify' (manual-only). */
      scope?: string;
      /** Cron expression; default '0 4 * * 1' (weekly). */
      cadence?: string;
      /** Alert digest topic id; null → the default alerts/hub attention surface. */
      digestTopicId?: number | null;
      /** Fail-closed money cap (USD); default 0 → no metered probe ever runs (D6/D9). */
      budgetCapUsd?: number;
    };
  };
  /**
   * Routing Control Room — spend/caps VIEW config (docs/specs/routing-control-room-spend-alerts.md).
   * Increment A ships the READ-ONLY spend/caps view; Increments B (money authority),
   * C (alerts), D (multi-machine slicing) are separate, dark, and NOT built here.
   *
   * MATURATION LADDER (FD-16): `enabled` is OMITTED from the shipped config so it rides
   * `resolveDevAgentGate` — the read-only view is LIVE on a development agent, DARK on
   * the fleet. An explicit value always wins (false force-darks; true is the fleet-flip).
   * Only INERT knobs live here; NO money-authority value (caps, go-live, gate-consumed
   * price) is ever config — those live in a dedicated PIN-only store (Increment B),
   * NEVER a Bearer-`PATCH`able config key (S-F2).
   */
  /**
   * Maturation board (docs/specs/maturation-board.md): a read-only, advisory page of every
   * maturing feature. `enabled` is omitted by default so the developmentAgent gate decides.
   */
  /**
   * Permanent agent links (docs/specs/permanent-agent-links.md): links on instar.sh that name this
   * agent by its identity and open a page in the Instar app. Optional; absent or false = off. Read
   * live, so turning it on needs no restart.
   */
  agentLinks?: {
    enabled?: boolean;
  };
  /**
   * Mobile pairing links (docs/specs/mobile-pairing-link.md): one-time links that add this
   * agent to the Instar iPhone app. `enabled` is omitted by default so the developmentAgent
   * gate decides; read live by the routes.
   */
  mobilePairing?: {
    enabled?: boolean;
    /** Team access (docs/specs/team-roles-and-access.md). */
    team?: {
      /** Refuse team phones after 24 hours with no peer answering, instead of serving on. Off by default. */
      strictStaleness?: boolean;
    };
    /** Code lifetime in minutes, default 10, clamped to 1–60. */
    codeTtlMinutes?: number;
    /** Native operator chat (docs/specs/mobile-operator-chat.md). `enabled` omitted ⇒ follows mobilePairing. */
    chat?: { enabled?: boolean };
    /**
     * Native app conversations (docs/specs/mobile-native-conversations.md). `enabled` omitted ⇒
     * the developmentAgent gate decides; read at boot.
     */
    native?: {
      enabled?: boolean;
      /**
       * Media in app conversations (docs/specs/mobile-native-chat-media.md). `enabled` omitted ⇒
       * the developmentAgent gate decides, read at boot; needs `native.enabled`.
       * `maxStoreBytes` (default 20 GiB, read live) is the agent-wide admission cap.
       * `keepStoredFiles` (default off, read when the server starts) pauses every deletion from the file
       * store on this machine; working copies for sessions are still cleared. `/health` →
       * `appMedia.keepStoredFiles` says whether it is on. After a start with it off, the next pass
       * deletes what was due meanwhile.
       */
      media?: { enabled?: boolean; maxStoreBytes?: number; keepStoredFiles?: boolean };
      /** Owner-only local App attachment browse. Requires an explicit opt-in and native media. */
      attachmentBrowse?: { enabled?: boolean };
      /**
       * Unread counts, read reports and the app badge (docs/specs/mobile-unread-messages.md).
       * `enabled` omitted ⇒ true wherever native conversations are on; `false` turns unread off alone. Read live.
       */
      unread?: { enabled?: boolean };
      /**
       * Pinned messages in conversations (docs/specs/conversation-pinned-messages.md). `enabled`
       * omitted ⇒ true wherever native conversations are on; `false` turns pins off alone. Read live.
       */
      pins?: { enabled?: boolean };
      /**
       * Keyword search over conversations (docs/specs/conversation-search.md). `enabled` omitted ⇒
       * true wherever native conversations are on; `false` ⇒ the search route answers 503 `search-off`. Read live.
       * `meaning.enabled` (docs/specs/conversation-search.md §4): omitted ⇒ true wherever search is on;
       * `false` ⇒ `mode=meaning` answers 503 `meaning-unavailable` and the background message
       * embedder does no work (read live every tick). Keyword search is untouched.
       */
      search?: { enabled?: boolean; meaning?: { enabled?: boolean } };
    };
    /**
     * Dashboard browsers as signed devices (docs/specs/dashboard-conversations-browser-device.md).
     * `enabled` omitted ⇒ live on a development agent, dark on the fleet (read live); needs
     * `native.enabled`. `maxBrowsers` (default 10) pending-or-active per machine; `maxSetupsPerHour`
     * (default 6) per machine.
     */
    browser?: {
      enabled?: boolean; maxBrowsers?: number; maxSetupsPerHour?: number;
      /** Disable new browser outbox network work while retaining logout/cleanup support. */
      outboxEnabled?: boolean;
      /** Advance before restoring after a historical downgrade; old entries require local review. */
      outboxRecoveryGeneration?: string;
    };
    /**
     * Several routes per agent (docs/specs/mobile-multi-route.md): accept a phone's signature on
     * any of this machine's proven own names (Cloudflare tunnel + Tailscale HTTPS) and serve
     * GET /mobile/routes. `enabled` omitted ⇒ live on a development agent, off on the fleet.
     * Read at boot.
     */
    multiRoute?: { enabled?: boolean };
    /** Mobile push (docs/specs/mobile-push.md). `enabled` omitted ⇒ follows mobilePairing. */
    push?: { enabled?: boolean; teamId?: string };
    /**
     * Console sign-in from an owner phone without the PIN (docs/specs/mobile-console-device-signin.md).
     * `enabled` omitted ⇒ on wherever mobile pairing is on. Read live.
     */
    consoleTicket?: { enabled?: boolean };
    /** Approve a waiting phone without a code (docs/specs/mobile-pairing-approve.md). Omitted ⇒ on wherever pairing is on; `false` keeps only the code. Read live. */
    approve?: { enabled?: boolean };
    /**
     * Face ID-confirmed permission writes from the owner's phone (docs/specs/mobile-native-permissions.md).
     * `enabled` omitted ⇒ live on a development agent, dark on the fleet (DEV_GATED_FEATURES). Read live.
     */
    permissionActions?: { enabled?: boolean };
    /** Approving trust raises from a paired device (spec app-trust-approval). On for new installs; dark on the fleet until set. */
    trustApproval?: { enabled?: boolean };
    /**
     * The operator's Slack user id (`U…`), the sender a message typed in the Instar app speaks as
     * in a Slack conversation (mobile-native-conversations §4.9). Never inferred: the agent
     * proposes it from the Slack channel's verified operator and sets it after the operator says
     * yes. Unset ⇒ the app's Slack routes answer 503 `slack-owner-unset` and Slack rows are withheld.
     */
    slackOwnerUserId?: string;
  };
  /** The measured path to default-on (docs/specs/feature-maturation-ladder.md). */
  maturation?: {
    ladder?: {
      /** Omitted: the development-agent gate decides. */
      enabled?: boolean;
      /** Where a review reads what gets raised. Unset: this agent raises nothing. */
      reviewTopic?: number;
      /** Features this agent's operator holds, with the reason. Stops a move; never ends the ladder. */
      holds?: Record<string, string>;
    };
  };
  maturationBoard?: {
    enabled?: boolean;
    /** Review files directory, relative to the project dir. Default docs/research/feature-maturation/reviews. */
    reviewsDir?: string;
  };
  /**
   * Queue pace (docs/specs/queue-pace.md): arrivals vs completions for every work queue, and a
   * bounded pace tuner for feedback sorting. A missing `enabled` is on for every
   * agent; only an explicit `false` is off (measure-only). The tuner has its OWN explicit flag, never
   * dev-gated, because extra ticks spend real quota.
   */
  /** docs/specs/ecosystem-idea-pipeline.md. Omitted `enabled` resolves through the dev gate. */
  ecosystemIdeas?: {
    enabled?: boolean;
    sourceRoots?: Array<{ repo: string; ref?: string; docGlobs?: string[] }>;
    purposeDoc?: { repo: string; file: string } | null;
    cadenceHours?: number;
    limits?: Partial<{ tokensPerProject: number; tokensPerRun: number; candidatesPerProject: number; charsPerPacket: number; charsPerFile: number; filesPerRun: number }>;
    agentStartsSpecs?: boolean;
  };
  queuePace?: {
    enabled?: boolean;
    tuner?: {
      /** Default false. */
      enabled?: boolean;
      /** Default true: log would-tick, tick nothing. */
      dryRun?: boolean;
      /** Minimum minutes between extra ticks (default 10, floor 10). */
      minGapMinutes?: number;
      /** Extra ticks per local day (default 12, ceiling 12). */
      maxExtraRunsPerDay?: number;
    };
    notices?: {
      /** Default true: log would-raise, raise nothing. */
      dryRun?: boolean;
    };
  };
  /** Unified usage ledger (docs/specs/unified-usage-ledger.md). */
  usage?: {
    ledger?: {
      /** OMITTED in the shipped config so the dev-agent gate decides (LIVE-dev / DARK-fleet). */
      enabled?: boolean;
      /**
       * quota-pacing step 3 (docs/specs/quota-pacing-spend-by-account.md): record which account
       * actually served each request. OMITTED so the dev-agent gate decides (LIVE-dev / DARK-fleet).
       */
      servedAccount?: boolean;
    };
  };
  routingSpend?: {
    /** OMITTED in the shipped config so the dev-agent gate decides (LIVE-dev / DARK-fleet). */
    enabled?: boolean;
    /** Daily-token-rollup retention (days); default 400. Governs the small spend-history table, NOT the raw 30d rows. */
    tokenRollupRetentionDays?: number;
    /**
     * Increment B MONEY authority (ledger + gate + PIN caps/go-live routes +
     * stale-price alerts). A documented DARK_GATE_EXCLUSIONS action-bearing case
     * (FD-16): absent/false = DARK for EVERYONE including dev agents — it never
     * rides resolveDevAgentGate. Enabling exposes the PIN-gated control routes;
     * arming a door additionally requires the operator's PIN go-live per door
     * (deny-by-default with no go-live record).
     */
    money?: {
      enabled?: boolean;
      /** Reserve-expiry sweep TTL override (ms); default 15 min. */
      reserveTtlMs?: number;
      /** Stale-price check cadence (hours); default 6. */
      priceStaleCheckIntervalHours?: number;
    };
    /** Alert routing (resolver foundation ships with B; the channel abstraction is Increment C). */
    alerts?: {
      /**
       * Increment C dispatcher gate: OMITTED ⇒ rides resolveDevAgentGate
       * (LIVE on a development agent, DARK on the fleet — FD-16).
       */
      enabled?: boolean;
      /**
       * dryRun-FIRST (FD-16): default TRUE even on a dev agent — every dispatch
       * decision is audited to logs/routing-spend-alerts.jsonl, nothing is
       * delivered, until a deliberate `dryRun: false` flip.
       */
      dryRun?: boolean;
      /** Dedicated "Routing Spend" Telegram topic id (rung 1 of the resolution ladder — never creates). */
      telegramTopicId?: number | null;
      /** Enabled alert channels; default ["telegram"]. A future Slack channel is a config add. */
      channels?: string[];
    };
    /** Provider-report store retention (days); default 400 (Layer 1c — capture lands with the reconciliation PR). */
    providerReportRetentionDays?: number;
    /**
     * Operator-declared subscription costs per CLI door (REPORTING-ONLY — never a
     * gate input; operator decision 2026-07-07: "amortize but show the math").
     * The spend view amortizes each declared monthly price over the reporting
     * window by CALENDAR TIME (subscriptions bill by time, not tokens) and shows
     * the full derivation next to the figure. Absent doors keep the honest
     * "$0 (subscription — not per-token billed)" display.
     */
    subscriptions?: Record<string, { monthlyUsd: number; label?: string }>;

    /** Provider-reconciliation sweep config (Layer 1c — inert until the reconciliation PR). */
    reconciliation?: {
      sweepIntervalHours?: number;
      driftAlertPct?: number;
    };
  };
  /** Session manager config */
  sessions: SessionManagerConfig;
  /**
   * Per-topic framework override. Maps a Telegram topic ID (as string,
   * since JSON object keys are strings) to the framework that should
   * run sessions spawned for that topic. When unset, sessions inherit
   * the agent-level `sessions.framework` (or default `claude-code`).
   * Lets you flip a single topic to Codex without changing the whole
   * agent's framework.
   */
  topicFrameworks?: Record<string, 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework>;
  /**
   * Topic Profile — per-topic model / thinking-mode / framework pins
   * (docs/specs/TOPIC-PROFILE-SPEC.md §12.5). The conversational surface
   * ("use codex here", "pin this topic to Fable") writes durable per-topic
   * profiles to `state/topic-profiles.json`; resolution is read-side and
   * always on (the flag gates WRITES, never reads).
   */
  topicProfiles?: {
    /**
     * Master switch. Deliberately OPTIONAL (dev-gate convention, §12.5): when
     * omitted, the runtime resolves it via resolveDevAgentGate — LIVE on a
     * development agent, DARK on the fleet. Set explicitly to force either
     * way (an operator override). Registered in DEV_GATED_FEATURES.
     * migrateConfig NEVER writes a literal value here (round-13 lessons).
     */
    enabled?: boolean;
    /** §14 shadow-field dry-run — log intended respawns, perform none (default true). */
    dryRun?: boolean;
    /** Same-framework trailing-edge respawn debounce window, ms (§8; default 7000). */
    respawnDebounceMs?: number;
    /** Heavier framework-switch debounce window, ms (§8; default 45000). */
    frameworkSwitchDebounceMs?: number;
    /** Global profile-respawn stagger cap K (§8; default 2). */
    maxConcurrentProfileRespawns?: number;
    /** §10.4 spawn-failure circuit-breaker threshold N (default 3). */
    spawnFailureBreakerThreshold?: number;
    /** §8 'switch now' confirmation validity window, ms (default 300000). */
    switchNowConfirmTtlMs?: number;
    /** The workers' conversations in which an agent may set engine (Claude Code or Codex), model, thinking mode and effort
     *  (standingEngineRule.ts), and the owner's message the list goes back to. Absent = no such rule. */
    standingEngineRule?: { topicId: number; messageId: number; workerTopics: number[] };
    /** Where the owner's order stands to replace a model everywhere, by the model it moves away from (standingEngineRule.ts
     *  knows two). An agent may then make that one change where the present choice is older than the order. Absent = no. */
    orderedModels?: Record<string, { topicId: number; messageId: number }>;
    /** Identified owner profile proposal lifetime, ms (default 1800000). */
    proposalConfirmTtlMs?: number;
    /**
     * Optional per-topic config-default profiles (§5.2); keys use the §10.5
     * conversation-key scheme (numeric topic id, or `slack:<channel>[:<thread>]`).
     */
    defaults?: Record<string, { model?: string; thinkingMode?: string; effort?: string }>;
    /** Config-owned defaults for the Telegram issues group; operator pins still win. */
    groupDefaults?: { issues?: { framework?: 'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework; model?: string } };
  };
  /**
   * Playwright Profile Registry (docs/specs/playwright-profile-registry.md).
   * The profile↔accounts registry + boot awareness + activate. DEV-GATED:
   * `enabled` is deliberately OMITTED from ConfigDefaults so resolveDevAgentGate
   * decides — LIVE on a development agent, DARK on the fleet. `dryRun` ships
   * `true` (the activate write+refresh canary; a real switch needs dryRun:false).
   */
  playwrightRegistry?: {
    /** Master dev-gate switch. Omit to ride resolveDevAgentGate. */
    enabled?: boolean;
    /** Activate dry-run canary — log the intended .mcp.json rewrite + refresh, perform neither (default true). */
    dryRun?: boolean;
  };
  /**
   * Durable, channel-agnostic conversation identity
   * (docs/specs/durable-conversation-identity.md §9). The FOUNDATION (registry
   * + journal + eager mint) is always-on once shipped; `recording` is its
   * runtime KILL-SWITCH (D1 — forces the §3.6 in-memory-candidate degradation,
   * behavior-identical to legacy hashing, without a redeploy). `followThrough`
   * gates DELIVERY only (the §5 funnel's id<0 arm) and is dev-gated:
   * `enabled` is deliberately OMITTED from ConfigDefaults so
   * resolveDevAgentGate decides — LIVE on a development agent, DARK on the
   * fleet — with `dryRun: true` FIRST (delivery is externally visible).
   */
  /**
   * Parallel-Work Awareness — action-derived activity notes (CMT-810; extends
   * docs/specs/parallel-activity-coherence.md Phase A). When the action-claim observer
   * classifies a concrete action claim or an operator-approval request for a topic, a
   * durable note is written for that topic and the cross-topic activity index surfaces
   * it immediately as the topic's focus/tags/lastAction. Signal-only; never gates.
   */
  parallelWork?: {
    actionNotes?: {
      /** Kill switch (default: true — absent means on). Read live. */
      enabled?: boolean;
      /** How long a note keeps shaping a topic's focus/tags, in hours (default 24). */
      windowHours?: number;
    };
  };
  conversationIdentity?: {
    /** §3.1 fleet workspace pin (source 1 — authoritative when present): the ONE
     *  Slack teamId this fleet mints concrete-workspace ids for. */
    workspacePin?: string;
    recording?: {
      /** D1 kill-switch. Default true; migrateConfig existence-checks and NEVER
       *  materializes a literal false (the #1001 mechanism). */
      enabled?: boolean;
      /** Narrower escape hatch: keep recording, skip the durable-path fsync. */
      disableJournalFsync?: boolean;
    };
    followThrough?: {
      /** Dev-gate switch. Omit to ride resolveDevAgentGate; NEVER written by
       *  migrateConfig. */
      enabled?: boolean;
      /** Delivery dry-run canary (default true): typed §5.1 non-delivery +
       *  would-deliver audit lines, no external send. */
      dryRun?: boolean;
    };
    /** §3.3 mint-rate breaker (Bounded Blast Radius) — pinned defaults. */
    mintBreaker?: {
      windowMs?: number;
      speculativePerWindow?: number;
      durableBindingPerWindow?: number;
    };
  };
  /**
   * Topic-intent auto-capture loop config (rung 0 of continuous-working-awareness).
   * `capture.enabled` (default true) is the kill-switch for the per-turn extraction
   * loop. See docs/specs/topic-intent-capture-loop.md.
   */
  topicIntent?: {
    capture?: {
      enabled?: boolean;
      /**
       * Optional per-kind decay-horizon overrides (existence-checked). Any subset
       * of refKinds (fact/decision/method/audience/goal), any subset of
       * {graceDays, halfLifeDays}; omitted fields keep the built-in defaults.
       * Lets operators tune the short/medium/long horizons from real data without
       * a code change. See docs/specs/topic-intent-task-context-capture.md §3.
       */
      decayProfiles?: Record<string, { graceDays?: number; halfLifeDays?: number }>;
    };
    /**
     * Topic-intent ArcCheck config (rung 3 / Layer 3 — pre-send classifier).
     * `arccheck.enabled` (default true) is the kill switch for the classifier
     * + the in-process check from checkOutboundMessage. The HTTP route
     * surface remains either way; with the classifier disabled, it returns a
     * degrade-open verdict. See docs/specs/topic-intent-arccheck-wiring.md.
     */
    arccheck?: {
      enabled?: boolean;
    };
  };
  /**
   * Spec-review standards-conformance gate (rung-3 normative slice).
   * `conformance.enabled` (default true) toggles the route that checks a spec
   * against docs/STANDARDS-REGISTRY.md. See docs/specs/standards-conformance-gate.md.
   */
  specReview?: {
    conformance?: {
      enabled?: boolean;
    };
    /**
     * Report-Backed Converging Audit (docs/specs/CONVERGING-AUDIT-DEFAULT.md).
     * Default false (dark-safe). When true, the instar-dev precommit gate also
     * requires the converging-audit report file
     * (`docs/specs/reports/<slug>-convergence.md`) to exist for each in-scope
     * spec. The precommit reads this via the env var
     * `INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT=1`, exported from this flag by the
     * `.husky/pre-commit` hook (the script itself reads no config).
     */
    requireConvergenceReport?: boolean;
  };
  /**
   * Usher (rung 4) — the signal-only mid-task re-surface watcher. `enabled`
   * (default true; signal-only is safe-on) is the kill-switch. See
   * docs/specs/cwa-usher.md.
   */
  usher?: {
    enabled?: boolean;
  };
  /**
   * LLM intelligence-layer config. Currently scopes the account-global
   * rate-limit circuit breaker (CircuitBreakingIntelligenceProvider +
   * LlmCircuitBreaker). The breaker defaults ON with a 15-minute open window
   * and needs NO config to work — these fields only let an operator tune or
   * disable it. Because the defaults apply when the section is absent, the
   * protection reaches every existing agent on a version bump with zero config
   * migration. See src/core/LlmCircuitBreaker.ts.
   */
  intelligence?: {
    /**
     * Jev signal-layer shadow (docs/specs/jev-signal-layer-shadow.md). DARK by
     * default. Measure-only: compares Jev (TypeSafe AI) against the B1–B7
     * deterministic detectors on real tone-gate candidates and decides nothing.
     * Inert unless enabled AND soakEndsAt is a future ISO instant AND the vault
     * holds `typesafe_api_key`. Read live per candidate (no restart).
     */
    jevSignalShadow?: {
      enabled?: boolean;
      /** 0..1 share of candidates shadowed (default 1). */
      sampleRate?: number;
      /** Pinned model id — never an alias (default "jev-1.13.0"). */
      model?: string;
      /** Hard abort per call (default 1500). */
      timeoutMs?: number;
      /** The mechanical soak bound: inert at or after this instant, and when null. */
      soakEndsAt?: string | null;
      /** Retain scrubbed excerpts on disagreeing rows (default off). */
      retainDisagreementExcerpts?: boolean;
      /** Daily bound on retained excerpts. */
      maxExcerptsPerDay?: number;
      /**
       * Jev→referee cascade (src/core/JevCascade.ts), measure-only. Unsure-band
       * answers plus an audit share of confident ones go to the Codex `fast`
       * tier (GPT-6 Luna) and its verdicts are logged beside Jev's.
       */
      referee?: {
        enabled?: boolean;
        band?: { lo: number; hi: number };
        bands?: Record<string, { lo: number; hi: number }>;
        auditRate?: number;
        timeoutMs?: number;
        maxPerDay?: number;
      };
    };
    /**
     * Jev as a LIVE advisory input to the tone gate's B1–B7 artefact signals
     * (docs/specs/jev-signal-live.md). `enabled` is OMITTED by default so the
     * development-agent gate decides (live on a dev agent, dark on the fleet);
     * explicit false is the kill switch. Only takes effect where the tone gate's
     * advisory migration is on, and needs the vault `typesafe_api_key`. Confident
     * Jev answers decide a kind; unsure/missing answers and every failure fall
     * back to the deterministic detectors. Read live per candidate.
     */
    jevSignalLive?: {
      enabled?: boolean;
      /** Fetch abort for the live call (default 1000; clamped to 100–3000). */
      timeoutMs?: number;
      /** Confident-vs-unsure band (default 0.30–0.70), optionally per rule. */
      band?: { lo: number; hi: number };
      bands?: Record<string, { lo: number; hi: number }>;
    };
    /**
     * Jev correction-detector shadow (docs/specs/jev-correction-shadow.md).
     * LOG-ONLY: asks Jev whether each inbound user message is a correction, a
     * standing preference, neither, or cannot tell, and logs a content-free row
     * beside the Layer-0 verdict the correction sentinel gates on. Changes
     * nothing the sentinel records. `enabled` OMITTED by default ⇒ the
     * development-agent gate decides; explicit false is the kill switch, read
     * live. Needs the vault `typesafe_api_key`.
     */
    jevCorrectionShadow?: {
      enabled?: boolean;
      /**
       * Live input to the Correction & Preference Learning Sentinel
       * (jev-correction-live.md): a Jev flag Layer 0 missed is distilled as a
       * learning signal. Omitted ⇒ dev gate; explicit false is the kill switch.
       */
      feedSentinel?: boolean;
      /** Pinned model id — never an alias (default "jev-1.13.0"). */
      model?: string;
      /** Hard abort per call (default 1500, max 10000). */
      timeoutMs?: number;
      /** Daily bound on attempted calls (default 500). */
      maxChecksPerDay?: number;
    };
    /**
     * Jev "going in circles" shadow (docs/specs/jev-circles-shadow.md). LOG-ONLY:
     * every 5 tool actions per session, asks Jev the measured five-label question
     * over the last 15 actions and appends a content-free row (would-nudge or
     * not, with 30-min cooldown accounting). Delivers nothing. `enabled` is
     * OMITTED by default so the development-agent gate decides (live on a dev
     * agent, dark on the fleet); explicit false is the kill switch, read live.
     * Needs the vault `typesafe_api_key`.
     */
    jevCirclesShadow?: {
      enabled?: boolean;
      /** Pinned model id — never an alias (default "jev-1.13.0"). */
      model?: string;
      /** Hard abort per call (default 1500, max 10000). */
      timeoutMs?: number;
      /** Daily bound on attempted calls (default 2000). */
      maxChecksPerDay?: number;
    };
    /**
     * Jev memory picker (docs/specs/jev-memory-picker.md). Ranks the Claude Code
     * memory index against a session's opening context at session start.
     * `enabled` omitted ⇒ the developmentAgent gate decides (live on a dev
     * agent, dark on the fleet); false is the kill switch. Read live.
     */
    jevMemoryPicker?: {
      enabled?: boolean;
      /** "shadow" (default) logs only; "inject" prints the ranked entries. */
      mode?: 'shadow' | 'inject';
      /** Pinned model id (default "jev-1.13.0"). */
      model?: string;
      /** Fetch abort (default 1500; clamped 100–3000). */
      timeoutMs?: number;
      /** Ranked entries added beyond the load cut (default 40). */
      injectLines?: number;
      /** Character cap on the added entries (default 10000). */
      injectMaxChars?: number;
      /** Up to 20 short notes on internal names, sent with the context. */
      glossary?: string[];
      /** Jev calls per UTC day, per process (default 300). */
      dailyCallCap?: number;
    };
    circuitBreaker?: {
      /** Master switch for the rate-limit circuit breaker (default: true). */
      enabled?: boolean;
      /**
       * How long to fully pause LLM-backed work after the provider reports a
       * usage/rate limit, before admitting a single probe call (default:
       * 900000 ms = 15 min). A still-limited probe re-opens for another window;
       * a successful probe closes the breaker.
       */
      openMs?: number;
    };
    /**
     * Per-attempt swap timeout (ms) for the IntelligenceRouter failure-swap loop
     * (docs/specs/provider-fallback-default-policy.md §4.5). Each gating swap attempt
     * races this cap; a slow-but-not-erroring provider is abandoned at the cap and the
     * loop advances to the next target. INLINE-DEFAULTED to 5000ms at the router
     * construction site — absent ⇒ 5s applies; present ⇒ the operator's value wins.
     * Deliberately kept out of ConfigDefaults/migrateConfig (codexExecJson precedent)
     * so absence is the default state, never a persisted block.
     */
    swapAttemptTimeoutMs?: number;
    /**
     * Per-attempt swap timeout (ms) for NON-GATING failure-swap attempts only.
     * Defaults to 15000ms via ConfigDefaults/migrateConfig so cold-start
     * providers have enough time to serve advisory/background calls. Safety-gating
     * swaps deliberately keep using `swapAttemptTimeoutMs` (default 5000ms) so
     * fail-closed gates stay responsive.
     */
    nonGatingSwapTimeoutMs?: number;
    /**
     * Per-TARGET-framework swap-attempt caps in ms for the failure-swap loop
     * (docs/specs/per-target-swap-timeout-spec.md). Resolution per swap target:
     * `byFramework[target]` (if a valid finite number > 0) → the global
     * `swapAttemptTimeoutMs` → no cap. An INVALID per-framework value (0, negative,
     * NaN, non-number) FALLS THROUGH to the global — it never means "no cap" and
     * never produces an immediate-0ms kill (FD5: per-framework config cannot
     * express "unbounded"; only the global's ≤0/unset does). DEFAULT UNSET ⇒ the
     * global cap applies to every target, byte-identical to today (dark ship;
     * deliberately kept out of ConfigDefaults/migrateConfig like
     * swapAttemptTimeoutMs, so absence is the default state).
     * Recommended opt-in package (set TOGETHER with swapTotalBudgetMs — FD8, so
     * the caps and their reachability ceiling arrive as one package):
     * `{ "claude-code": 8000, "pi-cli": 9000, "gemini-cli": 18000, "codex-cli": 45000 }`
     * with `swapTotalBudgetMs: 40000` (each cap ≥ the framework's measured p95 with
     * margin — llm-pathway-bench N=30). NOTE: the swap loop is sequential, so
     * `failureSwap` target ORDER is latency-load-bearing — order fastest-first
     * (cap ≠ priority), and keep caps ≤ the circuit breaker's failure sensitivity
     * so a chronically-slow target still trips the breaker.
     */
    swapAttemptTimeoutMsByFramework?: Partial<
      Record<'claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build', number>
    >;
    /**
     * Clamp (ms) on any single resolved swap-attempt cap, so a huge/typo'd
     * per-framework value cannot create an effectively unbounded subprocess that
     * pins a host spawn-cap slot (per-target-swap-timeout-spec.md FD7). The value
     * is itself validated (finite > 0); invalid/unset ⇒ 120000 (120s).
     */
    swapAttemptTimeoutMsMax?: number;
    /**
     * Wall-clock TOTAL budget (ms) over the WHOLE failure-swap tail
     * (per-target-swap-timeout-spec.md FD6). UNSET ⇒ no total-budget enforcement —
     * semantics unchanged from today (the dark default). When set, each swap
     * attempt's effective cap is `min(resolvedCap, budgetRemaining)` on a MONOTONIC
     * clock and the loop stops and falls closed once ≤ 250ms remains — so the
     * worst-case swap-tail latency is literally ≤ this value. An invalid value
     * (0, negative, NaN, non-number) is treated as unset (no enforcement).
     * Recommended alongside the per-framework caps: 40000.
     */
    swapTotalBudgetMs?: number;
    /**
     * NON-GATING failure-swap (docs/specs/nongating-failure-swap.md). Extends the
     * IntelligenceRouter failure-swap tail to NON-gating internal calls (e.g.
     * TopicIntentExtractor, which showed a 28% codex INVOCATION-error rate in
     * production while gating calls — which already ride the swap tail — errored at
     * 1.5%). A non-gating primary INVOCATION failure (the primary threw AND produced
     * ZERO tokens) gets ONE bounded, herd-safe swap onto the next active off-Claude
     * framework instead of hard-erroring straight to the caller's heuristic. TIGHTER
     * than the gating swap: at most `maxAttempts` (default 1) steps, NEVER onto
     * claude-code / the default framework (the §6.2 "non-gating never herds onto the
     * Claude tail" invariant), and NEVER on a content/parse error that carried tokens
     * (the caller fail-opens that, §6.4). INLINE-DEFAULTED at the router construction
     * site (`enabled` default TRUE — a strict, bounded error reduction). Set
     * `{ enabled: false }` to restore today's behavior (a non-gating failure re-throws
     * to the heuristic with no swap).
     */
    nonGatingFailureSwap?: { enabled?: boolean; maxAttempts?: number };
    /**
     * Internal Codex calls (sentinels, gates, extractors) pick the pool Codex account
     * with the most room by its last reading, instead of only the machine's ambient
     * login. Default ON; `{ enabled: false }` keeps every call on the ambient login.
     * The framework and model never change, only which Codex login answers.
     */
    codexAccountSelection?: { enabled?: boolean };
    /**
     * Unified self-action backpressure — the SelfActionGovernor (Increment B,
     * docs/specs/unified-self-action-backpressure.md; the companion doc is the
     * implementation authority). Ships OBSERVE-ONLY on every class,
     * fleet-dark per the FD1 ladder. Defaults are CODE constants; this block
     * carries ONLY the kill-switch + sparse per-class overrides (validated at
     * LOAD — a malformed override falls back to the code default with an
     * audit row; `migrateConfig` writes NOTHING here by design).
     */
    selfActionGovernor?: {
      /**
       * The ONE master kill-switch (read live; deliberately NO env override —
       * an env-only disable would be posture-INVISIBLE to /guards + the
       * Guard-Posture Tripwire). `true` degrades EVERY class to unconditional
       * allow-token pass-through; the flip (either direction) is itself an
       * immediately-audited attention event. The DISABLE direction on the
       * PATCH /config API path is dashboard-PIN-gated; re-enable is Bearer-OK;
       * a raw config-file edit remains the verifier-independent floor.
       */
      emergencyDisable?: boolean;
      /**
       * Sparse per-class overrides keyed by controllerId. Overridable numeric
       * fields: perTargetCountCeiling, totalCountCeiling, windowMs,
       * queueMaxDepth, queueMaxTargets, staleTtlMs; plus `mode`
       * ('observe' | 'enforce' — the FD8 per-class flip; pool-shared classes
       * auto-demote when the registered machine count > 1 per FD9). The
       * last-resort errored floor is NOT overridable (hard code constant);
       * censusAbsoluteMax may only TIGHTEN below the code ceiling.
       */
      classes?: Record<string, Record<string, unknown>>;
    };
    /**
     * Pinned-callsite model overrides (docs/LLM-ROUTING-REGISTRY.md "Risk items"
     * #3/#5/#6/#7 — the hardcoded-model callsites that bypass the router).
     * INLINE-DEFAULTED at each callsite (the codexExecJson/swapAttemptTimeoutMs
     * precedent): section absent ⇒ the shipped default applies, byte-for-byte;
     * present ⇒ the operator's value wins. Deliberately kept out of
     * ConfigDefaults/migrateConfig so absence is the default state, never a
     * persisted block. (The mentor loop's model is NOT here — it was already
     * config-driven via `mentor.autonomousFix.model`, default 'opus'.)
     */
    pinnedModels?: {
      /**
       * Model tier for DispatchExecutor.runAgentic's spawned dispatch session
       * (src/core/DispatchExecutor.ts). Default 'haiku' — dispatch steps are
       * bounded follow-instructions work.
       */
      dispatchAgentic?: string;
      /**
       * Model id for the anthropic-headless credential-probe validation ping
       * (a 4-token Messages-API "ping" that verifies a credential works).
       * Default: ANTHROPIC_MODELS.haiku from src/core/models.ts — the probe
       * only needs the cheapest valid model on the account.
       * (The setup-wizard narrative models are env-overridable instead —
       * INSTAR_WIZARD_CODEX_MODEL / INSTAR_WIZARD_GEMINI_MODEL — because the
       * wizard runs BEFORE this config file exists.)
       */
      anthropicCredentialProbe?: string;
    };
    /**
     * Resilient Degradation Ladder (docs/specs/resilient-degradation-ladder.md). Ships DARK /
     * dev-gated: each rung's `enabled` is OMITTED so `resolveDevAgentGate` resolves it
     * (live-on-dev / dark-on-fleet); with all rungs off, behavior is EXACTLY today's
     * framework-swap-only. The ladder is path-dependent — a GATING call stays fast (no backoff)
     * under `gatingLadderBudgetMs`; only DEFERRABLE work gets backoff + queue.
     */
    degradationLadder?: {
      /**
       * Single HARD wall-clock budget (ms) for the WHOLE gating-call failure path; when consumed,
       * jump straight to fail-closed. Keeps an awaited gate responsive. Default 6000. Load-bearing
       * (D3) — a correctness bound, not a tunable nicety.
       */
      gatingLadderBudgetMs?: number;
      /** Backoff rung for DEFERRABLE calls (sets options.rateLimitWaitMs so the provider waits). */
      backoff?: {
        enabled?: boolean;
        baseMs?: number;       // default 500
        factor?: number;       // default 2
        maxAttempts?: number;  // default 3
        ceilingMs?: number;    // default 8000 (clamp for a single wait)
        maxWaitMs?: number;    // default 60000 (hard cap on honoring a long server retry-after)
      };
      /**
       * Queue rung for DEFERRABLE calls (LlmQueue.enqueue; enqueue-rejection falls through to the
       * caller's heuristic, never dropped). The enqueued provider.evaluate honors the account-global
       * breaker's retryAfterMs via acquireOrWait — so the call WAITS for capacity (the §3b.3
       * rate-awareness) instead of being dropped. `attemptTimeoutMs` bounds a single enqueued call so
       * a stuck/abandoned one self-terminates (default 60000); `drainMinGapMs` is the opt-in §3c herd
       * guard — a jittered minimum gap between BACKGROUND-lane dispatches so a burst of queued calls
       * can't re-trip a just-recovered provider (0/off by default keeps today's drain behavior, zero
       * blast radius for existing LlmQueue callers).
       */
      queue?: { enabled?: boolean; attemptTimeoutMs?: number; drainMinGapMs?: number };
      /** Never-silent degradation tracking (DegradationReporter open/auto-resolve/escalate lifecycle). */
      neverSilent?: {
        enabled?: boolean;
        escalateMs?: number;   // default 900000 (15m) before a persistent open degradation escalates
        maxOpen?: number;      // default 500 (MAX_OPEN cap — bounded, anti-wedge)
      };
    };
    /**
     * Anthropic subscription-path routing for INTERNAL intelligence calls
     * (sentinels, gates, extractors) — the June-15 readiness lever
     * (specs/provider-portability/04-anthropic-path-constraints.md Rule 1).
     *
     * - 'off' (default / section absent): today's behavior, byte-for-byte —
     *   every internal call is a `claude -p` one-shot (the Agent SDK credit
     *   path after 2026-06-15). No pool sessions are ever spawned.
     * - 'auto': drain the SDK credit pot while its state is known-healthy;
     *   fall to the subscription interactive pool when the pot is unknown
     *   or at/below the safety margin. One cross-path fallback on failure.
     * - 'force': subscription pool ONLY — guarantees zero `claude -p`
     *   traffic (soak tests, June-15 emergency lever). Pool failures are
     *   loud; there is deliberately no SDK fallback.
     *
     * Applies on the claude-code intelligence path only; codex/gemini
     * routing (sessions.componentFrameworks) is unaffected. Restart
     * sessions/server to apply (config is read at boot).
     */
    subscriptionPath?: {
      mode?: 'off' | 'auto' | 'force';
      /** Warm REPL sessions kept by the pool (default 2). */
      poolSize?: number;
      /**
       * Model for the pool's REPL sessions (one model per pool, set at
       * spawn). Default 'haiku' — internal judgment calls are 'fast'-tier;
       * running them on the account-default large model would burn the
       * subscription's large-model quota on sentinel chatter.
       */
      model?: string;
      /**
       * Working directory for pool sessions. Default: a dedicated scratch
       * dir under the agent's state dir — context decontamination (no
       * project CLAUDE.md / MCP servers leak into judgment calls; parity
       * with the `--setting-sources user` flag on the `claude -p` path).
       */
      workingDirectory?: string;
      /**
       * Max concurrent rerouted-interactive sessions across ALL spawn classes
       * (jobs + A2A + mentor) — june15-headless-spawn-reroute PR2 findings S1/O2.
       * Each held REPL is ~200–500MB RSS; without a cap the
       * worst-case maxSessions×500MB = the 2026-06-05 laptop-meltdown class.
       * Default 3 (analogous to `maxParallelJobs ?? 2`). Under 'auto', exceeding
       * the cap falls back to headless (degradation-reported); under 'force' the
       * spawn is refused loudly. */
      maxRerouted?: number;
      /**
       * Hard lifetime ceiling (minutes) for a rerouted-interactive session
       * (june15-headless-spawn-reroute PR2 finding O1). On expiry the session is
       * killed + the timeout is DegradationReporter-reported. Default 45 — the
       * backstop for when the model phrases its finish differently than the
       * injected sentinel and the REPL would otherwise never be reaped. */
      maxReroutedLifetimeMinutes?: number;
    };
    /**
     * Fork-bomb prevention — host-wide concurrent-LLM-subprocess cap (the SIMPLE
     * design, docs/specs/forkbomb-prevention-simple.md §D-CAP). A SAFETY FLOOR:
     * read with a plain `?? default` (env > this config > the hardcoded default),
     * NEVER `resolveDevAgentGate` — it ships ON for every agent, never dark. The
     * cap bounds how many `claude -p`/`codex exec` subprocesses run AT ONCE
     * across every compliant Instar process on the host (the primary control for
     * the 2026-06-20 OOM fork-bomb). Env overrides: INSTAR_HOST_SPAWN_MAX,
     * INSTAR_SPAWN_ACQUIRE_MS, INSTAR_SPAWN_WAITERS_MAX.
     */
    spawnCap?: {
      /** Concurrent-spawn cap across the whole host. Default 8. */
      maxConcurrent?: number;
      /** Bounded-acquire poll budget (ms) before a saturated call sheds. Default 5000. */
      acquireMs?: number;
      /** Concurrent-poller ceiling (bounds the waiters, no queue-node heap). Default 64. */
      waitersMax?: number;
      /**
       * F5 interactive-priority reservation (docs/specs/spawn-cap-interactive-priority.md).
       * SUBDIVIDES the cap into reserved interactive/background headroom so a user-facing
       * (gate) call is not starved by background work; NEVER raises the total cap.
       * `enabled` is OMITTED from ConfigDefaults so it rides the dev-agent gate
       * (live-on-dev / dark-fleet); off ⇒ byte-identical to the all-or-nothing cap.
       */
      interactivePriority?: {
        enabled?: boolean;
        /** Slots reserved for the interactive lane (clamped to [0, N-1]). Default 2. */
        ri?: number;
        /** Slots reserved for background (clamped to [0, N-1-Ri]). Default 2. */
        rb?: number;
      };
    };
    /**
     * Test-Runner Concurrency Bound — host-wide vitest-root cap (the spawn
     * cap's sibling; docs/specs/test-runner-concurrency-bound.md §2.9).
     * CAVEAT (§2.6/§2.7 no-lie constraint): this block tunes the ROUTE's
     * report + server-launched tooling ONLY — NOT the chokepoint. The vitest
     * globalSetup runs in a bare test process that cannot know which agent's
     * config to read, so setting `enabled:false` here does NOT disable the
     * bound: the sole chokepoint kill switch is env
     * `INSTAR_HOST_TEST_SEMAPHORE=off`, and the host-uniform authority for
     * caps/posture is the tuning file `~/.instar/host-test-runner-tuning.json`
     * (env `INSTAR_HOST_TEST_MAX` etc. are per-process overrides). The
     * GET /test-runner-limiter route likewise resolves cap/posture through
     * the chokepoint's resolvers, never from these values.
     */
    testRunnerCap?: {
      enabled?: boolean;
      /** Suite-lane concurrency (mirrors the code default 1). */
      maxConcurrent?: number;
      /** Background-class suite-lane acquire budget in ms (mirrors the code default 120000). */
      acquireWaitMs?: number;
    };
  };
  /**
   * Agent-level set of frameworks this install actively uses. Drives
   * which framework-specific migration steps run on update: a
   * codex-cli-only install should not receive `.claude/`-specific
   * scaffolding it will never use. When unset or empty, defaults to
   * `['claude-code']` — the historical behavior, so existing and
   * dual-framework installs are unaffected. Set to `['codex-cli']`
   * for a Codex-only agent, or `['claude-code','codex-cli']` for a
   * dual-runtime install. (Mirrors FrameworkParitySentinel's
   * `enabledFrameworks`; this is the persisted, operator-settable
   * source of truth the migrator reads.)
   */
  enabledFrameworks?: ('claude-code' | 'codex-cli' | 'gemini-cli' | 'pi-cli' | 'grok-build' | AntigravityCliFramework)[];
  /** Job scheduler config */
  scheduler: JobSchedulerConfig;
  /**
   * Test-agent leak guard (docs/specs/test-agent-leak-guard.md). Recorded by
   * `instar init` when it created this agent in a temporary folder or under a
   * sandboxed HOME (or with --expires-in). Once expiresAt passes, the server
   * and lifeline remove this agent's own autostart and exit for good.
   */
  throwawayAgent?: {
    createdAt: string;
    expiresAt?: string;
    reasons?: string[];
  };
  /**
   * Install-time autostart posture. `autoInstall: false` (recorded by a
   * non-interactive `instar init` without --autostart) stops the server and
   * lifeline startup self-heals from installing or regenerating the autostart
   * unit on their own. `instar autostart install` is the explicit request and
   * sets it back to true.
   */
  autostart?: {
    autoInstall?: boolean;
    reason?: string;
  };
  /** Registered users */
  users: UserProfile[];
  /** Messaging adapters to enable */
  messaging: MessagingAdapterConfig[];
  /**
   * Test-only fixtures (docs/specs/throwaway-owner-chat.md). `throwawayOwnerChat.enabled` asks for the
   * stand-in owner chat; it is honoured only on a throwaway agent in a temporary folder with no owner,
   * no messaging adapter and no other machine. Absent everywhere by default.
   */
  liveTest?: { throwawayOwnerChat?: { enabled?: boolean } };
  /**
   * Operator config for the outbound Messaging Tone Gate, read LIVE via the
   * gate's config getter (no restart needed). TOP-LEVEL by necessity:
   * `messaging` is an array of adapter configs, so the historically-documented
   * `messaging.toneGate.*` location was structurally unreachable — no config
   * could ever set it (the 2026-07-24 candidate-body wiring gap).
   */
  toneGate?: {
    /** Kill-switch for fail-closed-on-provider-exhaustion (default true). */
    failClosedOnExhaustion?: boolean;
    /** Fail-direction policy: 'always' (default) | 'tiered' (opt-in) | 'never'. */
    failClosedMode?: 'always' | 'tiered' | 'never';
    /** Soak flag for 'tiered' — log would-deliver without delivering. */
    toneTierDryRun?: boolean;
    /** Opt-in candidate-body capture for decision-quality benchmarking. */
    recordCandidateBody?: boolean;
    /**
     * Replay-input capture: the scrubbed prompt parts under the provenance row's
     * machine-local field, so a decision can be rebuilt exactly. Unset = live on
     * development agents, dark on the fleet.
     */
    replayInput?: { enabled?: boolean };
    /**
     * B26_WAITING_ASK_UNLINKED (docs/specs/waiting-on-you-links.md): a reply that refers to
     * something the agent is waiting on the person for must carry the ask's link and a
     * restatement. Advisory nudge. Unset = live on development agents, dark on the fleet.
     */
    waitingAskLinks?: { enabled?: boolean };
    /** Try a subscription-only balanced review first. Unset follows development-agent status. */
    strongCheck?: { enabled?: boolean };
    /** Before a reply goes out, one short question on the Claude or Codex subscription: does it only correct an earlier message? Unset = on for every agent; where strongCheck runs, only when its model gives no answer in time. `false` turns it off. */
    correctionCheck?: { enabled?: boolean };
    /** sibling-machine-reach (CMT-2073): the outbound check sees what the agent's OTHER machines hold. Unset = live on development agents, dark on the fleet. */
    siblingReach?: { enabled?: boolean };
  };
  /**
   * L0 zombie-free delivery invariant arm flag (drive12 UX-first enforcement
   * spec, Increment 1). When true, outbound recovery queues enforce their
   * per-class max age at DEQUEUE time (policy: src/data/outbound-queue-expiry.json;
   * a class's maxAgeHours 0 ⇒ no expiry). DARK by default — the test agent
   * (Codey) arms first per the maturation ladder.
   */
  outboundQueueExpiry?: { enabled?: boolean };
  /** Monitoring config */
  monitoring: MonitoringConfig;
  /**
   * Claude Code hook wiring (docs/specs/native-hook-events.md).
   * `nativeEventReporter.enabled` (default FALSE): replace the
   * hook-event-reporter.js command entry on the 7 reporting events with native
   * `type: "http"` hooks (no process per event). Takes effect at the next
   * server restart (boot reconcile) or update; new sessions only. Kept as
   * command entries below Claude Code 2.1.310, when the version is unreadable,
   * or when the server is not listening on loopback.
   */
  hooks?: { nativeEventReporter?: { enabled?: boolean } };
  /** Feature-rollout reconciler config (docs/specs/RELEASE-READINESS-VISIBILITY-SPEC.md §4.3
   *  Layer C). Off by default — flips on to scan against canonical `main`
   *  instead of the local working tree (which silently misses freshly-merged
   *  specs when the developer's branch doesn't contain them). On any failure
   *  the scan gracefully falls back to the local scan + emits a degradation
   *  event; never throws into boot. */
  featureRollout?: {
    /** Master kill switch for the canonical-ref scan (default: false). */
    canonicalRefScan?: boolean;
    /** Git remote name to fetch canonical `main` from (default: the same as
     *  releaseReadiness.canonicalRemote, falling back to auto-detection). */
    canonicalRemote?: string;
    /** Bounded canonical-fetch timeout (ms) (default: 30_000). */
    fetchTimeoutMs?: number;
  };
  /** Auth token for API access (generated during setup) */
  authToken?: string;
  /** PIN for dashboard web access (simpler than authToken, used for mobile/remote login) */
  dashboardPin?: string;
  /** Server-managed revocation generation, atomically coupled to each PIN write. */
  dashboardPinGeneration?: string;
  /** Security hardening knobs (dashboard-pin-throttle.md + dashboard-scoped-session-token.md). */
  security?: {
    /** identity-security piece 2b: the owner record on this machine. Default ON (it grants nothing by itself);
     *  `enabled: false` stops it: GET /owner-record answers 503 and no owner-record mesh traffic runs. */
    ownerRecord?: { enabled?: boolean };
    /** SEC-170 (docs/specs/pool-wide-pin-budget.md): divide the agent's unknown-browser PIN budget (20 per
     *  5 minutes) into fixed per-machine shares. File-only (security is never API-patchable); omitted means
     *  on for a development agent, off on the fleet (resolveDevAgentGate). */
    pinBudget?: { poolWide?: boolean };
    /** Dashboard PIN brute-force throttle + known-browser bypass + owner alert. Default ON. */
    pinThrottle?: {
      enabled?: boolean;
      softFailures?: number;
      markedSoftFailures?: number;
      markedAbuseCap?: number;
      baseMs?: number;
      maxBackoffMs?: number;
      windowMs?: number;
      globalFailureBudget?: number;
      coarseFailureBudget?: number;
      alertCooldownMs?: number;
      maxSources?: number;
      /** TTL of the prior-unlock cookie (ms). Default 30 days. */
      markerTtlMs?: number;
    };
    /** SEC-002b: unlock returns a scoped, revocable dashboard session token instead of the master.
     *  Ships DARK (enabled defaults false) until the full live dashboard proof passes. */
    dashboardScopedToken?: {
      enabled?: boolean;
      ttlMs?: number;
      absoluteMaxMs?: number;
      maxTokens?: number;
    };
    /** SEC-018: sensitive MCP handlers (thread delete; trust elevation later) require a
     *  Face-ID owner-presence approval (docs/specs/owner-approved-sensitive-action.md).
     *  Ships DARK — absent/false = today's isLocal behaviour. */
    ownerApprovedActions?: {
      enabled?: boolean;
      /** Approval TTL (ms) from the owner's tap to the handler's use. Default 5 min. */
      approvalTtlMs?: number;
    };
  };
  /** Relationship tracking config */
  relationships?: RelationshipManagerConfig;
  /** Feedback loop config */
  feedback?: FeedbackConfig;
  /** Dispatch (intelligence broadcast) config */
  dispatches?: DispatchConfig;
  /** Git backup config (opt-in for standalone agents) */
  /** docs/specs/recommended-services.md: setup recipes this agent is proving. Only a test agent or the development agent sets it. */
  recommendedServices?: {
    provingRecipes?: string[];
    /** The first list of recommended services, sent once per service after a delivered first result. */
    offers?: {
      /** Defaults to on only for agents marked at creation. */
      enabled?: boolean;
      /**
       * Rollout step 5 of recommended-services.md: existing agents (created before the offer shipped) stay out of the
       * first list until this is true. Then this agent's owner is marked migration-complete at the next offer tick,
       * and the first list follows the same rule as a new agent's (after a delivered first result, once).
       */
      existingAgents?: boolean;
    };
    /**
     * Rollout step 4 of recommended-services.md: after a no, ask again only when a real problem shows up that the
     * service would fix (deterministic table, cool-offs, one a day). False records and sends nothing. Not set: on for an agent
     * created with the first list, off for one created before.
     */
    reoffers?: {
      enabled?: boolean;
    };
  };
  /**
   * Sending email to the owner (docs/specs/backup-email-sending.md). Email only works after the owner's yes and the
   * recipe's proof, so this block is optional. `enabled: false` drains the outbox to the topics and stops sending.
   */
  email?: {
    enabled?: boolean;
    /** How long a Resend send is watched for delivery before it falls back (default 30, at most 60). */
    statusWindowMinutes?: number;
    /** Transport timeout (default 15, 5 to 60). */
    transportTimeoutSeconds?: number;
    /** How often the plain fallback line is repeated per cause (default once a day, never more than hourly). */
    fallbackLineEvery?: 'hour' | 'day';
    /** The agent's email day timezone; defaults to the one recorded on the owner's yes. */
    timezone?: string;
  };
  gitBackup?: {
    /** Whether git backup is enabled. Defaults to true if .git/ exists, false otherwise. */
    enabled: boolean;
    /** Git remote name (default: "origin") */
    remote?: string;
    /** Auto-push after commits (default: true) */
    autoPush?: boolean;
    /** How often to run the git-sync job in minutes (default: 60). Set to 0 to disable. */
    syncIntervalMinutes?: number;
  };
  /** Update configuration */
  updates?: UpdateConfig;
  /**
   * Bounded Accumulation retention (Increment 2). Per-store retention enablement —
   * ships DARK (each store defaults disabled); enabling a store opts it into the
   * standard's bounded retention. Spec: docs/specs/bounded-accumulation-standard.md.
   */
  storage?: {
    retention?: {
      /** The 256MB token-ledger SQLite store. enabled:false (dark) by default. */
      tokenLedger?: { enabled?: boolean; maxAgeMs?: number };
    };
  };
  /** Publishing (Telegraph) config */
  publishing?: PublishingConfig;
  /** Cloudflare Tunnel config */
  tunnel?: TunnelConfigType;
  /**
   * Subscription & Auth Standard P1.3 — multi-account quota-aware scheduler.
   * All optional; absence preserves today's single-account behaviour.
   */
  subscriptionPool?: {
    /** Optional expiring ordered placement for new headless Sol helpers and Sol reviews. */
    routineCodexPlacement?: import('./routineCodexPlacement.js').RoutineCodexPlacementConfig;
    /** Bounded autonomous repair for corroborated Claude Code and Codex sign-in failures.
     *  Absent/off stays dark. `unattended` requires exact identity opt-in. */
    assistedRelogin?: {
      enabled?: boolean;
      mode?: 'observe' | 'approval' | 'unattended';
      dryRun?: boolean;
      tickMs?: number;
      maxAttempts?: number;
      retryBaseMs?: number;
      allowedScopes?: string[];
      unattendedPolicy?: {
        /** Exact subscription emails allowed to repair without a dashboard approval. */
        identities?: string[];
        /** Evidence floor per exact account/provider/machine path. Default 10. */
        minimumSuccessfulRepairs?: number;
        /** Age of the oldest successful repair required in days. Default 30. */
        minimumEvidenceDays?: number;
      };
      /**
       * Monotonic write counter for this block (spec one-tap-unattended-repair §1). Incremented by
       * every operator write (local configure, configure-pool, configure-with-mandate) and folded
       * into the block's revision so A→B→A content still gets a new revision. Missing ⇒ 0.
       */
      generation?: number;
      /** Optional attention-routing topic. Omit to use the configured attention hub. */
      approvalTopicId?: number;
      /**
       * Remind the operator ONCE when an approval-mode repair has waited this many hours for its
       * tap (CMT-1541). Absent ⇒ 4; 0 turns the reminder off. Delivered on the same attention row
       * as the first notice (Quiet-by-Default applies) and never during `slowRetry.quietHours`.
       * Signal only: it never approves a repair.
       */
      approvalReminderHours?: number;
      /**
       * Who chooses each sign-in step (spec agent-driven-relogin): `agent` = a model reading the
       * page's floor-filtered controls; `closed` = the fixed page-class table; `agent-session` = one
       * short-lived agent session follows /subscription-signin section 3 like a person (spec
       * skill-driven-signin-repair; macOS only — off macOS it resolves to the existing driver).
       * Every path honors `mode` the same way: `unattended` skips the tap only for an opted-in,
       * floor-clearing identity. Omitted ⇒ `agent-session` on a macOS development agent,
       * otherwise the development-agent gate (agent on a development agent, closed on the fleet).
       */
      navigation?: 'agent' | 'closed' | 'agent-session';
      /**
       * Slow automatic retry of a FAILED repair while its sign-in incident stays open (spec
       * relogin-unattended-agent-session-and-slow-retry). Absent ⇒ on: first retry 6 h after the
       * failure, later ones 24 h apart, at most 3 per incident. Safety refusals and operator
       * cancels are never retried. `enabled: false` turns it off.
       */
      slowRetry?: { enabled?: boolean; delaysMs?: number[]; maxRetries?: number;
        /** Local hours in which an approval re-offer is never sent (default 23 → 8); `null` disables. */
        quietHours?: { startHour: number; endHour: number } | null };
      /**
       * Last-resort model for the repair's own model calls (spec relogin-last-resort-model): a
       * lightweight model over an Anthropic API key the operator placed in the vault under
       * `keyName` (default `relogin_last_resort_anthropic_api_key`). Placing the key is the
       * consent to spend; `ANTHROPIC_API_KEY` and `intelligenceProvider` are never read. Used only
       * after the shared provider failed or is absent, and only for the repair. With it available,
       * an agent-session repair with no other healthy account on the machine drives the server-side
       * browser path instead of waiting on the operator. Absent ⇒ on when the key exists; off with
       * `enabled: false`. `model` is a tier (`fast` = haiku, the default; `balanced`; `capable`);
       * the call runs `claude -p` with the key in the child's environment only, in a dedicated
       * empty config home under the state dir. Caps default to 60 calls per drive and 300 per day.
       */
      lastResort?: { enabled?: boolean; keyName?: string; model?: string; maxCallsPerDrive?: number; maxCallsPerDay?: number };
    };
    /** Soft binding-window utilization % above which an account is "at pressure"
     *  and excluded from proactive selection (default 90). */
    swapSoftThresholdPct?: number;
    /** Live codex quota reads via `codex app-server` (zero token/quota spend;
     *  the same call the codex /status screen makes). ON by default — every
     *  failure falls back to the rollout-tail reader, so `false` only forces
     *  the old rollout-only behaviour. */
    codexLiveQuota?: boolean;
    /**
     * Accounts whose level is also read with their own long-lived token (`claude setup-token`): the
     * account id and the name of the entry in this machine's vault. Names only, never a token. Stands
     * here and not in the pool entry, so it stays on this machine. Absent = no such reading.
     * `startsSessions: true`: new sessions of the account also start with it, not with the stored sign-in.
     */
    setupTokens?: Array<{ accountId: string; vaultName: string; createdOn?: string; startsSessions?: boolean }>;
    /**
     * Quota pacing, step 1 (docs/specs/quota-pacing-forecast.md): a durable history of every
     * quota reading and a read-only forecast (GET /quota-pacing). Enabled by default. Set enabled to false
     * to disable history and the forecast. This does not enable account selection.
     */
    pacing?: {
      enabled?: boolean;
      /**
       * Quota pacing, step 2 (docs/specs/quota-pacing-account-choice.md): account choice reads
       * each limit window as it stands now (paired weekly deadlines, the Fable window for Fable
       * launches, unmeasured never counted as room) and logs one shadow row per placement.
       * OMITTED from defaults: resolved through the dev-agent gate (on for development agents,
       * off for the fleet); an explicit value always wins.
       */
      windowAwareChoice?: boolean;
    };
    /** DARK by default: when true, a RateLimitSentinel escalation on a
     *  pool-managed session auto-swaps it to another account. Opt-in (auto-
     *  swapping live sessions is real authority — tier-2). */
    autoSwapOnRateLimit?: boolean;
    /** DARK by default: when true, new claude-code session spawns launch under
     *  the optimal pool account's config home (scheduler-picked) and are tagged
     *  with `subscriptionAccountId`. This is the prerequisite that makes
     *  auto-swap functional (a session must carry which account it's on for the
     *  swap engine to move it). Unset → spawns use the default config (no-op). */
    pinSessionsToPool?: boolean;
    /**
     * Usage-wall rescue (docs/specs/usage-wall-rescue.md) — ON by default
     * (operator-approved 2026-11-04). The one switch for: a session that sits
     * at its account's usage wall is moved to an account with room and
     * continues (tagged OR untagged sessions); new claude-code spawns are
     * tagged with a pool account so no session rides the default login
     * untagged; a spawn never lands on a default login the pool knows is
     * walled. EFFECTIVE only while the pool holds 2+ usable accounts of the
     * session's framework — with 0 or 1 nothing changes. An explicit
     * `autoSwapOnRateLimit: false` turns the wall swap off; an explicit
     * `pinSessionsToPool: false` limits spawn tagging to the walled-default
     * guard. Read live.
     */
    wallRescue?: {
      /** Default true. `false` turns the whole rescue off. */
      enabled?: boolean;
    };
    /**
     * DARK by default: the PRE-LIMIT swap. When enabled, the ProactiveSwapMonitor
     * moves a session OFF an account that crosses `thresholdPct` on its binding
     * window BEFORE it walls — vs. the reactive `autoSwapOnRateLimit`, which only
     * fires AFTER the wall. Same authority as the reactive swap (it moves live
     * sessions), earlier trigger → opt-in. Covers untagged sessions too by
     * resolving the default-config login (so the primary interactive session is
     * swap-visible instead of wedging at the wall).
     */
    proactiveSwap?: {
      /** Master switch. Default false (dark). */
      enabled?: boolean;
      /** Measured binding-window utilization % that triggers a pre-emptive swap.
       *  Default 80 — below the real wall to absorb poll-lag (measured trails
       *  real ~5%), so the swap completes with margin. */
      thresholdPct?: number;
      /** Refresh the poll before deciding when an at-risk account is within this
       *  many points of the threshold (catch a fast burn between baseline polls).
       *  Default 15. */
      watchMarginPct?: number;
      /** Max sessions swapped per evaluation cycle (storm guard). Default 3. */
      maxSwapsPerCycle?: number;
      /** Per-session cooldown (ms) after a successful swap. Default 600000 (10m).
       *  SUBSUMED by antiThrash.dwellMs when the brakes are live (kept working
       *  for back-compat while antiThrash is dark/dry-run — spec §9). */
      cooldownMs?: number;
      /** Monitor tick cadence (ms). Default 180000 (3m). */
      tickMs?: number;
      /** Q3-safe rescue for untagged/default sessions. Instead of mutating the
       * live session binding, exchange the freshest eligible account into the
       * default credential slot. DEV-GATED and dry-run-first. */
      defaultSlotRepoint?: {
        /** Deliberately omitted by default; resolved through resolveDevAgentGate. */
        enabled?: boolean;
        /** Exact would-flip audit/log only. Default true. */
        dryRun?: boolean;
      };
      /**
       * swap-continuity-antithrash §3/§7 — anti-thrash brakes on the proactive
       * swap. An ABSENT block resolves `enabled:true, dryRun:true` (dry-run
       * ledger rows, zero decision change) on any install that opted into
       * proactiveSwap — the soak is the default, never a silent skip. All
       * knobs read LIVE per tick (§7.1). All numeric reads use `??` (zero is
       * a legal disable for several).
       */
      antiThrash?: {
        /** Brakes bind decisions when true AND dryRun false. Default true. */
        enabled?: boolean;
        /** Log would-refuse/would-defer rows, change nothing. Default true. */
        dryRun?: boolean;
        /** Target ceiling = thresholdPct − this (default 15 → ceiling 65%). */
        targetHeadroomPct?: number;
        /** source − target must be ≥ this many points (default 15). */
        minImprovementPct?: number;
        /** Per-session dwell after ANY account swap (default 2700000 = 45m). */
        dwellMs?: number;
        /** Reversal-detection window (default 1800000 = 30m). */
        reversalWindowMs?: number;
        /** T1: inversion-class increments within reversalWindowMs (default 2). */
        thrashBreakerThreshold?: number;
        /** Breaker suppression backoff (default 3600000 = 1h). */
        thrashBreakerBackoffMs?: number;
        /** T2 rotation detector: N proactive executions of one session… (default 3) */
        swapFrequencyThreshold?: number;
        /** …within this window (default 10800000 = 3h) opens the breaker. */
        swapFrequencyWindowMs?: number;
        /** all-hot / breaker heartbeat-row cadence (default 1800000 = 30m). */
        allHotHeartbeatMs?: number;
        /** Reactive hops per session per reversalWindowMs → ONE alert (default 2). */
        reactiveHopAlertThreshold?: number;
        /** §3.3 bound 0: a reading older than this is not a measurement
         *  (default 1800000 = 30m — 2× the quota poller's 15-min cadence). */
        quotaFreshnessMs?: number;
      };
      /**
       * Login-loss extension: a live, refreshable session whose source account
       * is explicitly `owner-relogin-required` may use the same anti-thrash and
       * SessionRefresh funnel even when quota is not high. `enabled` is omitted
       * from defaults so the development-agent gate decides; dryRun defaults
       * true and records only a would-swap.
       */
      loginLoss?: {
        enabled?: boolean;
        dryRun?: boolean;
      };
    };
    /**
     * swap-continuity-antithrash §4/§7 — Piece 2 (the in-flight work gate for
     * every session-killing mutation). The `enabled` KEY IS OMITTED from the
     * shipped config ON PURPOSE — omission routes it through the dev-agent
     * gate (live on a development agent, dark on the fleet); an explicit
     * `enabled: false` would pin it dark EVERYWHERE including dev (the #1001
     * anti-mechanism). `enabled` is restart-required (§7.1 — the gate wiring
     * into SessionRefresh is constructor-injected); dryRun + numeric knobs
     * are read live per evaluation.
     */
    swapContinuity?: {
      enabled?: boolean;
      /** Log would-defer/would-mitigate, change nothing. Default true. */
      dryRun?: boolean;
      /** Proactive deferral ceiling (default 1800000 = 30m) — at the ceiling
       *  the intent is DROPPED (the wall wins; the reactive floor exists). */
      deferralCeilingMs?: number;
      /** Reactive grace bound (default 120000 = 2m) — the swap proceeds at
       *  the FIRST not-busy observation, and always at the deadline. */
      reactiveGraceMs?: number;
      /** Busy re-check cadence inside a grace window (default 10000). */
      recheckMs?: number;
      /** Busy-deferral escalation (default 95): once a session's busy episode
       *  has been deferred a full deferralCeilingMs and its account is at or
       *  over this measured %, the proactive swap executes through the
       *  reactive-swap class (bounded grace, then mitigations) instead of
       *  being dropped again. Above 100 disables it. */
      wallEscalationPct?: number;
    };
    /** P2.1 enrollment wizard knobs (all optional). */
    enrollment?: {
      /** Per-framework login command override (defaults: claude-code →
       *  `claude auth login`, codex-cli → `codex login --device-auth`). See
       *  DEFAULT_ENROLL_LOGIN_COMMANDS in FrameworkLoginDriver.ts for the full map
       *  and why device-code frameworks must pass `--device-auth`. */
      loginCommands?: Record<string, string>;
      /** Auto-reissue sweep cadence in ms (default 300000 = 5 min). */
      reissueSweepMs?: number;
    };
    /**
     * DARK + dry-run by default (DARK_GATE_EXCLUSIONS, category 'destructive' —
     * it WRITES OAuth credentials between config homes). Live credential
     * re-pointing: rebalance which account's credential sits in a config home a
     * session already reads — restartless, picked up on the next API call (no
     * session restart). Spec: docs/specs/live-credential-repointing-rebalancer.md.
     * Increment A ships the swap-primitive + ledger + identity-oracle + manual
     * levers; the autonomous drain balancer is Increment B. Going live requires a
     * deliberate `enabled:true` AND `dryRun:false` flip (the two-flag gate).
     */
    credentialRepointing?: {
      /** Master switch. Default false (dark, for EVERYONE incl. dev). */
      enabled?: boolean;
      /** When true, the balancer/levers run the full decision loop and AUDIT what
       *  they WOULD do, but perform zero keychain/config writes. Default true. */
      dryRun?: boolean;
      /** When false, the manual levers (POST /credentials/swap|set-default|
       *  restore-enrollment) refuse with a named reason. Default true (the levers
       *  are still gated by `enabled`/`dryRun` above). */
      manualLeversEnabled?: boolean;
      /** §0.g force budget: max FORCED (`force:true`) manual swaps per rolling
       *  window. The `force:true` bypass of the per-pair cooldown carries its OWN
       *  bounded budget so it is not the one uncapped bypass left in the spec.
       *  Default 10 (generous under single-operator autonomy). */
      maxForcedManualSwapsPerWindow?: number;
      /** §0.g force-budget rolling window length ms. Default 3600000 (1h). */
      forcedManualSwapWindowMs?: number;
      /** Balancer knobs (Increment B); all clamped at read-time. Present here so
       *  the config shape is stable from Increment A. */
      balancer?: {
        /** Pass cadence ms; clamp [60000, 3600000]. Default 300000 (5 min). */
        passIntervalMs?: number;
        /** High-water utilization % for wall-avoidance; clamp [50,99]. Default 85. */
        highWaterPct?: number;
        /** Critical mark % for the wall-override; clamp [85,99]. Default 95. */
        criticalPct?: number;
        /** Max forced (wall-override) swaps per pass; clamp [1, N-slots]. Default 1. */
        maxForcedSwapsPerPass?: number;
        /** Min score delta to justify a non-forced move; clamp [0,1000]. Default 10. */
        minScoreDelta?: number;
      };
    };
  };
  /** Secret handling config */
  secrets?: {
    /**
     * When true (default), a submitted Secret Drop is persisted store-first to
     * the durable, AES-256-GCM encrypted SecretStore the instant it is received —
     * so it survives session restart / compaction / cross-machine handoff instead
     * of living only in the in-memory `received` map. The agent retrieves from the
     * durable copy transparently and a successful `?consume=true` deletes it.
     * Set false to revert to in-memory-only (pre-2026-06-04) behavior.
     */
    persistDrops?: boolean;
    /**
     * Force the SecretStore master key to the per-agent file key
     * (.instar/machine/secrets-master.key), skipping the OS keychain.
     * The keychain entry is MACHINE-GLOBAL (shared by every agent/process on the
     * box) — a SecretStore constructed against a fresh stateDir with no file key
     * generates a new key and silently overwrites that global entry, breaking
     * every other store encrypted with the old key (2026-06-05 incident: an
     * integration test did exactly this). Tests MUST set this true; production
     * defaults to keychain-first for backward compatibility.
     */
    forceFileKey?: boolean;
  };
  /** Request timeout in milliseconds (default: 30000) */
  requestTimeoutMs?: number;
  /** Instar version (from package.json) */
  version?: string;
  /** Safety configuration for autonomous operation */
  safety?: SafetyConfig;
  /** Evolution system configuration */
  evolution?: EvolutionManagerConfig;
  /** Multi-machine coordination config */
  multiMachine?: MultiMachineConfig;
  /**
   * Owner-dark ladder user-facing bounds (ownership-gated-spawn-and-judgment-
   * within-floors spec §3.3). Not feature flags — the ladder activates with
   * `multiMachine.sessionPool.ownershipGatedSpawn`.
   */
  ownerDarkLadder?: {
    /** Silence ceiling: first held/refused message → real answer or rung-3 notice. Default 600000 (10 min). */
    maxUserSilenceMs?: number;
    /** Per-machine cap on concurrent rung-1 holds; over-cap → rung 3 immediately. Default 20. */
    maxConcurrentHolds?: number;
    /** Per-topic cooldown between rung-3 notices. Default 1800000 (30 min). */
    noticeCooldownMs?: number;
  };
  /**
   * Judgment-call decision provenance (ownership-gated-spawn §3.5) + the
   * LLM-Decision Quality Meter's `uniformSeam`/`quality` blocks nested here
   * (llm-decision-quality-meter §5.7). Retention/sampling/tuning knobs ONLY —
   * the redaction contract (write-time credential scrub, contextFull
   * machine-local, redaction-by-field-omission at readRedacted, the §5.2
   * serve-discipline clamps) is an invariant in code, never config.
   */
  provenance?: {
    /** Day-file retention. Default 14. */
    retentionDays?: number;
    /** Deterministic sampling for non-arbiter rows, [0,1]. Default 1.0 (0.1 from Increment 2). */
    deterministicSampling?: number;
    /**
     * The uniform provenance seam at the router settlement point
     * (llm-decision-quality-meter §5.1/§5.7). Observe-only side write — never
     * gates/blocks/delays the decision call.
     */
    uniformSeam?: {
      /**
       * OMIT-REQUIRED (never seeded by ConfigDefaults/migrateConfig): resolves
       * via `resolveDevAgentGate` — LIVE on a development agent, DARK on the
       * fleet. An explicit value always wins.
       */
      enabled?: boolean;
      /**
       * Default TRUE even on a dev agent: metadata-only would-write logs; ALL
       * durable writes (provenance JSONL + SQLite quality/outcome rows) are
       * suppressed until a deliberate `dryRun: false` flip (§5.2/§5.7).
       */
      dryRun?: boolean;
    };
    /** Decision-quality substrate tuning knobs (llm-decision-quality-meter §5.5/§5.7). All unseeded — inline defaults. */
    quality?: {
      /** `decision_quality` + `decision_outcomes` retention. Default 90 (outcomes floored at 30d in code). */
      decisionRetentionDays?: number;
      /** `decision_quality_rollup` retention. Default 90. */
      rollupRetentionDays?: number;
      /** Grading-pass global row ceiling per run. Default 200. */
      maxDecisionsPerPass?: number;
      /** Evidence-rule window (hog rules). Default 6. A change mints new ruleId versions (§5.4.5). */
      evidenceWindowHours?: number;
      /** Grading slack added to carrier retention (≥ 2× the job cadence). Default 2. */
      gradingSlackHours?: number;
      /** wired-but-silent runtime-flag threshold (llm-kind calls in-window). Default 20. */
      wiredSilentMinCalls?: number;
      /** Below this graded-decision count an aggregate is served with `insufficient-evidence: true`. Default 20. */
      minSampleForRates?: number;
    };
  };
  /**
   * Benchmark-Divergence Detector (docs/specs/benchmark-divergence-detector.md
   * §Config surface). Observe-only detector comparing real grade-rates to the
   * mirrored INSTAR-Bench predictions. Ships DARK on the fleet, live-in-dryRun
   * on a development agent.
   */
  benchmarkDivergence?: {
    /**
     * OMIT-REQUIRED (never seeded by migrateConfig): resolves via
     * `resolveDevAgentGate` — LIVE on a development agent, DARK on the fleet.
     * An explicit value always wins.
     */
    enabled?: boolean;
    /** Default TRUE (FD13): dryRun = ZERO detector-owned durable writes (no
     *  findings, no watermark, no history; would-analyze summaries logged). */
    dryRun?: boolean;
    /** FD3 base divergence threshold. Default 0.15. */
    divergenceThreshold?: number;
    /** Graded-sample floor; falls through to provenance.quality.minSampleForRates (20). */
    minSampleForRates?: number;
    /** FD2 unsettled-stream bound over decided_total. Default 0.5. */
    maxUnknownShare?: number;
    /** FD2 pool-merged orphan-share bound. Default 0.10. */
    maxOrphanShare?: number;
    /** A day is matured when day ≤ today − this (FD7). Default 2. */
    analysisMaturityLagDays?: number;
    /** Analysis cadence (±10% jitter, FD8). Default 24. */
    analysisCadenceHours?: number;
    /** Rolling-window length in matured days (FD7). Default 35. */
    maxDaysPerAnalysis?: number;
    /** FD1 mirror location relative to the project root. Default src/data/benchmarkPredictions.json. */
    mirrorPath?: string;
    /** Mirror age beyond this ⇒ stale-mirror suppression (FD4). Default 30. */
    mirrorStalenessMaxDays?: number;
    /** decision_quality_rollup_by_model retention (its OWN knob — P19). Default 180. */
    byModelRetentionDays?: number;
    /** Consecutive non-actionable verdicts before chronic:true (FD8). Default 3. */
    chronicCycles?: number;
    /** FD11 per-key history cap (first row retained permanently). Default 50. */
    maxHistoryPerKey?: number;
    /** FD9 per-peer aggregate-row ceiling (hard absolute cap 10000). Default 10000. */
    maxAggregateRowsPerPeer?: number;
    /** FD9 new-finding-key ceiling per pass (excess → one unmapped-flood finding). Default 200. */
    maxNewFindingKeysPerPass?: number;
  };
  /**
   * Constitutional ceilings carried by ratified standards (three-standards-
   * enforcement spec). Read by watchers/lints; a missing/non-numeric value
   * fails CLOSED (escalate-sooner).
   */
  standards?: {
    selfHealBeforeNotify?: {
      /** Recoverable-latency ceiling in SECONDS (converged value 300 = "300s"). */
      recoverableLatencyCeiling?: number;
    };
  };
  /** Agent type -- standalone lives at ~/.instar/agents/<name>/, project-bound lives in a project */
  agentType?: AgentType;
  /** User registration policy */
  userRegistrationPolicy?: UserRegistrationPolicy;
  /** Agent autonomy configuration */
  agentAutonomy?: AgentAutonomyConfig;
  /** External operation safety — gate, sentinel, trust */
  externalOperations?: ExternalOperationsConfig;
  /** Recovery key for admin self-recovery */
  recoveryKey?: RecoveryKeyConfig;
  /** Registration contact hint for rejected users */
  registrationContactHint?: string;
  /** Onboarding configuration — controls what data is collected during user registration */
  onboarding?: OnboardingConfig;
  /** Adaptive Autonomy — unified autonomy profile that coordinates all subsystems */
  autonomyProfile?: AutonomyProfileLevel;
  /** Multi-session autonomy — concurrent per-topic autonomous jobs */
  autonomousSessions?: {
    /** Max concurrent autonomous jobs (default 5). New starts beyond this are refused. */
    maxConcurrent?: number;
    /**
     * Tell the operator, once, in the run's own topic when a registered run is
     * still 'preparing' a few minutes after it started (it is not running and
     * nothing revives it). Default on; `enabled: false` silences it.
     */
    preparingWatchdog?: { enabled?: boolean };
    /**
     * Codex autonomous-loop driver (codex/Claude parity). When enabled, the standing
     * codex Stop hook (`autonomous-stop-hook.sh --codex`, installed by installCodexHooks)
     * feeds the task list back so a `codex exec` session sustains a multi-turn autonomous
     * run instead of exiting after one turn — the codex analog of Claude's Stop-hook loop.
     * Ships DARK (default `enabled: false`): while off, the standing hook exits immediately
     * (no behavior change for any codex session), so this is a pure dark-launch flag.
     * Rollback = set `enabled: false` (instant, no redeploy). Claude autonomous mode is
     * unaffected either way (its loop hook is registered separately into settings.json).
     */
    codexLoopDriver?: {
      enabled?: boolean;
    };
    /**
     * Bounded continuation of ordinary Codex interactive work from an explicit
     * per-topic task ledger. Separate from autonomous jobs; on by default.
     */
    codexTaskContinuation?: {
      enabled?: boolean;
      /** Separate dark gate for truthful pre-admission autonomous continuation. */
      preparationCarrierEnabled?: boolean;
      maxDurationSeconds?: number;
      maxContinuations?: number;
      auditRetentionDays?: number;
      auditMaxRows?: number;
    };
    /**
     * Gemini multi-turn loop-driver (need-gem-002; docs/specs/gemini-multi-turn-
     * loop-driver.md). When enabled, the GeminiLoopRunner can drive a gemini
     * mentee across turns via the native resume path (turn 1 one-shot establishes
     * a session; later turns re-spawn `gemini -r <handle>` so context restores
     * natively — no transcript re-send). Subscription auth is structural (reuses
     * the billing-env-stripping transport). Ships DARK (`enabled: false`); the
     * developmentAgent gate turns it on for dev agents only. Rollback = set
     * `enabled: false` (instant). Budget is gated by the shared QuotaTracker
     * spawn-admission signal; `maxConcurrent: 1` keeps handle capture unambiguous.
     */
    geminiLoopDriver?: {
      enabled?: boolean;
      /** Model for every turn (explicit -m bypasses the router classifier). */
      model?: string;
      /** Hard cap on turns per run (default 12). */
      maxTurns?: number;
      /** Min ms between turns, anti-spin (default 2000). */
      minTurnIntervalMs?: number;
      /** Max concurrent runs (default 1). */
      maxConcurrent?: number;
      /** Bounded in-memory run registry size (default 50). */
      maxRetainedRuns?: number;
      /** Per-turn gemini spawn timeout in ms (default 180000). */
      turnTimeoutMs?: number;
    };
    /**
     * Autonomous Completion Discipline (spec: AUTONOMOUS-COMPLETION-DISCIPLINE.md).
     * The structural enforcement of "don't stop a pre-approved autonomous run early."
     * Read in the stop-hook at the chokepoint (no restart needed to toggle `enabled`
     * or `judgeTimeoutMs`). Defaults seeded in ConfigDefaults.SHARED_DEFAULTS, so
     * applyDefaults backfills existing agents on update (Migration Parity). `enabled`
     * defaults `true` (operator-mandated, not dark) — flip to `false` for instant
     * rollback (reverts to the prior promise/condition + prior P13 path).
     */
    completionDiscipline?: {
      /** Master off-switch. Read in the hook; false reverts to pre-spec behavior. */
      enabled?: boolean;
      /** curl -m budget (ms) for a single judge call (default 35000). Distinct from the hook timeout. */
      judgeTimeoutMs?: number;
      /** Coarse rotation threshold (bytes) for logs/autonomous-hard-blocker.jsonl (default 1048576). */
      hardBlockerLogRotateBytes?: number;
      /** Consecutive judge failures that trip the circuit-breaker (default 3). */
      judgeFailBreakerThreshold?: number;
      /** Window (ms) over which consecutive judge failures are counted (default 600000). */
      judgeFailWindowMs?: number;
      /** Cooldown (ms) the breaker stays open after tripping (default 600000). */
      judgeFailCooldownMs?: number;
      /** Per-field clamp (chars) on the <hard-blocker> marker fields (default 500). */
      markerFieldMaxChars?: number;
      /** Real-check verification (ACT-152 / autonomous-completion-real-checks spec). */
      realCheck?: {
        enabled?: boolean;
        timeoutMs?: number;
        maxChars?: number;
        captureBytes?: number;
        failBreakerThreshold?: number;
        failWindowMs?: number;
        failCooldownMs?: number;
      };
      /**
       * Scope-Accretion Completion Discipline (spec: autonomous-scope-accretion-
       * completion.md). SNAPSHOT SEMANTICS: snapshotted server-side at run
       * registration — a mid-run edit here changes nothing for the running
       * session. The operator's LIVE mid-run lever is the PIN-gated
       * POST /autonomous/:topic/scope-accretion-override route (audited,
       * principal-verified); this flag governs FUTURE runs.
       */
      scopeAccretion?: {
        /** Default true (monotone-safe, operator-requested). */
        enabled?: boolean;
        /** Consecutive unchanged-set holds that trip the loud breaker (default 3, min 2). */
        breakerK?: number;
      };
    };
    /**
     * Server-side ceiling (ms) on a registered autonomous run's endAt —
     * POST /autonomous/register clamps endAt to now + maxDurationMs (default 48h).
     */
    maxDurationMs?: number;
  };
  /** Notification preferences for autonomy events */
  notifications?: NotificationPreferences;
  /** Response Review Pipeline (Coherence Gate) configuration */
  responseReview?: ResponseReviewConfig;
  /** Input Guard — cross-topic injection defense */
  inputGuard?: InputGuardConfig;
  /** Threadline relay — cloud relay connection for inter-agent communication */
  threadline?: ThreadlineConfig;
  /**
   * Agent identity (a2a-single-agent-identity). `adoption.enabled` is the FLEET-LIVE kill
   * switch for post-pairing adoption (§1.2): off, a joined identity-less machine stays
   * `identity-not-provisioned` and loud, and still yields the lease to a live sibling that holds
   * the identity (observing continues under the switch) — strictly better than minting.
   * The CLI (`instar identity adopt --from`) works regardless. Default true.
   */
  agentIdentity?: {
    adoption?: {
      enabled?: boolean;
    };
  };
  /** Dashboard configuration */
  dashboard?: DashboardConfig;
  /**
   * Telegram markdown formatter mode. Default `'legacy-passthrough'` —
   * byte-for-byte identical to pre-PR2 behavior (formatter bypassed; callsite
   * parse_mode preserved). Flip to `'markdown'` / `'plain'` / `'code'` / `'html'`
   * to enable formatting. See docs/specs/TELEGRAM-MARKDOWN-RENDERER-SPEC.md.
   * Hot-reloadable: the adapter/lifeline read the config on every send.
   */
  telegramFormatMode?: 'plain' | 'html' | 'code' | 'markdown' | 'legacy-passthrough';
  /** When true, lint issues return 422 / throw instead of just being logged. */
  telegramLintStrict?: boolean;
  /**
   * Free-text description of how outbound agent-to-user messages should be
   * written for this agent's user. Consumed by the MessagingToneGate's style
   * rule (B11_STYLE_MISMATCH). Generic by design — every agent's operator sets
   * their own preferred style without code changes. Examples:
   *   "ELI10 — write for a 10-year-old. Short sentences. Plain words."
   *   "Technical and terse. Prefer precise vocabulary."
   *   "Formal business-memo tone."
   * When undefined/empty the style rule does not apply (behavior unchanged).
   */
  messagingStyle?: string;
  /**
   * Optional override (ms) for how long the outbound tone/relevance gate may run
   * before the route fails it OPEN and delivers the message un-reviewed. Defaults
   * to OUTBOUND_GATE_REVIEW_BUDGET_MS in code, so existing agents get the fix with
   * no config change. Must stay below OUTBOUND_MESSAGING_TIMEOUT_MS (120s) — values
   * <= 0 or out of range fall back to the code default. See
   * docs/specs/outbound-gate-budget.md.
   */
  outboundGateReviewBudgetMs?: number;
  /** HMAC signing key for context file integrity verification (auto-generated, 32-byte hex) */
  contextSigningKey?: string;
  /** MoltBridge integration — trust network for agent discovery and credibility */
  moltbridge?: {
    enabled: boolean;
    apiUrl: string;
    autoRegister?: boolean;
    enrichmentMode?: 'manual' | 'cached-only' | 'auto';
    agentName?: string;
    platform?: string;
  };
  /** Integrated-Being ledger (cross-session coherence) — see docs/specs/integrated-being-ledger-v1.md */
  integratedBeing?: IntegratedBeingConfig;
  /**
   * BackupManager configuration override. Optional; all fields merge over
   * BackupManager's DEFAULT_CONFIG. `includeFiles` is set-unioned with
   * defaults (see {@link BackupConfig.includeFiles}) — this is how
   * migrators and users add extra paths to backups without displacing
   * identity/memory defaults.
   */
  backup?: Partial<BackupConfig>;
  /**
   * PR-REVIEW-HARDENING kill-switch and rollout phase. Default 'off'
   * (Phase A landing). Flipping to 'shadow' / 'layer1-2' / 'layer3'
   * activates progressively more pipeline enforcement — see
   * docs/specs/PR-REVIEW-HARDENING-SPEC.md §"Rollout plan".
   */
  prGate?: PrGateConfig;
  /**
   * PARALLEL-DEV-ISOLATION rollout phase. Default 'off' (no WorktreeManager
   * instantiated, sessions share one working tree). Flipping to 'shadow'
   * spins up the WorktreeManager and gives each topic session its own
   * isolated worktree — see docs/specs/PARALLEL-DEV-ISOLATION-SPEC.md.
   */
  parallelDev?: ParallelDevConfig;
}

// ── Parallel-dev isolation (PARALLEL-DEV-ISOLATION-SPEC) ────────────

export interface ParallelDevConfig {
  /**
   * Rollout phase.
   *   'off'      — no WorktreeManager; sessions share one working tree (legacy).
   *   'shadow'   — WorktreeManager active locally; sessions spawn in isolated
   *                worktrees.
   * The 'enforce' phase was deleted on 2026-12-08: no runtime code treated it
   * differently from 'shadow', and the push gate it named would hold merges
   * pipeline-wide without preventing a named real harm. A stale 'enforce' in an
   * old config still loads and behaves exactly as 'shadow' (it is not 'off').
   */
  phase: 'off' | 'shadow';
  /**
   * Allow the headless AES-GCM + scrypt flat-file fallback when no OS keychain
   * is reachable. When true, `INSTAR_WORKTREE_PASSPHRASE` (≥12 chars) must be
   * set in the server's environment. See WorktreeKeyVault K1.
   */
  headlessAllowed?: boolean;
  /**
   * Repos enrolled for OIDC-authenticated push-gate calls, e.g.
   * `[{ owner: 'JKHeadley', repo: 'instar' }]`. Empty = accept no OIDC tokens.
   */
  oidcEnrolledRepos?: Array<{ owner: string; repo: string }>;
  /** Maximum commit→push delay before a trailer nonce expires (seconds). */
  maxPushDelaySeconds?: number;
}

// ── PR-gate (PR-REVIEW-HARDENING-SPEC Phase A) ────────────────────

export interface PrGateConfig {
  /**
   * Rollout phase. 'off' returns 404 for every /pr-gate/* route.
   * 'shadow' | 'layer1-2' | 'layer3' progressively enable enforcement.
   */
  phase: 'off' | 'shadow' | 'layer1-2' | 'layer3';
  /** Machine ID that serves the authoritative pr-gate endpoints. */
  primaryMachineId?: string;
  /** Machine IDs paired for replication / cross-tunnel failover. */
  pairedMachineIds?: string[];
}

// ── Integrated-Being Ledger (v1) ────────────────────────────────────

/**
 * Configuration for the Integrated-Being ledger (per-agent shared state across
 * concurrent sessions). All fields are optional — defaults apply when absent.
 * See docs/specs/integrated-being-ledger-v1.md for the authoritative spec.
 */
export interface IntegratedBeingConfig {
  /** Master switch. Default: true. Gates endpoint registration, emitter
   *  registration, and backup inclusion. When false, all three are skipped. */
  enabled?: boolean;
  /** Outbound commitment classifier. Default: false (explicit opt-in). */
  classifierEnabled?: boolean;
  /** Retention for rotated archives. Default: 7 days. */
  retentionDays?: number;
  /** Fraction of prefilter-hits to LLM-classify (0..1). Default: 1.0. */
  classifierSampleRate?: number;
  /** Downstream paraphrase cross-check in outbound path. Default: true. */
  paraphraseCheckEnabled?: boolean;
  /** Per-agent salt for hashing untrusted counterparty names. Generated on
   *  first use; never rotated silently. */
  counterpartyHashSalt?: string;

  // ── v2 knobs (docs/specs/integrated-being-ledger-v2.md) ──────────
  /** Master v2 switch. Gates session-write endpoints, session registry,
   *  and dashboard additions. Default false — v2 ships dark for observation. */
  v2Enabled?: boolean;
  /** Enables POST /shared-state/resolve/:id user-facing resolution flow.
   *  Loader forces false when v2Enabled is false; auto-trues on first
   *  v2Enabled flip unless operator explicitly set false. */
  resolutionEnabled?: boolean;
  /** Per-session write rate (writes/min). Default 30. Returns 429. */
  sessionWriteRatePerMinute?: number;
  /** Per-agent global write ceiling (writes/min, summed across sessions).
   *  Default 100. */
  maxWritesPerMinuteGlobal?: number;
  /** Per-session cap on open commitments. Default 20. */
  openCommitmentsPerSession?: number;
  /** Per-session cap on passive-wait commitments. Default 3. */
  passiveWaitCommitmentsPerSession?: number;
  /** Absolute TTL for binding tokens (hours). Default 72. Past this,
   *  tokens are invalid regardless of refresh. */
  tokenAbsoluteTtlHours?: number;
  /** Rolling idle TTL for binding tokens (hours). Default 24.
   *  Absolute TTL still caps total lifetime. */
  tokenIdleTtlHours?: number;
  /** Days after last write that a session registration is retained.
   *  Default 7. */
  sessionBindingRetentionDays?: number;
  /** Mechanism-ref validation timeout (ms). Default 200. */
  mechanismRefValidateTimeoutMs?: number;
  /** Trust-tier lookup timeout (ms). Default 500. */
  trustTierLookupTimeoutMs?: number;
  /** Dispute-count threshold for rendering disputed status. Default 3. */
  disputeCountThreshold?: number;
  /** Disputes per session per hour cap. Default 10. */
  disputesPerSessionPerHour?: number;
  /** Dispute window (hours). Default 24. */
  disputeWindowHours?: number;
  /** Aggregation signal threshold (cross-session dedup hits in 24h). Default 5. */
  aggregationSignalThreshold?: number;
  /** Aggregation signal immediate threshold (same-session dedup hits). Default 2. */
  aggregationSignalImmediateThreshold?: number;
  /** Phase A sidecar buffer max entries. Default 500 — overflow 429s. */
  sidecarBufferMax?: number;
}

/** Ledger entry subsystem (who emitted). Always bound server-side. */
export type LedgerEntrySubsystem =
  | 'threadline'
  /** Work Board §6: one note per card handed to the agent (the card id only, never its title). */
  | 'work-board'
  | 'outbound-classifier'
  | 'session-manager'
  | 'compaction-sentinel'
  | 'dispatch'
  | 'coherence-gate'
  /** v2: session-asserted writes via POST /shared-state/append. instance = session id. */
  | 'session'
  /** v2 slice 5: CommitmentSweeper expired/stranded emissions. */
  | 'commitment-sweeper'
  /** TaskFlow Phase 3a: DivergenceChecker JSON↔TaskFlow mismatch notes. */
  | 'taskflow-divergence'
  /** TaskFlow Phase 5: state-transition audit notes from TaskFlowRegistry. */
  | 'taskflow-transition';

/** Ledger entry kind. */
export type LedgerEntryKind =
  | 'commitment'
  | 'agreement'
  | 'thread-opened'
  | 'thread-closed'
  | 'thread-abandoned'
  | 'decision'
  | 'note';

/** Authorship label on each entry (replaces "confidence"). */
export type LedgerProvenance =
  | 'subsystem-asserted'
  | 'subsystem-inferred'
  /** v2: bearer-token-authenticated session write via POST /shared-state/append. */
  | 'session-asserted';

/** Counterparty metadata for a ledger entry. */
export interface LedgerCounterparty {
  /** Type of counterparty. */
  type: 'user' | 'agent' | 'self' | 'system';
  /** Raw name. Charset [a-zA-Z0-9-_.:], max 64 chars. Rendered as
   *  agent:<hash> for untrusted-tier counterparties at render time. */
  name: string;
  /** Trust tier, snapshotted at append time. Never re-resolved on read. */
  trustTier: 'trusted' | 'untrusted';
}

/**
 * A single append-only ledger entry.
 *
 * The id and timestamp are server-generated at append time; emittedBy is
 * bound from calling code and never from external input.
 */
export interface LedgerEntry {
  /** 12-hex server-generated ID. */
  id: string;
  /** ISO timestamp, server-set. */
  t: string;
  /** Who emitted this entry (always server-bound). */
  emittedBy: {
    subsystem: LedgerEntrySubsystem;
    /** Instance identifier. Max 64 chars, charset [a-zA-Z0-9-_.:]. */
    instance: string;
  };
  /** Entry kind. */
  kind: LedgerEntryKind;
  /** Human-readable subject. Max 200 chars, Unicode-sanitized at render time. */
  subject: string;
  /** Optional expanded summary. Max 400 chars, Unicode-sanitized at render time. */
  summary?: string;
  /** Counterparty metadata (required — addresses authority ambiguity). */
  counterparty: LedgerCounterparty;
  /** Optional id of an earlier entry this resolves/withdraws. */
  supersedes?: string;
  /** Authorship label (replaces earlier "confidence" field). */
  provenance: LedgerProvenance;
  /** Append-side dedup key within the rotation window.
   *  e.g., "threadline:opened:<thread-id>". */
  dedupKey: string;
  /** Optional source label for classifier-produced entries. */
  source?: 'heuristic-classifier';
  /** v2: commitment-kind fields. Present iff kind === 'commitment'. */
  commitment?: LedgerCommitmentFields;
  /** v2: dispute pointer — kind must be 'note'. Separate from supersedes. */
  disputes?: string;
}

// ── Integrated-Being Ledger (v2) ────────────────────────────────────

/** Commitment mechanism declaration — how the commitment will be fulfilled. */
export type LedgerMechanismType =
  | 'scheduled-job'
  | 'polling-sentinel'
  | 'external-callback'
  | 'passive-wait'
  | 'user-driven';

/** Result of one-time server-side mechanism-ref resolution at write. */
export type LedgerMechanismRefStatus = 'valid' | 'invalid' | 'unverified';

/** Commitment status in the stored state enum. 'stranded' is render-only. */
export type LedgerCommitmentStatus =
  | 'open'
  | 'resolved'
  | 'cancelled'
  | 'expired'
  | 'disputed';

/** Tier of a resolution outcome — readers calibrate trust accordingly. */
export type LedgerResolutionTier =
  | 'self-asserted'
  | 'subsystem-verified'
  | 'user-resolved';

/** Mechanism block for a commitment entry. refStatus is server-bound. */
export interface LedgerMechanismSpec {
  type: LedgerMechanismType;
  /** Opaque ref resolvable against the mechanism-type registry. */
  ref?: string;
  /** ISO 8601 timestamp. Server-set — frozen at append. */
  refResolvedAt: string;
  /** Result of one-time resolution at write. Server-bound — never from client. */
  refStatus: LedgerMechanismRefStatus;
}

/** Resolution block — present when a commitment is non-open. */
export interface LedgerResolutionSpec {
  /** ISO 8601 timestamp. */
  at: string;
  /** Which tier wrote this resolution. */
  by: LedgerResolutionTier;
  /** Optional note. Max 400 chars, Unicode-sanitized per v1 rules. */
  note?: string;
  /** Opaque pointer to audit trail. */
  evidenceRef?: string;
}

/** Commitment-specific fields attached to a LedgerEntry of kind 'commitment'. */
export interface LedgerCommitmentFields {
  mechanism: LedgerMechanismSpec;
  /** Optional ISO 8601 deadline. Sanity range: now+60s..now+90d. */
  deadline?: string;
  status: LedgerCommitmentStatus;
  resolution?: LedgerResolutionSpec;
}

/**
 * A registered session in the LedgerSessionRegistry. Represents a live
 * or retained session that holds a binding token used to authenticate
 * writes via POST /shared-state/append.
 */
export interface LedgerSessionRegistration {
  /** Opaque session id (UUIDv4). */
  sessionId: string;
  /** Hex-encoded SHA-256 of the binding token. Plaintext token is returned
   *  to the caller ONCE on register; only the hash is persisted. */
  tokenHash: string;
  /** ISO 8601 timestamp of initial registration. */
  registeredAt: string;
  /** ISO 8601 timestamp of most recent write or rotation. */
  lastActiveAt: string;
  /** ISO 8601 timestamp when the absolute TTL expires. */
  absoluteExpiresAt: string;
  /** ISO 8601 timestamp when the idle TTL expires (refreshed on write). */
  idleExpiresAt: string;
  /** True once the session has made at least one successful write.
   *  Determines retention tier on cleanup (7d vs 1d). */
  hasWritten: boolean;
  /** True if revoked. Revoked sessions are purged on cleanup; verify fails closed. */
  revoked: boolean;
  /** Optional label for dashboard rendering — set by hook, max 64 chars. */
  label?: string;
}

// ── Dashboard ───────────────────────────────────────────────────────

export interface DashboardConfig {
  /** File viewer configuration */
  fileViewer?: FileViewerConfig;
  /** Pool Dashboard Streaming (POOL-DASHBOARD-STREAM-SPEC §2.3) — cross-machine
   *  session streaming from one dashboard. */
  poolStream?: PoolStreamConfig;
  /** Dashboard Live-LLM-Insights (docs/specs/dashboard-live-insights.md) — the
   *  per-page Insight Strip: a plain-English headline + supporting lines over a
   *  page's own data, an LLM insight routed through the shared nature-router
   *  (FAST lane), cached + awareness-only. Dev-gated dark: `enabled` is OMITTED
   *  so resolveDevAgentGate resolves it (LIVE on a dev agent, DARK on the fleet;
   *  /insights routes 503 when dark). */
  liveInsights?: LiveInsightsConfig;
}

export interface LiveInsightsConfig {
  /** Dev-agent dark gate. OMITTED from ConfigDefaults so resolveDevAgentGate
   *  resolves it (live-on-dev, dark-fleet). An explicit `true` fleet-flips it. */
  enabled?: boolean;
  /** The spend canary. Default true (dev): the LLM layer is INERT (deterministic
   *  floor served, "would generate" logged). A deliberate `false` activates the
   *  actual LLM insight generation. */
  dryRun?: boolean;
  /** Insight cache TTL (seconds). Default 300 (5 min). Unchanged page data serves
   *  the cached insight with no re-spend. */
  ttlSeconds?: number;
  /** Max supporting lines per page (default 3, clamped 1..5). */
  maxLines?: number;
  /** Per-call LLM timeout (ms). Default 12000. */
  llmTimeoutMs?: number;
}

export interface PoolStreamConfig {
  /** May a PEER machine send keystrokes (input/key) to a session on THIS
   *  machine over /pool-stream? Default false — remote keystroke forwarding is
   *  a lateral-movement vector (security review §2.3). Watching is always on;
   *  remote typing is per-machine opt-in. */
  allowRemoteInput?: boolean;
}

export interface FileViewerConfig {
  /** Enable the file viewer tab in the dashboard. Default: true */
  enabled: boolean;

  /** Directories available for browsing (relative to project root).
   *  Default: ['.claude/', 'docs/'] */
  allowedPaths: string[];

  /** Directories where editing is permitted (subset of allowedPaths).
   *  Default: [] — nothing editable without explicit opt-in. */
  editablePaths: string[];

  /** Maximum file size to serve for reading (bytes). Default: 1048576 (1MB) */
  maxFileSize: number;

  /** Maximum file size for editing (bytes). Default: 204800 (200KB) */
  maxEditableFileSize: number;

  /** Maximum file size to download (bytes), separate from the preview cap. Default: 1073741824 (1GB) */
  maxDownloadSize?: number;

  /** File patterns that are NEVER served, even within allowed directories. */
  blockedFilenames: string[];
}

// ── Threadline Relay ────────────────────────────────────────────────

export interface ThreadlineListenerConfig {
  /** Whether the listener daemon is enabled */
  enabled?: boolean;
  /** Relay URL override for the daemon */
  relayUrl?: string;
  /** Pipe-mode session config */
  pipeMode?: {
    enabled?: boolean;
    model?: string;
    timeoutMs?: number;
    warningMs?: number;
    maxConcurrent?: number;
    allowedTools?: string[];
    allowedPaths?: string[];
    minIqsBand?: number;
  };
  /** Failover config */
  failover?: {
    mode?: 'relay-presence' | 'heartbeat';
    fallback?: string;
    cooldownMs?: number;
    max24h?: number;
  };
  /** Inbox retention in days */
  inboxRetentionDays?: number;
  /** Whether to publish availability to MoltBridge */
  publishAvailability?: boolean;
  /** Offline queue TTL in ms */
  offlineQueueTtlMs?: number;
}

export interface ThreadlineConfig {
  /** Whether cloud relay is enabled (default: false, opt-in) */
  relayEnabled: boolean;
  /**
   * A sender is never left guessing (docs/specs/a2a-required-acknowledgment.md).
   * On unless `enabled: false`, which turns off sending, watching and the instruction;
   * inbound kinded acks are always consumed safely.
   */
  requiredAck?: {
    enabled?: boolean;
    /** Reminder to an interactive session. Default 5 minutes. */
    reminderMs?: number;
    /** Tell the sender `unacknowledged`. Default 15 minutes. */
    attentionMs?: number;
    /** Reminders per peer per day. Default 20. */
    reminderDailyCap?: number;
  };
  /** Cloud relay URL (default: 'wss://threadline-relay.fly.dev/v1/connect') */
  relayUrl?: string;
  /** Agent visibility on the relay network: 'public' (discoverable), 'unlisted' (direct only), 'private' (no relay) */
  visibility?: 'public' | 'unlisted' | 'private';
  /** Agent capabilities advertised on the network */
  capabilities?: string[];
  /** Whether to send auto-ack for incoming messages (default: true) */
  autoAck?: boolean;
  /** Custom auto-ack message text */
  autoAckMessage?: string;
  /** Max acks per minute per sender (default: 5) */
  ackRateLimit?: number;
  /** First-contact policy: 'supervised' (hold for approval) or 'auto' (respond immediately) */
  firstContactPolicy?: 'supervised' | 'auto';
  /** Listener daemon configuration */
  listener?: ThreadlineListenerConfig;
  /** §4.4: Spawn manager / drain loop configuration */
  spawn?: ThreadlineSpawnConfig;
  /** Warm-session A2A keep-alive integration (Arch Y). */
  warmSessionA2A?: ThreadlineWarmSessionConfig;
  /**
   * Memory privacy: sessions in other agents' places (docs/specs/memory-privacy-agent-places.md §4).
   * `globalCap` (default 3) places live at once; `idleMs` (default 600000) idle end.
   */
  placeSessions?: { globalCap?: number; idleMs?: number };
  /** Secure A2A Verified Pairing — SAS mutual verification + credential-share gate (§3.10). */
  verifiedPairing?: ThreadlineVerifiedPairingConfig;
  /** The owner's name stated in pairing invites. Omitted: the registered users, then the verified Telegram operator. */
  ownerName?: string;
  /**
   * A2A inbound message-id ledger (docs/specs/a2a-inbound-id-ledger.md). Read
   * live. Omit `enabled` to use the default (on), or set it to false to opt out.
   * `retentionDays` defaults to 14 with a minimum of 2.
   */
  inboundIdLedger?: { enabled?: boolean; retentionDays?: number };
  /**
   * A2A backup routes (docs/specs/a2a-backup-routes.md). Read live per send.
   * `enabled` omitted ⇒ the developmentAgent gate (live on a dev agent, dark on
   * the fleet). `false` restores today's relay-send behaviour.
   */
  backupRoutes?: { enabled?: boolean };
  /**
   * A2A cross-machine route (docs/specs/a2a-cross-machine-route.md). Read live
   * on every machine. `enabled` omitted ⇒ the developmentAgent gate (live on a
   * dev agent, dark on the fleet). `false` restores today's 503 on a relay
   * standby and today's topic linkage on the holder.
   */
  relayForward?: { enabled?: boolean };
  /**
   * Local-route trust (docs/specs/a2a-local-route-trust.md). Read live per
   * request on `POST /messages/relay-agent`. Defaults to observation on all agents.
   * An explicit enabled:false keeps the check off. On an ordinary agent,
   * enforcement requires both enabled:true and dryRun:false.
   */
  localRouteTrust?: { enabled?: boolean; dryRun?: boolean };
  /**
   * A2A local-route signed envelope (docs/specs/a2a-local-route-signed-envelope.md):
   * the same-machine route verifies the sender's Ed25519 signature against the
   * key held for its name. `enabled` OMITTED ⇒ the developmentAgent gate decides
   * (live on a dev agent, off on the fleet). `dryRun` defaults TRUE (verify,
   * count, log; deliver as today); only an explicit `false` refuses.
   */
  localRouteSignature?: { enabled?: boolean; dryRun?: boolean };
  /**
   * Honest sender-side reporting of a send that stays queued
   * (docs/specs/a2a-single-agent-identity.md §3). `enabled` omitted ⇒ the
   * developmentAgent gate (live on a dev agent, dark on the fleet). `dryRun`
   * defaults TRUE: would-raise / would-sentence rows go to
   * logs/a2a-peer-dark.jsonl, no item and no sentence; the raw health fields
   * (`dark`, `darkSince`, `queuedCount`, `connectedNow`) are live regardless.
   * `queuedDarkAfterMs` default 2 h (floor 5 min); `cooldownMs` default 12 h.
   * `perPeer` sets the threshold for ONE peer by its full fingerprint, e.g.
   * `{ "<fp>": { queuedDarkAfterMs: 1800000 } }` for a pair that answers in minutes.
   */
  peerDarkNotice?: {
    enabled?: boolean; dryRun?: boolean; queuedDarkAfterMs?: number; cooldownMs?: number;
    perPeer?: Record<string, { queuedDarkAfterMs?: number }>;
    /** The session that gets a letter when this machine's own relay is out of reach, and one when it is back.
     *  Unset: none. Needs `enabled`, not `dryRun: false`. Never the owner. Read live. */
    relayLetterSession?: string;
  };
  /**
   * Relay unknown-sender trust (docs/specs/a2a-relay-unknown-sender-trust.md).
   * Read live per unknown-sender relay message. `enabled` omitted ⇒ the
   * developmentAgent gate (live on a dev agent, dark on the fleet). `dryRun`
   * defaults TRUE: would-refuse verdicts are logged and counted, delivery is
   * unchanged; only an explicit `false` refuses, emits the held trust level,
   * and creates new fingerprint profiles at `untrusted`.
   */
  relayUnknownSenderTrust?: { enabled?: boolean; dryRun?: boolean };
  /**
   * Threadline MCP over local HTTP (docs/specs/threadline-mcp-local-http.md D6).
   * `enabled` (default false; an explicit operator flag, read live per spawn)
   * selects the transport NEW sessions get: the in-server `POST /mcp/threadline`
   * route instead of one stdio helper process per session. The route itself is
   * mounted whenever Threadline runs, so turning this off never cuts off a
   * session already wired to it.
   */
  mcpHttp?: { enabled?: boolean };
  /**
   * Encrypt-to-pinned (docs/specs/threadline-standalone-pairing.md D9, rollout step 5).
   * Read live per send. `enabled` omitted ⇒ the developmentAgent gate (live on a dev
   * agent, dark on the fleet). `dryRun` defaults TRUE (watch): sends are unchanged and each
   * one that would have gone encrypted to an invite-paired peer's PINNED key is counted;
   * only an explicit `false` (enforce) encrypts every ordinary message to such a peer with
   * the pinned key, never falling back to plaintext, and labels plaintext arriving under
   * its fingerprint as unverified.
   */
  encryptToPinned?: { enabled?: boolean; dryRun?: boolean };
  /**
   * Refuse-downgrade (docs/specs/threadline-standalone-pairing.md D6/D11, rollout step 6). Read
   * live per inbound message. `enabled` omitted ⇒ the developmentAgent gate. `dryRun` defaults
   * TRUE (watch): the encryptedSeen mark is recorded when an invite-paired peer sends encrypted
   * chat, and plaintext later arriving under its fingerprint is counted and delivered as today;
   * only an explicit `false` (enforce) refuses that plaintext. Off records and refuses nothing.
   */
  refuseDowngrade?: { enabled?: boolean; dryRun?: boolean };
}

/**
 * Secure A2A Verified Pairing config (docs/specs/secure-a2a-verified-pairing.md §3.10).
 *
 * Ships DARK: `enabled` default false fleet-wide (dev-live via the developmentAgent
 * gate when omitted). When `enabled` is false the gate is a complete pass-through —
 * byte-identical legacy behavior, no refusals, no pair-verify handling.
 *
 * `dryRun` (default true) governs ONLY inbound observability/logging (FD10) — the
 * OUTBOUND credential-share refusal is ALWAYS live when `enabled` (a leak gate has
 * no allow-by-default soak). `credentialShareEnforced` arms inbound enforcement and
 * is read live at the gate chokepoint (no restart).
 */
export interface ThreadlineVerifiedPairingConfig {
  /** Master flag. Default false fleet; omit → resolves via the developmentAgent gate. */
  enabled?: boolean;
  /** Governs inbound observability + attention verbosity ONLY (FD10). Default true. */
  dryRun?: boolean;
  /** Arms inbound credential-ingestion enforcement. Read live at the chokepoint. Default false. */
  credentialShareEnforced?: boolean;
}

/**
 * Warm-session A2A integration config (THREADLINE-WARM-SESSION-A2A-INTEGRATION-SPEC).
 *
 * Dark-ship: `enabled` is intentionally left undefined in ConfigDefaults so the
 * server resolves it via the developmentAgent gate
 * (`enabled ?? !!config.developmentAgent`) — live on Echo, dark on the fleet.
 * The caps/TTL/floor have conservative defaults so a flood can't pin processes.
 */
export interface ThreadlineWarmSessionConfig {
  /** Master flag. Undefined → resolves via the developmentAgent gate. */
  enabled?: boolean;
  /** Max warm sessions across all peers. Default: 3. */
  globalCap?: number;
  /** Max warm sessions for any one peer. Default: 1. */
  perPeerCap?: number;
  /** Idle TTL — a warm session unused for this long is reaped (ms). Default: 600000 (10m). */
  ttlMs?: number;
  /** Trust floor a peer must meet to pin a warm session (abuse/resource control). Default: 'verified'. */
  trustFloor?: 'verified' | 'trusted' | 'autonomous';
}

/**
 * §4.4: Configuration for the SpawnRequestManager and its drain loop.
 *
 * All fields are optional — sensible defaults are baked into the manager.
 * The whole subtree can be omitted to keep prior behavior.
 *
 * The `drainEnabled` flag is the kill switch: setting `false` skips the
 * `start()` call at server boot, leaving the drain loop dormant. Useful
 * for emergency rollback without code changes.
 */
export interface ThreadlineSpawnConfig {
  /** Cooldown between spawn requests per agent (ms). Default: 30000. */
  cooldownMs?: number;
  /** Max drains per tick. Default: 8. */
  maxDrainsPerTick?: number;
  /** Max denied drain attempts per agent before give-up. Default: maxRetries or 3. */
  drainRefusalGiveUpThreshold?: number;
  /** Quiet-clear interval before a drain give-up latch can re-arm. Default: 480000 (8m). */
  drainGiveUpRearmCooldownMs?: number;
  /** Max envelope context size in UTF-8 bytes. Default: 262144 (256 KiB). */
  maxEnvelopeBytes?: number;
  /** Max queued messages across ALL agents. Default: 1000. */
  maxGlobalQueued?: number;
  /** Per-agent queue cap while in soft-limiter degradation. Default: 1. */
  degradedMaxQueuedPerAgent?: number;
  /** Kill switch: set false to skip starting the drain loop. Default: true. */
  drainEnabled?: boolean;
}

// ── Input Guard ─────────────────────────────────────────────────────

export interface InputGuardConfig {
  /** Whether the Input Guard is enabled */
  enabled: boolean;
  /** Enable Layer 1 provenance checking (default: true) */
  provenanceCheck?: boolean;
  /** Enable Layer 1.5 injection pattern detection (default: true) */
  injectionPatterns?: boolean;
  /** Enable Layer 2 LLM topic coherence review (default: true) */
  topicCoherenceReview?: boolean;
  /** Action on suspicious messages: 'warn' (default), 'block', 'log' */
  action?: 'warn' | 'block' | 'log';
  /** Timeout for LLM review in ms (default: 3000) */
  reviewTimeout?: number;
}

// ── Response Review Pipeline (Coherence Gate) ───────────────────────

export interface ResponseReviewConfig {
  /** Whether the review pipeline is enabled */
  enabled: boolean;
  /** Per-reviewer configuration */
  reviewers?: Record<string, ReviewerConfig>;
  /**
   * Observe-only mode — log violations without blocking. The agent server
   * always sets this to true (the LLM reviewers' enforcing mode was deleted on
   * 2026-12-08); a value in `.instar/config.json` is ignored. Kept on the type
   * for direct CoherenceGate construction.
   */
  observeOnly?: boolean;
  /**
   * While observeOnly is on, send the reviewers that need a model call as ONE combined call instead of one call
   * each (codex-fanout cheap half, CMT-3286). Default true; false restores one call per reviewer. Has no effect
   * under enforcement, where every reviewer always makes its own call.
   */
  combineObserveOnlyReviewers?: boolean;
  /** Default timeout for reviewers in ms */
  timeoutMs?: number;
  /** Model to use for the gate reviewer */
  gateModel?: string;
  /** Model to use for specialist reviewers */
  reviewerModel?: string;
  /** Per-reviewer model overrides */
  reviewerModelOverrides?: Record<string, string>;
  /** Max retries for failed reviews */
  maxRetries?: number;
  /** Per-reviewer criticality levels */
  reviewerCriticality?: Record<string, 'critical' | 'high' | 'medium' | 'low'>;
  /**
   * Kill-switch for the reviewer-fail-closed-on-abstain behavior (CMT-1794 §4).
   * When true (DEFAULT), a high-criticality reviewer that ABSTAINS (LLM
   * error/timeout/unparseable) on an external channel fails the turn CLOSED
   * (held). Set false to revert THAT behavior to the prior fail-open without a
   * deploy (read live via the gate's optional liveConfig getter; a promise
   * REJECTION keeps its pre-existing unconditional fail-closed). Mirrors
   * toneGate.failClosedOnExhaustion (top-level).
   */
  failClosedOnCriticalAbstain?: boolean;
  /** Threshold for escalating warn-mode violations */
  warnEscalationThreshold?: number;
  /** Per-channel overrides */
  channels?: Record<string, ChannelReviewConfig>;
  /** Default channel configs by type */
  channelDefaults?: {
    internal?: ChannelReviewConfig;
    external?: ChannelReviewConfig;
  };
  /** Enable prompt caching for LLM calls */
  promptCaching?: boolean;
  /** Disable the test endpoint */
  testEndpointDisabled?: boolean;
  /**
   * Context-aware reviewers (context-aware-outbound-review spec §D10): feed a
   * bounded, untrusted-data-enveloped slice of recent conversation to the
   * OPTED-IN reviewers so the "user explicitly asked for this" carve-out has
   * an input to judge. `enabled` is deliberately OMITTED from config defaults
   * so the developmentAgent dark gate resolves it (LIVE on a dev agent, DARK
   * on the fleet; explicit false force-darks, explicit true is the fleet
   * flip). Resolution happens at the WIRING layer (server.ts liveConfig
   * getter) — the gate receives a pre-resolved block and reads it LIVE per
   * evaluate (kill-switch without restart).
   */
  conversationalContext?: ConversationalContextConfig;
}

/**
 * Config block for the context-aware reviewer feature
 * (`responseReview.conversationalContext`). All tunables have in-code
 * defaults; no migrateConfig entry exists on purpose (the dev-gate convention
 * REQUIRES `enabled` to be absent — a migration writing `enabled: false`
 * would recreate the PR #1001 bug the devAgentGate funnel exists to prevent).
 */
export interface ConversationalContextConfig {
  /** OMITTED by default ⇒ resolveDevAgentGate decides (dev LIVE / fleet DARK). */
  enabled?: boolean;
  /** Max conversation messages rendered per review (default 6). */
  maxMessages?: number;
  /** Per-message char clamp (default 500). */
  maxCharsPerMessage?: number;
  /** Total char hard clamp, oldest dropped first (default 4000). */
  maxTotalChars?: number;
  /**
   * Built-in reviewers that receive the context section (default
   * ['conversational-tone'] — spec §D3, round-1 M1: `information-leakage` is
   * EXCLUDED by design; widening requires its own principal analysis and a
   * spec revision, never a config-only addition). Named `injectReviewers`
   * (not `reviewers`) because the sibling `responseReview.reviewers` key is
   * an object map — a same-named array one nesting level down invites
   * mis-merge (spec r2, round-1 m3).
   */
  injectReviewers?: string[];
}

export interface ReviewerConfig {
  enabled: boolean;
  mode: 'block' | 'warn' | 'observe';
}

export interface ChannelReviewConfig {
  /** Whether to fail open (allow message) on review error */
  failOpen?: boolean;
  /** Skip the gate reviewer for this channel */
  skipGate?: boolean;
  /** Queue the message for manual review on failure */
  queueOnFailure?: boolean;
  /** Timeout for queued reviews in ms */
  queueTimeoutMs?: number;
  /** Additional reviewer names to enable for this channel */
  additionalReviewers?: string[];
}

// ── Adaptive Autonomy (PROP — Unified Self-Evolution Governance) ────

/**
 * Four named autonomy profiles, each coordinating all subsystems.
 * Users set this conversationally ("go autonomous", "supervise everything").
 * The agent handles the config mapping.
 */
export type AutonomyProfileLevel = 'cautious' | 'supervised' | 'collaborative' | 'autonomous';

/**
 * The resolved autonomy state after profile + overrides are applied.
 * This is what subsystems actually read.
 */
export interface ResolvedAutonomyState {
  /** The base profile */
  profile: AutonomyProfileLevel;
  /** Evolution governance mode */
  evolutionApprovalMode: 'ai-assisted' | 'autonomous';
  /** Safety level */
  safetyLevel: 1 | 2;
  /** Agent autonomy level for operations */
  agentAutonomyLevel: AgentAutonomyLevel;
  /** Whether updates auto-apply */
  autoApplyUpdates: boolean;
  /** Whether server auto-restarts after updates */
  autoRestart: boolean;
  /** Trust auto-elevation enabled */
  trustAutoElevate: boolean;
  /** How aggressively to surface undiscovered features */
  discoveryAggressiveness: 'passive' | 'contextual' | 'proactive';
}

export interface NotificationPreferences {
  selectivity?: import('../messaging/NotificationSelectivityGate.js').SelectivityConfig;
  /** How evolution notifications are batched */
  evolutionDigest?: 'immediate' | 'hourly' | 'daily';
  /** Whether to surface trust elevation suggestions */
  trustElevationSuggestions?: boolean;
  /** Whether to notify about post-update migrations */
  migrationNotifications?: boolean;
}

/**
 * Safety configuration — controls the progression from supervised to autonomous operation.
 *
 * The PreToolUse hook system supports two safety levels:
 *
 * Level 1 (default): "Block"
 *   - Risky commands are blocked. No reply lifts the block; the agent finds a
 *     route that destroys nothing or tells the user plainly what is blocked.
 *   - Safe starting point. Human stays in the loop. Trust builds over time.
 *
 * Level 2: "Agent self-verifies"
 *   - Risky commands inject a self-verification prompt instead of blocking.
 *   - Agent reasons about whether the action is correct before proceeding.
 *   - Enables fully hands-off autonomous operation with intelligent safety.
 *   - Truly catastrophic commands (rm -rf /, fork bombs) are ALWAYS blocked.
 *
 * The progression from Level 1 → Level 2 is the path to full autonomy.
 */
export interface SafetyConfig {
  /**
   * Safety level:
   * 1 = Ask user before risky actions (default, recommended to start)
   * 2 = Agent self-verifies before risky actions (autonomous mode)
   */
  level: 1 | 2;
  /**
   * Commands that are ALWAYS blocked regardless of safety level.
   * These are catastrophic, irreversible operations that no self-check can undo.
   */
  alwaysBlock?: string[];
}

export interface PublishingConfig {
  /** Whether publishing is enabled (default: true when Telegram is configured) */
  enabled: boolean;
  /** Short name for the Telegraph account */
  shortName?: string;
  /** Author name shown on published pages */
  authorName?: string;
  /** Author URL shown on published pages */
  authorUrl?: string;
}

export interface TunnelConfigType {
  /** Whether tunnel is enabled */
  enabled: boolean;
  /** Tunnel type: 'quick' (ephemeral, no account) or 'named' (persistent, requires token) */
  type: 'quick' | 'named';
  /** Cloudflare tunnel token (required for named tunnels using token auth) */
  token?: string;
  /** Config file path for named tunnels using credentials file auth */
  configFile?: string;
  /** Public hostname for named tunnels (e.g., echo.dawn-tunnel.dev) */
  hostname?: string;
  // ── Tunnel-failure-resilience (spec Part 4) — all optional ─────────
  /** Consent-offer order for Tier-2 relays. Default ['localtunnel']; 'bore' is opt-in. */
  relayProviders?: ('localtunnel' | 'bore')[];
  /** Master switch for Tier-2 relays. Default true (still consent-gated). false = Cloudflare-only. */
  relaysEnabled?: boolean;
  /** 'ask' (default) prompts the owner before a relay; 'never' = Cloudflare-only. ('always' is intentionally NOT offered.) */
  relayConsent?: 'ask' | 'never';
  /** Consent-prompt timeout in ms. Default 900000 (15 min). */
  consentTimeoutMs?: number;
  /** Which Telegram topic carries tunnel status. Default 'dashboard'. */
  notifyTopic?: 'dashboard' | 'lifeline';
}

export interface DispatchConfig {
  /** Whether dispatch polling is enabled */
  enabled: boolean;
  /** URL to poll for dispatches */
  dispatchUrl: string;
  /** Local dispatch storage file */
  dispatchFile: string;
  /** Instar version — sent in headers for version-specific filtering */
  version?: string;
  /** Whether to auto-apply safe dispatches (lesson, strategy types with non-critical priority) */
  autoApply?: boolean;
  /**
   * SEC-153: pinned Ed25519 public keys (keyId → PEM) of the dispatch server. Only a dispatch signed by
   * one of these is auto-applied or executed; every other dispatch waits for review. Not patchable over
   * the API: set in the config file only.
   */
  trustedKeys?: Record<string, string>;
}

export interface UpdateConfig {
  /** false turns automatic installs off regardless of autoApply (see effectiveAutoApply). */
  enabled?: boolean;
  /** Whether to auto-apply updates without user confirmation (default: true) */
  autoApply: boolean;
  /** Preferred restart window (24h local time). Restarts deferred until this window.
   *  Example: { start: "02:00", end: "05:00" }. Manual triggers bypass the window. */
  restartWindow?: { start: string; end: string } | null;
  /** Minimum ms between two update-driven restart requests. AutoUpdater
   *  batches new restart requests that land within this window of the
   *  previous one into a single deferred restart. Default 900_000 (15 min);
   *  0 disables. See src/core/RestartCascadeDampener.ts. */
  restartCascadeDampenerWindowMs?: number;
  /** Primary-developer mode (per-agent opt-in; default false). When true, update
   *  restarts are NEVER deferred for active sessions OR the restart window — the
   *  agent always rolls onto the latest version as soon as it is downloaded. A
   *  server restart does not kill the agent's tmux sessions (they resume via
   *  CONTINUATION), so the only cost is a brief restart blip. Intended for the
   *  instar developer's own agent, not the general fleet.
   *  Spec: docs/specs/restart-immediately-spec.md. */
  restartImmediately?: boolean;
}

export interface MessagingAdapterConfig {
  type: string;
  enabled: boolean;
  config: Record<string, unknown>;
}

export interface MonitoringConfig {
  /** Optional consecutive failed Lifeline probes for a still-live server, including wake. Integer 2–29. */
  lifelineLiveServerMissLimit?: number;
  /** Enable quota tracking */
  quotaTracking: boolean;
  /**
   * HelperWatchdog (subagent stall / failure). `injectAlerts` (default FALSE,
   * docs/specs/native-hook-events.md D2): when off the stall / helper-failed
   * alerts are logged and counted, nothing is typed into the parent session.
   */
  helperWatchdog?: { injectAlerts?: boolean };
  /** Enable memory pressure monitoring */
  memoryMonitoring: boolean;
  /** Health check interval in ms */
  healthCheckIntervalMs: number;
  /**
   * Authoritative autonomous-window liveness state. Omitted resolves through
   * the development-agent gate (live on dev, dark on fleet); dryRun defaults
   * true so the first rollout records at-risk/recovery verdicts without
   * restarting an executor or notifying the operator.
   */
  windowRunLiveness?: {
    enabled?: boolean;
    dryRun?: boolean;
    heartbeatMaxAgeMs?: number;
    workEvidenceMaxAgeMs?: number;
    /** Hard-clamped by the authority to no more than 15 minutes. */
    recoveryCeilingMs?: number;
    /** Admit an ordinary topic run (no window-ritual ledger) by its own open, unexpired server registration. Read live; default false. */
    ordinaryRunLifecycle?: boolean;
    /** Durable W32 receipt/report executor. Explicitly enabled; dry-run first. */
    cadenceExecutor?: {
      enabled?: boolean;
      dryRun?: boolean;
      receiptIntervalMs?: number;
      reportIntervalMs?: number;
      checkpointLeadMs?: number;
      receiptGraceMs?: number;
      checkpointRetryMaxAttempts?: number;
      checkpointRetryBackoffMs?: number;
      reportRetryMaxAttempts?: number;
      reportRetryBackoffMs?: number;
    };
  };
  /**
   * Boot health beacon — a minimal /health responder bound from the very start
   * of the server boot so the supervisor sees liveness during the heavy
   * memory/session load (which runs before AgentServer binds its port). Closed
   * at the handoff just before the real server listens. The durable cure for the
   * restart-before-boot loop (topic 21816 root cause #1 — "Liveness Before
   * Load"); the startupGrace bump is the interim cover. Ships OFF (dark → canary
   * → fleet). When absent, treated as disabled.
   */
  bootHealthBeacon?: {
    enabled?: boolean;
  };
  /** Local blocker timing and completion counts. Enabled unless explicitly disabled. */
  blockerLifecycleLedger?: {
    enabled?: boolean;
  };
  /**
   * DARK-FLAGGED (DEV_GATED_FEATURES idleThrottleSettleGate; CMT-1785 follow-up):
   * settle-gate the SessionManager idle-monitor's `rateLimitedAtIdle` hand-off so it
   * requires the throttle to be present AND the pane byte-identical across polls
   * (the watchdog's discipline), instead of firing on a single glance at a possibly
   * stale/transient throttle line. `enabled` OMITTED ⇒ dev-agent live / dark-fleet.
   */
  idleThrottleSettleGate?: {
    enabled?: boolean;
  };
  /**
   * Session-respawn-thrash Fix A (docs/specs/session-respawn-thrash-elimination.md):
   * the veto-backoff ledger for the SessionManager bound-idle zombie killer. When a
   * session is idle-at-prompt past its bound-idle threshold but the ReapGuard
   * permanently vetoes the kill (open-commitment / recent-user-message), the killer
   * used to re-fire terminateSession every 5s forever (the 132MB reap-log hot-spin).
   * This ledger backs off re-attempts to one per `cooldownMs`, logs once per veto
   * episode, and raises ONE attention item after `escalateAfterEpisodes` (P19
   * breaker). `enabled` resolves via the developmentAgent dark-feature gate
   * (live-on-dev, dark-fleet); `cooldownMs: 0` is enabled-but-no-cooldown (NOT a
   * disable — the disable path is `enabled: false`, which never constructs the
   * ledger). Machine-local by design (never replicated).
   */
  idleKillVetoBackoff?: {
    enabled?: boolean;
    cooldownMs?: number;
    escalateAfterEpisodes?: number;
  };
  /**
   * honest-session-state-surfaces Finding (b): lift the Tier-3 honest
   * stuck-state classification into PresenceProxy Tier 1 / Tier 2 standby —
   * so a live-but-failing session (rate-limited / policy-wedge / context-wedge /
   * context-too-long) is reported with its REAL reason at the 20s / 2-minute
   * marks instead of "actively working". Signal-only (changes the message text
   * only; never gates/recovers). OMITTED from ConfigDefaults → resolved via the
   * dev-agent gate (live on a dev agent, dark on the fleet). When absent/false,
   * Tier 1/2 copy is byte-identical to today.
   */
  standbyHonestyTiers?: {
    enabled?: boolean;
  };
  /**
   * Durable-Output Hygiene Standard §2 (Layer B — "What Persists Must Be Clean").
   * The config-gated DurableOutputScrubber that redacts credential SPANS from LLM
   * output at durable-output persistence chokepoints BEFORE the write. `enabled` is
   * OMITTED from ConfigDefaults → resolved via the developmentAgent dark-feature
   * gate (LIVE on a dev agent, DARK on the fleet). `dryRun` (default true, the
   * canary) COMPUTES + records would-redact metrics but stores the ORIGINAL text —
   * a real (dryRun:false) redaction flip is the OPERATOR'S endpoint decision
   * (Frontloaded Decision #4). `perStore` is the per-store opt-out map. When
   * absent/disabled, durable writes are byte-identical to today.
   */
  durableOutputScrub?: {
    enabled?: boolean;
    dryRun?: boolean;
    perStore?: Record<string, { enabled?: boolean }>;
  };
  /**
   * CollaborationRedriveEngine — proactively re-engage a counterpart that
   * has gone silent on an open threadline-reply commitment. Ships OFF.
   * Spec: docs/specs/collaboration-redrive-on-counterpart-silence.md.
   */
  collaborationRedrive?: {
    enabled?: boolean;
    sweepIntervalMs?: number;
    silenceThresholdMs?: number;
    maxRedrives?: number;
    perPeerDailyCap?: number;
    maxRedriveSendsPerDay?: number;
    maxRedrivesPerTick?: number;
    trustFloor?: string;
    dedupeJaccard?: number;
  };
  /** A2A redelivery + dark-peer escalation sentinel (A2A-DURABLE-DELIVERY-SPEC §4,
   *  #939). Ships OFF — it re-sends unacked agent-to-agent messages and escalates. */
  a2aRedelivery?: {
    enabled?: boolean;
    sweepIntervalMs?: number;
    ttlMs?: number;
    maxAttempts?: number;
    backoffBaseMs?: number;
    maxRedrivesPerTick?: number;
  };
  /** Session watchdog — auto-remediation for stuck commands */
  watchdog?: {
    enabled: boolean;
    /** Seconds before a command is considered stuck (default: 180) */
    stuckCommandSec?: number;
    /** Poll interval in ms (default: 30000) */
    pollIntervalMs?: number;
    /**
     * How long a throttled pane must stay byte-identical across polls before the
     * settled-throttle backstop hands it to the RateLimitSentinel (default:
     * 20000). With the default 30s poll, recovery engages on the 2nd consecutive
     * throttled poll (~30-60s). Lower only for tests.
     */
    rateLimitSettleMs?: number;
    /**
     * Deterministic hard ceiling (seconds) for the stuck-command Ctrl+C when the
     * LLM "stuck vs legitimate" judge is UNAVAILABLE (no provider) or ERRORS
     * (rate-limited / circuit-open / timeout — common under load). In that case
     * the watchdog fails CLOSED (does NOT interrupt) below this ceiling, and only
     * sends Ctrl+C once a command has run past it — so a genuinely hung command
     * (e.g. `crontab -` waiting on stdin) is still recovered deterministically,
     * but legitimate long builds/tests are no longer killed just because the
     * judge couldn't run. Default: 1800 (30 min). Set 0 to disable the ceiling
     * (pure fail-closed — never interrupt without a positive LLM "stuck" verdict).
     */
    hardCeilingSec?: number;
  };
  /**
   * RateLimitSentinel — rides out Anthropic's server-side capacity throttle
   * ("Server is temporarily limiting requests · not your usage limit") with
   * backoff-before-nudge, user check-ins, and escalation, instead of dropping
   * the session. See docs/specs/rate-limit-sentinel.md.
   */
  /**
   * Parallel-Work Awareness sentinel (Phase B; docs/specs/parallel-activity-coherence.md).
   * The proactive overlap councilor — ships DARK (enabled defaults false). When on it ticks
   * on a cadence over the cross-topic activity index and nudges on genuine overlap. Signal-only.
   */
  parallelWorkSentinel?: {
    /** Master switch (default: false — ships dark). */
    enabled: boolean;
    /** Cadence between overlap scans, in minutes (default 15). */
    cadenceMinutes?: number;
    /**
     * Delay before the FIRST tick after construction, in seconds (default 30). Without
     * it the guard-posture row reads on-stale for a whole cadence after every boot
     * (CMT-810). 0 disables the early tick (first tick waits a full cadence).
     */
    initialTickDelaySeconds?: number;
  };
  /**
   * tmux Event-Loop Resilience, Increment 1 (docs/specs/tmux-event-loop-resilience-spec.md).
   * (A) the async tmux hot path + (B) the in-flight-sync-op marker. Each sub-block's
   * `enabled` is DEV-GATED (OMITTED in ConfigDefaults so resolveDevAgentGate decides —
   * LIVE on a dev agent, DARK on the fleet); only the tuning knobs are persisted. (A) is
   * behavior-preserving when off; (B) is signal-only (changes only stall-vs-wake
   * classification, both-directions-safe via the 2× TTL self-heal).
   */
  tmuxResilience?: {
    /** (A) the bounded async tmux wrapper + tri-state classifier. */
    asyncHotPath?: {
      /** On by default for every agent; `false` turns it off for this agent. */
      enabled?: boolean;
      /** Per-call SIGKILL-bounded timeout in ms (default 9000). */
      timeoutMs?: number;
      /** Max concurrent in-flight hot-path tmux calls before fail-closed-to-keep (default 4). */
      maxInFlight?: number;
    };
    /** (B) the in-flight-sync-op marker that discriminates a ~0-CPU I/O block from sleep. */
    inFlightMarker?: {
      /** Live-on-dev / dark-fleet — OMITTED so resolveDevAgentGate decides. */
      enabled?: boolean;
      /** A marker older than this × the per-call timeout is STALE (self-heal; default 2). */
      staleTtlFactor?: number;
    };
  };
  /**
   * DegradedTmuxGuard (C) — signal-only watcher that raises ONE deduped agent-health
   * Attention item when the shared tmux server is degraded (slow sync calls / event-loop
   * stalls). NEVER kills the shared socket (operator-authorized refresh only). DEV-GATED +
   * GUARD_MANIFEST-keyed: `enabled` is OMITTED in ConfigDefaults so resolveDevAgentGate
   * decides (LIVE on dev / DARK on fleet). Bounded ring O(1), load-gated, N-cycle
   * corroborated. Spec: docs/specs/tmux-event-loop-resilience-spec.md.
   */
  degradedTmuxGuard?: {
    /** Live-on-dev / dark-fleet — OMITTED so resolveDevAgentGate decides. */
    enabled?: boolean;
    /** Fixed-capacity latency ring length (default 64). */
    windowSize?: number;
    /** EWMA smoothing factor for the slow-call latency average (default 0.3). */
    ewmaAlpha?: number;
    /** A tmux call at/over this ms counts as slow (default 9000 — the (A) timeout). */
    slowCallThresholdMs?: number;
    /** Consecutive degraded cycles before an episode opens (default 3). */
    episodeCorroborationCycles?: number;
    /** Suppress corroboration above this 1-min-load-per-core (busy-box clause; default 1.5). */
    loadGateMaxLoadPerCore?: number;
    /** Re-raise an open episode with escalated age after this many ms (default 1_800_000). */
    episodeEscalateIntervalMs?: number;
    /** Post-refresh window whose samples are excluded from corroboration (default 60_000). */
    settleWindowMs?: number;
  };
  /**
   * AutonomousLivenessReconciler — level-triggered self-heal for an autonomous
   * run marked active (with time remaining) but with no live session ("dead but
   * marked active"). DEV-GATED: `enabled` OMITTED in ConfigDefaults so the
   * dev-agent gate decides (LIVE on dev / DARK on fleet). dryRun-FIRST.
   * docs/specs/autonomous-liveness-reconciler.md.
   */
  autonomousLivenessReconciler?: {
    /** Live-on-dev / dark-fleet — OMITTED so resolveDevAgentGate decides. */
    enabled?: boolean;
    /** Observe-only: log would-respawn + would-have-capped (default: true). */
    dryRun?: boolean;
    /** Reconcile cadence (default 120). */
    tickIntervalSec?: number;
    /** Consecutive observations before acting (default 2). */
    debounceTicks?: number;
    /** Min wall-clock a candidate must persist (default 180). */
    debounceWindowSec?: number;
    /** Bound on a single spawn (default 45000). */
    respawnTimeoutMs?: number;
    /** P19 redie brake — respawns per window (default 3). */
    respawnCapPerWindow?: number;
    /** Redie cap window (default 21600 = 6h). */
    respawnCapWindowSec?: number;
    /** Separate infra-failure budget (default 6). */
    spawnFailureRetryCeiling?: number;
    /** Bound on pressure-deferral ticks before acting/escalating (default 10). */
    maxPressureBlockedTicks?: number;
    /** Wall-clock bound on pressure-deferral (default 1800 = 30m). */
    maxPressureBlockedSec?: number;
    /** Respawn fresh when no resume UUID (default false → raise attention). */
    allowFreshFallback?: boolean;
    /** Stale-`spawning` TTL (default respawnTimeoutMs + grace). */
    inflightSpawnTtlMs?: number;
  };
  /**
   * U4.5 — Rope-Health Alerts (docs/specs/u4-5-rope-health-alerts.md). The
   * in-server RopeHealthMonitor: its own bounded 30s evaluation loop over the
   * U4.3 PeerEndpointResolver.snapshot() seam, deterministic sleep-aware
   * classification (ok / degraded / peer-offline / urgent), episode-deduped
   * HIGH partition alerts, Tailscale key-expiry warnings, and the
   * GET /mesh/rope-health read surface the rope-health-digest job consumes.
   *
   * `enabled` is DELIBERATELY OPTIONAL (dev-gate convention): omitted from
   * ConfigDefaults so resolveDevAgentGate decides — LIVE on a development
   * agent day one, DARK on the fleet (the route 503s, no timer exists).
   */
  ropeHealth?: {
    /** Dev-gate convention: omit to let resolveDevAgentGate decide. */
    enabled?: boolean;
    /** Urgent (HIGH-alert) tier master — rides the same dev gate (default: true). */
    urgentEnabled?: boolean;
    /** Time-pinned flap filter on the all-down condition (default: 60000). */
    urgentDebounceMs?: number;
    /** Continuous health required before an episode ends (default: 600000). */
    clearSustainMs?: number;
    /** Tailscale key expiry warning horizon in days (default: 14). */
    keyExpiryWarnDays?: number;
    /**
     * Telegram topic id the rope-health-digest job delivers to (mirrors the
     * burnDetection.alertTopicId precedent — R-r2-8). Default UNSET: the digest
     * job LOGS only; the operator sets their hub topic id to get delivery.
     */
    digestTopicId?: number;
    /**
     * HARD CAP on self-wake urgent suppression (default: 300000). Bounded per
     * docs/audits/multi-machine-seamless-ux-audit-2026-07.md finding P1-A7:
     * SleepWakeDetector can emit FALSE wake events (event-loop stalls misread
     * as sleeps), so a "recently slept" signal is a short grace, never a veto.
     */
    wakeGraceMaxMs?: number;
  };
  /** Says once that an autonomous run has stopped. Read again at each check. */
  autonomousHeartbeat?: {
    /** Default true; false: no such message. */
    enabled?: boolean;
    /** Default false; true: the message is only logged. */
    dryRun?: boolean;
    /** No message within this many minutes of our last one (default 30; at least 5). */
    silenceThresholdMinutes?: number;
    /** Check cadence, ms (default 60_000; at least 30_000). */
    tickIntervalMs?: number;
    /** Conversations of helper sessions: topic number -> session that hears what is finished. There a session writes only to answer a person. No default. */
    helperTopics?: Record<string, string>;
  };
  /**
   * Periodic Goal Re-Alignment Phase 1 ("see it"). Dev-gated and dry-run
   * only: verified operator intake, durable priority ledger, and cached
   * alignment verdicts. No injection or operator notification exists in Phase 1.
   */
  goalRealignment?: {
    enabled?: boolean;
    /** Default true. False: a drifting/diverged verdict is injected as a note into
     *  the run's own session (never to a person), at most once per changed verdict. */
    dryRun?: boolean;
    /** Eligibility wake-up, not an unconditional LLM call. Default 60. */
    cadenceMinutes?: number;
    /** Window for discovering NEW priorities only. Never expires ledger rows. */
    recencyDays?: number;
    /** Prompt projection bound; ledger rows are never trimmed. */
    maxPriorities?: number;
  };
  throughputFloor?: {
    enabled?: boolean;
    flatlineMs?: number;
    tickMs?: number;
  };
  /**
   * Duplicate-session STAND-DOWN (docs/specs/duplicate-session-standdown.md).
   * Cooperative quiescence for the losing copy when one conversation has live
   * sessions on two machines: the copy stops STARTING tool calls and stops
   * EMITTING user-visible output, finishes the step it holds, and is then closed
   * by the bounded drained-close rule. It NEVER kills and NEVER blocks a read.
   *
   * `enabled` is OMITTED from the defaults (NOT hardcoded false) so
   * resolveDevAgentGate resolves it LIVE on a development agent and DARK on the
   * fleet; an explicit `false` still wins, including on a dev agent — the hook
   * honors it so a deliberately-disabled feature costs nothing per tool call.
   *
   * `dryRun` ships TRUE even on a dev agent: producers register entries and both
   * enforcement halves LOG their would-block/would-refuse verdicts while blocking
   * nothing, so the flip to enforcement rests on measured false-positive evidence
   * rather than hope. The flip is the operator's.
   */
  standDown?: {
    /** Dev-gate convention: omit to let resolveDevAgentGate decide. */
    enabled?: boolean;
    /** Log would-block/would-refuse verdicts and block nothing (default: true). */
    dryRun?: boolean;
    /** Hold back the reply of a session that was left behind once the owner's session has answered and has the text.
     *  Its own switch, on every agent and read at each reply; not written: it follows `enabled` and `dryRun`. */
    holdLeftoverReplies?: boolean;
    /** TTL for a drain-provable framework, minutes (default 60). */
    standDownTtlMinutes?: number;
    /** TTL where drain cannot be resolved (non-claude frameworks), minutes (default 15). */
    unprovableFrameworkTtlMinutes?: number;
    /** Corroborated drain observations required before `drained` (default 2). */
    drainConfirmTicks?: number;
    /** Consecutive failed re-verify legs before release (default 2). */
    releaseHysteresisTicks?: number;
    /** Ticks a mutual muzzle must persist before the tiebreak fires (default 2). */
    mutualMuzzleGraceTicks?: number;
    /** Latch-blocked re-registration attempts before the attention item (default 5). */
    latchBlockedAttentionThreshold?: number;
    /** Closed episodes per topic per 24h before the churn item fires (default 3). */
    closedEpisodeChurnThreshold?: number;
    /** Distinct expired episodes in 7d before the health item fires (default 2). */
    expiredEpisodeHealthThreshold?: number;
  };
  /**
   * Blocker Ledger — the durable resolution-workflow + memory layer that
   * COMPLETES Principle 1 ("almost every blocker is a false blocker — work it").
   * The deferral-detector / B16 / B17 path already DETECTS false-blocker framing;
   * the ledger turns a detected blocker into a gated pipeline
   * (candidate → authority-checked → access-requested → dry-run → live-run →
   * terminal) with structural evidence-of-work at every terminal so it can't be
   * gamed into deferral-laundering. Signal-only: it RECORDS and STRUCTURES;
   * it never blocks an outbound message (B16/B17 keep that authority). The one
   * judgment it carries — the `true-blocker` settle — routes through the Tier-1
   * B17 gate, never a brittle field-presence check.
   *
   * Ships DARK (enabled defaults false → routes 503). See
   * docs/specs/AUTONOMY-PRINCIPLES-ENFORCEMENT-SPEC.md (Piece 1).
   */
  blockerLedger?: {
    /**
     * Master switch. Deliberately OPTIONAL (dev-gate convention): when omitted,
     * the runtime resolves it via resolveDevAgentGate — LIVE on a development
     * agent, DARK on the fleet (the /blockers routes 503). Set explicitly to
     * force either way. Registered in DEV_GATED_FEATURES.
     */
    enabled?: boolean;
    /** Move terminal entries older than this many days to the archive file (default 30). */
    archiveAfterDays?: number;
    /** Default days until a settled true-blocker is reopened for a re-walk (default 30). */
    recheckAfterDays?: number;
    /** Consecutive no-new-evidence re-settles before escalating to the user (default 2). */
    maxNoEvidenceResettles?: number;
    /** Max free-text length accepted on any ledger field, in chars (default 4000). */
    maxFreeTextChars?: number;
    /**
     * "Self-Unblock Before Escalating" — the deterministic exhaustion checklist
     * that PRODUCES the failed-attempt evidence settleTrueBlocker requires (§5.1).
     * Deliberately OPTIONAL (dev-gate convention): when `enabled` is OMITTED the
     * runtime resolves it via resolveDevAgentGate — LIVE on a development agent,
     * DARK on the fleet. When ON, the run store is injected into BlockerLedger and
     * a true-blocker settle requires a verified, persisted checklist run (a caller-
     * embedded failedAttempt with no run is HARD-rejected). Registered in
     * DEV_GATED_FEATURES. Spec: docs/specs/self-unblock-before-escalating.md.
     */
    selfUnblockChecklist?: {
      /** Master switch — OMIT it (dev-gate decides). Set explicitly to force. */
      enabled?: boolean;
      /**
       * OPERATOR-DECLARED, fail-closed relevance map for the production probe
       * providers (the PRODUCER half, §5). Keyed by probe SOURCE name (e.g.
       * `org-bitwarden`, `cloud-vercel`, `cloud-cloudflare`) AND/OR by a vault key
       * name, each mapping to a list of NON-SECRET `service:scope` scope tags (e.g.
       * `{ "cloud-cloudflare": ["cloudflare:dawn-tunnel.dev"] }`). A source with no
       * entry advertises an EMPTY tag list → it is never surfaced as relevant
       * (fail-closed: under-self-unblock, never mis-apply). Nothing declared ⇒ every
       * probe non-matching ⇒ runs exhaust ⇒ behaves like today. Providers NEVER
       * infer relevance — this map is the only source of advertised tags (alongside
       * the live cloudflare zone list).
       */
      credentialScopeTags?: Record<string, string[]>;
    };
    /**
     * Durable org-Bitwarden session (§5.3) — a flag-gated, TTL+idle-bounded,
     * in-flight-only warm session the org-vault probe uses. The session value lives
     * in process memory ONLY (never log/config/temp/argv, never on the secretSync
     * path). Deliberately OPTIONAL (dev-gate convention): OMIT `enabled`. Spec:
     * docs/specs/self-unblock-before-escalating.md §5.3.
     */
    durableVaultSession?: {
      /** Master switch — OMIT it (dev-gate decides). Set explicitly to force. */
      enabled?: boolean;
      /** TTL (ms) for a derived warm session (default 600000 / 10 min). */
      ttlMs?: number;
      /** Idle-expiry (ms) before the warm session is dropped (default 120000 / 2 min). */
      idleMs?: number;
    };
  };
  rateLimitSentinel?: {
    /** Master kill switch (default: true). false → pre-feature behavior. */
    enabled: boolean;
    /**
     * #33 codex parity: enable the codex account-usage detection poll so a throttled
     * codex session gets the same backoff→verify→recover lifecycle Claude sessions get.
     * Ships DARK (default false). Rollback = set false.
     */
    codexUsageDetection?: boolean;
    /** Escalating wait (ms) before each re-engagement attempt. Last value repeats. */
    backoffScheduleMs?: number[];
    /** Max re-engagement attempts before escalating (default: 6). */
    maxAttempts?: number;
    /** Max wall-clock window (ms) before escalating (default: 1_800_000). */
    maxWindowMs?: number;
    /** Wait after a nudge before checking jsonl growth (default: 25_000). */
    verifyWindowMs?: number;
    /** Minimum spacing (ms) between user check-ins (default: 120_000). */
    checkInEveryMs?: number;
    /** Ignore repeat reports within this window (default: 60_000). */
    dedupeWindowMs?: number;
  };
  /**
   * SocketDisconnectSentinel — detects Claude Code's "socket connection closed
   * unexpectedly" family in tracked sessions and runs a bounded recovery loop
   * (notice → Enter retry → verify → escalate via the tone-gated /attention
   * path). Default-on. See docs/specs/silently-stopped-trio.md.
   */
  socketDisconnectSentinel?: {
    /** Master kill switch (default: true). */
    enabled: boolean;
    /** Backoff staircase (ms) between recovery attempts. Last value repeats. */
    backoffScheduleMs?: number[];
    /** Max recovery attempts before escalating (default: 4). */
    maxAttempts?: number;
    /** Wait after a nudge before declaring recovery (ms) (default: 60_000). */
    verifyWindowMs?: number;
    /** Scan-loop interval (ms) (default: 15_000). */
    tickIntervalMs?: number;
  };
  /**
   * Per-agent ResourceLedger — read-only CPU/memory + rate-limit-event
   * observability (mirrors TokenLedger). Phase A persists rate-limit events;
   * Phase B adds continuous CPU% + RSS sampling of the agent's own server
   * process and its spawned sessions. Never gates, throttles, or mutates any
   * runtime flow. See docs/specs/per-agent-resource-ledger.md.
   */
  resourceLedger?: {
    /**
     * Master kill switch. `undefined` resolves via the developmentAgent gate
     * for CPU/mem SAMPLING (live on echo, dark on the fleet); the Phase-A
     * rate-limit ledger is default-on regardless (only `enabled:false` disables
     * it). `false` → the ledger is null and `/resources/*` route 503s.
     */
    enabled?: boolean;
    /** CPU/memory sampling cadence (ms) while active (default: 60_000). */
    sampleIntervalMs?: number;
    /** Sampling cadence (ms) while idle — backs off the idle CPU floor (default: 5min). */
    idleSampleIntervalMs?: number;
    /** Retain CPU/mem samples for this many days; older rows pruned (default: 7). */
    retentionDays?: number;
  };
  /**
   * Overload admission (trustworthy-machine-load Part C): close this machine to new
   * automatic work while it is saturated/impaired, keep one host-wide recovery slot
   * for an operator session, and advertise the state so placement skips it.
   * `enabled` undefined resolves via the developmentAgent gate; `dryRun` defaults
   * true (log would-refuse, refuse nothing). Status: GET /work-admission.
   */
  workAdmission?: {
    enabled?: boolean;
    dryRun?: boolean;
    /** Consecutive ok/elevated samples (15 s each) before admission reopens (default 5). */
    reopenAfterGoodSamples?: number;
    /** Consecutive saturated/impaired samples before the self-help notice (default 3). */
    selfHelpAfterSaturatedSamples?: number;
  };
  /**
   * Overload shed (trustworthy-machine-load Part D): move existing conversations off
   * this machine once its admission has stayed closed for 3 minutes, one at a time,
   * through the ownership reconciler. `enabled` undefined resolves via the
   * developmentAgent gate; `dryRun` defaults true (log would-move, move nothing).
   * Status: GET /overload-shed.
   */
  overloadShed?: {
    enabled?: boolean;
    dryRun?: boolean;
    /** Admission must stay closed this long before this machine sheds (default 180000). */
    sourceAfterMs?: number;
    /** Breaker: moves proposed per hour from this machine (default 2). */
    maxMovesPerHour?: number;
    /** Same-topic cooldown, and how long a machine seen refusing work is not a target (default 1800000). */
    recentShedMs?: number;
    /** A topic that arrived or moved is left alone this long; follows the topic across machines (default 6 h). */
    topicCooldownMs?: number;
  };
  /**
   * ActiveWorkSilenceSentinel — topic-independent watchdog: a session that was
   * actively producing output goes silent for N minutes. Covers the gap left
   * by SessionWatchdog (needs a running child), SessionMonitor (topic-bound
   * only), and PresenceProxy (needs a user message). Default-on. See
   * docs/specs/silently-stopped-trio.md.
   */
  activeWorkSilenceSentinel?: {
    /** Master kill switch (default: true). */
    enabled: boolean;
    /** Registry-walk interval (ms) (default: 60_000). */
    tickIntervalMs?: number;
    /** Output-gap that triggers detection (ms) (default: 900_000 = 15m). */
    silenceThresholdMs?: number;
    /** Wait after the nudge before escalating (ms) (default: 30_000). */
    verifyWindowMs?: number;
    /**
     * Auto-heal ladder (DARK, default: false). When true, a confirmed-silent
     * session that doesn't respond to the nudge is respawned fresh
     * (conversation preserved via --resume) instead of only asking the user.
     * The respawn is loop-capped by maxAutoRecoveries, and a failed respawn
     * leaves a recovery-failed state so it never re-fires on the same session.
     */
    autoRecover?: boolean;
    /** Max auto-respawn attempts per session before falling back to asking (default: 1). */
    maxAutoRecoveries?: number;
  };
  /**
   * BurnDetection — the token-burn detection + bounded auto-heal system
   * (docs/specs/token-burn-detection-and-self-heal.md). All fields optional;
   * absence preserves the shipped defaults. The system starts unconditionally
   * unless `enabled` is explicitly false.
   */
  burnDetection?: {
    /** Master kill-switch for the whole burn-detection + auto-heal system (default: true). */
    enabled?: boolean;
    /** Single attribution_key share of trailing-24h spend that trips the absolute-share trigger (default: 0.25). */
    absoluteShareThreshold?: number;
    /**
     * Minimum last-1h tokens for the absolute-share trigger to fire (activity
     * gate, default: 0 → require strictly positive recent spend). A key whose
     * 24h share is high but whose current rate is at/below this floor is a
     * finished burst, not a live burn — gating on it stops the "consumed X% of
     * 24h spend … Projected 0 tokens" re-alarm.
     */
    absoluteShareActivityFloorTokens?: number;
    /** false = detect and slow the culprit, but send no Telegram alert (default: true). */
    notify?: boolean;
    /** Telegram topic the runbook posts burn alerts to (default: 8615). */
    alertTopicId?: number;
    /** Auto-install a bounded throttle when a KNOWN component is flagged (default: true). */
    autoThrottle?: boolean;
    /** Auto-throttle even on unknown:: keys (default: false → alert-only on unknown). */
    autoThrottleOnUnknown?: boolean;
  };
  /**
   * ContextWedgeSentinel — detects the Claude Code "thinking/redacted_thinking
   * blocks in the latest assistant message cannot be modified" 400 fast-fail
   * wedge (a cancelled tool call inside a parallel batch corrupts the latest
   * assistant turn's thinking block, so every subsequent resume 400s instantly
   * and the session is permanently dead while still emitting output). A nudge
   * cannot fix it; recovery is a FRESH respawn (kill + clear the topic's resume
   * UUID so the bridge does not --resume the corrupted transcript).
   *
   * Detection/audit ships default-ON (housekeeping — harmless, kills nothing).
   * The destructive respawn is gated behind `autoRecovery` (default OFF + dryRun)
   * and rides the Graduated Feature Rollout track (rollout-flag-path:
   * monitoring.contextWedgeSentinel.autoRecovery). See
   * docs/specs/context-wedge-sentinel.md.
   */
  contextWedgeSentinel?: {
    /** Master kill switch for detection + audit (default: true). */
    enabled: boolean;
    /** Scan-loop interval (ms) (default: 20_000). */
    tickIntervalMs?: number;
    /** How long the signature must persist as the non-progressing session tail
     *  before the wedge is confirmed (ms) (default: 45_000). Guards against a
     *  session merely discussing the error or a transient render. */
    confirmWindowMs?: number;
    /** Pane lines to capture when scanning for the signature (default: 30). */
    captureLines?: number;
    /**
     * Destructive auto-recovery (fresh respawn). The Graduated-Feature-Rollout
     * staged flag: dark (enabled:false) → dry-run (enabled:true + dryRun:true,
     * logs would-respawn) → live (enabled:true + dryRun:false) → default-on
     * (shipped default enabled:true). Read at runtime as a fallback against the
     * shipped default so a default flip propagates fleet-wide with no migration.
     */
    autoRecovery?: {
      /** Whether confirmed wedges are auto-respawned (default: false). */
      enabled: boolean;
      /** When true, log the would-respawn decision but kill nothing (default: true). */
      dryRun?: boolean;
    };
  };
  /**
   * Codex session-wedge SELF-recovery — escalates PAST the StuckInputSentinel
   * keypress ladder when a codex injection is still stuck at the prompt. The
   * server-process sentinel requests a tier-C recovery (server restart + queue
   * replay) via SessionRecoveryChannel; the lifeline-process consumer executes
   * it (that's where ServerSupervisor lives). Highest blast radius (restarts the
   * agent server), so it ships dark + dry-run and rides the Graduated-Feature-
   * Rollout track. Absence of this block = OFF (read with fallback defaults, so
   * no config migration is needed). See docs/specs/CODEX-SESSION-WEDGE-SELF-RECOVERY.md.
   */
  codexWedgeRecovery?: {
    /** Master gate: when true the sentinel escalates to a tier-C request AND the
     *  lifeline consumer runs (default: false → legacy exhaust-and-stop). */
    enabled: boolean;
    /** When true (default), the lifeline logs the would-restart and acks recovered
     *  WITHOUT restarting. Flip to false only after a dry-run soak. */
    dryRun?: boolean;
    /** Minimum gap (ms) between tier-C restarts for the same session — the durable
     *  cross-restart loop guard (default: 600_000 = 10min). */
    restartCooldownMs?: number;
    /** Ticks the sentinel waits for an ack before giving up, bounded (default: 6). */
    escalationTimeoutTicks?: number;
  };
  /**
   * SleepWakeDetector CPU-starvation guard tuning. All optional — the class ships
   * sane defaults, so absence of this block (every existing agent) still gets the
   * fix on update with no config migration. Read at runtime as a fallback against
   * the shipped defaults.
   */
  sleepWake?: {
    /** loadavg[0]/cpuCount above which a SHORT drift is treated as CPU starvation
     *  (suppressed, not a wake). Default: 1.5. Set high to disable the guard. */
    maxLoadRatio?: number;
    /** A drift at least this long (seconds) is always treated as real sleep,
     *  regardless of load. Default: 300. */
    longSleepFloorSeconds?: number;
    /** Minimum gap (ms) between EMITTED wakes; short drifts within it are
     *  rate-limited. Long sleeps bypass it. Default: 60000. */
    minWakeIntervalMs?: number;
    /** A SHORT drift within this window (ms) of a PRIOR short drift, while load is
     *  above `recentDriftLoadFloor`, is treated as recurring CPU starvation and
     *  suppressed — catching the moderate-load band (below `maxLoadRatio`) where
     *  isolated drifts dodge the consecutive burst floor. Default: 300000 (5 min).
     *  Set 0 to disable this guard. */
    recentDriftWindowMs?: number;
    /** loadavg[0]/cpuCount above which the recent-drift recurrence guard applies.
     *  Below this, a recurring short drift is trusted as a real brief sleep. Default:
     *  1.0 (the oversubscription threshold; the host has more runnable work than cores). */
    recentDriftLoadFloor?: number;
  };
  /**
   * SessionReaper — pressure-aware reaper of idle-but-alive sessions. The only
   * monitor that *kills* on a heuristic, so it ships OFF + dry-run by default.
   * See docs/specs/SESSION-REAPER-SPEC.md and DEFAULT_SESSION_REAPER_CONFIG.
   */
  sessionReaper?: {
    enabled: boolean;
    dryRun?: boolean;
    tickIntervalSec?: number;
    minAgeMinutes?: number;
    confirmObservations?: number;
    confirmWindowMinutes?: number;
    paneCaptureLines?: number;
    recentUserWindowMinutes?: number;
    idleThresholdModerateMinutes?: number;
    idleThresholdCriticalMinutes?: number;
    normalTierReaps?: boolean;
    maxReapsPerTick?: number;
    maxReapsPerHour?: number;
    finalGraceSec?: number;
    protectOpenCommitments?: boolean;
    /** Staleness horizon (minutes) for the open-commitment veto: an open commitment
     *  protects a session only while a user message arrived within this window; past
     *  it the commitment is treated as abandoned and no longer blocks reaping.
     *  Default 480 (8h) — "no message today ⇒ reapable even with an open commitment". */
    staleCommitmentWindowMinutes?: number;
    /** When true, a stale-idle session (no user message within staleCommitmentWindowMinutes)
     *  also has its `active-process` existence-veto relaxed, so its own idle children
     *  (e.g. idle MCP servers) stop shielding a 24h-abandoned session. It STILL must be
     *  positively idle + flat-transcript + confirmed across ticks to reap. Default true. */
    reapStaleIdleWithActiveChildren?: boolean;
    /** CPU pressure: 1-min load ÷ cores at/above which pressure is `moderate`
     *  (overall tier = worst of memory and CPU). Default 1.0. */
    cpuModerateLoadPerCore?: number;
    /** CPU pressure: load-per-core at/above which pressure is `critical`.
     *  Default 1.5. Decides cpuTier ONLY under `cpuSignal: 'load'`. */
    cpuCriticalLoadPerCore?: number;
    /**
     * Which CPU signal decides cpuTier (spec reaper-pressure-signals). `'busy'` (default):
     * sampled real CPU busy % from os.cpus() tick deltas. `'load'`: the legacy 1-min load ÷
     * cores — the rollback lever. The load average read 9.4/core on 2026-10-25 while the
     * CPU was 36-44% idle (macOS counts I/O-blocked threads), so it is no longer the default.
     */
    cpuSignal?: 'busy' | 'load';
    /** Busy-% at/above which cpuTier is `moderate` (cpuSignal 'busy'). Default 75. */
    cpuModerateBusyPct?: number;
    /** Busy-% at/above which cpuTier is `critical` (cpuSignal 'busy'). Default 90. */
    cpuCriticalBusyPct?: number;
    /** Under CPU pressure, require positive descendant-CPU progress before the
     *  `active-process` existence-veto keeps a session — so a wedged/idle child
     *  (live PID, ~0 CPU) no longer holds an otherwise-reapable idle session
     *  hostage under host load. No-op off-pressure and when CPU can't be sampled;
     *  falls through to the transcript-growth + positive-idle checks (which still
     *  must clear). Ships dark; dev agents enable it via `developmentAgent`. */
    cpuAwareActiveProcessKeep?: boolean;
    /** Idle floor (CPU-seconds per wall-second) below which descendant CPU
     *  progress counts as "flat" for `cpuAwareActiveProcessKeep`. Default 0.02. */
    cpuActiveMinRatePerSec?: number;
    /** OBSERVE-ONLY busy-orphan detection (inverse of cpuAwareActiveProcessKeep):
     *  under pressure, when a session is kept by an `active-process` veto whose
     *  child is BURNING CPU yet the session itself is idle (idle prompt + flat
     *  transcript) across an extended dwell, record a `busy-orphan-suspected`
     *  audit row. Never changes the keep/kill decision. Ships dark; dev agents
     *  enable via `developmentAgent`. */
    busyOrphanDetection?: boolean;
    /** Consecutive suspect ticks before a `busy-orphan-suspected` row is emitted.
     *  Default 5 (~10 min at the default 120s tick). */
    busyOrphanConfirmTicks?: number;
    /** Post-transfer closeout (2026-06-05): close a topic-bound session whose
     *  topic is now OWNED BY ANOTHER MACHINE in the session pool — otherwise
     *  the old machine keeps a duplicate session doing duplicate work after a
     *  move/failover. The close goes through the guarded terminate authority
     *  (KEEP-guard vetoes are audited and retried). Default true; inert on
     *  single-machine installs (no ownership registry → rule never fires). */
    topicMovedCloseout?: boolean;
    /** Consecutive ticks a topic must be observed owned-elsewhere before the
     *  closeout fires (absorbs transfer races). Default 2 (~4 min). */
    topicMovedConfirmTicks?: number;
    /** Post-transfer closeout CORRECTNESS gate (F1,
     *  docs/specs/post-transfer-closeout-correctness.md). When on, the closeout
     *  verifies the owning machine ACTUALLY has a live session for the topic
     *  before shedding the local leftover — never terminating the sole live
     *  worker on a stale/unverified ownership record (false/unknown/dep-absent →
     *  WITHHOLD, fail-closed). Also re-keys the closeout breaker counters on the
     *  stable TOPIC id and adds the narrow `bypassRecentUserMessageForConfirmedMove`
     *  on a liveness-confirmed move. OMITTED here (NOT hardcoded) so
     *  resolveDevAgentGate resolves it LIVE on a dev agent / DARK on the fleet
     *  (registered in DEV_GATED_FEATURES). When OFF the closeout is byte-identical. */
    closeoutLivenessGate?: boolean;
  };
  /**
   * Reap-notification (UNIFIED-SESSION-LIFECYCLE §P3). The single listener on
   * `sessionReaped` that tells a person about work that was stopped before it was
   * finished and does not start again by itself. Default ON; every other closing
   * is only recorded in the reap-log.
   */
  reapNotify?: {
    enabled?: boolean;
    /** Durable delivery via store + ReapNoticeDrain (R1.3). false reverts
     *  delivery to the direct send — the durability rollback lever
     *  (R1's durability claim lapses, stated).
     *  CODE-defaulted true; deliberately NOT in ConfigDefaults. */
    drainEnabled?: boolean;
  };
  /**
   * Mid-work resume queue (reap-notify spec Part B). Classified in
   * DARK_GATE_EXCLUSIONS (cost-bearing: the drainer spawns sessions / makes
   * LLM calls). ALL keys are CODE-defaulted — deliberately NOT registered in
   * ConfigDefaults, so the later fleet flip of the shipped `dryRun` default
   * actually takes effect. Shipped posture: enabled + dryRun (observe-only)
   * fleet-wide; the dev agent flips dryRun locally for the soak.
   */
  resumeQueue?: {
    enabled?: boolean;
    dryRun?: boolean;
    drainIntervalSec?: number;
    requiredCalmTicks?: number;
    maxAttempts?: number;
    maxResurrections?: number;
    entryTtlHours?: number;
    maxQueueSize?: number;
    breakerThreshold?: number;
    breakerCooldownMin?: number;
    includeOperatorKills?: boolean;
    /** The observe-only Tier 1 LLM check's own experiment lever. */
    tier1Check?: boolean;
    /**
     * Stale-emergency-pause auto-recovery (spec:
     * resume-queue-stale-emergency-pause.md). Layer 2 auto-resumes a stale
     * emergency/sentinel pause only when an active-autonomous-run entry was
     * queued STRICTLY MORE than this many minutes after the pause began
     * (default 60). CODE-defaulted in the drainer (absent from ConfigDefaults).
     */
    staleEmergencyPauseAutoResumeMin?: number;
    /**
     * Master off-switch for Layer 2 (the bounded auto-resume behavior change;
     * default true). Layer 1 (the paused-with-waiting-work alert) is unaffected
     * and always on.
     */
    autoResumeStalePause?: boolean;
    /**
     * G2 (agent-always-reachable): how long a pressure-held revival may wait
     * (calm-ticks gate) before the drainer surfaces ONE plain-English notice via
     * the deterministic raiseAggregated funnel — never silent (closes topic-28744).
     * Default ~20min (≈2 reaper ticks). CODE-defaulted in the drainer (absent from
     * ConfigDefaults). 0 disables the notice (the notice never gates a revival).
     */
    pressureHeldNoticeMs?: number;
    /**
     * FD5 (autonomous-run-outlives-session): auto-heal a stale FOREIGN-host
     * resume-queue lock when it is provably a single-host RENAME (local FS + dead
     * pid + stale heartbeat), instead of disabling the queue. Fleet default FALSE
     * (touches a durable-state-corruption invariant — never "cheap"); resolves
     * TRUE on a development agent, dryRun-first. CODE-defaulted (absent from
     * ConfigDefaults — preserves the fleet flip).
     */
    autoHealStaleHostLock?: boolean;
    /**
     * GAP-B commitment-evidence backstop (spec:
     * autonomous-registration-guarantee.md, Part B). When an age-limit reap hits
     * a topic with NO per-topic autonomous-run state file but a FRESH qualifying
     * open agent-commitment corroborated by a recent user message (D8), inject
     * `build-or-autonomous-active` so an UNregistered-but-working run survives.
     *
     * Ships DARK (the containment): `enabled` is OMITTED so the injection is OFF
     * on BOTH fleet AND dev by default — no injection ⇒ no revival ⇒ the
     * 2026-06-13 loop is structurally impossible while dark. Set `enabled:true`
     * to arm; `dryRun:true` (the default when armed) logs "would inject" without
     * tagging the candidate, so a dark-soak can confirm KEEP/eligibility agree on
     * real data BEFORE evidence actually flows. CODE-defaulted (absent from
     * ConfigDefaults — the resumeQueue.* dark-default discipline, no migration).
     */
    commitmentEvidence?: {
      enabled?: boolean;
      dryRun?: boolean;
      /** Freshness horizon on `createdAt` (D1). Default 6h. */
      freshCommitmentWindowMs?: number;
    };
  };
  /**
   * AgentWorktreeReaper (Responsible Resource Usage — OS resource hygiene).
   * Reclaims stale CLI-created worktrees under the agent's `.worktrees/` that are
   * merged + clean + inactive. Ships OFF + dry-run (deletes on a heuristic); a
   * dry-run pass + GET /worktrees/agent-reaper report what it WOULD reclaim.
   */
  agentWorktreeReaper?: {
    enabled?: boolean;
    dryRun?: boolean;
    reapIntervalMs?: number;
    /** Delay before the one-time initial pass after boot (default 15 min).
     *  Servers restart far more often than the 24h interval, so without an
     *  initial pass the reaper never runs. <= 0 disables the initial pass. */
    initialPassDelayMs?: number;
    maxReapsPerPass?: number;
    /** Catch multi-commit squash-merges via GitHub merged-PR state (default true;
     *  fail-safe to git-cherry-only). Set false to disable the network call. */
    githubMergeCheck?: boolean;
  };
  /**
   * SingleInstanceLock — the server-boot fork-bomb guard (docs/specs/
   * forkbomb-prevention-simple.md). This block tunes the 2026-07-08 hostname-flap
   * auto-heal: when this host's `os.hostname()` FLAPS (e.g. mac.lan ↔
   * Justins-MacBook-Pro-99), a dead-holder lock stamped with the old name looks
   * FOREIGN and wedges every boot. `autoHealStaleHostRename` reclaims such a lock
   * IFF it is provably a single-host rename (dead pid + `df -P` host-local + a
   * heartbeat older than `staleHostRenameMs`) — fail-closed on any doubt. Fleet
   * default FALSE (touches the boot single-instance invariant); resolves TRUE on a
   * development agent via the dev-agent gate. CODE-defaulted (absent from
   * ConfigDefaults — preserves the fleet flip). Mirrors resumeQueue.autoHealStaleHostLock.
   */
  singleInstanceLock?: {
    autoHealStaleHostRename?: boolean;
    /** Heartbeat-staleness floor (ms) for the rename auto-heal. Default 300000. */
    staleHostRenameMs?: number;
  };
  /**
   * OrphanedWorkSentinel — the silent-uncommitted-death backstop (2026-06-12,
   * topic 22367). Detects agent worktrees with uncommitted work whose owning
   * session is DEAD and that have SETTLED, and hands each find once to
   * the session named in `reader`; needs nothing registered (it reads the stranded work
   * off disk — the case the PromiseBeacon escalation ladder can't see). Signal-
   * only. The hourly worker pass uses neither `scanIntervalMs` nor `preserveWork`.
   * `enabled` is OMITTED from the default so the developmentAgent dark-feature
   * gate decides (LIVE on a dev agent, DARK on the fleet). GET /orphaned-work.
   */
  orphanedWorkSentinel?: {
    enabled?: boolean;
    scanIntervalMs?: number;
    settleMs?: number;
    preserveWork?: boolean;
    maxFlagsPerPass?: number;
    /** Session that receives abandoned edits, or 'file-only' when a local sweep reads the ledger. */
    reader?: string;
  };
  /**
   * ExternalHogSentinel (CMT-1901, docs/specs/external-hog-zombie-autokill-sentinel.md)
   * — surfaces any sustained EXTERNAL CPU hog (broad observability) and AUTO-KILLS one
   * narrow class: orphaned Electron editor extension-host WRAPPERS (the 2026-07-03
   * MongoDB-exthost incident). The intelligence (zombie-classify) decides kill/leave/
   * alert WITHIN a mechanical veto-only safety floor; a kill executes iff
   * `floor_pass && classifier === 'kill'`. `enabled` is OMITTED so the runtime resolves
   * it through the developmentAgent dark-feature gate (resolveDevAgentGate): LIVE on a
   * dev agent, DARK on the fleet. `dryRun: true` is the canary — live-on-dev scans,
   * classifies, and LOGS would-kills but kills NOTHING until a deliberate PIN-gated arm.
   * The numeric kill-gate knobs are read-time CLAMPED to code-defined minimums.
   * Registered in DEV_GATED_FEATURES; GET /external-hog. Machine-local by design
   * (hardware-bound-resource — a host OS process is bound to one kernel).
   */
  /**
   * SingleMachineFailoverGapDetector — a pure SIGNAL-only guard: the leading machine asks
   * whether a second machine may lead AND can answer. If none for fifteen minutes, ONE line
   * to the owner names each machine and its reason; it closes itself. Never changes who leads. `enabled` is OMITTED so the runtime resolves it through the
   * developmentAgent dark-feature gate (resolveDevAgentGate): LIVE on a dev agent, DARK
   * on the fleet. `dryRun: true` is the graduated-rollout first rung — it computes +
   * counts would-raise but raises NOTHING until a deliberate dryRun:false flip.
   * Registered in DEV_GATED_FEATURES; GET /pool/failover-gap.
   */
  singleMachineFailoverGap?: {
    /** Give a repair session an hour before opening the owner notice. */
    reader?: { session: string; machine: string };
    enabled?: boolean;
    dryRun?: boolean;
  };
  /**
   * MissingLoginSessionDetector (increment 2) — a pure SIGNAL-only guard that
   * surfaces the "a live session is running on an account whose local login has
   * gone missing" gap BEFORE the session walls silently (the 2026-07-22 justin-gmail
   * silent auth-death): a running session bound to an account the subscription pool
   * flagged `identityDrift.repairState === 'owner-relogin-required'` /
   * `actualAccountId === 'missing-local-login'` → ONE deduped HIGH attention item.
   * Never swaps, re-logins, or touches a session. `enabled` is OMITTED so the
   * runtime resolves it through the developmentAgent dark-feature gate
   * (resolveDevAgentGate): LIVE on a dev agent, DARK on the fleet. `dryRun: true`
   * is the graduated-rollout first rung — it computes + counts would-raise but
   * raises NOTHING until a deliberate dryRun:false flip. Registered in
   * DEV_GATED_FEATURES; GET /pool/missing-login.
   */
  missingLoginSession?: {
    enabled?: boolean;
    dryRun?: boolean;
  };
  externalHogSentinel?: {
    enabled?: boolean;
    dryRun?: boolean;
    /** Read-only scan cadence (default 60s). */
    scanIntervalMs?: number;
    /** Sustained-hog threshold in core-equivalents (default 1.5). Read-time clamped. */
    cpuCoreThreshold?: number;
    /** N delta windows a candidate must exceed the threshold across (default 3). Clamped. */
    sustainedSampleCount?: number;
    /** Length of each rolling delta window (default 30s). Clamped. */
    sampleWindowMs?: number;
    /** Poll single-flight budget, sized to the cheap stage-1 scan (default 20s). */
    singleFlightBudgetMs?: number;
    /** Kill-time CPU re-confirm micro-window (default 2500ms). */
    killTimeCpuRecheckWindowMs?: number;
    /** SIGTERM→SIGKILL grace, widened for mid-write language servers (default 12s). */
    sigtermGraceMs?: number;
    /** In-flight-kill-set eviction ceiling (default 3×sigtermGraceMs ≈ 36s). */
    inFlightKillTtlMs?: number;
    /** Narrow-fd-skip defer cap before proceeding to SIGKILL (default 3). */
    maxKillDeferrals?: number;
    /** P19 kills of the same signature per rolling hour before the breaker (default 3). */
    killLedgerMaxPerSignaturePerHour?: number;
    /** Max classifier calls per scan, worst-CPU-first (default 4; < hostSpawnCap). */
    maxClassificationsPerScan?: number;
    /** Classifier verdict cache TTL keyed on the full identity tuple (default 300s). */
    classifierCacheTtlMs?: number;
    /** Classifier verdict cache max entries (default 256). */
    classifierCacheMaxEntries?: number;
    /** In-flight-kill set size cap (default 64). */
    inFlightKillSetMax?: number;
    /** P17 coalesced-notice budget per window (default 4). */
    noticeBudgetPerWindow?: number;
    /** P17 coalescing window (default 600s). */
    noticeWindowMs?: number;
  };
  /**
   * Turn-End Self-Deferral Guard (Phase A / shadow; docs/specs/turn-end-self-
   * deferral-guard.md §3.4, FD8). The UnjustifiedStopGate authority offers an
   * allow-class U_SELF_DEFERRAL classification and RECORDS it as shadow
   * telemetry — Phase A blocks NOTHING. `enabled` is OMITTED from ConfigDefaults
   * so the developmentAgent dark-feature gate decides (LIVE on dev, DARK on the
   * fleet). Registered in DEV_GATED_FEATURES.
   */
  selfDeferralGuard?: {
    enabled?: boolean;
  };
  /**
   * CMT-2204: the UnjustifiedStopGate records the credential-scrubbed stop
   * reason + recent turns it judged under its provenance row's machine-local
   * `_contentFull`, plus a content-free prompt sha, so its decisions can be
   * replayed. `enabled` is OMITTED from ConfigDefaults so resolveDevAgentGate
   * decides (LIVE on dev, DARK on the fleet). Registered in DEV_GATED_FEATURES.
   */
  stopGateReplayInput?: {
    enabled?: boolean;
  };
  /**
   * UnjustifiedStopGate time budget (CMT-2817). ONE number from which the
   * authority's client abort (= budget), LLM share (budget − 400ms) and the Stop
   * hook's wait (budget + 500ms, read from /internal/stop-gate/hot-path) are
   * derived. Default 14000ms; a positive value is clamped to [1000, 20000]; an
   * invalid value uses the default. Read at boot (restart applies a change).
   * Intentionally NOT in ConfigDefaults so the code default can move forward.
   */
  unjustifiedStopGate?: {
    timeBudgetMs?: number;
  };
  /**
   * StrandedTopicSentinel (stranded-inbound-self-heal) — a pure-signal detector
   * that surfaces a Telegram/Slack topic whose owner machine is online-by-
   * heartbeat but unable to serve (quota-walled or adapter-disconnected) while a
   * healthy machine holds the lease, so inbound is silently dead for that topic.
   * Raises ONE aggregated attention item per (owner-machine, stranding window);
   * MUTATES NOTHING (no ownership CAS, no pin write, no session kill). `enabled`
   * is OMITTED from ConfigDefaults so the developmentAgent dark-feature gate
   * decides (LIVE on dev, DARK on fleet). Registered in DEV_GATED_FEATURES.
   * GET /guards row + lastTickAt liveness.
   */
  strandedTopicSentinel?: {
    enabled?: boolean;
    /** Tick cadence (ms). Default 60s. */
    tickMs?: number;
    /** Dwell the unable-to-serve condition must hold before emitting (ms). Default 30s. */
    dwellMs?: number;
    /** A beat older than this is not a genuine rich beat (ms). Default 45s. */
    freshnessBoundMs?: number;
    /** Owner must have zero stranded topics for N consecutive ticks before its window closes. Default 3. */
    clearAfterTicks?: number;
  };
  /**
   * Build-Session Yield Safety (ACT-839; spec BUILD-SESSION-YIELD-SAFETY-SPEC).
   * A reaped session whose worktree holds uncommitted work becomes resume-
   * eligible (a new `uncommitted-worktree-work` WorkEvidence value, collected
   * pre-kill via the shared worktreeDirtyCheck), and the revived session gets a
   * durably-tracked obligation to commit/preserve it. `enabled` is OMITTED so
   * the developmentAgent dark-feature gate decides (LIVE on dev, DARK on fleet,
   * per the Maturation Path standard). Registered in DEV_GATED_FEATURES.
   * (Config-path note: top-level `monitoring.yieldSafety` rather than the spec's
   * `monitoring.resumeQueue.yieldSafety` — `resumeQueue.*` keys are deliberately
   * code-defaulted and absent from ConfigDefaults, so a sibling top-level block
   * matching orphanedWorkSentinel is the clean home.)
   */
  yieldSafety?: {
    enabled?: boolean;
    /** Hard timeout for the pre-kill dirty-check git subprocess (ms). */
    dirtyCheckTimeoutMs?: number;
    /** Per-resolved-worktree-path dirty-check cache TTL (ms). */
    dirtyCheckCacheTtlMs?: number;
    /** Revives before the give-up path preserves instead of reviving again. */
    resurrectionCap?: number;
    /** Build-residue path prefixes/globs that don't count as "real work". */
    residueDenylist?: string[];
    /** Per-file / total caps for the preservation patch (bytes). */
    preservationMaxFileBytes?: number;
    preservationMaxTotalBytes?: number;
  };
  /**
   * Operator Authorization Request (agent proposes → operator approves one-tap).
   * `enabled` is dev-gated (resolveDevAgentGate) — enabled-on-dev / dark-on-fleet —
   * so it is OMITTED from ConfigDefaults. Spec: OPERATOR-AUTHORIZATION-REQUEST-SPEC.md.
   */
  authorizationRequests?: {
    enabled?: boolean;
    /** Max pending requests per proposing agent before 429 (FD-13). */
    pendingCapPerAgent?: number;
  };
  /**
   * McpProcessReaper (RESPONSIBLE-RESOURCE-USAGE — MCP-leak fix, Option B).
   * Reaps leaked MCP-server children (playwright-mcp / mcp-remote / instar
   * stdio) whose owning session is dead/stale or fully orphaned. Killing a
   * session's main pid doesn't cascade to MCP children, so they accumulate for
   * days. Ships OFF + dry-run; GET /processes/mcp-reaper exposes the dry-run
   * verdict. NEVER reaps a proc under a live/tracked or external tmux session.
   */
  mcpProcessReaper?: {
    enabled?: boolean;
    dryRun?: boolean;
    minAgeMs?: number;
    reapIntervalMs?: number;
    maxReapsPerPass?: number;
    maxAncestorHops?: number;
  };
  /**
   * CodexArmSessionSweeper (spec docs/specs/codex-arm-session-leak-and-sweeper.md).
   * Closes the detached `instar-codex-arm-*` tmux sessions codexHookArm leaks when
   * the process that created them is killed before its `finally` runs — which is
   * PostUpdateMigrator on every update, during which the server restarts (~8
   * orphans/day measured on one laptop; 41 retired by hand across two sweeps).
   * Reads the MACHINE (`tmux ls`), never instar's own session registry, because an
   * arm session is never registered there — the exact reason the leak was invisible
   * (`GET /sessions` said 11 while the machine held 112). Ships enabled in DRY-RUN:
   * the source fix stops new orphans, so the sweeper reports the backlog and kills
   * nothing until `dryRun: false`. GET /codex-arm-sweeper.
   */
  codexArmSessionSweeper?: {
    enabled?: boolean;
    /** Default true: report would-kills (`wouldKillDistinct`), kill nothing. */
    dryRun?: boolean;
    /** Default 900_000; clamped to a 300_000 floor (~2x the ~150 s modeled arming budget). */
    maxAgeMs?: number;
    sweepIntervalMs?: number;
    initialPassDelayMs?: number;
    /** Kill ATTEMPTS per pass (dry-run and failures count). Default 50. */
    maxKillsPerPass?: number;
    /** Wall-clock budget per pass for the synchronous kill path. Default 3000. */
    maxPassMs?: number;
    /** Consecutive unreadable passes before the breaker opens. Default 5. */
    maxConsecutiveListFailures?: number;
    /** While open, one probe is let through every this many passes. Default 6. */
    breakerProbeEveryPasses?: number;
    /** Failed kills of one name before it is never retried. Default 3. */
    maxKillFailuresPerSession?: number;
  };
  /**
   * Agent hard-sleep — SleepController decision foundation (RESPONSIBLE-RESOURCE-
   * USAGE, Stage B; docs/specs/agent-hard-sleep-controller.md). Decides whether a
   * deeply-idle agent may drop its server to near-zero footprint, with safety
   * guards (held lease / in-flight / imminent job). Ships OFF + dry-run: observes
   * + audits, never stops a server. GET /sleep exposes the live verdict.
   */
  agentSleep?: {
    enabled?: boolean;
    dryRun?: boolean;
    tickIntervalSec?: number;
    idleGraceMs?: number;
    deepIdleMs?: number;
    wakeLeadMs?: number;
  };
  /**
   * Unkillability backstop (UNIFIED-SESSION-LIFECYCLE §P5). Watches for sessions
   * the conservative KEEP-rules would protect forever — one that FAKES work, or
   * one stuck `indeterminate` — and raises a SINGLE deduped Attention item for an
   * operator decision (never an auto-kill). Default ON; signal-only.
   */
  staleBackstop?: {
    enabled?: boolean;
    tickIntervalSec?: number;
    unverifiableEscalateMinutes?: number;
    /** No-progress window for conversational/autonomous sessions (default 180,
     *  forgiving — they idle between turns + while waiting on long tool calls). */
    conversationalEscalateMinutes?: number;
    indeterminateEscalateCount?: number;
    progressFloorBytes?: number;
  };
  /**
   * Failure-Learning Loop (docs/specs/FAILURE-LEARNING-LOOP-SPEC.md) — instar
   * self-hosting dev-process forensics. Ships OFF (registers itself on the
   * rollout board). When enabled, the FailureLedger + /failures routes + the
   * analyzer come alive; toolchain attribution is instar-repo-local. The gates
   * below are the §4.4 source-diversity + §4.3 attribution-confidence controls.
   */
  failureLearning?: {
    enabled: boolean;
    minSupport?: number;
    minDistinctSessions?: number;
    minDistinctCauseCommits?: number;
    attributionConfidenceFloor?: number;
    /** Off by default — when true, thresholded insights post ONCE to the existing
     *  system topic (never a new per-feature topic). Spec §4.5 / round-2 M1. */
    insightTelegramEscalation?: boolean;
    /**
     * Automatic ingestion sources (FAILURE-LEARNING-INGESTION-SOURCES-SPEC §4.4).
     * Each off by default; every source is fail-open + near-silent (writes the
     * ledger only). Slice 1 ships `ci` + `revert`; `regression`/`degradation`
     * land in later slices.
     */
    sources?: {
      /** Poll CI runs via `gh` and file failed ones (spec §3.1). Default false. */
      ci?: boolean;
      /** Detect `Revert "…"` commits and close/open records (spec §3.2). Default false. */
      revert?: boolean;
      /**
       * Write one resolved record for every landed fix (a commit whose
       * side-effects file or message carries `Change class: correction`).
       * Default true wherever the failure ledger is on; false switches it off.
       */
      landedFix?: boolean;
      /** Edge-triggered regression event from InitiativeTracker (spec §3.3, slice 2). Default false. */
      regression?: boolean;
      /** Include rollout-backslide regressions, not just merge-unreachable (spec §3.3). Default false. */
      regressionIncludesBackslide?: boolean;
      /** Subsystem allow-list for runtime-degradation ingestion (spec §3.4, slice 3, dashboard-only). Default []. */
      degradation?: string[];
      /** CI poll interval override in minutes (spec §3.1/§9 Q1). Default = reconciler cadence. */
      ciPollMinutes?: number;
      /** Max failed CI runs filed per poll tick (spec §5). Default 50. */
      ciMaxRunsPerTick?: number;
    };
  };
  /** Serious user-called-out failures retain scrubbed context and receive
   * bounded investigation by default. Independent of preference promotion. */
  failureCallouts?: {
    /** Default true. False disables failure-context retention and investigation. */
    enabled?: boolean;
  };
  /**
   * Correction & Preference Learning Sentinel
   * (docs/specs/CORRECTION-PREFERENCE-LEARNING-SENTINEL-SPEC.md). On for new agents.
   * Slice 1a wires only the preferences read-surface: when `enabled`, the
   * `GET /preferences/session-context` route serves the learned-preference
   * block (else 503) and the session-start hook injects it. SIGNAL-ONLY — it
   * never blocks or rewrites an outbound message. Slice 1b adds the capture →
   * distill → ledger → recurrence-gate loop that writes via `recordPreference()`.
   */
  correctionLearning?: {
    /** Preference-learning switch (default true; a written `false` stays). Failure callouts use their own switch. */
    enabled: boolean;
    /**
     * Self-Violation Signal extension (default: false). Ships DARK behind BOTH
     * `enabled` AND this sub-flag. When true, the outbound message seam runs an
     * OBSERVE-ONLY check: a finalized agent message that contradicts a stored
     * preference (one carrying a `violationPattern`) is recorded as a
     * self-violation in the CorrectionLedger, reinforcing that preference's
     * recurrence/salience. SIGNAL-ONLY — never blocks, delays, or rewrites the
     * message; on any error the message sends normally and the detector no-ops.
     */
    selfViolationSignal?: boolean;
    /** Min total occurrences before a learning crosses the recurrence gate (Slice 1b). */
    minSupport?: number;
    /** Distinct calendar days required for an infra-gap learning (Slice 1b, restart-proof). */
    minDistinctDaysInfraGap?: number;
    /** Distinct calendar days required for an explicit-preference learning (Slice 1b). */
    minDistinctDaysPreference?: number;
    /** Distinct context-reset sessions required for the preference path's second prong. */
    minDistinctSessionsPreference?: number;
    /** Preference spread path: fewer than minSupport occurrences still cross with at least this many (default one below minSupport)… */
    minSupportPreferenceSpread?: number;
    /** …when they came up in at least this many distinct topics (default 2), plus the day and session prongs. */
    minDistinctTopicsPreferenceSpread?: number;
    /**
     * Group reworded records of the same preference by meaning (Jev pair
     * question, Luna referee for unsure pairs) before the recurrence gate.
     * `enabled` omitted ⇒ live on a development agent, dark on the fleet; read
     * live per analyzer run. Spec: docs/specs/correction-meaning-grouping.md.
     */
    meaningGrouping?: {
      enabled?: boolean;
      /** Same-kind pairs below this word overlap are never asked (default 0.05). */
      candidateFloor?: number;
      maxJevCallsPerRun?: number;
      maxRefereeCallsPerRun?: number;
      /** Wall-clock budget for one run's model calls (default 240000). */
      runBudgetMs?: number;
      timeoutMs?: number;
      model?: string;
      /** Unsure band for P(same) (default 0.3–0.7). */
      band?: { lo: number; hi: number };
      referee?: { enabled?: boolean };
    };
    /** Auto-submit infra-gap learnings to /feedback (Slice 1b/3). Default false. */
    autoFeedback?: boolean;
    /** Post a periodic Telegram digest of learned preferences (Slice 2). Default false. */
    telegramDigest?: boolean;
    /** Drift canary that samples un-classified messages through the LLM (Slice 1b). Default false. */
    driftCanary?: boolean;
    /** Dedicated daily spend cap (cents) for the drift canary's own LLM sub-budget
     *  (Slice 2 NEW-1) — separate from llmDailyCents so the canary can never
     *  starve the main distill path. Default 5. */
    driftCanaryDailyCents?: number;
    /** Per-sentinel LLM daily spend cap in cents (own LlmQueue instance, Slice 1b). */
    llmDailyCents?: number;
    /** Max concurrent LLM distillation calls (Slice 1b). */
    llmMaxConcurrent?: number;
    /** Per-topic look-back ring depth captured for distillation (Slice 1b). */
    captureContextTurns?: number;
    /** Max distinct topics held in the capture map before LRU eviction (Slice 1b). */
    captureTopicMapMax?: number;
    /** Idle TTL (minutes) before a topic's capture ring is evicted (Slice 1b). */
    captureTopicTtlMinutes?: number;
    /** Per-topic distillation rate ceiling per minute (Slice 1b). */
    distillPerTopicRatePerMinute?: number;
    /** Verify-window days for the infra-gap closed loop (Slice 1b/2). */
    verifyWindowDaysInfraGap?: number;
    /** Verify-window days for the preference closed loop (Slice 1b). */
    verifyWindowDaysPreference?: number;
    /** Byte cap on the injected session-start preferences block (Slice 1a). */
    maxInjectedPreferencesBytes?: number;
    /** Priority ordering string for the injected block (Slice 1a). */
    preferencesInjectionPriority?: string;
    /** Max times a closed-loop verification may reopen the same dedupeKey (Slice 1b). */
    maxReopens?: number;
    /**
     * Durable capture-backlog with retry (resilience extension). When the Tier-1
     * distill is rate-limited / capacity-throttled, the pre-scrubbed capture is
     * persisted to a bounded SQLite backlog and distilled later in a headroom
     * window — so corrections survive sustained throttling instead of being
     * dropped. ON by default WHEN the feature is enabled (pure resilience).
     * `captureBacklogMaxEntries: 0` disables the backlog (preserves the old
     * drop-on-throttle behavior). Persists ONLY pre-scrubbed turns; bounded by a
     * max-entries cap AND a TTL; entries deleted once distilled or retry-exhausted.
     */
    /** Max stored backlog entries; oldest evicted on overflow. 0 disables the backlog. Default 200. */
    captureBacklogMaxEntries?: number;
    /** TTL (hours) — backlog entries older than this are discarded. Default 24. */
    captureBacklogTtlHours?: number;
    /** Max backlog entries distilled per drain pass. Default 5. */
    captureBacklogDrainPerTick?: number;
    /** Max failed drain attempts before a backlog entry is dropped. Default 3. */
    captureBacklogMaxRetries?: number;
    /** Max learnings the analyzer routes per run (Slice 2 NEW-5). Overflow stays
     *  `open` and re-routes next run. Default 5. */
    maxRoutesPerTick?: number;
    /** Delay (ms) between successive loopback /feedback POSTs so a converged
     *  infra-gap batch serializes under the route's 10/min IP limit (Slice 2
     *  NEW-2). Default 7000. */
    feedbackPostDelayMs?: number;
  };
  /**
   * Skill-learning sentinel (docs/specs/skill-learning-sentinel.md §3). Ships OFF;
   * `enabled` is the kill switch (omitted ⇒ off on every agent) and is read at
   * boot (`restartNeeded`). Slice 0 ships only the repairs (canonical backfill,
   * telemetry hook); the sentinel itself reads this block from slice 1.
   */
  skillLearning?: {
    /** Kill switch. Default false. */
    enabled?: boolean;
    /** `shadow` records what it WOULD do; `live` writes skills. Default shadow. */
    mode?: 'shadow' | 'live';
    /** The deterministic evidence floor: count-based, no time bound, never widened by a model. */
    floor?: { minOccurrences?: number; minCorroboratedCleanRuns?: number };
    /** The static fallback rung (its recency is its own, not the floor's). */
    defaultGate?: { minSupport?: number; minDistinctDays?: number; minDistinctSessions?: number; windowDays?: number };
    /** Evidence floor for admitting any arbiter to act. */
    shadow?: { minDisagreementsSampled?: number; verdictReaskDays?: number };
    /** A SIGNAL to the operator, never a refusal. */
    growthSignals?: { createdPerWeekNotice?: number };
    evidence?: { runSliceBytesPerRun?: number; promptBudgetBytes?: number; transcriptScanBytes?: number };
    /** Retire floor + the static defaults the reviewer judges against. */
    retire?: { minCorroboratedRuns?: number; defaultScoreFloor?: number; defaultMisfireFloor?: number; defaultUnusedDays?: number; measurableFloor?: number };
    review?: { requireDifferentFamily?: boolean; minCorrectedRunsSameFamily?: number; revertBreakerPer30d?: number };
    /** The spend ceiling is a money floor (irreversible spend), deliberately static. */
    llm?: { maxDailyCents?: number; batchSize?: number };
    tickMinutes?: number;
    /** Every-machine rendering reconcile of `instar-learned` skills (decision 19). Read live. Default on. */
    reconcile?: { enabled?: boolean };
  };
  /** Un-gated correction durable-outcome drain; enabled on dev agents via DEV_GATED_FEATURES. */
  correctionClassReview?: {
    enabled?: boolean;
    dryRun?: boolean;
    maxReviewsPerTick?: number;
    maxAttempts?: number;
    /** The session that decides reviews; none named = nothing is handed over and no reader can decide. */
    readerSession?: string;
    /** Refuse a correction's own fix or promise until the model or the reader has answered its review. Off: only noted. */
    refuseUnreviewedFixes?: boolean;
  };
  /** Verify-Before-Done observe-only completion signal; never blocks in v1. */
  completionClaimVerification?: {
    enabled?: boolean;
    dryRun?: boolean;
    generalObservation?: boolean;
    /** CMT-2205: share of turns observed while observe-only (0..1, default 0.25); ignored once dryRun is off AND the failure gate is met. */
    generalObservationSampleRate?: number;
    maxAuditBytes?: number;
    maxCorpusBytes?: number;
    maxQueued?: number;
    maxQueuedPerTopic?: number;
    maxConcurrent?: number;
    maxConcurrentPerTopic?: number;
    queueTtlMs?: number;
    redactIdentifiers?: boolean;
    /**
     * CMT-1679: record the arbiter's exact replay input (scrubbed message + bounded
     * evidence) under the provenance row's machine-local `_contentFull`, plus a
     * content-free prompt sha for parity. Dev-gated: OMITTED from ConfigDefaults so
     * resolveDevAgentGate decides (live on dev agents, dark on the fleet).
     */
    recordReplayInput?: boolean;
  };
  /**
   * PrincipalGuard — observe-only outbound coherence check for the "Know Your
   * Principal" / Caroline identity-bleed standard (security build increment 3).
   * When enabled, the outbound tone-gate seam runs
   * `evaluatePrincipalCoherence(text, verifiedOperator)` on a finalized agent
   * message and LOGS any operator/attribution mismatch to
   * `state/principal-coherence.jsonl`. SIGNAL-ONLY — it NEVER blocks, delays, or
   * rewrites the message; on any error the message sends normally and the check
   * no-ops. Ships DARK (default false). Observe-first so the regex false-positive
   * rate (prose that merely mentions a capitalized name) can be measured on real
   * outbound BEFORE any warn/block surface is ever built.
   */
  principalCoherence?: {
    /** Master kill switch (default: false). Gates the observe-only check entirely. */
    enabled: boolean;
  };
  /**
   * Phase-2 LLM judge for ORG-INTENT governance verdicts (CMT-1128). When
   * enabled AND an intelligence provider is configured, a keyword-heuristic
   * MISS on POST /intent/org/test-action escalates to one bounded LLM call
   * that judges the action against the constraints by MEANING — closing the
   * keyword matcher's false-negative side (semantically-related constraints
   * whose wording differs). Verdicts carry their method ('llm-judge' only for
   * a real, parsed LLM verdict; judge problems keep the heuristic verdict and
   * say so). Signal-only — the route answers a question, never blocks. Ships
   * DARK (default false).
   */
  orgIntentLlmJudge?: {
    /** Master kill switch (default: false). */
    enabled: boolean;
    /** Per-judge-call timeout in ms (default: 8000). */
    timeoutMs?: number;
  };
  /**
   * ApprenticeshipCycleSlaMonitor — observe-only signal for open apprenticeship
   * differential cycles older than the configured SLA. Ships OFF; when enabled
   * it raises at most one Attention item per overdue cycle id and never mutates
   * the cycle store.
   */
  apprenticeshipCycleSla?: {
    /** Master kill switch (default: false). */
    enabled: boolean;
    /** Open-cycle age threshold in minutes (default: 120). */
    overdueAfterMinutes?: number;
  };
  /**
   * GeminiCapacityEscalationMonitor — observe-only escalation when Gemini is
   * capacity/quota-blocked (deferred by #708's policy) for longer than
   * escalateAfterMinutes. Raises one Attention item per deferral episode so a
   * multi-hour block isn't a silent outage. Never mutates the gate. Ships OFF.
   */
  geminiCapacityEscalation?: {
    /** Master kill switch (default: false). */
    enabled: boolean;
    /** Escalate only when the remaining defer window >= this many minutes (default: 60). */
    escalateAfterMinutes?: number;
  };
  /**
   * ReleaseReadinessSentinel (docs/specs/RELEASE-READINESS-VISIBILITY-SPEC.md §4.2)
   * — Layer B. A repo-gated dev-environment watchdog: evaluates the canonical
   * `main` of the instar checkout and surfaces a stalled/blocked release as a
   * single, deduped, age-escalating Attention item. Ships OFF (Echo dogfoods
   * first). Inert on any install with no analyzable instar git repo. Tier 0.
   */
  releaseReadiness?: {
    /** Master kill switch (default: false). */
    enabled: boolean;
    /** Scan cadence (ms) (default: 21_600_000 = 6h). */
    tickIntervalMs?: number;
    /** Backlog age (days) below which the check is silent (default: 2). */
    backlogAgeDaysSilent?: number;
    /** Age thresholds (days) for LOW / MEDIUM / HIGH priority (default: 2 / 4 / 7). */
    backlogAgeDaysLow?: number;
    backlogAgeDaysMedium?: number;
    backlogAgeDaysHigh?: number;
    /** Hysteresis window (hours) before re-raising the same episode (default: 12). */
    hysteresisHours?: number;
    /** TTL (days) after which an abandoned open episode is reaped as stale (default: 30). */
    staleEpisodeTtlDays?: number;
    /** Bounded canonical-fetch timeout (ms) (default: 30_000). */
    fetchTimeoutMs?: number;
    /** Override the canonical remote NAME (default: auto-detect a JKHeadley/instar
     *  remote; a non-canonical override raises a HIGH-priority signal). */
    canonicalRemote?: string;
    /** Override the instar repo path to analyze (default: the agent home). */
    repoPath?: string;
    /**
     * When true, evaluator-self-failures (fetch / analyzer / top-level tick
     * stages of the watchdog itself) post a LOW-priority Attention item — and
     * therefore a Telegram topic — in addition to the audit-log entry. Default
     * false: per the sentinel-trio standard ("Sentinel Notifications" in the
     * agent CLAUDE.md, post-2026-05-22 topic-spam fix), internal-plumbing
     * failures are housekeeping and stay in logs/sentinel-events.jsonl +
     * server.log. The user-actionable "release blocked — unreleased work
     * piling up" signal always posts regardless of this flag. Flip on only if
     * you also want catastrophic-failure surfacing in chat. */
    escalateEvalFailures?: boolean;
  };
  /**
   * green-pr-automerge-enforcement R7: the background watcher that merges a
   * green, mergeable, non-held PR this agent authored (Phase 7 becomes
   * machinery). DARK_GATE_EXCLUSIONS: deliberate-fleet-default — off fleet-wide,
   * flipped on per dev agent with expectedGhLogin. Repo-gated.
   */
  greenPrAutoMerge?: {
    enabled: boolean;
    dryRun?: boolean;
    tickIntervalMs?: number;
    maxAttempts?: number;
    maxRearmEpisodes?: number;
    breakerThreshold?: number;
    deadlineKillBreakerThreshold?: number;
    busySkipBreakerThreshold?: number;
    breakerCooldownMin?: number;
    mergeTimeoutMs?: number;
    mergeKillGraceMs?: number;
    /** Branch prefix owned by this watcher (for example "agent"). Defaults to projectName for compatibility. */
    agentNamespace?: string;
    /** The agent's verified gh login (R4 identity contract). Unset → inert. */
    expectedGhLogin?: string;
    identityRecheckTicks?: number;
    holdReleaseTicks?: number;
    staleHoldDays?: number;
    floorDriftCheckTicks?: number;
    floorDriftLookbackPrs?: number;
    floorDriftLookbackCommits?: number;
    /**
     * mergerunner-auto-arm-handoff. `auto` (default) arms GitHub native
     * auto-merge (`safe-merge … --auto`) and confirms on a later reconciliation
     * tick; `admin` restores the legacy synchronous poll+merge (`--admin`) — the
     * rollback lever and the escape hatch for a repo without native auto-merge.
     */
    mergeStrategy?: 'auto' | 'admin';
    /** ms an armed episode may stay OPEN before transitioning to armed-overdue (default 24h). */
    armedConfirmCeilingMs?: number;
    /** deduped re-raise cadence for an armed-overdue episode (default 24h). */
    armedOverdueReraiseMs?: number;
    /** the `--auto` spawn deadline (default 60s). */
    armTimeoutMs?: number;
    /** K-consecutive-unconfirmed-arms-on-same-head threshold before the attention line (default 3). */
    unconfirmedArmCeiling?: number;
    /**
     * red-pr-watchdog. Signal-only backstop: raise ONE deduped, age-escalating
     * attention line when a self-authored open PR has a required check stuck RED
     * past `redThresholdMs` (default 2h). Default on — a red PR sitting silent is
     * the incident this closes. Only runs while the parent watcher runs (repo +
     * lease gated); NEVER blocks/merges/closes.
     */
    redPrWatchdog?: { enabled?: boolean; redThresholdMs?: number };
  };
  /**
   * Master gate for Telegram delivery of silently-stopped-sentinel escalations
   * (SentinelNotifier). Default false → sentinel notices are logged to the
   * server log + .instar/../logs/sentinel-events.jsonl only; the user never
   * sees them. When true, genuine recovery-failed escalations are COALESCED
   * into ONE consolidated message and sent to the existing system (lifeline)
   * topic — never one-topic-per-event. Default false in response to the
   * 2026-05-22 topic-spam flood. See docs/specs/silently-stopped-trio.md.
   */
  sentinelTelegramEscalation?: boolean;
  /**
   * notify-on-stop Layer B (docs/specs/NOTIFY-ON-STOP-SPEC.md). When the
   * UnjustifiedStopGate (shadow/enforce) judges a stop unjustified-but-unblockable
   * (`continue` in shadow) or ambiguous (`escalate`) for an UNATTENDED session,
   * send the user one coalesced heads-up. Default enabled (Justin's explicit
   * "tell me why it stopped"); attended-gate + per-session dedup keep it
   * near-silent. Distinct from sentinelTelegramEscalation (housekeeping, default-off).
   */
  notifyOnStop?: {
    /** Master gate. Default true. */
    enabled?: boolean;
    /** Only notify unattended (autonomous) sessions. Default true. */
    unattendedOnly?: boolean;
    /** Per-session dedup window (ms). Default 1800000 (30 min). */
    cooldownMs?: number;
  };
  /** LLM-powered stall triage nurse — intelligent session recovery */
  triage?: {
    enabled: boolean;
    /** Anthropic API key (falls back to env) */
    apiKey?: string;
    /** Cooldown between triages for same topic in ms (default: 180000) */
    cooldownMs?: number;
    /** Delay before verifying action worked in ms (default: 10000) */
    verifyDelayMs?: number;
    /** Max escalation attempts (default: 2) */
    maxEscalations?: number;
    /** Use IntelligenceProvider instead of direct API (default: true) */
    useIntelligenceProvider?: boolean;
  };
  /** TriageOrchestrator — next-gen session recovery with scoped Claude Code sessions */
  triageOrchestrator?: {
    enabled: boolean;
    /** Cooldown between triages for same topic in ms (default: 180000) */
    cooldownMs?: number;
    /** Max concurrent triage sessions (default: 3) */
    maxConcurrentTriages?: number;
    /** Enable auto-actions like auto_restart, auto_interrupt (default: true) */
    autoActionEnabled?: boolean;
    /** Max auto-actions per hour (default: 5) */
    maxAutoActionsPerHour?: number;
    /** Default model tier for triage sessions (default: 'sonnet') */
    defaultModel?: 'sonnet' | 'opus';
  };
  /** Proactive session health monitoring */
  sessionMonitor?: {
    /** Enable the session monitor (default: true) */
    enabled?: boolean;
    /** How often to check sessions, in seconds (default: 60) */
    pollIntervalSec?: number;
    /** Minutes of inactivity before a session is flagged as idle (default: 15) */
    idleThresholdMinutes?: number;
    /** Minimum minutes between user notifications per topic (default: 30) */
    notificationCooldownMinutes?: number;
  };
  /** Whether to report external (non-instar) Claude processes to the user (default: true) */
  reportExternalProcesses?: boolean;
  /** System Reviewer — periodic self-monitoring of feature health */
  systemReview?: {
    /** Enable the system reviewer (default: true) */
    enabled?: boolean;
    /** How often to run scheduled reviews in ms (default: 6 hours) */
    scheduleMs?: number;
    /** Which tiers to include in scheduled runs (default: [1, 2, 3]) */
    scheduledTiers?: number[];
    /** Whether to auto-submit failures as feedback (default: false) */
    autoSubmitFeedback?: boolean;
    /** Whether feedback consent is given (default: false) */
    feedbackConsentGiven?: boolean;
    /** Whether to send alerts for critical failures (default: true) */
    alertOnCritical?: boolean;
    /** Cooldown between alerts for same probe in ms (default: 1 hour) */
    alertCooldownMs?: number;
    /** Probe IDs to skip (default: []) */
    disabledProbes?: string[];
    /**
     * Run one review shortly after boot, in addition to the scheduleMs interval
     * (default: true). Without it, the long interval never fires on an agent that
     * restarts more often than scheduleMs, so the displayed review goes stale.
     */
    reviewOnStart?: boolean;
    /** Delay after boot before the on-start review (ms, default: 30s) */
    initialReviewDelayMs?: number;
    /** Skip the on-start review if the last review is younger than this (ms, default: 1h) */
    initialReviewStaleAfterMs?: number;
  };
  /** Opt-in anonymous telemetry — sends usage heartbeats to help improve Instar */
  telemetry?: TelemetryConfig;
  /** Prompt Gate — detect and handle interactive prompts in sessions */
  /**
   * Watcher for open menus: sees that a session stands at a question of its own
   * program and writes down since when. For Claude Code it answers nothing. No
   * `enabled` flag; the only opt-out is the emergency switch below (absent = on).
   */
  permissionPromptAutoResolver?: {
    /** Emergency off-switch. Absent or false = on. */
    emergencyDisable?: boolean;
  };
  promptGate?: {
    /** Enable prompt detection (default: false) */
    enabled?: boolean;
    /** Lines from buffer tail to examine (default: 50) */
    detectionWindowLines?: number;
    /** Auto-approve configuration */
    autoApprove?: {
      /** Enable auto-approval (default: false, opt-in) */
      enabled?: boolean;
      /** Auto-approve file creation in project dir (default: true) */
      fileCreation?: boolean;
      /** Auto-approve file edits in project dir (default: true) */
      fileEdits?: boolean;
      /** Auto-approve plan mode (default: true) */
      planApproval?: boolean;
    };
    /** Dry-run: log what would be auto-approved without acting (default: false) */
    dryRun?: boolean;
    /** Include human-readable summary in audit log (default: false) */
    verboseLogging?: boolean;
    /** Audit log retention in days (default: 30) */
    logRetentionDays?: number;
    /** Telegram user ID authorized to respond to relayed prompts */
    ownerId?: number;
    /** Relay timeout in seconds (default: 300) */
    relayTimeoutSeconds?: number;
    /**
     * Wait this long after detecting a prompt, then relay it only if it is
     * still on screen (default 45000; 0 relays immediately, as before).
     */
    relaySettleMs?: number;
  };
  /**
   * Episodic memory sentinel — periodic mid-session activity digestion.
   * The sentinel digests long-running sessions on a cadence so activity
   * (and the entities extracted from it) is captured before sessions end,
   * not only at sessionComplete.
   */
  episodicSentinel?: {
    /** Enable the periodic scan (default: true when the sentinel is built). */
    enabled?: boolean;
    /** Minutes between periodic scans (default: 30). Clamped to >= 5. */
    scanIntervalMinutes?: number;
  };
  /**
   * GrowthMilestoneAnalyst — the proactive growth & milestone analyst.
   * Composes the existing tracking surfaces (InitiativeTracker rollout stages,
   * ApprovalLedger approve-vs-change, CorrectionLedger recurrence) into one
   * opinionated digest + window-expiry milestones, with explicit notify-rules.
   *
   * THE KEY LEVER: a TIGHT incubation window whose EXPIRY is itself the trigger,
   * so a feature can never be silently "left behind" — it either proved itself
   * (→ promote?) or it never did (→ extend/fix/kill?). Promotion requires REAL
   * proof-of-life, never elapsed time alone (maturity honesty).
   *
   * Ships DARK (enabled defaults false) and rides the Graduated Feature Rollout
   * track (rollout-flag-path: monitoring.growthAnalyst). This slice COMPUTES +
   * exposes findings via read routes; it does not send to Telegram. See
   * docs/specs/PROACTIVE-GROWTH-MILESTONE-ANALYST-SPEC.md.
   */
  growthAnalyst?: {
    /** Master kill-switch (default: false → ships dark). Gates the routes too. */
    enabled?: boolean;
    /** Cron for the weekly digest (later slice; default '0 11 * * 1'). */
    digestCron?: string;
    /** Slice 2 (GrowthDigestPublisher) delivery stage: 'off' (default — merging
     *  the code sends nothing), 'dry-run' (log the would-send sample to
     *  logs/growth-digest.jsonl, no Telegram), 'live' (send one weekly check-in to
     *  the Agent Updates topic). Honors dark → dry-run → live maturity. */
    digestDelivery?: 'off' | 'dry-run' | 'live';
    /** IANA timezone for the digest cron fire AND the rendered header date
     *  (default 'UTC') so "Monday 11:00" and the printed date agree. */
    digestTimezone?: string;
    /** Send the weekly digest on a fully-calm week (default false — a no-action
     *  "all healthy" heartbeat is the exact noise burnDetection was killed for;
     *  opt in for a steady heartbeat). Decoupled from `digestEvenWhenCalm`, which
     *  only governs whether the digest OBJECT/API renders a calm summary. */
    digestSendOnCalmWeeks?: boolean;
    /**
     * Standard A/B of maturation-followthrough-fix: read the real dark-flag
     * inventory from the `/guards` posture surface instead of only the specs
     * that registered a rollout stage, and give every dark flag a durable
     * owner + deadline + proof-of-life record.
     *
     * Ships DARK (`enabled: false`) and dry-run-first. With `enabled: false`
     * the analyst reverts to exactly the InitiativeTracker-only behavior and
     * R3 keeps its old place in the headline, so rollback is a single flag.
     * With `dryRun: true` the durable registry IS written (the soak accrues
     * real evidence from day one, which an in-memory counter can never do)
     * but no R7 finding reaches the digest.
     */
    darkFlagInventory?: {
      enabled?: boolean;
      dryRun?: boolean;
    };
    /** Incubation windows in DAYS per risk tier (defaults 3 / 7 / 7). */
    incubationWindows?: {
      lowRisk?: number;
      standard?: number;
      highRisk?: number;
    };
    /** Min real activations before a feature counts as proven (default: 1). */
    proofOfLifeMinActivations?: number;
    /** Per-rule enable flags (all default true). */
    rules?: {
      promotionReady?: boolean;
      incubationExpired?: boolean;
      initiativeStalling?: boolean;
      specPattern?: boolean;
      correctionPattern?: boolean;
    };
    /** R4: min decisions in a class before a spec-pattern is surfaced (default 3). */
    specPatternMinTotal?: number;
    /** R4: fraction approved-with-change to flag the pattern (default 0.6). */
    specPatternMinChangeRatio?: number;
    /** R5: occurrences before a correction pattern is surfaced (default 3). */
    correctionPatternMinOccurrences?: number;
    /** Render the "all healthy" line even when calm so the operator knows the
     *  analyst ran — the deliberate reversal of over-silence (default true). */
    digestEvenWhenCalm?: boolean;
    /** C1 (maturation-followthrough-fix Standard C): un-droppable digest delivery.
     *  When ON, a RETRYABLE blocked send (tone-gate / provider-down / send-error)
     *  no longer consumes its weekly window — it re-queues under a bounded retry
     *  contract and raises ONE deduped attention item, instead of silently dropping
     *  the window (the 2026-06-29 failure). Dev-gated dark: `enabled` OMITTED ⇒
     *  resolveDevAgentGate (live-on-dev / dark-fleet); OFF restores the legacy
     *  consume-and-drop behavior (an explicit, tripwire-caught rollback lever). */
    blockedDigestEscalation?: {
      enabled?: boolean;
    };
  };
  /** Periodic mesh config-vs-live-state coherence check (signal-only log warnings).
   *  Dev-gated dark: `enabled` OMITTED ⇒ resolveDevAgentGate (live-on-dev / dark-fleet).
   *  Spec: docs/specs/mesh-coherence-live-state-honesty.md. */
  meshCoherenceLiveCheck?: {
    enabled?: boolean;
    /** Override MESH_WARMUP_GRACE_MS (default 120000) for the b.2 gate. */
    warmupGraceMs?: number;
    /** Hard ceiling on coherence lines logged per process (default: unbounded;
     *  transition-only already bounds normal operation). */
    emitCap?: number;
  };
}

export type TelemetryLevel = 'basic' | 'usage';

export interface TelemetryConfig {
  /** Whether telemetry is enabled (default: false — strictly opt-in) */
  enabled: boolean;
  /** What level of data to send (default: 'basic') */
  level?: TelemetryLevel;
  /** Heartbeat interval in milliseconds (default: 21600000 = 6 hours) */
  intervalMs?: number;
  /** Telemetry endpoint URL */
  endpoint?: string;
}

// ── Baseline Telemetry (Cross-Agent) ────────────────────────────────

/**
 * Skip reason taxonomy for Baseline telemetry.
 * Maps to the telemetry-specific reasons that distinguish design problems
 * from correct behavior across the agent population.
 */
export type BaselineSkipReason =
  | 'quota'         // Agent wanted to run but couldn't afford it (constraint)
  | 'priority'      // A higher-priority job won the slot (constraint)
  | 'cooldown'      // Job ran recently, skipped to avoid redundancy (healthy)
  | 'disabled'      // User or agent explicitly turned it off (choice)
  | 'error'         // Job attempted but failed (broken)
  | 'stale-handoff'; // Skipped because prior run's output wasn't consumed (healthy)

/** Per-job skip metrics for a submission window */
export interface BaselineSkipMetric {
  slug: string;
  reason: BaselineSkipReason;
  count: number;
}

/** Per-job execution result metrics for a submission window */
export interface BaselineResultMetric {
  slug: string;
  success: number;
  error: number;
  timeout: number;
}

/** Per-job duration metrics for a submission window */
export interface BaselineDurationMetric {
  slug: string;
  meanMs: number;
  count: number;
}

/** Per-job model usage for a submission window */
export interface BaselineModelMetric {
  slug: string;
  model: string;
  runCount: number;
}

/** Per-job schedule adherence for a submission window */
export interface BaselineAdherenceMetric {
  slug: string;
  expectedRuns: number;
  actualRuns: number;
}

/** Watchdog intervention metrics for a Baseline submission window */
export interface BaselineWatchdogMetrics {
  /** Total interventions in the submission window */
  interventions: number;
  /** Breakdown by escalation level (e.g., "ctrl-c": 3, "sigterm": 1) */
  byLevel: Record<string, number>;
  /** Sessions that recovered after intervention */
  recoveries: number;
  /** Sessions that died after intervention */
  deaths: number;
  /** Times the LLM gate classified a command as "legitimate" (no escalation) */
  llmGateOverrides: number;
}

/** Agent-level metrics for a Baseline submission */
export interface BaselineAgentMetrics {
  version: string;
  nodeVersion: string;
  os: string;
  arch: string;
  uptimeHours: number;
  totalJobs: number;
  enabledJobs: number;
  disabledJobs: number;
  /** Curated feature flag whitelist — usage/adoption flags only */
  features: Record<string, boolean>;
  /** Coarse session activity bucket */
  sessionsBucket: '0' | '1-5' | '6-20' | '20+';
  /** Quota pressure signals */
  gateTriggersLast24h: number;
  blocksLast24h: number;
  /** Watchdog intervention metrics — optional for backward compatibility */
  watchdog?: BaselineWatchdogMetrics;
  /** Session recovery metrics (mechanical JSONL-based recovery) */
  recovery?: BaselineRecoveryMetrics;
  /** Triage orchestrator decision metrics */
  triage?: BaselineTriageMetrics;
  /** Notification batching effectiveness */
  notifications?: BaselineNotificationMetrics;
  /** Process staleness detection */
  staleness?: BaselineStalenessMetrics;
}

/** Mechanical session recovery metrics */
export interface BaselineRecoveryMetrics {
  attempts: { stall: number; crash: number; errorLoop: number };
  successes: { stall: number; crash: number; errorLoop: number };
}

/** Triage orchestrator decision metrics */
export interface BaselineTriageMetrics {
  activations: number;
  heuristicResolutions: number;
  llmResolutions: number;
  failures: number;
  actionCounts: Record<string, number>;
}

/** Notification batching metrics */
export interface BaselineNotificationMetrics {
  flushed: number;
  suppressed: number;
  summaryQueueSize: number;
  digestQueueSize: number;
}

/** Process staleness metrics */
export interface BaselineStalenessMetrics {
  versionMismatch: boolean;
  driftCount: number;
}

/** Full Baseline telemetry submission payload */
export interface BaselineSubmission {
  v: 1;
  installationId: string;
  version: string;
  windowStart: string;
  windowEnd: string;
  agent: BaselineAgentMetrics;
  jobs: {
    skips: BaselineSkipMetric[];
    results: BaselineResultMetric[];
    durations: BaselineDurationMetric[];
    models: BaselineModelMetric[];
    adherence: BaselineAdherenceMetric[];
  };
}

/** @deprecated Use InstarConfig instead */
export type AgentKitConfig = InstarConfig;

// ── Agent Registry ──────────────────────────────────────────────────

export type AgentType = 'standalone' | 'project-bound';

export type AgentStatus = 'running' | 'stopped' | 'stale';

export interface AgentRegistryEntry {
  /** Agent display name (from config.json projectName) — NOT unique, display label only */
  name: string;
  /** Agent type */
  type: AgentType;
  /** Canonical absolute path — the TRUE unique key */
  path: string;
  /** Allocated server port */
  port: number;
  /** Process ID of the server (0 if stopped) */
  pid: number;
  /** Current status */
  status: AgentStatus;
  /** When this agent was first registered */
  createdAt: string;
  /** Last heartbeat timestamp */
  lastHeartbeat: string;
  /** Instar version this agent was created with */
  instarVersion?: string;
}

export interface AgentRegistry {
  /** Schema version for future migrations */
  version: 1;
  entries: AgentRegistryEntry[];
}

// ── Backup System ───────────────────────────────────────────────────

/** What a snapshot holds of the job definitions and their programs, and what it does not. */
export interface BackupJobFiles {
  /** Files saved from `jobs/` and `scripts/` */
  saved: number;
  /** Files (or whole cache folders) left out of those two folders, by reason */
  leftOut: Record<string, number>;
  /** Active jobs that use a program file this snapshot does not hold, inside or outside the state folder */
  jobsWithFileNotSaved: number;
}

export interface BackupSnapshot {
  /** Timestamp-based ID (ISO format, filesystem-safe) */
  id: string;
  /** When this snapshot was created */
  createdAt: string;
  /** What triggered this snapshot */
  trigger: 'auto-session' | 'manual' | 'pre-update' | 'feedback-hourly' | 'feedback-promotion' | 'feedback-failover' | 'nightly-copy';
  /** Files included in this snapshot */
  files: string[];
  /** Total size in bytes */
  totalBytes: number;
  /** SHA-256 integrity hash for manifest validation */
  integrityHash?: string;
  /** Absent in snapshots made before the two job folders were saved */
  jobFiles?: BackupJobFiles;
}

export interface BackupConfig {
  /** Whether auto-backup before sessions is enabled (default: true) */
  enabled: boolean;
  /** Maximum snapshots to retain (default: 20) */
  maxSnapshots: number;
  /**
   * Additional files to include in backups, unioned with
   * `BackupManager.DEFAULT_CONFIG.includeFiles`. Users and migrators
   * can extend the default set but cannot remove from it.
   * Paths are relative to `stateDir` (typically `.instar/`).
   *
   * Defense-in-depth: any entry resolving under `.instar/secrets/` is
   * refused by `BLOCKED_PATH_PREFIXES` at snapshot time regardless of
   * source (defaults, user config, migrator).
   */
  includeFiles: string[];
  /** `receive: false`: this machine takes no nightly copies of others. It still sends its own (docs/specs/backup-off-machine-copy.md). */
  secondCopy?: { receive?: boolean };
}

// ── Git-Backed State ───────────────────────────────────────────────

export interface GitStateConfig {
  /** Whether git tracking is enabled */
  enabled: boolean;
  /** Remote URL for push/pull (optional) — only https://, git@, ssh:// allowed */
  remote?: string;
  /** Branch name (default: 'main') */
  branch: string;
  /** Auto-commit on state changes */
  autoCommit: boolean;
  /** Auto-push after commits (default: false) */
  autoPush: boolean;
  /** Debounce interval for auto-commits in seconds (default: 60) */
  commitDebounceSeconds: number;
  /** Last remote that was successfully pushed to (for first-push confirmation gate) */
  lastPushedRemote?: string;
}

export interface GitLogEntry {
  /** Commit hash (short) */
  hash: string;
  /** Commit message */
  message: string;
  /** Author name */
  author: string;
  /** Commit date */
  date: string;
}

export interface GitStatus {
  /** Whether git is initialized */
  initialized: boolean;
  /** Current branch name */
  branch: string;
  /** Number of staged files */
  staged: number;
  /** Number of modified but unstaged files */
  modified: number;
  /** Number of untracked files */
  untracked: number;
  /** Whether there are unpushed commits */
  ahead: number;
  /** Whether there are unpulled commits */
  behind: number;
  /** Remote URL if configured */
  remote?: string;
  /** Warning when backup is enabled but no repository exists anywhere. */
  backupWarning?: string;
}

// ── Memory Search ──────────────────────────────────────────────

export interface MemorySearchConfig {
  /** Whether memory search is enabled */
  enabled: boolean;
  /** Path to the SQLite database */
  dbPath: string;
  /** Source files/directories to index (relative to .instar/) */
  sources: MemorySource[];
  /** Chunk size in approximate tokens (default: 400) */
  chunkSize: number;
  /** Chunk overlap in approximate tokens (default: 80) */
  chunkOverlap: number;
  /** Whether to index session logs (can be large) */
  indexSessionLogs: boolean;
  /** Temporal decay factor (0-1, how much to weight recency; default: 0.693 for 30-day half-life) */
  temporalDecayFactor: number;
}

export interface MemorySource {
  /** Relative path to file or directory */
  path: string;
  /** Source type affects chunking strategy */
  type: 'markdown' | 'json' | 'jsonl';
  /** Whether this source is "evergreen" (no temporal decay) */
  evergreen: boolean;
}

export interface MemorySearchResult {
  /** The matched text chunk */
  text: string;
  /** Source file path */
  source: string;
  /** Byte offset within the source file */
  offset: number;
  /** Relevance score (higher = more relevant) */
  score: number;
  /** FTS5 highlight with match markers */
  highlight?: string;
  /** When this chunk's source was last modified */
  sourceModifiedAt: string;
}

export interface MemoryIndexStats {
  /** Total number of indexed files */
  totalFiles: number;
  /** Total number of chunks */
  totalChunks: number;
  /** Database file size in bytes */
  dbSizeBytes: number;
  /** When the index was last updated */
  lastIndexedAt: string;
  /** Files that have changed since last index */
  staleFiles: number;
  /** Whether vector search is available */
  vectorSearchAvailable: boolean;
}

// ── Semantic Memory ──────────────────────────────────────────────

/**
 * Entity types for the semantic memory store.
 * Different knowledge needs different handling — facts decay faster
 * than lessons, people link to projects, patterns inform decisions.
 */
export type EntityType = 'fact' | 'person' | 'project' | 'tool' | 'pattern' | 'decision' | 'lesson';

/**
 * Relationship types between memory entities.
 * Enables meaningful graph traversal ("who built X?", "what depends on Y?").
 */
export type RelationType =
  | 'related_to'       // Generic association
  | 'built_by'         // Person → Project/Tool
  | 'learned_from'     // Lesson → Session/Person
  | 'depends_on'       // Project → Tool/API
  | 'supersedes'       // New fact → Old fact
  | 'contradicts'      // Fact → Fact (conflict detection)
  | 'part_of'          // Component → System
  | 'used_in'          // Tool → Project
  | 'knows_about'      // Person → Topic
  | 'caused'           // Event → Consequence
  | 'verified_by';     // Fact → Session (re-verification)

/**
 * A knowledge entity in semantic memory.
 * Facts, people, projects, tools, patterns, decisions, lessons — anything
 * the agent knows, with confidence tracking and temporal metadata.
 */
export interface MemoryEntity {
  id: string;
  type: EntityType;
  name: string;
  /** The actual knowledge content (markdown) */
  content: string;
  /** How confident the agent is in this knowledge (0.0-1.0) */
  confidence: number;

  // Temporal
  createdAt: string;
  /** When this was last confirmed to be true */
  lastVerified: string;
  /** When this was last retrieved for a session */
  lastAccessed: string;
  /** Optional hard expiry (e.g., "API key rotates monthly") */
  expiresAt?: string;

  // Provenance
  /** Where this came from ('session:ABC', 'observation', 'user:Justin') */
  source: string;
  /** Session ID that created this entity */
  sourceSession?: string;

  // Classification
  tags: string[];
  /** Domain grouping ('infrastructure', 'relationships', 'business') */
  domain?: string;

  // Privacy (Phase 2 — User-Agent Topology Spec)
  /** User who owns this entity (null = agent-owned / shared) */
  ownerId?: string;
  /** Privacy scope controlling visibility (default: 'shared-project' for backward compat) */
  privacyScope?: PrivacyScopeType;

  /**
   * Typed evidence array — per-claim provenance with file:line citations,
   * weights, and confidence (OpenClaw WikiClaim shape).
   *
   * Loaded lazily — `recall()` and `searchHybrid()` do NOT populate this
   * field; use `getEntityWithEvidence()` or `getEvidence()` to read evidence.
   * Empty array `[]` means "loaded but the entity has no evidence";
   * `undefined` means "not loaded by this code path".
   */
  evidence?: MemoryEvidence[];
}

/**
 * Typed citation kind for `MemoryEvidence`. Free-form `kind` would defeat
 * inverse queries; the enum keeps the lookup surface small and indexable.
 */
export type MemoryEvidenceKind =
  | 'feedback'
  | 'commit'
  | 'session'
  | 'document'
  | 'message'
  | 'job-run'
  | 'ledger-entry'
  | 'pattern-entity'
  | 'external-url'
  | 'supersedes-evidence';

/**
 * A single piece of evidence supporting a `MemoryEntity` claim. Evidence is
 * append-only-mostly; existing entries can have `updatedAt` refreshed and
 * weights recomputed, but entries are not destructively edited. Retire an
 * evidence entry by adding a new one with `kind:'supersedes-evidence'`
 * pointing at the old `sourceId`.
 *
 * See docs/specs/OPENCLAW-IMPORT-WIKICLAIM-EVIDENCE-SPEC.md.
 */
export interface MemoryEvidence {
  /** Kind of source — typed, not free-form, for queryability. */
  kind: MemoryEvidenceKind;
  /** Foreign key to the source system. Cross-store FK is best-effort —
   *  consumers tolerate dangling references. */
  sourceId: string;
  /** Optional file path or URL (relative to repo root or absolute URL). */
  path?: string;
  /** Inclusive start line. */
  lineStart?: number;
  /** Inclusive end line; equal to `lineStart` for single-line citations. */
  lineEnd?: number;
  /** Optional freeform line range, e.g. "42-58". Derived from
   *  `lineStart`/`lineEnd` when both present. Kept for OpenClaw shape parity. */
  lines?: string;
  /** Optional contribution weight (0–1). */
  weight?: number;
  /** Optional trust in the source (0–1) — separate from weight. */
  confidence?: number;
  /** Optional privacy tier; defaults to entity's privacyScope. Narrowing-only
   *  at write time (see § Storage and Privacy). The evidence vocabulary
   *  diverges from `PrivacyScopeType` per spec § Schema Changes — adds
   *  'public' and 'sensitive' as endpoint tiers. */
  privacyTier?: EvidencePrivacyTier;
  /** Optional free-form annotation. Hard cap MAX_EVIDENCE_NOTE_BYTES = 500. */
  note?: string;
  /** ISO 8601 timestamp of when this evidence was added or refreshed. */
  updatedAt: string;
}

/**
 * Privacy tier vocabulary for `MemoryEvidence.privacyTier`. Distinct from
 * `PrivacyScopeType` (which is the entity-level vocabulary): adds `public`
 * and `sensitive` endpoint tiers per spec § Schema Changes line 136.
 *
 * Ordering for narrowing-only constraint:
 *   public < shared-project < private < sensitive
 *
 * Entity vocabulary maps onto this:
 *   PrivacyScopeType.shared-project → EvidencePrivacyTier.shared-project
 *   PrivacyScopeType.shared-topic    → EvidencePrivacyTier.private
 *                                        (shared-topic is conservative-mapped
 *                                         to private; topic-scope evidence is
 *                                         not in the spec's privacyTier set).
 *   PrivacyScopeType.private         → EvidencePrivacyTier.private
 */
export type EvidencePrivacyTier = 'public' | 'shared-project' | 'private' | 'sensitive';

/** Per-entity cap; overridable up to MAX_EVIDENCE_CAP_PER_ENTITY via config. */
export const DEFAULT_EVIDENCE_CAP_PER_ENTITY = 50;
/** Hard upper bound on per-entity evidence cap. */
export const MAX_EVIDENCE_CAP_PER_ENTITY = 500;
/** Hard cap on `note` field bytes. */
export const MAX_EVIDENCE_NOTE_BYTES = 500;
/** Bound for traversal of `kind:'supersedes-evidence'` chains. */
export const MAX_SUPERSEDES_DEPTH = 32;

/**
 * Producer identifier — capability token for `addEvidence` /
 * `rememberWithEvidence` calls. Restricts which kinds each subsystem may
 * write (per-caller kind allowlist). Cross-process spoofing is NOT in the
 * threat model — the producer ID is a process-internal symbol.
 */
export type EvidenceProducerId =
  | 'EvolutionManager'
  | 'DispatchExecutor'
  | 'DecisionJournal'
  | 'LearnSkill'
  | 'manual';

/**
 * A directional connection between two entities.
 */
export interface MemoryEdge {
  id: string;
  fromId: string;
  toId: string;
  relation: RelationType;
  /** Connection strength (0.0-1.0) */
  weight: number;
  /** Why this connection exists */
  context?: string;
  createdAt: string;
}

/**
 * Entity with a computed retrieval score.
 */
export interface ScoredEntity extends MemoryEntity {
  score: number;
}

/**
 * Entity with its connected neighbors.
 */
export interface ConnectedEntity {
  entity: MemoryEntity;
  edge: MemoryEdge;
  direction: 'outgoing' | 'incoming';
}

/**
 * Report from confidence decay operation.
 */
export interface DecayReport {
  entitiesProcessed: number;
  entitiesDecayed: number;
  entitiesExpired: number;
  minConfidence: number | null;
  maxConfidence: number | null;
  avgConfidence: number | null;
}

/**
 * Report from import operation.
 */
export interface ImportReport {
  entitiesImported: number;
  edgesImported: number;
  entitiesSkipped: number;
  edgesSkipped: number;
}

/**
 * Statistics for the semantic memory store.
 */
export interface SemanticMemoryStats {
  totalEntities: number;
  totalEdges: number;
  entityCountsByType: Record<EntityType, number>;
  avgConfidence: number | null;
  staleCount: number;
  dbSizeBytes: number;
  /** Whether vector search (sqlite-vec) is active */
  vectorSearchAvailable?: boolean;
  /** Number of entities with computed embeddings */
  embeddingCount?: number;
}

/**
 * Configuration for semantic memory.
 */
export interface SemanticMemoryConfig {
  /** Path to SQLite database file */
  dbPath: string;
  /** Half-life for confidence decay in days (default: 30) */
  decayHalfLifeDays: number;
  /** Half-life for lessons (longer-lived knowledge, default: 90) */
  lessonDecayHalfLifeDays: number;
  /** Minimum confidence before an entity is considered stale (default: 0.2) */
  staleThreshold: number;
  /** Max JSONL file size (bytes) for automatic recovery on corruption recovery.
   *  Files larger than this are skipped with a warning — operator must rebuild manually.
   *  Default: 200 MiB. Set 0 to disable the size limit. A positive limit warns from 80% on. */
  autoRebuildMaxBytes?: number;
}

/**
 * Options for semantic memory search.
 */
export interface SemanticSearchOptions {
  types?: EntityType[];
  domain?: string;
  minConfidence?: number;
  limit?: number;
  /** Filter to entities visible to this user (includes shared-project + user's private).
   *  If not set, returns all entities (backward-compatible for single-user). */
  userId?: string;
}

/**
 * Options for graph traversal (explore).
 */
export interface ExploreOptions {
  maxDepth?: number;
  relations?: RelationType[];
  minWeight?: number;
}

// ── Privacy Scoping (User-Agent Topology Spec, Phase 2) ──────────────

/**
 * Privacy scope for data items (memories, messages, entities).
 *
 * Controls who can see what:
 *   - private: Only the owning user (identified by userId)
 *   - shared-topic: All participants of a specific Telegram topic
 *   - shared-project: All users of the agent (project-wide visibility)
 *
 * Default for new data: 'private' (fail-closed).
 * Agent-generated shared knowledge (tool docs, project facts): 'shared-project'.
 */
export type PrivacyScopeType = 'private' | 'shared-topic' | 'shared-project';

export interface PrivacyScope {
  /** Scope type */
  type: PrivacyScopeType;
  /** Owner user ID (required for 'private', optional for shared scopes) */
  ownerId?: string;
  /** Topic ID (required for 'shared-topic') */
  topicId?: number;
}

/**
 * Onboarding state for a user who is in the process of registering.
 * Gates messages during onboarding to prevent consent bypass (Gap 13).
 *
 * State machine:
 *   unknown → pending → consented → authorized
 *                    ↘ rejected
 *   unknown → authorized (admin pre-approved)
 */
export type OnboardingState = 'unknown' | 'pending' | 'consented' | 'rejected' | 'authorized';

/**
 * Tracks the onboarding process for a Telegram user.
 * Stored in-memory (not persisted — onboarding is transient).
 */
export interface OnboardingSession {
  /** Telegram user ID */
  telegramUserId: number;
  /** Display name */
  name: string;
  /** Current onboarding state */
  state: OnboardingState;
  /** When onboarding started */
  startedAt: string;
  /** When the state last changed */
  updatedAt: string;
  /** Topic where onboarding is happening */
  topicId: number;
  /** Number of messages received while in pending state (for rate limiting) */
  pendingMessageCount: number;
}

/**
 * User data export for /mydata command (GDPR Article 15).
 */
export interface UserDataExport {
  /** Export metadata */
  exportedAt: string;
  exportVersion: string;
  userId: string;
  /** User profile */
  profile: UserProfile;
  /** Conversation messages (from TopicMemory) */
  messages: {
    topicId: number;
    messageCount: number;
    messages: Array<{
      text: string;
      fromUser: boolean;
      timestamp: string;
      topicId: number;
    }>;
  }[];
  /** Semantic memory entities owned by this user */
  knowledgeEntities: Array<{
    name: string;
    type: string;
    content: string;
    createdAt: string;
  }>;
  /** Episodic memory digests from this user's sessions */
  activityDigests: Array<{
    summary: string;
    startedAt: string;
    endedAt: string;
    themes: string[];
  }>;
}

/**
 * Result of a /forget (erasure) operation (GDPR Article 17).
 */
export interface UserErasureResult {
  userId: string;
  erasedAt: string;
  /** Number of messages deleted from TopicMemory */
  messagesDeleted: number;
  /** Number of semantic entities deleted */
  entitiesDeleted: number;
  /** Number of episodic digests deleted */
  digestsDeleted: number;
  /** Whether the user profile was removed */
  profileRemoved: boolean;
  /** Items that could not be erased (e.g., shared-project entities) */
  retainedItems: Array<{
    type: string;
    reason: string;
    count: number;
  }>;
}
