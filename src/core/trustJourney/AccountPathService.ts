/**
 * The account-path approval, run by the serving-lease holder (trust-journey decisions 5 and 13).
 *
 * The agent proposes an exact change. The server writes the request card, sends it into the
 * person's own direct chat, and waits. Only a platform receipt from the adapter's own inbound path,
 * replying `approve <code>` to that card from the person's account under a current acceptance, is
 * consumed. In Telegram the card has two buttons, Approve and Not now, and stands in the conversation the request came
 * from; where others read along and something private is shown, it stands in the private chat instead. Consumption is recorded durably first; then the proof is issued and the change applied
 * through its owner; then the person gets a threaded reply carrying the disclosure.
 */
import crypto from 'node:crypto';
import { newApprovalCode, acceptanceStatement, isAcceptanceReply, parseApproveCommand, receiptApproves, renderRequestCard, tapAnswers, parseCardTap, parseConsentTap, consentCard, APPROVE_TAP_PREFIX, NOT_NOW_TAP_PREFIX, AGAIN_TAP_PREFIX, CONSENT_TAP_PREFIX, DISCLOSURE,
  deviceApprovalDisclosure, SET_UP_APPROVALS_TEXT, UNKNOWN_OUTCOME_TEXT,
  type AdapterKind, type Receipt, type RequestRecord } from './accountPath.js';
import { trustGrantProofSubject } from '../../data/effect-kinds.js';
import { issueOperatorProofFromConsumedReceipt, proposalHashOf, type OperatorProof } from '../TrustRaiseGuard.js';
import { openRequestCap, PR_DESCRIPTION_TUNING_DEFAULTS } from './prDescriptionTuning.js';
import { recordConversation } from './TrustJourneyStore.js';
import { AGAIN_LABEL, APPROVE_LABEL, CANNOT_ASK_AGAIN, NOT_NOW_LABEL, NO_LONGER_NEEDED, NOT_APPROVED, TIME_RAN_OUT, OTHERS_READ_BUTTON, OTHERS_READ_TEXT, approvedText, cardLines, cleanReason, FAILED_TEXT, settledText, statedAction, typedValues, type CardWords, type StatedAction } from './requestCard.js';
import { TASK_STEP_TOOL } from './taskStep.js';
import type { DeviceAcceptanceRecord, TrustChange, TrustJourneyStore } from './TrustJourneyStore.js';

/**
 * A paired device as the trust journey reads it (app-trust-approval §A): read fresh from the device
 * registry on every check, never from a request body.
 */
export interface DeviceSnapshot {
  deviceId: string;
  name: string | null;
  /** An active owner device whose device key is not revoked. */
  active: boolean;
  /** The device key's fingerprint (`deviceFingerprint`), or null. */
  keyFingerprint: string | null;
  /** SHA-256 hex of the enrolled presence key, or null when none is enrolled. */
  presenceKeyHash: string | null;
  deviceKind: 'computer' | 'phone';
  /** Paired by the Instar app on the agent's own computer: `approvedVia: 'local-install'` with a `localBinding`. */
  localInstall: boolean;
  /**
   * May take the first acceptance: the local-install device itself, or a phone that device approved
   * (the iPhone the Mac app pairs during setup when the Mac has no Touch ID; app-trust-approval §A).
   */
  firstPairing?: boolean;
  /**
   * A phone the approver-mark migration kept as an approver (mobile-approver-mark §3.6). It may take the FIRST
   * acceptance, only while no acceptance is current, signed by its own presence key: an owner whose phones were
   * paired remotely before local pairing existed otherwise has no device that can ever accept.
   */
  keptApprover?: boolean;
}

/** The device registry, seen from the trust journey. */
export interface DeviceDirectory {
  get(deviceId: string): DeviceSnapshot | null;
  /** Fresh local native owner devices; pairing permits delivery, not approval. */
  list?(): DeviceSnapshot[];
  /** A contentless push notice to the paired devices (optional; fixed wording per subject). */
  notify?(subject: 'trust-request' | 'trust-device-change', dedupeKey: string): void;
  /** False when approving from a device is switched off (`mobilePairing.trustApproval`): no device approves then. */
  enabled?(): boolean;
}

/**
 * A verified device authorization (app-trust-approval §B): built by the route only after `proven`
 * consumed the single-use `approve-widening` challenge and checked the presence signature. The
 * service never sees or consumes the challenge itself.
 */
export interface DeviceAuthorization {
  deviceId: string;
  keyFingerprint: string;
  host: string;
  requestId: string;
  proposalHash: string;
  challengeId: string;
}

export type DeviceApprovalResult =
  | { status: 'applied'; requestId: string; message: string; detail?: string }
  | { status: 'not-applied'; requestId: string; message: string }
  /** Consumed, but the outcome could not be recorded: never guessed, never retried. */
  | { status: 'unknown'; requestId: string; message: string }
  | { status: 'already-approved' | 'not-recorded' | 'not-holder' | 'refused'; reason: string; message: string };

export type DeviceAcceptanceResult =
  | { status: 'recorded'; acceptanceId: string; via: DeviceAcceptanceRecord['via']; withdrew?: string }
  | { status: 'already-accepted'; acceptanceId: string }
  | { status: 'refused' | 'not-holder' | 'not-recorded'; reason: string; message: string };

const KEY_POLICIES = new Set(['biometryCurrentSet', 'userPresence']);
/** bound-board-policy-approval row 9: recovery deadline after the consumption. */
export const BOUND_RECOVER_MS = 15 * 60_000;
/** Row 3: what the owner is told when the cards changed before the tap (nothing consumed). */
function boundStaleText(s: { detail: string; refreshed: string }): string {
  return s.refreshed ? `${s.refreshed}` : `Nothing was approved: ${s.detail}.`;
}
const HOLDER_MESSAGE = 'This machine is not the one deciding approvals right now. Try again in a moment.';

export interface CardButton { text: string; data?: string; url?: string }

/** Cards with buttons. Only Telegram has them; a port without them keeps the typed reply. */
export interface ButtonCardPort {
  /** Posts plain text with rows of buttons in one topic of the agent's own group, or (null) in the owner's private chat. */
  send(topicId: number | null, text: string, rows: CardButton[][]): Promise<{ chatId: string; messageId: string; topicId?: string } | null>;
  /** Replaces a posted card's text and its buttons; without `rows` none stay. */
  edit(chatId: string, messageId: string, text: string, rows?: CardButton[][]): Promise<boolean>;
  /** Where the request came from: a topic, a conversation that is not in Telegram ('private'), or unknown (null). */
  origin(raisedBy?: string, originConversation?: string): { topicId: number } | 'private' | null;
  /** True only when it is certain that nobody but the owner reads this topic. */
  ownerAlone(topicId: number): Promise<boolean>;
  /** The chat a topic of the agent's own belongs to. */
  groupChatOf?(topicId: string): string | null;
  /** The link that opens the private chat and hands `start` to the bot there, or null when it is not known. */
  privateLink(start: string): Promise<string | null>;
}

export interface DirectChatPort {
  /** Sends into the person's direct chat. Returns the chat id and message id, or null when it could not be delivered. */
  sendDirect(platformUserId: string, text: string): Promise<{ chatId: string; messageId: string } | null>;
  /** A threaded reply to one message in that chat. Returns false when the platform refused it. */
  replyTo(chatId: string, messageId: string, text: string): Promise<boolean>;
  cards?: ButtonCardPort;
}

/** Who asks, from where and why. `raisedBy` is absent when no session stands behind the request (a program). */
export interface ProposeOptions {
  raisedBy?: string;
  originConversation?: string;
  /** The agent's own sentence why, already given. */
  reason?: string;
  /** Its words for what happens and to what, for an action this program has none for. */
  act?: StatedAction;
  /** Passed on by another machine of this agent: where the card belongs, and that a session made the call. */
  cardPlace?: string;
  fromSession?: boolean;
  /** No session stands behind the request: the session of the conversation it belongs to is asked for the reason. */
  noSession?: true;
  /** The owner asked for this on a surface of their own (the app, the dashboard): it needs no conversation. */
  ownerSurface?: boolean;
  /** Runs on the final answer, also when the request waited for its reason first. */
  finish?: (r: ProposeResult) => Promise<ProposeResult>;
}

export interface AccountPathDeps {
  store: TrustJourneyStore;
  adapters: Partial<Record<AdapterKind, DirectChatPort>>;
  /** The owner's platform id per adapter, read only from config no route writes. */
  ownerPlatformId: (adapter: AdapterKind) => string | null;
  installationId: string;
  /** What this change would widen right now; empty means it is not a raise. */
  raisesOf: (change: TrustChange) => string[];
  /** Plain sentences the card shows, written by the server from the change. */
  /** The exact change for the record; with `shown`, the words a person reads: the request itself first, or what an approval did. */
  summarize: (change: TrustChange, shown?: ShownAs) => string[];
  /** Applies the change through its owner with the proof. Throws or returns ok:false on failure. */
  apply: (change: TrustChange, proof: OperatorProof) => Promise<{ ok: boolean; detail?: string }>;
  cardTtlDays: () => number;
  /** The words of a card, from the change alone (requestCard.ts). */
  words: (change: TrustChange, title?: string, act?: StatedAction) => CardWords;
  /** A day and hour as the owner reads it. */
  sayWhen?: (iso: string) => string;
  /** The agent's name as the owner knows it. */
  agentName: () => string;
  /** The name of the thing a change acts on, when the call only has its number (a pull request's title). */
  titleOf?: (change: TrustChange) => Promise<string | undefined>;
  /** One message to the session that asked. False when it could not be delivered. */
  tellCaller?: (raisedBy: string, text: string) => Promise<boolean>;
  /** One message to whoever works in that conversation now, or to one new session there. False when neither is possible. */
  tellWork?: (conversation: string, text: string) => Promise<boolean>;
  /** `trustJourney.telegramApproveTap`: may a Telegram card have buttons, and may a tap count. Absent: no. */
  approveTap?: () => boolean;
  /** Is this machine the serving-lease holder (absent: a single machine, always true). */
  holdsLease?: () => boolean;
  /**
   * bound-board-policy-approval (rows 3, 9): the exact-cohort check run before the consumption write, the per-kind
   * request window, the refresh after a stale tap, and this machine's id (recovery acts only on its own consumptions).
   */
  boundPolicy?: {
    preflight: (change: TrustChange) => { ok: true } | { ok: false; stale: boolean; detail: string };
    requestTtlMs: () => number;
    onStale: (req: RequestRecord & { change: TrustChange }) => Promise<string>;
    machineId: string;
  };
  /** The paired devices (app-trust-approval); absent means no device can approve. Settable later with `bindDevices`. */
  devices?: DeviceDirectory | null;
  now?: () => Date;
  log?: (event: string, detail: Record<string, unknown>) => void;
}

const sha256 = (s: string): string => crypto.createHash('sha256').update(s).digest('hex');
/** Binds one request to the words it was shown with. The change keeps its own hash, by which a repeat is recognised. */
export const cardHashOf = (proposalHash: string, reason?: string, title?: string, act?: StatedAction): string => sha256(JSON.stringify([proposalHash, reason ?? null, title ?? null, act?.act ?? null, act?.target ?? null]));
/** What "Open it" hands to the bot: it only finds a card, never answers one. */
const openToken = (requestId: string): string => sha256(`open:${requestId}`).slice(0, 32);
const OPEN_CARD = /^\/start r-([0-9a-f]{32})$/;
const conversationOf = (o: ProposeOptions): string | undefined => o.originConversation ?? o.cardPlace;

/** The exact value a proof names for a change: the same shape the trust owners hash. */
export function proofSubject(change: TrustChange): unknown {
  switch (change.kind) {
    case 'trust-grant': return trustGrantProofSubject(change.service, change.operation, change.level);
    case 'autonomy-profile': return { kind: 'autonomy-profile', from: change.from, to: change.to };
    case 'trust-recovery': return { kind: 'trust-recovery', incidentId: change.incidentId };
    // Description route: exactly what the card shows and what the dispatch checks; the title is the escaped one shown.
    // A replacement card (section 3, baseline release) also binds the earlier dispatches it releases.
    case 'pr-description-diff': return { kind: 'pr-description-diff', entries: change.entries, title: change.title, actionIdentity: change.actionIdentity, oldBodySha: change.oldBodySha, newBodySha: change.newBodySha,
      ...(change.replaces?.length ? { replaces: change.replaces } : {}),
      // Section 3: a split part binds its split, index and predecessor; a full-diff card binds the view's diff sha.
      ...(change.split ? { split: change.split } : {}), ...(change.fullDiff ? { fullDiff: change.fullDiff } : {}) };
    default: return change;
  }
}

export type ProposeResult =
  | { status: 'not-a-raise' }
  | { status: 'no-approver'; message: string; requestId?: string }
  | { status: 'not-holder'; message: string }
  | { status: 'awaiting-acceptance' | 'sent'; requestId: string; code: string; expiresAt: string; deduped?: boolean; via?: 'chat' | 'device'; message?: string;
      /** The description route spec, section 4: a description card's caller closure capability, returned only in the answer to the caller's own request. */
      callerCapability?: string }
  | { status: 'undelivered' | 'delivery-unconfirmed'; message: string; requestId?: string }
  | { status: 'not-recorded'; message: string }
  | { status: 'too-large' | 'too-many-open' | 'too-many-undelivered' | 'withdrawn-recently'; message: string }
  /** No card yet: the agent first says in one sentence why (`answerReason` with this `ask`). */
  | { status: 'needs-reason'; ask: string; message: string }
  /** No card: it is not known which conversation asked, or the owner already said "Not now". */
  | { status: 'no-origin' | 'declined' | 'unclear'; message: string }
  /** Description route: a description diff that does not fit a card, and a description that could not be read. */
  | { status: 'too-large-change' | 'baseline-unreadable' | 'baseline-taken' | 'no-change' | 'handover-pending'; message: string }
  /** Round 8: a description request the server could not make durable, refused with its reason (never held in memory). */
  | { status: 'not-kept'; reason: 'too-large-to-keep' | 'waiting-full' | 'not-recorded'; message: string }
  /** SEC-162: a settings change asked on a machine that does not hold the lease. An approval is
   *  consumed and applied on the holder, so it would change the holder's settings, not this machine's. */
  | { status: 'other-machine'; message: string };

/** `settled`: the request is over, so its effect may no longer be readable. `approved`: the sentence after a yes. */
/** `whole`: for the paired app, whose Face ID confirms exactly what it shows, the exact change follows the plain words. */
export interface ShownAs { whole?: boolean; reason?: string; title?: string; act?: StatedAction; settled?: boolean; approved?: 'may' | 'done' }
/** What the words of a request are rebuilt from. */
type ShownRequest = { change?: TrustChange; proposalHash: string; requestId: string; status?: RequestRecord['status']; cardReason?: string; cardTitle?: string; cardAct?: StatedAction; cardHash?: string };

/** The card's change lines may not exceed this (the card must fit whole in one message). */
export const MAX_CARD_SUMMARY = 3000;
/** The whole card with buttons; Telegram takes 4,096 characters. */
const MAX_BUTTON_CARD = 3900;

/** Compatibility with the shipped native decoder: 40 lines of 400 Characters.
 * Code points are at least as numerous as Swift grapheme clusters. Never truncate
 * disclosure, including requests persisted by older servers.
 */
export function appApprovalSummaryLines(summary: readonly string[]): string[] | null {
  if (summary.length <= 40 && summary.every((line) => Array.from(line).length <= 400)) return [...summary];
  const text = summary.join('\n');
  if (Array.from(text).length > 40 * 400) return null;
  const lines: string[] = [];
  let line = '', count = 0;
  // Native views render each entry separately. Keep flags, combining marks and
  // ZWJ sequences together rather than changing their displayed meaning.
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) {
    const size = Array.from(segment).length;
    if (size > 400) return null;
    if (count + size > 400) { lines.push(line); line = ''; count = 0; }
    line += segment; count += size;
  }
  if (line) lines.push(line);
  if (lines.length > 40) return null;
  return lines;
}

/**
 * Open, unexpired requests one person may have at a time: the default. The live value is a tunable with a bounded
 * operator override (prDescriptionTuning `openRequestCap`, default 3, bound 10); it is not a floor.
 */
export const MAX_OPEN_REQUESTS = PR_DESCRIPTION_TUNING_DEFAULTS.openRequestCap;

export type ReceiptOutcome =
  | 'duplicate' | 'not-recorded' | 'acceptance-recorded' | 'not-for-us' | 'instruction-sent' | 'refused' | 'approved' | 'apply-failed';

export const TAP_OFF_TEXT = 'Buttons are switched off right now, so nothing was changed.';
const OTHER_MACHINE_TEXT = 'Approvals are handled on another of my machines right now; this tap did nothing. Tap again in a minute.';
export const TAP_NOT_OWNER_TEXT = 'Only the owner can answer this.';
/** How long a request waits for the agent's reason before it is recorded as not asked. */
export const REASON_WAIT_MS = 30 * 60_000;
/** After "Not now" the same request needs this much time and a new reason. */
export const DECLINED_REST_MS = 24 * 60 * 60_000;
const restEnds = (r: RequestRecord): number => new Date(r.declinedAt ?? r.expiresAt).getTime() + DECLINED_REST_MS;
const NEEDS_REASON_TEXT = 'No card was sent yet. Say in one sentence what happens and why, so that the owner can decide (name the file or the thing if the call only has its number)';
const TAP_ALREADY_TEXT = 'This request was already approved, so nothing more changed.';
const TAP_THE_CARD_TEXT = 'Please tap Approve or Not now on the card.';
const TAP_PROCESSING_TEXT = 'I am still processing this request.';

export class AccountPathService {
  private readonly now: () => Date;
  private devices: DeviceDirectory | null;
  private proposalTail: Promise<void> = Promise.resolve();
  private readonly deliveryReservations = new Map<string, string>();
  constructor(private readonly d: AccountPathDeps) { this.now = d.now ?? (() => new Date()); this.devices = d.devices ?? null; }

  /** The device registry lives in the server, built after this service; the server binds it here. */
  bindDevices(devices: DeviceDirectory | null): void { this.devices = devices; }

  private holds(): boolean { return this.d.holdsLease ? this.d.holdsLease() : true; }

  /** Which adapter reaches the owner: Telegram first, then Slack. */
  private ownerAdapter(): AdapterKind | null {
    for (const a of ['telegram', 'slack'] as AdapterKind[]) if (this.d.adapters[a] && this.d.ownerPlatformId(a)) return a;
    return null;
  }

  /** Current app reachability is distinct from historical chat delivery and from approval consent. */
  async approvalDelivery(principal = 'owner'): Promise<{ state: 'accepted' | 'setup' | 'none' | 'unknown'; message: string }> {
    if (!this.holds()) return { state: 'unknown', message: HOLDER_MESSAGE };
    try {
      if (!this.devices || this.devices.enabled?.() === false) return { state: 'none', message: 'App approvals are unavailable here. A configured private approval chat can still be used.' };
      const accepted = await this.approvingDevices(principal);
      if (!this.holds()) return { state: 'unknown', message: HOLDER_MESSAGE };
      if (accepted.length > 0) return { state: 'accepted', message: 'Review this in the Instar app under “Approvals” (called “Changes to approve” in older versions). Confirm the exact change with Face ID or Touch ID.' };
      const paired = principal === 'owner' ? (this.devices.list?.() ?? []).filter((d) => d.active && !!d.keyFingerprint) : [];
      if (!paired.length) return { state: 'none', message: 'No eligible owner app device is available. Pair an iPhone through the app on the agent’s computer, or use a locally paired Mac with Touch ID. A reconnected remote phone alone does not restore approval consent.' };
      const firstPhone = paired.some((d) => d.deviceKind === 'phone' && (d.firstPairing || d.localInstall || d.keptApprover));
      return { state: 'setup', message: firstPhone
        ? 'Open “Approvals” (called “Changes to approve” in older versions) in the Instar iPhone app and turn on approvals before approving this request. Telegram is not required.'
        : 'Open “Approvals” (called “Changes to approve” in older versions) on an already accepted device to allow this one. With no accepted device, pair an iPhone through the local Instar app first. A locally paired Mac with Touch ID can set up or replace its approval key; a Mac without Touch ID needs the iPhone.' };
    } catch (err) {
      // @silent-fallback-ok: unknown refuses routing, never falls through to chat or grants approval.
      this.d.log?.('trust-device-availability-unknown', { error: err instanceof Error ? err.message : String(err) });
      return { state: 'unknown', message: 'I could not check the paired approval devices. The request has not changed. Try again.' };
    }
  }

  /** Requests that still wait for the agent's reason. In memory: after a restart the agent simply asks again. */
  private readonly waitingForReason = new Map<string, { change: TrustChange; principal: string; opts: ProposeOptions; forAdmission: boolean; at: number }>();
  private readonly notAsked: Array<{ raisedBy: string | null; what: string; at: string }> = [];

  async propose(change: TrustChange, principal = 'owner', opts: ProposeOptions = {}): Promise<ProposeResult> {
    return this.finishWith(opts, await this.proposeRecorded(change, principal, opts, false));
  }

  private async finishWith(opts: ProposeOptions, r: ProposeResult): Promise<ProposeResult> {
    return opts.finish && r.status !== 'needs-reason' ? opts.finish(r) : r;
  }

  private async proposeRecorded(change: TrustChange, principal: string, opts: ProposeOptions, forAdmission: boolean): Promise<ProposeResult> {
    const result = await this.proposeLocal(change, principal, forAdmission, opts);
    if (opts.raisedBy && 'requestId' in result && result.requestId) await this.recordOrigin(result.requestId, opts.raisedBy);
    return result;
  }

  /** The agent's sentence for a request that waits for it. The card goes out from here. */
  async answerReason(ask: string, reason: unknown, action?: unknown, target?: unknown): Promise<ProposeResult | { status: 'unknown-ask' | 'bad-reason'; message: string }> {
    const waiting = this.waitingForReason.get(ask);
    if (!waiting) return { status: 'unknown-ask', message: 'No request waits for this reason any more. Make the original call again.' };
    const clean = cleanReason(reason);
    if (!clean) return { status: 'bad-reason', message: 'Say it in one plain sentence of 8 to 240 characters, without a password or key.' };
    if (typedValues(waiting.change).some((v) => [reason, action, target].some((x) => String(x).toLowerCase().includes(v.toLowerCase())))) return { status: 'bad-reason', message: 'Your answer repeats something that this call types into the sign-in page. Say it without that.' };
    const act = statedAction(action, target) ?? undefined;
    const unclear = this.d.words(waiting.change, undefined, act).unclear;
    if (unclear?.ask) return { status: 'bad-reason', message: `Nothing was sent, because ${unclear.why}. Send { ask, reason, action, target } with ${unclear.ask}. The action has 8 to 160 characters.` };
    this.waitingForReason.delete(ask);
    const opts = { ...waiting.opts, reason: clean, ...(act ? { act } : {}) };
    const r = await this.proposeRecorded(waiting.change, waiting.principal, opts, waiting.forAdmission);
    return this.finishWith(opts, waiting.forAdmission ? await this.presentLocal(r) : r);
  }

  /** Requests no owner ever saw because the agent gave no reason, newest last. */
  notAskedRequests(): ReadonlyArray<{ raisedBy: string | null; what: string; at: string }> { return this.notAsked; }

  private async waitForReason(change: TrustChange, principal: string, opts: ProposeOptions, forAdmission: boolean, proposalHash: string): Promise<ProposeResult> {
    // Two conversations can ask for the same thing at once: each has its own answer to give.
    const ask = `ra-${sha256(JSON.stringify([proposalHash, opts.raisedBy ?? '', conversationOf(opts) ?? ''])).slice(0, 16)}`;
    this.waitingForReason.set(ask, { change, principal, opts, forAdmission, at: this.now().getTime() });
    const also = this.d.words(change).unclear?.ask;
    const message = `${NEEDS_REASON_TEXT}: POST /trust/requests/reason with {"ask":"${ask}","reason":"…"${also ? ',"action":"…","target":"…"' : ''}}. The server then sends the card itself.${also ? ` It also needs ${also}.` : ''}`;
    if (opts.noSession) void this.tell(undefined, conversationOf(opts), `A program of yours asked for the owner's approval to ${this.d.words(change).act} and gave no reason. If the work of this conversation needs it: ${message} If not, do nothing; after 30 minutes it counts as not asked.`);
    return { status: 'needs-reason', ask, message };
  }

  /**
   * Once a minute on the machine that decides: cards whose time is over say so, and a request whose reason never came is
   * recorded as not asked and told to the session, so nothing waits in silence.
   */
  async tick(): Promise<void> {
    if (!this.holds()) return;
    const now = this.now().getTime();
    for (const r of this.d.store.allRequests()) {
      if (r.status !== 'open' || new Date(r.expiresAt).getTime() > now || this.inFlight.has(r.requestId) || this.d.store.requestConsumedOrPending(r.requestId)) continue;
      const w = await this.d.store.write('request-status', { requestId: r.requestId, status: 'expired' });
      if (w.ok) await this.settleCard(r, TIME_RAN_OUT);
    }
    for (const [ask, x] of this.waitingForReason) {
      if (now - x.at < REASON_WAIT_MS) continue;
      this.waitingForReason.delete(ask);
      const what = this.d.words(x.change).act;
      this.notAsked.push({ raisedBy: x.opts.raisedBy ?? null, what, at: new Date(now).toISOString() });
      if (this.notAsked.length > 50) this.notAsked.shift();
      this.d.log?.('trust-request-not-asked', { ask, kind: x.change.kind, raisedBy: x.opts.raisedBy });
      await this.tell(x.opts.raisedBy, conversationOf(x.opts), `Not asked: the owner has not seen your request to ${what}, because no reason came within 30 minutes. If it is still needed, make the call again and give the reason.`);
    }
  }

  /** The session that asked hears it; if it is gone, whoever carries on the work of its conversation does. */
  private async tell(raisedBy: string | undefined, conversation: string | undefined, text: string): Promise<void> {
    let ok = false;
    if (raisedBy && this.d.tellCaller) try { ok = await this.d.tellCaller(raisedBy, text); } catch { ok = false; } // @silent-fallback-ok: the conversation is told next
    if (!ok && conversation && this.d.tellWork) try { ok = await this.d.tellWork(conversation, text); } catch { ok = false; } // @silent-fallback-ok: logged just below; the answer stands on the card and in the record
    if (!ok && (raisedBy || conversation)) this.d.log?.('trust-caller-not-told', { raisedBy, conversation });
  }
  private tellAsker(req: RequestRecord, text: string): Promise<void> {
    return this.tell(this.d.store.requestOrigin(req.requestId)?.raisedBy, this.d.store.requestConversation(req.requestId)?.originConversation ?? req.cardConversation, text);
  }

  /**
   * The operations gate's ask (approval-request-delivery): the same proposal, then a recheck of the actual current
   * approval surfaces, so the asking session hears "waiting" only for a request the owner can act on now. Other
   * callers (the app setup flow, /trust/requests) keep `propose`'s answers.
   */
  async proposeForAdmission(change: TrustChange, principal = 'owner', opts: ProposeOptions = {}): Promise<ProposeResult> {
    // Bug B (Chief 546e7628): the setup-state refusal is decided inside the serialized proposal, on the same
    // delivery read that chooses where a request would be stored (Identity hold b276a66c), never by a separate
    // earlier read that a state change could slip past.
    return this.finishWith(opts, await this.presentLocal(await this.proposeRecorded(change, principal, opts, true)));
  }

  /** Who raised the request, as the calling session named itself. A label only; a failure changes nothing about the request. */
  private async recordOrigin(requestId: string, raisedBy: string): Promise<void> {
    const label = raisedBy.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200);
    if (!label || this.d.store.requestOrigin(requestId)) return;
    try {
      const w = await this.d.store.write('request-origin', { requestId, raisedBy: label }, `tj:request-origin:${requestId}`);
      if (!w.ok) this.d.log?.('trust-request-origin-not-recorded', { requestId });
    } catch (err) {
      // @silent-fallback-ok: the origin is a label; the request and its delivery stand without it, and the failure is logged.
      this.d.log?.('trust-request-origin-not-recorded', { requestId, error: err instanceof Error ? err.message : String(err) });
    }
  }

  /** Presentation is evidence, never permission. Recheck every actual current surface. */
  private async presentLocal(result: ProposeResult): Promise<ProposeResult> {
    if (!('requestId' in result) || !result.requestId) return result;
    const before = this.d.store.request(result.requestId);
    const devices = before ? await this.approvingDevices(before.principal) : [];
    const req = this.d.store.request(result.requestId);
    if (!req || req.status !== 'open' || this.d.store.requestConsumedOrPending(req.requestId) || new Date(req.expiresAt) <= this.now()) {
      return { status: 'delivery-unconfirmed', message: 'This request is no longer waiting for approval. Nothing new was approved.' };
    }
    const message = 'message' in result && result.message ? { message: result.message } : {};
    const base = { requestId: req.requestId, code: req.code, expiresAt: req.expiresAt, ...('deduped' in result && result.deduped ? { deduped: true } : {}), ...message };
    if (devices.length > 0 && req.adapter === 'device') return { status: 'sent', via: 'device', ...base };
    if (req.adapter !== 'device' && this.d.adapters[req.adapter] && this.d.ownerPlatformId(req.adapter) === req.approverPlatformId) {
      const acceptance = this.d.store.acceptance(req.principal, req.adapter);
      const accepted = acceptance?.accountId === req.approverPlatformId;
      if (accepted && req.cardMessageId && req.cardChatId) return { status: 'sent', via: 'chat', ...base };
      const marker = this.d.store.acceptanceStatementSent(req.principal, req.adapter);
      if (!accepted && marker?.accountId === req.approverPlatformId && this.now().getTime() - new Date(marker.at).getTime() < 86_400_000) {
        return { status: 'awaiting-acceptance', via: 'chat', ...base };
      }
    }
    return { status: result.status === 'undelivered' ? 'undelivered' : 'delivery-unconfirmed', requestId: req.requestId, message: ('message' in result && result.message) || 'The request is saved, but delivery of an actionable approval request to the current owner could not be confirmed. Nothing was approved.' };
  }

  private async proposeLocal(change: TrustChange, principal: string, forAdmission: boolean, opts: ProposeOptions): Promise<ProposeResult> {
    // Looked up outside the serialized part, and only once the agent has said why: the first answer to a tool call is quick.
    const title = opts.reason && this.buttons() ? await this.d.titleOf?.(change).catch(() => undefined) : undefined; // @silent-fallback-ok: the card then names the number
    // Reserve fresh-request admission through the durable write, never across an external chat call.
    const prepared = await this.oneAtATime(() => this.prepareProposal(change, principal, forAdmission, opts, title));
    return typeof prepared === 'function' ? prepared() : prepared;
  }
  /** Everything that opens a request runs here, one after the other. */
  private async oneAtATime<T>(open: () => Promise<T>): Promise<T> {
    const before = this.proposalTail;
    let release!: () => void;
    this.proposalTail = new Promise<void>((done) => { release = done; });
    await before;
    try { return await open(); } finally { release(); }
  }

  private async prepareProposal(change: TrustChange, principal: string, forAdmission: boolean, opts: ProposeOptions, title?: string): Promise<ProposeResult | (() => Promise<ProposeResult>)> {
    if (!this.holds()) return { status: 'not-holder', message: HOLDER_MESSAGE };
    if (this.d.raisesOf(change).length === 0) return { status: 'not-a-raise' };
    const delivery = await this.approvalDelivery(principal);
    if (delivery.state === 'unknown') return { status: 'not-recorded', message: delivery.message };
    // bound-board-policy-approval send floor: this kind is approved only with Face ID on an accepted device,
    // so it is never sent while no device has accepted approvals (no card nobody can answer).
    if (change.kind === 'board-policy-bound' && (delivery.state !== 'accepted' || !this.d.boundPolicy)) {
      return { status: 'no-approver', message: `No card was sent: no device has turned on approvals yet. ${delivery.message}` };
    }
    const adapter = this.ownerAdapter();
    // Decision 5 amendment, Change A: while app approvals are still being set up, a tool's request goes to the owner's
    // configured private chat as today's typed-reply card (the same carrier as state "none"). Decided here, once, so
    // the repeat-ask branch below keeps the same carrier (correction 3). An owner-raised request (forAdmission false)
    // keeps the device carrier through setup, so turning approvals on still shows it, unless the owner's chat has cards
    // with buttons: a phone that is paired but was never set up to approve is then no dead end.
    // A phone that does approve keeps its Face ID.
    const { raisedBy, originConversation } = opts;
    const cards = adapter === 'telegram' ? this.buttons() : null;
    const app = delivery.state === 'accepted' || (delivery.state === 'setup' && !(adapter && (forAdmission || cards)));
    const proposalHash = proposalHashOf(proofSubject(change));
    let dup = this.d.store.openRequests().find((r) => r.proposalHash === proposalHash && r.principal === principal && new Date(r.expiresAt) > this.now());
    // An older request that sits on the device route while no phone approves could never be answered: it ends here, and
    // the card below replaces it, so there are never two.
    // The same goes for one from an older version that does not say what happens, for an older card that asks for a typed code, and, once the buttons are switched off, for one that has them.
    const vague = !!dup?.change && !!this.d.words(dup.change, dup.cardTitle, dup.cardAct).unclear;
    const outdated = !!dup && (vague || !app && (cards ? dup.adapter === 'device' || (dup.adapter === 'telegram' && !!dup.cardMessageId && !dup.cardButtons && !dup.cardTopicId)
      : dup.adapter === 'telegram' && (!!dup.cardButtons || !!dup.cardTopicId)));
    if (dup && outdated && !this.inFlight.has(dup.requestId) && !this.d.store.requestConsumedOrPending(dup.requestId)) {
      const w = await this.d.store.write('request-status', { requestId: dup.requestId, status: 'superseded' });
      if (!w.ok) return { status: 'not-recorded', message: 'The older request could not be closed, so no card was sent. Try again.' };
      if (dup.adapter === 'telegram') await this.d.adapters.telegram?.cards?.edit(dup.cardChatId, dup.cardMessageId, this.settled(dup, NO_LONGER_NEEDED)).catch(() => false); // @silent-fallback-ok: the old card is closed in the record and approves nothing
      dup = undefined;
    }
    if (dup) {
      const derived = app ? this.derivedSummary(dup, true) : null;
      if (app && !derived) return { status: 'not-recorded', message: 'This request does not match the change it would make. The existing request is unchanged; ask for a fresh request.' };
      if (app && !appApprovalSummaryLines(derived!)) return { status: 'too-large', message: 'This request cannot be shown whole in this app. The existing request is unchanged; split the change into smaller requests.' };
      if (app) {
        if (dup.adapter !== 'device' && !dup.cardMessageId) {
          if (!this.holds()) return { status: 'not-holder', message: HOLDER_MESSAGE };
          const w = await this.d.store.write('request-carrier', { requestId: dup.requestId, principal: dup.principal, proposalHash: dup.proposalHash, expiresAt: dup.expiresAt, adapter: 'device' }, `tj:request-carrier:${dup.requestId}:device`);
          if (!w.ok && this.d.store.request(dup.requestId)?.adapter !== 'device') return { status: 'not-recorded', message: 'The app delivery update could not be recorded. The original request is unchanged.' };
          if (w.ok && this.holds()) this.notifyDevices('trust-request', `trust-request:${dup.requestId}`);
        }
        return { status: delivery.state === 'accepted' ? 'sent' : 'awaiting-acceptance', via: 'device', requestId: dup.requestId, code: dup.code, expiresAt: dup.expiresAt, deduped: true, message: delivery.message };
      }
      // A card that did not reach the chat is sent again by the same request.
      if (cards && !dup.cardMessageId && !this.deliveryReservations.has(dup.requestId) && this.d.store.acceptance(principal, 'telegram')?.accountId === dup.approverPlatformId) {
        const again = dup;
        return () => this.sendCard(again, false, delivery.state === 'accepted');
      }
      if (dup.adapter === 'device') return { status: 'no-approver', requestId: dup.requestId, message: delivery.message };
      return { status: dup.cardMessageId ? 'sent' : 'awaiting-acceptance', via: 'chat', requestId: dup.requestId, code: dup.code, expiresAt: dup.expiresAt, deduped: true,
        ...(!dup.cardMessageId ? { message: 'Chat delivery is unconfirmed. In your private approval chat, repeat the acceptance statement to resend pending cards. Nothing has been approved.' } : {}) };
    }
    // Bug B (Chief 546e7628): a tool call's NEW request while app approvals are still being set up, with no owner chat
    // adapter configured, is not stored. Nothing can show it and the gate refuses the call anyway, so it must never take
    // one of the shared places and block every other session's asks. Decided on this same delivery read, inside the
    // serialized proposal, before any request write (Identity hold b276a66c). With an owner chat adapter, Change A sends
    // it to that chat instead (`app` is false above). An owner-raised proposal (forAdmission false) still waits through
    // setup, so turning approvals on shows it; an existing duplicate is answered above as before.
    if (forAdmission && delivery.state === 'setup' && !adapter) {
      return { status: 'no-approver', message: `No approval request was saved: no device can show approvals yet. ${delivery.message} Then try this again.` };
    }
    // SEC-229: a tool call never starts the owner's one-time chat acceptance. Without a current acceptance no card can
    // follow, so the call is refused to its session: no request is saved and the owner is sent nothing. An owner-raised
    // request (forAdmission false) still asks for the acceptance, and a request already open is answered above as before.
    if (forAdmission && !app && adapter && this.d.store.acceptance(principal, adapter)?.accountId !== this.d.ownerPlatformId(adapter)) {
      return { status: 'no-approver', message: 'This action is not covered by a standing approval, and the owner has not turned on approvals in this chat. No request was saved and the owner was not contacted. Do not retry it. Use a way that needs no approval, or continue with other work.' };
    }
    if (!app && !adapter) return { status: 'no-approver', message: `Nothing can approve this yet. ${delivery.message} ${SET_UP_APPROVALS_TEXT}` };
    const recentlyWithdrawn = this.d.store.allRequests().find((r) => r.proposalHash === proposalHash && r.principal === principal && r.status === 'withdrawn' && new Date(r.expiresAt) > this.now());
    if (recentlyWithdrawn) return { status: 'withdrawn-recently', message: `This exact change was withdrawn by the agent and cannot be asked again until ${recentlyWithdrawn.expiresAt}.` };
    // A "Not now" holds on every way a request can take: in Telegram and on the phone. Only the owner's own
    // switch (their PIN or Face ID stands before it) asks anew at once: then the owner is asking, not the agent.
    // A "Not now" that the owner took back themselves ("Ask me again") counts no more; what they answered then does.
    const same = this.d.store.allRequests().filter((r) => r.proposalHash === proposalHash && r.principal === principal);
    const refused = opts.ownerSurface ? [] : same.filter((r) => r.status === 'declined' && !same.some((x) => x.againOf === r.requestId));
    const resting = refused.find((r) => this.now().getTime() < restEnds(r));
    if (resting) {
      return { status: 'declined', message: `The owner said "Not now" to exactly this. ${this.ifStillWanted(resting)}` };
    }
    if (refused.length > 0 && !opts.reason) return this.waitForReason(change, principal, opts, forAdmission, proposalHash);
    if (refused.some((r) => (r.cardReason ?? '').toLowerCase() === (opts.reason ?? '').toLowerCase())) {
      return { status: 'declined', message: 'The owner said "Not now" to exactly this with the same reason. Only a new reason makes a new request.' };
    }
    // What happens, or to what, is not known: no request on any surface, whatever the reason says.
    const unclear = this.d.words(change, title, opts.act).unclear;
    if (unclear && !unclear.ask) return { status: 'unclear', message: unclear.answer ?? `Nothing was asked: the owner could not see what this does, because ${unclear.why}. Make a call that shows it, or do this another way. Do not ask for a wider permission because of this.` };
    if (unclear) return this.waitForReason(change, principal, opts, forAdmission, proposalHash);
    // Without a session behind it, the one that works in its conversation is asked (`noSession`). The owner's own switch needs no reason.
    // The text change of a pull request and the list of waiting work cards are their own explanation.
    const sessionCanSay = !!(raisedBy || opts.fromSession || opts.noSession) && change.kind !== 'pr-description-diff' && change.kind !== 'board-policy-bound';
    if (app && !opts.reason && sessionCanSay) return this.waitForReason(change, principal, opts, forAdmission, proposalHash);
    let cardConversation: string | undefined;
    if (cards && !app) {
      const place = opts.ownerSurface ? 'private' as const : cards.origin(raisedBy, originConversation ?? opts.cardPlace);
      if (!place) return { status: 'no-origin', message: 'No card was sent: it is not known which conversation this request belongs to, so the owner could not see what it is about. Make the call from the conversation the work belongs to.' };
      cardConversation = place === 'private' ? 'private' : `telegram:topic:${place.topicId}`;
      const words = this.d.words(change, title, opts.act);
      if (!opts.reason && sessionCanSay) return this.waitForReason(change, principal, opts, forAdmission, proposalHash);
      if (cardLines(this.d.agentName(), words, opts.reason).join('\n').length > MAX_BUTTON_CARD) return { status: 'too-large', message: 'This change is too large to show whole on one card, so no card was sent. Split it into smaller changes.' };
    }
    const summary = this.d.summarize(change);
    if (summary.join('\n').length > MAX_CARD_SUMMARY || (app && !appApprovalSummaryLines(this.d.summarize(change, { reason: opts.reason, title, act: opts.act, whole: true })))) return { status: 'too-large', message: 'This change is too large to show whole on one card, so no card was sent. Split it into smaller changes.' };
    const live = this.d.store.openRequests().filter((r) => r.principal === principal && new Date(r.expiresAt) > this.now());
    // Chief 97f33cbd addition 1: a device request no accepted device can show neither counts nor holds a place.
    const deviceShowable = delivery.state === 'accepted';
    const cap = openRequestCap();
    if (this.deliveryCount(principal, deviceShowable) >= cap) return { status: 'too-many-open', message: `There are already ${cap} requests waiting for the person; no new card is sent until one is answered or expires.` };
    // Device requests nothing can show yet (app approvals still in setup) have their own bound, so they are never unlimited.
    if (!deviceShowable && app && live.filter((r) => r.adapter === 'device').length >= cap) return { status: 'too-many-undelivered', message: `There are already ${cap} requests waiting for app approvals to be turned on. No new request is saved until approvals are on, or one is answered or expires.` };
    if (live.filter((r) => r.adapter !== 'device' && !r.cardMessageId).length >= cap) return { status: 'too-many-undelivered', message: `There are already ${cap} requests waiting to be delivered. Answer, deliver or let one expire before creating another.` };
    const code = newApprovalCode((c) => this.d.store.codeTaken(c));
    const ttlMs = change.kind === 'board-policy-bound' && this.d.boundPolicy ? this.d.boundPolicy.requestTtlMs() : this.d.cardTtlDays() * 86_400_000;
    const expiresAt = new Date(this.now().getTime() + ttlMs).toISOString();
    const requestId = `tr-${proposalHash.slice(0, 12)}-${code}`;
    const carrier = app ? 'device' as const : adapter!;
    const ownerId = app ? '' : this.d.ownerPlatformId(adapter!)!;
    // Description route: a description diff request is stamped minReader 3. An older reader accepts `request`
    // records but cannot show this kind, so it closes the request as superseded instead of failing to render it.
    const base = { requestId, code, proposalHash, principal, adapter: carrier, approverPlatformId: ownerId, expiresAt, status: 'open' as const, change, summary, cardMessageId: '', cardChatId: '',
      ...(opts.reason ? { cardReason: opts.reason } : {}), ...(title ? { cardTitle: title } : {}), ...(opts.act ? { cardAct: opts.act } : {}), ...(cardConversation ? { cardConversation } : {}), cardHash: cardHashOf(proposalHash, opts.reason, title, opts.act),
      ...(change.kind === 'board-policy-bound' ? { minReader: 2 } : change.kind === 'pr-description-diff' ? { minReader: change.split || change.fullDiff ? 4 : 3 } : {}) };
    if (!this.holds()) return { status: 'not-holder', message: HOLDER_MESSAGE };
    // Reserve before the durability await so an independent acceptance flush cannot take this slot.
    const creatorReserved = !app && this.d.store.acceptance(principal, adapter!)?.accountId === ownerId;
    if (app || creatorReserved) this.deliveryReservations.set(requestId, principal);
    let w: { ok: boolean };
    if (originConversation) await recordConversation(this.d.store, requestId, originConversation, this.d.log);
    try { w = await this.d.store.write('request', base, `tj:request:${requestId}`); }
    catch (err) {
      // @silent-fallback-ok: a failed durable append refuses publication; no send or approval follows.
      this.deliveryReservations.delete(requestId);
      this.d.log?.('trust-request-not-recorded', { requestId, error: err instanceof Error ? err.message : String(err) });
      return { status: 'not-recorded', message: 'The request could not be recorded durably, so nothing was sent.' };
    }
    if (!w.ok) { this.deliveryReservations.delete(requestId); return { status: 'not-recorded', message: 'The request could not be recorded durably, so nothing was sent.' }; }
    if (app) {
      this.deliveryReservations.delete(requestId); // The durable device row now owns the same delivery slot.
      if (!this.holds()) return { status: 'not-holder', message: HOLDER_MESSAGE };
      this.notifyDevices('trust-request', `trust-request:${requestId}`);
      return { status: delivery.state === 'accepted' ? 'sent' : 'awaiting-acceptance', via: 'device', requestId, code, expiresAt, message: delivery.message };
    }
    // The creating invocation alone owns this send. A duplicate observes the pending durable row.
    return async () => {
      try {
      if (!this.holds()) return { status: 'not-holder', message: HOLDER_MESSAGE };
      if (this.d.store.acceptance(principal, adapter!)?.accountId !== ownerId) {
        const asked = await this.sendAcceptanceStatement(principal, adapter!, ownerId);
        if (asked === 'declined') {
          await this.d.store.write('request-status', { requestId, status: 'superseded' });
          return { status: 'no-approver', message: 'The owner does not want approvals in Telegram for now, so no card was sent.' };
        }
        if (!asked) return { status: 'undelivered', requestId, message: 'The acceptance message could not be delivered to the owner’s private chat. The request remains visible in Needs-you and in the Instar app. Nothing was approved.' };
        return { status: 'awaiting-acceptance', via: 'chat', requestId, code, expiresAt };
      }
      return await this.sendCard(base, creatorReserved, deviceShowable);
      } finally { if (creatorReserved) this.deliveryReservations.delete(requestId); }
    };
  }

  /** True when the statement is in the person's chat (sent now, or within the last day). */
  private async sendAcceptanceStatement(principal: string, adapter: AdapterKind, ownerId: string): Promise<boolean | 'declined'> {
    const sent = this.d.store.acceptanceStatementSent(principal, adapter);
    const cards = adapter === 'telegram' ? this.buttons() : null;
    if (sent?.accountId === ownerId && this.now().getTime() - new Date(sent.at).getTime() < 86_400_000) return sent.declined ? 'declined' : true;
    if (cards) {
      const card = this.consent(ownerId);
      const r = await cards.send(null, card.text, [[{ text: 'I agree', data: `${CONSENT_TAP_PREFIX}y:${card.hash}` }, { text: NOT_NOW_LABEL, data: `${CONSENT_TAP_PREFIX}n:${card.hash}` }]]).catch(() => null); // @silent-fallback-ok: caller reports it as not delivered
      if (r) return (await this.d.store.write('acceptance-sent', { principal, adapter, accountId: ownerId, statementMessageId: r.messageId })).ok;
      this.d.log?.('trust-acceptance-undelivered', { adapter });
      return false;
    }
    const statement = acceptanceStatement({ adapter, accountId: ownerId, installationId: this.d.installationId });
    const text = [
      'Before I can ask you to approve changes to what I may do on my own, I need your acceptance once.',
      'If you agree, send this sentence back to me exactly as written:',
      '',
      statement,
    ].join('\n');
    let r: { chatId: string; messageId: string } | null;
    try { r = await this.d.adapters[adapter]!.sendDirect(ownerId, text); } catch { return false; } // @silent-fallback-ok: caller reports uncertain delivery, never approval
    if (r) { const recorded = await this.d.store.write('acceptance-sent', { principal, adapter, accountId: ownerId, statementMessageId: r.messageId }); return recorded.ok; }
    this.d.log?.('trust-acceptance-undelivered', { adapter });
    return false;
  }

  private consent(ownerId: string): { text: string; hash: string } {
    return consentCard({ who: this.d.agentName(), accountId: ownerId, installationId: this.d.installationId });
  }

  /**
   * The card with its two buttons, in the conversation the request came from. Where somebody else may read along and the
   * card shows anything private, only a neutral line stands there and the card itself goes to the owner's private chat.
   */
  private async postButtonCard(cards: ButtonCardPort, req: RequestRecord & { change?: TrustChange }): Promise<{ chatId: string; messageId: string; topicId?: string; notice?: { topicId: string; messageId: string } } | null> {
    const words = this.d.words(req.change!, req.cardTitle, req.cardAct);
    const { text, rows } = this.cardFace(req, words);
    const topic = Number(/^telegram:topic:(\d+)$/.exec(req.cardConversation ?? '')?.[1] ?? NaN);
    if (!Number.isSafeInteger(topic)) return cards.send(null, text, rows);
    // The agent's reason and what a change contains are private, also where the project itself is public.
    const whole = await cards.ownerAlone(topic).catch(() => false); // @silent-fallback-ok: not certain means somebody may read along
    if (whole) return cards.send(topic, text, rows);
    const sent = await cards.send(null, text, rows);
    if (!sent) return null;
    const link = await cards.privateLink(`r-${openToken(req.requestId)}`).catch(() => null); // @silent-fallback-ok: the line then stands without a button
    const notice = await cards.send(topic, link ? OTHERS_READ_TEXT : `${OTHERS_READ_TEXT} It is in our private chat.`, link ? [[{ text: OTHERS_READ_BUTTON, url: link }]] : []).catch(() => null); // @silent-fallback-ok: the card itself is delivered; logged below
    if (!notice) this.d.log?.('trust-notice-undelivered', { requestId: req.requestId });
    return { ...sent, ...(notice?.topicId ? { notice: { topicId: notice.topicId, messageId: notice.messageId } } : {}) };
  }

  private cardFace(req: RequestRecord, words: CardWords): { text: string; rows: CardButton[][] } {
    return { text: cardLines(this.d.agentName(), words, req.cardReason).join('\n'), rows: [
      ...(words.link ? [[{ text: words.link.text, url: words.link.url }]] : []),
      [{ text: APPROVE_LABEL, data: `${APPROVE_TAP_PREFIX}${req.code}` }, { text: NOT_NOW_LABEL, data: `${NOT_NOW_TAP_PREFIX}${req.code}` }],
    ] };
  }

  /**
   * Whether the owner can take this "Not now" back with one tap: for a day, once, and on the card itself. Not for a text
   * change or a signing step: what they were shown for belongs to that hour, and their own tools ask anew.
   */
  private canAskAgain(req: RequestRecord & { change?: TrustChange }): boolean {
    const c = req.change;
    return req.status === 'declined' && !req.againOf && !!req.cardButtons && !!req.cardMessageId && !!this.buttons() && this.now().getTime() < restEnds(req)
      && !!c && c.kind !== 'pr-description-diff' && c.kind !== 'board-policy-bound' && !(c.kind === 'one-action' && c.toolName === TASK_STEP_TOOL);
  }
  /** What the agent does, and says, when the owner still wants what they said "Not now" to. */
  private ifStillWanted(req: RequestRecord & { change?: TrustChange }): string {
    const ends = new Date(restEnds(req)).toISOString();
    return this.canAskAgain(req) ? `Do not ask again by yourself today. If the owner still wants it, answer: Tap "${AGAIN_LABEL}" under the request, then tap Approve on the new request if you want it to go ahead.`
      : `You can ask again from ${this.d.sayWhen?.(ends) ?? ends}, with a new reason. If the owner wants it sooner, tell them that time.`;
  }

  /** A result that grants nothing, under the sentence it answers. */
  private settled(req: RequestRecord & { change?: TrustChange }, result: string): string {
    return settledText(this.d.agentName(), req.change ? this.d.words(req.change, req.cardTitle, req.cardAct) : null, result);
  }

  /** The card says what became of the request, and its buttons go. The answer stands in the record whether or not this works. */
  private async settleCard(req: RequestRecord, text: string): Promise<boolean> {
    const cards = req.adapter === 'telegram' ? this.d.adapters.telegram?.cards : undefined;
    const cur = this.d.store.request(req.requestId) ?? req;
    if (!cards || !cur.cardMessageId || (!cur.cardButtons && !cur.cardTopicId)) return false;
    const granted = ![NO_LONGER_NEEDED, TIME_RAN_OUT, NOT_APPROVED, FAILED_TEXT].includes(text);
    const ok = await cards.edit(cur.cardChatId, cur.cardMessageId, granted ? text : this.settled(cur, text), text === NOT_APPROVED && this.canAskAgain(cur) ? [[{ text: AGAIN_LABEL, data: `${AGAIN_TAP_PREFIX}${cur.code}` }]] : undefined).catch(() => false); // @silent-fallback-ok: logged just below
    if (!ok) this.d.log?.('trust-card-not-updated', { requestId: req.requestId });
    if (cur.noticeMessageId) {
      const group = cards.groupChatOf?.(cur.noticeTopicId!) ?? null;
      if (group) await cards.edit(group, cur.noticeMessageId, text === NO_LONGER_NEEDED || text === TIME_RAN_OUT ? text : 'Answered.').catch(() => false); // @silent-fallback-ok: the neutral line names nothing; its button still opens the chat
    }
    return ok;
  }

  /** `deviceShowable` is read by the caller before any reservation check, so the check and the reservation below run with no await between them. */
  private async sendCard(req: RequestRecord & { summary: string[]; change?: TrustChange }, creatorReserved: boolean, deviceShowable: boolean): Promise<ProposeResult> {
    if (!this.holds()) return { status: 'not-holder', message: HOLDER_MESSAGE };
    if (req.adapter === 'device') return { status: 'sent', via: 'device', requestId: req.requestId, code: req.code, expiresAt: req.expiresAt };
    if (!creatorReserved && this.deliveryReservations.has(req.requestId)) return { status: 'awaiting-acceptance', via: 'chat', requestId: req.requestId, code: req.code, expiresAt: req.expiresAt, deduped: true, message: 'Delivery of this existing request is already in progress.' };
    const ownsReservation = !creatorReserved;
    if (ownsReservation) {
      if (this.deliveryCount(req.principal, deviceShowable) >= openRequestCap()) return { status: 'too-many-open', message: 'The existing approval delivery allowance is full. This pending request stays visible until another is answered or expires.' };
      this.deliveryReservations.set(req.requestId, req.principal);
    }
    try {
      const port = this.d.adapters[req.adapter]!;
      const live = this.verified(req);
      if (!live.ok) return { status: 'undelivered', message: 'This request does not match the change it would make, so no card was sent and nothing was approved.' };
      const card = {
        summary: { lines: live.summary }, code: req.code, expiresAt: req.expiresAt,
        ...(req.change?.kind === 'one-action' ? { record: 'Names may be shortened. Match this code to the exact request on the dashboard.' } : {}),
      };
      const cards = req.adapter === 'telegram' ? this.buttons() : null;
      if (cards) {
        const posted = await this.postButtonCard(cards, req).catch(() => null); // @silent-fallback-ok: reported as undelivered just below; there is no typed way instead
        if (!posted) {
          this.d.log?.('trust-approve-button-undelivered', { requestId: req.requestId });
          return { status: 'undelivered', requestId: req.requestId, message: 'Telegram did not take the card, so the owner has not seen this request. It stays open: make the same call again to send the card. Nothing was approved.' };
        }
        const w = await this.d.store.write('request', { ...req, cardMessageId: posted.messageId, cardChatId: posted.chatId, cardButtons: true, ...(posted.topicId ? { cardTopicId: posted.topicId } : {}),
          ...(posted.notice ? { noticeTopicId: posted.notice.topicId, noticeMessageId: posted.notice.messageId } : {}), status: 'open' }, `tj:request:${req.requestId}:card`);
        if (!w.ok) return { status: 'delivery-unconfirmed', requestId: req.requestId, message: 'The chat took the card, but its delivery could not be recorded, so its buttons do nothing. The request stays open.' };
        return { status: 'sent', via: 'chat', requestId: req.requestId, code: req.code, expiresAt: req.expiresAt };
      }
      let sent: { chatId: string; messageId: string } | null = null;
      try { sent = await port.sendDirect(req.approverPlatformId, renderRequestCard(card)); } catch { sent = null; } // @silent-fallback-ok: ambiguous send is reported unconfirmed, not retried
      if (!sent) return { status: 'undelivered', requestId: req.requestId, message: 'The request card could not be delivered to the owner’s private chat. The pending request remains visible; nothing was approved.' };
      const w = await this.d.store.write('request', { ...req, cardMessageId: sent.messageId, cardChatId: sent.chatId, status: 'open' }, `tj:request:${req.requestId}:card`);
      if (!w.ok) return { status: 'delivery-unconfirmed', requestId: req.requestId, message: 'The chat accepted the card but its delivery record is unconfirmed. The pending request remains visible; a reply to that unrecorded card cannot approve anything.' };
      return { status: 'sent', via: 'chat', requestId: req.requestId, code: req.code, expiresAt: req.expiresAt };
    } finally { if (ownsReservation) this.deliveryReservations.delete(req.requestId); }
  }

  /** A receipt from the adapter's own inbound path. Called on the holder. */
  /**
   * The cheap checks, before anything is written: is this the owner, in their own direct chat, sending
   * the acceptance sentence, the approve command, or a reply to a known card? Everything else is not
   * for the account path and is never recorded (a stranger's DM, or the owner's ordinary messages).
   */
  claims(r: Receipt): boolean {
    const ownerId = this.d.ownerPlatformId(r.adapter);
    const direct = r.adapter === 'telegram' ? (r.chatType === 'private' && r.chatId === r.senderId) : r.chatType === 'im';
    if (!ownerId || r.senderId !== ownerId || !direct || r.senderIsBot || r.forwarded) return false;
    if (OPEN_CARD.test(r.text) || isAcceptanceReply(r.text, acceptanceStatement({ adapter: r.adapter, accountId: ownerId, installationId: this.d.installationId }))) return true;
    if (parseApproveCommand(r.text)) return true;
    return !!(r.replyToMessageId && this.d.store.requestByCard(r.adapter, r.replyToMessageId, r.chatId));
  }

  /** Requests being consumed right now: claimed before any wait, so two quick replies apply once. */
  private inFlight = new Set<string>();

  async onReceipt(r: Receipt): Promise<ReceiptOutcome> {
    if (this.d.store.receipt(r.uniqueKey)) return 'duplicate';
    if (!this.claims(r)) return 'not-for-us';
    const w = await this.d.store.write('receipt', { ...r }, `tj:receipt:${r.uniqueKey}`);
    if (!w.ok) return 'not-recorded';
    return this.process(r);
  }

  /** The cards with buttons, when the switch is on and the Telegram port can post them. */
  private buttons(): ButtonCardPort | null { return this.d.approveTap?.() === true ? this.d.adapters.telegram?.cards ?? null : null; }

  /** Every check a tap must pass on the recorded request, read fresh: once when it arrives, and again just before it counts. */
  private judgeTap(t: Receipt, arriving: boolean) {
    const req = this.d.store.requestByCard('telegram', t.messageId, t.chatId);
    if (!req) return { ok: false as const, reason: 'not-the-card' };
    if (req.change?.kind === 'board-policy-bound') return { ok: false as const, reason: 'device-only', req };
    // "Already approved" only for a recorded approval: one still being written may yet fail.
    if (req.status !== 'consumed' && ((arriving && this.inFlight.has(req.requestId)) || this.d.store.requestConsumedOrPending(req.requestId))) return { ok: false as const, reason: 'still-processing', req };
    const acceptance = this.d.store.acceptance(req.principal, 'telegram');
    const verdict = tapAnswers(t, req, acceptance, this.now(), (k) => arriving && !!this.d.store.receipt(k));
    if (!verdict.ok) return { ok: false as const, reason: verdict.reason, req };
    const yes = parseCardTap(t.text)!.yes;
    const live = this.verified(req);
    if (!live.ok && yes) return { ok: false as const, reason: 'request-altered', req };
    return { ok: true as const, yes, req: { ...req, summary: live.ok ? live.summary : [] }, acceptance };
  }

  /**
   * A tap on Approve or Not now. Every check runs before anything is written, so a tap by anyone but the owner, or on
   * anything but the current card, leaves the request as it was. Returns the words that answer the tap; the card itself
   * then says what became of the request, so there is no second message.
   */
  async onTap(t: Receipt, verified: boolean): Promise<string> {
    const refuse = (reason: string, text: string): string => { this.d.log?.('trust-tap-refused', { reason, senderId: t.senderId, messageId: t.messageId }); return text; };
    if (this.d.approveTap?.() !== true) return refuse('switched-off', TAP_OFF_TEXT);
    if (!verified) return refuse('unverified', 'This tap could not be confirmed as coming from Telegram, so nothing was approved.');
    const ownerId = this.d.ownerPlatformId('telegram');
    if (!ownerId || t.senderId !== ownerId) return refuse('not-the-approver', TAP_NOT_OWNER_TEXT);
    if (!this.holds()) return refuse('not-holder', OTHER_MACHINE_TEXT);
    if (t.text.startsWith(CONSENT_TAP_PREFIX)) return this.onConsentTap(t, ownerId, refuse);
    if (t.text.startsWith(AGAIN_TAP_PREFIX)) return this.oneAtATime(() => this.onAgainTap(t, refuse));
    const judged = this.judgeTap(t, true);
    if (!judged.ok) {
      const { reason, req } = judged;
      if (reason === 'request-expired') {
        await this.d.store.write('request-status', { requestId: req!.requestId, status: 'expired' });
        await this.settleCard(req!, TIME_RAN_OUT);
      }
      if (reason === 'no-current-acceptance') {
        const sent = await this.sendAcceptanceStatement(req!.principal, 'telegram', ownerId);
        return refuse(reason, sent === true ? 'Nothing was approved yet. I sent you one question in our private chat. Answer it first, then tap again.' : 'Nothing was approved: approvals in Telegram are switched off.');
      }
      return refuse(reason, reason === 'not-the-card' ? 'This is not the current card for a request, so nothing was approved. Use the newest card.'
        : reason === 'device-only' ? 'This one needs Face ID in the Instar app, so nothing was approved.'
        : reason === 'request-consumed' ? TAP_ALREADY_TEXT
        : reason === 'still-processing' ? TAP_PROCESSING_TEXT
        : reason === 'request-expired' ? 'This request has expired, so nothing was approved.'
        : reason === 'request-altered' ? 'This request does not match the change it would make, so nothing was approved.'
        : reason.startsWith('request-') ? 'This request is closed, so nothing was approved.'
        // An older lifeline forwards no chat type until it restarts.
        : reason === 'unknown-chat-type' ? 'I could not read this tap completely, so nothing was approved. Please tap again in a minute.'
        : 'This tap does not match the card it was sent with, so nothing was approved.');
    }
    const { req, acceptance } = judged;
    this.inFlight.add(req.requestId); // claimed before any wait, so two quick taps count once
    try {
      const w = await this.d.store.write('receipt', { ...t }, `tj:receipt:${t.uniqueKey}`);
      if (!w.ok) return refuse('not-recorded', 'Your tap could not be recorded, so nothing was changed. Tap again.');
      // The wait above gave the request, its card or the acceptance time to change: no wait separates this from the claim.
      // A new acceptance does not carry a tap made under the old one.
      const now = this.judgeTap(t, false);
      // A card that expired or was withdrawn meanwhile does not become a fresh "Not now" either.
      if (!now.ok || (judged.yes && now.acceptance?.acceptanceId !== acceptance?.acceptanceId)) return refuse('changed', 'This request changed while your tap was being recorded, so nothing was approved.');
      if (!judged.yes) return await this.recordDecline(req) ? NOT_APPROVED : refuse('not-recorded', 'Your answer could not be recorded, so the request is still open. Tap again.');
      const words = this.d.words(req.change, req.cardTitle, req.cardAct); // before the change: afterwards it widens nothing any more
      const done = await this.consumeAndApply(req, { consumptionId: `c:${t.receiptId}`, receiptId: t.receiptId, acceptanceId: acceptance!.acceptanceId });
      if (!done.recorded) return refuse('not-recorded', done.alreadyApproved ? TAP_ALREADY_TEXT : 'Your approval could not be recorded, so nothing changed. The request is still open; tap Approve again.');
      this.d.log?.('trust-tap-taken', { requestId: req.requestId, outcome: done.applied.ok ? 'approved' : 'apply-failed', messageId: t.messageId });
      await this.afterApproval(req, done.applied, words);
      return done.applied.ok ? 'Approved.' : FAILED_TEXT;
    } finally { this.inFlight.delete(req.requestId); }
  }

  /**
   * "Ask me again" on a declined card. It approves nothing: the same change, words and reason stand on the same card once
   * more as a new request, and only a fresh Approve on it is a yes. Runs in the one place where requests are opened.
   */
  private async onAgainTap(t: Receipt, refuse: (reason: string, text: string) => string): Promise<string> {
    const wrong = () => refuse('again-not-the-card', 'This button belongs to an older message, so nothing was changed.');
    const cards = this.buttons(), all = this.d.store.allRequests(), code = t.text.slice(AGAIN_TAP_PREFIX.length);
    const old = all.find((r) => r.code === code && r.adapter === 'telegram' && r.cardMessageId === t.messageId && r.cardChatId === t.chatId);
    if (!cards || !old?.change || old.status !== 'declined') return wrong();
    // The same checks as for Approve on this very card: owner, chat, message, its time, the current agreement and one use.
    const judge = (r: RequestRecord, c: string, used = (k: string): boolean => !!this.d.store.receipt(k)) =>
      tapAnswers({ ...t, text: `${APPROVE_TAP_PREFIX}${c}` }, r, this.d.store.acceptance(r.principal, 'telegram'), this.now(), used);
    const show = async (r: RequestRecord & { change?: TrustChange }): Promise<string> => {
      const face = this.cardFace(r, this.d.words(r.change!, r.cardTitle, r.cardAct));
      const ok = await cards.edit(r.cardChatId, r.cardMessageId, face.text, face.rows).catch(() => false); // @silent-fallback-ok: said to the person who tapped
      return ok ? 'Here it is again.' : refuse('again-not-shown', 'The message could not be changed. Tap again.');
    };
    const over = async (reason: string): Promise<string> => {
      if (reason === 'not-holder') return refuse(reason, OTHER_MACHINE_TEXT);
      if (reason === 'not-the-approver') return refuse(reason, TAP_NOT_OWNER_TEXT);
      await cards.edit(old.cardChatId, old.cardMessageId, this.settled(old, `${NOT_APPROVED} ${CANNOT_ASK_AGAIN}`)).catch(() => false); // @silent-fallback-ok: the answer to the tap says the same
      return refuse(reason, CANNOT_ASK_AGAIN);
    };
    const mine = (): string | null => (!this.holds() ? 'not-holder' : this.d.ownerPlatformId('telegram') !== t.senderId ? 'not-the-approver' : null);
    const before = all.find((r) => r.againOf === old.requestId);
    if (before) {
      // Asked again already, but the message may not show it. A recorded "open" alone is not enough to show it.
      if (before.status !== 'open' || this.d.store.requestConsumedOrPending(before.requestId)) return wrong();
      const live = judge(before, before.code), not = mine() ?? (live.ok ? null : live.reason);
      if (not === 'not-holder' || not === 'not-the-approver') return over(not);
      if (not && not !== 'request-expired' && not !== 'no-current-acceptance') return wrong();
      if (!not && this.verified(before).ok) return show(before);
      // It can no longer be answered on this message, so it does not stay open behind it.
      await this.d.store.write('request-status', { requestId: before.requestId, status: 'expired' });
      return over(not ?? 'again-not-askable');
    }
    // Why it cannot be asked again now, or null. Only the day of the "Not now" stands in place of the request's own time.
    const whyNot = (used?: (k: string) => boolean): string | null => {
      const v = judge({ ...old, status: 'open', expiresAt: new Date(restEnds(old)).toISOString() }, code, used);
      if (!v.ok) return v.reason;
      if (!this.canAskAgain(old)) return 'again-too-late';
      // A newer request for the same thing decides alone; a change that is in force, altered or no longer readable is not asked.
      if (this.d.store.allRequests().some((r) => r.requestId !== old.requestId && r.proposalHash === old.proposalHash && r.principal === old.principal && (r.status === 'open' || new Date(r.expiresAt) > new Date(old.expiresAt)))) return 'again-newer-request';
      return this.verified(old).ok && this.d.raisesOf(old.change!).length > 0 && !this.d.words(old.change!, old.cardTitle, old.cardAct).unclear ? null : 'again-not-askable';
    };
    const first = mine() ?? whyNot();
    if (first) return first.startsWith('again-') || ['request-expired', 'no-current-acceptance', 'not-holder', 'not-the-approver'].includes(first) ? over(first) : wrong();
    const w = await this.d.store.write('receipt', { ...t }, `tj:receipt:${t.uniqueKey}`);
    if (!w.ok) return refuse('not-recorded', 'Your tap could not be recorded, so nothing was changed. Tap again.');
    const fresh = newApprovalCode((c) => this.d.store.codeTaken(c)), requestId = `tr-${old.proposalHash.slice(0, 12)}-${fresh}`;
    const conversation = this.d.store.requestConversation(old.requestId)?.originConversation;
    if (conversation) await recordConversation(this.d.store, requestId, conversation, this.d.log);
    // The two records above took time: everything is looked at once more, right before the request itself is recorded.
    const late = mine() ?? whyNot(() => false);
    if (late) return over(late);
    const { declinedAt: _declined, ...kept } = old;
    const next = { ...kept, requestId, code: fresh, status: 'open' as const, againOf: old.requestId, expiresAt: new Date(this.now().getTime() + this.d.cardTtlDays() * 86_400_000).toISOString() };
    if (!(await this.d.store.write('request', next, `tj:request-again:${old.requestId}`)).ok) return refuse('not-recorded', 'Your tap could not be recorded, so nothing was changed. Tap again.');
    const by = this.d.store.requestOrigin(old.requestId)?.raisedBy;
    if (by) await this.recordOrigin(requestId, by);
    this.d.log?.('trust-request-asked-again', { requestId, againOf: old.requestId });
    return show(next);
  }

  /** "Not now" ends this request; the session that asked hears it. */
  private async recordDecline(req: RequestRecord & { change: TrustChange }): Promise<boolean> {
    // An older reader sees a withdrawn request and refuses its card.
    const w = await this.d.store.write('request-status', { requestId: req.requestId, status: 'withdrawn', declinedBy: 'owner' }, `tj:request-declined:${req.requestId}`);
    if (!w.ok) return false;
    this.d.log?.('trust-request-declined', { requestId: req.requestId });
    await this.settleCard(req, NOT_APPROVED);
    void this.tellAsker(req, `The owner said "Not now" to your request to ${this.d.words(req.change, req.cardTitle, req.cardAct).act}. Do not make this call. ${this.ifStillWanted(this.d.store.request(req.requestId) ?? req)} Continue without it, or do other work.`);
    return true;
  }

  /** One approved action still has to be made by the agent; every other kind the server applies itself. */
  private agentsTurn(change: TrustChange): boolean { return change.kind === 'one-action' || change.kind === 'pr-description-diff'; }
  private doneText(req: { change: TrustChange; cardTitle?: string }): string { return this.d.summarize(req.change, { title: req.cardTitle, approved: this.agentsTurn(req.change) ? 'may' : 'done' }).join(' '); }

  /** The card and the session that asked hear about an approval, whichever way it came. */
  private async afterApproval(req: RequestRecord & { change: TrustChange }, applied: { ok: boolean; detail?: string }, words: CardWords): Promise<void> {
    const agentsTurn = this.agentsTurn(req.change);
    await this.settleCard(req, applied.ok ? approvedText(this.d.agentName(), words, !agentsTurn) : FAILED_TEXT);
    if (req.change.kind === 'pr-description-diff') return; // its own re-invocation follows (reinvokeApproved)
    void this.tellAsker(req, applied.ok
      ? `The owner approved your request to ${words.act}.${agentsTurn ? ' Make exactly the same call again now; it goes through once.' : ' It is in force now.'}`
      : `The owner approved your request to ${words.act}, but it did not take effect (${applied.detail ?? 'unknown reason'}). Look whether anything changed, then tell the owner in the next ordinary message.`);
  }

  /** The first consent: only the owner's own tap, in the private chat, on exactly the message that was recorded, with the words as they are now. */
  private async onConsentTap(t: Receipt, ownerId: string, refuse: (reason: string, text: string) => string): Promise<string> {
    const tap = parseConsentTap(t.text);
    const sent = this.d.store.acceptanceStatementSent('owner', 'telegram');
    if (!tap || t.senderIsBot || t.forwarded || t.chatType !== 'private' || t.chatId !== ownerId || !sent || sent.accountId !== ownerId || sent.statementMessageId !== t.messageId || sent.declined
      || tap.hash !== this.consent(ownerId).hash) return refuse('consent-not-current', 'This question is no longer current, so nothing was changed.');
    const cards = this.buttons();
    const say = async (text: string): Promise<void> => { if (!(await cards?.edit(t.chatId, t.messageId, text).catch(() => false))) this.d.log?.('trust-card-not-updated', { consent: true }); }; // @silent-fallback-ok: logged
    if (!tap.yes) {
      const w = await this.d.store.write('acceptance-sent', { principal: 'owner', adapter: 'telegram', accountId: ownerId, statementMessageId: t.messageId, declinedBy: 'owner' });
      if (!w.ok) return refuse('not-recorded', 'Your answer could not be recorded. Tap again.');
      for (const r of this.d.store.openRequests()) if (r.principal === 'owner' && r.adapter === 'telegram' && !r.cardMessageId) await this.d.store.write('request-status', { requestId: r.requestId, status: 'superseded' });
      await say('All right. I will not ask for approvals here.');
      return 'All right. Nothing was changed.';
    }
    if (this.d.store.acceptance('owner', 'telegram')?.accountId !== ownerId) {
      const w = await this.d.store.write('acceptance', { acceptanceId: `acc-${t.uniqueKey}`, principal: 'owner', adapter: 'telegram', accountId: ownerId, acceptedAt: this.now().toISOString(), messageId: t.messageId });
      if (!w.ok) return refuse('not-recorded', 'Your answer could not be recorded, so nothing was changed. Tap again.');
    }
    await say('Agreed. You can take this back at any time by saying so.');
    await this.flushUndelivered('owner', 'telegram', ownerId);
    return 'Agreed.';
  }

  /**
   * SEC-088: an owner reply that reached a machine that does not hold the lease. Nothing is approved
   * or accepted here, and nothing is written for the holder (a replicated receipt is the writing
   * machine's word, so the holder never takes one as the owner's reply). When the reply would have
   * acted (an acceptance, a reply to a request card, or an approve command), the owner is told once
   * to send it again; the holder then receives it from the chat itself.
   */
  async onReceiptAwayFromHolder(r: Receipt): Promise<ReceiptOutcome> {
    const ownerId = this.d.ownerPlatformId(r.adapter);
    const direct = r.adapter === 'telegram' ? (r.chatType === 'private' && r.chatId === r.senderId) : r.chatType === 'im';
    if (!ownerId || r.senderId !== ownerId || !direct || r.senderIsBot || r.forwarded) return 'not-for-us';
    const statement = acceptanceStatement({ adapter: r.adapter, accountId: ownerId, installationId: this.d.installationId });
    const wouldAct = OPEN_CARD.test(r.text) || isAcceptanceReply(r.text, statement)
      || (!!r.replyToMessageId && !!this.d.store.requestByCard(r.adapter, r.replyToMessageId, r.chatId))
      || parseApproveCommand(r.text) !== null;
    if (!wouldAct) return 'not-for-us';
    return this.instruct(r, 'That reply reached one of my machines that is not handling approvals right now, so nothing changed. Please send the same reply again in a minute.');
  }

  private async flushUndelivered(principal: string, adapter: AdapterKind, ownerId: string): Promise<void> {
    // The flush is bounded (agent-work-cards-default §5): min(cap − delivered open, undelivered), newest first; the
    // rest stay undelivered and expire at `cardTtlDays`.
    // Read once, before the synchronous room/selection/reservation steps, so no await separates them.
    const deviceShowable = (await this.approvingDevices(principal)).length > 0;
    const open = this.d.store.openRequests().filter((x) => x.principal === principal && new Date(x.expiresAt) > this.now());
    const room = Math.max(0, openRequestCap() - this.deliveryCount(principal, deviceShowable));
    const undelivered = open.filter((x) => x.adapter === adapter && x.approverPlatformId === ownerId && !x.cardMessageId && !this.deliveryReservations.has(x.requestId)).sort((a, b) => (a.expiresAt < b.expiresAt ? 1 : a.expiresAt > b.expiresAt ? -1 : 0));
    for (const q of undelivered.slice(0, room)) {
      await this.sendCard(q, false, deviceShowable);
    }
  }

  private async process(r: Receipt): Promise<ReceiptOutcome> {
    const adapter = r.adapter;
    const ownerId = this.d.ownerPlatformId(adapter);
    const direct = adapter === 'telegram' ? (r.chatType === 'private' && r.chatId === r.senderId) : r.chatType === 'im';
    if (!ownerId || r.senderId !== ownerId || !direct || r.senderIsBot || r.forwarded) return 'not-for-us';

    // 0. "Open it" from another conversation: the bot points at exactly that card. It shows and approves nothing by itself.
    const open = OPEN_CARD.exec(r.text)?.[1];
    if (open) {
      const card = this.d.store.openRequests().find((x) => openToken(x.requestId) === open && x.cardMessageId && x.cardChatId === r.chatId && new Date(x.expiresAt) > this.now());
      return card && await this.d.adapters[adapter]?.replyTo(r.chatId, card.cardMessageId, 'This is the request.') ? 'instruction-sent' : this.instruct(r, 'This request is closed. Nothing is waiting for you there.');
    }

    // 1. Acceptance: the person sends the statement back unchanged in their direct chat.
    const statement = acceptanceStatement({ adapter, accountId: ownerId, installationId: this.d.installationId });
    if (isAcceptanceReply(r.text, statement)) {
      const principal = 'owner';
      if (this.d.store.acceptance(principal, adapter)?.accountId !== ownerId) {
        const recorded = await this.d.store.write('acceptance', { acceptanceId: `acc-${r.uniqueKey}`, principal, adapter, accountId: ownerId, acceptedAt: this.now().toISOString(), messageId: r.messageId });
        if (!recorded.ok) return this.instruct(r, 'Your acceptance could not be saved, so it has not taken effect. Nothing was approved.');
      }
      await this.d.adapters[adapter]?.replyTo(r.chatId, r.messageId, 'Recorded. Your replies from this account now count as your approval. You can withdraw this at any time by saying so.');
      await this.flushUndelivered(principal, adapter, ownerId);
      return 'acceptance-recorded';
    }

    // 2. A reply to a request card.
    const req = r.replyToMessageId ? this.d.store.requestByCard(adapter, r.replyToMessageId, r.chatId) : null;
    if (!req) {
      const code = parseApproveCommand(r.text);
      if (!code) return 'not-for-us';
      if (this.d.store.requestByCode(code)?.cardButtons) return this.instruct(r, TAP_THE_CARD_TEXT);
      return this.instruct(r, 'To approve, reply to the request card itself with the code it shows.');
    }
    if (req.cardButtons) return this.instruct(r, TAP_THE_CARD_TEXT);
    const acceptance = this.d.store.acceptance(req.principal, adapter);
    const verdict = receiptApproves(r, req, acceptance, this.now(), (k) => this.d.store.receiptConsumed(k));
    if (!verdict.ok) {
      if (verdict.reason === 'not-the-approve-command' || verdict.reason === 'wrong-code') {
        return this.instruct(r, `That approves nothing. To approve, reply to the card with exactly: approve ${req.code}`);
      }
      if (verdict.reason === 'request-consumed') {
        // Approved already (here, or from a paired device): the loser of a race is told so.
        await this.d.adapters[adapter]?.replyTo(r.chatId, r.messageId, 'This request was already approved, so nothing more changed.');
        return 'refused';
      }
      if (verdict.reason === 'request-expired') {
        await this.d.store.write('request-status', { requestId: req.requestId, status: 'expired' });
        return this.instruct(r, 'This request has expired, so nothing was approved. The agent can send a fresh one.');
      }
      if (verdict.reason === 'no-current-acceptance') {
        await this.sendAcceptanceStatement(req.principal, adapter, ownerId);
        return 'refused';
      }
      this.d.log?.('trust-receipt-refused', { requestId: req.requestId, reason: verdict.reason });
      return 'refused';
    }

    // SEC-141: approve only a request whose change still matches its hash; the reply names the change itself.
    const live = this.verified(req);
    if (!live.ok) {
      await this.d.adapters[adapter]?.replyTo(r.chatId, r.messageId, 'This request does not match the change it would make, so nothing was approved. The agent can send a fresh one.');
      return 'refused';
    }

    // 3. Approve: claim the request before any wait, so a second reply arriving meanwhile is refused.
    if (this.inFlight.has(req.requestId)) return 'refused';
    this.inFlight.add(req.requestId);
    try {
      return await this.consume(r, { ...req, summary: live.summary }, acceptance!);
    } finally {
      this.inFlight.delete(req.requestId);
    }
  }

  private async consume(r: Receipt, req: RequestRecord & { summary: string[]; change: TrustChange }, acceptance: { acceptanceId: string }): Promise<ReceiptOutcome> {
    const adapter = r.adapter;
    const say = (text: string) => this.d.adapters[adapter]!.replyTo(r.chatId, r.messageId, text);
    // Threaded "recording" first; no unthreaded fallback (spec section 5, One transaction).
    if (!(await say('Recording your approval now.'))) {
      this.d.log?.('trust-approval-reply-refused', { requestId: req.requestId });
      return 'refused';
    }
    const doneText = this.doneText(req); // before the change: afterwards it widens nothing any more
    const done = await this.consumeAndApply(req, { consumptionId: `c:${r.receiptId}`, receiptId: r.receiptId, acceptanceId: acceptance.acceptanceId });
    if (!done.recorded) {
      if (done.stale) {
        await say(boundStaleText(done.stale));
        return 'refused';
      }
      if (done.alreadyApproved) {
        await say('This request was already approved, so nothing more changed.');
        return 'refused';
      }
      await say(`Your approval could not be recorded, so nothing changed. The request is still open; reply again to try once more.`);
      return 'not-recorded';
    }
    const applied = done.applied;
    if (!applied.ok) {
      await say(`Your approval was recorded, but the change did not take effect (${applied.detail ?? 'unknown reason'}). Nothing else changed; the agent will need to ask again.`);
      return 'apply-failed';
    }
    await say(`${doneText} This was ${DISCLOSURE}.`);
    return 'approved';
  }

  /**
   * The one consumption, shared by the chat and device paths (app-trust-approval §B, One operation
   * owns consumption). Its first durable step writes the consumption under `tj:consumption:<requestId>`:
   * records are immutable and the key is reserved before the durable wait, so that write is the
   * compare-and-set and a second approval of the same request fails here. Then the proof is issued,
   * the change applied through its owner, and the outcome written. A consumption whose outcome was
   * never written stays `unknown`: nothing reconciles or retries it.
   */
  private async consumeAndApply(req: RequestRecord & { summary: string[]; change: TrustChange },
    c: { consumptionId: string; receiptId: string; acceptanceId: string; kind?: 'accepted-device'; deviceId?: string }):
    Promise<{ recorded: false; alreadyApproved: boolean; stale?: { detail: string; refreshed: string } } | { recorded: true; consumptionId: string; applied: { ok: boolean; detail?: string }; outcomeRecorded: boolean }> {
    const bound = req.change.kind === 'board-policy-bound';
    // bound-board-policy-approval row 3: the exact signed cohort is rechecked BEFORE anything irreversible. A stale
    // board does not use the tap: the card is refreshed from the live board instead.
    if (bound) {
      if (!this.d.boundPolicy) return { recorded: false, alreadyApproved: false, stale: { detail: 'the work board is not running', refreshed: '' } };
      const pre = this.d.boundPolicy.preflight(req.change);
      if (!pre.ok) {
        const refreshed = pre.stale ? await this.d.boundPolicy.onStale(req) : '';
        return { recorded: false, alreadyApproved: false, stale: { detail: pre.detail, refreshed } };
      }
    }
    const w = await this.d.store.write('consumption', {
      consumptionId: c.consumptionId, requestId: req.requestId, receiptId: c.receiptId, acceptanceId: c.acceptanceId,
      proposalHash: req.proposalHash, principal: req.principal,
      ...(c.kind ? { kind: c.kind, deviceId: c.deviceId } : {}),
      // Row 9: only the machine that consumed recovers, by this deadline. Row 7: an older reader cannot read it.
      ...(bound ? { minReader: 2, machine: this.d.boundPolicy!.machineId, recoverBy: new Date(this.now().getTime() + BOUND_RECOVER_MS).toISOString() } : {}),
    }, `tj:consumption:${req.requestId}`);
    if (!w.ok) return { recorded: false, alreadyApproved: this.d.store.requestConsumedOrPending(req.requestId) };
    const proof = issueOperatorProofFromConsumedReceipt({ proposalHash: req.proposalHash, receiptRef: c.consumptionId, acceptanceRef: c.acceptanceId, principal: req.principal, kind: c.kind ?? 'accepted-account' });
    let applied: { ok: boolean; detail?: string; uncertain?: boolean };
    try { applied = await this.d.apply(req.change, proof); }
    catch (err) { applied = { ok: false, detail: err instanceof Error ? err.message : String(err) }; } // @silent-fallback-ok: the failure is told to the person by the caller and recorded as not-applied just below
    // bound-board-policy-approval row 9: a record that may still become durable has no outcome yet. The owner is told the
    // result is unknown, and recovery on this machine applies it or cancels it by the deadline.
    if (bound && applied.uncertain) return { recorded: true, consumptionId: c.consumptionId, applied, outcomeRecorded: false };
    const o = await this.d.store.write('apply-outcome', {
      requestId: req.requestId, consumptionId: c.consumptionId, outcome: applied.ok ? 'applied' : 'not-applied',
      ...(applied.detail ? { detail: applied.detail.slice(0, 500) } : {}),
      ...(bound ? { minReader: 2 } : {}),
    }, `tj:outcome:${req.requestId}`);
    if (!o.ok) this.d.log?.('trust-apply-outcome-not-recorded', { requestId: req.requestId });
    return { recorded: true, consumptionId: c.consumptionId, applied, outcomeRecorded: o.ok };
  }

  private async instruct(r: Receipt, text: string): Promise<ReceiptOutcome> {
    await this.d.adapters[r.adapter]?.replyTo(r.chatId, r.messageId, text);
    return 'instruction-sent';
  }

  /** The person withdraws their acceptance (a narrowing: stops new consumption, keeps committed grants). */
  /** Whether a consumption of this request is running in this process now (recovery skips it). */
  isInFlight(requestId: string): boolean { return this.inFlight.has(requestId); }

  /** A request counts as delivered when its card is in the person's chat, or it is a device request. */
  /** A sent chat card, or a device request while an accepted device can show it (Chief 97f33cbd addition 1). */
  private delivered(r: { adapter: string; cardMessageId: string }, deviceShowable: boolean): boolean { return r.adapter === 'device' ? deviceShowable : !!r.cardMessageId; }

  /** In-flight reservations count even before their base request is durable; never count a durable row twice. */
  private deliveryCount(principal: string, deviceShowable: boolean): number {
    const delivered = this.d.store.openRequests().filter((r) => r.principal === principal && new Date(r.expiresAt) > this.now() && this.delivered(r, deviceShowable));
    const ids = new Set(delivered.map((r) => r.requestId));
    return delivered.length + [...this.deliveryReservations].filter(([id, who]) => who === principal && !ids.has(id)).length;
  }


  /**
   * agent-work-cards-default §5 (b): withdraw a request the agent raised and that no person has answered. The stored
   * request becomes `withdrawn`, its chat card (when delivered) is told so, a reply with its code is refused, and the
   * same `proposalHash` cannot be re-raised for `cardTtlDays`. A `board-policy` request (the owner's path to the lighter
   * policy) cannot be withdrawn by the agent. Withdrawing never approves anything.
   */
  async withdraw(requestId: string, originConversation?: string): Promise<{ ok: true; status: 'withdrawn'; cardTold: boolean } | { ok: false; reason: 'not-found' | 'not-open' | 'board-policy-not-withdrawable' | 'wrong-conversation' | 'not-recorded' }> {
    const req = this.d.store.request(requestId);
    if (!req) return { ok: false, reason: 'not-found' };
    if (req.status !== 'open') return { ok: false, reason: 'not-open' };
    const k = (req.change as { kind?: string } | undefined)?.kind;
    if (k === 'board-policy' || k === 'board-policy-bound') return { ok: false, reason: 'board-policy-not-withdrawable' };
    if (!originConversation || this.d.store.requestConversation(requestId)?.originConversation !== originConversation) return { ok: false, reason: 'wrong-conversation' };
    const w = await this.d.store.write('request-status', { requestId, status: 'withdrawn' });
    if (!w.ok) return { ok: false, reason: 'not-recorded' };
    this.d.log?.('trust-request-withdrawn', { requestId, proposalHash: req.proposalHash });
    let cardTold = false;
    if (req.adapter !== 'device' && req.cardMessageId) {
      // A card with buttons changes itself; a typed card is told in a threaded reply.
      cardTold = req.cardButtons || req.cardTopicId ? await this.settleCard(req, NO_LONGER_NEEDED)
        : !!(await this.d.adapters[req.adapter]?.replyTo(req.cardChatId, req.cardMessageId, 'The agent withdrew this request. Replying to it approves nothing now.').catch(() => false));
    }
    return { ok: true, status: 'withdrawn', cardTold };
  }

  async withdrawAcceptance(principal: string, adapter: AdapterKind): Promise<boolean> {
    const a = this.d.store.acceptance(principal, adapter);
    if (!a) return false;
    return (await this.d.store.write('acceptance-withdrawn', { acceptanceId: a.acceptanceId, principal, adapter })).ok;
  }
  // ── Approving from a paired device (docs/specs/app-trust-approval.md) ──────────────

  private notifyDevices(subject: 'trust-request' | 'trust-device-change', dedupeKey: string): void {
    try { this.devices?.notify?.(subject, dedupeKey); } catch (err) {
      // @silent-fallback-ok: a push is a courtesy; the request or acceptance is recorded and listed for the app either way
      this.d.log?.('trust-device-notice-failed', { subject, error: err instanceof Error ? err.message : String(err) });
    }
  }

  /** Why an acceptance no longer holds for the device as it is now, or null when it still does. */
  private acceptanceMismatch(a: DeviceAcceptanceRecord, snap: DeviceSnapshot | null): 'device-not-active' | 'key-changed' | null {
    if (!snap || !snap.active) return 'device-not-active';
    if (snap.keyFingerprint !== a.keyFingerprint || snap.presenceKeyHash !== a.presenceKeyHash) return 'key-changed';
    return null;
  }

  /** Writes the acceptance's withdrawal (idempotent by key). True when it is withdrawn afterwards. */
  private async writeDeviceWithdrawal(a: DeviceAcceptanceRecord, reason: string): Promise<boolean> {
    const w = await this.d.store.write('device-acceptance-withdrawn', {
      acceptanceId: a.acceptanceId, deviceId: a.deviceId, principal: a.principal, withdrawnAt: this.now().toISOString(), reason,
    }, `tj:device-acceptance-withdrawn:${a.acceptanceId}`);
    const done = w.ok || !this.d.store.currentDeviceAcceptances().some((x) => x.acceptanceId === a.acceptanceId);
    if (w.ok) { this.d.log?.('trust-device-acceptance-withdrawn', { deviceId: a.deviceId, reason }); this.notifyDevices('trust-device-change', `trust-device:${a.acceptanceId}:withdrawn`); }
    return done;
  }

  /**
   * The device's current acceptance, checked against the device as the registry holds it now. An
   * acceptance belongs to one key: a revoked, re-paired or re-keyed device's acceptance is withdrawn
   * here, automatically, and null is returned.
   */
  async currentDeviceAcceptance(deviceId: string): Promise<DeviceAcceptanceRecord | null> {
    const a = this.d.store.deviceAcceptance(deviceId);
    if (!a) return null;
    const why = this.acceptanceMismatch(a, this.devices?.get(deviceId) ?? null);
    if (!why) return a;
    await this.writeDeviceWithdrawal(a, why);
    return null;
  }

  /** Every device acceptance with whether it is withdrawn, newest first (the record every accepted device shows). */
  deviceAcceptanceHistory() { return this.d.store.deviceAcceptanceHistory(); }

  /** Withdraws every acceptance whose device no longer matches it; answers the ones still current. */
  /**
   * A device was just paired (any path). When any device acceptance is current, every device push-registered
   * here hears that the set of paired devices changed (app-trust-approval §C: every new pairing is shown).
   */
  async noteDevicePaired(deviceId: string): Promise<void> {
    if ((await this.sweepDeviceAcceptances()).length === 0) return;
    this.d.log?.('trust-device-paired', { deviceId });
    this.notifyDevices('trust-device-change', `trust-device-paired:${deviceId}`);
  }

  async sweepDeviceAcceptances(): Promise<DeviceAcceptanceRecord[]> {
    const out: DeviceAcceptanceRecord[] = [];
    for (const a of this.d.store.currentDeviceAcceptances()) {
      const cur = await this.currentDeviceAcceptance(a.deviceId);
      if (cur && !out.some((x) => x.acceptanceId === cur.acceptanceId)) out.push(cur);
    }
    return out;
  }

  private async approvingDevices(principal: string): Promise<DeviceAcceptanceRecord[]> {
    if (!this.devices || this.devices.enabled?.() === false) return [];
    return (await this.sweepDeviceAcceptances()).filter((a) => a.principal === principal);
  }

  /**
   * A device records its own acceptance (app-trust-approval §A). The route has verified the device's
   * presence signature over `accept-device <deviceId> <keyFingerprint> <disclosureHash>`. Allowed:
   *  - `local-override`: the device paired by the app on this computer replaces its key (the route has
   *    checked loopback); its old acceptance is withdrawn and the new one recorded, whatever other
   *    devices exist. `replaceKey` revokes the old presence key once every check here has passed.
   *  - `accept-device`: an unused, unexpired approval from a currently accepted device names exactly
   *    this device, key fingerprint and disclosure hash; used once.
   *  - `local-install`: the first device, paired by the app on the agent's computer, while no device
   *    acceptance is current (also after every acceptance was withdrawn: a new first pairing).
   */
  async recordDeviceAcceptance(input: {
    deviceId: string; keyFingerprint: string; presenceKeyHash: string; keyPolicy: string; disclosureHash: string;
    principal?: string; override?: { replaceKey: () => { ok: boolean; presenceKeyHash?: string; reason?: string } };
  }): Promise<DeviceAcceptanceResult> {
    const principal = input.principal ?? 'owner';
    const refuse = (reason: string, message: string): DeviceAcceptanceResult => ({ status: 'refused', reason, message });
    if (!this.holds()) return { status: 'not-holder', reason: 'not-holder', message: HOLDER_MESSAGE };
    if (!this.devices) return refuse('devices-unavailable', 'Paired devices are not available on this agent.');
    const snap = this.devices.get(input.deviceId);
    if (!snap || !snap.active) return refuse('device-not-active', 'This device is not an active paired device of the owner.');
    if (snap.keyFingerprint !== input.keyFingerprint) return refuse('key-mismatch', 'This device is not paired with that key.');
    if (!KEY_POLICIES.has(input.keyPolicy)) return refuse('bad-key-policy', 'The approval key policy must be biometryCurrentSet or userPresence.');
    // A computer approves only with Touch ID (the agent may control the computer and know its password).
    if (snap.deviceKind === 'computer' && input.keyPolicy !== 'biometryCurrentSet') return refuse('key-policy-not-allowed', 'A computer can approve only with Touch ID.');
    if (!/^[0-9a-f]{64}$/.test(input.disclosureHash)) return refuse('bad-disclosure-hash', 'The disclosure hash is not valid.');

    let via: DeviceAcceptanceRecord['via'];
    let approvalId: string | undefined;
    let presenceKeyHash = input.presenceKeyHash;
    let withdrawOld: DeviceAcceptanceRecord | null = null;
    if (input.override) {
      if (!snap.localInstall) return refuse('not-local-device', 'Only the app on the agent\'s own computer can replace its approval key.');
      withdrawOld = this.d.store.deviceAcceptance(input.deviceId);
      const replaced = input.override.replaceKey();
      if (!replaced.ok || !replaced.presenceKeyHash) return refuse(replaced.reason ?? 'key-not-replaced', 'The approval key could not be replaced, so nothing changed.');
      presenceKeyHash = replaced.presenceKeyHash;
      via = 'local-override';
    } else {
      if (snap.presenceKeyHash !== input.presenceKeyHash) return refuse('key-mismatch', 'This device is not paired with that approval key.');
      const mine = await this.currentDeviceAcceptance(input.deviceId);
      if (mine && mine.keyFingerprint === input.keyFingerprint && mine.presenceKeyHash === input.presenceKeyHash) return { status: 'already-accepted', acceptanceId: mine.acceptanceId };
      const now = this.now();
      let approval: { approvalId: string } | null = null;
      for (const a of this.d.store.unusedDeviceApprovals(input.deviceId, input.keyFingerprint, input.disclosureHash)) {
        if (new Date(a.expiresAt) <= now) continue;
        // The approving device's own acceptance must be current at this moment, and be the one that approved.
        const approver = await this.currentDeviceAcceptance(a.approverDeviceId);
        if (!approver || approver.acceptanceId !== a.approverAcceptanceId) continue;
        approval = a;
        break;
      }
      if (approval) { via = 'accept-device'; approvalId = approval.approvalId; }
      else if (snap.localInstall || snap.firstPairing || (snap.keptApprover && snap.deviceKind === 'phone')) {
        if ((await this.sweepDeviceAcceptances()).length > 0) {
          return refuse('approval-needed', 'Another device already approves for this agent. Approve this device from that one first.');
        }
        via = snap.localInstall || snap.firstPairing ? 'local-install' : 'kept-approver';
      } else {
        return refuse('approval-needed', 'This device needs an approval from a device that already approves for this agent.');
      }
    }
    if (withdrawOld && !(await this.writeDeviceWithdrawal(withdrawOld, 'local-override'))) {
      return { status: 'not-recorded', reason: 'not-recorded', message: 'The old acceptance could not be withdrawn, so the new one was not recorded. Try again.' };
    }
    const acceptanceId = `dacc-${crypto.randomUUID()}`;
    const w = await this.d.store.write('device-acceptance', {
      acceptanceId, principal, deviceId: input.deviceId, keyFingerprint: input.keyFingerprint, presenceKeyHash,
      keyPolicy: input.keyPolicy, disclosureHash: input.disclosureHash, via, ...(approvalId ? { approvalId } : {}),
      acceptedAt: this.now().toISOString(),
    }, approvalId ? `tj:device-acceptance:approval:${approvalId}`
      // A first acceptance takes the next generation's fixed key: of two eligible devices accepting at
      // the same moment, the store's key reservation lets exactly one win (second-pass review).
      : via === 'local-install' || via === 'kept-approver' ? `tj:device-acceptance:first:${this.d.store.deviceAcceptanceHistory().filter((h) => h.via === 'local-install' || h.via === 'kept-approver').length}`
      : `tj:device-acceptance:${acceptanceId}`);
    if (!w.ok) {
      if (via === 'local-install' || via === 'kept-approver') return refuse('approval-needed', 'Another device already approves for this agent. Approve this device from that one first.');
      return approvalId && this.d.store.unusedDeviceApprovals(input.deviceId, input.keyFingerprint, input.disclosureHash).every((a) => a.approvalId !== approvalId)
        ? refuse('approval-used', 'That approval was already used.')
        : { status: 'not-recorded', reason: 'not-recorded', message: 'The acceptance could not be recorded durably. Try again.' };
    }
    this.d.log?.('trust-device-acceptance-recorded', { deviceId: input.deviceId, via });
    this.notifyDevices('trust-device-change', `trust-device:${acceptanceId}:accepted`);
    return { status: 'recorded', acceptanceId, via, ...(withdrawOld ? { withdrew: withdrawOld.acceptanceId } : {}) };
  }

  /**
   * A currently accepted device approves a new device's acceptance (app-trust-approval §A). The route
   * has consumed the approver's single-use `accept-device` challenge; the approval lives as long as
   * that challenge did (`expiresAt`).
   */
  async recordDeviceApproval(input: { approverDeviceId: string; deviceId: string; keyFingerprint: string; disclosureHash: string; expiresAt: string }): Promise<{ status: 'recorded'; approvalId: string; expiresAt: string } | { status: 'refused' | 'not-holder' | 'not-recorded'; reason: string; message: string }> {
    if (!this.holds()) return { status: 'not-holder', reason: 'not-holder', message: HOLDER_MESSAGE };
    const approver = await this.currentDeviceAcceptance(input.approverDeviceId);
    if (!approver) return { status: 'refused', reason: 'no-acceptance', message: 'This device does not approve for this agent, so it cannot approve another device.' };
    const target = this.devices?.get(input.deviceId) ?? null;
    if (!target || !target.active) return { status: 'refused', reason: 'device-not-active', message: 'That device is not an active paired device of the owner.' };
    if (target.keyFingerprint !== input.keyFingerprint) return { status: 'refused', reason: 'key-mismatch', message: 'That device is not paired with that key.' };
    if (!/^[0-9a-f]{64}$/.test(input.disclosureHash)) return { status: 'refused', reason: 'bad-disclosure-hash', message: 'The disclosure hash is not valid.' };
    const approvalId = `dapp-${crypto.randomUUID()}`;
    const w = await this.d.store.write('device-approval', {
      approvalId, approverDeviceId: input.approverDeviceId, approverAcceptanceId: approver.acceptanceId, deviceId: input.deviceId,
      keyFingerprint: input.keyFingerprint, disclosureHash: input.disclosureHash, expiresAt: input.expiresAt,
    }, `tj:device-approval:${approvalId}`);
    if (!w.ok) return { status: 'not-recorded', reason: 'not-recorded', message: 'The approval could not be recorded durably. Try again.' };
    this.notifyDevices('trust-device-change', `trust-device-approval:${approvalId}`);
    return { status: 'recorded', approvalId, expiresAt: input.expiresAt };
  }

  /** The person withdraws a device's acceptance (a narrowing: stops new device approvals, keeps committed grants). */
  async withdrawDeviceAcceptance(deviceId: string | null, reason = 'withdrawn by the person'): Promise<number> {
    let n = 0;
    for (const a of this.d.store.currentDeviceAcceptances()) {
      if (deviceId !== null && a.deviceId !== deviceId) continue;
      if (await this.writeDeviceWithdrawal(a, reason)) n++;
    }
    return n;
  }

  /**
   * A device approves one open request (app-trust-approval §B). Checked on the deciding machine: the
   * request is open, unexpired and its proposal hash matches; a current acceptance exists for this
   * device with this key; the device is still paired and active with that same key. Then the shared
   * consumption (one key, one compare-and-set), the proof `accepted-device`, the apply and the outcome.
   */
  /**
   * SEC-141: the text a person approves is rebuilt from the change itself, never read from the stored
   * request. A request record is replicated, and its `summary` is a separate field nothing derived
   * again, so a forged record could pair a harmless summary with a dangerous change and a matching
   * hash. A request whose change no longer hashes to its recorded `proposalHash`, or that has no
   * change, is treated as altered and is neither listed as approvable nor approved.
   */
  /** SEC-141: the text for a request rebuilt from its change, or null when the request is altered. */
  derivedSummary(req: ShownRequest, whole = false): string[] | null {
    const v = this.verified(req, whole);
    return v.ok ? v.summary : null;
  }

  private verified(req: ShownRequest, whole = false): { ok: true; summary: string[] } | { ok: false } {
    if (!req.change) return { ok: false };
    try {
      if (proposalHashOf(proofSubject(req.change)) !== req.proposalHash) {
        this.d.log?.('trust-request-altered', { requestId: req.requestId });
        return { ok: false };
      }
      // Also when a word was lost or emptied. A request from before these fields has none of them.
      if ([req.cardHash, req.cardReason, req.cardTitle, req.cardAct].some((x) => x !== undefined) && req.cardHash !== cardHashOf(req.proposalHash, req.cardReason, req.cardTitle, req.cardAct)) {
        this.d.log?.('trust-request-altered', { requestId: req.requestId, reason: 'words' });
        return { ok: false };
      }
      return { ok: true, summary: this.d.summarize(req.change, { reason: req.cardReason, title: req.cardTitle, act: req.cardAct, whole, settled: req.status !== undefined && req.status !== 'open' }) };
    } catch {
      // @silent-fallback-ok — an unreadable change is refused (ok:false), and logged
      this.d.log?.('trust-request-altered', { requestId: req.requestId, reason: 'summarize-failed' });
      return { ok: false };
    }
  }

  async onPresenceApproval(auth: DeviceAuthorization): Promise<DeviceApprovalResult> {
    const refuse = (reason: string, message: string): DeviceApprovalResult => ({ status: 'refused', reason, message });
    if (!this.holds()) return { status: 'not-holder', reason: 'not-holder', message: HOLDER_MESSAGE };
    const req = this.d.store.request(auth.requestId);
    if (!req) return refuse('unknown-request', 'There is no such request.');
    if (req.status === 'consumed' || this.d.store.requestConsumedOrPending(req.requestId) || this.inFlight.has(req.requestId)) {
      return { status: 'already-approved', reason: 'already-approved', message: 'This request was already approved.' };
    }
    if (req.status !== 'open') return refuse(`request-${req.status}`, 'This request is no longer open, so nothing was approved.');
    if (new Date(req.expiresAt).getTime() <= this.now().getTime()) {
      await this.d.store.write('request-status', { requestId: req.requestId, status: 'expired' });
      return refuse('request-expired', 'This request has expired, so nothing was approved. The agent can send a fresh one.');
    }
    if (req.proposalHash !== auth.proposalHash) return refuse('proposal-changed', 'This request is not the one shown on the card, so nothing was approved. Look again.');
    const live = this.verified(req, true);
    if (!live.ok) return refuse('request-altered', 'This request does not match the change it would make, so nothing was approved. The agent can send a fresh one.');
    if (!appApprovalSummaryLines(live.summary)) return refuse('disclosure-too-large', 'This request cannot be shown whole in this app, so nothing was approved. Ask the agent to split it into smaller requests.');
    const onRecord = this.d.store.deviceAcceptance(auth.deviceId);
    if (!onRecord) {
      return this.d.store.deviceAcceptanceWithdrawn(auth.deviceId)
        ? refuse('acceptance-withdrawn', 'Approvals from this device were turned off, so nothing was approved. Turn them on again in “Approvals” (called “Changes to approve” in older versions).')
        : refuse('no-acceptance', `This device has not been set up to approve, so nothing was approved. ${SET_UP_APPROVALS_TEXT}`);
    }
    if (onRecord.principal !== req.principal) return refuse('no-acceptance', 'This device does not approve for this person.');
    if (onRecord.keyFingerprint !== auth.keyFingerprint) {
      await this.writeDeviceWithdrawal(onRecord, 'key-changed');
      return refuse('key-mismatch', 'This device\'s key changed since approvals were set up, so nothing was approved. Turn approvals on again in “Approvals” (called “Changes to approve” in older versions).');
    }
    const acceptance = await this.currentDeviceAcceptance(auth.deviceId);
    if (!acceptance) {
      const snap = this.devices?.get(auth.deviceId) ?? null;
      return !snap || !snap.active
        ? refuse('device-not-active', 'This device is no longer paired, so nothing was approved.')
        : refuse('key-mismatch', 'This device\'s key changed since approvals were set up, so nothing was approved. Turn approvals on again in “Approvals” (called “Changes to approve” in older versions).');
    }
    if (this.inFlight.has(req.requestId)) return { status: 'already-approved', reason: 'already-approved', message: 'This request is already being approved.' };
    this.inFlight.add(req.requestId);
    try {
      const words = req.cardButtons ? this.d.words(req.change, req.cardTitle, req.cardAct) : null;
      const doneText = this.doneText(req);
      const done = await this.consumeAndApply(req, {
        consumptionId: `c:dev:${auth.challengeId}`, receiptId: `device:${auth.deviceId}:${auth.challengeId}`,
        acceptanceId: acceptance.acceptanceId, kind: 'accepted-device', deviceId: auth.deviceId,
      });
      if (!done.recorded) {
        if (done.stale) return refuse('cards-changed', boundStaleText(done.stale));
        return done.alreadyApproved
          ? { status: 'already-approved', reason: 'already-approved', message: 'This request was already approved.' }
          : { status: 'not-recorded', reason: 'not-recorded', message: 'Your approval could not be recorded, so nothing changed. The request is still open; try again.' };
      }
      const name = this.devices?.get(auth.deviceId)?.name ?? null;
      if (words) await this.afterApproval(req, done.applied, words);
      if (!done.outcomeRecorded) return { status: 'unknown', requestId: req.requestId, message: UNKNOWN_OUTCOME_TEXT };
      if (!done.applied.ok) return { status: 'not-applied', requestId: req.requestId, message: `Your approval was recorded, but the change did not take effect (${done.applied.detail ?? 'unknown reason'}). Nothing else changed; the agent will need to ask again.` };
      return { status: 'applied', requestId: req.requestId, message: `${doneText} ${deviceApprovalDisclosure(name)}`, ...(done.applied.detail ? { detail: done.applied.detail } : {}) };
    } finally {
      this.inFlight.delete(req.requestId);
    }
  }

  /** The owner's paired phone says no to one open request. It ends the request and gives nothing, so it needs no Face ID. */
  async onDeviceDecline(deviceId: string, requestId: string, proposalHash: string): Promise<{ status: 'declined' } | { status: 'refused' | 'not-holder' | 'not-recorded'; reason: string; message: string }> {
    if (!this.holds()) return { status: 'not-holder', reason: 'not-holder', message: HOLDER_MESSAGE };
    const device = this.devices?.get(deviceId) ?? null;
    if (!device?.active || !device.keyFingerprint) return { status: 'refused', reason: 'device-not-active', message: 'This device is not an active paired device of the owner.' };
    const req = this.d.store.request(requestId);
    if (!req || req.principal !== 'owner') return { status: 'refused', reason: 'unknown-request', message: 'There is no such request.' };
    if (req.proposalHash !== proposalHash) return { status: 'refused', reason: 'proposal-changed', message: 'This request is not the one shown. Look again.' };
    if (req.status === 'declined') return { status: 'declined' };
    if (req.status !== 'open' || !req.change || new Date(req.expiresAt).getTime() <= this.now().getTime() || this.inFlight.has(requestId) || this.d.store.requestConsumedOrPending(requestId)) return { status: 'refused', reason: 'request-closed', message: 'This request is no longer open.' };
    this.inFlight.add(requestId);
    try {
      return await this.recordDecline({ ...req, change: req.change }) ? { status: 'declined' } : { status: 'not-recorded', reason: 'not-recorded', message: 'Your answer could not be recorded. Try again.' };
    } finally { this.inFlight.delete(requestId); }
  }

  /** Recognize a pending approval for a paired owner even while approval consent is unavailable. */
  hasPendingOwnerDeviceApproval(deviceId: string, requestId: string, proposalHash: string): boolean {
    const request = this.d.store.request(requestId);
    const device = this.devices?.get(deviceId);
    if (!device?.active || !device.keyFingerprint || !request || request.principal !== 'owner' ||
      request.status !== 'open' || request.adapter !== 'device' || request.proposalHash !== proposalHash ||
      !(new Date(request.expiresAt).getTime() > this.now().getTime()) ||
      this.d.store.requestConsumedOrPending(requestId) || this.inFlight.has(requestId)) return false;
    return this.verified(request).ok;
  }

  /** Read an exact, currently eligible disclosure for an already authenticated device. */
  openDeviceApprovalDisclosure(deviceId: string, requestId: string):
    { requestId: string; proposalHash: string; summary: string[] } | null {
    if (!this.holds() || this.devices?.enabled?.() === false) return null;
    const request = this.d.store.request(requestId);
    const device = this.devices?.get(deviceId) ?? null;
    const acceptance = this.d.store.deviceAcceptance(deviceId);
    if (!request || request.status !== 'open' || request.adapter !== 'device' ||
      new Date(request.expiresAt).getTime() <= this.now().getTime() ||
      this.d.store.requestConsumedOrPending(requestId) || this.inFlight.has(requestId) ||
      !acceptance || acceptance.principal !== request.principal || this.acceptanceMismatch(acceptance, device)) return null;

    const verified = this.verified(request, true);
    const summary = verified.ok ? appApprovalSummaryLines(verified.summary) : null;
    return summary ? { requestId, proposalHash: request.proposalHash, summary } : null;
  }

  /**
   * The requests the app lists (app-trust-approval §B, Where it is listed): open ones, and those
   * consumed (or ended) in the last 7 days, each with a status read from the store, so a restarted
   * app shows what the card showed.
   */
  deviceListing(): DeviceRequestRow[] {
    const now = this.now().getTime();
    const weekAgo = now - 7 * 86_400_000;
    const out: DeviceRequestRow[] = [];
    for (const r of this.d.store.allRequests()) {
      // SEC-141: list only requests whose change matches their hash, with text rebuilt from the change.
      const live = this.verified(r, true);
      if (!live.ok) continue;
      const consumption = this.d.store.consumptionOf(r.requestId);
      const expired = new Date(r.expiresAt).getTime() <= now;
      let status: DeviceRequestRow['status'];
      if (consumption || r.status === 'consumed') {
        if (!consumption || new Date(consumption.at).getTime() < weekAgo) continue;
        status = this.d.store.applyOutcome(r.requestId)?.outcome ?? 'unknown';
      } else if (r.status === 'open' && !expired) status = 'open';
      else {
        if (new Date(r.expiresAt).getTime() < weekAgo) continue;
        status = r.status === 'open' || r.status === 'expired' ? 'expired' : 'declined';
      }
      const outcome = this.d.store.applyOutcome(r.requestId);
      const byDevice = consumption?.kind === 'accepted-device';
      out.push({
        requestId: r.requestId, status, summary: appApprovalSummaryLines(live.summary) ?? ['This request is too large to show whole in this app. It cannot be approved here. Ask the agent to split it into smaller requests.'], proposalHash: r.proposalHash, expiresAt: r.expiresAt,
        changeKind: r.change?.kind ?? null, via: r.adapter === 'device' ? 'device' : 'chat',
        delivery: r.adapter === 'device' ? 'app-listed' : r.cardMessageId ? 'chat-confirmed' : 'chat-unconfirmed',
        ...(consumption ? {
          approvedAt: consumption.at,
          approvedOn: byDevice ? 'device' as const : 'chat' as const,
          disclosure: byDevice ? deviceApprovalDisclosure(this.devices?.get(consumption.deviceId ?? '')?.name ?? null) : `This was ${DISCLOSURE}.`,
        } : {}),
        ...(status === 'unknown' ? { message: UNKNOWN_OUTCOME_TEXT } : {}),
        ...(outcome?.outcome === 'not-applied' && outcome.detail ? { detail: outcome.detail } : {}),
      });
    }
    return out.sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || b.expiresAt.localeCompare(a.expiresAt));
  }
}

export interface DeviceRequestRow {
  requestId: string;
  status: 'open' | 'applied' | 'not-applied' | 'unknown' | 'expired' | 'declined';
  summary: string[];
  proposalHash: string;
  expiresAt: string;
  changeKind: string | null;
  via: 'chat' | 'device';
  delivery: 'app-listed' | 'chat-confirmed' | 'chat-unconfirmed';
  approvedAt?: string;
  approvedOn?: 'chat' | 'device';
  disclosure?: string;
  message?: string;
  detail?: string;
}
