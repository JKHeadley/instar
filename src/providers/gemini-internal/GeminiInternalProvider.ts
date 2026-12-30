/**
 * GeminiInternalProvider — a Gemini API door for Instar's OWN quick internal
 * checks (tone gate, sentinels, classifiers, summaries), for an agent whose
 * engine can never serve them (antigravity-cli: Google's Antigravity terms,
 * clause 6). Echo decision 2026-12-01 (option a), from Justin 21:02: an
 * Antigravity-only agent gets a path for its quick-decision calls through
 * another route. Round-6 decision D16 sets the rules below.
 *
 * Deliberately SEPARATE from the pay-per-use money lane (GeminiApiProvider):
 *   - its own vault key, `gemini_api_key_internal`. It NEVER reads the
 *     pay-per-use lane's key;
 *   - the light model only: Gemini 4 Hydrogen (`gemini-4-hydrogen`), the
 *     cheapest model in the door's own table (geminiApiModels).
 *
 * D16 rules, as revised by round-7 D62:
 *   - The 10/min and 1000/day budgets are PACING TARGETS, not stops. Background
 *     calls stay under them and are shed first. Gating and owner-facing calls
 *     (interactive lane: `gating`, category 'gate', or the F5 interactive lane)
 *     may go past them, up to Google's own 429. A local refusal is a
 *     GeminiInternalBudgetError whose message carries none of the rate-limit
 *     language the shared LlmCircuitBreaker trips on, so a local target can
 *     never take every LLM feature down for a breaker window.
 *   - Google's 429 is the ONLY hard stop: it throws with `retryAfterMs` taken
 *     from Google's RetryInfo (`retryDelay`), the message carries "retry after
 *     Ns" so the breaker opens for exactly that long, and every lane holds off
 *     this door until that delay has passed (meanwhile "no door" for an advisory
 *     call, a provider error for a gating one — round-10 D104).
 *   - P24: the consent (setup) AND the key's provenance (first boot) are both
 *     required before the tier check.
 *   - The daily count is keyed to the America/Los_Angeles date (Google's
 *     free-tier day), persisted under `<stateDir>/state/`. D60: each machine
 *     serves its count (dayCount()) and the daily limit uses local + peers'
 *     counts from the 10-minute pull; the per-minute budget is divided by the
 *     live machines holding the key (D38).
 *   - D38: calls run in LlmQueue priority lanes — the outbound gate
 *     (interactive) first; background calls are shed first. Every local refusal
 *     is "no door" (`noDoor: true`): the deterministic floor runs and a gate
 *     never fails closed because of it.
 *   - D50: no call waits on the pacer at all (D62 removed the wait), so the
 *     caller's deadline is never spent here; the request gets the caller's
 *     own timeout.
 *   - FREE TIER ONLY (round-7 D23 — there is no paid internal path, no spend
 *     gate): the key runs only while a verification record bound to its
 *     project id and key fingerprint (sha256, never the key) says "Free tier"
 *     and is under 24 h old. Unverified, lapsed, key-changed or billed → a
 *     GeminiInternalError('unverified-tier'), so the caller uses the
 *     deterministic floor, and `onNeedsVerification` tells the agent's repair
 *     queue to re-verify (never a Needs-you item).
 *   - A consent receipt {principal, wording sha256, timestamp} must exist, or
 *     the provider refuses before touching the key.
 *   - OWNER OR AGENT TEXT ONLY (round-7 D30): a call reaches Google only when
 *     its component carries no untrusted text at all, or its caller asserts in
 *     code (`attribution.authorship`: 'owner' | 'agent' | 'owner-and-agent')
 *     that the owner or the agent itself wrote every byte. Members, third
 *     parties, peer agents, inbound email, web or page content, terminal/tool
 *     output and mixed text all go to the deterministic floor.
 *
 * Every call reports its model and token usage (onModel / onUsage), which the
 * circuit-breaker funnel records into the unified usage ledger under the
 * framework label `gemini-api-internal`. The key is read live per call.
 */
import type { GeminiPaceLog } from './paceLog.js';
import fs from 'node:fs';
import path from 'node:path';
import type { IntelligenceOptions, IntelligenceProvider } from '../../core/types.js';
import { GeminiApiTransport, type FetchLike, type GeminiRequestBody, type GeminiTransportOutcome } from '../metered/gemini-api/geminiApiTransport.js';
import { GEMINI_API_MODELS } from '../metered/gemini-api/geminiApiModels.js';
import { LLM_ROUTING_INJECTION_EXPOSURE } from '../../data/llmBenchCoverage.js';
import { LlmQueue, LlmAbortedError, type LlmLane } from '../../monitoring/LlmQueue.js';
import {
  provenanceState,
  type GeminiInternalKeyProvenance,
  isValidConsentReceipt,
  verificationState,
  type GeminiInternalConsentReceipt,
  type GeminiInternalTierVerification,
  type VerificationState,
} from './internalKeyRecords.js';
import { refuseLeaveNoRecord } from '../../core/leaveNoRecord.js';

/** The vault name of the internal key. Never the pay-per-use key. */
export const GEMINI_INTERNAL_SECRET_NAME = 'gemini_api_key_internal';

/** The label this provider reports (usage ledger, metrics, /capabilities). */
export const GEMINI_INTERNAL_LABEL = 'gemini-api-internal';

/** The light model, from the door's model table. */
export const GEMINI_INTERNAL_MODEL_ID = GEMINI_API_MODELS.hydrogen.id;

/**
 * Starting budgets (D38). Gemini 4 Hydrogen's free-tier limits are not
 * published, so these are conservative starting values the agent tunes from
 * observed 429s (with a logged reason). Both are divided by the number of
 * live machines holding the key.
 */
export const GEMINI_INTERNAL_DEFAULT_PER_MINUTE = 10;
export const GEMINI_INTERNAL_DEFAULT_PER_DAY = 1000;
export const GEMINI_INTERNAL_DEFAULT_TIMEOUT_MS = 60_000;
export const GEMINI_INTERNAL_DEFAULT_MAX_OUTPUT = 2048;
/** Hold after a 429 that carried no RetryInfo (the breaker's own default window is similar). */
export const GEMINI_INTERNAL_429_DEFAULT_HOLD_MS = 60_000;
/** The smallest thinking budget current Gemini thinking models accept. */
export const GEMINI_INTERNAL_THINKING_BUDGET = 128;
/** Google's free-tier day boundary. */
export const GEMINI_INTERNAL_DAY_TIME_ZONE = 'America/Los_Angeles';
/** stateDir-relative persisted daily count. */
export const GEMINI_INTERNAL_DAILY_COUNT_RELATIVE = 'state/gemini-internal-daily-count.json';

export type GeminiInternalRefusalReason =
  | 'no-key'
  | 'no-consent'
  | 'no-provenance'
  | 'not-owner-text'
  | 'unverified-tier'
  | 'aborted'
  | 'rejected'
  | 'google-rate-limit'
  | 'failed'
  | 'empty';

/**
 * Refusals that mean "this door is not available for this call" (round-7 D38):
 * the caller runs its deterministic floor, and a gating caller must NOT fail
 * closed because of them. Marked `noDoor: true` on the error.
 */
export const GEMINI_INTERNAL_NO_DOOR_REASONS: ReadonlySet<GeminiInternalRefusalReason> = new Set<GeminiInternalRefusalReason>([
  'no-key', 'no-consent', 'no-provenance', 'not-owner-text', 'unverified-tier',
]);

/** A refusal or failure. The message never carries the key. */
export class GeminiInternalError extends Error {
  readonly noDoor: boolean;
  constructor(public readonly reason: GeminiInternalRefusalReason, detail: string, public readonly retryAfterMs?: number) {
    super(`gemini-api-internal ${reason}: ${detail}`);
    this.name = 'GeminiInternalError';
    this.noDoor = GEMINI_INTERNAL_NO_DOOR_REASONS.has(reason);
  }
}

/**
 * The LOCAL budget said no. Deliberately worded so the shared breaker's
 * rate-limit classifier does NOT match it (no "rate limit", "quota", "limit
 * reached", "429", "exceeded"): a local budget is pacing, not a provider wall.
 */
export type GeminiInternalBudgetReason = 'daily-share-spent' | 'background-shed' | 'google-hold';
export class GeminiInternalBudgetError extends Error {
  /**
   * Round-10 D104 (replaces D96's fail-closed-on-count): the pacer sheds only
   * ADVISORY calls, which take the deterministic floor (`noDoor: true`). A
   * GATING call on any lane is never refused by a count; the only refusal it
   * can see here is Google's own 429 hold, which is a provider error
   * (`noDoor: false`) so IntelligenceRouter's failureSwap swaps or fails closed.
   */
  readonly noDoor: boolean;
  constructor(public readonly reason: GeminiInternalBudgetReason, detail: string, readonly lane: LlmLane = 'background', readonly gating: boolean = false) {
    super(`gemini-api-internal local budget (${reason}): ${detail}`);
    this.name = 'GeminiInternalBudgetError';
    this.noDoor = !gating;
  }
}

export interface GeminiInternalProviderOptions {
  /** Live vault read of GEMINI_INTERNAL_SECRET_NAME; null when absent. */
  readKey: () => string | null;
  /** The owner's consent receipt; the provider refuses without a valid one. */
  readConsent: () => GeminiInternalConsentReceipt | null;
  /** D31: is this receipt principal the verified owner? A receipt from anyone else = no consent. */
  isVerifiedOwner?: (principal: string) => boolean;
  /** The agent's latest Free-tier verification of this key's project; null = never verified. */
  readVerification: () => GeminiInternalTierVerification | null;
  /**
   * P24 phase 2: the key's provenance (project, key suffix, the consent it was
   * created under), written at first boot when the agent created the key.
   * Required: absent = 'no-provenance' (the floor).
   */
  readProvenance?: () => GeminiInternalKeyProvenance | null;
  /**
   * Repair-queue hook (D23/D23b): the key needs (re-)verification — it is
   * unverified/lapsed/billed, or Google just answered 429 (re-check the tier,
   * and tune the starting budgets from it). Signal only, never a Needs-you item.
   */
  onNeedsVerification?: (why: Exclude<VerificationState, 'verified'> | 'google-429' | 'google-429-billing') => void;
  /** P19: re-check the tier NOW (server: AiStudioTierVerifier.verify). Called on a billing-type 429. */
  onTierRecheckNow?: (trigger: 'billing-429') => void;
  /** Live machines holding the key: the PER-MINUTE budget is divided by this (D38). Default 1. */
  liveMachinesHoldingKey?: () => number;
  /**
   * D60: today's (Pacific) calls made by peer machines holding the key, from
   * the 10-minute peer pull (each machine serves its own count: dayCount()).
   * When given, the daily limit is perDay against local + peers. When absent,
   * the daily cap is divided by liveMachinesHoldingKey instead.
   */
  peerDayCount?: () => number;
  /** Where the daily count persists (`<stateDir>/state/...`). Absent = in memory only. */
  stateDir?: string;
  /** A full transport (tests). When absent, a per-call transport captures Google's 429 body for RetryInfo. */
  transport?: Pick<GeminiApiTransport, 'generateContent'>;
  /** Network seam for the default transport (tests). */
  fetchImpl?: FetchLike;
  /** The priority-laned queue the calls run through (default: a private LlmQueue). */
  queue?: Pick<LlmQueue, 'enqueue'>;
  perMinute?: number;
  perDay?: number;
  /**
   * D97: the pace log (sheds by lane, Google 429s, weekly line, target tuning).
   * Its persisted raised targets apply when perMinute/perDay are not given.
   */
  paceLog?: GeminiPaceLog;
  /** D97: each shed, for the usage ledger (shedLedgerInvocation). Signal only. */
  onShed?: (e: { lane: LlmLane; reason: GeminiInternalBudgetReason; at: number }) => void;
  now?: () => number;
}

/** YYYY-MM-DD in America/Los_Angeles. */
export function pacificDateKey(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: GEMINI_INTERNAL_DAY_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}

/** The fraction of each minute's share kept for the interactive lane (the outbound gate). */
export const GEMINI_INTERNAL_INTERACTIVE_RESERVE = 0.4;

/** D104: a gating call (its caller blocks on the verdict), on any lane. Never shed by a count. */
export function isGatingCall(options?: IntelligenceOptions): boolean {
  const a = options?.attribution;
  return a?.gating === true || a?.category === 'gate';
}

/** D104: while shedding with no Google 429 in the last hour, 1 in this many shed advisory calls goes through as a probe. */
export const GEMINI_INTERNAL_PROBE_EVERY = 10;
export const GEMINI_INTERNAL_PROBE_QUIET_MS = 3_600_000;

/**
 * P19: a 429 whose body speaks of billing, a paid tier or prepayment (not a
 * plain rate limit) suggests the project's tier changed: re-check it now.
 */
export function isBillingType429(bodyText: string | null | undefined, errorCode?: string | null): boolean {
  const t = `${errorCode ?? ''} ${bodyText ?? ''}`;
  return /billing|billed|payment|prepa(?:y|id)|paid[ _-]?tier|credits? (?:balance|exhausted|depleted)|BILLING_/i.test(t);
}

/**
 * The queue lane a call runs in: a gating call (`gating: true` or category
 * 'gate') or an owner-facing call (lane 'interactive') goes first; everything
 * else is background and is pre-empted first.
 */
export function laneFor(options?: IntelligenceOptions): LlmLane {
  const a = options?.attribution;
  return a?.gating === true || a?.category === 'gate' || a?.lane === 'interactive' ? 'interactive' : 'background';
}

/** The caller's authorship assertion (`attribution.authorship`), set by callsite CODE only. */
export function authorshipOf(options?: IntelligenceOptions): unknown {
  return options?.attribution?.authorship;
}

/** Authorship values the door accepts: the owner's own words and the agent's own text. */
export const GEMINI_INTERNAL_ACCEPTED_AUTHORSHIP: ReadonlySet<string> = new Set(['owner', 'agent', 'owner-and-agent']);

/** Per-minute slots background calls may use (the rest is kept for interactive). */
export function backgroundSlots(minuteShare: number): number {
  if (minuteShare <= 1) return minuteShare; // one slot: nothing to reserve
  return Math.max(1, minuteShare - Math.max(1, Math.ceil(minuteShare * GEMINI_INTERNAL_INTERACTIVE_RESERVE)));
}

/** This machine's share of a budget: floor(cap / live holders), at least 1 when cap >= 1. */
export function dailyShare(perDay: number, liveHolders: number): number {
  const n = Number.isFinite(liveHolders) && liveHolders >= 1 ? Math.floor(liveHolders) : 1;
  if (perDay <= 0) return 0;
  return Math.max(1, Math.floor(perDay / n));
}

/**
 * Google's RetryInfo from a 429 body: `error.details[]` entry of type
 * `type.googleapis.com/google.rpc.RetryInfo` with `retryDelay: "12s"` (or
 * "1.5s"). Returns ms, clamped to [1 s, 15 min]; undefined when absent.
 */
export function parseRetryInfoDelayMs(bodyText: string | null | undefined): number | undefined {
  if (!bodyText) return undefined;
  try {
    const parsed = JSON.parse(bodyText) as { error?: { details?: Array<Record<string, unknown>> } };
    for (const d of parsed.error?.details ?? []) {
      if (typeof d?.['@type'] === 'string' && (d['@type'] as string).endsWith('google.rpc.RetryInfo')) {
        const raw = d['retryDelay'];
        const m = typeof raw === 'string' ? /^(\d+(?:\.\d+)?)s$/.exec(raw.trim()) : null;
        if (m) return Math.min(15 * 60_000, Math.max(1_000, Math.round(Number(m[1]) * 1000)));
      }
    }
  } catch { /* @silent-fallback-ok: no parsable RetryInfo → the breaker uses its own window */ }
  return undefined;
}

/**
 * Owner-authored-text rule (round-7 D30, closed by Echo's follow-up). Admitted
 * when the component is classified as carrying NO untrusted text, or when its
 * caller asserts (in code) that every byte was written by the owner or by the
 * agent itself: 'owner', 'agent' (its own outbound drafts, its own summaries)
 * or 'owner-and-agent'. The agent's own text is not third-party text.
 * Unclassified components, `injectionExposed`, and any exposed component with
 * no such assertion — members, third parties, peer agents, inbound email, web
 * or page content, terminal/tool output — go to the deterministic floor.
 */
export function ownerAuthoredOnly(component: string | undefined, opts: { injectionExposed?: boolean; authorship?: unknown } = {}): boolean {
  if (opts.injectionExposed === true) return false;
  if (!component) return false;
  const row = LLM_ROUTING_INJECTION_EXPOSURE[component];
  if (!row) return false;
  if (!row.exposed) return true;
  return typeof opts.authorship === 'string' && GEMINI_INTERNAL_ACCEPTED_AUTHORSHIP.has(opts.authorship);
}

export class GeminiInternalProvider implements IntelligenceProvider {
  readonly frameworkId = GEMINI_INTERNAL_LABEL;
  private perMinute: number;
  private perDay: number;
  private readonly now: () => number;
  /** D62: Google's RetryInfo hold — the only hard stop, for every lane. */
  private googleHoldUntil = 0;
  /** D104: when Google last answered 429 (0 = never), shed advisory calls since the last probe, probes admitted. */
  private last429At = 0;
  private shedSinceProbe = 0;
  private probesAdmitted = 0;
  /** P19: set at a billing-type 429; cleared by a tier reading newer than it. */
  private billingRecheckSince = 0;
  /** Start times of calls admitted in the last minute. */
  private minuteWindow: number[] = [];
  private dayKey = '';
  /** Calls counted today on this machine (Pacific day `dayKey`). */
  private callsToday = 0;
  private dayLoaded = false;
  private readonly queue: Pick<LlmQueue, 'enqueue'>;

  constructor(private readonly opts: GeminiInternalProviderOptions) {
    let raised: { perMinute: number; perDay: number } | null = null;
    try { raised = opts.paceLog?.readTargets() ?? null; } catch { raised = null; } // @silent-fallback-ok — shipped defaults
    this.perMinute = opts.perMinute ?? raised?.perMinute ?? GEMINI_INTERNAL_DEFAULT_PER_MINUTE;
    this.perDay = opts.perDay ?? raised?.perDay ?? GEMINI_INTERNAL_DEFAULT_PER_DAY;
    this.now = opts.now ?? Date.now;
    // Cost is zero on a verified free-tier key, so the queue's money cap never binds; its
    // lanes give the outbound gate the first slot and pre-empt background calls.
    this.queue = opts.queue ?? new LlmQueue({ maxConcurrent: 2, maxDailyCents: Number.MAX_SAFE_INTEGER });
  }

  /** D97: record one shed with its lane (local log + usage ledger). Never throws. */
  private recordShed(reason: GeminiInternalBudgetReason, lane: LlmLane): void {
    try { this.opts.paceLog?.recordShed(lane); } catch { /* @silent-fallback-ok — counting only */ }
    try { this.opts.onShed?.({ lane, reason, at: this.now() }); } catch { /* @silent-fallback-ok — signal only */ }
  }

  /** D97: the weekly tune — raise the targets when there were sheds and no Google 429s. */
  tuneTargets(log?: (line: string) => void): { perMinute: number; perDay: number } | null {
    const next = this.opts.paceLog?.tune({ perMinute: this.perMinute, perDay: this.perDay }, { perMinute: GEMINI_INTERNAL_DEFAULT_PER_MINUTE, perDay: GEMINI_INTERNAL_DEFAULT_PER_DAY }, log) ?? null;
    if (!next) return null;
    if (this.opts.perMinute === undefined) this.perMinute = next.perMinute;
    if (this.opts.perDay === undefined) this.perDay = next.perDay;
    // The declared shape only: the reason and time stay in the persisted record (paceLog.readTargets()).
    return { perMinute: next.perMinute, perDay: next.perDay };
  }

  /** True when the vault holds the internal key (existence only). */
  keyPresent(): boolean {
    try {
      const k = this.opts.readKey();
      return typeof k === 'string' && k.length > 0;
    } catch {
      return false; // @silent-fallback-ok — an unreadable vault is "no key"; evaluate() refuses loudly
    }
  }

  /** True when a valid consent receipt is stored. */
  consentPresent(): boolean {
    try {
      const r = this.opts.readConsent();
      if (!isValidConsentReceipt(r)) return false;
      // D31: the yes must come from the VERIFIED owner (Face ID / authenticated owner topic).
      return this.opts.isVerifiedOwner ? this.opts.isVerifiedOwner(r.principal) === true : true;
    } catch {
      return false; // @silent-fallback-ok — unreadable = no consent (refuses)
    }
  }


  /** D60: this machine's count for today (Pacific), served to peers. */
  public dayCount(): { day: string; count: number } {
    const today = pacificDateKey(this.now());
    this.loadDay(today);
    return { day: today, count: today === this.dayKey ? this.callsToday : 0 };
  }

  private countFile(): string | null {
    return this.opts.stateDir ? path.join(this.opts.stateDir, ...GEMINI_INTERNAL_DAILY_COUNT_RELATIVE.split('/')) : null;
  }

  private loadDay(today: string): void {
    if (this.dayLoaded) return;
    this.dayLoaded = true;
    const f = this.countFile();
    if (!f) return;
    try {
      const raw = JSON.parse(fs.readFileSync(f, 'utf8')) as { date?: unknown; count?: unknown };
      if (raw.date === today && typeof raw.count === 'number' && Number.isFinite(raw.count) && raw.count >= 0) {
        this.dayKey = today;
        this.callsToday = Math.floor(raw.count);
      }
    } catch { /* @silent-fallback-ok: no count file yet → start at zero for today */ }
  }

  private persistDay(): void {
    const f = this.countFile();
    if (!f) return;
    try {
      fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
      const tmp = `${f}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ date: this.dayKey, count: this.callsToday }) + '\n', { mode: 0o600 });
      fs.renameSync(tmp, f);
    } catch (err) {
      // @silent-fallback-ok (logged): the in-memory count still bounds this process.
      console.warn(`[gemini-internal] daily count not saved: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /**
   * Pacing (D38 + D62 + D104). Never waits.
   *   - Google's RetryInfo hold refuses every call until it passes (the only hard
   *     stop): "no door" for an advisory call, a provider error for a gating one.
   *   - Gating calls (any lane): never shed by a count; counted.
   *   - Advisory background calls: under the daily target and their part of the
   *     minute target, else shed ("no door"), with the 1-in-10 probe (D104).
   *   - Advisory interactive (owner-facing) calls: admitted past the targets; counted.
   * Throws GeminiInternalBudgetError.
   */
  private admit(lane: LlmLane, gating = false): void {
    const t = this.now();
    this.rollWindows(t);
    if (t < this.googleHoldUntil) {
      this.recordShed('google-hold', lane);
      throw new GeminiInternalBudgetError('google-hold', `Google asked this key to pause for ${Math.ceil((this.googleHoldUntil - t) / 1000)}s more`, lane, gating);
    }
    if (gating) {
      // D104: a gating call is never shed by a count; it is counted so advisory calls see the room it used.
      this.countAdmitted(t);
      return;
    }
    try {
      this.shedCheck(lane);
    } catch (err) {
      // D104 probe: shedding with no Google 429 in the last hour → let 1 in 10 through to learn whether the targets are too cautious.
      if (err instanceof GeminiInternalBudgetError && t - this.last429At >= GEMINI_INTERNAL_PROBE_QUIET_MS) {
        this.shedSinceProbe += 1;
        if (this.shedSinceProbe >= GEMINI_INTERNAL_PROBE_EVERY) {
          this.shedSinceProbe = 0;
          this.probesAdmitted += 1;
          this.countAdmitted(t);
          return;
        }
      }
      if (err instanceof GeminiInternalBudgetError) this.recordShed(err.reason, lane);
      throw err;
    }
    this.countAdmitted(t);
  }

  /** D104: probes let through so far (observability). */
  probeCount(): number { return this.probesAdmitted; }

  private countAdmitted(t: number): void {
    this.minuteWindow.push(t);
    this.callsToday += 1;
    this.persistDay();
  }

  /** Start a new Pacific day's count when the day changed; drop minute-window entries older than 60 s. */
  private rollWindows(t: number): void {
    const today = pacificDateKey(t);
    this.loadDay(today);
    if (today !== this.dayKey) { this.dayKey = today; this.callsToday = 0; }
    this.minuteWindow = this.minuteWindow.filter((s) => t - s < 60_000);
  }

  /** The count targets for an ADVISORY call (windows already rolled). Throws (without recording) when it would be shed. */
  private shedCheck(lane: LlmLane): void {
    if (lane === 'background') {
      let holders = 1;
      try { holders = this.opts.liveMachinesHoldingKey?.() ?? 1; } catch { holders = 1; } // @silent-fallback-ok — unknown holder count = this machine only
      let peers: number | null = null;
      if (this.opts.peerDayCount) {
        try { const n = this.opts.peerDayCount(); peers = Number.isFinite(n) && n >= 0 ? n : 0; } catch { peers = 0; } // @silent-fallback-ok — unreadable peers = local count only
      }
      if (peers !== null) {
        if (this.callsToday + peers >= this.perDay) {
          throw new GeminiInternalBudgetError('daily-share-spent', `today's ${this.perDay}-call target is used across this agent's machines until midnight Pacific; simple rules answer background checks meanwhile`);
        }
      } else {
        const share = dailyShare(this.perDay, holders);
        if (this.callsToday >= share) {
          throw new GeminiInternalBudgetError('daily-share-spent', `this machine's share (${share} of ${this.perDay} calls a day) is used until midnight Pacific; simple rules answer background checks meanwhile`);
        }
      }
      if (this.minuteWindow.length >= backgroundSlots(dailyShare(this.perMinute, holders))) {
        throw new GeminiInternalBudgetError('background-shed', 'this minute\'s background slots are used; simple rules answer this one');
      }
    }
  }

  async evaluate(prompt: string, options?: IntelligenceOptions): Promise<string> {
    refuseLeaveNoRecord(options, 'the internal Gemini key');
    if (!this.consentPresent()) {
      throw new GeminiInternalError('no-consent', 'no owner consent receipt is stored for the internal Gemini key');
    }
    const authorship = authorshipOf(options);
    if (!ownerAuthoredOnly(options?.attribution?.component, { injectionExposed: options?.attribution?.injectionExposed, authorship })) {
      throw new GeminiInternalError('not-owner-text', 'only the owner\'s own text goes to this door; this check uses the built-in rules');
    }
    let key: string | null = null;
    try { key = this.opts.readKey(); } catch { key = null; }
    if (!key) throw new GeminiInternalError('no-key', `vault key ${GEMINI_INTERNAL_SECRET_NAME} is not set`);
    // P24: the consent (phase 1) AND the key's provenance (phase 2) are both required.
    let prov: GeminiInternalKeyProvenance | null = null;
    let consentNow: GeminiInternalConsentReceipt | null = null;
    let verNow: GeminiInternalTierVerification | null = null;
    try { prov = this.opts.readProvenance?.() ?? null; consentNow = this.opts.readConsent(); verNow = this.opts.readVerification(); } catch { prov = null; } // @silent-fallback-ok — unreadable = missing (floor)
    const pstate = provenanceState(prov, key, consentNow, verNow);
    if (pstate !== 'ok') {
      // Only a project mismatch can be repaired by re-reading the tier (the stored verification may be
      // for another project). Missing provenance, a changed key or a changed consent is repaired by the
      // first-boot key creation, never by verifying an unprovenanced key's tier.
      if (pstate === 'project-mismatch') {
        try { this.opts.onNeedsVerification?.('missing'); } catch { /* @silent-fallback-ok: signal only */ }
      }
      throw new GeminiInternalError('no-provenance', `the key has no matching record of the agent creating it under the owner's yes (${pstate}); the built-in rules answer`);
    }
    let vstate: VerificationState = 'missing';
    try { vstate = verificationState(this.opts.readVerification(), key, this.now()); } catch { vstate = 'missing'; } // @silent-fallback-ok — unreadable record = unverified (floor)
    if (vstate !== 'verified') {
      try { this.opts.onNeedsVerification?.(vstate); } catch { /* @silent-fallback-ok: signal-only repair-queue hook */ }
      throw new GeminiInternalError('unverified-tier', `the key's project is not verified as Free tier right now (${vstate}); the built-in rules answer until the agent re-verifies`);
    }
    if (options?.signal?.aborted) throw new GeminiInternalError('aborted', 'the caller cancelled before the call');
    const lane = laneFor(options);
    if (this.billingRecheckSince > 0) {
      // P19: after a billing-type 429 the key stays on the floor until a tier reading newer than it arrives.
      let v: GeminiInternalTierVerification | null = null;
      try { v = this.opts.readVerification(); } catch { v = null; } // @silent-fallback-ok — unreadable = still pending
      if (v && Date.parse(v.verifiedAt) > this.billingRecheckSince) this.billingRecheckSince = 0;
      else throw new GeminiInternalError('unverified-tier', 'Google answered with a billing-type limit; the agent is re-checking the project\'s tier now and the built-in rules answer meanwhile');
    }
    this.admit(lane, isGatingCall(options));
    const remaining = options?.timeoutMs ?? GEMINI_INTERNAL_DEFAULT_TIMEOUT_MS;

    const maxOut = options?.maxTokens ?? GEMINI_INTERNAL_DEFAULT_MAX_OUTPUT;
    const body: GeminiRequestBody = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        maxOutputTokens: maxOut,
        ...(typeof options?.temperature === 'number' ? { temperature: options.temperature } : {}),
        thinkingConfig: { thinkingBudget: GEMINI_INTERNAL_THINKING_BUDGET },
      },
    };

    // One transport per call so a captured 429 body belongs to THIS call.
    let rejectedBody: string | null = null;
    const transport = this.opts.transport ?? new GeminiApiTransport({
      fetchImpl: async (url, init) => {
        const f = this.opts.fetchImpl ?? ((u, i) => fetch(u, i) as unknown as ReturnType<FetchLike>);
        const res = await f(url, init);
        if (res.status === 429) {
          const text = await res.text();
          rejectedBody = text;
          return { status: res.status, text: async () => text };
        }
        return res;
      },
    });

    const got: { outcome: GeminiTransportOutcome | null } = { outcome: null };
    const k = key;
    try {
      await this.queue.enqueue(lane, async () => {
        got.outcome = await transport.generateContent(GEMINI_INTERNAL_MODEL_ID, body, k, remaining);
        return '';
      }, 0);
    } catch (err) {
      if (err instanceof LlmAbortedError) {
        this.recordShed('background-shed', 'background');
        throw new GeminiInternalBudgetError('background-shed', 'a gate check needed the slot; simple rules answer this one');
      }
      throw new GeminiInternalError('failed', err instanceof Error ? err.name : 'queue refusal');
    }
    const outcome = got.outcome;
    if (!outcome) throw new GeminiInternalError('failed', 'no outcome');
    // Recorded for every attempt that reached the transport, success or not.
    options?.onModel?.({ model: GEMINI_INTERNAL_MODEL_ID, framework: GEMINI_INTERNAL_LABEL });

    if (outcome.kind === 'rejected' && outcome.status === 429) {
      // A transport that already parsed RetryInfo may carry it on the outcome; else read the captured body.
      const carried = (outcome as { retryDelayMs?: unknown }).retryDelayMs;
      const retryAfterMs = typeof carried === 'number' && Number.isFinite(carried) && carried > 0 ? carried : parseRetryInfoDelayMs(rejectedBody);
      // D62: Google's delay is the only hard stop — every lane holds off this door until it passes.
      this.googleHoldUntil = Math.max(this.googleHoldUntil, this.now() + (retryAfterMs ?? GEMINI_INTERNAL_429_DEFAULT_HOLD_MS));
      this.last429At = this.now();
      try { this.opts.paceLog?.record429(); } catch { /* @silent-fallback-ok — counting only */ }
      // P19: a billing-type 429 triggers an IMMEDIATE tier re-check (onTierRecheckNow → the tier reader's verify()).
      const billing = isBillingType429(rejectedBody, outcome.errorCode);
      if (billing) {
        this.billingRecheckSince = this.now();
        try { this.opts.onTierRecheckNow?.('billing-429'); } catch { /* @silent-fallback-ok: signal-only */ }
      }
      try { this.opts.onNeedsVerification?.(billing ? 'google-429-billing' : 'google-429'); } catch { /* @silent-fallback-ok: signal-only repair-queue hook */ }
      const hint = retryAfterMs !== undefined ? `; retry after ${Math.ceil(retryAfterMs / 1000)}s` : '';
      throw new GeminiInternalError('google-rate-limit', `HTTP 429${outcome.errorCode ? ` ${outcome.errorCode}` : ''}${hint}`, retryAfterMs);
    }
    if (outcome.kind === 'rejected') {
      throw new GeminiInternalError('rejected', `HTTP ${outcome.status}${outcome.errorCode ? ` ${outcome.errorCode}` : ''}`);
    }
    if (outcome.kind !== 'ok') {
      throw new GeminiInternalError('failed', outcome.reason);
    }

    const u = outcome.body.usageMetadata ?? {};
    const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    const promptTokens = num(u['promptTokenCount']);
    const cached = num(u['cachedContentTokenCount']);
    const candidates = num(u['candidatesTokenCount']);
    const thoughts = num(u['thoughtsTokenCount']);
    if (promptTokens > 0 || candidates > 0 || thoughts > 0) {
      try {
        options?.onUsage?.({
          inputTokens: promptTokens,
          outputTokens: candidates + thoughts,
          ...(cached > 0 ? { cachedTokens: cached } : {}),
          detail: {
            input: Math.max(0, promptTokens - cached),
            cacheRead: cached,
            output: candidates + thoughts,
            reasoning: thoughts,
            reportedUsd: null,
            reportedBasis: null,
          },
        });
      } catch { /* @silent-fallback-ok: usage is observability — never break the result path */ }
    }

    const parts = outcome.body.candidates?.[0]?.content?.parts ?? [];
    const text = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text as string).join('');
    if (!text.trim()) throw new GeminiInternalError('empty', 'the model returned no text');
    return text;
  }
}
