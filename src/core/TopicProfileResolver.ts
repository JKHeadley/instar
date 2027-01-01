/**
 * TopicProfileResolver — the SINGLE resolution point for a topic's execution
 * profile (TOPIC-PROFILE-SPEC §5.2), called from spawnSessionForTopic and the
 * tier-escalation consult (§9). In-memory, O(1) per call.
 *
 * Precedence per field: profile-store pin > config default > global default.
 *  - model arm: topic-profile pin > `topicProfiles.defaults` config >
 *    `frameworkDefaultModels` > account default — with the §10.2 clamp run
 *    at THIS boundary for every source (an off-enum config default falls to
 *    the next layer with a once-per-transition disclosure; config never
 *    persists through the store, so a write-time-only clamp would leave a
 *    named hole).
 *  - framework arm: profile-store framework > `config.topicFrameworks`
 *    (the legacy config layer, read-through unchanged — Migration Parity) >
 *    global default. A pinned framework whose CLI is not launchable falls
 *    back to the global default with a once-per-transition notice (§3.5
 *    keep-working: a dead pane is NOT "today's behavior"). The launchability
 *    check is CHEAP/CACHED (fs.existsSync, TTL'd) — never a per-spawn
 *    subprocess.
 *  - A `/local-model` binding is provider-level and WINS the model arm for
 *    that framework (§5.2) — resolution defers to it; the write side refuses
 *    new cloud pins while a binding is active.
 *  - Read-time re-validation: a persisted model pin is re-checked against
 *    the CURRENT closed enum (the enum can shrink after write); a
 *    no-longer-member id falls back with a one-line notice.
 *  - Disabled-flag semantics (§5.2): reads HONOR existing on-disk pins even
 *    when `topicProfiles` is disabled — the flag gates writes, never reads.
 *
 * Fallback notices are deduped per (topic, pin, reason) STATE TRANSITION
 * (§5.2 round-3) — disclosed once, then audit-only until the pin or the
 * underlying condition changes.
 */

import { resolveFrameworkModelDefault } from './frameworkModelDefaults.js';
import fs from 'node:fs';
import type { IntelligenceFramework } from './intelligenceProviderFactory.js';
import type { TopicProfileStore, TopicProfile } from './TopicProfileStore.js';
import {
  validateModelId,
  EFFORT_LEVELS,
  THINKING_MODES,
  type EffortLevel,
  type EscalationOverride,
  type ProfileModelTier,
  type ThinkingMode,
} from './topicProfileValidation.js';
import { resolveTierModel, type TierEscalationConfig } from './ModelTierEscalation.js';
import { SUPPORTED_FRAMEWORKS } from './TopicFrameworksStore.js';
import { isIssuesTopicId } from '../messaging/telegramTopicSpace.js';
import { CODEX_OLDER_CLI_FALLBACKS, codexCliRunsModel, codexCliVersion, codexModelForCli } from './codexCapabilities.js';

export interface ResolvedTopicProfile {
  framework: IntelligenceFramework;
  /**
   * The model to pass to the launch builder (concrete id), or undefined for
   * the account default. Already clamped through the closed enum.
   */
  model: string | undefined;
  /** The baseline tier pin, when the pin is tier-shaped (§7 in-flight row eligibility). */
  modelTier: ProfileModelTier | null;
  thinkingMode: ThinkingMode | undefined;
  /**
   * The Claude Code `--effort` level to pass at spawn, or undefined for none.
   * An invalid stored value FAILS OPEN to undefined (no `--effort` passed) —
   * resolution never throws and never hands the CLI a bad value.
   */
  effort: EffortLevel | undefined;
  /** §9 — default 'inherit' (the heavy-work ultra mandate stays in force). */
  escalationOverride: EscalationOverride;
  /** Which layer supplied each arm (audit/readout). */
  sources: { framework: string; model: string; thinkingMode: string; effort: string };
  /**
   * Once-per-transition fallback notices to surface (empty in the common
   * case). Already deduped — the caller may send them verbatim.
   */
  notices: string[];
}

export interface TopicProfileResolverOptions {
  store: TopicProfileStore;
  /** Global default framework (sessions.framework / INSTAR_FRAMEWORK). */
  defaultFramework: () => IntelligenceFramework;
  /** Legacy config-level framework defaults (`config.topicFrameworks`). */
  configTopicFrameworks: () => Record<string, string>;
  /** `topicProfiles.defaults` — per-topic config-default profiles (§12.5). */
  configProfileDefaults: () => Record<string, { model?: string; thinkingMode?: string; effort?: string }>;
  /** A config-owned group policy, separate from per-topic operator pins. */
  configGroupDefaults?: () => { issues?: { framework?: IntelligenceFramework; model?: string } };
  /**
   * Test seam; production probes the resolved Codex CLI version against the
   * model's own floor (codexCliRunsModel). `model` is the id being checked, so
   * a model with a higher floor (gpt-6.3-astra) can be refused while its
   * fallback is accepted.
   */
  codexModelSupported?: (binaryPath: string, model: string) => boolean;
  /** `frameworkDefaultModels` config layer. */
  frameworkDefaultModels: () => Partial<Record<IntelligenceFramework, string>>;
  /** Live tier-escalation config — resolves a modelTier pin to a concrete id. */
  tierEscalationConfig: () => TierEscalationConfig | undefined;
  /** Active `/local-model` binding for a topic (wins the model arm, §5.2). */
  localModelBinding: (topicKey: string) => { provider: string; model?: string } | null;
  /** Resolve the framework's CLI binary path (for the launchability check). */
  frameworkBinaryPath: (framework: IntelligenceFramework) => string | null;
  /**
   * Live read of the grok INTERACTIVE dual gate (round-11 security). Absent ⇒
   * the admissibility check degrades to binary-presence only, which is the
   * pre-round-11 behaviour and the safe direction for a disclosure signal.
   */
  grokInteractiveOptIn?: () => boolean;
  /** Audit sink for fallback events (one line each, even when deduped). */
  audit?: (event: Record<string, unknown>) => void;
}

/** Launchability cache TTL — re-stat the binary at most this often. */
const LAUNCHABILITY_TTL_MS = 60_000;

/**
 * Tri-state door availability (dashboard-door-model-controls §3.1).
 * `verified` = the probe checked and the door is admissible; `assumed` = the
 * probe errored or had nothing to check and the resolver FELL OPEN (never
 * collapsed into `verified`); `unavailable` = provably not launchable here,
 * or refused by a framework-specific gate.
 */
export type DoorAvailability = 'verified' | 'assumed' | 'unavailable';

export interface DoorAdmissibility {
  availability: DoorAvailability;
  reason: 'framework-unlaunchable' | 'grok-interactive-ungated' | null;
}

export class TopicProfileResolver {
  private readonly opts: TopicProfileResolverOptions;
  private previewResolver?: TopicProfileResolver;
  /** (topic|pin|reason) keys already disclosed — once-per-transition dedupe. */
  private disclosedFallbacks = new Set<string>();
  private launchabilityCache = new Map<string, { ok: boolean; availability: DoorAvailability; at: number }>();

  constructor(opts: TopicProfileResolverOptions) {
    this.opts = opts;
  }

  /** Resolve for a diagnostic without consuming the launch resolver's notices. */
  preview(topicKey: number | string): ResolvedTopicProfile {
    return (this.previewResolver ??= new TopicProfileResolver({ ...this.opts, audit: undefined })).resolve(topicKey);
  }

  /** O(1) — cache reads only; the single resolution point (§5.2). */
  resolve(topicKey: number | string): ResolvedTopicProfile {
    const key = String(topicKey);
    const pin: TopicProfile | null = this.opts.store.resolve(key);
    const notices: string[] = [];
    const groupDefault = isIssuesTopicId(topicKey)
      ? { framework: 'codex-cli' as IntelligenceFramework, model: 'gpt-6.2-sol', ...this.opts.configGroupDefaults?.().issues }
      : undefined;

    // ── framework arm ────────────────────────────────────────────────────
    let framework: IntelligenceFramework | null = null;
    let frameworkSource = 'global-default';
    if (pin?.framework) {
      if (this.isAdmissible(pin.framework)) {
        framework = pin.framework;
        frameworkSource = 'profile-pin';
        this.clearTransition(key, 'framework-unlaunchable');
      } else {
        const reason = this.admissibility(pin.framework) ?? 'framework-unlaunchable';
        const text =
          reason === 'grok-interactive-ungated'
            ? `this topic is pinned to ${pin.framework}, but interactive grok sessions need a second opt-in `
              + `(sessions.grokInteractiveSessions) that isn't set — using the default framework until it is. `
              + `The CLI itself is fine; reinstalling it won't change this.`
            : `this topic is pinned to ${pin.framework}, but its CLI isn't launchable here — using the default framework until it is`;
        const notice = this.onceNotice(key, reason, text);
        if (notice) notices.push(notice);
        this.opts.audit?.({
          type: 'fallback',
          reason,
          topic: key,
          pinned: pin.framework,
        });
      }
    }
    if (!framework) {
      const configFw = this.opts.configTopicFrameworks()[key];
      if (configFw && (SUPPORTED_FRAMEWORKS as readonly string[]).includes(configFw) && this.isAdmissible(configFw as IntelligenceFramework)) {
        framework = configFw as IntelligenceFramework;
        frameworkSource = 'config-default';
      }
    }
    if (!framework && groupDefault?.framework
      && (SUPPORTED_FRAMEWORKS as readonly string[]).includes(groupDefault.framework)
      && this.isAdmissible(groupDefault.framework)) {
      framework = groupDefault.framework;
      frameworkSource = 'group-config-default';
    }
    if (!framework) {
      framework = this.opts.defaultFramework();
      frameworkSource = frameworkSource === 'global-default' ? 'global-default' : frameworkSource;
    }

    // ── model arm ────────────────────────────────────────────────────────
    let model: string | undefined;
    let modelTier: ProfileModelTier | null = null;
    let modelSource = 'account-default';

    const localBinding = this.opts.localModelBinding(key);
    if (localBinding && framework === 'codex-cli') {
      // §5.2 — a local binding is provider-level and wins the model arm.
      model = localBinding.model ?? undefined;
      modelSource = 'local-model-binding';
    } else if (pin?.model != null) {
      // Read-time re-validation against the CURRENT enum (§10.2).
      const err = validateModelId(pin.model, framework);
      if (err === null) {
        model = pin.model;
        modelSource = 'profile-pin';
        this.clearTransition(key, 'model-pin-invalid');
      } else {
        const notice = this.onceNotice(
          key,
          'model-pin-invalid',
          `this topic's pinned model is no longer available (${err.reason}) — using the default model until you re-pin`,
        );
        if (notice) notices.push(notice);
        this.opts.audit?.({ type: 'fallback', reason: 'model-pin-invalid', topic: key, failure: err.failure });
      }
    } else if (pin?.modelTier != null) {
      // A tier pin resolves server-side through FABLE's tier resolver
      // (closed-enum by construction; null = account default, honest no-op).
      const resolved = resolveTierModel(framework, pin.modelTier, this.opts.tierEscalationConfig());
      modelTier = pin.modelTier;
      if (resolved) {
        model = resolved;
        modelSource = 'profile-tier-pin';
      }
    }
    if (model === undefined && modelSource === 'account-default') {
      const configDefaults = this.opts.configProfileDefaults()[key];
      if (configDefaults?.model) {
        const err = validateModelId(configDefaults.model, framework);
        if (err === null) {
          model = configDefaults.model;
          modelSource = 'topicProfiles-config-default';
          this.clearTransition(key, 'config-model-invalid');
        } else {
          const notice = this.onceNotice(
            key,
            'config-model-invalid',
            `the configured default model for this topic isn't valid (${err.reason}) — falling through`,
          );
          if (notice) notices.push(notice);
          this.opts.audit?.({ type: 'fallback', reason: 'config-model-invalid', topic: key, failure: err.failure });
        }
      }
    }
    if (model === undefined && modelSource === 'account-default') {
      if (groupDefault?.model) {
        const err = validateModelId(groupDefault.model, framework);
        if (err === null) {
          model = groupDefault.model;
          modelSource = 'group-config-default';
        }
      }
    }
    if (model === undefined && modelSource === 'account-default') {
      const fwDefault = resolveFrameworkModelDefault(framework, this.opts.frameworkDefaultModels()[framework]);
      if (fwDefault) {
        model = fwDefault;
        modelSource = 'frameworkDefaultModels';
      }
    }
    if (framework === 'codex-cli' && model !== undefined && Object.hasOwn(CODEX_OLDER_CLI_FALLBACKS, model)) {
      const binary = this.opts.frameworkBinaryPath(framework);
      const probe = this.opts.codexModelSupported ?? codexCliRunsModel;
      // Each id in the fallback chain is checked against its own floor, so
      // gpt-6.3-astra on CLI 0.172.0 lands on gpt-6.2-astra, and on a CLI
      // below 0.166.0 (or with no binary) on gpt-6-astra.
      // A version that could not be read says nothing about the model: the profile
      // keeps it, and the launch itself asks again (SessionManager.resolveCodexLaunchModel).
      const unread = !this.opts.codexModelSupported && !!binary && codexCliVersion(binary) === null;
      const launched = unread ? model : codexModelForCli(model, binary ?? '', 'fallback', (b, id) => !!b && probe(b, id));
      if (launched !== model) {
        // Recorded, not announced (Near-Silent Notifications): the resolved
        // source and the session's launch model carry the fallback, and the
        // audit names the requested id. Nothing here needs the person to act.
        const wanted = model;
        model = launched;
        modelSource = 'older-codex-cli-fallback';
        this.opts.audit?.({ type: 'fallback', reason: 'older-codex-cli', topic: key, failure: `cannot-run:${wanted}` });
      }
    }

    // ── thinking arm ─────────────────────────────────────────────────────
    let thinkingMode: ThinkingMode | undefined;
    let thinkingSource = 'unset';
    if (pin?.thinkingMode != null) {
      thinkingMode = pin.thinkingMode;
      thinkingSource = 'profile-pin';
    } else {
      const configDefaults = this.opts.configProfileDefaults()[key];
      const configThinking = configDefaults?.thinkingMode;
      if (configThinking) {
        if ((THINKING_MODES as readonly string[]).includes(configThinking)) {
          thinkingMode = configThinking as ThinkingMode;
          thinkingSource = 'topicProfiles-config-default';
        } else {
          const notice = this.onceNotice(
            key,
            'config-thinking-invalid',
            `the configured default thinking mode for this topic isn't valid — ignoring it`,
          );
          if (notice) notices.push(notice);
          this.opts.audit?.({ type: 'fallback', reason: 'config-thinking-invalid', topic: key });
        }
      }
    }

    // ── effort arm (claude `--effort` direct pin) ────────────────────────
    // FAIL-OPEN: any stored/config value not in the closed enum resolves to
    // undefined (no `--effort` passed). Resolution never throws and never
    // hands the CLI a value it would reject (e.g. a legacy 'ultracode' pin).
    let effort: EffortLevel | undefined;
    let effortSource = 'unset';
    if (pin?.effort != null) {
      if ((EFFORT_LEVELS as readonly string[]).includes(pin.effort)) {
        effort = pin.effort;
        effortSource = 'profile-pin';
        this.clearTransition(key, 'effort-pin-invalid');
      } else {
        const notice = this.onceNotice(
          key,
          'effort-pin-invalid',
          `this topic's pinned effort level is no longer valid — ignoring it`,
        );
        if (notice) notices.push(notice);
        this.opts.audit?.({ type: 'fallback', reason: 'effort-pin-invalid', topic: key });
      }
    } else {
      const configDefaults = this.opts.configProfileDefaults()[key];
      const configEffort = configDefaults?.effort;
      if (configEffort) {
        if ((EFFORT_LEVELS as readonly string[]).includes(configEffort)) {
          effort = configEffort as EffortLevel;
          effortSource = 'topicProfiles-config-default';
        } else {
          const notice = this.onceNotice(
            key,
            'config-effort-invalid',
            `the configured default effort level for this topic isn't valid — ignoring it`,
          );
          if (notice) notices.push(notice);
          this.opts.audit?.({ type: 'fallback', reason: 'config-effort-invalid', topic: key });
        }
      }
    }

    return {
      framework,
      model,
      modelTier,
      thinkingMode,
      effort,
      // §9 — honor-on-read covers the escalation arm even when the feature
      // flag is off; absent = 'inherit' (the mandate stays in force).
      escalationOverride: pin?.escalationOverride ?? 'inherit',
      sources: { framework: frameworkSource, model: modelSource, thinkingMode: thinkingSource, effort: effortSource },
      notices,
    };
  }

  /**
   * Can a pin to this framework actually PRODUCE a session here?
   *
   * Round-11 (security): `isLaunchable` tests the BINARY only, and the
   * disclosure path is driven by it — so on the documented reviewer posture
   * (grok binary installed + `enabledFrameworks` opt-in, interactive opt-in
   * UNSET) a grok pin resolved as launchable, NO fallback notice fired, and
   * every spawn threw `grok-interactive-ungated` — a permanently bricked topic
   * whose user-visible symptom was "an unexpected start-up error", with the pin
   * never mentioned. That is the round-10 binary defect one layer up: the
   * disclosure carrier was blind to the gate that actually refuses. Admissibility
   * = launchable AND not refused by a framework-specific spawn gate.
   *
   * The `grok` alias is also ordinary developer English ("hard to grok"), so an
   * accidental pin is likelier for exactly the framework whose accidental pin
   * used to stick.
   */
  private isAdmissible(framework: IntelligenceFramework): boolean {
    return this.admissibility(framework) === null;
  }

  /**
   * WHY a framework is inadmissible, or null when it is fine.
   *
   * Round-17 (adversarial): both causes collapsed into one notice reading
   * "its CLI isn't launchable here". On the documented reviewer posture — grok
   * installed, `enabledFrameworks` opted in, interactive opt-in unset — the
   * CLI IS launchable and the real refusal is the second opt-in. So the
   * operator was handed a remedy (install/repair the binary) that cannot fix
   * their problem, while the actual remedy is a config key the message never
   * named. Distinguishing the two is the whole value of the disclosure.
   */
  private admissibility(
    framework: IntelligenceFramework,
  ): 'framework-unlaunchable' | 'grok-interactive-ungated' | null {
    return this.doorAdmissibility(framework).reason;
  }

  /**
   * PUBLIC tri-state wrapper over the same check (dashboard-door-model-controls
   * §3.1). The two existing private callers keep binary semantics through
   * `admissibility` above; the options route and the dashboard write
   * validator read the tri-state. Same cache, same TTL.
   */
  doorAdmissibility(framework: IntelligenceFramework): DoorAdmissibility {
    const launch = this.launchability(framework);
    if (!launch.ok) return { availability: 'unavailable', reason: 'framework-unlaunchable' };
    if (framework === 'grok-build') {
      // Fail toward ADMISSIBLE when the gate cannot be read (no accessor
      // wired): this predicate only decides whether to disclose a fallback,
      // and a blind probe must never re-route a valid pin.
      const gate = this.opts.grokInteractiveOptIn?.();
      if (gate === false) return { availability: 'unavailable', reason: 'grok-interactive-ungated' };
    }
    return { availability: launch.availability, reason: null };
  }

  /**
   * §5.2 cheap/cached launchability: fs.existsSync on the resolved binary
   * path with a TTL — never an unconditional per-spawn subprocess.
   */
  private launchability(framework: IntelligenceFramework): { ok: boolean; availability: DoorAvailability } {
    const cached = this.launchabilityCache.get(framework);
    if (cached && Date.now() - cached.at < LAUNCHABILITY_TTL_MS) return cached;
    // Fail toward "launchable" whenever the check cannot actually verify
    // absence: this check is a cheap SIGNAL whose only job is to catch a
    // provably-missing binary before a dead pane; a pin must never be
    // re-routed on the checker's own blind spot (null path / unreadable
    // PATH). Genuinely broken CLIs are the §10.4 breaker's authority.
    let ok = true;
    // WHY the answer is `ok` (§3.1): `assumed` whenever the probe fell open.
    let verified = false;
    try {
      const bin = this.opts.frameworkBinaryPath(framework);
      if (bin !== null) {
        if (bin.includes('/')) {
          ok = fs.existsSync(bin);
          verified = true;
        } else {
          // Bare command name (e.g. claudePath: 'claude') — resolve via PATH.
          const pathEntries = (process.env.PATH ?? '').split(':').filter(Boolean);
          if (pathEntries.length === 0) {
            ok = true;
          } else {
            ok = pathEntries.some((dir) => fs.existsSync(`${dir}/${bin}`));
            verified = true;
          }
        }
      }
    } catch {
      // @silent-fallback-ok: deliberate fail-OPEN — this probe is only a
      // cheap missing-binary SIGNAL; a pin must never be re-routed because
      // the prober itself errored (null path, unreadable PATH, fs error).
      // A genuinely broken CLI is the §10.4 breaker's authority, not this
      // check's — see the comment block above.
      ok = true;
      verified = false;
    }
    const entry = {
      ok,
      availability: (!ok ? 'unavailable' : verified ? 'verified' : 'assumed') as DoorAvailability,
      at: Date.now(),
    };
    this.launchabilityCache.set(framework, entry);
    return entry;
  }

  /** Once-per-(topic,pin,reason) transition dedupe (§5.2 round-3). */
  private onceNotice(topicKey: string, reason: string, text: string): string | null {
    const dedupeKey = `${topicKey}|${reason}`;
    if (this.disclosedFallbacks.has(dedupeKey)) return null;
    this.disclosedFallbacks.add(dedupeKey);
    return text;
  }

  /** The condition cleared — re-arm the notice for a future recurrence. */
  private clearTransition(topicKey: string, reason: string): void {
    this.disclosedFallbacks.delete(`${topicKey}|${reason}`);
  }
}
