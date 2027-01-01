import { createHash } from 'node:crypto';
import { DOOR_NAMES, secondDoorCandidates } from '../recommended/aiDoors.js';
import type { InstallDoor } from '../commands/setup-wizard/state-machine.js';
/**
 * Routes for recommended outside services (docs/specs/recommended-services.md, Surfaces).
 * Reading is open to any session. A no is the operator's act, so it needs the PIN, never a
 * bearer token alone. A yes needs a single-use token and the PIN, and is refused for a service
 * with no proven setup, or on a machine that can't message the person. A no may also switch a
 * working service off here (`shutdown: authorized`), which the recipe carries out. Absent ledger
 * answers 503.
 */
import type { TapAnswer } from '../messaging/settledCard.js';
import { storageErrorResponse } from '../core/storageMachineName.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { parseOfferWatch, reviewDeclines, type OfferWatch } from '../recommended/reoffers.js';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, Router } from 'express';
import { parseCloudflareSecret } from '../recommended/cloudflareDomain.js';
import { DegradationReporter } from '../monitoring/DegradationReporter.js';
import { NO_REASONS, OFFER_LIST_EVERY_MS, type NoReason, type RecommendedServicesLedger, type ReofferRow } from '../recommended/RecommendedServicesLedger.js';
import { EVENT_FRESH_MS, REOFFER_DAILY_WINDOW_MS, PROBLEM_KINDS, eventBlock, isDuplicateEvent, noteOutage, serviceForProblem, isProblemKind, nextReoffer, renderReoffer, type ReofferFacts } from '../recommended/reoffers.js';
import { SHOW_ALL, OFFER_TAP_TTL_MS, newOfferNonce, newListId, offerCandidates, renderAllOffers, renderOfferList, renderShortOffers } from '../recommended/offerList.js';
import { MAX_OFFERS, OFFER_LINES } from '../recommended/offerChoice.js';
import { OfferTapStore } from '../recommended/offerTaps.js';
import { RECOMMENDED_SERVICE_CATALOG, isServiceAvailable, offerTextHash, type CatalogRow } from '../recommended/catalog.js';
import { ConfirmTokenStore, ConfirmTokensFullError } from '../recommended/confirmTokens.js';
import { ConfirmStats } from '../recommended/confirmStats.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import { MANDATE_PIN_DEFAULT_MESSAGE } from './mandatePin.js';
import type { PublicPinVerdict } from './publicPinHook.js';
import { recipeFor, type EmailRecipeSurface, type RecipeDeps, type StopDeps, type VerifyResult } from '../recommended/recipes.js';
import { EMAIL_RECIPIENT_SECRET, normalizeRecipient, readEmailCredential, EMAIL_SECRET } from '../email/emailCore.js';
import type { BitwardenSurface } from '../recommended/bitwardenVault.js';
import type { GitHubBackupSurface } from '../recommended/githubBackup.js';
import { readSetupStates, updateSetupState, type ServiceSetupState } from '../recommended/setupState.js';
import { clearRestoreMarker, readRestoreMarker } from '../core/restoreMarker.js';
import { ensureProviderAllowed, EMPTY_DOORS_DOWN, noteDoorsSample, type DoorsDownState } from '../recommended/noModelSetup.js';
import { decideSetupRestart } from '../recommended/setupRestart.js';
import { isMigrationComplete, markMigrationComplete, readDeliveredFirstResult } from '../recommended/offerPrerequisites.js';
import { RECOMMENDED_SERVICE_IDS } from '../recommended/serviceIds.js';

/** SEC-135: the confirm page's one refusal wording on the public path (every refusing limit). */
export const PUBLIC_PAUSED_MESSAGE = 'Too many wrong PINs have been tried, so this page is paused for a few minutes. If you are the owner, open it in a browser that still remembers your dashboard sign-in, or on the computer I run on, or try again in a few minutes.';
/** SEC-135: the refusal on the marker and local paths, which reveal nothing to a stranger. */
export const OWN_PAUSED_MESSAGE = 'Too many wrong PINs from this browser. Wait a few minutes and try again.';

export interface RecommendedServiceRouteDeps {
  ledger: () => RecommendedServicesLedger | null;
  stateDir: string;
  checkPin: (req: Request, res: Response) => boolean;
  /** The PIN check for the confirm route, which has no bearer token in front of it. */
  checkConfirmPin: (req: Request, res: Response) => boolean;
  /**
   * SEC-135: the confirm answer on sign-in's own public limits (ctx.publicPin.verify). Returns null
   * when the switch is off or the hook is absent, and checkConfirmPin is used exactly as before.
   */
  verifyConfirmPin?: (req: Request) => PublicPinVerdict | null;
  /** SEC-135: a page open from a marked browser or the machine itself, with the page's own header. */
  ownerOpen?: (req: Request) => boolean;
  /** SEC-135: the approval-links switch (owner opens, protected tokens, confirmStats). Absent = off. */
  approvalLinksEnabled?: () => boolean;
  /** The dashboard unlock's rule: this connection may not carry a PIN. */
  pinEntryRefused?: (req: Request) => boolean;
  /** The one verified owner, or null when none can be told. */
  owner: () => string | null;
  recordApproval: (subject: string, evidenceRef: string) => void;
  /** Returns the commitment's id. */
  openCommitment: (name: string, service: string) => string | null;
  /** Done: verify passed. */
  finishCommitment: (id: string) => void;
  /** Off: the person said no. */
  withdrawCommitment: (id: string, reason: string) => void;
  /** Starts the session in its own conversation, reusing that topic on a restart. */
  /** Without a topic (an agent setting up Telegram before it has any), the session runs where the dashboard shows it. */
  startSetup: (service: string, name: string, brief: string, topicId?: number) => Promise<{ sessionName: string; topicId?: number }>;
  /** False when the session didn't stop. */
  stopSetup: (sessionName: string) => boolean;
  /** The session a conversation runs in now. A reply can bring it back under another name. */
  sessionForTopic?: (topicId: number) => string | null;
  /** Sessions outlive a server restart, so a resume must not start a second copy. */
  isSetupRunning: (sessionName: string) => boolean;
  /** Starts ran out. One notice to the person, because nothing else would say so. True once it's sent. */
  notifyStuck: (service: string, name: string) => Promise<boolean>;
  /** Closes that notice when a pass or a no makes it moot. */
  clearStuck: (service: string) => void;
  /** A plain line to the person, for a yes that needed no setup. */
  tellOwner: (text: string) => void;
  writeSecret: (name: string, value: string) => void;
  readSecret: (name: string) => string | null;
  port: number;
  fetch?: typeof fetch;
  /** Tests supply Tailscale's answer; real servers let the recipe ask the program on this machine. */
  tailscaleStatus?: RecipeDeps['tailscaleStatus'];
  /** Tests supply the sign-out; real servers run `tailscale logout` on this machine. */
  tailscaleLogout?: StopDeps['tailscaleLogout'];
  /** Removes a key a recipe stored, for a confirmed switch-off. */
  deleteSecret?: (name: string) => void;
  /** The names of this agent's stored secrets (never values), for a recipe that keeps a copy elsewhere. */
  readSecretNames?: () => string[];
  /** The value behind one of those names, wherever it lives (the vault, or the config file on a fresh agent). Defaults to readSecret. */
  readCopyValue?: (name: string) => string | null;
  /** This machine's Bitwarden, scoped to the agent's folder; tests pass a stand-in. */
  bitwarden?: BitwardenSurface;
  /** GitHub and this agent's state repository, for the private-backup recipe; tests pass a stand-in. */
  github?: GitHubBackupSurface;
  aiDoors?: import('../recommended/aiDoors.js').AiDoorSurface;
  telegramSetup?: import('../recommended/telegramSetup.js').TelegramSetupSurface;
  cloudflare?: import('../recommended/cloudflareDomain.js').CloudflareSurface;
  /** This agent's name, for things named after it. */
  agentName?: string;
  /** Turns the agent's git backup off in its config (a confirmed no to GitHub). */
  disableGitBackup?: () => void;
  /** Raises one attention item for the person (a privacy issue a check found). True once it is raised. */
  raiseAttention?: (id: string, title: string, text: string) => Promise<boolean>;
  /**
   * True when this machine can message the person right now: it has a channel and holds the lease.
   * Setup talks to the person, so a yes is refused here when it can't, and a restart waits.
   */
  canReachOwner?: (service?: string) => boolean;
  /** Before switching a service off: does the person keep another way to reach this agent, not counting the one being switched off? */
  otherRouteWorks?: (service: string) => Promise<boolean>;
  /** Hands over the check to run once sessions can start, and on a timer after that. */
  onReady?: (reconcile: () => Promise<void>) => void;
  /** Tests supply their own rows; real servers use the catalog, plus any recipe this agent is proving. */
  catalog?: readonly CatalogRow[];
  now?: () => number;
  /** The kill switch for the first list (`recommendedServices.offers.enabled`), on by default only for new agents. Off means no offer is ever sent. */
  offersEnabled?: () => boolean;
  /**
   * Rollout step 4 (`recommendedServices.reoffers.enabled`): asking again after a no when a real problem shows up.
   * False records and sends nothing. Not set: on for an agent created with the first list, off for one created
   * before, also when its owner was admitted to the list later.
   */
  reoffersEnabled?: () => boolean | undefined;
  /**
   * The `secret-lost` source: the config paths that still hold a `{ "secret": true }` placeholder after the
   * encrypted store was merged (a secret the config refers to is missing). Read once per server start.
   */
  unresolvedSecrets?: () => readonly string[];
  /** The `provider-exhausted` source: true while every AI door this agent uses is unusable (noModelSetup.everyDoorDown). */
  everyDoorDown?: () => boolean;
  doorAccount?: (door: InstallDoor) => string | null;
  providerNoticeOpen?: () => boolean;
  /**
   * Carries out a yes with no AI model, for a service that has fixed steps (today: second-ai-door). Used only while
   * every door is down, when no setup session could run. `tell` and `stillWanted` are filled in by the routes.
   */
  noModelSetup?: (service: string, io: { signal: AbortSignal; tell: (text: string) => void; stillWanted: (beforeEnable?: boolean) => boolean }) => Promise<{ result: 'pass' | 'fail'; detail: string }> | null;
  /**
   * The `state-loss-risk` source: how many other machines this agent runs on (each holds a copy of its state).
   * With none, and no verified GitHub backup, a restore from a local snapshot means nothing exists off this machine.
   */
  otherMachineCount?: () => number;
  /** Rollout step 5: when true, an existing agent's owner is admitted to the first list (migration marked complete at the offer tick). */
  existingAgentsEnabled?: () => boolean;
  /** Sends one list with its buttons to the owner's conversation and returns the platform's message id, or null when it did not go. */
  /** Only a verified private owner chat can supply the app fallback. */
  appOffer?: () => { send(text: string, listId: string): string | null } | null;
  appListReceipt?: (listId: string) => string | null;
  sendOfferList?: (text: string, buttons: Array<{ text: string; data: string }>) => Promise<string | number | null>;
  /** The owner's own messages in the one private chat the offers go to, oldest first, and the id of the newest; null when they can't be read. */
  ownMessages?: () => { texts: string[]; newest: string } | null;
  /** Names the open services those messages ask for. Throws when there is no usable answer. */
  chooseOffers?: (rows: readonly CatalogRow[], texts: readonly string[]) => Promise<string[]>;
  /** The address the person can open the confirm page at from anywhere, or null when there is none. */
  linkBase?: (forProvider?: boolean) => string | null;
  /** Lets the adapter hand offer-button taps to these routes. */
  registerOfferTapHandler?: (handler: OfferTapHandler) => void;
  /** The email sender, for the email recipe (docs/specs/backup-email-sending.md). Absent: its check answers unknown. */
  email?: EmailRecipeSurface;
  /** Email: the keyed hash of a recipient (HMAC with this machine's identity key) and the zone the yes records. */
  emailRecipientHash?: (recipient: string) => string | null;
  emailTimezone?: () => string;
  /** Email: a new recipient starts the opt-in over (its code and confirmation belong to the old address). */
  onEmailRecipientChanged?: () => void;
}

/** A tap on an offer button. `fromIsOwner` is the adapter's owner-principal check; a yes needs it, a no does not. */
export type OfferTapHandler = (tap: { action: 'no' | 'yes'; nonce: string; fromIsOwner: boolean }) => Promise<TapAnswer>;

/** Between two sends of the same pending list, when the first returned no message id. */
export const OFFER_RESEND_AFTER_MS = 60 * 60_000;
/** One request can only repeat the details; a loop must not fill the person's chat with them. */
export const SHOW_EVERY_MS = 20_000;

/** What the list shows about setup on this machine. */
function setupView(state: ServiceSetupState | undefined): { verified: ServiceSetupState['verified'] | null; alreadyHeld: boolean; stalled: boolean; held: boolean; stopped: ServiceSetupState['stopped'] | null; switchingOff: boolean } {
  return { verified: state?.verified ?? null, alreadyHeld: !!state?.alreadyHeld, stalled: !!state?.exhausted, held: !!state?.held, stopped: state?.stopped ?? null, switchingOff: !!state?.stopRequestedAt && !state?.stopped };
}

/** What the routes hand back to the server: a way to ask for a recipe's re-check now. */
export interface RecommendedServiceRoutesHandle {
  requestRecheck: (service: string) => void;
  /**
   * A real problem a service would fix (spec, Real-problem events), called only from the kind's named source.
   * Signal only: never throws, never blocks the caller, and records nothing while re-offers are off.
   */
  recordProblem: (kind: string, evidenceRef: string) => void;
  /** The tunnel's self-heal gave up on an outage (`exhausted`). Three in a day is the `address-repeatedly-down` problem. */
  recordAddressOutage: () => void;
}

export function registerRecommendedServiceRoutes(router: Router, deps: RecommendedServiceRouteDeps): RecommendedServiceRoutesHandle {
  const handle: RecommendedServiceRoutesHandle = { requestRecheck: () => {}, recordProblem: () => {}, recordAddressOutage: () => {} };
  const catalog = deps.catalog ?? RECOMMENDED_SERVICE_CATALOG;
  const tokens = new ConfirmTokenStore({ stateDir: deps.stateDir, now: deps.now });
  // SEC-135 Observability: per-machine confirm counters, flushed at most once a minute.
  const confirmStats = new ConfirmStats({ stateDir: deps.stateDir, now: deps.now,
    onWriteError: (reason) => { featureEvidence.record('security.approvalLinks', { kind: 'error', reason: `confirm-stats write failed: ${reason}` }); } });
  const approvalLinksOn = (): boolean => deps.approvalLinksEnabled?.() === true;
  /**
   * The confirm answer's PIN check. With SEC-135 on, sign-in's public limits decide through the
   * shared verifier and this route renders the answer; otherwise piece 1c's check, unchanged.
   * True when the PIN is right; otherwise the response is already sent.
   */
  const confirmPinPasses = (req: Request, res: Response): boolean => {
    const verdict = deps.verifyConfirmPin?.(req) ?? null;
    if (!verdict) return deps.checkConfirmPin(req, res);
    if (verdict.ok) {
      confirmStats.recordAnswer(verdict.path, verdict.aggregateFull);
      // Graduation evidence (spec, Rollout): an exempt-path answer completed while the public aggregate was full.
      // Rare by construction (one per owner answer), so it can never flood the log.
      if (verdict.aggregateFull && verdict.path !== 'public') {
        featureEvidence.record('security.approvalLinks', { kind: 'fired', reason: `${verdict.path}-answer-while-aggregate-full`, context: { service: String(req.params.id ?? '') } });
      }
      return true;
    }
    switch (verdict.reason) {
      case 'insecure-connection': res.status(403).json({ error: 'insecure-connection' }); return false;
      case 'unavailable': res.status(503).json({ error: 'PIN authentication not available (no dashboardPin configured)' }); return false;
      case 'missing': res.status(403).json({ error: MANDATE_PIN_DEFAULT_MESSAGE }); return false;
      case 'wrong-pin': res.status(403).json({ error: 'Incorrect PIN' }); return false;
      case 'paused':
        if (verdict.path === 'public') confirmStats.recordPublicRefused();
        // One fixed wording for every refusing public limit, so it reveals nothing about which one fired.
        res.status(429).json({ error: 'pin-paused', message: verdict.path === 'public' ? PUBLIC_PAUSED_MESSAGE : OWN_PAUSED_MESSAGE, retryAfterSeconds: verdict.retryAfterSeconds });
        return false;
    }
  };
  const taps = new OfferTapStore({ stateDir: deps.stateDir, now: deps.now });
  // The Cloudflare recipe's own work, kept in the setup state so its switch-off undoes exactly that.
  const cloudflareWork = {
    remember: (work: import('../recommended/cloudflareDomain.js').CloudflareWork) => { updateSetupState(deps.stateDir, 'cloudflare-domain', { cloudflareWork: work }); },
    recall: () => readSetupStates(deps.stateDir)['cloudflare-domain']?.cloudflareWork ?? null,
    forget: () => { updateSetupState(deps.stateDir, 'cloudflare-domain', { cloudflareWork: undefined }); },
  };
  /**
   * Offers go out only when every precondition holds on this machine: the switch is on, the migration flag is
   * set for this owner, a first result was delivered, this machine can reach the person (lease and channel),
   * and there is an owner to offer to. Multi-machine agents also need the choices to replicate, or a yes on
   * one machine could meet a no the other never saw.
   */
  // Approval still requires a fresh PIN. Only the offer ledger keeps the first channel's
  // identity after a channel change or a handover to another machine.
  const pageOwner = () => deps.owner() ?? (deps.appOffer?.() ? 'owner' : null);
  const offerOwner = (ledger: RecommendedServicesLedger | null) => {
    const current = pageOwner();
    if (!current || !ledger) return null;
    const prior = new Set(ledger.offerRows().map(r => r.owner));
    if (prior.has('owner')) return 'owner';
    if (prior.has(current)) return current;
    if (readDeliveredFirstResult(deps.stateDir)?.carrier === 'app') {
      if (prior.size) return null; // Never guess that an earlier Telegram owner is a different person.
      return 'owner';
    }
    return current;
  };
  const offersLive = (): boolean => {
    const ledger = deps.ledger();
    const owner = offerOwner(ledger);
    return !!deps.offersEnabled?.() && !!deps.sendOfferList && !!ledger && owner !== null
      && isMigrationComplete(deps.stateDir, owner) && readDeliveredFirstResult(deps.stateDir) !== null && reach();
  };
  const reoffersOn = (): boolean => {
    return deps.reoffersEnabled?.() ?? (pageOwner() !== null && isMigrationComplete(deps.stateDir)); // no owner named: a new agent only
  };
  let mintLimitReported = false;
  const starting = new Set<string>();
  const stopping = new Set<string>();
  /** With a service named, setting up that service is the question: Telegram's own setup needs no Telegram yet. */
  const reach = (service?: string): boolean => deps.canReachOwner?.(service) ?? true;
  const recipeDeps = (): RecipeDeps => ({ readSecret: deps.readSecret, fetch: deps.fetch, tailscaleStatus: deps.tailscaleStatus, bitwarden: deps.bitwarden, github: deps.github, agentName: deps.agentName, machineId: deps.ledger()?.machineId(), aiDoors: deps.aiDoors, telegramSetup: deps.telegramSetup, cloudflare: deps.cloudflare, cloudflareWork: cloudflareWork, email: deps.email });
  /** How often a copy kept elsewhere is brought up to date by the regular check, and how long a failed refresh waits before another try. */
  const SYNC_EVERY_MS = 24 * 60 * 60_000;
  const SYNC_RETRY_MS = 6 * 60 * 60_000;
  /** A key recipe's regular re-check (docs/specs/backup-email-sending.md: only copy recipes re-checked before). */
  const RECHECK_EVERY_MS = 24 * 60 * 60_000;
  /** After this many failed refreshes in a row the check is re-run: its fail restarts setup, which asks the person for what changed. */
  const SYNC_FAILURES_BEFORE_RECHECK = 3;
  const nowIso = (): string => new Date(deps.now?.() ?? Date.now()).toISOString();
  const report = (primary: string, err: unknown, impact: string, feature = 'RecommendedServices.setup', fallback = 'The choice is saved. This step did not happen.'): void => {
    DegradationReporter.getInstance().report({
      feature, primary, fallback,
      reason: err instanceof Error ? err.message : String(err), impact,
    });
    if (feature === 'RecommendedServices.reoffer') featureEvidence.record('recommendedServices.reoffers', { kind: 'error', reason: primary });
  };
  // This file is separate from the signed offering ledger. In particular, the sender cannot
  // resume these observations as pending offers, even after a restart or lease transfer.
  const watchErrors = new Set<string>();
  let gapAt: string | undefined;
  const watchError = (cause: 'read' | 'damaged' | 'write'): void => {
    gapAt ??= nowIso();
    if (watchErrors.has(cause)) return;
    watchErrors.add(cause);
    featureEvidence.record('recommendedServices.offerWatch', { kind: 'error', reason: cause });
  };
  const watchDeclines = (ledger: RecommendedServicesLedger): void => {
    try {
      if (!reoffersOn()) return;
      const file = path.join(deps.stateDir, 'state', 'recommended-service-setup', 'offer-watch.json');
      let raw: string | undefined;
      try { raw = fs.readFileSync(file, 'utf8'); } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') { watchError('read'); return; }
      }
      const parsed = raw === undefined ? null : parseOfferWatch(raw);
      if (raw !== undefined && !parsed) {
        watchError('damaged');
        fs.renameSync(file, file + '.damaged');
      }
      const prior: OfferWatch = parsed ?? { baseline: {}, reviews: [] };
      if (gapAt) prior.gapAt = gapAt;
      else if (!parsed && fs.existsSync(file + '.damaged')) prior.gapAt = nowIso();
      const next = reviewDeclines(prior, catalog, id => ledger.effective(id), id => {
        if (id === 'github-state-backup') {
          const peers = deps.otherMachineCount?.();
          return peers !== undefined && Number.isFinite(peers) && peers >= 0 ? peers > 0 : null;
        }
        if (id === 'second-ai-door') {
          const enabled = deps.aiDoors?.enabled();
          return enabled?.length ? new Set(enabled).size > 1 : null;
        }
        return null;
      }, deps.now?.() ?? Date.now());
      const data = JSON.stringify(next);
      if (data === raw) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', data);
      fs.renameSync(file + '.tmp', file);
      gapAt = undefined;
    } catch {
      // @silent-fallback-ok — observation cannot interrupt setup, a refusal or an ordinary offer.
      watchError('write');
    }
  };
  const hasGrant = (service: string): boolean => {
    const ledger = deps.ledger();
    return !!ledger && ledger.activeGrant(service, ledger.machineId()) !== null;
  };
  const currentState = (service: string): ServiceSetupState | undefined => {
    const state = readSetupStates(deps.stateDir)[service];
    // Only while setup has a session: a topic keeps its last name after a kill, and a no has let go of this one.
    const live = state?.sessionName && state.topicId !== undefined ? deps.sessionForTopic?.(state.topicId) : null;
    return live && live !== state?.sessionName ? updateSetupState(deps.stateDir, service, { sessionName: live }) : state;
  };
  /** A new yes from the person: a clean start, with the restarts it would have had the first time. */
  const liftHold = (service: string): void => {
    if (!readSetupStates(deps.stateDir)[service]?.held) return;
    updateSetupState(deps.stateDir, service, { held: undefined, attempts: undefined, lastAttemptAt: undefined, exhausted: undefined, dormant: undefined });
  };
  /** A no ends the work in progress and the promise to finish it, on this machine. */
  const endSetup = (service: string): void => {
    const state = currentState(service);
    if (!state) return;
    try {
      // Only forget a session that really stopped, so the next tick tries again if it didn't.
      if (state.sessionName) noModelRunning.get(state.sessionName)?.abort();
      const stopped = !state.sessionName || noModelRunning.delete(state.sessionName) || !isRunning(state.sessionName) || deps.stopSetup(state.sessionName);
      if (state.commitmentId) deps.withdrawCommitment(state.commitmentId, 'The owner said no.');
      updateSetupState(deps.stateDir, service, {
        sessionName: stopped ? undefined : state.sessionName, commitmentId: undefined, verified: undefined,
        // keyStoredBySetup stays: the key itself stays after a no, so a later yes can still replace one that has died.
        alreadyHeld: undefined, attempts: undefined, lastAttemptAt: undefined, exhausted: undefined, dormant: undefined, held: undefined,
      });
      deps.clearStuck(service);
    } catch (err) {
      report(`End setup of ${service} after a no`, err, 'A setup session or its promise may still be open. The next check tries again, and verifying is refused.');
    }
  };
  /**
   * The one positive sign that this machine's own setup made the service work. For a recipe with a key it is
   * the key route's record, which never overwrites a key that was already here. For one without, it is a pass
   * through the verify route after the check before setup found nothing here. Anything else is the person's.
   */
  const setupDidIt = (secretName: string | null, state: ServiceSetupState | undefined): boolean =>
    secretName ? !!state?.keyStoredBySetup : !!state?.signedInBySetup;
  /**
   * A confirmed no with "switch it off" (`shutdown: authorized`). Undoes only what setup did on this
   * machine. If the service may be the person's only way in, the switch-off waits for another route,
   * and the regular check finishes it. Runs on a no here and on a no that arrives from another machine.
   */
  const stopService = async (row: CatalogRow, before?: ServiceSetupState): Promise<void> => {
    const recipe = recipeFor(row);
    const state = readSetupStates(deps.stateDir)[row.id];
    if (!recipe || state?.stopped || stopping.has(row.id)) return;
    stopping.add(row.id);
    try {
      // What setup did here is read from the state as it was before the no cleared it. Only positive evidence
      // counts: a machine with no record did nothing, so nothing is undone there and nobody is told.
      const was = before ?? state;
      const setUpHere = setupDidIt(recipe.secretName, was) || setupDidIt(recipe.secretName, state);
      const hadSomething = !!(was?.verified || was?.alreadyHeld || setUpHere);
      const waiting = !!state?.stopRequestedAt;
      // Only a way of reaching the person (an address or a channel) can strand them; Jev cannot.
      if (row.wayIn && !(await (deps.otherRouteWorks?.(row.id) ?? Promise.resolve(true)))) {
        if (!waiting) {
          updateSetupState(deps.stateDir, row.id, { stopRequestedAt: nowIso() });
          deps.tellOwner(`I've saved your no to ${row.name}. It stays on for now, because it may be the only way I can reach you. As soon as another way works, I'll switch it off here and tell you.`);
        }
        return;
      }
      const outcome = await recipe.stop({
        ...recipeDeps(), tailscaleLogout: deps.tailscaleLogout,
        deleteSecret: deps.deleteSecret ?? (() => { throw new Error('this server cannot remove a stored key'); }),
        setUpHere,
        absentBefore: !!(was?.absentBeforeSetup || state?.absentBeforeSetup),
        disableGitBackup: deps.disableGitBackup,
      });
      if (outcome.stopped) {
        updateSetupState(deps.stateDir, row.id, { stopped: { at: nowIso(), detail: outcome.detail }, stopRequestedAt: undefined, verified: undefined, keyStoredBySetup: undefined, signedInBySetup: undefined, absentBeforeSetup: undefined,
          // A later yes starts the regular refresh afresh, not a day after the last one before this switch-off.
          lastSyncAt: undefined, lastSyncAttemptAt: undefined, syncFailures: undefined });
        // Told when something was undone, when something was working here, or when they were promised word.
        if (outcome.changed || hadSomething || waiting) deps.tellOwner(outcome.detail);
        return;
      }
      // Still on. Say so once; the regular check keeps trying quietly.
      if (!waiting) {
        updateSetupState(deps.stateDir, row.id, { stopRequestedAt: nowIso() });
        deps.tellOwner(`${outcome.detail} I'll keep trying, and tell you when it's off.`);
      }
      report(`Switch ${row.id} off after a confirmed no`, new Error(outcome.detail), `${row.name} is still on. The next check tries again.`);
    } catch (err) {
      // Said once too, so a machine that can't carry out the switch-off doesn't repeat itself every check.
      if (!readSetupStates(deps.stateDir)[row.id]?.stopRequestedAt) {
        updateSetupState(deps.stateDir, row.id, { stopRequestedAt: nowIso() });
        deps.tellOwner(`I couldn't switch ${row.name} off on this machine just now. I'll keep trying, and tell you when it's off.`);
      }
      report(`Switch ${row.id} off after a confirmed no`, err, `${row.name} may still be on. The next check tries again.`);
    } finally {
      stopping.delete(row.id);
    }
  };
  /**
   * Brings a copy kept elsewhere up to date. Only the names of what was copied are recorded or returned;
   * values stay inside the recipe. Quiet on the regular check; the session hears the answer on its own call.
   */
  const syncCopy = async (row: CatalogRow): Promise<{ ok: boolean; copied: string[]; detail: string } | null> => {
    const recipe = recipeFor(row);
    if (!recipe?.sync) return null;
    const scope = setupScope(row.id);
    if (scope.reviewed && !scope.authorized()) return { ok: false, copied: [], detail: 'The provider approval is no longer valid.' };
    const outcome = await recipe.sync({ ...scope.inputs, readSecret: (name) => (deps.readCopyValue ?? deps.readSecret)(name), secretNames: () => deps.readSecretNames?.() ?? [] });
    if (scope.reviewed && !scope.authorized()) return { ok: false, copied: [], detail: 'The provider approval is no longer valid.' };
    const before = readSetupStates(deps.stateDir)[row.id];
    updateSetupState(deps.stateDir, row.id, outcome.ok
      ? { lastSyncAt: nowIso(), lastSyncAttemptAt: nowIso(), copies: outcome.copied.length, syncFailures: undefined }
      : { lastSyncAttemptAt: nowIso(), syncFailures: (before?.syncFailures ?? 0) + 1 });
    return outcome;
  };
  /** A fresh yes starts over: an old switch-off record must not hide the new setup or swallow a later switch-off. */
  const clearStop = (service: string): void => {
    const state = readSetupStates(deps.stateDir)[service];
    if (state?.stopped || state?.stopRequestedAt) updateSetupState(deps.stateDir, service, { stopped: undefined, stopRequestedAt: undefined });
  };
  const recordVerify = (service: string, outcome: VerifyResult, alreadyHeld: boolean): void => {
    const before = readSetupStates(deps.stateDir)[service];
    // An outage says nothing new, so it never takes a pass away. That would restart setup on a working service.
    if (outcome.result === 'unknown' && before?.verified?.result === 'pass') return;
    // A no that landed during the check wins: a pass is never written beside it.
    if (outcome.result === 'pass' && !hasGrant(service)) return;
    const recipe = recipeFor(catalog.find((r) => r.id === service) ?? { id: service, setupRecipe: null } as CatalogRow);
    const { absent: _absent, attention, ...recorded } = outcome;
    // A check that found something only the person can fix (a public backup repository) asks for one attention item.
    // Raised once per id; a later pass clears the mark so a repeat is raised again if it happens again.
    if (attention && before?.attentionRaised !== attention.id && deps.raiseAttention) {
      void deps.raiseAttention(attention.id, attention.title, attention.text).then((raised) => {
        if (raised) updateSetupState(deps.stateDir, service, { attentionRaised: attention.id });
      }).catch((err) => report(`Raise the ${service} attention item`, err, 'The person was not told about the privacy issue.'));
    }
    const state = updateSetupState(deps.stateDir, service, {
      verified: { at: new Date(deps.now?.() ?? Date.now()).toISOString(), ...recorded },
      ...(alreadyHeld ? { alreadyHeld: true } : {}),
      // A pass the session reports is setup's own sign-in only for a keyless recipe, and only when the check
      // before setup found nothing here. A recipe with a key has the key route's record for this.
      ...(outcome.result === 'pass' && !alreadyHeld && !before?.alreadyHeld && recipe?.secretName === null && before?.absentBeforeSetup ? { signedInBySetup: true } : {}),
      // A switch-off record is for the service as it was; a new pass with a standing yes starts over.
      ...(outcome.result === 'pass' ? { held: undefined, stopped: undefined, stopRequestedAt: undefined, attentionRaised: undefined } : {}),
    });
    if (outcome.result !== 'pass' || !state.commitmentId) return;
    try {
      deps.finishCommitment(state.commitmentId);
      updateSetupState(deps.stateDir, service, { commitmentId: undefined, attempts: undefined, exhausted: undefined, dormant: undefined });
      deps.clearStuck(service);
    } catch (err) {
      // @silent-fallback-ok: reported on the next line; the service itself works.
      report(`Close the setup commitment for ${service}`, err, 'The service works, but its promise still reads as open.');
    }
  };
  /**
   * Starts the session, unless this machine already passes the check or a session is already at work.
   * A key already held must never lead to a new sign-up that replaces it, so an unreadable check starts
   * nothing and costs nothing: the next regular check looks again.
   */
  // A no-model setup runs in this process; its name stands in for a session's while it does.
  type Selection = { door: InstallDoor; account: string | null };
  const noModelRunning = new Map<string, AbortController>();
  const previews = new Map<string, Selection & { reviewId: string }>();
  const candidate = (): Selection | null => {
    if (!deps.doorAccount || !deps.aiDoors) return null;
    const door = secondDoorCandidates(deps.aiDoors.enabled())[0];
    if (!door) return null;
    try {
      return { door, account: deps.doorAccount(door) };
    } catch (err) {
      // @silent-fallback-ok: reported on the next line, and no account means setup does not continue.
      report('Read the second provider account', err, 'The account must be reviewed again before setup can continue.');
      return null;
    }
  };
  const isRunning = (sessionName: string): boolean => noModelRunning.has(sessionName) || deps.isSetupRunning(sessionName);
  // Bind just the fields shown to the owner, without the transient preview nonce.
  const choiceHash = ({ door, account }: Selection) =>
    createHash('sha256').update(JSON.stringify([door, account])).digest('hex');

  // A replacement yes cannot authorize work already in flight.
  const setupScope = (service: string) => {
    const active = () => {
      const ledger = deps.ledger();
      return ledger?.activeGrant(service, ledger.machineId());
    };
    const approval = active();
    const grant = approval?.eventId;
    const stillWanted = () => !!grant && active()?.eventId === grant && !readSetupStates(deps.stateDir)[service]?.held;
    const reviewed = service === 'second-ai-door' && !!(deps.doorAccount || approval?.providerChoiceHash);
    const selected = reviewed ? candidate() : null;
    const matches = () => {
      if (!stillWanted()) return false;
      if (!reviewed) return true;
      const now = candidate();
      return !!selected && !!now && choiceHash(selected) === approval?.providerChoiceHash
        && now.door === selected.door && now.account === selected.account;
    };
    // A hold survives restarts and is lifted by a fresh confirmation.
    const review = (message = 'Open Outside services and review the provider and account again before I continue.') => {
      if (!stillWanted() || !reach(service)) return;
      updateSetupState(deps.stateDir, service, { held: true, verified: undefined });
      deps.tellOwner(message);
    };
    const authorized = () => {
      if (matches() && (!reviewed || selected?.account)) return true;
      if (reviewed) review();
      return false;
    };
    const inputs = recipeDeps();
    const surface = inputs.aiDoors;
    if (reviewed && surface) inputs.aiDoors = {
      ...surface,
      installed: door => door === selected?.door && surface.installed(door),
      enable: door => door === selected?.door && authorized() && surface.enable(door),
    };
    return { grant, stillWanted, reviewed, selected, matches, review, authorized, inputs };
  };
  const beginSetup = async (row: CatalogRow, initialGrant?: string): Promise<void> => {
    const recipe = recipeFor(row);
    if (!recipe || starting.has(row.id)) return;
    const before = currentState(row.id);
    if (before?.sessionName && isRunning(before.sessionName)) return;
    starting.add(row.id);
    let requestReview: (() => void) | undefined;
    try {
      const { grant, stillWanted, reviewed, selected, matches, review, authorized, inputs } = setupScope(row.id);
      if (initialGrant && grant !== initialGrant) return;
      if (reviewed) requestReview = review;
      if (!matches() || (row.id === 'second-ai-door' && !initialGrant && !reviewed)) return review();
      // Only retry a read for the same grant. A new identity needs a new decision.
      const later = () => {
        if (!matches()) return review();
        updateSetupState(deps.stateDir, row.id, {
          attempts: (before?.attempts ?? 0) + 1, lastAttemptAt: nowIso(),
        });
      };
      const verifyTarget = () => recipe.verify(inputs);
      const preflight = await verifyTarget();
      if (!matches()) return review();
      if (preflight.result === 'unknown') {
        if (reviewed) later();
        return;
      }
      if (preflight.result === 'pass') {
        if (reviewed) {
          const surface = deps.aiDoors;
          if (!surface || !selected?.account) return review();
          const login = await surface.signedIn(selected.door);
          if (login === 'unknown') return later();
          if (login !== 'signed-in') return review();
          if (!authorized()) return;
          // Installation and sign-in can be checked without changing the agent's enabled providers.
          const verified = await verifyTarget();
          if (!authorized()) return;
          if (verified.result === 'unknown') return later();
          if (verified.result !== 'pass') {
            return review('I could not verify the selected provider, so please open Outside services and review the account again.');
          }
          // No await between the final grant check, enabling, checking membership and recording success.
          if (!ensureProviderAllowed(surface, selected.door)) {
            return review('I could not enable the provider, so please open Outside services and review the account again.');
          }
          if (!authorized()) return;
          recordVerify(row.id, verified, true);
          deps.tellOwner(DOOR_NAMES[selected.door] + ' is enabled and verified.');
          return;
        }
        recordVerify(row.id, preflight, true);
        // The check took a moment; a no in it means nothing is said.
        if (hasGrant(row.id)) deps.tellOwner(`${row.name} was already working on this machine, so there's nothing for me to set up.`);
        return;
      }
      updateSetupState(deps.stateDir, row.id, {
        attempts: (before?.attempts ?? 0) + 1, lastAttemptAt: new Date(deps.now?.() ?? Date.now()).toISOString(), dormant: undefined,
        // What the check saw before setup ran: nothing here at all, or something here that isn't working. Only the
        // first makes a later pass setup's own sign-in. The first attempt's reading is the real "before": a restart
        // after setup's own half-finished sign-in must not overwrite it.
        absentBeforeSetup: before?.absentBeforeSetup || preflight.absent === true ? true : undefined,
      });
      // With every AI door down no setup session can run, so a service with fixed steps is set up without one.
      let downNow = false;
      try { downNow = !!deps.everyDoorDown?.(); } catch { /* @silent-fallback-ok — unknown means a session is tried, as before */ }
      const tell = (text: string): void => {
        if (!stillWanted() || !reach(row.id)) return;
        if (!deps.sendOfferList) { deps.tellOwner(text); return; }
        void deps.sendOfferList(text, []).catch(err => report('Send a setup step', err, 'Setup is still waiting for sign-in.'));
      };
      if (selected?.account) {
        // Leave one regular retry available after the first failed sign-in check.
        if (!initialGrant) review();
        return;
      }
      if (reviewed && !initialGrant) return review();
      const controller = new AbortController();
      const fixed = downNow ? deps.noModelSetup?.(row.id, {
        tell, signal: controller.signal, stillWanted: beforeEnable => !controller.signal.aborted && (beforeEnable ? authorized() : matches()),
      }) : null;
      if (fixed) {
        const name = `no-model:${row.id}:${grant}`;
        noModelRunning.set(name, controller);
        updateSetupState(deps.stateDir, row.id, { sessionName: name, topicId: undefined });
        void fixed.then(async outcome => {
          if (!stillWanted()) return;
          if (reviewed && (!matches() || outcome.result === 'pass')) return review();
          if (outcome.result !== 'pass') return;
          const check = await verifyTarget();
          if (!stillWanted() || controller.signal.aborted) return;
          recordVerify(row.id, check, false);
          if (check.result === 'pass') tell(row.name + ' is enabled and verified.');
          else tell('I could not verify ' + row.name + '.');
        }).finally(() => {
          noModelRunning.delete(name);
          if (readSetupStates(deps.stateDir)[row.id]?.sessionName === name) {
            updateSetupState(deps.stateDir, row.id, { sessionName: undefined });
          }
        }).catch(err => report('Complete setup without a model', err, 'The next regular check tries again, a limited number of times.'));
        return;
      }
      if (reviewed && downNow) return review();
      const { sessionName, topicId } = await deps.startSetup(row.id, row.name, recipe.brief({ port: deps.port }), before?.topicId);
      updateSetupState(deps.stateDir, row.id, { sessionName, topicId });
      // A no can land while the session starts, when there was nothing yet to stop.
      if (!hasGrant(row.id)) endSetup(row.id);
    } catch (err) {
      requestReview?.();
      report(`Start setup of ${row.id}`, err, `${row.name} is approved but nothing is setting it up yet. The next check tries again, a limited number of times.`);
    } finally {
      starting.delete(row.id);
    }
  };
  /**
   * Runs at boot and on a timer. A no from another machine ends the work here. A granted service with
   * no live session and no pass gets a bounded restart, then one notice, because nothing else would
   * say that setup quietly died.
   */
  /**
   * A yes, from whichever verified surface: the confirm page (PIN) or the owner-only button for an address
   * service. Saves the choice, then the records of it (a failure there is reported, never refused), then starts
   * setup. False only when the choice itself could not be saved.
   */
  const applyYes = (ledger: RecommendedServicesLedger, row: CatalogRow, input: { origin: import('../recommended/RecommendedServicesLedger.js').ChoiceOrigin; offerTextHash: string; grantMachine: string; principal: string; recipientHash?: string; timezone?: string }, selected?: Selection): boolean => {
    let yes;
    try {
      yes = ledger.recordYes({ service: row.id, origin: input.origin, offerTextHash: input.offerTextHash, grantMachine: input.grantMachine, principal: input.principal, ...(selected ? { providerChoiceHash: choiceHash(selected) } : {}), ...(input.recipientHash ? { recipientHash: input.recipientHash, timezone: input.timezone } : {}) });
    } catch {
      return false;
    }
    try { taps.invalidateService(row.id); } catch { /* @silent-fallback-ok — a stale button answers "already answered" */ }
    const followUps: [string, () => void][] = [
      ['approval record', () => deps.recordApproval(`recommended-service:${row.id}`, yes.eventId)],
      ['setup commitment', () => {
        // A fresh yes to changed text keeps the promise already open.
        if (readSetupStates(deps.stateDir)[row.id]?.commitmentId) return;
        const commitmentId = deps.openCommitment(row.name, row.id);
        if (commitmentId) updateSetupState(deps.stateDir, row.id, { commitmentId });
      }],
    ];
    for (const [what, run] of followUps) {
      try {
        run();
      } catch (err) {
        DegradationReporter.getInstance().report({
          feature: 'RecommendedServices.confirm',
          primary: `Write the ${what} after the owner said yes to ${row.id}`,
          fallback: 'The yes is saved. This record is missing.',
          reason: err instanceof Error ? err.message : String(err),
          impact: `Setup of ${row.name} may not be tracked until someone notices.`,
        });
      }
    }
    liftHold(row.id);
    clearStop(row.id);
    if (selected) updateSetupState(deps.stateDir, row.id, {
      verified: undefined, attempts: undefined, lastAttemptAt: undefined, dormant: undefined, exhausted: undefined,
    });
    void beginSetup(row, yes.eventId);
    return true;
  };

  /**
   * The first list (spec, Offers). Rows are written `pending` before the send and `offered` only from the
   * message id the platform returned, so a failed send is never counted as an offer and a crash between the
   * two repeats at most one list. A service that `verify` finds working here with no choice is `inUse`: a
   * fact about this machine, never a choice, and it keeps the row out of the list.
   */
  let lastOfferAttemptAt = 0;
  /** The newest message an answered look has read. A look that failed is not kept here, so it is tried again. */
  let lastRead: string | null = null;
  let lastShownAt = 0;
  // One list build at a time: the regular check's timer does not wait for a slow tick, and two overlapping
  // builds would each write pending rows and send. A second tick while one runs simply skips.
  let offering = false;
  const maybeOfferList = async (ledger: RecommendedServicesLedger, nowMs: number): Promise<void> => {
    if (offering) return;
    offering = true;
    try {
      await buildAndSendOfferList(ledger, nowMs);
    } finally {
      offering = false;
    }
  };
  /** What the ledger keeps of one list: its services, or the one general line. */
  const listed = (rows: readonly CatalogRow[]): string[] => (rows.length ? rows.map((row) => row.id) : [SHOW_ALL]);
  const buildAndSendOfferList = async (ledger: RecommendedServicesLedger, nowMs: number): Promise<void> => {
    if (!offersLive() || !deps.sendOfferList) return;
    const owner = offerOwner(ledger);
    if (owner === null) return;
    if (nowMs - lastOfferAttemptAt < OFFER_RESEND_AFTER_MS) return;
    // Stamped before any probe or write, so a failing ledger write or a refused send costs one try an hour, not one a tick.
    lastOfferAttemptAt = nowMs;
    // Resume a list that was written but never proven delivered (a crash, a lease move, a refused send).
    // A service answered meanwhile is no longer waiting.
    const waiting = ledger.pendingOffers(owner, nowMs).filter((r) => r.service === SHOW_ALL || ledger.effective(r.service).choice === 'unset');
    // An older version wrote every open service into one list. That is more than a short message holds and nobody
    // asked for it, so it is not resumed: a new look decides. If the app holds that very message, all of it was shown.
    const sizes = new Map<string, number>();
    for (const r of ledger.offerRows(owner)) if (r.state === 'pending') sizes.set(r.listId, (sizes.get(r.listId) ?? 0) + 1);
    const notResumed = new Set([...sizes].filter(([, size]) => size > MAX_OFFERS).map(([id]) => id));
    // The one general line is for a person who was shown nothing, has looked at nothing and has answered nothing.
    const untouched = (without: ReadonlySet<string>) => ledger.lastListAt(owner, without) === null && confirmStats.ownerOpens() === 0
      && !catalog.some((row) => ledger.effective(row.id).choice !== 'unset');
    // So a general line that never arrived is repeated only while that still holds.
    const general = waiting.filter((r) => r.service === SHOW_ALL).map((r) => r.listId);
    if (general.length && !untouched(new Set([...notResumed, ...general]))) for (const id of general) notResumed.add(id);
    const dropped = waiting.filter((r) => notResumed.has(r.listId));
    for (const r of dropped) {
      const shown = deps.appListReceipt?.(r.listId) ?? null;
      if (shown) ledger.recordOfferDelivered({ service: r.service, owner, listId: r.listId, messageId: shown });
    }
    const pending = waiting.filter((r) => !notResumed.has(r.listId));
    let listId: string;
    let rows: CatalogRow[];
    if (pending.length) {
      listId = pending[0]!.listId;
      rows = catalog.filter((row) => pending.some((r) => r.service === row.id && r.listId === listId)).slice(0, MAX_OFFERS);
      if (!rows.length && pending[0]!.service !== SHOW_ALL) return;
    } else {
      const idle = new Set(dropped.map((r) => r.service));
      const shownThisWeek = () => {
        const last = ledger.lastListAt(owner, notResumed);
        return last !== null && nowMs - last < OFFER_LIST_EVERY_MS;
      };
      if (shownThisWeek()) return;
      const offerNow = (service: string) => {
        const state = ledger.offerState(service, owner, nowMs);
        return state === 'pending' && idle.has(service) ? 'none' : state;
      };
      const openNow = () => offerCandidates(catalog, (row) => ({ choice: ledger.effective(row.id), offer: offerNow(row.id), inUse: !!readSetupStates(deps.stateDir)[row.id]?.inUse }));
      const candidates = openNow();
      const own = deps.ownMessages?.() ?? null;
      if (!candidates.length || !own || !deps.chooseOffers) return;
      const first = readDeliveredFirstResult(deps.stateDir);
      const quietWeek = () => !!first && nowMs - Date.parse(first.at) >= OFFER_LIST_EVERY_MS && untouched(notResumed);
      const unread = own.newest !== lastRead;
      if (!unread && !quietWeek()) return;
      rows = [];
      for (const row of candidates) {
        // In use already? Only a passing check on this machine says so; an unmeasurable one keeps the row.
        const recipe = recipeFor(row);
        if (recipe) {
          try {
            const seen = await recipe.verify(recipeDeps());
            if (seen.result === 'pass') {
              updateSetupState(deps.stateDir, row.id, { inUse: true });
              continue;
            }
          } catch { /* @silent-fallback-ok — unmeasurable keeps the row in the list, as the spec says */ }
        }
        rows.push(row);
      }
      if (!rows.length) return;
      let picked: string[] = [];
      if (unread) {
        try {
          picked = await deps.chooseOffers(rows, own.texts);
        } catch (err) {
          report('Choose the first offers', err, 'Nothing was offered; a later check looks again.');
          return;
        }
      }
      // The checks and the look take a moment. The person can answer or ask to see a service in it, so only what is
      // still open goes out, and a choice emptied that way says nothing at all.
      if (shownThisWeek()) return;
      if (unread) lastRead = own.newest;
      const open = openNow().filter((row) => rows.includes(row));
      rows = picked.map((id) => open.find((row) => row.id === id)).filter((row): row is CatalogRow => !!row);
      if (!rows.length && (picked.length || !quietWeek())) return;
      listId = newListId();
      try {
        for (const service of listed(rows)) ledger.recordOfferPending({ service, owner, listId });
      } catch (err) { // @silent-fallback-ok — reported through report(), and no list is sent on this path
        report('Write the pending offers', err, 'No list was sent; the next check tries again.');
        return;
      }
    }
    if (!reach() || offerOwner(ledger) !== owner) return;
    const app = deps.appOffer?.();
    const text = renderShortOffers(rows.map((row) => OFFER_LINES[row.id]?.line ?? row.benefit));
    let messageId: string | number | null = null;
    let stored: string | null = null;
    try {
      stored = deps.appListReceipt?.(listId) ?? null;
      messageId = stored ?? (app ? app.send(text, listId) : await deps.sendOfferList(text, []));
    } catch (err) {
      report('Send the first list of services', err, 'The list stays pending and is sent again later.');
      return;
    }
    if (messageId === null || messageId === undefined || messageId === '') return;
    try {
      for (const service of listed(rows)) ledger.recordOfferDelivered({ service, owner, listId, messageId });
    } catch (err) {
      report('Record the delivered offers', err, 'The list was sent; the record is missing, so one repeat is possible.');
    }
  };

  // Offer buttons (telegram-button-approval.md §1). `rs:n:` is S-class: less action, undoable through the
  // confirm page, bounded per hour. `rs:y:` is P-class: owner-only, only for an address service, because an
  // owner with no address cannot open the page.
  deps.registerOfferTapHandler?.(async ({ action, nonce, fromIsOwner }) => {
    const ledger = deps.ledger();
    if (!ledger) return 'Choices cannot be saved on this machine right now.';
    // One message holds the buttons of several services: only those that still work stay.
    const open = (data: string): boolean => {
      const t = taps.peek(data.slice(data.lastIndexOf(':') + 1));
      return !!t && ledger.effective(t.service).choice === 'unset';
    };
    const tap = taps.peek(nonce);
    // Not known here can also mean an unread file or another machine's list, so the card keeps its buttons.
    if (!tap || tap.action !== action) return 'That button has been used or has expired. My dashboard has the list.';
    const row = catalog.find((r) => r.id === tap.service);
    if (!row) return 'That service is no longer offered.';
    if (ledger.effective(row.id).choice !== 'unset') {
      taps.consume(nonce);
      return { text: 'Already answered.', open };
    }
    if (action === 'no') {
      if (!taps.admitNo()) return 'Too many answers this hour. My dashboard has the list.';
      if (!taps.consume(nonce)) return 'Already answered.';
      try {
        ledger.recordNo({ service: row.id, reason: 'none', shutdown: 'none', origin: 'first-offer', offerTextHash: offerTextHash(row) });
        watchDeclines(ledger);
      } catch {
        return 'That choice could not be saved. Nothing changed.';
      }
      try { tokens.invalidateService(row.id); } catch { /* @silent-fallback-ok — nosAtOpen still voids every open page */ }
      taps.invalidateService(row.id);
      endSetup(row.id);
      return { text: `No to ${row.name}. I won't ask again without a real reason.`, line: `${row.name}: you said no.`, open };
    }
    if (!fromIsOwner) return 'Only the owner can say yes.';
    if (!row.wayIn) return 'A yes to this one needs the page, with your PIN.';
    if (!isServiceAvailable(row)) return 'That service is not available here right now.';
    const owner = deps.owner();
    if (owner === null || !reach(row.id)) return 'I cannot start setup from this machine right now.';
    if (!taps.consume(nonce)) return 'Already answered.';
    if (!applyYes(ledger, row, { origin: 'first-offer', offerTextHash: offerTextHash(row), grantMachine: ledger.machineId(), principal: owner })) return 'That choice could not be saved. Nothing changed.';
    return { text: `Yes to ${row.name}. Setting it up now; I'll say when it works.`, line: `${row.name}: you said yes.`, open };
  });

  const reconcile = async (): Promise<void> => {
    const ledger = deps.ledger();
    if (!ledger) return;
    const nowMs = deps.now?.() ?? Date.now();
    for (const row of catalog) {
      const state = currentState(row.id);
      if (!hasGrant(row.id)) {
        if (state?.commitmentId || state?.sessionName) endSetup(row.id);
        // A no with "switch it off", here or on another machine, is obeyed here too.
        if (ledger.effective(row.id).shutdown === 'authorized' && !state?.stopped) await stopService(row, state);
        continue;
      }
      if (!isServiceAvailable(row)) continue;
      // A working copy kept elsewhere is refreshed on a schedule, so a secret stored after setup reaches it too.
      // A failed refresh waits hours, not minutes, and after a few in a row the check is re-run, so a changed
      // password or a revoked login ends in setup asking the person, never in a row that says "working" for ever.
      const copyRecipe = recipeFor(row);
      if (state?.verified?.result === 'pass' && copyRecipe?.sync) {
        const last = (state.lastSyncAt && Date.parse(state.lastSyncAt)) || 0;
        const lastTry = (state.lastSyncAttemptAt && Date.parse(state.lastSyncAttemptAt)) || 0;
        const failures = state.syncFailures ?? 0;
        if (failures >= SYNC_FAILURES_BEFORE_RECHECK && nowMs - lastTry >= SYNC_RETRY_MS) {
          // The stamp moves first, so a re-check that itself fails waits the same six hours instead of every tick.
          updateSetupState(deps.stateDir, row.id, { syncFailures: undefined, lastSyncAttemptAt: nowIso() });
          try {
            const scope = setupScope(row.id);
            if (scope.reviewed && !scope.authorized()) continue;
            const recheck = await copyRecipe.verify(scope.inputs);
            if (scope.reviewed && !scope.authorized()) continue;
            recordVerify(row.id, recheck, false);
            if (recheck.result === 'fail') {
              // Something only the person can give has changed (a new master password, a revoked login). The old
              // session is long gone, so the restart budget starts over and setup comes back to ask them for it.
              updateSetupState(deps.stateDir, row.id, { attempts: undefined, lastAttemptAt: undefined, dormant: undefined, exhausted: undefined });
              // The repair is a promise too: it stays open until the check passes again or the person says no.
              try {
                const commitmentId = deps.openCommitment(row.name, row.id);
                if (commitmentId) updateSetupState(deps.stateDir, row.id, { commitmentId });
              } catch (err) {
                report(`Open the repair commitment for ${row.id}`, err, 'The repair runs, but its promise is not tracked.');
              }
              deps.tellOwner(`${row.name} stopped working on this machine: ${recheck.detail} I'll come back to you for what I need to fix it.`);
            }
          } catch {
            report(`Re-check ${row.name} after failed refreshes`, new Error('the check could not run'), 'The copy stays behind until the next check.');
          }
          // The rest of this row waits for the next tick, which reads the fresh result: a fail restarts setup then.
          continue;
        } else if (nowMs - last >= SYNC_EVERY_MS && nowMs - lastTry >= (failures > 0 ? SYNC_RETRY_MS : 0)) {
          try {
            const outcome = await syncCopy(row);
            // A fixed reason: nothing downstream of the CLI, whose text can carry a command line, reaches a log.
            if (outcome && !outcome.ok) report(`Refresh the ${row.name} copy`, new Error('the copy could not be written'), 'The copy is behind until the next check.');
          } catch {
            report(`Refresh the ${row.name} copy`, new Error('the refresh failed'), 'The copy is behind until the next check.');
          }
        }
      }
      // A key recipe that passed is checked again once a day (or at once when a sender saw its credential refused).
      // An outage changes nothing; a fail reopens setup the same way a failed copy does, and the person is told once.
      if (state?.verified?.result === 'pass' && copyRecipe?.secretName && !copyRecipe.sync) {
        // First sight of a passing key recipe (every working service right after this update): start its clock
        // rather than checking every service at once.
        if (!state.lastRecheckAt) {
          updateSetupState(deps.stateDir, row.id, { lastRecheckAt: nowIso() });
          continue;
        }
        const lastCheck = Date.parse(state.lastRecheckAt) || 0;
        if (nowMs - lastCheck >= RECHECK_EVERY_MS) {
          updateSetupState(deps.stateDir, row.id, { lastRecheckAt: nowIso() });
          try {
            const recheck = await copyRecipe.verify(recipeDeps());
            recordVerify(row.id, recheck, false);
            if (recheck.result === 'fail') {
              updateSetupState(deps.stateDir, row.id, { attempts: undefined, lastAttemptAt: undefined, dormant: undefined, exhausted: undefined });
              try {
                const commitmentId = deps.openCommitment(row.name, row.id);
                if (commitmentId) updateSetupState(deps.stateDir, row.id, { commitmentId });
              } catch (err) {
                report(`Open the repair commitment for ${row.id}`, err, 'The repair runs, but its promise is not tracked.');
              }
              deps.tellOwner(`${row.name} stopped working on this machine: ${recheck.detail} I'll come back to you for what I need to fix it.`);
            }
          } catch {
            report(`Re-check ${row.name}`, new Error('the check could not run'), 'The next check tries again.');
          }
          continue;
        }
      }
      if (state?.verified?.result === 'pass' || state?.exhausted || state?.dormant || state?.held) continue;
      if (state?.sessionName && isRunning(state.sessionName)) continue;
      // Setup talks to the person. While this machine can't, a restart waits and costs no attempt.
      if (!reach(row.id)) continue;
      const decision = decideSetupRestart({ starts: state?.attempts ?? 0, lastStartMs: state?.lastAttemptAt ? Date.parse(state.lastAttemptAt) : null, nowMs });
      if (decision === 'restart') await beginSetup(row);
      else if (row.id === 'second-ai-door' && (decision === 'dormant' || decision === 'give-up')) setupScope(row.id).review();
      else if (decision === 'dormant') updateSetupState(deps.stateDir, row.id, { dormant: true, sessionName: undefined });
      else if (decision === 'give-up' && await deps.notifyStuck(row.id, row.name)) updateSetupState(deps.stateDir, row.id, { exhausted: true });
    }
  };
  // Rollout step 5 (recommended-services.md): an existing agent's owner joins the first list only when the operator
  // turns this on; the mark is per owner and permanent, so turning the switch off again never un-offers anything.
  const admitExistingOwner = (): void => {
    const owner = deps.owner();
    if (!deps.existingAgentsEnabled?.() || owner === null || isMigrationComplete(deps.stateDir, owner)) return;
    try { markMigrationComplete(deps.stateDir, owner, () => new Date(deps.now?.() ?? Date.now())); } catch (err) { report('Admit this owner to the first offer list', err, 'The first list waits for the next tick.'); }
  };
  // Rollout step 4, reason 1 (spec, Re-offering after a no): deterministic, from the real-problem table only.
  // Any machine records a problem; only a machine that can reach the person (it holds the lease) reserves and sends.
  // An app-first owner keeps the same reservations and rest periods after linking Telegram.
  const followUps = (ledger: RecommendedServicesLedger, owner: string) =>
    ledger.reofferRows().filter(r => r.owner === owner || r.owner === 'owner');
  handle.recordProblem = (kind: string, evidenceRef: string): void => {
    try {
      if (!reoffersOn() || !isProblemKind(kind)) return;
      const ledger = deps.ledger();
      const owner = pageOwner();
      if (!ledger || owner === null) return;
      const nowMs = deps.now?.() ?? Date.now();
      const rows = followUps(ledger, owner);
      if (isDuplicateEvent(rows, kind, nowMs)) return;
      const service = serviceForProblem(kind, rows, (id) => ledger.effective(id));
      if (service === null) return;
      ledger.recordReofferEvent({ service, owner, kind, evidenceRef });
    } catch (err) { // @silent-fallback-ok — reported through report(); a problem signal never breaks its source
      report(`Record the ${kind} problem`, err, 'This sighting is not counted; the next one is.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
    }
  };
  // `secret-lost` (Real-problem events): a boot check, once per server start, as soon as there is a ledger and an
  // owner to record against. A no on Bitwarden (or an unanswered offer) is what the floor then requires.
  let secretCheckDone = false;
  const checkSecretsOnce = (): void => {
    if (secretCheckDone || !reoffersOn() || !deps.unresolvedSecrets) return;
    if (!deps.ledger() || pageOwner() === null) return;
    secretCheckDone = true;
    let missing: readonly string[];
    try {
      missing = deps.unresolvedSecrets();
    } catch (err) { // @silent-fallback-ok — reported through report(); the check simply doesn't count this start
      report('Check for missing secrets at start', err, 'This start is not checked; the next start is.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
      return;
    }
    if (missing.length) handle.recordProblem('secret-lost', 'boot');
  };
  // `state-loss-risk` (Real-problem events): once per server start, as soon as there is a ledger and an owner. This
  // start follows a restore from a local snapshot and no copy exists off this machine. The floor then requires a no
  // (or an unanswered offer). Its own flag, so the secret check above keeps its own timing.
  let restoreCheckDone = false;
  const checkRestoreOnce = (): void => {
    if (restoreCheckDone || !deps.ledger() || pageOwner() === null) return;
    restoreCheckDone = true;
    const on = reoffersOn();
    const fail = (what: string, err: unknown): void => report(what, err, 'This start is not checked; the next start is.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
    // The marker is read and cleared even with the switch off, so turning it on later never digs up an old restore.
    const marker = readRestoreMarker(deps.stateDir);
    if (!marker) return;
    try {
      clearRestoreMarker(deps.stateDir);
    } catch (err) { // @silent-fallback-ok — reported; a marker left behind is read again at most once per start, and the daily dedupe holds
      fail('Clear the restore marker', err);
    }
    const nowMs = deps.now?.() ?? Date.now();
    if (!on || nowMs - Date.parse(marker.at) >= EVENT_FRESH_MS) return;
    try {
      const backedUp = readSetupStates(deps.stateDir)['github-state-backup']?.verified?.result === 'pass';
      const otherMachines = deps.otherMachineCount?.() ?? 0;
      if (!backedUp && otherMachines === 0) handle.recordProblem('state-loss-risk', 'restore');
    } catch (err) { // @silent-fallback-ok — reported through fail()
      fail('Check for an off-machine copy after a restore', err);
    }
  };
  // `address-repeatedly-down`: the tunnel reports each outage its own self-heal gave up on. The times are kept per
  // machine (an address belongs to one machine), so a restart doesn't forget the day's count.
  handle.recordAddressOutage = (): void => {
    try {
      if (!reoffersOn()) return;
      const file = path.join(deps.stateDir, 'state', 'recommended-service-setup', 'address-outages.json');
      let times: number[] = [];
      try {
        const raw: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (Array.isArray(raw)) times = raw.filter((t): t is number => typeof t === 'number');
      } catch { /* @silent-fallback-ok — no file yet means no outages counted yet */ }
      const next = noteOutage(times, deps.now?.() ?? Date.now());
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
      try {
        fs.writeFileSync(tmp, JSON.stringify(next.times));
        fs.renameSync(tmp, file);
      } catch (err) {
        try { if (fs.existsSync(tmp)) SafeFsExecutor.safeUnlinkSync(tmp, { operation: 'address-outages-atomic-cleanup' }); } catch { /* @silent-fallback-ok — best-effort temp cleanup; the write error is reported below */ }
        throw err;
      }
      if (next.problem) handle.recordProblem('address-repeatedly-down', 'tunnel');
    } catch (err) { // @silent-fallback-ok — reported; a problem signal never breaks its source
      report('Count an address outage', err, 'This outage is not counted; the next one is.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
    }
  };
  // `provider-exhausted`: sampled on each regular check; the run of "every door down" is kept per machine, so a
  // restart in the middle of an outage doesn't forget it began.
  const sampleDoors = (): void => {
    if (!reoffersOn() || !deps.everyDoorDown) return;
    try {
      const file = path.join(deps.stateDir, 'state', 'recommended-service-setup', 'doors-down.json');
      let state: DoorsDownState = EMPTY_DOORS_DOWN;
      try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<DoorsDownState>;
        state = { downSince: typeof raw.downSince === 'number' ? raw.downSince : null, counted: raw.counted === true, episodes: Array.isArray(raw.episodes) ? raw.episodes.filter((t): t is number => typeof t === 'number') : [] };
      } catch { /* @silent-fallback-ok — no file yet means no outage has been seen */ }
      const next = noteDoorsSample(state, deps.everyDoorDown(), deps.now?.() ?? Date.now());
      if (JSON.stringify(next.state) === JSON.stringify(state)) return;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + '.tmp', JSON.stringify(next.state));
      fs.renameSync(file + '.tmp', file);
      if (next.problem) handle.recordProblem('provider-exhausted', 'pool');
    } catch (err) { // @silent-fallback-ok — reported; a problem signal never breaks the regular check
      report('Check whether every AI provider is out', err, 'This check is not counted; the next one is.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
    }
  };
  // `provider-exhausted` with no address (spec, "With every door down"): the yes page can't be reached, so an
  // address comes first. Once per problem, and only while Tailscale is unanswered, the person gets Tailscale with
  // an owner-only Yes button (the first list's address-service button); the problem itself stays waiting and asks
  // with its yes link once there is an address. Not a re-offer of Tailscale, so it never touches a no.
  const addressFirstFile = (): string => path.join(deps.stateDir, 'state', 'recommended-service-setup', 'address-first.json');
  const maybeAddressFirst = async (rows: readonly ReofferRow[], facts: ReofferFacts, nowMs: number): Promise<void> => {
    if (!deps.sendOfferList) return;
    const tailscale = catalog.find((r) => r.id === 'tailscale');
    if (!tailscale?.wayIn || !isServiceAvailable(tailscale) || deps.ledger()?.effective('tailscale').choice !== 'unset') return;
    let sent: string[] = [];
    try { const raw: unknown = JSON.parse(fs.readFileSync(addressFirstFile(), 'utf8')); if (Array.isArray(raw)) sent = raw.filter((x): x is string => typeof x === 'string'); } catch { /* @silent-fallback-ok — none sent yet */ }
    const event = rows.find((r) => r.state === 'event' && r.kind === 'provider-exhausted' && !sent.includes(r.eventId) && eventBlock(r, rows, catalog, facts, nowMs) === null);
    if (!event) return;
    const nonce = newOfferNonce();
    const text = [
      PROBLEM_KINDS['provider-exhausted']!.why,
      "You need a private link to open the confirmation page on your phone.",
      '',
      `${tailscale.name}: ${tailscale.benefit}`,
      `What leaves this machine: ${tailscale.dataLeaves}`,
      `Cost: ${tailscale.cost}`,
      `Account: ${tailscale.account}`,
      '',
      "The button only approves the private address. You can decide about a second subscription separately.",
      "If you don't want it, there's nothing to do.",
    ].join('\n');
    let messageId: string | number | null = null;
    try {
      messageId = await deps.sendOfferList(text, [{ text: `Yes to ${tailscale.name}`, data: `rs:y:${nonce}` }]);
    } catch (err) {
      report('Offer an address first', err, 'It is tried again on the next check.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
      return;
    }
    if (messageId === null || messageId === undefined || messageId === '') return;
    try {
      taps.add([{ nonce, service: 'tailscale', action: 'yes', listId: `reoffer:${event.eventId}`, expiresAt: nowMs + OFFER_TAP_TTL_MS }]);
      fs.mkdirSync(path.dirname(addressFirstFile()), { recursive: true });
      fs.writeFileSync(addressFirstFile(), JSON.stringify([...sent, event.eventId].slice(-20)));
    } catch (err) {
      report('Record the address-first message', err, 'The button may answer "expired"; one repeat of the message is possible.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
    }
  };
  let lastReofferAttemptAt = 0;
  let reoffering = false;
  const maybeReoffer = async (ledger: RecommendedServicesLedger, nowMs: number): Promise<void> => {
    if (reoffering || !reoffersOn() || !reach()) return;
    const app = deps.appOffer?.();
    const owner = deps.owner() ?? (app ? 'owner' : null);
    if (!app && !deps.sendOfferList) return;
    if (owner === null) return;
    if (nowMs - lastReofferAttemptAt < OFFER_RESEND_AFTER_MS) return;
    reoffering = true;
    try {
      const rows = followUps(ledger, owner);
      const firstOwner = offerOwner(ledger) ?? owner;
      const facts: ReofferFacts = {
        choice: (service) => ledger.effective(service),
        offer: (service) => ledger.offerState(service, firstOwner, nowMs),
        offeredAt: (service) => {
          const ats = ledger.offerRows(firstOwner).filter((r) => r.service === service && r.state === 'offered').map((r) => Date.parse(r.at));
          return ats.length ? Math.max(...ats) : null;
        },
      };
      // A second AI subscription is said yes to on the confirm page, which needs an address. With none, that
      // problem waits (it stays fresh for 30 days) rather than sending a yes nobody can reach; others go ahead.
      const providerBase = deps.linkBase?.(true);
      const noAddress = !providerBase;
      const providerWaiting = rows.some(r => r.kind === 'provider-exhausted');
      const holdProvider = providerWaiting && (!!deps.providerNoticeOpen?.() || offering ||
        nowMs - (ledger.lastListAt(firstOwner) ?? -Infinity) < OFFER_RESEND_AFTER_MS);

      const decision = nextReoffer(rows, catalog, facts, nowMs, { hold: (r) => (noAddress || holdProvider) && r.kind === 'provider-exhausted' });
      if (decision.action === 'none') {
        if (decision.why === 'nothing-waiting' && providerWaiting && noAddress && !holdProvider &&
            !rows.some(r => r.state === 'offered' && nowMs - Date.parse(r.at) < REOFFER_DAILY_WINDOW_MS)) {
          await maybeAddressFirst(rows, facts, nowMs);
        }
        return;
      }
      lastReofferAttemptAt = nowMs;
      let pending: ReofferRow;
      if (decision.action === 'resume') {
        pending = decision.pending;
      } else {
        try {
          pending = ledger.recordReofferPending(decision.event);
        } catch (err) { // @silent-fallback-ok — reported through report(), and nothing is sent on this path
          report('Reserve the re-offer', err, 'Nothing was sent; the next check tries again.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
          return;
        }
      }
      const row = catalog.find((r) => r.id === pending.service);
      if (!row) return;
      const deliveredBefore = rows.filter((r) => r.state === 'offered' && r.kind === pending.kind && r.service === pending.service).length;
      const text = renderReoffer(pending.kind, row, { linkBase: (pending.kind === 'provider-exhausted' ? providerBase : deps.linkBase?.()) ?? null, choice: ledger.effective(row.id).choice, deliveredBefore });
      let messageId: string | number | null = null;
      try {
        if (!pending.eventRef) return;
        const receiptKey = 'reoffer-' + pending.eventRef;
        messageId = deps.appListReceipt?.(receiptKey) ??
          (app ? app.send(text, receiptKey) : await deps.sendOfferList!(text, []));
      } catch (err) {
        report(`Re-offer ${row.name}`, err, 'The re-offer stays reserved and is sent again later.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
        return;
      }
      if (messageId === null || messageId === undefined || messageId === '') return;
      try {
        ledger.recordReofferDelivered(pending, messageId);
        featureEvidence.record('recommendedServices.reoffers', { kind: 'fired', reason: `asked again: ${pending.kind}` });
      } catch (err) {
        report('Record the delivered re-offer', err, 'The re-offer was sent; the record is missing, so one repeat is possible.', 'RecommendedServices.reoffer', 'No re-offer goes out on this path; the choice is unchanged.');
      }
    } finally {
      reoffering = false;
    }
  };
  const reconcileAndOffer = async (): Promise<void> => {
    await reconcile();
    const watched = deps.ledger();
    if (watched) watchDeclines(watched);
    admitExistingOwner();
    checkSecretsOnce();
    checkRestoreOnce();
    sampleDoors();
    const ledger = deps.ledger();
    if (ledger) await maybeOfferList(ledger, deps.now?.() ?? Date.now());
    if (ledger) await maybeReoffer(ledger, deps.now?.() ?? Date.now());
  };
  deps.onReady?.(reconcileAndOffer);
  // A sender that saw its credential refused asks for the re-check now (Self-Heal Before Notify), not tomorrow.
  handle.requestRecheck = (service: string) => {
    // The epoch, so the next tick checks now (an absent stamp only starts the clock).
    updateSetupState(deps.stateDir, service, { lastRecheckAt: new Date(0).toISOString() });
    void reconcile().catch((err) => report(`Re-check ${service} after a refused credential`, err, 'The next regular check tries again.'));
  };

  const ledgerOr503 = (res: Response): RecommendedServicesLedger | null => {
    const ledger = deps.ledger();
    if (!ledger) res.status(503).json(storageErrorResponse({ error: 'recommended-services-unavailable', detail: 'Choices cannot be saved on this machine yet, because it has no machine identity.' }, deps.stateDir));
    return ledger;
  };

  router.get('/recommended-services', (_req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    const owner = offerOwner(ledger);
    const services = catalog.map((row) => {
      const { id, setupRecipe: _setupRecipe, ...text } = row;
      const state = readSetupStates(deps.stateDir)[id];
      return { ...text, ...ledger.effective(id), available: isServiceAvailable(row), grantedHere: ledger.activeGrant(id, ledger.machineId()) !== null, ...setupView(state),
        offered: owner !== null && ledger.offerState(id, owner) === 'offered', inUse: !!state?.inUse };
    });
    const first = readDeliveredFirstResult(deps.stateDir);
    res.json({ services, offersLive: offersLive(), migrationComplete: isMigrationComplete(deps.stateDir, owner ?? undefined), firstResult: first?.carrier === 'app' ? { carrier: first.carrier, at: first.at, messageId: first.messageId } : first, replicating: ledger.isReplicating(), ...(approvalLinksOn() ? { confirmStats: confirmStats.report() } : {}) });
  });

  /** Asks for nothing and grants nothing: it only stops this session being restarted, so it needs no PIN. */
  // What one service needs, or a line for every open one ("show all"), in the owner's own conversation. The person
  // asked in chat, so the agent calls this; what leaves the machine and the cost stand beside the yes. It approves nothing.
  router.post('/recommended-services/show', async (req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    const id = (req.body as { service?: unknown } | undefined)?.service;
    const rows = catalog.filter((row) => isServiceAvailable(row) && (id === undefined ? ledger.effective(row.id).choice === 'unset' : row.id === id));
    if (id !== undefined && !rows.length) {
      res.status(404).json({ error: 'unknown-service' });
      return;
    }
    const owner = offerOwner(ledger);
    if (owner === null || !reach()) {
      res.status(409).json({ error: owner === null ? 'no-owner' : 'cannot-reach-you' });
      return;
    }
    const nowMs = deps.now?.() ?? Date.now();
    if (nowMs - lastShownAt < SHOW_EVERY_MS) {
      res.status(429).json({ error: 'too-soon', retryAfterSeconds: Math.ceil((lastShownAt + SHOW_EVERY_MS - nowMs) / 1000) });
      return;
    }
    if (!rows.length) {
      res.json({ sent: false, reason: 'nothing-open' });
      return;
    }
    lastShownAt = nowMs;
    const listId = newListId();
    const linkBase = deps.linkBase?.() ?? null;
    const app = deps.appOffer?.();
    const rendered = id === undefined ? { text: renderAllOffers(rows), buttons: [], taps: [] }
      : renderOfferList(rows, { listId, linkBase, hasAddress: linkBase !== null, now: nowMs, app: !!app });
    try {
      const messageId = app ? app.send(rendered.text, listId) : await deps.sendOfferList?.(rendered.text, rendered.buttons);
      if (!messageId) {
        res.status(502).json({ error: 'not-sent' });
        return;
      }
      // Sent is sent: a failing write below must not make the agent send it again.
      try {
        if (!app) taps.add(rendered.taps);
      } catch (err) {
        report('Keep the buttons of the shown service', err, 'The message arrived; its buttons do not work, the page does.');
      }
      try {
        // What the person has just seen is not offered again as news. This is no yes and no no.
        for (const { id: service } of rows) if (ledger.offerState(service, owner, nowMs) !== 'offered') ledger.recordOfferDelivered({ service, owner, listId, messageId });
      } catch (err) {
        report('Record what was shown', err, 'The message arrived; the same service may be offered once more.');
      }
      res.json({ sent: true, services: rows.map((row) => row.id) });
    } catch (err) {
      report('Show what a service needs', err, 'The person can still open the dashboard.');
      res.status(502).json({ error: 'not-sent' });
    }
  });

  router.post('/recommended-services/:id/hold', (req, res) => {
    const row = catalog.find((r) => r.id === req.params.id);
    if (!row || !recipeFor(row)) {
      res.status(404).json({ error: 'no-recipe' });
      return;
    }
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    res.json({ held: !!updateSetupState(deps.stateDir, req.params.id, { held: true }).held });
  });

  router.post('/recommended-services/:id/no', (req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    if (!RECOMMENDED_SERVICE_IDS.includes(req.params.id)) {
      res.status(404).json({ error: 'unknown-service' });
      return;
    }
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    const { reason = 'none', shutdown = false } = (req.body ?? {}) as { reason?: unknown; shutdown?: unknown };
    if (!NO_REASONS.includes(reason as NoReason)) {
      res.status(400).json({ error: 'invalid-reason', valid: NO_REASONS });
      return;
    }
    if (typeof shutdown !== 'boolean') {
      res.status(400).json({ error: 'invalid-shutdown' });
      return;
    }
    if (!deps.checkPin(req, res)) return;
    try {
      ledger.recordNo({ service: req.params.id, reason: reason as NoReason, shutdown: shutdown ? 'authorized' : 'none', origin: 'owner-surface' });
      watchDeclines(ledger);
    } catch {
      res.status(503).json(storageErrorResponse({ error: 'recommended-services-unavailable', detail: 'That choice could not be saved. Nothing changed.' }, deps.stateDir));
      return;
    }
    // Open pages refuse this no anyway through their list of known nos. This only tidies up.
    try {
      tokens.invalidateService(req.params.id);
      taps.invalidateService(req.params.id);
    } catch { /* @silent-fallback-ok — nosAtOpen still voids every open page; a stale button sees the no and answers "already answered" */ }
    const before = readSetupStates(deps.stateDir)[req.params.id];
    endSetup(req.params.id);
    const row = catalog.find((r) => r.id === req.params.id);
    if (shutdown && row) void stopService(row, before);
    res.json({ ...ledger.effective(req.params.id), switchingOff: shutdown });
  });

  /** Opening the page mints its token. Carries only catalog text, and the token alone grants nothing. */
  router.get('/recommended-services/:id/confirm', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    const row = catalog.find((r) => r.id === req.params.id);
    if (!row) {
      res.status(404).json({ error: 'unknown-service' });
      return;
    }
    if (!isServiceAvailable(row)) {
      res.status(409).json({ error: 'not-available' });
      return;
    }
    // A PIN box the server would refuse is never shown, because the PIN would already have travelled.
    if (deps.pinEntryRefused?.(req)) {
      res.status(403).json({ error: 'insecure-connection' });
      return;
    }
    const owner = pageOwner();
    if (!owner) {
      res.status(409).json({ error: 'no-owner' });
      return;
    }
    // SEC-135: an owner open has its own allowance and a protected token; everyone else's open is unchanged.
    const ownerOpen = approvalLinksOn() && deps.ownerOpen?.(req) === true;
    if (ownerOpen && !tokens.mayMint({ protected: true })) {
      res.status(429).json({ error: 'too-many-pages', retryAfterSeconds: tokens.mintRefillSeconds({ protected: true }) });
      return;
    }
    if (!ownerOpen && !tokens.mayMint()) {
      if (!mintLimitReported) {
        mintLimitReported = true;
        DegradationReporter.getInstance().report({
          feature: 'RecommendedServices.confirmPage',
          primary: 'Open a service confirm page',
          fallback: 'The page says to wait a minute. No token is written.',
          reason: 'The page is being opened faster than a person could, which needs no credential.',
          impact: 'While this lasts, the owner cannot open the page to say yes or no.',
        });
      }
      res.status(429).json(approvalLinksOn() ? { error: 'too-many-pages', retryAfterSeconds: tokens.mintRefillSeconds() } : { error: 'too-many-pages' });
      return;
    }
    let minted: { token: string; expiresAt: number };
    try {
      // A page opened for a service the owner was offered, and has not answered, answers that offer.
      const origin = ledger.effective(row.id).choice === 'unset' && ledger.offerState(row.id, offerOwner(ledger) ?? owner) === 'offered' ? 'first-offer' : 'person-asked';
      const binding: import('../recommended/confirmTokens.js').ConfirmBinding = { service: row.id, owner, targetMachine: ledger.machineId(), offerTextHash: offerTextHash(row), origin, nosAtOpen: ledger.knownNoIds(row.id) };
      minted = approvalLinksOn() ? tokens.mint(binding, { protected: ownerOpen }) : tokens.mint(binding);
      if (ownerOpen) confirmStats.recordOwnerOpen();
    } catch (err) {
      if (err instanceof ConfirmTokensFullError) {
        // Every live page for this service is an owner page: refuse rather than push one out. Only an
        // owner open is told why (its page shows the "still active" message); anyone else gets the plain refusal.
        res.status(429).json(ownerOpen ? { error: 'too-many-pages', allProtected: true } : { error: 'too-many-pages' });
        return;
      }
      res.status(503).json({ error: 'recommended-services-unavailable' });
      return;
    }
    const { name, benefit, dataLeaves, cost, account, backup } = row;
    const state = readSetupStates(deps.stateDir)[row.id];
    // The page offers "switch it off" only where this machine's own setup made the service work; a service the
    // person already had is named as theirs. It also says when a yes can't be taken here.
    const workingHere = state?.verified?.result === 'pass' && !state.stopped;
    // A recipe that keeps a copy elsewhere says on the page how many secrets it would copy. SEC-129: this answer
    // is reachable before any sign-in, so it carries only the COUNT; the names come from the PIN-checked
    // `answer: 'names'` on the POST below. Values never reach a page.
    const copiesCount = recipeFor(row)?.listsCopies ? (deps.readSecretNames?.() ?? []).length : undefined;
    // Email asks the owner to type the one address it will ever send to, and later takes the proof email's code here.
    const emailFields = row.id === 'email' ? {
      asksRecipient: true,
      // Shape A's recipient is the Resend account's own address: a different one means a new setup.
      recipientFixed: readEmailCredential(deps.readSecret(EMAIL_SECRET))?.shape === 'A' && !!deps.readSecret(EMAIL_RECIPIENT_SECRET),
      awaitingCode: !!deps.email && deps.readSecret(EMAIL_RECIPIENT_SECRET) !== null && !deps.email.proven().proven && readEmailCredential(deps.readSecret(EMAIL_SECRET))?.shape !== 'B' && !!deps.readSecret(EMAIL_SECRET),
    } : {};
    res.json({ service: row.id, name, benefit, dataLeaves, cost, account, backup,
      ...(row.id === 'second-ai-door' && deps.doorAccount ? { reviewProvider: true } : {}), canSetUp: reach(row.id), workingHere, switchOffHere: workingHere && setupDidIt(recipeFor(row)?.secretName ?? null, state), ...(copiesCount !== undefined ? { copiesCount } : {}), ...emailFields, ...minted });
  });

  router.post('/recommended-services/:id/confirm', (req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    const row = catalog.find((r) => r.id === req.params.id);
    if (!row) {
      res.status(404).json({ error: 'unknown-service' });
      return;
    }
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    const { token, answer, reason = 'none', shutdown = false, recipient: rawRecipient } = (req.body ?? {}) as { token?: unknown; answer?: unknown; reason?: unknown; shutdown?: unknown; recipient?: unknown };
    // Email's yes carries the one address mail will ever go to, typed by the owner here (never by a session).
    const recipient = row.id === 'email' && answer === 'yes' ? normalizeRecipient(rawRecipient) : null;
    if (row.id === 'email' && answer === 'yes' && !recipient) {
      res.status(400).json({ error: 'invalid-recipient' });
      return;
    }
    if (recipient && readEmailCredential(deps.readSecret(EMAIL_SECRET))?.shape === 'A') {
      const current = deps.readSecret(EMAIL_RECIPIENT_SECRET);
      if (current && current !== recipient) {
        res.status(409).json({ error: 'recipient-is-the-account' });
        return;
      }
    }
    if (typeof token !== 'string' || !token || token.length > 128) {
      res.status(400).json({ error: 'token-refused' });
      return;
    }
    if (answer === 'provider' && row.id === 'second-ai-door') {
      if (!tokens.isLive(token, row.id)) { res.status(409).json({ error: 'token-refused' }); return; }
      if (!confirmPinPasses(req, res)) return;
      const selected = candidate();
      if (!selected) { res.status(409).json({ error: 'text-changed' }); return; }
      for (const key of previews.keys()) if (!tokens.isLive(key, row.id)) previews.delete(key);
      const reviewId = newOfferNonce();
      previews.set(token, { ...selected, reviewId });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ reviewId, provider: DOOR_NAMES[selected.door], account: selected.account });
      return;
    }
    if (answer !== 'yes' && answer !== 'no' && answer !== 'names') {
      res.status(400).json({ error: 'invalid-answer' });
      return;
    }
    // SEC-129: the names of the secrets a copying service would copy, for an open page with the PIN. It needs
    // the same live token and PIN as an answer, never spends the token, and changes nothing.
    if (answer === 'names') {
      if (!recipeFor(row)?.listsCopies) {
        res.status(404).json({ error: 'no-copies' });
        return;
      }
      if (!tokens.isLive(token, row.id)) {
        res.status(409).json({ error: 'token-refused' });
        return;
      }
      if (!confirmPinPasses(req, res)) return;
      res.setHeader('Cache-Control', 'no-store');
      res.json({ copies: deps.readSecretNames?.() ?? [] });
      return;
    }
    if (!NO_REASONS.includes(reason as NoReason)) {
      res.status(400).json({ error: 'invalid-reason', valid: NO_REASONS });
      return;
    }
    if (typeof shutdown !== 'boolean') {
      res.status(400).json({ error: 'invalid-shutdown' });
      return;
    }
    // A PIN is only looked at for a real, live request, so this route can't test PIN guesses for
    // anyone who hasn't a page open, and a mistyped PIN doesn't spend the token.
    if (!isServiceAvailable(row) && answer === 'yes') {
      res.status(409).json({ error: 'not-available' });
      return;
    }
    // Setup talks to the person from this machine. Refused before the token is spent, so the page works again once it can.
    if (answer === 'yes' && !reach(row.id)) {
      res.status(409).json({ error: 'cannot-reach-you' });
      return;
    }
    if (!tokens.isLive(token, row.id)) {
      res.status(409).json({ error: 'token-refused' });
      return;
    }
    if (!confirmPinPasses(req, res)) return;
    const selected = previews.get(token);
    previews.delete(token);
    if (answer === 'yes' && row.id === 'second-ai-door' && deps.doorAccount) {
      const current = candidate();
      if (!selected || req.body?.reviewId !== selected.reviewId || !current || current.door !== selected.door || current.account !== selected.account) {
        res.status(409).json({ error: 'text-changed' });
        return;
      }
    }
    const binding = tokens.consume(token, row.id);
    if (!binding) {
      res.status(409).json({ error: 'token-refused' });
      return;
    }
    // A no never needs the page to be current: refusing it over changed text would keep a service
    // the person just declined. It stops offers and voids grants. It switches a running service off
    // only when the person ticked that too, which this PIN-checked page is the place to confirm.
    if (answer === 'no') {
      try {
        ledger.recordNo({ service: row.id, reason: reason as NoReason, shutdown: shutdown ? 'authorized' : 'none', origin: 'owner-surface', offerTextHash: binding.offerTextHash });
        watchDeclines(ledger);
      } catch {
        res.status(503).json(storageErrorResponse({ error: 'recommended-services-unavailable', detail: 'That choice could not be saved. Nothing changed.' }, deps.stateDir));
        return;
      }
      try {
        tokens.invalidateService(row.id);
        taps.invalidateService(row.id);
      } catch { /* @silent-fallback-ok — nosAtOpen still voids every open page; a stale button sees the no and answers "already answered" */ }
      const before = readSetupStates(deps.stateDir)[row.id];
      endSetup(row.id);
      if (shutdown) void stopService(row, before);
      res.json({ ...ledger.effective(row.id), switchingOff: shutdown });
      return;
    }
    const refusal = binding.offerTextHash !== offerTextHash(row) ? 'text-changed'
      : ledger.knownNoIds(row.id).some((id) => !binding.nosAtOpen.includes(id)) ? 'no-since-open'
        : binding.owner !== pageOwner() ? 'wrong-owner'
          : binding.targetMachine !== ledger.machineId() ? 'wrong-machine'
            : null;
    if (refusal) {
      res.status(409).json({ error: refusal });
      return;
    }
    // A second tab or an old link must not write a second yes, approval and commitment. A yes to new
    // text, or from a new owner, is a fresh consent and gets its own row.
    let recipientHash: string | undefined;
    if (recipient) {
      const hash = deps.emailRecipientHash?.(recipient) ?? null;
      if (!hash) {
        res.status(503).json({ error: 'recommended-services-unavailable' });
        return;
      }
      recipientHash = hash;
      try {
        const before = deps.readSecret(EMAIL_RECIPIENT_SECRET);
        deps.writeSecret(EMAIL_RECIPIENT_SECRET, recipient);
        if (before !== recipient) deps.onEmailRecipientChanged?.();
      } catch {
        res.status(503).json(storageErrorResponse({ error: 'recommended-services-unavailable', detail: 'That choice could not be saved. Nothing changed.' }, deps.stateDir));
        return;
      }
    }
    const already = ledger.activeGrant(row.id, binding.targetMachine);
    if (!selected && already && already.offerTextHash === binding.offerTextHash && already.principal === binding.owner && already.recipientHash === recipientHash) {
      // The only thing a repeat yes changes: it lifts a hold, because the person has now asked again.
      if (readSetupStates(deps.stateDir)[row.id]?.held) {
        liftHold(row.id);
        clearStop(row.id);
        void beginSetup(row);
      }
      res.json(ledger.effective(row.id));
      return;
    }
    if (!applyYes(ledger, row, { origin: binding.origin, offerTextHash: binding.offerTextHash, grantMachine: binding.targetMachine, principal: binding.owner, ...(recipientHash ? { recipientHash, timezone: deps.emailTimezone?.() ?? 'UTC' } : {}) }, selected)) {
      res.status(503).json(storageErrorResponse({ error: 'recommended-services-unavailable', detail: 'That choice could not be saved. Nothing changed.' }, deps.stateDir));
      return;
    }
    res.json(ledger.effective(row.id));
  });

  /** The session's way to report it's finished. Only the recipe's own check can say so. */
  router.post('/recommended-services/:id/verify', async (req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    const row = catalog.find((r) => r.id === req.params.id);
    if (!row) {
      res.status(404).json({ error: 'unknown-service' });
      return;
    }
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    const recipe = recipeFor(row);
    if (!recipe) {
      res.status(409).json({ error: 'no-recipe' });
      return;
    }
    if (!ledger.activeGrant(row.id, ledger.machineId())) {
      res.status(409).json({ error: 'not-granted-here' });
      return;
    }
    try {
      const scope = setupScope(row.id);
      if (scope.reviewed && !scope.authorized()) {
        res.status(409).json({ error: 'review-required' });
        return;
      }
      const outcome = await recipe.verify(scope.inputs);
      // A no can land during the call. It wins, and nothing is recorded.
      if (!ledger.activeGrant(row.id, ledger.machineId())) {
        res.status(409).json({ error: 'not-granted-here' });
        return;
      }
      if (scope.reviewed && !scope.authorized()) {
        res.status(409).json({ error: 'review-required' });
        return;
      }
      recordVerify(row.id, outcome, false);
      res.json(outcome);
    } catch (err) {
      report(`Verify ${row.id}`, err, 'The check could not run.');
      res.status(503).json({ error: 'verify-failed' });
    }
  });

  /**
   * The session's way to run a recipe's proof by action (email's proof mail). Its answer is the session's to read;
   * only verify records a pass.
   */
  router.post('/recommended-services/:id/prove', async (req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    const row = catalog.find((r) => r.id === req.params.id);
    const recipe = row ? recipeFor(row) : null;
    if (!row || !recipe) {
      res.status(404).json({ error: 'no-recipe' });
      return;
    }
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    if (!recipe.prove) {
      res.status(409).json({ error: 'no-proof-for-this-service' });
      return;
    }
    if (!ledger.activeGrant(row.id, ledger.machineId())) {
      res.status(409).json({ error: 'not-granted-here' });
      return;
    }
    try {
      res.json(await recipe.prove(recipeDeps()));
    } catch (err) {
      report(`Prove ${row.id}`, err, 'The proof could not run.');
      res.status(503).json({ error: 'prove-failed' });
    }
  });

  /** The session's way to have this server write the copy a recipe keeps elsewhere. Returns names, never values. */
  router.post('/recommended-services/:id/sync', async (req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    const row = catalog.find((r) => r.id === req.params.id);
    const recipe = row ? recipeFor(row) : null;
    if (!row || !recipe) {
      res.status(404).json({ error: 'no-recipe' });
      return;
    }
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    if (!recipe.sync) {
      res.status(409).json({ error: 'no-copy-for-this-service' });
      return;
    }
    if (!ledger.activeGrant(row.id, ledger.machineId())) {
      res.status(409).json({ error: 'not-granted-here' });
      return;
    }
    try {
      const outcome = await syncCopy(row);
      if (!outcome) {
        res.status(409).json({ error: 'no-copy-for-this-service' });
        return;
      }
      res.status(outcome.ok ? 200 : 503).json(outcome);
    } catch {
      // A fixed reason: the CLI's own error text can carry a command line.
      report(`Write the ${row.name} copy`, new Error('the copy could not be written'), 'The copy was not written.');
      res.status(503).json({ error: 'sync-failed' });
    }
  });

  /** Stores the one secret a recipe names, so a session never improvises where a key goes. */
  router.post('/recommended-services/:id/key', async (req, res) => {
    const ledger = ledgerOr503(res);
    if (!ledger) return;
    const row = catalog.find((r) => r.id === req.params.id);
    const recipe = row ? recipeFor(row) : null;
    if (!row || !recipe) {
      res.status(404).json({ error: 'no-recipe' });
      return;
    }
    if (req.headers['x-instar-request'] !== '1') {
      res.status(403).json({ error: 'X-Instar-Request: 1 required' });
      return;
    }
    if (!ledger.activeGrant(row.id, ledger.machineId())) {
      res.status(409).json({ error: 'not-granted-here' });
      return;
    }
    const secretName = recipe.secretName;
    // Telegram keeps no named secret: its bot token and chat id become this agent's messaging entry.
    if (!secretName && row.id === 'telegram' && deps.telegramSetup) {
      const token = typeof req.body === 'string' ? req.body.trim() : '';
      const chatId = typeof req.headers['x-telegram-chat-id'] === 'string' ? req.headers['x-telegram-chat-id'].trim() : '';
      if (!/^\d{6,12}:[A-Za-z0-9_-]{30,}$/.test(token)) {
        res.status(400).json({ error: 'invalid-value' });
        return;
      }
      if (!/^-100\d{5,15}$/.test(chatId)) {
        res.status(400).json({ error: 'invalid-chat-id', detail: 'The chat id must be a supergroup id (-100…), the one Telegram returns after topics are turned on.' });
        return;
      }
      // A Telegram the person already had is theirs: setup never replaces a working entry.
      const existing = deps.telegramSetup.configured();
      const state = readSetupStates(deps.stateDir)[row.id];
      if (existing?.enabled && !state?.absentBeforeSetup) {
        res.status(409).json({ error: 'already-held' });
        return;
      }
      // The server proves the token and group itself, so the session never puts the token in a URL; a token
      // or group Telegram refuses is never written and never restarted into.
      const probe = await deps.telegramSetup.probe(token, chatId);
      if (probe !== 'ok') {
        res.status(409).json({ error: 'telegram-refused', probe, detail: probe === 'unknown' ? 'Telegram did not answer.' : probe === 'token-refused' ? 'Telegram refused the bot token.' : probe === 'chat-unreachable' ? "The bot can't reach that group." : 'That group has no topics turned on.' });
        return;
      }
      try {
        deps.telegramSetup.write({ token, chatId });
        // Setup made this channel: the switch-off may disable it.
        updateSetupState(deps.stateDir, row.id, { signedInBySetup: true });
        await deps.telegramSetup.requestRestart('Telegram set up by the recommended-services recipe');
      } catch (err) {
        report('Store the Telegram channel', err, 'The channel was not saved.');
        res.status(503).json({ error: 'key-not-saved' });
        return;
      }
      res.json({ stored: true, restarting: true });
      return;
    }
    if (!secretName) {
      // Tailscale's sign-in is the person's own tap. A recipe that keeps no secret accepts none.
      res.status(409).json({ error: 'no-secret-for-this-service' });
      return;
    }
    // Plain text, parsed by its own route-level parser: a JSON slip here would put part of the key in a parse-error log.
    // Trimmed, then only control characters are refused: a Bitwarden master passphrase has spaces in it.
    const value = typeof req.body === 'string' ? req.body.trim() : '';
    if (!value || value.length > 4096 || /\p{Cc}/u.test(value)) {
      res.status(400).json({ error: 'invalid-value' });
      return;
    }
    // Cloudflare's value is a token and a host name together; a value the sync could not use is refused here, not stored.
    if (row.id === 'cloudflare-domain' && !parseCloudflareSecret(value)) {
      res.status(400).json({ error: 'invalid-value', detail: 'Expected JSON with "token" and a lower-case "hostname" such as agent.example.com.' });
      return;
    }
    // A fixed address the person already had (a named tunnel here before setup) is theirs: setup never replaces it.
    if (row.id === 'cloudflare-domain' && deps.cloudflare) {
      const existing = deps.cloudflare.tunnelConfigured();
      if (existing?.enabled && existing.type === 'named' && !readSetupStates(deps.stateDir)[row.id]?.absentBeforeSetup) {
        res.status(409).json({ error: 'already-held' });
        return;
      }
    }
    // A structured key (email) is checked and split by its recipe; a refusal stores nothing.
    const prepared = recipe.prepareKey?.(value, recipeDeps());
    if (prepared && 'error' in prepared) {
      res.status(400).json({ error: prepared.error });
      return;
    }
    try {
      // Live features may read a key that was already here, so a setup session never replaces one. It
      // may correct its own, until that key has passed.
      const state = readSetupStates(deps.stateDir)[row.id];
      if (deps.readSecret(secretName) && (!state?.keyStoredBySetup || state.verified?.result === 'pass')) {
        res.status(409).json({ error: 'already-held' });
        return;
      }
      if (prepared) for (const [name, v] of prepared.writes) deps.writeSecret(name, v);
      else deps.writeSecret(secretName, value);
      updateSetupState(deps.stateDir, row.id, { keyStoredBySetup: true });
    } catch (err) {
      report(`Store the key for ${row.id}`, err, 'The key was not saved.');
      res.status(503).json({ error: 'key-not-saved' });
      return;
    }
    res.json({ stored: true });
  });
  return handle;
}
