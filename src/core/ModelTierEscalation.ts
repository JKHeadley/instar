/**
 * ModelTierEscalation — §5.1 of docs/specs/FABLE-MODEL-ESCALATION-SPEC.md.
 *
 * The per-framework (framework, tier) → concrete-model-id resolver plus the
 * closed model-id enumerations and per-adapter swap-capability declarations.
 *
 * Core contracts (all spec-cited, all fail-closed):
 *  - Reads ONLY trusted config (`models.tierEscalation`) — never the
 *    mode-state file. The mode-state can request a TIER; it can never
 *    supply a model ID (spec Sec-F3).
 *  - `escalated: null` (or an absent framework entry) resolves to the
 *    default ⇒ no swap ever — the backwards-compat contract for
 *    codex/gemini/pi until they ship an ultra model (spec §5.1).
 *  - Every id is validated by regex AND membership in the framework's
 *    closed `knownModelIds` enumeration before it can reach a launch arg
 *    or tmux send-keys (spec Sec-F1/F2 — keystroke-injection guard).
 *  - Worst-case failure of every path = `null` = the session stays on its
 *    default model (spec §3.5: a routing decision, never a block).
 *
 * Pure logic, no I/O. The governor (§7/§8) and swap service (§5.3) live in
 * EscalationGovernor.ts / ModelSwapService.ts.
 */

/**
 * The frameworks the escalation policy knows. Closed enum — anything else
 * resolves to null (spec §5.1 line 1).
 *
 * ROUND-22: this was a SECOND literal union spelling out the same five members,
 * kept separate "to avoid an import cycle". It is now an alias of the canonical
 * union, because the duplicate silently re-armed the exact defect round-21 fixed.
 *
 * How the drift stayed invisible: three call sites reach this union through an
 * `as EscalationFramework` cast (routes.ts spawn validation, ModelSwapService,
 * and resolveEscalatedModelId below), so a sixth framework added to
 * `IntelligenceFramework` and forgotten here compiled clean and then, at the
 * spawn route, hit `KNOWN_MODEL_IDS[fw] ?? KNOWN_CLAUDE_MODEL_IDS` and validated
 * the new framework's model against CLAUDE's list — round-21's defect, restored
 * by the copy. The comment above `KNOWN_MODEL_IDS` claimed exhaustiveness "over
 * the union"; that was true of THIS union, which was not the one the callers were
 * using. An `as` cast is what let two unions look like one.
 *
 * Scoped honestly: `resolveTierModel` was NOT exposed to that, because it gates on
 * `ESCALATION_FRAMEWORKS` membership first and fails closed to null on a name it
 * does not know. The reachable consequence was the spawn-route fallback.
 *
 * The cycle concern does not apply to a TYPE-only import: `import type` is erased
 * at compile time and adds no runtime edge. With the alias, `KNOWN_MODEL_IDS`
 * becomes exhaustive over the REAL union, so the next framework cannot be added
 * without giving it model ids — a compile error instead of a silent Claude
 * fallback.
 */
export type EscalationFramework = IntelligenceFramework;

/**
 * framework-list-subset-ok: grok-build is EXCLUDED deliberately. It has no
 * escalated model and its billing sink is unknown (grok-build spec §0.0/§4.4), so
 * `resolveTierModel` must answer `unknown-framework` → null → the session stays on
 * its default rather than resolve a tier for it. Verified round-22 as intent, not
 * drift: this list is the fail-closed gate that runs BEFORE the model-id lookup.
 * antigravity-cli is excluded for the same reason: agy exposes models only as
 * display labels with no verified launch id, so there is no escalated model to
 * resolve (resolveModelForFramework sends no --model for a generic tier).
 */
export const ESCALATION_FRAMEWORKS: readonly EscalationFramework[] = [
  'claude-code',
  'codex-cli',
  'gemini-cli',
  'pi-cli',
];

export type EscalationTier = 'default' | 'escalated';

/** §5.6 — machine-checkable per-adapter swap capability, not prose. */
export type SwapCapability = 'mid-session' | 'launch-time-only';

export interface TierEscalationFrameworkEntry {
  /** `null` ⇒ use the account default (today's behavior). */
  default: string | null;
  /** `null` ⇒ no ultra model ⇒ escalation is a strict no-op (back-compat). */
  escalated: string | null;
}

export interface TierEscalationTriggers {
  /** Skill names whose entry signals an escalation work-mode (§4). */
  skills: string[];
  /** Trigger #1 also fires on project-initiative design state (§4). */
  projectDesign: boolean;
  /** Optional LLM intent check for ambiguous phrasing (§5.4). Default OFF. */
  llmIntentCheck: boolean;
}

export interface TierEscalationCostGuards {
  /** Map of model id → last free-window UTC date (inclusive). §8. */
  respectFreeWindows: Record<string, string>;
  /** Refuse escalation without a cached quota snapshot showing headroom (§7).
   *  Quota unavailable/errored ⇒ fail CLOSED to default. */
  requireQuotaHeadroom: boolean;
  /** §7 lease cap — admission control for concurrent escalated sessions. */
  maxConcurrentEscalatedPerAccount: number;
  /** §8 — load-bearing for Trigger #1 (short in-conversation swaps). */
  maxEscalationsPerHour: number;
  /** §8 — load-bearing for Trigger #2 (long spawned runs). null = disabled. */
  dailyUltraTokenCap: number | null;
  /** §5.5 — mode-state self-expiry. Expiry INVALIDATES (fresh trigger needed). */
  maxEscalationTtlMs: number;
  /** §5.5 asymmetric hysteresis — never swap twice within this window. */
  minTierDwellMs: number;
  /** §5.5 — de-escalate only after the condition is clear this many turns. */
  minTierDwellTurns: number;
}

export interface TierEscalationConfig {
  /** Fleet default OFF; dev agents (Echo/Codey) ship ENABLED (§10). */
  enabled: boolean;
  /** Log intended swaps without performing them. `enabled:false` wins. */
  dryRun: boolean;
  /**
   * WS5.3 — "escalation rides the topic". When a topic running on the
   * escalated tier is moved via `POST /pool/transfer`, carry its active
   * escalation TRIGGER as an ephemeral hint so the destination RE-ADMITS the
   * resumed session through ITS OWN `EscalationGovernor.admit()` cost guards
   * (a trigger carry, NEVER a tier grant — the destination always re-decides).
   * Rides UNDER `enabled`: with `enabled:false` the whole carry+re-admit path
   * is a strict no-op. Default false ⇒ ships dark independently of the rest
   * of the escalation feature. */
  ridesTopic: boolean;
  /**
   * swap-continuity-antithrash §4.2/Q5 — the model-swap SUBAGENT idle leg.
   * A session at an idle prompt CAN have live background subagents; the
   * pane-only check would swap under them (the F3 footer blind spot). Ships
   * behind its OWN micro-flag with a CONCRETE default `false` (dark)
   * everywhere — never stage-following (model-swap is already live, so
   * stage-following would silently change a live refusal surface on deploy).
   * Graduates on its own rollout rung (spec §10 rung 3a).
   */
  subagentIdleLeg: boolean;
  triggers: TierEscalationTriggers;
  frameworks: Partial<Record<EscalationFramework, TierEscalationFrameworkEntry>>;
  costGuards: TierEscalationCostGuards;
}

/** §9 schema defaults — exactly the converged spec's config block. */
export const DEFAULT_TIER_ESCALATION_CONFIG: TierEscalationConfig = {
  enabled: false,
  dryRun: true,
  // WS5.3 escalation-rides-topic sub-flag — ships dark (default false). Rides
  // under `enabled`: a no-op while escalation itself is off.
  ridesTopic: false,
  // swap-continuity-antithrash Q5 — concrete default FALSE (dark) everywhere;
  // flips only on its own rollout rung (§10 rung 3a), never on deploy.
  subagentIdleLeg: false,
  triggers: {
    skills: ['build', 'autonomous', 'instar-dev', 'spec-converge'],
    projectDesign: true,
    llmIntentCheck: false,
  },
  frameworks: {
    // The same model twice: nothing is escalated until a config names a stronger one.
    'claude-code': { default: 'claude-opus-5-6', escalated: 'claude-opus-5-6' },
    'codex-cli': { default: null, escalated: null },
    'gemini-cli': { default: null, escalated: null },
    'pi-cli': { default: null, escalated: null },
  },
  costGuards: {
    respectFreeWindows: { 'claude-fable-5': '2026-06-22' },
    requireQuotaHeadroom: true,
    maxConcurrentEscalatedPerAccount: 2,
    maxEscalationsPerHour: 8,
    dailyUltraTokenCap: null,
    maxEscalationTtlMs: 21_600_000, // 6h
    minTierDwellMs: 300_000, // 5min
    minTierDwellTurns: 1,
  },
};

/**
 * Closed model-id enumerations per launch adapter (§5.2(c), net-new).
 * A config value outside its framework's list NEVER reaches a launch arg or
 * send-keys — resolveTierModel fails closed to null instead.
 *
 * claude-code: concrete ids the Claude CLI accepts via `--model`, plus the
 * CLI tier aliases it documents (haiku/sonnet/opus). Includes the ultra
 * model `claude-fable-5`, which a config may name as the escalated one.
 * codex-cli: THE codex list. The spawn route reads it through
 * spawnModelAllowlist() (routes.ts) rather than restating it — it used to
 * carry a hand-typed duplicate, and nothing enforced the agreement.
 * gemini-cli: re-exported from the adapter's own closed list.
 * pi-cli: CLOSED-EMPTY by design — pi model ids are `provider/id` patterns
 * whose provider half is per-agent config; there is no universal closed
 * enumeration, so the escalation policy refuses ALL pi ids (strict no-op,
 * §5.6) until a real enumeration is populated. The `/` also fails the id
 * regex — two independent fail-closed layers.
 */
import { KNOWN_GEMINI_MODELS } from '../providers/adapters/gemini-cli/models.js';
import type { IntelligenceFramework } from './intelligenceProviderFactory.js';
import { ANTIGRAVITY_CLI_FRAMEWORK } from './frameworkFacts.js';

export const KNOWN_CLAUDE_MODEL_IDS = [
  // Claude 5 family — live on the claude-code subscription CLI (verified
  // against `claude --model <id> -p` on CLI 2.1.263, 2026-09-06). Their
  // absence was not a policy choice: the enum simply lagged a generation, so
  // `frameworkDefaultModels['claude-code'] = 'claude-opus-5'` was silently
  // dropped at the resolution clamp and a topic pin to Fable 5.1 was refused
  // `off-enum` — a stale allowlist reads exactly like a deliberate refusal.
  'claude-fable-5-1',
  // Fable 5.2 — live-verified against `claude --model claude-fable-5-2 -p` on CLI 2.1.319,
  // 2026-11-09 (`modelUsage` reported `claude-fable-5-2`). Added on the operator's request to
  // move every Fable 5.1 pin to 5.2; without it the pin is refused `invalid-model` even though
  // the door serves the id — the same allowlist lag as the 5.1 entry above.
  'claude-fable-5-2',
  // Opus 5.6 and Sonnet 5.6 — live-verified against `claude --model <id> -p` on
  // CLI 2.1.354, 2026-12-21 (`modelUsage` named the same id). CLI 2.1.352 and
  // 2.1.353 answer too, with an `unrecognized_model` note on stderr.
  'claude-opus-5-6',
  'claude-sonnet-5-6',
  // Opus 5.5 — live-verified against `claude --model claude-opus-5-5 -p` on
  // CLI 2.1.281, 2026-09-24. Added so a topic can be pinned to it by exact id
  // (the operator moved every Fable 5.1 pin to Opus 5.5 that day).
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5',
  'claude-fable-5',
  'claude-opus-4-8',
  'claude-opus-4-7',
  'claude-opus-4-6',
  'claude-sonnet-4-6',
  'claude-haiku-4-5',
  'claude-haiku-4-5-20251001',
  // CLI tier aliases. 'fable' was missing while its three siblings were
  // present — the same lag, one layer down.
  'fable',
  'opus',
  'sonnet',
  'haiku',
] as const;

export const KNOWN_CODEX_MODEL_IDS = [
  'gpt-5.2',
  'gpt-5.3-codex',
  'gpt-5.4',
  'gpt-5.4-mini',
  'gpt-5.5',
  // GPT-5.6 family — GA on the codex subscription 2026-07-09, live-verified on
  // codex CLI >= 0.144.0 (older CLIs 400 with "requires a newer version"). The
  // -pro variants are deliberately EXCLUDED (plan-gated + pricier — future
  // follow-up).
  'gpt-5.6-sol',
  'gpt-5.6-terra',
  'gpt-5.6-luna',
  // GPT-6 family — live-verified 2026-09-05 on codex CLI 0.153.4; CLI 0.149.0
  // 400s with "The 'gpt-6-astra' model requires a newer version of Codex."
  // Only ids OBSERVED working are listed — sibling gpt-6 names are added when
  // each is live-verified, never guessed. This is the SINGLE codex list:
  // adding an id here reaches the spawn route and the pin validator both.
  'gpt-6-astra',
  // Live-verified 2026-09-23 on codex CLI 0.156.1 (0.153.4 refuses both).
  'gpt-6-sol',
  'gpt-6-luna',
  // Live subscription probe on Codex CLI 0.166.0 (2026-11-04); 0.156.1
  // refuses this id. Launchers check local CLI capability before using it.
  'gpt-6.1-sol',
  // Live subscription probe on Codex CLI 0.169.0 (2026-11-15): answered a trivial prompt.
  'gpt-6.1-terra',
  // GPT-6.2 family — released 2026-11-17. Live subscription probe that day on
  // Codex CLI 0.169.0: all five Codex accounts list both ids in models_cache.json
  // and `codex exec -m <id>` answered on every account. CLI 0.166.0 and 0.168.0
  // answer too; 0.165.0 and older refuse both ("not supported when using Codex
  // with a ChatGPT account"), so launchers take CODEX_OLDER_CLI_FALLBACKS there.
  // There is no gpt-6.2-luna; the light tier stays gpt-6-luna.
  'gpt-6.2-sol',
  'gpt-6.2-astra',
  // Released 2026-12-11 and made the frontier (capable) model that day on the
  // owner's decision. Live probe: answered on Codex CLI 0.177.3 with a ChatGPT
  // sign-in; it needs 0.177.1 or later and 0.172.0 refuses it, so launchers on
  // an older CLI take gpt-6.2-astra (CODEX_MODEL_MIN_CLI in codexCapabilities).
  'gpt-6.3-astra',
] as const;

export const KNOWN_MODEL_IDS: Record<EscalationFramework, readonly string[]> = {
  'claude-code': KNOWN_CLAUDE_MODEL_IDS,
  'codex-cli': KNOWN_CODEX_MODEL_IDS,
  'gemini-cli': KNOWN_GEMINI_MODELS,
  'pi-cli': [],
  // Probed grok 1.0.4 `grok models`: grok-4.6 (default) + grok-4.5.
  'grok-build': ['grok-4.6', 'grok-4.5'],
  // No verified agy launch id yet (models appear only as display labels).
  [ANTIGRAVITY_CLI_FRAMEWORK]: [],
};

/**
 * §5.6 — per-adapter swap capability. `claude-code` declares 'mid-session'
 * but the §5.3 contract still verifies EVERY swap with the independent-oracle
 * canary at runtime; the pre-enable proof is the gated live E2E
 * (tests/e2e/model-swap-live-canary.test.ts). The other three are
 * launch-time-only today (and strict no-ops until an escalated model is
 * populated), so "documented, not silently dropped" is enforced by code.
 */
export const SWAP_CAPABILITY: Record<EscalationFramework, SwapCapability> = {
  'claude-code': 'mid-session',
  'codex-cli': 'launch-time-only',
  'gemini-cli': 'launch-time-only',
  'pi-cli': 'launch-time-only',
  'grok-build': 'launch-time-only',
  [ANTIGRAVITY_CLI_FRAMEWORK]: 'launch-time-only',
};

/** §5.1 injection-safe id shape. Anything else is audit+reject. */
export const MODEL_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;

/** Reason codes for fail-closed resolutions — structured, audit-friendly. */
export type ResolveRejectReason =
  | 'unknown-framework'
  | 'no-framework-entry'
  | 'null-id'
  | 'invalid-id-shape'
  | 'id-not-in-closed-enum';

export interface ResolveAuditEvent {
  framework: string;
  tier: EscalationTier;
  reason: ResolveRejectReason;
  /** Escaped + truncated — never the raw value verbatim past 80 chars (Sec-F7). */
  rejectedId?: string;
}

/** Escape + truncate an untrusted id for audit records (spec Sec-F7). */
export function escapeIdForAudit(id: string): string {
  const escaped = JSON.stringify(id).slice(1, -1); // escape control chars/quotes
  return escaped.length > 80 ? `${escaped.slice(0, 80)}…(truncated)` : escaped;
}

/**
 * §5.1 resolver — maps (framework, tier) → concrete model id | null,
 * reading ONLY the trusted config. Every rejection fails closed to null
 * (session stays on default) and reports a structured audit event.
 */
export function resolveTierModel(
  framework: string,
  tier: EscalationTier,
  config: TierEscalationConfig | undefined,
  audit?: (event: ResolveAuditEvent) => void,
): string | null {
  if (!(ESCALATION_FRAMEWORKS as readonly string[]).includes(framework)) {
    audit?.({ framework, tier, reason: 'unknown-framework' });
    return null;
  }
  const fw = framework as EscalationFramework;
  const frameworks = config?.frameworks ?? {};
  // Own-property lookup only — a polluted Object.prototype key can never
  // smuggle an entry in (§5.1 "Object.create(null) / hasOwnProperty lookup").
  const entry = Object.prototype.hasOwnProperty.call(frameworks, fw)
    ? frameworks[fw]
    : undefined;
  if (!entry) {
    audit?.({ framework, tier, reason: 'no-framework-entry' });
    return null;
  }
  const id = tier === 'escalated' ? (entry.escalated ?? entry.default) : entry.default;
  if (id == null) {
    // Not an anomaly: `default: null` means "use the account default"
    // (today's behavior) and `escalated: null` means strict no-op.
    return null;
  }
  if (typeof id !== 'string' || !MODEL_ID_RE.test(id)) {
    audit?.({ framework, tier, reason: 'invalid-id-shape', rejectedId: escapeIdForAudit(String(id)) });
    return null;
  }
  if (!KNOWN_MODEL_IDS[fw].includes(id)) {
    audit?.({ framework, tier, reason: 'id-not-in-closed-enum', rejectedId: escapeIdForAudit(id) });
    return null;
  }
  return id;
}

/**
 * True when escalation could ever change behavior for this framework:
 * an escalated id is configured AND resolves through the closed enum.
 * Used by callers to keep the no-escalated-model case a true no-op.
 */
export function hasEscalatedModel(
  framework: string,
  config: TierEscalationConfig | undefined,
): boolean {
  const escalated = resolveTierModel(framework, 'escalated', config);
  const dflt = resolveTierModel(framework, 'default', config);
  return escalated != null && escalated !== dflt;
}

/** The set of configured escalated ids across all frameworks — used by the
 *  §11 router-exclusion guard and the §8 ultra-cap monitor. */
export function escalatedModelIds(config: TierEscalationConfig | undefined): Set<string> {
  const ids = new Set<string>();
  for (const fw of ESCALATION_FRAMEWORKS) {
    const id = resolveTierModel(fw, 'escalated', config);
    const dflt = resolveTierModel(fw, 'default', config);
    if (id != null && id !== dflt) ids.add(id);
  }
  return ids;
}

/**
 * §8 free-window semantics: compared as a UTC date, inclusive through the
 * named day. Returns true while the window is open. After expiry the
 * quota/budget guards apply unchanged — the window relaxes nothing
 * structural (informational + drives the dev-agent dogfood window).
 */
export function isWithinFreeWindow(
  modelId: string,
  guards: TierEscalationCostGuards,
  nowMs: number,
): boolean {
  const windows = guards.respectFreeWindows ?? {};
  if (!Object.prototype.hasOwnProperty.call(windows, modelId)) return false;
  const dateStr = windows[modelId];
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  // Inclusive through the named UTC day: open until the start of the next day.
  const endExclusive = Date.parse(`${dateStr}T00:00:00.000Z`) + 24 * 60 * 60 * 1000;
  return Number.isFinite(endExclusive) && nowMs < endExclusive;
}

/**
 * Merge an operator's (possibly partial / absent) config block over the §9
 * defaults. Add-missing-only semantics live in PostUpdateMigrator; this is
 * the READ-side normalizer so every consumer sees a complete shape.
 */
export function normalizeTierEscalationConfig(
  raw: unknown,
): TierEscalationConfig {
  const d = DEFAULT_TIER_ESCALATION_CONFIG;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ...d,
      triggers: { ...d.triggers, skills: [...d.triggers.skills] },
      frameworks: { ...d.frameworks },
      costGuards: { ...d.costGuards, respectFreeWindows: { ...d.costGuards.respectFreeWindows } },
    };
  }
  const r = raw as Partial<TierEscalationConfig>;
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : d.enabled,
    dryRun: typeof r.dryRun === 'boolean' ? r.dryRun : d.dryRun,
    ridesTopic: typeof r.ridesTopic === 'boolean' ? r.ridesTopic : d.ridesTopic,
    subagentIdleLeg: typeof r.subagentIdleLeg === 'boolean' ? r.subagentIdleLeg : d.subagentIdleLeg,
    triggers: {
      skills: Array.isArray(r.triggers?.skills)
        ? r.triggers.skills.filter((s): s is string => typeof s === 'string')
        : [...d.triggers.skills],
      projectDesign: typeof r.triggers?.projectDesign === 'boolean' ? r.triggers.projectDesign : d.triggers.projectDesign,
      llmIntentCheck: typeof r.triggers?.llmIntentCheck === 'boolean' ? r.triggers.llmIntentCheck : d.triggers.llmIntentCheck,
    },
    frameworks: { ...d.frameworks, ...(r.frameworks && typeof r.frameworks === 'object' ? r.frameworks : {}) },
    costGuards: {
      ...d.costGuards,
      ...(r.costGuards && typeof r.costGuards === 'object' ? r.costGuards : {}),
      respectFreeWindows: {
        ...(r.costGuards?.respectFreeWindows && typeof r.costGuards.respectFreeWindows === 'object'
          ? r.costGuards.respectFreeWindows
          : d.costGuards.respectFreeWindows),
      },
    },
  };
}
