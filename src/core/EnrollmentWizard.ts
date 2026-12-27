/**
 * EnrollmentWizard — mobile-first login orchestration (P2.1 of the Subscription
 * & Auth Standard). Sits on top of PendingLoginStore and turns a raw framework
 * login into a phone-friendly, expiry-resilient flow.
 *
 * The job (from the spec + the pi live-test specimen):
 *   - START a login: drive the framework's login flow, capture the PUBLIC
 *     device-code / auth URL, and store it with its TTL visible. (Codex →
 *     device-code; Claude → URL+paste-back-code.)
 *   - On EXPIRY: auto-reissue a fresh code/URL WITHOUT the operator asking — the
 *     exact gap the pi live-test exposed (the first code expired before Justin
 *     got to it and re-issuing took a manual round-trip).
 *   - COMPLETE when the operator approves at the provider + the account enrols.
 *
 * The interactive part — actually driving the framework's login CLI to obtain a
 * code/URL — is INJECTED (`driveLogin`), so this orchestrator is pure +
 * hermetically testable (no spawning, no network, no real OAuth). In production
 * the driver runs the framework's device-code/login flow and scrapes the code +
 * URL + TTL; here tests pass a stub. NEVER handles a credential — only the
 * public code/URL the operator types into the provider's own page.
 */

import {
  PendingLoginStore,
  type PendingLogin,
  type LoginFlowKind,
  type LoginProvider,
} from './PendingLoginStore.js';
import {
  ensureInteractiveReady,
  type EnsureInteractiveReadyResult,
} from './ensureInteractiveReady.js';
import type { IdentityOracle } from './CredentialLocationLedger.js';
import { validateEnrolledAccountEmail } from './AccountFollowMeEmailGate.js';
import { ensureAgentOwnedMemory } from './AgentOwnedMemory.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';

/**
 * The one place this file names the Claude engine. Both Claude-only steps (the already-signed-in
 * completion and the post-completion readiness seeding) ask this, so the framework-id ratchet
 * (scripts/lint-framework-name-ratchet.mjs) sees a single literal here.
 */
function isClaudeCodeLogin(login: Pick<PendingLogin, 'framework'>): boolean {
  return login.framework === 'claude-code';
}

/** The public artifact a framework login yields (no secret). */
export interface LoginArtifact {
  verificationUrl: string;
  userCode?: string;
  ttlMs?: number;
}

/** Injected: drive the framework's login flow, return its public code/URL. */
export type LoginDriver = (req: {
  provider: LoginProvider;
  framework: PendingLogin['framework'];
  kind: LoginFlowKind;
  /** The new account's CLAUDE_CONFIG_DIR — isolates this login to its own slot
   *  so enrolling a 2nd account never clobbers the 1st. */
  configHome?: string;
  /** WS5.2 R6b — per-call scrape-timeout budget (ms). The follow-me/remote path
   *  passes a larger value (cloud→provider latency + the two-code Claude window);
   *  omitted ⇒ the driver's own default (the local-LAN budget). */
  scrapeTimeoutMs?: number;
  /** Consent boundary: only an explicit operator initiation may open a browser.
   *  Background renewal still mints a fresh URL/code, but suppresses browser launch. */
  openBrowser?: boolean;
}) => Promise<LoginArtifact>;

/**
 * WS5.2 R6b — the honest-failure surface for a DRIVE failure during `start()`.
 * Thrown (NOT swallowed) when `driveLogin` fails, so a remote/cloud enrollment
 * surfaces an operator-facing "couldn't start the login on <nickname> — retry?"
 * instead of either an opaque 500 OR a silently-stuck pending-login. The key
 * invariant it guarantees: a drive failure NEVER leaves a pending-login issued
 * with no artifact (the store is only written AFTER the drive succeeds), so the
 * caller can render this as a retry-able failure with no dangling state.
 */
export class EnrollmentDriveError extends Error {
  readonly code = 'enrollment-drive-failed' as const;
  /** A short, operator-facing message (machine nickname interpolated by the caller). */
  readonly operatorMessage: string;
  /** The underlying driver error, for logs/audit (never shown to the operator raw). */
  readonly cause?: unknown;
  constructor(opts: { operatorMessage: string; cause?: unknown }) {
    super(opts.operatorMessage);
    this.name = 'EnrollmentDriveError';
    this.operatorMessage = opts.operatorMessage;
    this.cause = opts.cause;
  }
}

export interface EnrollmentWizardConfig {
  store: PendingLoginStore;
  driveLogin: LoginDriver;
  now?: () => number;
  logger?: { log: (m: string) => void; warn: (m: string) => void };
  /**
   * Onboarding-readiness seeder run when a claude-code enrollment completes
   * (2026-06-09 incident: `claude auth login` is headless-only — it stores
   * tokens but never sets the interactive first-launch flags, so the new
   * home wedges the first interactive session pinned/swapped onto it).
   * Injectable for hermetic tests; production uses the real util.
   */
  ensureReady?: (configHome: string) => EnsureInteractiveReadyResult;
  /**
   * Agent-owned memory (operator rule 2026-09-25: logins hold tokens and quota,
   * never data). The agent home whose memory a completed claude-code login is
   * linked to. Absent ⇒ no linking at enrollment (spawns still link).
   */
  agentHome?: string;
  /**
   * WS5.2 §5.3/S7 — identity oracle used by `completeFollowMe` to read the freshly-minted
   * login's account email from its config-home slot, for validation against operator
   * expectation. Absent ⇒ the follow-me gate fails CLOSED (the account is HELD, never
   * auto-selected). The plain `complete()` path never touches it.
   */
  oracle?: IdentityOracle;
  /**
   * WS5.2 §5.3/S7 — emit a HIGH attention item when a follow-me completion is HELD
   * (surprise/mismatched/unverifiable email). Best-effort; absence does not change the
   * fail-closed verdict (the account is still NOT selected), only whether the operator
   * is paged.
   */
  emitAttention?: (item: { id: string; title: string; body: string; priority: 'high'; source: 'agent' }) => void;
  /**
   * attention-lifecycle-close-on-cause §3.3 — the email-gate row for a login is
   * over: its completion validated, or the login left the pending set. Called
   * with the login/account id; the wiring clears by the gate's id prefix.
   */
  clearAttention?: (accountId: string, resolution: string) => void;
  /**
   * Witness for a login that completed WITHOUT telling instar.
   *
   * A `url-code-paste` flow (Claude) ends by the operator pasting a code back
   * through the dashboard, which reaches a route that calls `complete()`. A
   * `device-code` flow (Codex, grok) does not: the operator approves at the
   * provider, the CLI writes its own credential and exits, and nothing informs
   * instar. Without a witness that login stays `pending` forever, its TTL
   * elapses, the reissue sweep kills the pane and mints a new code — so a
   * SUCCESSFUL sign-in is destroyed and re-asked on a loop (33 reissues over 8h,
   * observed 2026-08-16).
   *
   * Returns the epoch-ms mtime of the credential in the login's slot, or null
   * when absent/unreadable. Compared against the login's `createdAt` so a
   * credential that was ALREADY in the slot before this flow began cannot be
   * mistaken for this flow succeeding. Absent ⇒ no witness ⇒ previous behaviour.
   */
  credentialWitness?: (login: PendingLogin) => Promise<number | null> | number | null;
  /** Opaque revision of a follow-me slot's auth material. Captured before an
   * artifact is issued and compared later; unchanged/unknown fails closed. */
  authRevisionWitness?: (
    login: Pick<PendingLogin, 'framework' | 'configHome'>,
  ) => Promise<string | null> | string | null;
}

/**
 * Passed by the reissue sweep and restart recovery so a Claude follow-me login
 * whose account is already working is closed instead of being re-driven
 * forever. `accountIsHealthy` must answer from local state only (no network):
 * true only when this machine's pool holds the login's account ACTIVE, as the
 * login's expected email, with no identity drift.
 */
export interface AlreadySignedInDeps {
  accountIsHealthy: (login: PendingLogin) => boolean;
}

export interface StartEnrollmentInput {
  id: string;
  label: string;
  provider: LoginProvider;
  framework: PendingLogin['framework'];
  /** device-code (Codex) or url-code-paste (Claude). Defaults per provider. */
  kind?: LoginFlowKind;
  /** The new account's CLAUDE_CONFIG_DIR — isolates the login to its own slot. */
  configHome?: string;
  /** WS5.2 §5.3/S7 — the operator-expected account email (follow-me path only). Carried
   *  onto the pending login so `completeFollowMe` can validate the minted account. */
  expectedEmail?: string;
  /**
   * WS5.2 R6b — this is a remote/cloud (follow-me) enrollment, not a local-LAN one.
   * When set: (a) the per-provider flow-kind selection prefers the device-code
   *   single-code flow where the provider supports it (Phase-C default — sidesteps
   *   the two-code Claude problem entirely), and (b) `remoteScrapeTimeoutMs` (if
   *   provided) is threaded to the driver as a larger scrape budget. Defaulted-off,
   *   so normal local enrollment is byte-for-byte unchanged.
   */
  remote?: boolean;
  /** Automation owns the browser when false; defaults true for operator enrollment. A `remote`
   *  start never opens one, whatever is given here. */
  openBrowser?: boolean;
  /** WS5.2 R6b — larger scrape-timeout budget (ms) used only when `remote` is true.
   *  Omitted ⇒ the driver's own default (the local-LAN budget). */
  remoteScrapeTimeoutMs?: number;
}

export class EnrollmentWizard {
  private readonly store: PendingLoginStore;
  private readonly driveLogin: LoginDriver;
  private readonly logger: { log: (m: string) => void; warn: (m: string) => void };
  private readonly ensureReady: (configHome: string) => EnsureInteractiveReadyResult;
  private readonly agentHome?: string;
  private readonly oracle?: IdentityOracle;
  private readonly emitAttention?: (item: { id: string; title: string; body: string; priority: 'high'; source: 'agent' }) => void;
  private readonly clearAttention?: (accountId: string, resolution: string) => void;
  private readonly credentialWitness?: (login: PendingLogin) => Promise<number | null> | number | null;
  private readonly authRevisionWitness?: EnrollmentWizardConfig['authRevisionWitness'];
  private readonly completionSweepInFlight = new Set<string>();

  constructor(cfg: EnrollmentWizardConfig) {
    this.store = cfg.store;
    this.driveLogin = cfg.driveLogin;
    this.logger = cfg.logger ?? { log: () => {}, warn: () => {} };
    this.ensureReady = cfg.ensureReady ?? ensureInteractiveReady;
    this.agentHome = cfg.agentHome;
    this.oracle = cfg.oracle;
    this.emitAttention = cfg.emitAttention;
    this.clearAttention = cfg.clearAttention;
    this.credentialWitness = cfg.credentialWitness;
    this.authRevisionWitness = cfg.authRevisionWitness;
  }

  /** Default flow kind per provider: Codex/OpenAI and xAI/grok = device-code
   *  (their endorsed single-code flows); everyone else = url-code-paste (the
   *  phone-friendly Claude path).
   *
   *  Round-12 (lessons, grok-build spec §3.3): `xai` fell into the else-branch,
   *  so an operator enrolling grok without hand-passing `kind` got a
   *  verification URL with NO device code on the phone surface — unusable for
   *  `grok login --device-auth`, whose whole point is the code. The branch had
   *  wired the login COMMAND and stopped there; §3.1.1's claim that the wizard
   *  carries "the correct binary + phone-approvable flow" was half true. */
  static defaultKind(provider: LoginProvider): LoginFlowKind {
    return provider === 'openai' || provider === 'xai' ? 'device-code' : 'url-code-paste';
  }

  /**
   * WS5.2 R6b — flow kind for a REMOTE/cloud (follow-me) enrollment. Prefers the
   * device-code single-code flow wherever the provider supports it (the Phase-C
   * default per R6b), because a single code sidesteps the two-code Claude window
   * entirely on a headless VM. Providers that have a device-code endpoint
   * (OpenAI/Codex) get `device-code`; a provider with no single-code flow
   * (Anthropic/Claude → url-code-paste) keeps its two-code flow, and the caller
   * MUST give it the larger scrape budget so the full two-code interaction fits
   * inside one poll window (the URL appears late on cloud→provider latency). This
   * is a SUPERSET of defaultKind — anything device-code-capable locally is also
   * device-code-capable remotely. */
  static remoteKind(provider: LoginProvider): LoginFlowKind {
    return provider === 'openai' || provider === 'xai'
      ? 'device-code'
      : EnrollmentWizard.defaultKind(provider);
  }

  /**
   * Start an enrollment: drive the login, capture the public code/URL, store it
   * as a pending login (TTL visible). Returns the stored PendingLogin — the
   * surface the operator's phone shows.
   */
  async start(input: StartEnrollmentInput): Promise<PendingLogin> {
    // WS5.2 R6b — a remote/cloud (follow-me) enrollment prefers the device-code
    // single-code flow where the provider supports it; an explicit `kind` always
    // wins. Local enrollment is unchanged (uses defaultKind).
    const kind =
      input.kind ??
      (input.remote ? EnrollmentWizard.remoteKind(input.provider) : EnrollmentWizard.defaultKind(input.provider));
    // WS5.2 R6b — the honest-failure surface. The store is written ONLY AFTER the
    // drive succeeds, so a drive throw leaves NO pending-login behind; we re-raise
    // it as a typed EnrollmentDriveError the caller renders as "couldn't start the
    // login on <nickname> — retry?", never an opaque 500 / silently-stuck pending.
    let authRevisionBaseline: string | null | undefined;
    if (input.expectedEmail && this.authRevisionWitness) {
      try {
        authRevisionBaseline = await this.authRevisionWitness(input);
      } catch {
        // @silent-fallback-ok: without a baseline the automatic completion
        // sweep stays off; explicit paste-back remains available.
        authRevisionBaseline = undefined;
      }
    }
    let artifact: LoginArtifact;
    try {
      artifact = await this.driveLogin({
        provider: input.provider,
        framework: input.framework,
        kind,
        configHome: input.configHome,
        // A follow-me sign-in belongs to a person somewhere else: they get the link. A window
        // on this machine would only stay open with nobody in front of it.
        openBrowser: input.openBrowser !== false && !input.remote,
        // Threaded only for remote drives; omitted ⇒ the driver's local-LAN default.
        ...(input.remote && typeof input.remoteScrapeTimeoutMs === 'number'
          ? { scrapeTimeoutMs: input.remoteScrapeTimeoutMs }
          : {}),
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      this.logger.warn(`[EnrollmentWizard] start drive failed for ${input.label} (${input.provider}): ${detail}`);
      throw new EnrollmentDriveError({
        operatorMessage: 'the provider login didn’t start in time — retry?',
        cause: err,
      });
    }
    const login = this.store.issue({
      id: input.id,
      label: input.label,
      provider: input.provider,
      framework: input.framework,
      kind,
      configHome: input.configHome,
      verificationUrl: artifact.verificationUrl,
      userCode: artifact.userCode,
      expectedEmail: input.expectedEmail,
      ...(authRevisionBaseline !== undefined ? { authRevisionBaseline } : {}),
      ttlMs: artifact.ttlMs,
    });
    this.logger.log(`[EnrollmentWizard] started ${kind} login for ${input.label} (${input.provider})`);
    return login;
  }

  /**
   * Auto-reissue every EXPIRED pending login without the operator asking — the
   * pi-live-test gap. For each expired login, re-drive the framework flow and
   * refresh the stored code/URL + TTL. Returns the reissued logins. Driver
   * failures are skipped (logged, left expired) so one bad re-drive doesn't
   * abort the sweep.
   *
   * `alreadySignedIn` (optional): see {@link AlreadySignedInDeps}. When given,
   * a follow-me login whose slot already answers a live identity read as the
   * expected account is completed instead of re-driven.
   */
  async reissueExpired(alreadySignedIn?: AlreadySignedInDeps): Promise<PendingLogin[]> {
    return this.reissueLogins(this.store.expired(), 'expired', alreadySignedIn);
  }

  /**
   * A server restart kills every framework login pane even though the durable
   * pending-login record survives. Re-drive every non-terminal record once at
   * boot so the durable flow regains a live backing process and fresh public
   * URL/code before the dashboard can submit to it.
   */
  async recoverAfterRestart(alreadySignedIn?: AlreadySignedInDeps): Promise<PendingLogin[]> {
    const incomplete = this.store.list().filter((login) =>
      login.status === 'pending' || login.status === 'expired');
    return this.reissueLogins(incomplete, 'restart', alreadySignedIn);
  }

  /** Refresh one known incomplete flow after its backing pane is found dead. */
  async refresh(id: string): Promise<PendingLogin | null> {
    const login = this.store.get(id);
    if (!login || (login.status !== 'pending' && login.status !== 'expired')) return null;
    const refreshed = await this.reissueLogins([login], 'dead-pane');
    return refreshed[0] ?? null;
  }

  private async reissueLogins(
    logins: PendingLogin[],
    reason: 'expired' | 'restart' | 'dead-pane',
    alreadySignedIn?: AlreadySignedInDeps,
  ): Promise<PendingLogin[]> {
    const reissued: PendingLogin[] = [];
    for (const login of logins) {
      try {
        // A follow-me sign-in whose slot ALREADY works as the expected account
        // needs no new code. Without this check the login is re-driven on every
        // expiry forever (Mama PC, 2026-11-13: 1113 reissues over 11 days for an
        // account that was active and reading quota the whole time).
        if (alreadySignedIn && await this.completeIfAlreadySignedIn(login, alreadySignedIn, reason)) {
          continue;
        }
        // A device-code login can succeed without telling instar, and every
        // re-drive KILLS the pane it would have succeeded in. Ask the witness
        // BEFORE destroying anything: an already-succeeded flow is completed,
        // never re-asked.
        if (await this.completedWithoutTelling(login)) {
          const completed = this.complete(login.id);
          if (completed) {
            this.logger.log(
              `[EnrollmentWizard] ${login.id} already signed in — completing instead of ${reason} refresh`,
            );
            continue;
          }
        }
        let authRevisionBaseline: string | null | undefined;
        if (login.expectedEmail && this.authRevisionWitness) {
          try { authRevisionBaseline = await this.authRevisionWitness(login); }
          catch { authRevisionBaseline = undefined; }
        }
        const fresh = await this.driveLogin({
          provider: login.provider,
          framework: login.framework,
          kind: login.kind,
          configHome: login.configHome,
          // Renewal is maintenance, not fresh operator consent. The new URL/code
          // is stored and rendered; never pop a browser on a timer tick.
          openBrowser: false,
        });
        const updated = this.store.reissue(login.id, {
          verificationUrl: fresh.verificationUrl,
          userCode: fresh.userCode,
          ttlMs: fresh.ttlMs,
          ...(authRevisionBaseline !== undefined ? { authRevisionBaseline } : {}),
        });
        if (updated) {
          reissued.push(updated);
          this.logger.log(`[EnrollmentWizard] refreshed ${reason} login ${login.id} (reissue #${updated.reissueCount})`);
        }
      } catch (err) {
        // @silent-fallback-ok: one re-drive failing must not abort the sweep;
        // the login stays expired and is retried next sweep.
        this.logger.warn(`[EnrollmentWizard] ${reason} refresh of ${login.id} failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return reissued;
  }

  /**
   * Before a follow-me login is re-driven, ask whether it is still needed.
   * Returns true only when the login was completed here; every other case
   * returns false and the caller re-drives exactly as before.
   *
   * Scope: Claude (`claude-code`) logins only. A Codex slot's identity is read
   * from the id_token on disk, which still names the account after its refresh
   * token died, so it is not proof that the sign-in works; Codex keeps its own
   * device-code witness (`completedWithoutTelling`).
   *
   * Two proofs, both required:
   *  1. The caller's pool already holds this account ACTIVE as the expected
   *     email with no identity drift (`deps.accountIsHealthy`, no network).
   *     A signed-out, rate-limited or drifted account is never probed and
   *     keeps its re-drive, so a real repair is never cut short.
   *  2. The slot answers a live identity read (`oracle.resolveSlotTenant`, the
   *     read `completeLanded` accepts as `live-identity` proof) as exactly the
   *     expected email (trimmed, case-insensitive).
   *
   * On success only the stale LOGIN is closed. The pool is not written: the
   * account is already active, so no status moves and no ledger/bench side
   * effects run.
   *
   * Call sites: the expiry sweep and the restart recovery, where the old code
   * has expired or its pane died with the server, so nobody can still paste
   * into it. `refresh()` (the repair runtime's dead-pane path) does not use it.
   */
  private async completeIfAlreadySignedIn(
    login: PendingLogin,
    deps: AlreadySignedInDeps,
    reason: 'expired' | 'restart' | 'dead-pane',
  ): Promise<boolean> {
    if (!isClaudeCodeLogin(login)) return false;
    if (!login.expectedEmail || !login.configHome || !this.oracle) return false;
    if (this.completionSweepInFlight.has(login.id)) return false;
    let healthy = false;
    try { healthy = deps.accountIsHealthy(login) === true; } catch { healthy = false; /* @silent-fallback-ok: an unreadable health check counts as not signed in, so the login is re-driven as before */ }
    if (!healthy) return false;
    this.completionSweepInFlight.add(login.id);
    try {
      const email = await this.probeSlotEmail(login);
      const expected = login.expectedEmail.trim().toLowerCase();
      if (!email || email.trim().toLowerCase() !== expected) return false;
      // No await between this re-read and the completion: a login that changed
      // while the probe ran (completed, cancelled, reissued), or an account that
      // stopped being healthy meanwhile, is left as it is.
      const current = this.store.get(login.id);
      if (!current || current.version !== login.version
        || (current.status !== 'pending' && current.status !== 'expired')) return false;
      if (deps.accountIsHealthy(current) !== true) return false;
      const completed = this.complete(login.id);
      if (!completed || completed.status !== 'completed') return false;
      this.logger.log(
        `[EnrollmentWizard] ${login.id} already signed in as the expected account — closing the stale ${reason} login instead of re-driving it`,
      );
      return true;
    } catch (err) {
      // @silent-fallback-ok: a failed check re-drives as before.
      this.logger.warn(`[EnrollmentWizard] already-signed-in check for ${login.id} failed: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    } finally {
      this.completionSweepInFlight.delete(login.id);
    }
  }

  /**
   * Did this login already succeed without instar being told?
   *
   * Only `device-code` flows can: a `url-code-paste` flow completes through the
   * dashboard route that calls `complete()`, and its slot's credential is
   * rewritten by ordinary token refresh, so witnessing it would risk marking a
   * live re-enrolment "done" on an mtime bump that was never this flow.
   *
   * EVERY uncertainty answers false — no witness, unreadable slot, absent
   * credential, unparseable timestamp, or a probe that throws. False is the
   * previous behaviour (re-drive), so the witness can only ever PREVENT a
   * destructive re-ask, never cause one, and can never strand an operator on a
   * dead code by wrongly declaring success.
   */
  private async completedWithoutTelling(login: PendingLogin): Promise<boolean> {
    if (!this.credentialWitness) return false;
    if (login.kind !== 'device-code') return false;
    try {
      const credentialMs = await this.credentialWitness(login);
      if (typeof credentialMs !== 'number' || !Number.isFinite(credentialMs)) return false;
      const startedMs = Date.parse(login.createdAt);
      if (!Number.isFinite(startedMs)) return false;
      // A credential older than the flow was already there — a prior account in
      // the slot, not this sign-in.
      return credentialMs >= startedMs;
    } catch {
      // @silent-fallback-ok: an unreadable slot is not evidence of success.
      return false;
    }
  }

  /**
   * Mark a login completed once the operator approved + the account enrolled.
   * For a claude-code enrollment with a per-account config home, also seed the
   * interactive onboarding flags — the login itself was headless, so without
   * this the freshly-enrolled home wedges the first interactive session that
   * pins/swaps onto it (2026-06-09 incident). Fail-safe: a seeding failure is
   * logged, never blocks completion (the launch paths re-ensure defensively).
   */
  complete(id: string): PendingLogin | null {
    const login = this.store.complete(id);
    this.ensureCompletedLoginReady(login);
    // §3.3 — the login left the pending set: any email-gate row about it is over.
    if (login) { try { this.clearAttention?.(login.id, 'cleared: the login completed and left the pending set'); } catch { /* observability only */ } }
    return login;
  }

  private ensureCompletedLoginReady(login: PendingLogin | null): void {
    if (login && isClaudeCodeLogin(login) && login.configHome) {
      const ready = this.ensureReady(login.configHome);
      if (ready.patched) {
        this.logger.log(`[EnrollmentWizard] made ${login.configHome} interactive-ready (${ready.reason})`);
      } else if (ready.reason !== 'already interactive-ready') {
        this.logger.warn(`[EnrollmentWizard] could not verify ${login.configHome} interactive-ready — ${ready.reason}`);
      }
      if (this.agentHome) {
        try {
          const linked = ensureAgentOwnedMemory({ agentHome: this.agentHome, configHome: login.configHome });
          if (linked.action === 'linked' || linked.action === 'migrated') {
            this.logger.log(`[EnrollmentWizard] agent-owned memory: ${linked.action} ${linked.linkPath}`);
          }
        } catch (err) {
          this.logger.warn(`[EnrollmentWizard] could not link agent-owned memory into ${login.configHome} — ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }
  }

  /**
   * WS5.2 §5.3 step 3 / S7 — the FOLLOW-ME completion path. Completes the pending login
   * (reusing the sync `complete()` so claude-code interactive-readiness still runs), then
   * validates the freshly-minted account's email against the operator's expectation BEFORE
   * the account is allowed to become selectable. Only a verified match returns 'validated'
   * (the caller — the route — then adds it to the SubscriptionPool); everything else FAILS
   * CLOSED to 'held' (a HIGH attention item is emitted, the account is NOT added to the pool).
   *
   * Fail-closed by construction: a missing oracle, an unreadable/missing config-home, an
   * unavailable identity probe, or a missing operator-expected email all resolve to 'held'
   * — an account is NEVER auto-selected unless its email provably matches what the operator
   * approved (this is the FOLLOW-ME path, so the email gate ALWAYS runs).
   */
  async completeFollowMe(
    id: string,
    targetMachineNickname: string,
  ): Promise<
    | { outcome: 'validated'; login: PendingLogin; email: string }
    // `expected`/`got` are the gate verdict's account emails (operator-approved vs the
    // account the sign-in ACTUALLY authenticated as) — surfaced so the dashboard can name
    // BOTH accounts in plain language instead of a bare reason code (wrong-account hazard,
    // topic 29836 case study D3). Never secrets: both are operator-visible account emails.
    | { outcome: 'held'; login: PendingLogin; reason: string; expected: string | null; got: string | null }
    | { outcome: 'not-found' }
  > {
    const login = this.complete(id);
    if (!login) return { outcome: 'not-found' };

    return this.validateFollowMeIdentity(login, targetMachineNickname);
  }

  private async validateFollowMeIdentity(
    login: PendingLogin,
    targetMachineNickname: string,
    probedEmail?: string | null,
  ): Promise<
    | { outcome: 'validated'; login: PendingLogin; email: string }
    | { outcome: 'held'; login: PendingLogin; reason: string; expected: string | null; got: string | null }
  > {

    // Read the email the COMPLETED login actually authenticated as. No oracle / no config-home
    // / a probe failure are all treated as "unavailable" → the gate fails closed below.
    let completedEmail: string | null = probedEmail ?? null;
    if (!completedEmail && this.oracle) {
      let probe;
      try {
        probe = await this.oracle.resolveSlotTenant(login.configHome ?? '');
      } catch (err) {
        probe = { unavailable: true, reason: `oracle threw: ${err instanceof Error ? err.message : String(err)}` };
      }
      completedEmail = 'email' in probe && probe.email ? probe.email : null;
    }

    // The follow-me gate ALWAYS runs (this IS the follow-me path); a missing expectedEmail
    // is caller misuse and the gate fails it closed with reason 'missing-expected-email'.
    const verdict = validateEnrolledAccountEmail({
      completedEmail,
      expectedEmail: login.expectedEmail,
      accountId: login.id,
      targetMachineNickname,
    });

    if (verdict.selectable) {
      this.logger.log(`[EnrollmentWizard] follow-me completion ${login.id} validated as ${verdict.email}`);
      try { this.clearAttention?.(login.id, 'cleared: the enrollment validated against the expected account email'); } catch { /* observability only */ }
      return { outcome: 'validated', login, email: verdict.email };
    }

    this.emitAttention?.(verdict.attentionItem);
    this.logger.warn(`[EnrollmentWizard] follow-me completion ${login.id} HELD (${verdict.reason}) — account NOT selected`);
    return { outcome: 'held', login, reason: verdict.reason, expected: verdict.expected, got: verdict.got };
  }

  /** The phone surface: still-valid logins awaiting approval. */
  pending(): PendingLogin[] {
    return this.store.active();
  }

  /**
   * D5 (topic 29836) — the already-authorized short-circuit. A follow-me sign-in can
   * complete WITHOUT ever showing a paste-back code: the provider short-circuits an
   * already-authorized browser session ("You're all set up… you can close this window"),
   * so nothing calls submit-code and the pending login would sit at "signing in" until
   * TTL expiry even though the credential already landed in its config-home slot. This
   * sweep detects the landed credential and drives the SAME identity-verified completion
   * path (`completeFollowMe` — the S7 email gate ALWAYS runs; a mismatch/unverifiable
   * account is HELD, never auto-enrolled). Follow-me logins only (expectedEmail set):
   * a plain enrollment's completion stays the explicit /enroll/:id/complete call.
   */
  async sweepFollowMeCompletions(deps: {
    /** Called on a VALIDATED completion so the caller adds the account to its pool. */
    onValidated: (login: PendingLogin, email: string) => void;
    targetMachineNickname?: string;
  }): Promise<Array<{ id: string; outcome: 'validated' | 'held' }>> {
    const results: Array<{ id: string; outcome: 'validated' | 'held' }> = [];
    for (const login of this.store.active()) {
      if (!login.expectedEmail || !login.configHome) continue;
      const r = await this.completeLanded(login.id, { ...deps, proof: 'auth-revision' });
      if (r.outcome === 'validated' || r.outcome === 'held') results.push({ id: login.id, outcome: r.outcome });
    }
    return results;
  }

  /**
   * Drive ONE follow-me login to completion if its sign-in has provably landed.
   * Shared by the background sweep and the post-submit completion watcher
   * (FollowMeCompletionWatcher), so both use the same identity-verified path.
   *
   * proof:
   *  - 'auth-revision': the slot's opaque auth revision changed from the baseline
   *    captured before this artifact was issued (the sweep's safe default).
   *  - 'live-identity': the slot's credential answers a LIVE identity probe with an
   *    email. Used only after the operator submitted a code AND the login window
   *    has exited — on hosts where no auth revision is readable this is the only
   *    proof available, and a dead pre-login token cannot answer the probe.
   *
   * An unprovable landing answers 'not-landed' WITHOUT emitting any attention item.
   */
  async completeLanded(
    id: string,
    deps: {
      onValidated: (login: PendingLogin, email: string) => void;
      targetMachineNickname?: string;
      proof: 'auth-revision' | 'live-identity';
    },
  ): Promise<
    | { outcome: 'validated'; login: PendingLogin; email: string }
    | { outcome: 'held'; login: PendingLogin; reason: string; expected: string | null; got: string | null }
    | { outcome: 'not-landed' }
    | { outcome: 'busy' }
    | { outcome: 'finalize-failed'; error: string }
    | { outcome: 'not-pending'; status: PendingLogin['status'] | null }
  > {
    const login = this.store.active().find((l) => l.id === id);
    if (!login) return { outcome: 'not-pending', status: this.store.get(id)?.status ?? null };
    if (!login.expectedEmail || !login.configHome) return { outcome: 'not-landed' };
    if (this.completionSweepInFlight.has(login.id)) return { outcome: 'busy' };
    this.completionSweepInFlight.add(login.id);
    try {
      let probedEmail: string | null | undefined;
      if (deps.proof === 'auth-revision') {
        // Presence is not completion. Re-auth commonly starts in a slot that
        // already contains settings and old auth material. Require the opaque auth
        // revision to CHANGE from the baseline captured before this exact artifact.
        if (!await this.authRevisionChanged(login)) return { outcome: 'not-landed' };
      } else {
        probedEmail = await this.probeSlotEmail(login);
        if (!probedEmail) return { outcome: 'not-landed' };
      }
      const result = await this.validateFollowMeIdentity(login, deps.targetMachineNickname ?? 'this machine', probedEmail);
      if (result.outcome === 'validated') {
        try {
          const completed = this.store.completeIfVersion(login.id, login.version, () => {
            deps.onValidated(result.login, result.email);
          });
          if (!completed) return { outcome: 'not-pending', status: this.store.get(id)?.status ?? null };
          this.ensureCompletedLoginReady(completed);
          return { outcome: 'validated', login: completed, email: result.email };
        } catch (err) {
          // The store invokes this callback before its terminal CAS write. A
          // failed pool finalization therefore leaves the login durably pending
          // and eligible for the next bounded sweep.
          const error = err instanceof Error ? err.message : String(err);
          this.logger.warn(`[EnrollmentWizard] completion pool-add failed for ${login.id}: ${error}`);
          DegradationReporter.getInstance().report({
            feature: 'EnrollmentWizard.completeLanded',
            primary: 'Add the validated sign-in back to the subscription pool',
            fallback: 'Login left pending; the next sweep or watch retries',
            reason: `Why: ${error}`,
            impact: `Account ${login.id} stays signed out in the pool until a retry succeeds`,
          });
          return { outcome: 'finalize-failed', error };
        }
      }
      const completed = this.store.completeIfVersion(login.id, login.version, () => {});
      if (!completed) return { outcome: 'not-pending', status: this.store.get(id)?.status ?? null };
      this.ensureCompletedLoginReady(completed);
      return { ...result, login: completed };
    } finally {
      this.completionSweepInFlight.delete(login.id);
    }
  }

  private async probeSlotEmail(login: PendingLogin): Promise<string | null> {
    if (!this.oracle) return null;
    try {
      const probe = await this.oracle.resolveSlotTenant(login.configHome ?? '');
      return 'email' in probe && probe.email ? probe.email : null;
    } catch {
      // @silent-fallback-ok: an unreadable slot is not completion proof.
      return null;
    }
  }

  private async authRevisionChanged(login: PendingLogin): Promise<boolean> {
    if (!this.authRevisionWitness || typeof login.authRevisionBaseline !== 'string' || login.authRevisionBaseline.length === 0) return false;
    try {
      const current = await this.authRevisionWitness(login);
      return typeof current === 'string' && current.length > 0 && current !== login.authRevisionBaseline;
    } catch {
      // @silent-fallback-ok: an unreadable auth slot is not completion proof.
      return false;
    }
  }

  /** Look up a single login by id INCLUDING terminal/expired records (unlike
   *  pending(), which returns only live-pending). The operator-cancel route uses
   *  this so an expired login is still found — and its pane torn down — not 404'd. */
  getById(id: string): PendingLogin | null {
    return this.store.get(id);
  }

  /** Operator-cancel: abandon a pending/expired login. Delegates to the store's
   *  terminal-guarded transition, so a login that COMPLETED a moment earlier is
   *  never clobbered back to abandoned. */
  abandon(id: string): PendingLogin | null {
    return this.store.abandon(id);
  }
}
