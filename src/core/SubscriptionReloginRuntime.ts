import { createHash } from 'node:crypto';
import type { SubscriptionPool, SubscriptionAccount } from './SubscriptionPool.js';
import type { SubscriptionLoginLedger, SubscriptionLoginEpisode } from './SubscriptionLoginLedger.js';
import type { EnrollmentWizard } from './EnrollmentWizard.js';
import type { QuotaPoller } from './QuotaPoller.js';
import type { IdentityOracle } from './CredentialLocationLedger.js';
import type { PlaywrightProfileRegistry, PlaywrightAccount, PlaywrightProfileDetail } from './PlaywrightProfileRegistry.js';
import type { PendingLogin } from './PendingLoginStore.js';
import { evaluateSubscriptionReloginAdmission, isReloginSupportedPath, type PasskeyCellAdmissionState,
  type SubscriptionReloginRefusal } from './SubscriptionReloginPolicy.js';
import { SubscriptionReloginStore, type SubscriptionReloginEpisode } from './SubscriptionReloginStore.js';
import { SubscriptionReloginOrchestrator } from './SubscriptionReloginOrchestrator.js';
import { SubscriptionReloginService } from './SubscriptionReloginService.js';
import { handOverRepair, type RepairHandover } from './SubscriptionReloginApprovalReminder.js';
import { AnthropicReloginBrowserDriver, type ReloginBrowserAction, type AgentNavigationInput,
  type ReloginBrowserPort, type ReloginBrowserSnapshot } from './AnthropicReloginBrowserDriver.js';
import { PlaywrightSeatLease } from './PlaywrightSeatLease.js';
import { resolveDevAgentGate } from './devAgentGate.js';
import { CLAUDE_CODE_FRAMEWORK } from './frameworkFacts.js';
import { validClaudePasteBackCode, type ClaudePasteBackController } from './ClaudePasteBackController.js';
import { SubscriptionReloginHelper, type ReloginHelperBrowserDriver, type ReloginHelperSeat } from './SubscriptionReloginHelper.js';
import { isWslHost } from './wslPlatform.js';
import type { CliLoginVerdict } from './CliLoginStatus.js';
import type { ReloginLastResortStatus } from './ReloginLastResortProvider.js';

/**
 * The last-resort model port (spec relogin-last-resort-model): a lightweight model over an
 * operator-placed API key that answers the repair's own model calls when the shared provider
 * cannot. The runtime only asks whether it is available and brackets each drive for its caps;
 * the evaluate itself is wired into `supervise` / `navigate` by the caller.
 */
export interface ReloginLastResortPort {
  available(): boolean;
  beginDrive(episodeId: string): void;
  endDrive(episodeId: string): void;
  status(): ReloginLastResortStatus;
}

export interface SubscriptionReloginRuntimeDeps {
  ownTokenAnswerAt?: (accountId: string) => number | null;
  ownTokenRefusalAt?: (accountId: string) => number | null;
  cachedLoginVerdict?: (id: string) => import('./FreshProbeScheduler.js').CachedVerdict | null;
  placementExcluded?: (accountId: string) => boolean;
  repairHold?: (accountId: string) => 'hands-off' | 'exclusions-unreadable' | undefined;
  handover?: RepairHandover;
  stateDir: string; projectDir: string; machineId: string;
  mode: 'observe' | 'approval' | 'unattended';
  pool: SubscriptionPool; ledger: SubscriptionLoginLedger; enrollment: EnrollmentWizard;
  profiles: PlaywrightProfileRegistry; quotaPoller: QuotaPoller; identityOracle: IdentityOracle;
  pasteBack: ClaudePasteBackController;
  createBrowser: (userDataDir: string) => ReloginBrowserPort;
  resolveSecret: (name: string) => Promise<string | null>;
  /** Take one single-use Google backup code out of a vault entry (see AnthropicReloginBrowserDriverDeps). */
  takeBackupCode?: (name: string) => Promise<string | null>;
  supervise: (input: { snapshot: ReloginBrowserSnapshot; allowedActions: ReloginBrowserAction[] }) => Promise<ReloginBrowserAction>;
  /**
   * Agent navigation (spec agent-driven-relogin): `agent` lets a model choose each sign-in step
   * from the page's floor-filtered controls. Resolved by the caller (dev-agent gate); default `closed`.
   */
  navigation?: 'closed' | 'agent' | 'agent-session';
  /**
   * The agent-session helper's ports (spec skill-driven-signin-repair). Required when
   * `navigation` is `agent-session`; ignored otherwise.
   */
  helperSession?: {
    spawn: (input: { name: string; prompt: string; seat: ReloginHelperSeat; maxDurationMinutes: number }) => Promise<string>;
    isAlive: (tmuxSession: string) => boolean;
    kill: (tmuxSession: string) => void;
    listHelpers: () => Array<{ name: string; tmuxSession: string }>;
    hasCapacity: () => boolean;
    serverPort: number;
    browserDriver?: ReloginHelperBrowserDriver;
    /** `codex login status` for a config home, proven able to fail (CliLoginStatus). */
    codexLoginStatus?: (codexHome: string) => Promise<CliLoginVerdict>;
    /** Test seams for the helper's timers. */
    timing?: { pollMs?: number; leaseRenewMs?: number; capMs?: number; exitSettleMs?: number; startGraceMs?: number };
  };
  /** The agent's chooser; required for `navigation: 'agent'` to take effect. */
  navigate?: (input: AgentNavigationInput) => Promise<string>;
  /**
   * The last-resort model (spec relogin-last-resort-model). With it available, an agent-session
   * repair that finds NO other healthy account on this machine (`no-healthy-seat`) drives the
   * server-side browser path with agent navigation instead of waiting on the operator; `navigate`
   * is required for that. Absent or unavailable ⇒ the no-healthy-seat hand-off exactly as before.
   */
  lastResort?: ReloginLastResortPort;
  onSuggested?: (episode: SubscriptionReloginEpisode, deliveryKey: string) => Promise<void> | void;
  onTerminal?: (episode: SubscriptionReloginEpisode, deliveryKey: string) => Promise<void> | void;
  onOperatorOnly?: (episode: SubscriptionReloginEpisode, deliveryKey: string) => Promise<void> | void;
  onPhoneTap?: (episode: SubscriptionReloginEpisode, deliveryKey: string) => Promise<void> | void;
  /** A failed/refused repair's cell is verified signed in again: close that condition's attention row. */
  onConditionCleared?: (episode: SubscriptionReloginEpisode) => Promise<void> | void;
  /**
   * False when the live Codex app-server read is turned off (`subscriptionPool.codexLiveQuota:
   * false`). Then no Codex repair can ever prove authenticated use (the rollout file is not proof),
   * so Codex episodes are refused at admission with a named reason instead of burning attempts.
   */
  /**
   * codex-device-limit-tripwire §4: true while the account is suspected or benched for a device
   * limit on this machine (switch-aware). Defers slow retries; never mutates an episode.
   */
  deviceLimitHold?: (accountId: string) => boolean;
  /** codex-device-limit-tripwire §2 C: judge an `unknown` OpenAI sign-in page (true ⇒ device limit). */
  judgeDeviceLimitPage?: (accountId: string, text: string) => Promise<boolean>;
  /** codex-device-limit-tripwire §4: a repair ended at a (suspected) device-limit page. */
  onDeviceLimitStopped?: (accountId: string) => void;
  codexLiveReadAvailable?: boolean;
  /** Host seat lease override (tests); defaults to the host-wide Playwright seat lease. */
  seatLease?: PlaywrightSeatLease;
  allowedScopes?: string[]; tickMs?: number; maxAttempts?: number; retryBaseMs?: number;
  /**
   * Slow automatic retry of failed repairs while the incident stays open (spec
   * relogin-unattended-agent-session-and-slow-retry). Absent ⇒ on, 6 h then 24 h, at most 3.
   */
  slowRetry?: { enabled?: boolean; delaysMs?: number[]; maxRetries?: number; quietHours?: { startHour: number; endHour: number } | null };
  unattendedPolicy?: {
    identities?: string[];
    minimumSuccessfulRepairs?: number;
    minimumEvidenceDays?: number;
  };
  /**
   * The (account × machine) passkey cell's state for a `google-passkey` account (spec
   * agent-held-google-passkey §3.4). NOT wired on this build: absent ⇒ every cell reads
   * `unknown` ⇒ the policy refuses `passkey-cell-state-unknown`, so no passkey repair is ever
   * admitted until the store + health layer that computes it lands.
   */
  passkeyCellState?: (input: { accountId: string; machineId: string; entryKey: string }) => PasskeyCellAdmissionState;
  now?: () => number;
}

/**
 * Who chooses each sign-in step (spec agent-driven-relogin). An explicit
 * `assistedRelogin.navigation` wins; omitted ⇒ the development-agent gate
 * (agent on a development agent, closed on the fleet).
 */
export function resolveReloginNavigation(
  navigation: 'agent' | 'closed' | 'agent-session' | undefined,
  config: { developmentAgent?: boolean } | undefined,
  platform: NodeJS.Platform = process.platform,
  wsl: boolean = isWslHost(platform),
): 'agent' | 'closed' | 'agent-session' {
  // Skill-driven sign-in repair (spec skill-driven-signin-repair): `agent-session` is honored on
  // macOS, and on WSL when set explicitly (spec windows-signin-repair); omitted ⇒ `agent-session`
  // on a macOS development agent. Everywhere else the value resolves to the existing driver
  // exactly as before.
  if (wsl && navigation === 'agent-session') return 'agent-session';
  if (platform === 'darwin') {
    if (navigation === 'agent-session') return 'agent-session';
    if (navigation === undefined && resolveDevAgentGate(undefined, config)) return 'agent-session';
  }
  const legacy = navigation === 'agent-session' ? undefined : navigation;
  return resolveDevAgentGate(legacy === undefined ? undefined : legacy === 'agent', config) ? 'agent' : 'closed';
}

export interface SubscriptionReloginRuntime {
  store: SubscriptionReloginStore; service: SubscriptionReloginService;
  /** Present only on the agent-session path: the code route's handler. */
  helper: SubscriptionReloginHelper | null;
  /** The last-resort model port when configured (spec relogin-last-resort-model). */
  lastResort: ReloginLastResortPort | null;
  /**
   * True only when THIS machine's server has verified the account×machine cell signed in: pool
   * no identity drift and either an active verified login or a fresh own-token answer. Another machine's cell is
   * never verifiable here ⇒ false.
   */
  cellVerifiedHealthy(accountId: string, machineId: string): boolean;
  /**
   * Why each needs-sign-in account on THIS machine has no repair (Registry First: "why didn't the
   * repair start?" is a read, never a guess). Read-only: no row, ledger entry or login is written.
   */
  blockers(): Promise<SubscriptionReloginBlocker[]>;
  /** codex-device-limit-tripwire §4: end every live repair for a benched account on this machine. */
  endForDeviceLimit(accountId: string): Promise<Array<{ id: string; ended: boolean; reason?: string }>>;
  start(): void; stop(): void; close(): void;
}

/**
 * A needs-sign-in account the automatic repair will not start for. `no-open-incident`: nothing
 * has corroborated the sign-in as dead on this machine (for example its stored login cannot be
 * read), and a repair needs that evidence; any other reason is the admission refusal.
 */
export interface SubscriptionReloginBlocker {
  accountId: string; machineId: string; framework: string;
  reason: 'no-open-incident' | 'hands-off' | 'exclusions-unreadable' | SubscriptionReloginRefusal;
}

/** Production-shaped composition. All authority lookups are repeated at action boundaries. */
export function createSubscriptionReloginRuntime(deps: SubscriptionReloginRuntimeDeps): SubscriptionReloginRuntime {
  const now = deps.now ?? Date.now;
  const store = new SubscriptionReloginStore({ stateDir: deps.stateDir, now });
  const seatLease = deps.seatLease ?? new PlaywrightSeatLease({ now });
  const agentSession = deps.navigation === 'agent-session';
  const windowsHelper = agentSession && deps.helperSession?.browserDriver === 'windows';
  if (agentSession && !deps.helperSession) throw new Error('relogin-agent-session-ports-missing');
  // Every navigation path honors the configured mode the same way (spec
  // relogin-unattended-agent-session-and-slow-retry, superseding skill-driven-signin-repair's
  // forced approval): `unattended` still starts without a tap ONLY for an account whose exact email
  // is on `unattendedPolicy.identities` AND that clears the evidence floors — the admission policy
  // holds everything else at `approval`.
  const effectiveMode: SubscriptionReloginRuntimeDeps['mode'] = deps.mode;
  let serviceRef: SubscriptionReloginService | null = null;
  const authenticated = new Set<string>();
  const identityMismatches = new Map<string, string>();

  const source = (episode: SubscriptionReloginEpisode): SubscriptionLoginEpisode | null =>
    deps.ledger.listEpisodes({ accountId: episode.accountId, limit: 100 })
      .find((item) => item.id === episode.sourceEpisodeId && item.machineId === episode.machineId) ?? null;
  const account = (episode: SubscriptionReloginEpisode): SubscriptionAccount | null => deps.pool.get(episode.accountId);
  const profileContext = (acct: SubscriptionAccount) => {
    // Both subscription providers may authenticate directly or through Google.
    // Resolve only the provider's closed paths and require exactly one mapping;
    // never guess between identities or reuse a sibling provider's profile.
    const profiles = deps.profiles.listProfiles();
    const candidates: Array<{ detail: PlaywrightProfileDetail;
      browserAccount: PlaywrightAccount & { danglingRefs: string[] } }> = [];
    let registryAmbiguous = false;
    const services = acct.provider === 'openai' ? ['openai', 'google'] : ['anthropic', 'google'];
    for (const service of services) {
      const resolution = deps.profiles.resolve(service, acct.email);
      if (resolution.ambiguous) registryAmbiguous = true;
      if (!resolution.profile) continue;
      const detail = profiles.find((item) => item.id === resolution.profile!.id);
      const browserAccount = detail?.accounts.find((item) => item.service === service
        && normalize(item.identity) === normalize(acct.email));
      if (detail && browserAccount) candidates.push({ detail, browserAccount });
    }
    const unique = candidates.filter((candidate, index) => candidates.findIndex((other) =>
      other.detail.id === candidate.detail.id && other.browserAccount.service === candidate.browserAccount.service
      && normalize(other.browserAccount.identity) === normalize(candidate.browserAccount.identity)) === index);
    if (registryAmbiguous || unique.length !== 1) {
      return { resolved: { profile: null, ambiguous: registryAmbiguous || unique.length > 1 },
        detail: null, browserAccount: null };
    }
    return { resolved: { profile: unique[0].detail, ambiguous: false }, ...unique[0] };
  };
  const pending = (id: string): PendingLogin | null => deps.enrollment.getById(id);
  const credentialReady = async (login: PendingLogin): Promise<boolean> => {
    if (!login.configHome) return false;
    const result = await deps.identityOracle.resolveSlotTenant(login.configHome);
    return !('unavailable' in result) && typeof result.email === 'string' && result.email.length > 0;
  };

  const walled = (quota: SubscriptionAccount['lastQuota']): boolean =>
    (quota?.fiveHour?.utilizationPct ?? 0) >= 100 || (quota?.sevenDay?.utilizationPct ?? 0) >= 100;
  const helper = agentSession ? new SubscriptionReloginHelper({
    lease: seatLease,
    hasCapacity: deps.helperSession!.hasCapacity,
    // Any healthy account on this machine, Claude or Codex, never the one under repair (spec §2).
    // Healthy = active, not identity-drifted, not walled, and a JUST-IN-TIME authenticated read
    // (for Codex: the CLI's own login check AND a live app-server read). Claude's CLI status is
    // not used: it only proves a credential file exists.
    pickSeat: async (excludeAccountId) => {
      const candidates = deps.pool.list()
        .filter((acct) => acct.id !== excludeAccountId && acct.status === 'active' && acct.identityDrifted !== true
          && ((acct.provider === 'anthropic' && acct.framework === 'claude-code')
            || (acct.provider === 'openai' && acct.framework === 'codex-cli'))
          && !walled(acct.lastQuota))
        .sort((a, b) => (a.framework === b.framework ? 0 : a.framework === 'claude-code' ? -1 : 1));
      for (const acct of candidates) {
        try {
          if (acct.framework === 'codex-cli') {
            const cli = await deps.helperSession!.codexLoginStatus?.(acct.configHome) ?? 'unavailable';
            if (cli !== 'signed-in') continue;
          }
          const snapshot = await deps.quotaPoller.pollAccount(acct);
          if (!snapshot || walled(snapshot)) continue;
          if (acct.framework === 'codex-cli' && snapshot.source !== 'codex-app-server') continue;
          return { accountId: acct.id, framework: acct.framework as 'claude-code' | 'codex-cli', configHome: acct.configHome };
        } catch {
          continue; // @silent-fallback-ok — an unmeasurable account is simply not eligible as a helper seat
        }
      }
      return null;
    },
    spawn: deps.helperSession!.spawn,
    isAlive: deps.helperSession!.isAlive,
    kill: deps.helperSession!.kill,
    listHelpers: deps.helperSession!.listHelpers,
    credentialReady: async (episode) => {
      const login = pending(episode.accountId);
      return !!login && await credentialReady(login);
    },
    queuePhoneTap: (episodeId) => {
      store.enqueuePhoneTap(episodeId);
      void serviceRef?.flushNotifications();
    },
    onDeviceLimitReported: (episodeId) => {
      const accountId = store.get(episodeId)?.accountId;
      if (accountId) deps.onDeviceLimitStopped?.(accountId);
    },
    validateCode: validClaudePasteBackCode,
    serverPort: deps.helperSession!.serverPort,
    browserDriver: deps.helperSession!.browserDriver,
    now,
    ...(deps.helperSession!.timing ?? {}),
  }) : null;

  const agentNavigation = deps.navigation === 'agent' && typeof deps.navigate === 'function';
  // Episodes the agent-session path handed to the server-side driver because no other healthy
  // account could run the helper and the last-resort model is available (spec
  // relogin-last-resort-model). In-memory on purpose: a restart lands in `recoverUncertain`.
  const lastResortDrives = new Set<string>();
  const lastResortDriveAvailable = (): boolean =>
    deps.lastResort?.available() === true && typeof deps.navigate === 'function';
  // An unattended repair of an account whose Google profile binds a backup code never runs the
  // helper, because a helper session has general vault access. It runs on the fixed server-side
  // driver, whose secret resolver refuses the backup-code entry (spec
  // relogin-unattended-backup-code-withheld).
  const backupBoundUnattended = (episode: SubscriptionReloginEpisode): boolean => {
    if (episode.mode !== 'unattended') return false;
    const acct = account(episode);
    return !!acct && !!profileContext(acct).browserAccount?.vaultBindings?.backupCode;
  };
  const orchestrator = new SubscriptionReloginOrchestrator({
    store,
    screenStateAtFailure: async () => {
      const { getActiveMachineLockStateReader, screenStateToken } = await import('./MachineLockStateReader.js');
      const reader = getActiveMachineLockStateReader();
      return reader ? screenStateToken(await reader.read()) : null;
    },
    driveEventClass: (episode) => lastResortDrives.has(episode.id) ? 'last-resort-drive-started'
      : helper && !backupBoundUnattended(episode) ? 'agent-session-drive-started' : agentNavigation ? 'agent-drive-started' : 'browser-drive-started',
    preAttempt: helper ? async (episode, signal) => {
      if (backupBoundUnattended(episode)) return { kind: 'ok' };
      const verdict = await helper.preAttempt(episode, signal);
      if (verdict.kind === 'no-healthy-seat' && lastResortDriveAvailable()) {
        lastResortDrives.add(episode.id);
        return { kind: 'ok' };
      }
      return verdict;
    } : undefined,
    releaseAttempt: helper ? (episode) => { lastResortDrives.delete(episode.id); helper.releaseAttempt(episode); } : undefined,
    authorityReady: () => deps.pool.getAvailability().state === 'ready',
    sourceIncidentOpen: (episode) => source(episode)?.closedAt === null,
    accountActive: (episode) => account(episode)?.status === 'active',
    recoverUncertain: async (episode) => {
      // After a restart the token and the wait are gone, so a surviving helper can never finish.
      if (helper && episode.state === 'browser-driving') helper.killOrphan(episode.id);
      const login = pending(episode.accountId);
      if (login && await credentialReady(login)) return 'credential-ready';
      if (login?.status === 'pending') return 'cli-awaiting';
      return 'inconclusive';
    },
    startOrRecoverLogin: async (episode) => {
      const acct = mustAccount(account(episode));
      let login = pending(acct.id);
      // Each attempt owns a fresh login. A live login seen at cli-starting was made before this
      // attempt (a dashboard link the auto-reissuer has been refreshing, or a prior attempt's), and
      // its cumulative reissueCount would be read as this episode's reissue budget — failing the
      // repair before the browser is ever driven. Nothing has been driven yet, so replacing it is safe.
      // A new attempt forgets the previous attempt's login first, so a failed record below can never
      // leave a stale value that would block this repair's retries.
      if (episode.state === 'cli-starting') {
        try { store.recordAttemptLogin(episode.id, null); }
        catch { /* @silent-fallback-ok — a stale value only makes the retry defer, never wrong */ }
      }
      if (login && episode.state === 'cli-starting' && login.status !== 'completed' && login.status !== 'abandoned') {
        deps.enrollment.abandon(login.id);
        login = null;
      }
      if (!login || login.status === 'completed' || login.status === 'abandoned') {
        login = await deps.enrollment.start({ id: acct.id, label: acct.nickname, provider: acct.provider,
          framework: acct.framework, configHome: acct.configHome, expectedEmail: acct.email,
          openBrowser: false });
        // Only a login THIS attempt created is recorded as the repair's own (reissues keep createdAt).
        if (login) {
          try { store.recordAttemptLogin(episode.id, login.createdAt); }
          catch { /* @silent-fallback-ok — without the record the slow retry simply never releases this login */ }
        }
      } else if (login.status === 'expired') {
        login = await deps.enrollment.refresh(login.id);
      }
      if (!login) throw new Error('login-artifact-unavailable');
      return { attemptId: login.id, kind: login.kind, expiresAt: login.ttlExpiresAt,
        userCode: login.userCode, reissueCount: login.reissueCount };
    },
    driveBrowser: async (episode, artifact, signal) => {
      const acct = mustAccount(account(episode));
      const login = pending(acct.id); if (!login) throw new Error('login-artifact-unavailable');
      const { detail, browserAccount } = profileContext(acct);
      if (!detail?.userDataDir || !browserAccount) return { outcome: 'refused', failureClass: 'wrong-identity' };
      // A `google-passkey` account is NEVER driven through the password/session flow. The
      // passkey executor (credential load into the browser + the passkey page classes, spec
      // §3.5–§3.8) is not on this build, so the drive boundary refuses by name; admission
      // already refuses unless the cell is `ready`, which nothing can produce here.
      if (browserAccount.loginMethod === 'google-passkey') return { outcome: 'refused', failureClass: 'passkey-refused' };
      if (acct.provider !== 'anthropic' && acct.provider !== 'openai')
        return { outcome: 'refused', failureClass: 'provider-rejected' };
      // Resumed attempts can reach the drive without running admission again.
      const unattended = episode.mode === 'unattended';
      const { backupCode, ...otherSecretRefs } = browserAccount.vaultBindings ?? {};
      const secretRefs = unattended ? otherSecretRefs : { ...otherSecretRefs, backupCode };
      // Unattended with a bound backup code: the fixed driver only, and its resolver refuses the
      // backup-code entry. A backup entry that shares its name with another binding is refused.
      const fixedOnly = unattended && typeof backupCode === 'string';
      if (fixedOnly && Object.values(otherSecretRefs).includes(backupCode)) {
        return { outcome: 'operator-only', failureClass: 'agent-hard-line', reason: 'unattended-backup-code-shared-binding' };
      }
      if (helper && !fixedOnly && !lastResortDrives.has(episode.id)) {
        const result = await helper.drive({ episode, artifact, verificationUrl: login.verificationUrl, expectedEmail: acct.email,
          provider: acct.provider, profileDir: (windowsHelper ? detail.windowsUserDataDir : undefined) ?? detail.userDataDir,
          vaultBindingNames: Object.values(secretRefs).filter((name): name is string => typeof name === 'string'),
        }, signal);
        // A drive resumed past the pre-attempt check (a restart after `cli-starting`) reaches the
        // helper with no seat; with the last resort available it falls through here too, instead
        // of handing the operator a `no-healthy-seat` the pre-attempt path would have avoided.
        if (!(result.outcome === 'operator-only' && result.failureClass === 'no-healthy-seat' && lastResortDriveAvailable())) return result;
        lastResortDrives.add(episode.id);
      }
      const lastResortDrive = lastResortDrives.has(episode.id);
      // The server-side driver: the fixed page-class table, or agent navigation. A last-resort
      // drive always navigates by agent (the fallback exists for a page the table cannot read);
      // its model calls are capped per drive by the port, bracketed here.
      const driver = new AnthropicReloginBrowserDriver({ browser: deps.createBrowser(detail.userDataDir),
        resolveSecret: fixedOnly ? async (name: string) => name === backupCode ? null : deps.resolveSecret(name) : deps.resolveSecret,
        takeBackupCode: unattended ? undefined : deps.takeBackupCode, supervise: deps.supervise, seatLease, now,
        navigation: !fixedOnly && (agentNavigation || lastResortDrive) ? 'agent' : 'closed', navigate: deps.navigate,
        ...(deps.judgeDeviceLimitPage ? { judgeDeviceLimitPage: (text: string) => deps.judgeDeviceLimitPage!(acct.id, text) } : {}) });
      deps.lastResort?.beginDrive(episode.id);
      try {
        const driven = await driver.drive({ artifact, verificationUrl: login.verificationUrl, provider: acct.provider,
          expectedIdentity: acct.email,
          loginMethod: autonomousLoginMethod(browserAccount), secretRefs, unattended,
          allowedScopes: resolveAllowedScopes(deps.allowedScopes, login.verificationUrl) }, signal);
        if (driven.outcome === 'refused' && driven.failureClass === 'device-limit') deps.onDeviceLimitStopped?.(acct.id);
        return driven;
      } finally {
        deps.lastResort?.endDrive(episode.id);
      }
    },
    finishCli: async (episode, code, signal) => {
      const login = pending(episode.accountId); if (!login) throw new Error('login-artifact-unavailable');
      if (login.kind === 'device-code') return await credentialReady(login) ? 'complete' : 'pending';
      const result = await deps.pasteBack.finish(login, code, signal);
      if (result === 'complete') return 'complete';
      if (result === 'pending') return 'pending';
      throw new Error(`paste-back-${result}`);
    },
    verifyIdentity: async (episode) => {
      const acct = mustAccount(account(episode));
      const result = await deps.identityOracle.resolveSlotTenant(acct.configHome);
      if ('unavailable' in result || !result.email) return 'unavailable';
      if (normalize(result.email) === normalize(acct.email)) return 'match';
      identityMismatches.set(episode.id, result.email);
      return 'mismatch';
    },
    quarantineIdentityMismatch: async (episode) => {
      const acct = mustAccount(account(episode));
      const actualEmail = identityMismatches.get(episode.id);
      if (!actualEmail) throw new Error('identity-mismatch-evidence-missing');
      const actualAccountId = deps.pool.list().find((candidate) =>
        candidate.provider === acct.provider && normalize(candidate.email) === normalize(actualEmail))?.id
        ?? 'unrecognized-provider-identity';
      const at = new Date(now()).toISOString();
      deps.pool.update(acct.id, { identityDrifted: true, identityDrift: {
        expectedAccountId: acct.id, actualAccountId, actualEmail, slot: acct.configHome,
        detectedAt: at, lastConfirmedAt: at, repairState: 'owner-relogin-required',
      } });
      identityMismatches.delete(episode.id);
    },
    verifyAuthenticatedUse: async (episode) => {
      const acct = mustAccount(account(episode));
      const result = await deps.quotaPoller.pollAccount(acct);
      if (!result) return false;
      // For Codex only a LIVE app-server read proves the login; the rollout file is usage history.
      if (acct.framework === 'codex-cli' && result.source !== 'codex-app-server') return false;
      authenticated.add(episode.id); return true;
    },
    finalizeSuccess: async (episode) => {
      if (!authenticated.has(episode.id)) throw new Error('authenticated-use-not-proven');
      const acct = mustAccount(account(episode));
      deps.pool.update(acct.id, { status: 'active' });
      deps.ledger.recordStatus({ accountId: acct.id, status: 'active', at: new Date(now()).toISOString(),
        corroboration: 'status-preexisting', provenance: 'observed' });
      authenticated.delete(episode.id);
    },
    now, maxAttempts: deps.maxAttempts, retryBaseMs: deps.retryBaseMs,
  });

  const passkeyCellFor = (acct: SubscriptionAccount, browserAccount: PlaywrightAccount | null): PasskeyCellAdmissionState | null => {
    if (browserAccount?.loginMethod !== 'google-passkey') return null;
    const entryKey = browserAccount.vaultBindings?.passkey;
    if (!entryKey) return 'unknown';
    return deps.passkeyCellState?.({ accountId: acct.id, machineId: deps.machineId, entryKey }) ?? 'unknown';
  };
  const automaticBlocked = (acct: SubscriptionAccount) => acct.identityDrifted === true || deps.placementExcluded?.(acct.id) === true;
  const admissionFor = (acct: SubscriptionAccount, sourceEpisode: SubscriptionLoginEpisode,
    current?: Pick<SubscriptionReloginEpisode, 'id' | 'loginCreatedAt' | 'startedAt' | 'finishedAt'>) => {
    const currentEpisodeId = current?.id;
    const hold = deps.repairHold?.(acct.id);
    if (hold) return { admitted: false, reason: hold } as const;
    if (acct.framework === 'codex-cli' && deps.codexLiveReadAvailable === false)
      return { admitted: false, reason: 'codex-live-read-disabled' } as const;
    const { resolved, detail, browserAccount } = profileContext(acct);
    // Graduation evidence is scoped to the account's CURRENT method (a method change resets it).
    const evidence = store.getUnattendedEvidence(acct.id, deps.machineId, acct.provider, acct.framework,
      browserAccount?.loginMethod ?? null);
    const oldestSuccessAt = evidence.oldestSuccessAt === null ? null : Date.parse(evidence.oldestSuccessAt);
    const optedInIdentities = deps.unattendedPolicy?.identities ?? [];
    // An unattended repair keeps the backup code away by construction (fixed driver, guarded
    // resolver). A backup entry that shares its vault name with another binding defeats that guard,
    // so such an account stays on explicit approval.
    const bindings = browserAccount?.vaultBindings ?? {};
    const backupBindingShared = typeof bindings.backupCode === 'string'
      && Object.entries(bindings).some(([key, name]) => key !== 'backupCode' && name === bindings.backupCode);
    // The repair's OWN leftover login (the one its failed attempt created; reissues keep createdAt)
    // does not block its retry: the orchestrator replaces it at cli-starting, as for any attempt.
    // Any other pending login (an operator's) still blocks.
    const livePending = pending(acct.id);
    const ownLeftover = !!livePending && isOwnLeftoverLogin(livePending.createdAt, current);
    // A legacy row matched by its run window: pin the exact login now, because a re-offer clears the
    // window (startedAt/finishedAt) and the later approval must still recognise its own login.
    if (ownLeftover && current && !current.loginCreatedAt && livePending) {
      try { store.recordAttemptLogin(current.id, livePending.createdAt); }
      catch { /* @silent-fallback-ok — without the pin a later approval refuses and the retry is deferred, never wrong */ }
    }
    // An older release counted every retained warning. Compare with that rule for open offers.
    const existing = currentEpisodeId ? store.get(currentEpisodeId) : null;
    const offered = existing && (existing.state === 'suggested' || (existing.state === 'cancelled'
      && existing.failureClass === 'resolved-elsewhere')) && existing.mode === 'approval' && effectiveMode === 'unattended';
    const prior = offered ? store.getUnattendedEvidence(acct.id, deps.machineId, acct.provider, acct.framework,
      browserAccount?.loginMethod ?? null, 0) : null;
    const retainOffer = prior && (prior.identityMismatches > evidence.identityMismatches || prior.unexpectedOrigins > evidence.unexpectedOrigins);
    const challenge = existing && (existing.state === 'suggested' || existing.state === 'cancelled')
      && store.challengedSinceAdmission(existing.id);
    const needsTap = automaticBlocked(acct) || retainOffer || challenge;
    return evaluateSubscriptionReloginAdmission({ configuredMode: effectiveMode === 'unattended' && needsTap ? 'approval' : effectiveMode,
      poolAuthority: deps.pool.getAvailability().state, account: { id: acct.id, machineId: deps.machineId,
        status: acct.status, framework: acct.framework, provider: acct.provider, identityHash: identityHash(acct.email), statusCause: acct.statusCause ?? null },
      sourceEpisode, hasLiveRepair: store.list({ accountId: acct.id, limit: 10 }).some((item) =>
        item.id !== currentEpisodeId && !['succeeded', 'refused', 'cancelled', 'failed'].includes(item.state)),
      hasLivePendingLogin: livePending?.status === 'pending' && !ownLeftover,
      profile: detail && browserAccount ? { id: detail.id, ambiguous: resolved.ambiguous === true,
        // A WSL helper can only open a Windows folder; the Linux path is metadata there.
        dirExists: detail.dirExists && (!windowsHelper || !!detail.windowsUserDataDir), dedicated: !!detail.userDataDir, identityHash: identityHash(browserAccount.identity),
        loginMethod: browserAccount.loginMethod, danglingRefs: browserAccount.danglingRefs,
        passkeyEntryKey: browserAccount.vaultBindings?.passkey ?? null,
        passkeyCell: passkeyCellFor(acct, browserAccount) } : null,
      breakerOpen: store.isBreakerOpen(acct.id, acct.provider),
      unattended: {
        explicitlyEnabled: optedInIdentities.some((identity) => normalize(identity) === normalize(acct.email)),
        successfulRepairs: evidence.successfulRepairs,
        evidenceDays: oldestSuccessAt === null || !Number.isFinite(oldestSuccessAt)
          ? 0 : Math.max(0, Math.floor((now() - oldestSuccessAt) / 86_400_000)),
        identityMismatches: evidence.identityMismatches,
        unexpectedOrigins: evidence.unexpectedOrigins,
        minimumSuccessfulRepairs: deps.unattendedPolicy?.minimumSuccessfulRepairs,
        minimumEvidenceDays: deps.unattendedPolicy?.minimumEvidenceDays,
        helperHardLines: evidence.helperHardLines,
        backupCodesLow: backupBindingShared,
      } });
  };
  const transient = ['repair-already-live', 'pending-login-already-live', 'breaker-open', 'device-limit-benched', 'source-episode-closed'];
  const scanCandidates = async () => {
    if (deps.pool.getAvailability().state !== 'ready') return [];
    const open = deps.ledger.listEpisodes({ limit: 500 }).filter((item) => item.closedAt === null && item.machineId === deps.machineId);
    const candidates = [];
    for (const sourceEpisode of open) {
      const acct = deps.pool.get(sourceEpisode.accountId); if (!acct) continue;
      // The incident's own re-admittable row (`suggested` or `cancelled`) is not "another live
      // repair": without this, a row whose inputs changed (e.g. its mode flipped to unattended) could
      // never be re-admitted, and its stale digest would also refuse the operator's tap.
      const own = store.list({ accountId: acct.id, limit: 100 }).find((item) =>
        item.sourceEpisodeId === sourceEpisode.id && item.machineId === deps.machineId
        && (item.state === 'suggested' || item.state === 'cancelled'));
      if (byOwnToken(acct)) continue;
      const hold = deps.repairHold?.(acct.id);
      if (hold === 'exclusions-unreadable') continue;
      const closure = own?.state === 'cancelled' && own.failureClass === 'resolved-elsewhere'
        ? store.listEvents(own.id).find(e => e.fromState !== e.toState) : null;
      if (own && closure?.eventClass === 'account-works-by-own-token') {
        if (deps.handover && !own.slowRetryHeld && acct.status === 'needs-reauth'
            && acct.provider === own.provider && acct.framework === own.framework) {
          const refused = deps.ownTokenRefusalAt?.(acct.id);
          if (refused != null && refused > Date.parse(closure.at) && refused <= now()) {
            await handOverRepair(deps.handover, acct.id, deps.machineId, `closure-${own.id}-${closure.id}`,
              'token-refused-after-closure', hold === 'hands-off', now());
          }
        }
        continue;
      }
      if (hold === 'hands-off') {
        if (deps.handover && acct.status === 'needs-reauth' && !store.list({ accountId: acct.id, limit: 100 }).some(row =>
          row.sourceEpisodeId === sourceEpisode.id && row.machineId === deps.machineId && (row.slowRetryHeld || row.state === 'cancelled'))) {
          await handOverRepair(deps.handover, acct.id, deps.machineId, `incident-${sourceEpisode.id}`, 'hands-off', true, now());
        }
        continue;
      }
      const verdict = admissionFor(acct, sourceEpisode, own);
      if (!verdict.admitted) {
        if (deps.handover && acct.status === 'needs-reauth' && !transient.includes(verdict.reason)
            && !store.list({ accountId: acct.id, limit: 100 }).some(row =>
              row.sourceEpisodeId === sourceEpisode.id && row.machineId === deps.machineId)) {
          await handOverRepair(deps.handover, acct.id, deps.machineId, `incident-${sourceEpisode.id}`, verdict.reason, false, now());
        }
        continue;
      }
      candidates.push({
        sourceEpisodeId: sourceEpisode.id, accountId: acct.id, machineId: deps.machineId,
        mode: verdict.mode, inputDigest: verdict.inputDigest, profileId: verdict.profileId,
        framework: acct.framework, provider: acct.provider,
        loginMethod: profileContext(acct).browserAccount?.loginMethod ?? null });
    }
    return candidates;
  };
  // Verified healthy by the server: pool `active`, no identity drift (the poller reconciles the
  // credential's identity), and this process's latest poll was an authenticated read. Only this
  // machine's own cells can be verified here.
  const fresh = (at: number | null | undefined, after: number) => at != null && at > after
    && at <= now() && now() - at <= 2 * deps.quotaPoller.pollInterval();
  const stopTime = (ep: SubscriptionReloginEpisode) => Date.parse(
    store.listEvents(ep.id).find(e => e.fromState !== e.toState)?.at ?? ep.updatedAt);
  const byOwnToken = (acct: SubscriptionAccount, after = -Infinity): boolean => {
    if (acct.provider !== 'anthropic' || acct.framework !== CLAUDE_CODE_FRAMEWORK || acct.identityDrifted
        || !['active', 'rate-limited', 'needs-reauth'].includes(acct.status)) return false;
    return fresh(deps.ownTokenAnswerAt?.(acct.id), after);
  };
  const enrolledForAttempt = (acct: SubscriptionAccount, ep: SubscriptionReloginEpisode): boolean =>
    Date.parse(acct.enrolledAt) <= Date.parse(ep.createdAt);
  const settledHealthy = (acct: SubscriptionAccount, ep: SubscriptionReloginEpisode): boolean => {
    if (acct.identityDrifted || pending(acct.id)?.status === 'pending' || deps.pool.getAvailability().state !== 'ready') return false;
    if (!enrolledForAttempt(acct, ep)) return false;
    const stopped = stopTime(ep);
    if (byOwnToken(acct, stopped)) return true;
    // The scheduler invalidates its cache on a credential change. A replacement
    // enrollment cannot supply evidence for an attempt in the previous one.
    const cached = deps.cachedLoginVerdict?.(acct.id);
    return cached?.verdict === 'ok' && cached.at > stopped && cached.at <= now()
      && !!cached.fingerprint
      && cached.fingerprint === deps.quotaPoller.lastCredentialFingerprint(acct.id);
  };
  const cellVerifiedHealthy = (accountId: string, machineId: string): boolean => {
    if (machineId !== deps.machineId || pending(accountId)?.status === 'pending') return false;
    const acct = deps.pool.get(accountId);
    const uncertain = store.list({ accountId, state: 'waiting-operator-only', limit: 100 }).find(row =>
      row.machineId === machineId && row.failureClass === 'uncertain-external-outcome');
    if (uncertain) return !!acct && acct.id === accountId && acct.provider === uncertain.provider
      && acct.framework === uncertain.framework && settledHealthy(acct, uncertain);
    return !!acct && acct.id === accountId && acct.identityDrifted !== true
      && ((acct.status === 'active' && deps.quotaPoller.loginCheck?.(acct.id) === 'ok') || byOwnToken(acct));
  };
  const blockers = async (): Promise<SubscriptionReloginBlocker[]> => {
    if (deps.pool.getAvailability().state !== 'ready') return [];
    const open = deps.ledger.listEpisodes({ limit: 500 }).filter((item) => item.closedAt === null && item.machineId === deps.machineId);
    const out: SubscriptionReloginBlocker[] = [];
    for (const acct of deps.pool.list()) {
      if (acct.status !== 'needs-reauth' || !isReloginSupportedPath(acct.provider, acct.framework)) continue;
      const sourceEpisode = open.find((item) => item.accountId === acct.id);
      const base = { accountId: acct.id, machineId: deps.machineId, framework: acct.framework };
      const hold = deps.repairHold?.(acct.id);
      if (hold) { out.push({ ...base, reason: hold }); continue; }
      // A device-limit bench is the reason, with or without an open incident (spec codex-device-limit-tripwire §8).
      if (acct.statusCause === 'codex-device-limit') { out.push({ ...base, reason: 'device-limit-benched' }); continue; }
      if (!sourceEpisode) { out.push({ ...base, reason: 'no-open-incident' }); continue; }
      // A repair row for this incident is already visible as an episode; its state says the rest.
      if (store.list({ accountId: acct.id, limit: 100 }).some((item) => item.sourceEpisodeId === sourceEpisode.id
        && item.machineId === deps.machineId)) continue;
      const verdict = admissionFor(acct, sourceEpisode);
      if (!verdict.admitted) out.push({ ...base, reason: verdict.reason });
    }
    return out;
  };
  const currentAdmission = (episode: SubscriptionReloginEpisode) => {
    const acct = account(episode); const sourceEpisode = source(episode);
    if (!acct || !sourceEpisode || episode.machineId !== deps.machineId || acct.id !== episode.accountId
        || acct.framework !== episode.framework || acct.provider !== episode.provider || byOwnToken(acct))
      return { admissible: false, reason: 'authority-row-missing' } as const;
    const verdict = admissionFor(acct, sourceEpisode, episode);
    return verdict.admitted ? { admissible: true, inputDigest: verdict.inputDigest, mode: verdict.mode,
      profileId: verdict.profileId, loginMethod: profileContext(acct).browserAccount?.loginMethod ?? null,
      binding: JSON.stringify([acct.configHome, acct.enrolledAt, acct.email]) } as const
      : { admissible: false, reason: verdict.reason } as const;
  };
  const service = new SubscriptionReloginService({ store, orchestrator, scanCandidates,
    repairHeld: id => !!deps.repairHold?.(id),
    machineId: deps.machineId,
    pendingAttempt: ep => pending(ep.accountId)?.status === 'pending',
    retryBlocked: ep => {
      const acct = account(ep);
      return !acct || !!deps.repairHold?.(ep.accountId) || automaticBlocked(acct);
    },
    byOwnToken: ep => {
      const acct = account(ep);
      return !!acct && byOwnToken(acct, ep.failureClass === 'uncertain-external-outcome' ? stopTime(ep) : -Infinity);
    },
    confirmedRejection: async ep => {
      const acct = account(ep);
      if (!acct || acct.id !== ep.accountId || acct.provider !== ep.provider || acct.framework !== ep.framework
          || acct.status !== 'needs-reauth' || acct.identityDrifted || deps.pool.getAvailability().state !== 'ready'
          || deps.quotaPoller.loginCheck(acct.id) !== 'signed-out') return false;
      if (!enrolledForAttempt(acct, ep)) return false;
      // Read only the current verdict for this exact credential. Never start a probe from the repair loop.
      const home = acct.configHome;
      const enrolledAt = acct.enrolledAt;
      const refusal = await deps.quotaPoller.storedLoginRefusal(home, true);
      const current = account(ep);
      if (!current || current.enrolledAt !== enrolledAt || current.configHome !== home) return false;
      const cached = deps.cachedLoginVerdict?.(acct.id);
      return cached?.verdict === 'refused' && cached.at > stopTime(ep) && cached.at <= now()
        && refusal === `${acct.id}|${cached.fingerprint}`
        && !cellVerifiedHealthy(acct.id, ep.machineId)
        && deps.quotaPoller.loginCheck(acct.id) === 'signed-out';
    },
    handOver: deps.handover ? (ep, reason) => {
      if (reason && transient.includes(reason)) return;
      const acct = account(ep);
      if (!acct || deps.repairHold?.(acct.id) || acct.provider !== ep.provider || acct.framework !== ep.framework
          || (acct.status !== 'needs-reauth' && ep.failureClass !== 'uncertain-external-outcome')
          || deps.pool.getAvailability().state !== 'ready' || source(ep)?.closedAt !== null || store.get(ep.id)?.slowRetryHeld) return;
      const stop = store.listEvents(ep.id).find(event => event.fromState !== event.toState);
      if (!stop || stop.toState !== ep.state) return;
      return handOverRepair(deps.handover!, ep.accountId, ep.machineId, `${ep.id}-${stop.id}`,
        reason ?? ep.failureClass ?? 'other', false, now());
    } : undefined,
    revalidate: async episode => currentAdmission(episode),
    retryStillAdmitted: (ep, digest, method, binding) => {
      const current = currentAdmission(ep);
      return current.admissible && current.inputDigest === digest && current.loginMethod === method && current.binding === binding;
    },
    sourceIncidentOpen: (episode) => source(episode)?.closedAt === null,
    slowRetry: deps.slowRetry,
    onSuggested: deps.onSuggested, onTerminal: deps.onTerminal,
    onOperatorOnly: deps.onOperatorOnly, onPhoneTap: deps.onPhoneTap, onConditionCleared: deps.onConditionCleared,
    tickMs: deps.tickMs, now,
    // Verified healthy by the server: pool `active`, no identity drift (the poller reconciles the
    // credential's identity), and this process's latest poll was an authenticated read.
    deviceLimitHold: deps.deviceLimitHold ? (episode) => deps.deviceLimitHold!(episode.accountId) : undefined,
    cellHealthy: (episode) => {
      if (episode.machineId !== deps.machineId) return false;
      const acct = account(episode);
      if (!acct || acct.id !== episode.accountId || acct.provider !== episode.provider || acct.framework !== episode.framework) return false;
      if (episode.failureClass === 'uncertain-external-outcome')
        return settledHealthy(acct, episode);
      return cellVerifiedHealthy(episode.accountId, episode.machineId);
    } });
  serviceRef = service;
  return { store, service, helper, lastResort: deps.lastResort ?? null, blockers, cellVerifiedHealthy,
    endForDeviceLimit: (accountId: string) => service.endForDeviceLimit(accountId, deps.machineId),
    start: () => {
      // Boot cleanup: a `relogin-*` helper left by a previous process can never finish.
      if (helper) {
        try { helper.killOrphans(); } catch { /* @silent-fallback-ok — recovery kills per episode too */ }
      }
      service.start();
    },
    stop: () => service.stop(),
    close: () => { service.stop(); store.close(); } };
}

/**
 * The production helper-session ports (spec skill-driven-signin-repair §4): one short-lived
 * HEADLESS session per episode (`relogin-<episodeId>`), pinned to the chosen helper account's
 * login for Claude or Codex, never topic-bound and never revived, with no project MCP servers
 * (a headless spawn can hang on interactive-auth MCP). A Codex helper runs with full access
 * (`codexAllowMcpTools`) so it can reach localhost and run GUI tools.
 */
export function buildReloginHelperSessionPorts(input: {
  sessionManager: Pick<import('./SessionManager.js').SessionManager,
    'spawnSession' | 'isSessionAlive' | 'killSessionByTmuxName' | 'listRunningSessions'>;
  maxSessions: number;
  serverPort: number;
  browserDriver?: ReloginHelperBrowserDriver;
  codexLoginStatus?: (codexHome: string) => Promise<CliLoginVerdict>;
}): NonNullable<SubscriptionReloginRuntimeDeps['helperSession']> {
  const { sessionManager } = input;
  return {
    spawn: async ({ name, prompt, seat, maxDurationMinutes }) => {
      const session = await sessionManager.spawnSession({
        name, prompt, framework: seat.framework, maxDurationMinutes,
        accountPin: { accountId: seat.accountId, configHome: seat.configHome },
        disableProjectMcp: true, triggeredBy: 'subscription-relogin-helper',
        ...(seat.framework === 'codex-cli' ? { codexAllowMcpTools: true } : {}),
      });
      return session.tmuxSession;
    },
    isAlive: (tmuxSession) => sessionManager.isSessionAlive(tmuxSession),
    kill: (tmuxSession) => { sessionManager.killSessionByTmuxName(tmuxSession); },
    listHelpers: () => sessionManager.listRunningSessions()
      .filter((session) => session.name.startsWith('relogin-'))
      .map((session) => ({ name: session.name, tmuxSession: session.tmuxSession })),
    hasCapacity: () => sessionManager.listRunningSessions().length < input.maxSessions,
    serverPort: input.serverPort,
    browserDriver: input.browserDriver ?? 'macos',
    ...(input.codexLoginStatus ? { codexLoginStatus: input.codexLoginStatus } : {}),
  };
}

/**
 * The route-context object the server hands to `/subscription-relogin/*` (the production
 * composition, shared with tests so the wiring cannot drift). `helperSubmit` exists only on the
 * agent-session path; without it the helper code route answers 503.
 */
export function subscriptionReloginRouteContext(runtime: SubscriptionReloginRuntime) {
  return {
    store: runtime.store,
    approve: (episodeId: string) => runtime.service.approve(episodeId),
    cancel: (episodeId: string) => runtime.service.cancel(episodeId),
    retry: (episodeId: string) => runtime.service.retry(episodeId),
    ...(runtime.helper ? {
      helperSubmit: (episodeId: string, token: string, body: unknown) => runtime.helper!.submit(episodeId, token, body),
    } : {}),
    // Registry First: the last-resort model's live state (never the key), or available:false.
    lastResortStatus: (): ReloginLastResortStatus | { available: false } =>
      runtime.lastResort?.available() ? runtime.lastResort.status() : { available: false },
    blockers: () => runtime.blockers(),
    close: () => runtime.close(),
  };
}

/**
 * Whether a pending login is this repair's own leftover. Exact match on the recorded `createdAt`;
 * for a row from before that column existed (null), a login created inside the row's own run
 * (`startedAt ≤ createdAt ≤ finishedAt`) — no other login can be created for the account while the
 * repair's own one is pending.
 */
export function isOwnLeftoverLogin(loginCreatedAt: string,
  current?: { loginCreatedAt?: string | null; startedAt?: string | null; finishedAt?: string | null }): boolean {
  if (!current) return false;
  if (current.loginCreatedAt) return loginCreatedAt === current.loginCreatedAt;
  const created = Date.parse(loginCreatedAt);
  const started = Date.parse(current.startedAt ?? '');
  const finished = Date.parse(current.finishedAt ?? '');
  return Number.isFinite(created) && Number.isFinite(started) && Number.isFinite(finished) && created >= started && created <= finished;
}

/** Fewest single-use backup codes an unattended run may start with: a full run's drives plus one. */
export function unattendedBackupCodeFloor(maxAttempts?: number): number {
  return Math.max(1, Math.min(5, Math.floor(maxAttempts ?? 3))) + 1;
}
/** Count 8-digit Google backup codes in a vault value (same shape as {@link takeFirstBackupCode}). */
export function countBackupCodes(value: unknown): number {
  return typeof value === 'string' ? (value.match(/\b\d{4}\s?\d{4}\b/g) ?? []).length : 0;
}

function normalize(value: string): string { return value.trim().toLowerCase(); }
function identityHash(value: string): string { return `sha256:${createHash('sha256').update(normalize(value)).digest('hex')}`; }
function mustAccount(value: SubscriptionAccount | null): SubscriptionAccount {
  if (!value) throw new Error('subscription-account-unavailable'); return value;
}
function autonomousLoginMethod(account: PlaywrightAccount): 'session-cookie' | 'password' | 'password+totp' | 'google-passkey' {
  if (account.loginMethod === 'session-cookie' || account.loginMethod === 'password' || account.loginMethod === 'password+totp'
    || account.loginMethod === 'google-passkey')
    return account.loginMethod;
  throw new Error('login-method-not-autonomous');
}

/** Take the first 8-digit Google backup code out of a vault entry and write the rest back. Never logs a value. */
export function takeFirstBackupCode(vault: { get(name: string): unknown; set(name: string, value: unknown): void }, name: string): string | null {
  const value = vault.get(name);
  if (typeof value !== 'string') return null;
  const codes = (value.match(/\b\d{4}\s?\d{4}\b/g) ?? []).map((c) => c.replace(/\s/g, ''));
  if (codes.length === 0) return null;
  const [first, ...rest] = codes;
  vault.set(name, rest.join(' '));
  return first;
}

/**
 * The permissions a repair may approve. An operator-configured list wins. Without one, the
 * allowance is exactly the scopes OUR OWN CLI requested in the sign-in link it printed — the
 * link comes from the `login` process this runtime started, so approving those scopes is the
 * sign-in the operator already runs by hand. A consent page asking for anything beyond them is
 * still a permission expansion and still stops the repair. (Before this, an unconfigured list
 * was empty, so every Claude repair outside a hand-configured machine refused at consent.)
 */
export function resolveAllowedScopes(configured: string[] | undefined, verificationUrl: string): string[] {
  if (configured && configured.length > 0) return configured;
  try {
    const scope = new URL(verificationUrl).searchParams.get('scope') ?? '';
    return scope.split(/[ ,+]+/).map((s) => s.trim()).filter((s) => /^[a-z][a-z0-9:._-]{0,79}$/i.test(s)).slice(0, 20);
  } catch {
    return []; // @silent-fallback-ok — an unparseable link allows nothing; consent then refuses.
  }
}
