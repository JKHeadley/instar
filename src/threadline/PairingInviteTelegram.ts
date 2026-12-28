/**
 * Telegram surface for pairing by invite (docs/specs/a2a-pairing-invite-link.md §6.1).
 *
 * Two jobs:
 *  1. A message carrying `tlinv1:` is handled HERE, before any session sees it (the server's
 *     forward route calls `onForwardedInvite` and stops). The secret never reaches a session,
 *     the message history or the topic-intent extractor.
 *  2. Approve / Decline / Finish / Not-them buttons. A tap counts only when ALL hold: the tap
 *     reached the server through the lifeline with the lifeline-only secret (`verified`), the
 *     ingress guard is in ENFORCE mode, the tapper is the configured owner, the chat is the
 *     agent's chat, and the button's one-time token is bound to this invite and this step.
 *     Anything else gets the dashboard (PIN) route instead, with a direct link (pairingDashboardLink.ts).
 *
 * The agent's Bearer token can never produce a verified tap, so an agent cannot approve its own
 * pairing through here. The boundary is cooperative (spec §6.1 "Honest boundary").
 */

import { topicRef } from '../messaging/shared/topicRef.js';
import crypto from 'node:crypto';
import type { EventEmitter } from 'node:events';
import { findInviteToken, decodeInvite } from './PairingInvite.js';
import type { InviteEvent, Result } from './PairingInviteFlow.js';
import { pairingNoticeText, type PairingNotice } from './pairingHandshake.js';
import { isVerifiedTopicOperatorBinding } from '../users/TopicOperatorStore.js';
import type { RestartNotice } from './PairingPendingAcceptMarkers.js';
import type { OperatorLinkOrigin } from '../server/dashboardPaths.js';
import { pairingDashboardLine, readPairingOrigin, PAIRING_PAGE_ROUTE, PAIRING_PASTE_ROUTE } from './pairingDashboardLink.js';

export const CALLBACK_PREFIX = 'pi:';
const TOKEN_TTL_MS = 24 * 60 * 60_000; // a button outlives no invite (24 h max)

type Step = 'approve' | 'decline' | 'finish' | 'not-them' | 'own-agent' | 'unpair';
interface ApprovalPrompt { iid: string; agent: string; owner: string; checkCode: string; exp: string; topicId: number; inviterFp: string; messageId?: number }
interface Pending { iid: string; step: Step; exp: number; siblings: string[]; peerFp?: string; prompt?: ApprovalPrompt }

export interface InviteTelegramDeps {
  flow: {
    receiveInvite(text: string): Promise<Result>;
    approveAccept(iid: string): Result;
    declineAccept(iid: string): Result;
    approveFinish(iid: string): Result;
    rejectFinish(iid: string): Result;
    /** The owner says this open invite is for one of their own agents (spec §11.6). */
    preauthorizeFinish?(iid: string): Result;
    /** Required: without it a failed approval could never be asked again. */
    listPendingAccepts(): Array<{ iid: string; exp: string; inviterFp?: string; checkCode?: string }>;
  };
  /** Unpair a peer after an automatic bound pairing, through the same trust-manager action as the dashboard. */
  unpairPeer?: (peerFp: string) => Result;
  /** 'event': the engine's InviteEvent. 'notice': a PairingNotice from the handshake (spec §11.7). */
  events: EventEmitter;
  /** Post to a topic, optionally with one row of buttons. */
  send: (topicId: number, text: string, buttons?: Array<{ text: string; data: string }>, inboundMessageId?: string) => Promise<SentMessage | void>;
  /** Replace the text of a message `send` confirmed. False: it is gone. Without it every step is a new message. */
  edit?: (message: SentMessage, text: string) => Promise<boolean>;
  /** The chat a topic's messages go to now. */
  chatOf?: (topicId: number) => string | undefined;
  /** Answer a button tap (the small toast). */
  answer: (callbackQueryId: string | number, text: string) => Promise<void>;
  /**
   * The Telegram user id allowed to approve, or undefined when this agent has no owner it can
   * name. Wire it through `resolveApprovalOwner` so a configured owner wins and, without one, only
   * a single verified operator binding counts.
   */
  ownerUserId: () => number | undefined;
  chatId: () => number | string | undefined;
  /** The fallback for prompts and notices whose invite has no topic of its own: the Lifeline topic. */
  operatorTopicId: () => number | undefined;
  /**
   * The topic each invite belongs to (spec §11.8): where it was made (inviter) or forwarded
   * (recipient). Notices go there first, then to `operatorTopicId`.
   */
  topics?: { get(iid: string): number | undefined; set(iid: string, topicId: number, role: 'inviter' | 'recipient', exp: string, messageId?: number): void; outcomeAnchor?(iid: string, topicId: number): string | undefined;
    /** The owner's own-agent tap, kept over a restart (§11.6). False when it could not be saved. */
    keepOwnAgentTap?(iid: string, ownerUserId: number): boolean; ownAgentTaps?(): Array<{ iid: string; exp: string; by: number }> };
  /** This agent's own invite while it is still open, or null (for recognising an invite the agent posted). */
  ownOpenInvite?: (iid: string) => { exp: string } | null;
  /** This agent's invites that wait for its owner's Finish now: accepted, undecided, unexpired, no second accept. */
  waitingFinishes?: () => Array<{ iid: string; claimedAgent: string; claimedOwner: string }>;
  /**
   * A pairing notice that could not reach the operator (no topic at all, or the send failed). Wired
   * to DegradationReporter: never a silent return or an empty catch (spec §11.8).
   */
  reportUndelivered?: (what: string, reason: string) => void;
  /** True only while the relay itself has said that another connection took over this agent's connection. */
  connectionTaken?: () => boolean;
  /** Tells the session of a topic that the invite it posted there got no button. */
  tellSession?: (topicId: number, text: string) => void;
  /** The lifeline ingress guard is in enforce mode (spec §6.1: observe mode turns Telegram approval off). */
  enforcing: () => boolean;
  /**
   * Why `enforcing()` is false, in plain words, or null. Put into every "use the dashboard"
   * message so the owner sees the cause (topic 61599, 2026-10-21: PP's owner could not tell).
   */
  whyNoButtons?: () => string | null;
  /**
   * Where this agent's dashboard can be opened (createOperatorLinkOriginResolver: the tunnel when up,
   * localhost only with no tunnel). Every "use the dashboard" message carries a direct link built
   * from it, or says plainly why there is none (topic 10000002573). Missing means "unknown".
   */
  dashboardOrigin?: () => OperatorLinkOrigin;
  now?: () => number;
  /**
   * Invites that were waiting for approval when the server restarted (the engine keeps them in
   * memory only). Each is told to the operator once, then marked so it is never sent again.
   */
  restartNotices?: { list(): RestartNotice[]; markNotified(id: string): void };
  /** The IANA time zone of the operator (`ownerUserId()`), when known, for the expiry in a restart notice. */
  timeZone?: (ownerUserId: number | undefined) => string | undefined | Promise<string | undefined>;
  /** For tests: replace setTimeout for restart-notice retries. */
  schedule?: (fn: () => void, ms: number) => void;
}

const RESTART_NOTICE_RETRY_MS = 60_000;
/** A question whose buttons could not be sent is sent again after these waits. */
const BUTTON_RETRY_MS = [5_000, 20_000];
const FINISH_ASKED_AGAIN = 'I restarted, so the buttons of my earlier question no longer work. Here it is again. ';

/** "Tue, 3:40 PM PDT" in the operator's zone when known and valid, else "Tue 22:40 UTC". */
export function formatExpiry(exp: string, timeZone?: string): string {
  const d = new Date(exp);
  if (Number.isNaN(d.getTime())) return exp;
  if (timeZone) {
    try {
      return d.toLocaleString('en-US', { timeZone, weekday: 'short', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    } catch { /* @silent-fallback-ok — an invalid configured zone falls back to UTC, labelled */ }
  }
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  return `${day} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

/** The one Telegram line for an invite a restart cleared. Names are claimed, never verified. */
export function restartNoticeText(n: Pick<RestartNotice, 'claimedAgent' | 'claimedOwner' | 'exp'>, timeZone?: string, now: number = Date.now()): string {
  const owner = n.claimedOwner ? ` (it says it belongs to ${n.claimedOwner})` : '';
  const ms = Date.parse(n.exp) - now;
  const left = ms > 0 ? (ms >= 90 * 60_000 ? `, about ${Math.round(ms / 3_600_000)} h from now` : `, about ${Math.max(1, Math.round(ms / 60_000))} min from now`) : '';
  return `An invite from "${n.claimedAgent || 'an agent'}"${owner} was waiting and was cleared by a restart. `
    + `Forward or paste it again before ${formatExpiry(n.exp, timeZone)}${left}.`;
}

export interface ForwardedInvite {
  messageId?: number;
  text: string;
  topicId: number;
  fromUserId?: number;
  chatId?: number | string;
  /** The forward carried the lifeline-only secret, or was read straight from Telegram by a polling server. */
  verified: boolean;
}

/**
 * What `onForwardedInvite` did, mirroring its existing decisions. `refused` is true whenever the
 * invite was turned away (the operator check refused it, or the invite was unusable); a valid
 * invite now waiting on Approve/Decline is never refused (and not yet connected).
 */
export type ForwardedInviteResult =
  | { outcome: 'awaiting-approval'; refused: false }
  | { outcome: 'refused' | 'invalid'; refused: true };

export interface InviteCallback {
  callbackQueryId: string | number;
  data: string;
  fromUserId?: number;
  chatId?: number | string;
  verified: boolean;
}

/** An own message Telegram confirmed. Message ids count per chat, so the id alone names nothing. */
export interface SentMessage { chatId: string; messageId: number }
interface Attempt { topicId: number | undefined; forward: number | undefined }

/**
 * The steps between the tap and the result: they share one message per invite, which is edited. "Finishing by
 * myself" is not one of them: it carries the way to unpair, so it stays a message of its own.
 */
const isStep = (n: PairingNotice): boolean => ['approved', 'accept-sent', 'accept-received', 'finish-received'].includes(n.kind) || (n.kind === 'finishing' && !n.auto);

/** A refused tap posts its dashboard link at most once per invite in this window (taps can repeat). */
const TAP_LINK_REPOST_MS = 10 * 60_000;
/**
 * "Owner" here is the HUMAN who may approve connections for THIS (receiving) agent, never the
 * owner an invite claims for the other agent. Neither line names anyone, and the no-owner line
 * does not claim the setting is missing: it can also be ambiguous or invalid (`resolveApprovalOwner`).
 */
export const NOT_OWNER_REFUSAL = 'Only the person who approves new connections for me can do this.';
export const NO_OWNER_REFUSAL = 'I can\'t tell who is allowed to approve new connections for me, so I can\'t approve this here.';
/** Said to someone known NOT to be the approver: no dashboard address goes to them (it is the owner's door). */
export const NOT_OWNER_DASHBOARD_LINE = 'The person who approves new connections for me can do it on my dashboard.';
/** Offered next to an invite the agent posted, when Telegram approval is on (spec §11.6). */
export const OWN_AGENT_PROMPT = 'If this invite is for another of your own agents, tap below. When that agent accepts, I\'ll finish the pairing by myself, so the only tap left is Approve on your other agent. Only tap it if you will forward the invite to your own agent.';
export const OWN_AGENT_BUTTON = 'It\'s one of my agents';
export const OWN_AGENT_DONE = 'Got it: when your other agent accepts this invite, I\'ll finish the pairing by myself and tell you here.';
/** Added when the tap could not be saved: nothing is promised beyond this run. */
export const OWN_AGENT_NOT_KEPT = ' If I restart before that, I\'ll ask you instead.';

/**
 * Who may approve a pairing in Telegram (spec §6.1 "the agent's configured operator user id").
 *
 * 1. A configured owner id (Telegram `ownerUserId`, `promptGate.ownerId`, or the agent's
 *    `monitoring.promptGate.ownerId`) always wins. Agents that have one see no change.
 * 2. With none configured, the agent's VERIFIED operator stands in, and only when it is
 *    unambiguous over the machine's whole history, not just its current bindings:
 *    - exactly ONE distinct Telegram user id has ever been verified on this machine
 *      (`TopicOperatorStore.everVerifiedOperatorUids()`, append-only). A topic's binding is
 *      replaced by whoever spoke there last, so current bindings alone would let a second group
 *      member who spoke last in the owner's topic hide the owner; AND
 *    - the current verified bindings name that same one id.
 *    Bindings are written only from authenticated, authorized inbound Telegram messages (Know
 *    Your Principal; `setAuthenticatedOperator`). Records made through the manual
 *    POST /topic-operator route are assertions: they never count and never add to or remove from
 *    the ever-verified record. Records replicated from another machine live in a separate store
 *    and are never passed here. Anything else (none, two or more ever, a mismatch) is no owner.
 *
 * Every current record is re-checked with `isVerifiedTopicOperatorBinding`, so a caller that
 * hands over raw bindings cannot make an asserted or legacy record count.
 */
export function resolveApprovalOwner(
  configuredOwner: unknown,
  operatorBindings: Iterable<unknown> | null | undefined,
  everVerifiedUids: readonly string[] | null | undefined,
): number | undefined {
  // Config is raw JSON, so an id may arrive as a string. Any configured value decides on its own:
  // a usable id is the owner, and an unusable one means no owner. A malformed setting must never
  // hand the decision to the bindings instead.
  if (configuredOwner !== undefined && configuredOwner !== null && configuredOwner !== '') {
    const n = typeof configuredOwner === 'number' ? configuredOwner
      : typeof configuredOwner === 'string' && /^\s*\d+\s*$/.test(configuredOwner) ? Number(configuredOwner) : NaN;
    return Number.isSafeInteger(n) && n > 0 ? n : undefined;
  }
  const uids = new Set<string>();
  for (const b of operatorBindings ?? []) {
    if (!isVerifiedTopicOperatorBinding(b)) continue;
    if (b.platform !== 'telegram') continue;
    uids.add(b.uid.trim());
  }
  if (uids.size !== 1) return undefined;
  const ever = new Set((everVerifiedUids ?? []).map((u) => String(u).trim()));
  const [only] = [...uids];
  if (ever.size !== 1 || !ever.has(only)) return undefined;
  const n = Number(only);
  return Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

export class PairingInviteTelegram {
  private readonly tokens = new Map<string, Pending>();
  private readonly ownAgentOffered = new Set<string>();
  private readonly now: () => number;
  private deliveringRestartNotices = false;
  private readonly tapLinkPostedAt = new Map<string, number>();
  private readonly approvalPrompts = new Map<string, ApprovalPrompt>();
  /** Finish questions put since this start: their buttons live, so they are not asked again. */
  private readonly finishAsked = new Set<string>();
  /** The step message of each running pairing. In memory only: after a restart the next step is a new message. */
  private readonly stepMessages = new Map<string, { topicId: number; message: SentMessage }>();
  /** How often each invite was forwarded anew. A step on its way when that happens belongs to the question before. */
  private readonly forwards = new Map<string, number>();
  /** Notices of one invite go out one after the other, so a step finds the message of the step before it. */
  private readonly noticeTails = new Map<string, Promise<unknown>>();

  constructor(private readonly deps: InviteTelegramDeps) {
    this.now = deps.now ?? (() => Date.now());
    deps.events.on('event', (e: InviteEvent) => { void this.onEvent(e); });
    deps.events.on('notice', (n: PairingNotice) => {
      const at = this.attempt(n.iid); // now, not when its turn comes: the invite may be forwarded anew while it waits
      void this.inOrder(n.iid, () => this.onNotice(n, at));
    });
    if (deps.restartNotices) void this.deliverRestartNotices();
    // After the caller has finished wiring this object: before that a tap may not read as provable.
    if (deps.topics?.ownAgentTaps) this.later(() => this.restoreOwnAgentTaps(), 0);
    if (deps.waitingFinishes) this.later(() => { void this.askWaitingFinishesAgain(); }, RESTART_NOTICE_RETRY_MS);
  }

  /** Where an invite stands now: a message made for this attempt is out of date once it was forwarded anew. */
  private attempt(iid: string): Attempt { return { topicId: this.topicFor(iid), forward: this.forwards.get(iid) }; }
  private superseded(iid: string, at: Attempt): boolean { return this.forwards.get(iid) !== at.forward; }

  private inOrder(iid: string, send: () => Promise<unknown>): Promise<unknown> {
    const before = this.noticeTails.get(iid);
    const tail: Promise<unknown> = (before ? before.then(send, send) : send()) // nothing before it: at once
      .finally(() => { if (this.noticeTails.get(iid) === tail) this.noticeTails.delete(iid); });
    this.noticeTails.set(iid, tail);
    return tail;
  }

  private later(fn: () => void, ms: number): void {
    (this.deps.schedule ?? ((f: () => void, wait: number) => { setTimeout(f, wait).unref?.(); }))(fn, ms);
  }

  /**
   * Sends a question again that could not be sent, with the SAME buttons: if an earlier try did arrive,
   * the duplicate check knows them. `gaveUp` runs after the last try. Before each try, and before `gaveUp`,
   * the question must still be the open one: one that is over or was asked anew ends here without a word.
   */
  private sendButtonsLater(topicId: number, text: string, buttons: Array<{ text: string; data: string }>, gaveUp: () => void, waits = BUTTON_RETRY_MS): void {
    const [wait, ...rest] = waits;
    const next = () => {
      try {
        const asked = this.tokens.get(buttons[0].data.slice(CALLBACK_PREFIX.length));
        if (!asked || !this.stillAsked(asked)) this.forgetPrompt(asked?.prompt);
        else if (wait === undefined) gaveUp();
        else this.deps.send(topicId, text, buttons).catch(() => this.sendButtonsLater(topicId, text, buttons, gaveUp, rest));
      } catch (err) {
        this.reportUndelivered('buttons sent again', err instanceof Error ? err.message : String(err));
      }
    };
    if (wait === undefined) next(); else this.later(next, wait);
  }

  /** Can a tap on this button still decide something? */
  private stillAsked(p: Pending): boolean {
    if (p.exp <= this.now()) return false;
    if (p.prompt) return this.stillSameQuestion(p.prompt);
    if (p.step === 'finish' && this.deps.waitingFinishes) return this.deps.waitingFinishes().some((w) => w.iid === p.iid);
    if (p.step === 'own-agent' && this.deps.ownOpenInvite) return Date.parse(this.deps.ownOpenInvite(p.iid)?.exp ?? '') > this.now();
    return true;
  }

  /**
   * Repeat the owner's kept own-agent taps through the button's own act (§11.6). Only for today's
   * owner, while taps can be proven, and for an invite the store still holds open with that same
   * expiry. Anything else allows nothing: the ordinary Finish question comes.
   */
  private restoreOwnAgentTaps(): void {
    try {
      if (!this.deps.enforcing()) return;
      const owner = this.deps.ownerUserId();
      for (const tap of this.deps.topics?.ownAgentTaps?.() ?? []) {
        if (owner === undefined || tap.by !== owner) continue;
        if (this.deps.ownOpenInvite?.(tap.iid)?.exp !== tap.exp || !(Date.parse(tap.exp) > this.now())) continue;
        this.deps.flow.preauthorizeFinish?.(tap.iid);
      }
    } catch (err) {
      this.reportUndelivered('kept own-agent tap', err instanceof Error ? err.message : String(err));
    }
  }

  /**
   * A restart ends the buttons of a Finish question that waits for the owner, so it is asked once more
   * per start. One that cannot be sent yet is tried again every minute until it is decided or expires.
   */
  private async askWaitingFinishesAgain(): Promise<void> {
    const waiting = () => (this.deps.waitingFinishes?.() ?? []).filter((w) => !this.finishAsked.has(w.iid));
    try {
      for (const { iid } of waiting()) {
        const topic = this.topicFor(iid);
        const w = waiting().find((x) => x.iid === iid); // looked at again right before asking: an earlier send took time
        if (!w || topic === undefined || !this.deps.enforcing()) continue;
        this.finishAsked.add(iid);
        try {
          await this.deps.send(topic, FINISH_ASKED_AGAIN + this.finishText(w), this.finishButtons(iid));
        } catch { this.finishAsked.delete(iid); /* @silent-fallback-ok — tried again in a minute */ }
      }
      if (waiting().length) this.later(() => { void this.askWaitingFinishesAgain(); }, RESTART_NOTICE_RETRY_MS);
    } catch (err) {
      this.reportUndelivered('finish question after a restart', err instanceof Error ? err.message : String(err));
    }
  }

  private finishText(e: { claimedAgent: string; claimedOwner: string }): string {
    return `The agent that calls itself "${e.claimedAgent}"${e.claimedOwner ? `, which says it belongs to ${e.claimedOwner}` : ''} accepted your pairing invite. `
      + 'Finish only if that is who you sent it to.';
  }

  /** Fresh Finish / Not them buttons; older ones for the same invite stop working. */
  private finishButtons(iid: string): Array<{ text: string; data: string }> {
    for (const [token, value] of this.tokens) if (value.iid === iid && (value.step === 'finish' || value.step === 'not-them')) this.tokens.delete(token);
    const t = this.mint(iid, ['finish', 'not-them']);
    return [{ text: 'Finish', data: t.finish }, { text: 'Not them', data: t['not-them'] }];
  }

  /**
   * Tell the operator, once each, about invites a restart cleared. A notice that could not be
   * sent (no operator topic yet, Telegram down) is retried every minute until it is sent or its
   * invite expires; a sent one is marked and never sent again.
   */
  async deliverRestartNotices(): Promise<number> {
    const src = this.deps.restartNotices;
    if (!src || this.deliveringRestartNotices) return 0; // one delivery at a time: never a double send
    this.deliveringRestartNotices = true;
    try {
      return await this.deliverRestartNoticesOnce(src);
    } finally {
      this.deliveringRestartNotices = false;
    }
  }

  private async deliverRestartNoticesOnce(src: NonNullable<InviteTelegramDeps['restartNotices']>): Promise<number> {
    let pending: RestartNotice[];
    try { pending = src.list().filter((n) => !n.telegramNotified); } catch { return 0; }
    if (pending.length === 0) return 0;
    const topic = this.deps.operatorTopicId();
    let sent = 0;
    if (topic !== undefined) {
      let tz: string | undefined;
      try { tz = await this.deps.timeZone?.(this.deps.ownerUserId()); } catch { tz = undefined; }
      for (const n of pending) {
        try {
          await this.deps.send(topic, restartNoticeText(n, tz, this.now()));
          src.markNotified(n.id);
          sent++;
        } catch { /* retried below */ }
      }
    }
    if (sent < pending.length) {
      const schedule = this.deps.schedule ?? ((fn: () => void, ms: number) => { setTimeout(fn, ms).unref?.(); });
      schedule(() => { void this.deliverRestartNotices(); }, RESTART_NOTICE_RETRY_MS);
    }
    return sent;
  }

  /** True when the text carries an invite and must not reach a session. */
  static carriesInvite(text: unknown): boolean {
    return typeof text === 'string' && findInviteToken(text) !== null;
  }

  /** The text with any invite's secret removed, for anything that records the message. */
  static scrub(text: string): string {
    return text.replace(/tlinv1:[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, 'tlinv1:[removed]');
  }

  /** "Approving in Telegram is off" with its cause when known. Never throws. */
  private offLine(withCause = true): string {
    let why: string | null = null;
    if (withCause) try { why = this.deps.whyNoButtons?.() ?? null; } catch { /* @silent-fallback-ok — the generic line still tells the owner where to go */ }
    return why
      ? `Approving in Telegram is off on this agent because ${why}.`
      : 'Approving in Telegram is off on this agent until its listener protection is fully on.';
  }

  /** "<lead> on the dashboard with your PIN: <link>", or the plain reason there is no link. Never throws. */
  private dashboardLine(lead: string, route: string): string {
    return pairingDashboardLine(readPairingOrigin(this.deps.dashboardOrigin), lead, route);
  }

  /**
   * A tap's toast cannot carry a link (Telegram shows it as plain text, 200 characters at most), so
   * the link goes into the invite's topic (else the Lifeline topic), once per invite per
   * TAP_LINK_REPOST_MS. Returns the toast's pointer to it, or the plain sentence when nothing was posted.
   */
  private async tapLink(iid: string | undefined, lead: string): Promise<string> {
    const key = iid ?? '';
    const last = this.tapLinkPostedAt.get(key);
    if (last !== undefined && this.now() - last < TAP_LINK_REPOST_MS) return 'The dashboard link is in this chat.';
    if (await this.post(iid, this.dashboardLine(lead, PAIRING_PAGE_ROUTE), 'dashboard link for a refused tap')) {
      this.tapLinkPostedAt.set(key, this.now());
      return 'I posted the dashboard link in this chat.';
    }
    return `${lead} on the dashboard's Other agents page with your PIN.`;
  }

  /** The tapper/forwarder is someone other than the agent's known approver (never true with no known approver). */
  private knownNotOwner(fromUserId: unknown): boolean {
    const owner = this.deps.ownerUserId();
    return owner !== undefined && Number(fromUserId) !== owner;
  }

  private operatorTap(fromUserId: unknown, chatId: unknown, verified: boolean, requireChat = false): string | null {
    // The cause (version, protection setup) only for the owner: a forwarded-invite refusal is posted
    // into the topic, and in a forum group other members would see it (Echo's review, 2026-10-21).
    if (!this.deps.enforcing()) return this.offLine(Number(fromUserId) === this.deps.ownerUserId());
    if (!verified) return 'This tap did not come through the agent\'s own Telegram listener.';
    const owner = this.deps.ownerUserId();
    if (owner === undefined) return NO_OWNER_REFUSAL;
    if (Number(fromUserId) !== owner) return NOT_OWNER_REFUSAL;
    const chat = this.deps.chatId();
    if (chat !== undefined && chatId !== undefined && String(chatId) !== String(chat)) return 'Wrong chat.';
    // ACT-115: a button tap must name its chat. The forward route has no chat id, and its ingress is verified.
    if (requireChat && chat !== undefined && chatId === undefined) return 'Wrong chat.';
    return null;
  }

  private mint(iid: string, steps: Step[], peerFp?: string, maxExpiryMs?: number, prompt?: ApprovalPrompt): Record<Step, string> {
    const out = {} as Record<Step, string>;
    const ids = steps.map(() => crypto.randomBytes(12).toString('hex'));
    steps.forEach((step, i) => {
      this.tokens.set(ids[i], { iid, step, exp: Math.min(this.now() + TOKEN_TTL_MS, maxExpiryMs ?? Number.POSITIVE_INFINITY), siblings: ids, peerFp, ...(prompt ? { prompt } : {}) });
      out[step] = `${CALLBACK_PREFIX}${ids[i]}`;
    });
    return out;
  }

  /** The forward route found an invite in a message. Always consumes it; says what it decided. */
  async onForwardedInvite(m: ForwardedInvite): Promise<ForwardedInviteResult> {
    const refusal = this.operatorTap(m.fromUserId, m.chatId, m.verified);
    if (refusal) {
      const where = this.knownNotOwner(m.fromUserId) ? NOT_OWNER_DASHBOARD_LINE : this.dashboardLine('Paste the invite', PAIRING_PASTE_ROUTE);
      await this.deps.send(m.topicId, `I got a pairing invite, but I can't take it from here. ${refusal} ${where}`);
      return { outcome: 'refused', refused: true };
    }
    const r = await this.deps.flow.receiveInvite(m.text);
    if (!r.ok) {
      await this.deps.send(m.topicId, `I can't use that pairing invite: ${r.reason}.`);
      return { outcome: 'invalid', refused: true };
    }
    const agent = String(r.claimedAgent ?? ''), owner = String(r.claimedOwner ?? '');
    const pending = this.deps.flow.listPendingAccepts().find((x) => x.iid === String(r.iid));
    const exp = pending?.exp ?? '';
    // The same Telegram message handed over twice is one question; forwarded anew it is a new one.
    const open = this.approvalPrompts.get(String(r.iid));
    if (open && m.messageId !== undefined && open.messageId === m.messageId && open.topicId === m.topicId) return { outcome: 'awaiting-approval', refused: false };
    for (const [token, value] of this.tokens) if (value.iid === String(r.iid) && (value.step === 'approve' || value.step === 'decline')) this.tokens.delete(token);
    try { this.deps.topics?.set(String(r.iid), m.topicId, 'recipient', exp, m.messageId); } catch { /* @silent-fallback-ok — notices fall back to the Lifeline topic */ }
    const prompt: ApprovalPrompt = { iid: String(r.iid), agent, owner, checkCode: String(pending?.checkCode ?? r.checkCode), exp, topicId: m.topicId, inviterFp: String(pending?.inviterFp ?? ''), messageId: m.messageId };
    this.approvalPrompts.set(prompt.iid, prompt);
    this.forwards.set(prompt.iid, (this.forwards.get(prompt.iid) ?? 0) + 1);
    this.stepMessages.delete(prompt.iid); // its steps begin below the new question
    await this.sendApprovalPrompt(prompt);
    return { outcome: 'awaiting-approval', refused: false };
  }

  /**
   * Asks the question with new buttons, in the topic where it began. The buttons belong to this question and end with
   * the invite. Throws when the first try fails; the later tries go on by themselves.
   */
  private async sendApprovalPrompt(prompt: ApprovalPrompt): Promise<void> {
    const inviteEnds = Date.parse(prompt.exp);
    const t = this.mint(prompt.iid, ['approve', 'decline'], undefined, Number.isFinite(inviteEnds) ? inviteEnds : undefined, prompt);
    const text = `Pair with the agent that calls itself "${prompt.agent}"${prompt.owner ? `, which says it belongs to ${prompt.owner}` : ''}? `
      + `Only approve if you know who sent you this. Check code (optional, to read to them): ${prompt.checkCode}`;
    const buttons = [{ text: 'Approve', data: t.approve }, { text: 'Decline', data: t.decline }];
    try { await this.deps.send(prompt.topicId, text, buttons); } catch (err) {
      this.sendButtonsLater(prompt.topicId, text, buttons, () => {
        this.forgetPrompt(prompt);
        void this.post(prompt.iid, `I could not show the buttons for pairing with "${prompt.agent}". Forward the invite again, or use the dashboard. ${this.dashboardLine('Decide on this pairing', PAIRING_PAGE_ROUTE)}`, 'approval buttons', undefined, true);
      });
      throw err;
    }
  }

  /** Is this still the open question? A repost makes a new one; the invite behind it must be the same and not over. */
  private stillSameQuestion(prompt: ApprovalPrompt): boolean {
    if (this.approvalPrompts.get(prompt.iid) !== prompt) return false;
    if (!prompt.exp) return true; // the engine listed no such invite when it was asked: it decides by itself
    const now = this.deps.flow.listPendingAccepts().find((x) => x.iid === prompt.iid);
    return !!now && now.exp === prompt.exp && !(Date.parse(prompt.exp) <= this.now())
      && String(now.inviterFp ?? '') === prompt.inviterFp && String(now.checkCode ?? prompt.checkCode) === prompt.checkCode;
  }

  /** Forgets this question and its buttons, never a newer one for the same invite. */
  private forgetPrompt(prompt: ApprovalPrompt | undefined): void {
    if (!prompt) return;
    for (const [token, value] of this.tokens) if (value.prompt === prompt) this.tokens.delete(token);
    if (this.approvalPrompts.get(prompt.iid) === prompt) this.approvalPrompts.delete(prompt.iid);
  }

  /** A button tap. Returns false when the data is not ours (the caller handles it). */
  async onCallback(c: InviteCallback): Promise<boolean> {
    if (typeof c.data !== 'string' || !c.data.startsWith(CALLBACK_PREFIX)) return false;
    const refusal = this.operatorTap(c.fromUserId, c.chatId, c.verified, true);
    const id = c.data.slice(CALLBACK_PREFIX.length);
    if (refusal) {
      // Not consumed: the real owner can still tap the same button.
      const pointer = this.knownNotOwner(c.fromUserId) ? NOT_OWNER_DASHBOARD_LINE : await this.tapLink(this.tokens.get(id)?.iid, 'Decide on this pairing');
      await this.deps.answer(c.callbackQueryId, `${refusal} ${pointer}`);
      return true;
    }
    const p = this.tokens.get(id);
    if (!p || p.exp < this.now()) {
      this.tokens.delete(id);
      this.forgetPrompt(p?.prompt);
      await this.deps.answer(c.callbackQueryId, `This button has expired or was already used. ${await this.tapLink(p?.iid, 'See where this pairing stands')}`);
      return true;
    }
    for (const s of p.siblings) this.tokens.delete(s); // one decision per prompt
    if (p.prompt && !this.stillSameQuestion(p.prompt)) {
      this.forgetPrompt(p.prompt);
      await this.deps.answer(c.callbackQueryId, `This button has expired or was already used. ${await this.tapLink(p.iid, 'See where this pairing stands')}`);
      return true;
    }
    const at = this.attempt(p.iid);
    let r: Result;
    try {
      r = p.step === 'approve' ? this.deps.flow.approveAccept(p.iid)
        : p.step === 'decline' ? this.deps.flow.declineAccept(p.iid)
        : p.step === 'finish' ? this.deps.flow.approveFinish(p.iid)
        : p.step === 'own-agent' ? (this.deps.flow.preauthorizeFinish?.(p.iid) ?? { ok: false as const, reason: 'finishing by myself is not available on this agent' })
        : p.step === 'unpair' ? (p.peerFp ? (this.deps.unpairPeer?.(p.peerFp) ?? { ok: false as const, reason: 'unpair is not available on this agent' }) : { ok: false as const, reason: 'the peer fingerprint is missing' })
        : this.deps.flow.rejectFinish(p.iid);
    } catch (error) {
      this.forgetPrompt(p.prompt);
      throw error;
    }
    // The toast is the instant answer; the handshake's notices (spec §11.7) post the fuller line in
    // the invite's topic at the same moment ("Approved — finishing the connection with …").
    const done: Record<Step, string> = {
      approve: 'Approved. Finishing the connection and checking we can talk…',
      decline: 'Declined. Nothing was paired.',
      finish: 'Finishing. Checking we can talk…',
      'not-them': 'Not paired. That invite is used up; make a new one if you still want to pair.',
      'own-agent': OWN_AGENT_DONE,
      unpair: 'Unpaired. This agent is no longer trusted.',
    };
    // Only this one answer means: nothing was sent, a new pin was taken back, the invite still waits (flow.approveAccept).
    const unsent = !r.ok && p.step === 'approve' && r.reason.startsWith('could not send the accept (') ? p.prompt : undefined;
    const askAgain = !!unsent?.exp && this.stillSameQuestion(unsent);
    if (!askAgain) this.forgetPrompt(p.prompt);
    const failure = r.ok ? '' : unsent
      ? `That didn't work${this.deps.connectionTaken?.() ? '. Another computer is using the connection to that agent' : ': your answer could not be sent to the other agent'}. Nothing was paired${askAgain ? '; you can try again below' : ''}.`
      : `That didn't work: ${r.reason}.`;
    if (r.ok && p.step === 'own-agent' && !this.deps.topics?.keepOwnAgentTap?.(p.iid, Number(c.fromUserId))) done['own-agent'] += OWN_AGENT_NOT_KEPT;
    await this.deps.answer(c.callbackQueryId, r.ok ? done[p.step] : failure);
    if (r.ok && p.step === 'own-agent') await this.post(p.iid, done['own-agent'], 'own-agent confirmation');
    if (!r.ok && (p.step === 'approve' || p.step === 'finish')) await this.inOrder(p.iid, async () => {
      if (this.superseded(p.iid, at)) return; // the tap itself was answered; the new question stands below
      this.stepMessages.delete(p.iid); // a new try begins below this message
      await this.post(p.iid, failure, `${p.step} failure`, undefined, true, undefined, undefined, at.topicId);
    });
    // Asked again last, so the buttons stand below; looked at again, because the invite may have been posted anew meanwhile.
    if (unsent && askAgain) {
      if (!this.stillSameQuestion(unsent)) this.forgetPrompt(unsent);
      else try { await this.sendApprovalPrompt(unsent); } catch (err) {
        this.reportUndelivered('fresh approval buttons', err instanceof Error ? err.message : String(err));
      }
    }
    return true;
  }

  /** The topic an invite's messages go to: its own (spec §11.8), else the Lifeline topic. */
  topicFor(iid: string | undefined): number | undefined {
    let own: number | undefined;
    try { own = iid ? this.deps.topics?.get(iid) : undefined; } catch { own = undefined; }
    return own ?? this.deps.operatorTopicId();
  }

  /**
   * Post a pairing message for `iid`. A message that cannot be delivered is reported, never dropped silently.
   * With `gaveUp` a question with buttons is also sent again on its own (sendButtonsLater).
   */
  private async post(iid: string | undefined, text: string, what: string, buttons?: Array<{ text: string; data: string }>, outcome = false, gaveUp?: () => void, sent?: (message: SentMessage) => void, topic = this.topicFor(iid)): Promise<boolean> {
    if (topic === undefined) {
      this.reportUndelivered(what, 'this invite has no topic and the agent has no Lifeline topic to fall back to');
      return false;
    }
    try {
      const anchor = outcome && iid ? this.deps.topics?.outcomeAnchor?.(iid, topic) : undefined;
      const message = await this.deps.send(topic, text, buttons, anchor);
      if (message) sent?.(message);
      return true;
    } catch (err) {
      this.reportUndelivered(what, `sending to ${topicRef(topic)} failed: ${err instanceof Error ? err.message : String(err)}`);
      if (buttons?.length && gaveUp) this.sendButtonsLater(topic, text, buttons, gaveUp);
      return false;
    }
  }

  /** One step of a running pairing: the text of its step message is replaced; when that is not possible, a new message. */
  private async postStep(iid: string, text: string, what: string, at: Attempt): Promise<void> {
    if (this.superseded(iid, at)) return; // asked anew meanwhile: an old step does not go below the new question
    const topic = at.topicId;
    const last = this.stepMessages.get(iid);
    if (last && topic !== undefined && last.topicId === topic && this.deps.edit && this.deps.chatOf?.(topic) === last.message.chatId) {
      try { if (await this.deps.edit(last.message, text)) return; } catch { /* @silent-fallback-ok — not silent: the step goes out as a new message below */ }
      if (this.superseded(iid, at)) return;
    }
    if (this.stepMessages.get(iid) === last) this.stepMessages.delete(iid);
    // Always the topic this step began in, never one the invite moved to meanwhile.
    await this.post(iid, text, what, undefined, true, undefined, (message) => {
      if (topic !== undefined && !this.superseded(iid, at)) this.stepMessages.set(iid, { topicId: topic, message });
    }, topic);
  }

  private reportUndelivered(what: string, reason: string): void {
    try {
      if (this.deps.reportUndelivered) this.deps.reportUndelivered(what, reason);
      else console.warn(`[pairing-invite] ${what} not delivered: ${reason}`);
    } catch { /* @silent-fallback-ok — the reporter itself failed; the pairing state is already recorded */ }
  }

  /**
   * The agent posted a message in a topic. If it carries one of this agent's own OPEN invites, remember
   * that topic for the invite (spec §11.8) and, when Telegram approval is on, offer the owner the
   * "It's one of my agents" button there (spec §11.6). Never changes or blocks the message itself.
   */
  async noteOutboundInvite(text: unknown, topicId: number): Promise<void> {
    try {
      if (typeof text !== 'string' || !Number.isSafeInteger(topicId)) return;
      const token = findInviteToken(text);
      if (!token) return;
      const d = decodeInvite(token);
      if (!d.ok) return;
      const iid = d.invite.iid;
      const own = this.deps.ownOpenInvite?.(iid);
      if (!own) return;
      this.deps.topics?.set(iid, topicId, 'inviter', own.exp);
      if (!this.deps.flow.preauthorizeFinish || !this.deps.enforcing() || this.ownAgentOffered.has(iid)) return;
      this.ownAgentOffered.add(iid);
      const t = this.mint(iid, ['own-agent']);
      await this.post(iid, OWN_AGENT_PROMPT, 'own-agent offer', [{ text: OWN_AGENT_BUTTON, data: t['own-agent'] }], false, () => {
        this.ownAgentOffered.delete(iid); // posted again, it is offered again
        this.deps.tellSession?.(topicId, `The pairing invite you posted in this topic has no "${OWN_AGENT_BUTTON}" button: it could not be sent. The invite itself works; the owner is asked to tap Finish when the other agent accepts. Say so if they wait for the button.`);
      });
    } catch (err) {
      this.reportUndelivered('invite topic record', err instanceof Error ? err.message : String(err));
    }
  }

  /** The invite route was told which topic an invite belongs to (spec §11.8). */
  noteInviteTopic(iid: string, topicId: number, exp: string): void {
    try { this.deps.topics?.set(iid, topicId, 'inviter', exp); } catch (err) {
      this.reportUndelivered('invite topic record', err instanceof Error ? err.message : String(err));
    }
  }

  private async onNotice(n: PairingNotice, at: Attempt): Promise<void> {
    if (isStep(n)) return this.postStep(n.iid, pairingNoticeText(n), `pairing notice ${n.kind}`, at);
    if (n.kind !== 'finishing') this.stepMessages.delete(n.iid); // the pairing ended: a later word about it is a new message
    const autoBound = n.kind === 'finishing' && n.auto;
    const unpairLine = autoBound ? this.dashboardLine('unpair it', PAIRING_PAGE_ROUTE) : undefined;
    const buttons = autoBound && this.deps.enforcing()
      ? [{ text: 'Unpair', data: this.mint(n.iid, ['unpair'], n.peerFp).unpair }]
      : undefined;
    await this.post(n.iid, pairingNoticeText(n, { unpairLine }), `pairing notice ${n.kind}`, buttons, true);
  }

  private async onEvent(e: InviteEvent): Promise<void> {
    const iid = 'iid' in e ? e.iid : undefined;
    if (e.kind === 'finish-prompt') {
      const text = `${this.finishText(e)} Check code (optional): ${e.checkCode}`;
      this.finishAsked.add(e.iid);
      if (this.deps.enforcing()) {
        await this.post(iid, text, 'finish prompt', this.finishButtons(e.iid), false, () => {
          void this.post(iid, `I could not show the buttons for finishing the pairing with "${e.claimedAgent}". ${this.dashboardLine('Finish it', PAIRING_PAGE_ROUTE)}`, 'finish buttons');
        });
      } else {
        await this.post(iid, `${text} ${this.offLine()} ${this.dashboardLine('Finish it', PAIRING_PAGE_ROUTE)}`, 'finish prompt');
      }
    } else if (e.kind === 'second-accept-alarm') {
      await this.post(iid, `Warning: two agents used the same pairing invite, so it got out. The second one calls itself "${e.lateClaimedAgent}". `
        + 'I paused the first one: it cannot receive anything secret. Make a new invite and send it privately.', 'second-accept alarm');
    } else if (e.kind === 'invite-used-elsewhere') {
      await this.post(iid, 'The pairing invite you accepted had already been used by another agent, so nothing was paired. Ask the sender for a new invite and tell them theirs got out.', 'invite-used-elsewhere notice');
    }
    // 'paired' from the engine means the key is pinned; the handshake's 'paired' notice (after the
    // hello, spec §11.4) is what the operator is told, on BOTH sides.
  }
}
