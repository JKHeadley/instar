/**
 * Temporary Threadline text sends to locally verified peers under the owner's recorded policy.
 *
 * Three pieces, all pure or in-memory, with one attended machine-local opt-in:
 *  - `standingPeerEligibility`: whether a peer may receive a standing send, from its LOCAL trust
 *    profile only (never relay directory resolution).
 *  - `standingSendActionId`: the canonical identity of one exact send (destination key, message and
 *    every dispatch-affecting option), so the dispatch route can recompute it from its own body.
 *  - `StandingSendAdmissions`: single-use, 30-second admission records held by the server process.
 *    A restart drops them, so dispatch refuses.
 *
 * Caller binding, stated plainly: neither MCP transport proves which session calls (both carry a
 * self-declared session name). The grant is scoped to this AGENT, not a session. A record admits
 * exactly one send of exactly the admitted message to exactly the admitted key, once; another local
 * caller replaying the same body can only consume that same admitted send. No session-authentication
 * claim is made.
 */
import crypto from 'node:crypto';
import { computeFingerprint } from './client/MessageEncryptor.js';
import { maskInbound } from '../messaging/inboundCredentialMask.js';
import type { ExternalOperationGate } from '../core/ExternalOperationGate.js';
import type { AgentTrustProfile } from './AgentTrustManager.js';
import { TrustProfilesUnavailableError } from './AgentTrustManager.js';
import type { ThreadLogEntry } from './ThreadLog.js';
import { explicitReplyReferences } from './InboundIdLedger.js';

/** A full Threadline fingerprint: exactly 32 lowercase hex characters. */
export const STANDING_FP_RE = /^[0-9a-f]{32}$/;
const IDENTITY_PUB_RE = /^[0-9a-f]{64}$/;
export const STANDING_ADMISSION_TTL_MS = 30_000;
/** Memory bound: at most this many live records; new admissions past it are refused. */
export function classifyStandingSender(
  configuredPool: boolean,
  ownMachineId: string | null,
  activeMachineIds: readonly string[],
): 'standalone' | 'pool' | 'unknown' {
  if (ownMachineId === null) return !configuredPool && activeMachineIds.length === 0 ? 'standalone' : 'unknown';
  if (!activeMachineIds.includes(ownMachineId)) return 'unknown';
  return configuredPool || activeMachineIds.length > 1 ? 'pool' : 'standalone';
}

export const STANDING_ADMISSION_MAX = 256;

/** Canonical send policy, checked on the real evaluation route and again at dispatch. */
export function standingThreadlineHardRestriction(gate: ExternalOperationGate | null | undefined): string | null {
  if (!gate) return 'operation-gate-unavailable';
  const permissions = gate.getServicePermissions('threadline');
  if (permissions?.blocked?.includes('modify')
    || (permissions?.permissions.length && !permissions.permissions.includes('modify'))
    || permissions?.requireApproval?.includes('modify')) return 'threadline-operation-restricted';
  // threadline_send derives a single reversible modify under the existing effect rules.
  const low = gate.getAutonomyProfile().low;
  return low === 'approve' || low === 'block' ? 'global-operation-restricted' : null;
}


export type StandingEligibility =
  | { ok: true; fp: string; pinnedPub: string; keyDigest: string; pairingId: string }
  | { ok: false; reason: string };

/** sha256 hex of the full 32-byte identity key, the value compared at dispatch. */
export function identityKeyDigest(pinnedPubHex: string): string {
  return crypto.createHash('sha256').update(Buffer.from(pinnedPubHex, 'hex')).digest('hex');
}

/**
 * Eligibility for a standing send. The address must be an explicit full fingerprint; the profile
 * must be the local, current mutual verification of exactly the pinned key whose
 * cryptographic fingerprint matches the address. A local SAS or invite record can qualify.
 */
export function standingPeerEligibility(address: string, profile: AgentTrustProfile | null | undefined): StandingEligibility {
  if (typeof address !== 'string' || !STANDING_FP_RE.test(address)) return { ok: false, reason: 'address-not-full-fingerprint' };
  if (!profile) return { ok: false, reason: 'unknown-peer' };
  if (profile.pairingState !== 'mutual-verified') return { ok: false, reason: 'not-mutual-verified' };
  if (profile.source !== 'mutual-verified') return { ok: false, reason: 'source-not-mutual-verified' };
  if (profile.pairingMethod !== 'sas' && profile.pairingMethod !== 'invite') return { ok: false, reason: 'unproven-pairing-method' };
  if (profile.inheritedFromMachine) return { ok: false, reason: 'inherited' };
  if (profile.invitePausedReason !== undefined) return { ok: false, reason: 'paused' };
  if (profile.level === 'untrusted' || profile.blockedOperations?.includes('message')) {
    return { ok: false, reason: 'peer-message-restricted' };
  }
  const pub = typeof profile.peerIdentityPub === 'string' ? profile.peerIdentityPub.toLowerCase() : '';
  if (!IDENTITY_PUB_RE.test(pub)) return { ok: false, reason: 'no-pinned-key' };
  // The production fingerprint rule (threadline-core computeFingerprint), never an assumed prefix.
  if (computeFingerprint(Buffer.from(pub, 'hex')) !== address) return { ok: false, reason: 'key-does-not-match-address' };
  if (!profile.pairingId || !profile.verifiedAt || !Number.isFinite(Date.parse(profile.verifiedAt))) {
    return { ok: false, reason: 'missing-verification-record' };
  }
  return { ok: true, fp: address, pinnedPub: pub, keyDigest: identityKeyDigest(pub), pairingId: profile.pairingId };
}

/**
 * The standing path sends exactly one ordinary message in an existing authenticated thread. The
 * pinned transport carries only the message and thread, so every other dispatch-affecting option
 * must be absent or at its default; a non-default value is refused at BOTH seams by this one shared
 * normalization (never silently dropped). The helpers' own `originSessionName` is tolerated and
 * never used.
 */
/**
 * The explicit, transport-carried discriminator: a request with `dispatch: 'standing'` is ALWAYS
 * decided on the standing path (sent on the pinned key under a live admission, or refused); a
 * request without it is ordinary traffic under its own, independently enforced authorization.
 * Selection never depends on a cache, so a restart or an expiry cannot turn a standing request into
 * an ordinary one.
 */
export const STANDING_DISCRIMINATOR_FIELD = 'dispatch';
export const STANDING_DISCRIMINATOR_VALUE = 'standing';
export function isStandingRequest(fields: Record<string, unknown> | null | undefined): boolean {
  return !!fields && fields[STANDING_DISCRIMINATOR_FIELD] === STANDING_DISCRIMINATOR_VALUE;
}

export const STANDING_TOLERATED_FIELDS: ReadonlySet<string> = new Set(['originSessionName', 'groundingAck']);
export type StandingNormalized = { address: string; message: string; threadId: string };

export function normalizeStandingRequest(fields: Record<string, unknown>, addressField: 'targetAgent' | 'agentId'):
  { ok: true; value: StandingNormalized } | { ok: false; reason: string } {
  const allowed = new Set([addressField, 'message', 'threadId', 'newThread', 'waitForReply', 'timeoutSeconds', STANDING_DISCRIMINATOR_FIELD]);
  const extra = Object.keys(fields).filter((k) => fields[k] !== undefined && !allowed.has(k) && !STANDING_TOLERATED_FIELDS.has(k)).sort();
  if (extra.length) return { ok: false, reason: `unsupported-field:${extra.join(',')}` };
  if (fields.newThread !== undefined && fields.newThread !== false) return { ok: false, reason: 'unsupported-value:newThread' };
  if (fields.waitForReply !== undefined && fields.waitForReply !== false) return { ok: false, reason: 'unsupported-value:waitForReply' };
  if (fields.timeoutSeconds !== undefined && fields.timeoutSeconds !== 120) return { ok: false, reason: 'unsupported-value:timeoutSeconds' };
  if (typeof fields.threadId !== 'string' || !fields.threadId.trim()) return { ok: false, reason: 'explicit-thread-required' };
  if (typeof fields.message !== 'string' || !fields.message) return { ok: false, reason: 'no-message' };
  const address = typeof fields[addressField] === 'string' ? (fields[addressField] as string).toLowerCase() : '';
  return { ok: true, value: { address, message: fields.message, threadId: fields.threadId } };
}

/** The exact send, executed exactly: destination key, message, thread. Nothing else exists on this path. */
export function standingSendActionId(a: { fp: string; keyDigest: string; message: string; threadId: string | null }): string {
  return crypto.createHash('sha256').update(JSON.stringify(['instar-standing-peer-send-v3', a.fp, a.keyDigest, a.message, a.threadId])).digest('hex');
}

/** What an admission is bound to besides the action: the grant that admitted it and the lease. */
export interface StandingAdmissionBinding {
  actionId: string;
  fp: string;
  keyDigest: string;
  grantId: string;
  pairingId: string;
  holder: string;
  leaseEpoch: string | number;
}

interface Held extends StandingAdmissionBinding { expiresAt: number }

export class StandingSendAdmissions {
  private readonly held = new Map<string, Held>();
  constructor(private readonly now: () => number = Date.now) {}

  private sweep(): void {
    const t = this.now();
    for (const [k, v] of this.held) if (v.expiresAt <= t) this.held.delete(k);
  }

  admit(b: StandingAdmissionBinding): boolean {
    this.sweep();
    if (this.held.has(b.actionId)) return false;
    if (this.held.size >= STANDING_ADMISSION_MAX) return false;
    this.held.set(b.actionId, { ...b, expiresAt: this.now() + STANDING_ADMISSION_TTL_MS });
    return true;
  }

  consume(expected: StandingAdmissionBinding): { ok: true } | { ok: false; reason: string } {
    this.sweep();
    const rec = this.held.get(expected.actionId);
    if (!rec) return { ok: false, reason: 'no-admission' };
    this.held.delete(expected.actionId);
    if (rec.fp !== expected.fp || rec.keyDigest !== expected.keyDigest || rec.pairingId !== expected.pairingId) return { ok: false, reason: 'destination-changed' };
    if (rec.grantId !== expected.grantId) return { ok: false, reason: 'grant-changed' };
    if (rec.holder !== expected.holder || String(rec.leaseEpoch) !== String(expected.leaseEpoch)) return { ok: false, reason: 'lease-changed' };
    return { ok: true };
  }

  size(): number { this.sweep(); return this.held.size; }
}

/** What the boundaries re-read. Supplied by the server; the grant source is Identity's scoped proof. */
export interface StandingDispatchDeps {
  admissions: StandingSendAdmissions;
  profileOf: (fp: string) => AgentTrustProfile | null | undefined;
  /**
   * The current owner policy revision, or null if it no longer permits the operation.
   * Pairing and thread scope are checked independently.
   */
  activeGrantId: (peer: { fp: string; keyDigest: string }) => string | null;
  lease: () => { holder: string; epoch: string | number } | null;
  /** The peer fingerprint a thread belongs to, or null when unknown. A named thread must be the intended peer's. */
  threadPeer: (threadId: string) => string | null;
  auditSubmitted?: (result: { fp: string; pairingId: string; messageId: string }) => void;
  sendPinned: (fp: string, pinnedPub: string, message: string, threadId: string) => { messageId: string; threadId: string };
}

export type StandingDispatchResult =
  | { outcome: 'submitted'; messageId: string; threadId: string }
  | { outcome: 'refused'; reason: string };

/**
 * Integration seam 1: the operation gate, for `threadline_send` calls that carry the
 * standing discriminator. Without it: `handled: false` (ordinary traffic, today's admission). With
 * it, the verdict is always explicit: `proceed` (record written) or `refuse` with the reason. The
 * existing hard gates (credential-share and the rest) run FIRST and their verdict is an explicit
 * refusal here; the standing path never carries what a hard gate stops.
 */
export function standingGateBranch(
  toolName: string, toolInput: unknown,
  deps: Pick<StandingDispatchDeps, 'admissions' | 'profileOf' | 'activeGrantId' | 'lease' | 'threadPeer'> & { hardGate: (toolInput: Record<string, unknown>) => string | null },
): { handled: false } | { handled: true; action: 'proceed'; actionId: string } | { handled: true; action: 'refuse'; reason: string } {
  if (!STANDING_SEND_TOOL_NAMES.has(toolName)) return { handled: false };
  if (!toolInput || typeof toolInput !== 'object' || Array.isArray(toolInput)) return { handled: false };
  const input = toolInput as Record<string, unknown>;
  if (!isStandingRequest(input)) return { handled: false };
  const refuse = (reason: string) => ({ handled: true as const, action: 'refuse' as const, reason });
  const hard = deps.hardGate(input);
  if (hard) return refuse(`hard-gate:${hard}`);
  const d = decideStanding(input, 'agentId', deps);
  if (!d.ok) return refuse(d.reason);
  const ok = deps.admissions.admit(d.binding);
  return ok ? { handled: true, action: 'proceed', actionId: d.binding.actionId } : refuse('admission-refused');
}

/**
 * Integration seam 2: the top of `/threadline/relay-send`. A request carrying the standing
 * discriminator is ALWAYS decided here: sent once on the pinned key under a live, matching admission,
 * or refused (absent, expired, duplicate, rotated, revoked, grant or lease changed, thread of another
 * peer, unsupported field). It never falls through. A request without it is ordinary traffic and
 * continues to the existing path, whose authorization is enforced independently.
 */
export function standingRelaySendBranch(
  body: Record<string, unknown>, deps: StandingDispatchDeps,
  /** From the route: a thread the route itself decided, which must be the admitted one. */
  opts: { routeThreadId?: string } = {},
): { handled: false } | { handled: true; result: StandingDispatchResult } {
  if (!isStandingRequest(body)) return { handled: false };
  const refuse = (reason: string) => ({ handled: true as const, result: { outcome: 'refused' as const, reason } });
  const d = decideStanding(body, 'targetAgent', deps);
  if (!d.ok) return refuse(d.reason);
  const { binding, pinnedPub, message, threadId } = d;
  if (opts.routeThreadId !== undefined && opts.routeThreadId !== threadId) return refuse('thread-decided-differently');
  // SEC-164, unconditional on this path: the admission is bound to the exact text the caller wrote,
  // and ONLY the masked text is ever encrypted and sent. There is no raw-text fallback; a failed check refuses.
  const masked = maskInbound(message, { enabled: true });
  if (masked.outcome === 'failed' || typeof masked.text !== 'string') return refuse('secret-check-failed');
  const taken = deps.admissions.consume(binding);
  if (!taken.ok) return refuse(taken.reason);
  let sent: { messageId: string; threadId: string };
  try {
    sent = deps.sendPinned(binding.fp, pinnedPub, masked.text, threadId);
  } catch {
    // The admission is spent; a retry needs a fresh admission. No fallback to any other transport.
    // A fixed, typed code: the error's own text never crosses into a response (it can carry content
    // or transport details).
    return refuse('pinned-send-failed');
  }
  try {
    deps.auditSubmitted?.({ fp: binding.fp, pairingId: binding.pairingId, messageId: sent.messageId });
  } catch { /* @silent-fallback-ok — a send already accepted by the transport must not be retried */ }
  return { handled: true, result: { outcome: 'submitted', messageId: sent.messageId, threadId: sent.threadId } };
}

/** Shared by both seams: normalization, eligibility, the per-peer grant, the lease and the thread's peer. */
function decideStanding(
  fields: Record<string, unknown>, addressField: 'targetAgent' | 'agentId',
  deps: Pick<StandingDispatchDeps, 'profileOf' | 'activeGrantId' | 'lease' | 'threadPeer'>,
): { ok: true; binding: StandingAdmissionBinding; pinnedPub: string; message: string; threadId: string } | { ok: false; reason: string } {
  const n = normalizeStandingRequest(fields, addressField);
  if (!n.ok) return n;
  let profile: AgentTrustProfile | null | undefined;
  try { profile = deps.profileOf(n.value.address); }
  catch (error) {
    if (!(error instanceof TrustProfilesUnavailableError)) throw error;
    return { ok: false, reason: 'trust-profiles-unavailable' };
  }
  const elig = standingPeerEligibility(n.value.address, profile);
  if (!elig.ok) return elig;
  const owner = deps.threadPeer(n.value.threadId);
  if (owner === null) return { ok: false, reason: 'unknown-thread' };
  if (owner.toLowerCase() !== elig.fp) return { ok: false, reason: 'thread-of-another-peer' };
  const grantId = deps.activeGrantId({ fp: elig.fp, keyDigest: elig.keyDigest });
  if (!grantId) return { ok: false, reason: 'no-grant-for-this-peer' };
  const lease = deps.lease();
  if (!lease) return { ok: false, reason: 'lease-not-held' };
  const actionId = standingSendActionId({ fp: elig.fp, keyDigest: elig.keyDigest, message: n.value.message, threadId: n.value.threadId });
  return { ok: true, binding: { actionId, fp: elig.fp, keyDigest: elig.keyDigest, grantId, pairingId: elig.pairingId, holder: lease.holder, leaseEpoch: lease.epoch },
    pinnedPub: elig.pinnedPub, message: n.value.message, threadId: n.value.threadId };
}

/** The MCP tool names a standing send arrives under at the operation gate (both transports). */
export const STANDING_SEND_TOOL_NAMES: ReadonlySet<string> = new Set(['mcp__threadline__threadline_send', 'threadline_send']);

// The ordinary MCP send schema carries no owner decision, credential payload or other action.
const CHAT_FIELDS = new Set(['agentId', 'message', 'threadId', 'inReplyTo', 'inReplyToIds', 'originTopicId',
  'purpose', 'newThread', 'waitForReply', 'timeoutSeconds', 'groundingAck']);

export interface OrdinarySendDeps {
  profileOf(fp: string): AgentTrustProfile | null | undefined;
  threadPeer(id: string): string | null;
  resolveName(name: string): string | null;
  /**
   * The full fingerprint of the paired agent that a short address means. Null: it cannot be used, and no name is tried
   * instead. Undefined: it is no short address, or it is the name of an agent the caller may see.
   */
  resolveShortAddress?(address: string): string | null | undefined;
  knownLocal?(fp: string): boolean;
  /** The recorded peer of the thread's latest message, when that message is this authenticated inbound; else null. */
  latestInboundPeer?(threadId: string, messageId: string): string | null;
  /** True when the trust profile kept under this name or fingerprint does not allow messages. */
  messagesBlocked?(address: string): boolean;
}

/**
 * The agent that wrote this message, when it is the newest entry of the thread and that agent wrote every received one.
 * Our own later entry, another or a missing author and a list that was cut short all give null. Entries come oldest first.
 */
export function authorOfLatestInbound(page: { entries: readonly ThreadLogEntry[]; hasMore: boolean }, messageId: string): string | null {
  const last = page.entries.at(-1);
  if (page.hasMore || last?.direction !== 'inbound' || last.messageId !== messageId) return null;
  // Received entries only: our own may name a neighbour by its key where its messages carry its name.
  // Rows from before the signature was recorded hold the bare name and no label. Only those may count as the proven
  // sender's own. A key, a newer row with a label or another author never does.
  const proven = !!last.peerFingerprint && last.author?.agentFingerprint === last.peerFingerprint;
  const oldNameRow = (e: ThreadLogEntry) => !e.author?.name && !/^[0-9a-f]{32,}$/i.test(e.peerFingerprint ?? '')
    && (e.author?.agentFingerprint ?? e.peerFingerprint) === e.peerFingerprint;
  const sameAuthor = page.entries.every(e => e.direction === 'outbound' || e.peerFingerprint === last.peerFingerprint
    || (proven && !!last.author.name && e.peerFingerprint === last.author.name && oldNameRow(e)));
  return sameAuthor ? last.peerFingerprint ?? null : null;
}

export function ordinaryPairedSend(toolName: string, input: Record<string, unknown>, deps: OrdinarySendDeps): 'ordinary' | 'governed' | 'mismatch' {
  const verdict = pairedSendVerdict(toolName, input, deps);
  return verdict === 'governed' && answersLatestMessage(toolName, input, deps) ? 'ordinary' : verdict;
}

/**
 * A reply to the agent that wrote last on this thread needs no pairing: it answers that agent and reaches nobody new.
 * Who wrote last comes from the recorded message, never from the call. A neighbour on this machine is recorded by name.
 */
function answersLatestMessage(toolName: string, input: Record<string, unknown>, deps: OrdinarySendDeps): boolean {
  if (!isPlainSend(toolName, input) || !input.threadId || !input.inReplyTo) return false;
  const writer = deps.latestInboundPeer?.(input.threadId as string, input.inReplyTo as string)?.toLowerCase();
  if (!writer) return false;
  const address = input.agentId as string;
  const name = address.replace(/:[a-f0-9]{4,32}$/i, ''); // the hook may add the resolved fingerprint to a name
  const fp = (/^[a-f0-9]{16,64}$/i.test(address) ? address : deps.resolveName(address))?.toLowerCase();
  if (writer !== name.toLowerCase() && writer !== fp) return false;
  if (deps.messagesBlocked?.(name) || (fp && deps.messagesBlocked?.(fp))) return false;
  const recorded = deps.threadPeer(input.threadId as string)?.toLowerCase();
  return !recorded || recorded === writer || recorded === fp;
}

function isPlainSend(toolName: string, input: Record<string, unknown>): boolean {
  return STANDING_SEND_TOOL_NAMES.has(toolName) && !!input && !Object.keys(input).some(k => !CHAT_FIELDS.has(k))
    && typeof input.agentId === 'string' && !!input.agentId.trim()
    && typeof input.message === 'string' && !!input.message.trim()
    && (input.threadId === undefined || typeof input.threadId === 'string')
    && (input.inReplyTo === undefined || (typeof input.inReplyTo === 'string' && !!input.threadId))
    && (!Object.prototype.hasOwnProperty.call(input, 'inReplyToIds') || explicitReplyReferences(input.inReplyTo, input.inReplyToIds) !== null);
}

function pairedSendVerdict(toolName: string, input: Record<string, unknown>, deps: OrdinarySendDeps): 'ordinary' | 'governed' | 'mismatch' {
  if (!isPlainSend(toolName, input)) return 'governed';
  const address = input.agentId as string;
  const short = deps.resolveShortAddress?.(address);
  if (short === null) return 'governed';
  const fp = short ?? (/^[a-f0-9]{16,64}$/i.test(address) ? address.toLowerCase() : deps.resolveName(address));
  if (!fp || !STANDING_FP_RE.test(fp)) return 'governed';
  const profile = deps.profileOf(fp);
  if (!profile || profile.blockedOperations?.includes('message')
    || (profile.allowedOperations?.length && !profile.allowedOperations.includes('message'))) return 'governed';
  // Relay contact is evidence for ordinary chat only. Creating a default profile
  // is insufficient. Pending, failed, inherited and paused pairings never qualify here.
  const owner = input.threadId ? deps.threadPeer(input.threadId as string) : null;
  // A short address reaches proven pairings only.
  const contact = !short && profile.fingerprint === fp && profile.source !== 'mutual-verified'
    && profile.allowedOperations?.includes('message')
    && ['verified', 'trusted', 'autonomous'].includes(profile.level)
    && profile.pairingState === undefined && profile.pairingMethod === undefined
    && !profile.pairingId && !profile.inheritedFromMachine && profile.invitePausedReason === undefined
    && (profile.history?.messagesReceived > 0
      || owner?.toLowerCase() === fp || deps.knownLocal?.(fp));
  if (!contact && !standingPeerEligibility(fp, profile).ok) return 'governed';
  return owner && owner.toLowerCase() !== fp ? 'mismatch' : 'ordinary';
}

/**
 * The name of a plain NEW message, or null when the call names a thread, answers a message or gives an address:
 * a fingerprint, the start of one, or a name with one behind it.
 */
export function newSendName(toolName: string, input: Record<string, unknown>): string | null {
  if (!isPlainSend(toolName, input) || input.threadId !== undefined || input.inReplyTo !== undefined) return null;
  const address = (input.agentId as string).trim();
  return /(^|:)[a-f0-9]{4,64}$/i.test(address) ? null : address;
}

/** What a server supplies to build the standing-send dependencies (production wiring comes with the grant). */
export interface StandingPeerSendSources {
  admissions?: StandingSendAdmissions;
  trustManager: { getProfileByFingerprint(fp: string): AgentTrustProfile | null | undefined };
  /** The thread map; the thread's peer is its authenticated, write-once `peerFingerprint`. */
  threadResumeMap: { get(threadId: string): { peerFingerprint?: string } | null } | null;
  relayClient: { sendOrdinaryToPinned(fp: string, pinnedPub: string, content: string, threadId: string): { messageId: string; threadId: string } } | null;
  lease: () => { holder: string; epoch: string | number } | null;
  /** The current policy revision for the verified recipient. A restrictive or unreadable policy returns null. */
  activeGrantId: StandingDispatchDeps['activeGrantId'];
  auditSubmitted?: StandingDispatchDeps['auditSubmitted'];
}

export type StandingPeerSendContext = { deps: StandingDispatchDeps & { hardGate: (toolInput: Record<string, unknown>) => string | null } };

export function buildStandingPeerSend(src: StandingPeerSendSources): StandingPeerSendContext {
  return {
    deps: {
      admissions: src.admissions ?? new StandingSendAdmissions(),
      profileOf: (fp) => src.trustManager.getProfileByFingerprint(fp),
      activeGrantId: src.activeGrantId,
      auditSubmitted: src.auditSubmitted,
      lease: src.lease,
      threadPeer: (threadId) => {
        const fp = src.threadResumeMap?.get(threadId)?.peerFingerprint;
        return typeof fp === 'string' && fp ? fp.toLowerCase() : null;
      },
      sendPinned: (fp, pub, message, threadId) => {
        if (!src.relayClient) throw new Error('relay client unavailable'); // refused by the route as a send failure; no fallback
        return src.relayClient.sendOrdinaryToPinned(fp, pub, message, threadId);
      },
      // Existing hard gates first: a credential share never rides the standing path, and a message
      // that carries a secret (SEC-164 detection, always on here) is refused so the owner decides it
      // on the ordinary path; the route also masks before the pinned send.
      hardGate: (input) => {
        if (input.kind === 'credential-share' || input.credentialShare === true) return 'credential-share';
        if (typeof input.message === 'string') {
          const m = maskInbound(input.message, { enabled: true });
          if (m.outcome === 'masked' || m.outcome === 'fallback') return 'secret-in-message';
          if (m.outcome === 'failed') return 'secret-check-failed';
        }
        return null;
      },
    },
  };
}
