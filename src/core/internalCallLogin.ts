/**
 * internalCallLogin — which login the fold's three Claude calls use (spec internal-call-pool-login,
 * PR C; CMT-2088).
 *
 * The fold's audit, probe-question and grading calls used to run on whatever login the server
 * inherited, usually the machine's default login, which nothing looks after. This module picks a
 * pool login for them instead, in a fixed order, and refuses to start the child when no login is
 * fit: it never falls back to the inherited login and never uses a pay-per-use key.
 *
 * Order (spec §2.2):
 *   1. a configured subscription oauth-token that will actually be injected (`key`);
 *   2. the operator's named pool account, if it is fit (`named`);
 *   3. the pool's internal-call pick among fit accounts (`pool`);
 *   4. none: the call does not start (`NoEligibleLoginError`).
 *
 * What happens after a pool login fails (spec §3) is kept here too, in memory: an auth failure
 * cools the account for one poller interval and asks the poller to re-read it; a usage limit holds
 * it until its window resets or a fresh reading shows room; an account the CLI keeps refusing
 * while the pool reads it as fine is reported once and set aside until its status or stored
 * credential changes. Nothing here marks an account: the poller does that through its own rules.
 *
 * RULE 3.1 RATIONALE
 * Criticality: high. A wrong pick spends another account's quota; a wrong refusal aborts a fold.
 * Frequency: per fold call (three per fold).
 * Stability: the order and the eligibility floor are deterministic; ranking is the pool's own.
 * Fallback: none — no fit login means the call does not start and the fold aborts `no-judge`.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pickInternalCallAccount, isLocallyExecutable } from './SubscriptionPool.js';
import type { SubscriptionAccount } from './SubscriptionPool.js';
import { CLAUDE_CODE_FRAMEWORK } from './frameworkFacts.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';

// ── The marker ───────────────────────────────────────────────────────────────

/**
 * Module-private, so no caller can forge it by name (never `Symbol.for`). Set as an enumerable own
 * property, so the router's option spreads carry it. A CI lint restricts which files may import the
 * functions below: the three fold call sites and the Claude provider.
 */
const FOLD_CALL_LOGIN = Symbol('fold-call-login');

/** Which of the fold's three calls this is. The readback counts them apart. */
export type FoldCallKind = 'audit' | 'probe' | 'grade';
const FOLD_CALL_KINDS: ReadonlySet<string> = new Set(['audit', 'probe', 'grade']);

/** Mark a fold call's options so the provider launches it locked down and routes its login. */
export function markFoldCall<T extends object>(options: T, kind: FoldCallKind): T {
  (options as Record<symbol, unknown>)[FOLD_CALL_LOGIN] = kind;
  return options;
}

/** Which fold call these options belong to, or null when they are not a fold call. */
export function foldCallKind(options: unknown): FoldCallKind | null {
  if (!options || typeof options !== 'object') return null;
  const v = (options as Record<symbol, unknown>)[FOLD_CALL_LOGIN];
  return typeof v === 'string' && FOLD_CALL_KINDS.has(v) ? (v as FoldCallKind) : null;
}

/** Whether these options belong to one of the fold's three calls. */
export function isFoldCall(options: unknown): boolean {
  return foldCallKind(options) !== null;
}

// ── Errors ───────────────────────────────────────────────────────────────────

/** Fixed reasons a fold call did not start. Each is on the fold shadow log's codes-only list. */
export type NoEligibleReason =
  | 'no-usable-account'
  | 'mac-locked'
  | 'all-cooling-down'
  | 'home-settings-unsafe'
  | 'metered-key-not-approved';

export const NO_ELIGIBLE_REASONS: readonly NoEligibleReason[] = [
  'no-usable-account', 'mac-locked', 'all-cooling-down', 'home-settings-unsafe', 'metered-key-not-approved',
];

/**
 * No login is fit for a fold call, so no child was started. The breaker wrapper releases its slot
 * without changing state; the fold maps it to `no-judge: <reason>`.
 */
export class NoEligibleLoginError extends Error {
  readonly reason: NoEligibleReason;
  constructor(reason: NoEligibleReason) {
    super(`no eligible login: ${reason}`);
    this.name = 'NoEligibleLoginError';
    this.reason = reason;
  }
}

/**
 * The resolver-chosen pool account is out of usage. Account-scoped: the breaker treats it as
 * neutral (one account's limit never sheds every Claude call), and the fixed message never matches
 * the rate-limit classifier.
 */
export class AccountUsageLimitedError extends Error {
  constructor() {
    super('fold call: the chosen pool account is out of usage');
    this.name = 'AccountUsageLimitedError';
  }
}

// ── Resolution ───────────────────────────────────────────────────────────────

export type LoginSource = 'key' | 'named' | 'pool';

export interface LoginResolution {
  source: LoginSource;
  accountId: string | null;
  /** The pool home to point the child at; null for `key` (the token is injected instead). */
  configHome: string | null;
  /** Why the named account was passed over, when it was. */
  skippedReason: 'named-not-local' | 'named-not-eligible' | null;
}

/** What a finished fold call said about its login. */
export type FoldCallOutcome = 'ok' | 'rejected' | 'no-auth' | 'expired' | 'usage-limited' | 'other';

export type LockReading =
  | 'unlocked' | 'locked' | 'screensaver-or-display-sleep' | 'unknown' | 'not-applicable';

export interface InternalCallLoginDeps {
  /** `sessions.internalCallLogin.enabled`, resolved through the dev-agent gate. Read per call. */
  enabled(): boolean;
  /** `sessions.internalCallLoginAccount`, operator-only. */
  namedAccountId(): string | null;
  /** A configured subscription oauth-token that applyClaudeChildAuth will inject now. */
  oauthKeyInjected(): boolean;
  /** A pay-per-use key is configured or inherited (never used here; only names the refusal). */
  meteredKeyPresent(): boolean;
  accounts(): readonly SubscriptionAccount[];
  readingValid(account: SubscriptionAccount, nowMs: number): boolean;
  /** QuotaPoller.lastCredentialFingerprint(id). */
  fingerprint(accountId: string): string | null;
  /** The last lock reading (cached; null when no reader). */
  lockState(): LockReading | null;
  /** Ask the poller to re-read one account (debounced on its side). */
  requestRead(accountId: string): void;
  pollIntervalMs(): number;
  /** A pool home carries a settings input the isolation gate showed can load. */
  homeUnsafe(configHome: string): boolean;
  /** Once per episode: no account has been fit for a sustained time. */
  raiseNoAccountNotice(reason: NoEligibleReason): void;
  /** Once per exhausted account: the CLI keeps refusing a login the pool reads as fine. */
  reportExhausted(accountId: string, configHome: string): void;
  now(): number;
}

interface AuthCooldown {
  kind: 'auth';
  until: number;
  firstFailureAt: number;
  fingerprint: string | null;
  status: string;
}

interface UsageHold {
  kind: 'usage';
  since: number;
  /** Earliest reset of a limited window at the time of the hold, or null when unknown. */
  resetsAt: number | null;
}

interface Exclusion {
  fingerprint: string | null;
  status: string;
}

const LOCKED_STATES: ReadonlySet<LockReading> = new Set(['locked', 'screensaver-or-display-sleep']);

function measuredAtMs(a: SubscriptionAccount | undefined): number {
  const t = a?.lastQuota?.measuredAt ? Date.parse(a.lastQuota.measuredAt) : NaN;
  return Number.isFinite(t) ? t : -Infinity;
}

function limitedWindowReset(a: SubscriptionAccount | undefined, nowMs: number): number | null {
  const q = a?.lastQuota;
  if (!q) return null;
  let best: number | null = null;
  for (const w of [q.fiveHour, q.sevenDay]) {
    if (!w) continue;
    const reset = Date.parse(w.resetsAt);
    if (!Number.isFinite(reset) || reset <= nowMs) continue;
    if (typeof w.utilizationPct === 'number' && w.utilizationPct >= 100) best = best === null ? reset : Math.min(best, reset);
  }
  return best;
}

export class InternalCallLoginResolver {
  private readonly cooling = new Map<string, AuthCooldown | UsageHold>();
  private readonly excluded = new Map<string, Exclusion>();
  private noAccountEpisode: { startedAt: number; notified: boolean } | null = null;

  constructor(private readonly deps: InternalCallLoginDeps) {}

  /** Whether the resolver handles fold calls right now. Off ⇒ today's login choice. */
  enabled(): boolean {
    try { return this.deps.enabled(); } catch { return false; } // @silent-fallback-ok: an unreadable switch keeps today's behaviour
  }

  /**
   * Pick the login for one fold call, or throw NoEligibleLoginError. Never returns the inherited
   * login and never a pay-per-use key.
   */
  resolve(): LoginResolution {
    const now = this.deps.now();
    if (this.deps.oauthKeyInjected()) {
      this.closeEpisode();
      return { source: 'key', accountId: null, configHome: null, skippedReason: null };
    }

    const all = this.deps.accounts().filter((a) => a && a.framework === CLAUDE_CODE_FRAMEWORK);
    const tally = { cooling: 0, unsafe: 0 };
    const fit = (a: SubscriptionAccount): boolean => {
      if (!isLocallyExecutable(a) || a.status !== 'active') return false;
      if (this.isExcluded(a)) return false;
      if (this.isCooling(a, now)) { tally.cooling++; return false; }
      if (!this.deps.readingValid(a, now)) return false;
      if (this.deps.homeUnsafe(a.configHome)) { tally.unsafe++; return false; }
      return true;
    };

    let skippedReason: LoginResolution['skippedReason'] = null;
    const namedId = this.deps.namedAccountId();
    if (namedId) {
      const named = all.find((a) => a.id === namedId);
      if (!named || !isLocallyExecutable(named)) skippedReason = 'named-not-local';
      else if (fit(named) && pickInternalCallAccount([named], CLAUDE_CODE_FRAMEWORK, now)) {
        this.closeEpisode();
        return { source: 'named', accountId: named.id, configHome: named.configHome, skippedReason: null };
      } else skippedReason = 'named-not-eligible';
      tally.cooling = 0; tally.unsafe = 0; // the pool pass below recounts every account
    }

    const candidates = all.filter(fit);
    const pick = pickInternalCallAccount(candidates, CLAUDE_CODE_FRAMEWORK, now);
    if (pick) {
      this.closeEpisode();
      return { source: 'pool', accountId: pick.accountId, configHome: pick.configHome, skippedReason };
    }

    const reason = this.reasonForNone(all, tally);
    this.noteNoAccount(reason, all, now);
    throw new NoEligibleLoginError(reason);
  }

  /**
   * Record what a resolver-chosen call said about its login (spec §3). `launchedAt` is when that
   * call started, so a late failure from a call launched before or during a cooldown never counts
   * as the repeat failure that ends self-heal.
   */
  noteOutcome(resolution: LoginResolution, outcome: FoldCallOutcome, launchedAt: number): void {
    if (resolution.source === 'key' || !resolution.accountId || !resolution.configHome) return;
    const id = resolution.accountId;
    const now = this.deps.now();
    const account = this.deps.accounts().find((a) => a.id === id);

    if (outcome === 'ok') {
      this.cooling.delete(id);
      return;
    }
    if (outcome === 'other') return;
    if (outcome === 'usage-limited') {
      this.cooling.set(id, { kind: 'usage', since: now, resetsAt: limitedWindowReset(account, now) });
      return;
    }

    // An auth failure: no-auth, expired or rejected.
    const locked = this.isLocked();
    const prior = this.cooling.get(id);
    if (prior && prior.kind === 'auth') {
      const freshAttempt = launchedAt >= prior.until;
      const readSince = measuredAtMs(account) > prior.firstFailureAt;
      const unmarked = account?.status === 'active';
      if (freshAttempt && readSince && unmarked && !locked) {
        this.cooling.delete(id);
        this.excluded.set(id, { fingerprint: this.safeFingerprint(id), status: account?.status ?? '' });
        try { this.deps.reportExhausted(id, resolution.configHome); } catch { /* @silent-fallback-ok: a report must never break the fold */ }
        return;
      }
      if (!freshAttempt) return; // part of the batch already handled
      // A fresh attempt failed before the poller finished a read: cool again, never exclude.
      prior.until = now + this.deps.pollIntervalMs();
      return;
    }
    this.cooling.set(id, {
      kind: 'auth',
      until: now + this.deps.pollIntervalMs(),
      firstFailureAt: now,
      fingerprint: this.safeFingerprint(id),
      status: account?.status ?? '',
    });
    if (!locked) {
      try { this.deps.requestRead(id); } catch { /* @silent-fallback-ok: the cooldown still steers; the poller's own cadence re-reads */ }
    }
  }

  // ── internals ──────────────────────────────────────────────────────────────

  private isLocked(): boolean {
    let state: LockReading | null = null;
    try { state = this.deps.lockState(); } catch { /* @silent-fallback-ok: no reading counts as unlocked */ }
    return state !== null && LOCKED_STATES.has(state);
  }

  private safeFingerprint(id: string): string | null {
    try { return this.deps.fingerprint(id); } catch { return null; } // @silent-fallback-ok: an unknown fingerprint only means a change cannot be seen
  }

  /** Excluded until its pool status or stored-credential fingerprint changes (checked at pick). */
  private isExcluded(a: SubscriptionAccount): boolean {
    const ex = this.excluded.get(a.id);
    if (!ex) return false;
    if (ex.status !== a.status || ex.fingerprint !== this.safeFingerprint(a.id)) {
      this.excluded.delete(a.id);
      return false;
    }
    return true;
  }

  private isCooling(a: SubscriptionAccount, now: number): boolean {
    const c = this.cooling.get(a.id);
    if (!c) return false;
    if (c.kind === 'usage') {
      const reset = c.resetsAt !== null && now >= c.resetsAt;
      const fresh = measuredAtMs(a) > c.since;
      if (reset || fresh) { this.cooling.delete(a.id); return false; }
      return true;
    }
    // Auth cooldown: ends at its time, or early when the pool confirms a repair.
    if (a.status !== c.status || this.safeFingerprint(a.id) !== c.fingerprint) {
      this.cooling.delete(a.id);
      return false;
    }
    return now < c.until;
  }

  private reasonForNone(all: readonly SubscriptionAccount[], tally: { cooling: number; unsafe: number }): NoEligibleReason {
    if (all.length === 0 && this.deps.meteredKeyPresent()) return 'metered-key-not-approved';
    if (tally.cooling > 0 && tally.unsafe === 0) return this.isLocked() ? 'mac-locked' : 'all-cooling-down';
    if (tally.unsafe > 0 && tally.cooling === 0) return 'home-settings-unsafe';
    return 'no-usable-account';
  }

  /**
   * Sustained no-account notice (spec §3): once per episode, when still none is fit after every
   * account's reading has refreshed since the episode began, or after two poller intervals —
   * whichever comes first, so a stalled poller cannot keep it silent. `mac-locked` never notifies.
   */
  private noteNoAccount(reason: NoEligibleReason, all: readonly SubscriptionAccount[], now: number): void {
    if (reason === 'mac-locked') return;
    if (!this.noAccountEpisode) {
      this.noAccountEpisode = { startedAt: now, notified: false };
      return;
    }
    const ep = this.noAccountEpisode;
    if (ep.notified) return;
    const allRefreshed = all.length > 0 && all.every((a) => measuredAtMs(a) > ep.startedAt);
    const longEnough = now - ep.startedAt >= 2 * this.deps.pollIntervalMs();
    if (allRefreshed || longEnough) {
      ep.notified = true;
      try { this.deps.raiseNoAccountNotice(reason); } catch { /* @silent-fallback-ok: a notice must never break the fold */ }
    }
  }

  private closeEpisode(): void {
    this.noAccountEpisode = null;
  }
}

// ── Home settings the locked-down launch might still load (spec §2.2 real-CLI gate) ──

/** Settings inputs a pool home can carry that would reach a fold call if the lockdown leaked. */
/**
 * What a config home can carry that could reach a `claude` child: four settings keys and the home's
 * own CLAUDE.md. The real-CLI isolation gate (tests/integration/fold-call-isolation-gate.test.ts)
 * measures each on its own.
 */
export type HomeSettingsInput = 'hooks' | 'env' | 'apiKeyHelper' | 'plugins' | 'claudeMd';
/** The settings.json key each settings-borne input lives under. */
const HOME_SETTINGS_KEYS: Readonly<Record<Exclude<HomeSettingsInput, 'claudeMd'>, string>> = {
  hooks: 'hooks', env: 'env', apiKeyHelper: 'apiKeyHelper', plugins: 'enabledPlugins',
};

/**
 * The inputs the gate showed the locked-down launch STILL loads from a home. Empty means every input
 * with a positive control was proven isolated. The gate test asserts this set matches its
 * measurement, so a leak the CLI gains later fails that test instead of silently reaching the
 * fold's calls; a home carrying a listed input is then refused with `home-settings-unsafe` until the
 * set is updated or the leak is closed.
 */
export const LEAKING_HOME_INPUTS: ReadonlySet<HomeSettingsInput> = new Set<HomeSettingsInput>();

/**
 * Inputs the gate could NOT prove either way: an input with no positive control (no launch shape
 * makes its canary show) is neither proven nor assumed isolated; it is listed here and a pool home
 * that carries it is refused, which never guesses. Empty on claude 2.1.336 (3 Dec 2026): every input
 * has a positive control, the config home's CLAUDE.md included (it loads under today's
 * `--setting-sources user` launch and not under the locked-down one).
 */
export const UNPROVEN_HOME_INPUTS: ReadonlySet<HomeSettingsInput> = new Set<HomeSettingsInput>();

/** Whether `configHome` actually carries any of the `refused` inputs (leaking or unproven). */
export function homeCarriesLeakingInput(
  configHome: string,
  refused: ReadonlySet<HomeSettingsInput> = new Set([...LEAKING_HOME_INPUTS, ...UNPROVEN_HOME_INPUTS]),
): boolean {
  if (refused.size === 0) return false;
  if (refused.has('claudeMd')) {
    try { if (readFileSync(join(configHome, 'CLAUDE.md'), 'utf8').trim() !== '') return true; } catch { /* @silent-fallback-ok: no CLAUDE.md: nothing the CLI could load */ }
  }
  for (const name of ['settings.json', 'settings.local.json']) {
    let parsed: Record<string, unknown> | null = null;
    try { parsed = JSON.parse(readFileSync(join(configHome, name), 'utf8')) as Record<string, unknown>; } catch { continue; } // @silent-fallback-ok: no file, or not JSON: nothing the CLI could load from it
    if (!parsed || typeof parsed !== 'object') continue;
    for (const [input, key] of Object.entries(HOME_SETTINGS_KEYS) as Array<[HomeSettingsInput, string]>) {
      if (!refused.has(input)) continue;
      const v = parsed[key];
      if (v === undefined || v === null) continue;
      if (typeof v === 'object' && Object.keys(v as object).length === 0) continue;
      if (typeof v === 'string' && v.trim() === '') continue;
      return true;
    }
  }
  return false;
}

// ── Process-wide wiring (the provider reads it per call) ───────────────────────

let activeResolver: InternalCallLoginResolver | null = null;

export function configureInternalCallLogin(resolver: InternalCallLoginResolver | null): void {
  activeResolver = resolver;
}

export function getInternalCallLoginResolver(): InternalCallLoginResolver | null {
  return activeResolver;
}

// ── Readback (spec §4): which login served each fold call, on disk ─────────────

export type ReadbackSource = LoginSource | 'router-pool' | 'inherited' | 'none' | 'unknown';

export interface FoldCallLoginRecord {
  kind: FoldCallKind;
  source: ReadbackSource;
  accountId: string | null;
  outcome: FoldCallOutcome | null;
  skippedReason: LoginResolution['skippedReason'];
  refusedReason: NoEligibleReason | null;
}

export interface ReadbackRow extends FoldCallLoginRecord { at: string }

export interface ReadbackState {
  version: 1;
  /** Set at the first write; reset once when the widening ships. */
  windowStart: string;
  /** The last attempt per fold call kind. */
  last: Partial<Record<FoldCallKind, ReadbackRow>>;
  /** Attempts per kind and source since windowStart. */
  counts: Partial<Record<FoldCallKind, Partial<Record<ReadbackSource, number>>>>;
  /** Model-answered successes per kind and source since windowStart. */
  successes: Partial<Record<FoldCallKind, Partial<Record<ReadbackSource, number>>>>;
  /** Auth failures not yet followed by a model answer from the same account, per kind and account. */
  unresolved: Partial<Record<FoldCallKind, Record<string, string>>>;
}

/** Never a config home: rows carry the account id only (SubscriptionPool.ts:15-20). */
export class InternalCallLoginReadback {
  private state: ReadbackState | null = null;

  constructor(private readonly file: string | null, private readonly now: () => number = Date.now) {}

  record(r: FoldCallLoginRecord): void {
    const s = this.load();
    const at = new Date(this.now()).toISOString();
    s.last[r.kind] = { ...r, at };
    const counts = (s.counts[r.kind] ??= {});
    counts[r.source] = (counts[r.source] ?? 0) + 1;
    if (r.outcome === 'ok') {
      const ok = (s.successes[r.kind] ??= {});
      ok[r.source] = (ok[r.source] ?? 0) + 1;
      if (r.accountId) delete (s.unresolved[r.kind] ??= {})[r.accountId];
    } else if (r.accountId && (r.outcome === 'rejected' || r.outcome === 'no-auth' || r.outcome === 'expired')) {
      (s.unresolved[r.kind] ??= {})[r.accountId] = at;
    }
    this.save(s);
  }

  read(): ReadbackState {
    return structuredClone(this.load());
  }

  private load(): ReadbackState {
    if (this.state) return this.state;
    let parsed: ReadbackState | null = null;
    if (this.file) {
      try { parsed = JSON.parse(readFileSync(this.file, 'utf8')) as ReadbackState; } catch { parsed = null; } // @silent-fallback-ok: no file yet, or unreadable: start a fresh window
    }
    this.state = parsed && parsed.version === 1 && typeof parsed.windowStart === 'string'
      ? { ...parsed, last: parsed.last ?? {}, counts: parsed.counts ?? {}, successes: parsed.successes ?? {}, unresolved: parsed.unresolved ?? {} }
      : { version: 1, windowStart: new Date(this.now()).toISOString(), last: {}, counts: {}, successes: {}, unresolved: {} };
    return this.state;
  }

  private save(s: ReadbackState): void {
    this.state = s;
    if (!this.file) return;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(s, null, 2));
      renameSync(tmp, this.file);
    } catch { /* @silent-fallback-ok: the readback is observability; a failed write never breaks the fold */ }
  }
}

let activeReadback: InternalCallLoginReadback | null = null;

export function configureInternalCallLoginReadback(readback: InternalCallLoginReadback | null): void {
  activeReadback = readback;
}

export function getInternalCallLoginReadback(): InternalCallLoginReadback | null {
  return activeReadback;
}

/** Called by the provider after every fold call attempt, including refusals. */
export function recordFoldCallLogin(r: FoldCallLoginRecord): void {
  try { activeReadback?.record(r); } catch { /* @silent-fallback-ok: observability only */ }
  recordFoldCallLoginEvidence(r);
}

/** The ladder's feature id for the pool-login switch (src/data/feature-ladders.json). */
export const INTERNAL_CALL_LOGIN_FEATURE_ID = 'sessions.internalCallLogin';

/**
 * One shared-evidence row per resolver-managed fold call, so the maturation ladder can read what the
 * switch did: `fired` when a named or pool login served the call, `held` when it refused before any
 * child, `error` when the login it chose failed. A key or inherited login is today's path and leaves
 * no row, so the switch's own record is never padded by calls it did not decide.
 */
export function recordFoldCallLoginEvidence(r: FoldCallLoginRecord): void {
  try {
    const context = { callKind: r.kind, source: r.source, outcome: r.outcome, skippedReason: r.skippedReason, refusedReason: r.refusedReason };
    if (r.source === 'none' && r.refusedReason) featureEvidence.record(INTERNAL_CALL_LOGIN_FEATURE_ID, { kind: 'held', reason: `refused: ${r.refusedReason}`, context });
    else if (r.source === 'named' || r.source === 'pool') {
      if (r.outcome === 'ok') featureEvidence.record(INTERNAL_CALL_LOGIN_FEATURE_ID, { kind: 'fired', reason: `${r.source} login served the ${r.kind} call`, context });
      else featureEvidence.record(INTERNAL_CALL_LOGIN_FEATURE_ID, { kind: 'error', reason: `${r.source} login failed: ${r.outcome ?? 'no outcome'}`, context });
    }
  } catch { /* @silent-fallback-ok: observability only */ }
}
