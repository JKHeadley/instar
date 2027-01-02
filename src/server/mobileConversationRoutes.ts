import { readdirSync } from 'node:fs';
import { CONVERSATION_PEER_DEADLINE_MS } from './conversationPeerDeadline.js';
import { ConversationKnownRows } from './conversationKnownRows.js';
import { ConversationListShown } from './conversationListShown.js';
import { workingField, type Working } from './chatWorking.js';
import { BACKGROUND_LIMIT_MS, ConversationPeerPages, READ_AGAIN_MS, sendWithSteadyTag, type PeerAnswer, type PeerPart, type WaitingMachine } from './conversationPeerPages.js';
import {DegradationReporter} from '../monitoring/DegradationReporter.js';
/**
 * Native app conversations — the device routes (docs/specs/mobile-native-conversations.md,
 * increment 1). Writes are device-signed only (a Bearer request gets 403); the three reads also
 * accept the agent's own Bearer token (so the agent can list and read). All behind
 * `mobilePairing.native.enabled` (dev-agent gated, read at boot; off ⇒ every route here 503s and
 * the Telegram chat route is unchanged).
 *
 *   POST   /mobile/conversations                     create   {title, requestId}
 *   GET    /mobile/conversations?cursor=&limit=      list (app conversations + Telegram topics + Slack conversations);
 *                                                    with scope=pool a first page of up to 50 rows does not wait for a silent
 *                                                    machine: its last page stands in, and waiting=1 names it in pool.waiting
 *   PATCH  /mobile/conversations/:key                rename   {title, requestId}
 *   DELETE /mobile/conversations/:key                delete   {requestId}
 *   POST   /mobile/chat/app/:key                     send     {text, requestId}
 *   GET    /mobile/chat/app/:key/messages?before=    browse (backwards, (at,eventId) order)
 *   POST   /mobile/chat/app/:key/reply               answer one message {text, requestId, replyTo: {eventId}}
 *   GET    /mobile/chat/app/:key/reply-previews?eventId=  the answered messages, fresh, for up to 50 answers
 *   GET    /mobile/chat/app/:key/events?cursor=      sync (this machine's ingest order)
 *   POST   /mobile/conversations/read                 read report {marks:[{ref,id,atMs,machine?}]} (mobile-unread-messages §3.5)
 *   GET    /mobile/conversations/read-markers?cursor= this machine's merged read markers (Bearer only; the catch-up between machines)
 *   POST   /mobile/conversations/pins             pin a whole conversation to the top of the list {ref, pinned}, or mute an app conversation {ref, muted} (conversation-list-pins)
 *
 * Every mutation is idempotent through MobileChatRequestStore keyed on (deviceId, requestId)
 * with an operation-specific payload hash. The send keeps the order of §4.2: authenticate →
 * look up → emergency stop → preflight → reserve → persist (fsync) → pause intercept → dispatch
 * → delivery event → done; lookups answer from the CURRENT delivery state.
 *
 * Origin (§4.6, increment 2): every app message is stored with the fields of its device
 * signature, the exact signed body (or, when an authority token was removed, only its hash plus
 * this machine's signed redaction attestation) and this machine's signed receipt. History and
 * sync responses carry `originVerified`, the verdict of verifyRecordedOrigin against this
 * machine's device-key ledger and signing-key history: verified / redacted / failed / unknown /
 * none. Only `verified` adds "📱 signed" to the session tag.
 */
import { maskInbound, sessionRemovedKeyNote } from '../messaging/inboundCredentialMask.js';
import { credentialScrubEnabledReader } from '../core/outputCredentialScrub.js';
import { storageErrorResponse } from '../core/storageMachineName.js';
import { noteAppDisplay } from './appServiceOffers.js';
import { mobileOwnerDeviceAdmission } from './mobileOwnerDeviceAdmission.js';
import { AppAttachmentOpenToken } from '../core/AppAttachmentOpenToken.js';
import { registerMobileAttachmentBrowseRoute } from './mobileAttachmentBrowseRoutes.js';
import { registerMobileAttachmentContentRoute } from './mobileAttachmentContentRoute.js';
import { DEFAULT_ORIGIN_DISPLAY } from '../messaging/telegram-origin/OriginPresentation.js';
import type { OriginDisplaySettings } from '../messaging/telegram-origin/types.js';
import { deviceOriginRow, validateDeviceOriginRow, type DeviceOriginRow } from '../messaging/messageOrigin.js';
import crypto from 'node:crypto';
import { deviceKeyOf } from '../core/MobileDeviceKeys.js';
import { Router, type Request, type Response } from 'express';
import type { InstarConfig } from '../core/types.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import { isBrowserDevice } from '../core/MobileDeviceKeys.js';
import { deviceAdmittedAt, deviceAdmittedHost, deviceMayUse, devicePersonOf, isMobileChatEnabled, isMobileMediaEnabled, isMobileNativeEnabled, personOfReaderKey } from './mobilePairingRoutes.js';
import { conversationOwnerFor, validConversationOwner, type ConversationOwner } from '../core/MobilePeople.js';
import type { AppConversationService } from '../core/AppConversationService.js';
import { transcriptForDelivery } from '../core/AppConversationService.js';
import { requestIdAgeOk, requestIdTime, type ChatLookup } from '../core/MobileChatRequests.js';
import {
  canonicalConversationKey, cleanConversationTitle, derivedEventId, isAppConversationKey, newAppConversationKey, removeAuthorityTokens,
} from '../core/appConversationText.js';
import { isOwnerPerson } from '../core/MobilePeople.js';
import type { StoredReplyReference } from '../core/quotedReply.js';
import { messagePreview, type StoredAppEvent, type BrowsedMessage, type DeviceSignedOrigin, type MachineReceipt, type MediaMessageEvent, type MessageEvent } from '../core/AppConversationStore.js';
import { signReceipt, signRedaction, signRedactionV2, sha256Hex, type MachineSigner, type OriginVerdict } from '../core/AppRecordSignatures.js';
import {
  MAX_ATTACHMENTS, pushPreviewBody, type AppAttachment,
} from '../core/appMediaTypes.js';
import { detectOutboundCredential } from '../messaging/outbound-credential-guard.js';
import { isExactStopMessage } from '../core/MessageSentinel.js';
import { APP_STOPPED_BEFORE_DELIVERY, STOP_NOT_CONFIRMED, STOPPED_MAYBE_DELIVERED, buildAppForward, dispatchStoredAppMessage, type AppUrgent } from '../core/appConversationPool.js';
import type { RouteOutcome } from '../core/SessionRouter.js';
import { getAppPoolMoves } from '../core/appConversationMove.js';
import { cleanText } from '../core/MobilePairing.js';
import { featureEvidence } from '../monitoring/FeatureEvidenceLog.js';
import type { RouteContext } from './routes.js';
import { peerReadAllowed, poolPeerFetch, signedReadUnauthorized } from './poolPeerFetch.js';
import { deviceTextForRow } from '../core/appPlatformMedia.js';
import { captionOf, photoAlbums } from '../core/photoAlbums.js';
import { isConversationPinsEnabled, pinRowsFor } from '../core/ConversationPins.js';
import { ConversationUnreadService, type Reader, type UnreadFields } from '../core/ConversationUnreadService.js';
import { atMsOf, comparePositions, isMessagePosition, isReaderKey, CATCH_UP_PAGE, accessRefOf, canonicalConversationRef, readerKeyFor, type MessagePosition } from '../core/ConversationReadMarkers.js';
import { isConversationListPinsEnabled, MAX_LIST_PINS_PER_READER, type ConversationListPinStore, type PinnedRef } from '../core/ConversationListPins.js';
import type { ResolvedPerson } from '../core/MobilePeople.js';
import { mediaOffBody } from './mobileMediaOff.js';
import { AppCreationHierarchyProjection, listProjectFor, type AppHierarchyFields, type CreationHierarchySource, type CreationHierarchyScope, type RecordedProjects } from './appCreationHierarchy.js';
import { KnownTopicDates, readTopicHistory, sendTopicHistory, mayStandFolded, PeerChatFacts, type PeerChatAnswer, type TopicHistoryScan } from './quietAgentChats.js';
import { isSignedPeerRead } from '../core/poolRouteGet.js';
import { normalizeCreationParentRef, type AppCreationContext } from '../core/AppCreationContext.js';
import {
  checkSignedFiles, claimMediaUploads, mediaRecordTooLarge, preflightMediaAttachments, publishMediaMessage, signedFileHashParts,
  type SignedAttachment,
} from './mobileMediaSend.js';

/** What the agent placed a chat as, for the folded last section of the list. */
const FOLDED_KINDS = ['helper', 'handoff', 'test', 'old'] as const;
type FoldedKind = (typeof FOLDED_KINDS)[number];

/**
 * One row of the unified conversation list. The list order is total and the same on every
 * machine: newest `lastActivity` first (a missing one sorts last as ''), ties broken by the
 * row's sort key (`app:<uuid>`, `telegram:<topicId>` or `slack:<negative id>`), both compared as plain strings —
 * the order the store's SQLite keyset query uses — so one cursor can page every kind losslessly.
 */
export interface ConversationListRow {
  id: string | number;
  platform: 'app' | 'telegram' | 'slack';
  title: string | null;
  lastActivity: string | null;
  lastPreview: string | null;
  machine?: string | null;
  /** People and roles: an app conversation an MSP phone created (its person, machine-namespaced). */
  ownerPerson?: ConversationOwner | null;
  /** Unread (mobile-unread-messages §3.5), present only for a reader. `unreadCount` absent ⇒ unknown. */
  hasUnread?: boolean;
  unreadCount?: number;
  unreadMore?: true;
  readUpTo?: { atMs: number; id: string } | null;
  /** The newest message of an unread Telegram chat. Absent: not known, or the reader's own. */
  newestUnread?: { atMs: number; id: string };
  /** On a muted row with something unread: when the newest unread message that may ask something was written, null ⇒ none does. Absent ⇒ unknown, so an app raises its notice. */
  asksAt?: string | null;
  /** Chief of Staff tree (docs/specs/chief-of-staff-topic.md §1.4): the parent conversation key; owner-role callers only. Older apps ignore it. */
  parentConversationKey?: string | null;
  /** The project this row stands under, for display only: no access follows from it. */
  projectConversationKey?: string;
  /** The agent placed this chat as an old helper, handoff or test chat (owner only). Only together with
   *  `agentWorkOnly`: the proof that no person wrote in it, which a chat with a project never carries. */
  importKind?: FoldedKind;
  creationSource?: AppHierarchyFields['creationSource'];
  hierarchyState?: AppHierarchyFields['hierarchyState'];
  /** Owner only. For App this proves authorship only, never placement or delegation. */
  agentWorkOnly?: true;
  /** Owner only, for display: a Telegram chat the agent made, silent for fourteen days, in which no person is known to
   *  have written (quietAgentChats). It proves nothing: `agentWorkOnly` stays the only proof. */
  quietAgentChat?: true;
  /** What this reader may do with one message of this conversation. Absent: nothing beyond sending. */
  messageActions?: { reply: true };
}

/** The unread fields of a row as the app receives them (§3.5). */
function unreadOut(f: UnreadFields): Pick<ConversationListRow, 'hasUnread' | 'unreadCount' | 'unreadMore' | 'readUpTo' | 'newestUnread'> {
  return { hasUnread: f.hasUnread, ...(f.unreadCount !== undefined ? { unreadCount: f.unreadCount } : {}), ...(f.unreadMore ? { unreadMore: true as const } : {}), readUpTo: f.readUpTo, ...(f.newestUnread ? { newestUnread: f.newestUnread } : {}) };
}
/** A peer's unread fields, re-validated (§3.5: type and range checks). */
function peerUnread(r: Record<string, unknown>): Pick<ConversationListRow, 'hasUnread' | 'unreadCount' | 'unreadMore' | 'readUpTo' | 'newestUnread'> {
  if (typeof r.hasUnread !== 'boolean') return {};
  const count = typeof r.unreadCount === 'number' && Number.isSafeInteger(r.unreadCount) && r.unreadCount >= 0 && r.unreadCount <= 100_000 ? r.unreadCount : undefined;
  return { hasUnread: r.hasUnread, ...(count !== undefined ? { unreadCount: count } : {}), ...(r.unreadMore === true ? { unreadMore: true as const } : {}), readUpTo: isMessagePosition(r.readUpTo) ? r.readUpTo : null,
    ...(r.hasUnread && isMessagePosition(r.newestUnread) ? { newestUnread: { atMs: r.newestUnread.atMs, id: r.newestUnread.id } } : {}) };
}

export function conversationSortKey(r: Pick<ConversationListRow, 'id' | 'platform'>): string { return `${r.platform}:${r.id}`; }
const actOf = (r: ConversationListRow): string => r.lastActivity ?? '';
const strCmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** Descending list order (negative ⇒ a comes first). */
export function compareConversationRows(a: ConversationListRow, b: ConversationListRow): number {
  return strCmp(actOf(b), actOf(a)) || strCmp(conversationSortKey(b), conversationSortKey(a));
}

/** The list cursor `<activity>|<sortKey>` (the store's own cursor shape, extended to every kind). */
export function parseListCursor(cursor: string | null | undefined): { activity: string; key: string } | null {
  if (!cursor || !cursor.includes('|')) return null;
  const i = cursor.lastIndexOf('|');
  return { activity: cursor.slice(0, i), key: cursor.slice(i + 1) };
}
export function listCursorFor(r: ConversationListRow): string { return `${actOf(r)}|${conversationSortKey(r)}`; }
/** Strictly after the cursor in list order. */
export function isAfterListCursor(r: ConversationListRow, c: { activity: string; key: string } | null): boolean {
  if (!c) return true;
  const a = actOf(r);
  return a < c.activity || (a === c.activity && conversationSortKey(r) < c.key);
}

/**
 * Merge pages from several sources (each already strictly after the same cursor, sorted, and
 * complete up to its own `limit` rows) into one page. Lossless: any row of the true next page is
 * within its own source's first `limit` rows. Duplicates (the same conversation from two
 * machines) collapse to the newest copy, the earlier-listed source winning a tie.
 */
export function mergeConversationPages(
  sources: ReadonlyArray<{ rows: ReadonlyArray<ConversationListRow>; more: boolean }>, limit: number,
): { rows: ConversationListRow[]; nextCursor: string | null } {
  const best = new Map<string, ConversationListRow>();
  for (const s of sources) {
    for (const r of s.rows) {
      const k = conversationSortKey(r);
      const cur = best.get(k);
      // At the same time the copy that holds the message wins over one that only knows its date.
      if (!cur || actOf(r) > actOf(cur) || (r.platform === 'telegram' && actOf(r) === actOf(cur) && cur.lastPreview === null && r.lastPreview !== null)) best.set(k, r);
    }
  }
  const merged = [...best.values()].sort(compareConversationRows);
  const page = merged.slice(0, limit);
  const more = merged.length > limit || sources.some((s) => s.more);
  const last = page[page.length - 1];
  return { rows: page, nextCursor: more && last ? listCursorFor(last) : null };
}

// A peer may still have a deleted conversation, or one that has not reached us yet.
export function deletedAppConversation(service: AppConversationService, platform: ConversationListRow['platform'], key: string): boolean {
  return platform === 'app' && service.store.getConversation(key)?.tombstoned === true;
}

/** A peer's list row, re-validated (peer output is untrusted display data). */
function sanitizePeerConversation(raw: unknown, machine: string): ConversationListRow | null {
  const r = raw as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') return null;
  const s = (v: unknown, max: number): string | null => (typeof v === 'string' ? v.slice(0, max) : null);
  // Normalised to strict ISO: a peer's odd value (e.g. "0") must never become the cursor that ends paging.
  const lastActivity = r.lastActivity === null || r.lastActivity === undefined ? null : strictIso(r.lastActivity);
  if (lastActivity === undefined) return null;
  if (r.platform === 'app' && isAppConversationKey(r.id)) {
    return { id: r.id, platform: 'app', title: s(r.title, 80), lastActivity, lastPreview: s(r.lastPreview, 140), machine, ownerPerson: validConversationOwner(r.ownerPerson), ...peerUnread(r) };
  }
  if (r.platform === 'telegram' && typeof r.id === 'number' && Number.isSafeInteger(r.id) && r.id > 0) {
    return { id: r.id, platform: 'telegram', title: s(r.title, 128), lastActivity, lastPreview: s(r.lastPreview, 140), machine, ...peerUnread(r) };
  }
  // A Slack conversation's id is the peer's local durable id (mobile-native-conversations §4.9).
  if (r.platform === 'slack' && typeof r.id === 'number' && Number.isSafeInteger(r.id) && r.id < 0) {
    return { id: r.id, platform: 'slack', title: s(r.title, 96), lastActivity, lastPreview: s(r.lastPreview, 140), machine };
  }
  return null;
}

/** A peer's browse row, re-validated. Its verdict is never trusted (§4.8): recomputed or `unknown`. */
function sanitizePeerMessage(raw: unknown, machine: string, display?: OriginDisplaySettings, agentName?: string): Record<string, unknown> | null {
  const m = raw as Record<string, unknown> | null;
  if (!m || typeof m !== 'object') return null;
  if (typeof m.eventId !== 'string' || !m.eventId || m.eventId.length > 80 || typeof m.messageId !== 'string' || m.messageId.length > 80) return null;
  if (m.role !== 'operator' && m.role !== 'agent') return null;
  const at = strictIso(m.at);
  if (typeof m.text !== 'string' || m.text.length > 8000 || at === undefined) return null;
  // A peer's attachment rows are never passed through: their files live on that machine (this
  // machine cannot serve them) and their fields are unchecked. The row says how many it had.
  const files = Array.isArray(m.attachments) ? Math.min(m.attachments.length, MAX_ATTACHMENTS) : 0;
  return {
    eventId: m.eventId, messageId: m.messageId, role: m.role, text: m.text, at,
    machineId: typeof m.machineId === 'string' ? m.machineId.slice(0, 80) : null,
    deliveryState: typeof m.deliveryState === 'string' && /^(pending|delivered|refused|intercepted|unknown)$/.test(m.deliveryState) ? m.deliveryState : 'unknown',
    originVerified: 'unknown', machine,
    ...(files > 0 ? { filesOnOtherMachine: files } : {}),
    ...(m.reply && typeof m.reply === 'object' ? { reply: { eventId: replyEventId({ eventId: (m.reply as { eventId?: unknown }).eventId }) } } : {}),
    ...(typeof m.senderName === 'string' && m.senderName.length > 0 ? { senderName: m.senderName.slice(0, 128) } : {}),
    ...(m.senderRole === 'owner' || m.senderRole === 'msp' || m.senderRole === 'team' ? { senderRole: m.senderRole } : {}),
    // A peer's origin row is re-checked; its display bits are replaced by this machine's (§4).
    ...(m.role === 'agent' && display ? { origin: validateDeviceOriginRow(m.origin, display, agentName) ?? deviceOriginRow(null, display, 'other-machine', agentName) } : {}),
  };
}

/** A strict ISO-8601 instant (`Date#toISOString`) from a string, or undefined when it is not one. */
function strictIso(v: unknown): string | undefined {
  if (typeof v !== 'string' || v.length > 40 || !/^\d{4}-\d{2}-\d{2}T/.test(v)) return undefined;
  const t = Date.parse(v);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

// An absent service alone says nothing about an old store. Attest only on a
// machine with neither a configured source nor evidence of a previous one.
export function emptyDisabledConversationList(deps: MobileConversationRouteDeps): boolean {
  if (deps.service || isMobileNativeEnabled(deps.config) || deps.telegramTopics || deps.slackConversations
    || !Array.isArray(deps.config.messaging) || deps.config.messaging.length || !deps.config.stateDir) return false;
  try {
    const names = readdirSync(deps.config.stateDir);
    return !names.some(name => /^(app-conversations|telegram-messages|topic-session-registry|slack-messages|agent-telegram)([.-]|$)/i.test(name));
  } catch { // @silent-fallback-ok — a failed inventory keeps the machine in the missing list
    return false;
  }
}

export function conversationPeerFailure(err: unknown): string {
  if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) return 'deadline';
  if (signedReadUnauthorized(err)) return 'read-refused';
  // A refusal names its reason. A bare 5xx says only that no usable answer came, from the machine or from what stands before it.
  if (err instanceof Error && /^signed pool read refused: HTTP 5\d\d$/.test(err.message)) return 'unreachable';
  if (err instanceof Error && err.message.startsWith('signed pool read refused:')) return 'signed-read-failed';
  if (err instanceof SyntaxError) return 'invalid-response';
  return 'unreachable';
}

const MAX_POOL_LIST_BYTES = 512 * 1024;
/** The project chats beside the first page: at most this many, plain bytes, and this much of each last message. */
const PROJECT_ROWS_MAX = 400;
const PROJECT_ROWS_MAX_BYTES = 160_000;
const PROJECT_ROW_PREVIEW_MAX = 60;
const wholeCharacters = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
/** The beginning of a last message, never cut inside a character. */
function shortPreview(text: string | null): string | null {
  if (text === null || text.length <= PROJECT_ROW_PREVIEW_MAX) return text;
  // Up to here each character is one unit, so plain words need no search for its end.
  if (/^[\u0020-\u02ff]+$/.test(text.slice(0, PROJECT_ROW_PREVIEW_MAX))) return `${text.slice(0, PROJECT_ROW_PREVIEW_MAX - 1).trimEnd()}…`;
  let out = '';
  for (const { segment } of wholeCharacters.segment(text)) {
    if (out.length + segment.length >= PROJECT_ROW_PREVIEW_MAX) break;
    out += segment;
  }
  return `${out.trimEnd()}…`;
}
const EVERY_LOCAL_ROW = 100_000;
const MAX_POOL_BROWSE_BYTES = 2 * 1024 * 1024;
type PoolReadCtx = Pick<RouteContext, 'resolvePeerUrls' | 'recordRopeResult' | 'listPoolMachines'> & { config: InstarConfig };

/**
 * Whether a failed read means that no answer came from the machine itself: only then may its last page stand in.
 * A broken form, or a machine that could not read its own list in time, is no answer; a refusal is one.
 */
function silentPeerFailure(err: unknown, reason: string): boolean {
  return reason === 'deadline' || reason === 'unreachable' || (err instanceof Error && /^signed pool read refused: (?:malformed answer|local-read-failed)$/.test(err.message));
}

/** One GET of a peer's own (non-pool) read. A 404 is "nothing there", not a failure. */
async function askPeer<T>(
  ctx: PoolReadCtx, p: PoolPeer, pathFor: string, maxBytes: number, limitMs: number, take: (body: Record<string, unknown>, machineId: string) => T,
): Promise<PeerAnswer<T>> {
  const failed = (reason: string, silent = false): PeerAnswer<T> => ({ kind: 'failed', reason, silent });
  try {
    const r = await poolPeerFetch(ctx.recordRopeResult ?? undefined, p, pathFor, {
      headers: { Authorization: `Bearer ${ctx.config.authToken}` }, signal: AbortSignal.timeout(limitMs), redirect: 'manual',
    });
    if (r.status === 404) return { kind: 'absent' };
    if (r.status === 503 && pathFor.startsWith('/mobile/conversations?')) {
      const body = await r.text();
      if (Buffer.byteLength(body) > maxBytes) return failed('too-large');
      let details: { error?: unknown; emptyLocalList?: unknown } | null;
      try { details = JSON.parse(body || '{}'); } catch { return failed('invalid-response', true); } // @silent-fallback-ok — not the machine's own answer; it is named in pool.failed
      if (details?.error === 'native-conversations-off') return details.emptyLocalList === true ? { kind: 'empty' } : failed('off');
    }
    if (!r.ok) return failed(r.status === 503 && !pathFor.startsWith('/mobile/conversations?') ? 'off' : `http-${r.status}`, r.status >= 500);
    const text = await r.text();
    const bytes = Buffer.byteLength(text);
    if (bytes > maxBytes) return failed('too-large');
    return { kind: 'page', value: take(JSON.parse(text) as Record<string, unknown>, p.machineId), bytes };
  } catch (err) { // @silent-fallback-ok — a dark peer is a visible pool.failed row naming the machine
    const reason = conversationPeerFailure(err);
    return failed(reason, silentPeerFailure(err, reason));
  }
}

type PoolPeer = NonNullable<ReturnType<NonNullable<PoolReadCtx['resolvePeerUrls']>>>[number];
const MAX_POOL_PEERS = 16;
/** The peers a read may ask, and those it may not send this machine's token to. */
function peersFor(ctx: PoolReadCtx, pathFor: string): { known: PoolPeer[]; asked: PoolPeer[]; refused: PoolPeer[] } {
  const known = ctx.resolvePeerUrls?.() ?? [];
  const allow = (ctx.config.multiMachine as { peerUrlAllowlist?: string[] } | undefined)?.peerUrlAllowlist;
  const asked: PoolPeer[] = [];
  const refused: PoolPeer[] = [];
  for (const p of known.slice(0, MAX_POOL_PEERS)) (peerReadAllowed(p, pathFor, allow) ? asked : refused).push(p);
  return { known, asked, refused };
}

/** `silent`: no answer from the machine itself. `barred`: this machine may not send it its token. */
interface PeerReads<T> { results: T[]; failed: Array<{ machineId: string; reason: string }>; answered: Set<string>; allAnswered: boolean; known: string[]; silent: string[]; barred: string[] }

/** Called for every answer when it comes in, also one that comes after the read was served. */
type Settled = (machineId: string, answer: PeerAnswer<unknown>) => void;

/** GET every peer's own read and wait for all of them, each up to the normal limit. */
async function fetchPeers<T>(
  ctx: PoolReadCtx, pathFor: string, maxBytes: number, take: (body: Record<string, unknown>, machineId: string) => T, settled?: Settled,
): Promise<PeerReads<T>> {
  const { known, asked, refused } = peersFor(ctx, pathFor);
  const results: T[] = [];
  const failed = refused.map((p) => ({ machineId: p.machineId, reason: 'peer-url-refused' }));
  const answered = new Set<string>();
  const silent: string[] = [];
  await Promise.all(asked.map(async (p) => {
    const a = await askPeer(ctx, p, pathFor, maxBytes, CONVERSATION_PEER_DEADLINE_MS, take);
    settled?.(p.machineId, a);
    if (a.kind === 'failed') failed.push({ machineId: p.machineId, reason: a.reason });
    else if (a.kind !== 'absent') answered.add(p.machineId);
    if (a.kind === 'page') results.push(a.value);
    else if (a.kind === 'failed' && a.silent) silent.push(p.machineId);
  }));
  return { results, failed, answered, allAnswered: known.every((p) => answered.has(p.machineId)), known: known.map((p) => p.machineId), silent, barred: refused.map((p) => p.machineId) };
}

/** The first page of every peer without standing still for a silent one, see ConversationPeerPages. `key` names the
 *  question and who asks it: two readers never share an answer or a request, also when the path is the same. */
async function firstPeerPages<T>(
  ctx: PoolReadCtx, pages: ConversationPeerPages<T>, key: string, pathFor: string, maxBytes: number, take: (body: Record<string, unknown>, machineId: string) => T, settled: Settled,
): Promise<PeerReads<T> & { waiting: WaitingMachine[] }> {
  const { known, asked, refused } = peersFor(ctx, pathFor);
  pages.retain(known.map((p) => p.machineId));
  for (const p of refused) pages.forget(p.machineId);
  const parts: PeerPart<T>[] = [
    ...refused.map((p) => ({ machineId: p.machineId, state: 'failed' as const, reason: 'peer-url-refused', page: null })),
    ...await Promise.all(asked.map((p) => pages.read(p.machineId, key, async (limitMs) => {
      const a = await askPeer(ctx, p, pathFor, maxBytes, limitMs, take);
      settled(p.machineId, a);
      return a;
    }))),
  ];
  const results: T[] = [];
  const failed: Array<{ machineId: string; reason: string }> = [];
  const waiting: WaitingMachine[] = [];
  const answered = new Set<string>();
  const silent: string[] = [];
  for (const part of parts) {
    if ('fresh' in part) {
      if (part.fresh.kind === 'page') results.push(part.fresh.value);
      if (part.fresh.kind !== 'absent') answered.add(part.machineId);
      continue;
    }
    if (part.reason !== 'peer-url-refused') silent.push(part.machineId);
    if (part.state === 'failed') failed.push({ machineId: part.machineId, reason: part.reason });
    waiting.push({ machineId: part.machineId, state: part.state, rowsAt: null });
  }
  return { results, failed, waiting, answered, allAnswered: known.every((p) => answered.has(p.machineId)), known: known.map((p) => p.machineId), silent, barred: refused.map((p) => p.machineId) };
}

/** The fields for an app that asked with `waiting=1`: every machine that is not fresh; none = absent. */
function waitingOut(peers: PeerReads<unknown>, first: WaitingMachine[] | undefined, rowsAt: ReadonlyMap<string, number> = new Map()): { waiting?: WaitingMachine[]; readAgainMs?: number } {
  // A read that waited for every machine asks nobody in the background; `rowsAt` says whose older rows stand in.
  const waiting = (first ?? peers.failed.map((f) => ({ machineId: f.machineId, state: f.reason === 'deadline' ? 'answering' as const : 'failed' as const, rowsAt: null }))).map((w) => {
    const at = rowsAt.get(w.machineId);
    return { ...w, rowsAt: at === undefined ? null : new Date(at).toISOString() };
  });
  if (waiting.length === 0) return {};
  return { waiting, ...(first?.some((w) => w.state === 'answering') ? { readAgainMs: READ_AGAIN_MS } : {}) };
}

/** A peer's first list page as it was checked; what it said about unread rows after it is only good while fresh. */
interface PeerListPage { rows: ConversationListRow[]; agentRows: ReadonlyMap<string, string | null>; more: boolean; complete: boolean; beyond: boolean; projectionIncomplete: boolean;
  /** The machine's whole log, when it could read it through: who wrote in which Telegram chat. */
  history: ReturnType<typeof readTopicHistory>;
  /** It says nothing at all about its log: a version from before the question. One that cannot read its log says null. */
  olderVersion: boolean }

export interface MobileConversationRouteDeps {
  working?: (key: string) => Promise<Working>;
  workingPeer?: (key: string) => string | null;
  historyAcquisition?: import('./historyAcquisitionRoutes.js').HistoryAcquisitionChat;
  config: InstarConfig;
  /** SEC-164 §4.5: posts the fixed removed-key notice into the conversation. Absent ⇒ no notice. */
  credentialNotice?: ((input: { conversationKey: string; messageId: string }) => void) | null;
  pairing: MobilePairingService;
  /** Null when `mobilePairing.native.enabled` resolved off at boot. */
  service: AppConversationService | null;
  /** `mobilePairing.native.media.enabled`, resolved at boot. */
  mediaEnabled?: boolean;
  machineId: () => string;
  /** False while a machine of this agent that answers now cannot keep "this message answers that one". */
  quotedReplies?: () => boolean;
  /** Whether this server can answer a "Catch me up" tap now; the page shows the button only then. */
  catchUp?: () => boolean;
  /**
   * Chief of Staff (docs/specs/chief-of-staff-topic.md §1.4): the pinned conversation key and the tree. Absent
   * where the feature is off. Served only to owner-role callers (a team or MSP phone sees neither field).
   */
  chiefOfStaff?: () => { pinnedKey: string | null; parents: Map<string, string | null>; importKinds?: ReadonlyMap<string, unknown>;
    /** Chats in whose records no message of a person was found, each with the time those records were read to. */
    noPersonFound?: ReadonlyMap<string, string> } | null;
  /** The projects of the Work page's records, read once per list; null when they cannot be read. */
  recordedProjects?: () => RecordedProjects | null;
  /** Complete cached placement/card/registry view; absence is unknown, never an empty tree. */
  creationHierarchySource?: () => CreationHierarchySource | null | undefined;
  /** Optional extra permission-source version; default derives the actual current admitted device/person. */
  creationAuthorizationVersion?: (req: Request) => string;
  /** Focused tests may supply the same substantive projector they prime before reading. */
  creationHierarchyProjection?: AppCreationHierarchyProjection;
  /** Chief of Staff §4: the owner's phone checks in; absent where the feature is off. */
  chiefOfStaffCheckIn?: (principal: string) => { ok: true; lease: unknown } | { ok: false; reason: string };
  /** Telegram topics for the unified list (absent when Telegram is not configured). */
  /** `partial: true` on the returned array = some previews are not known yet (the page is marked partial). */
  /** Explicit local topic registrations. A title, preview or peer cannot establish provenance. */
  attentionTopics?: () => { current: unknown; earlier: unknown };
  telegramAgentWork?: () => ((topicId: number, lastActivity: string | null) => boolean | 'partial-agent' | 'human') | null;
  /** The topics in which this machine's whole message log shows a person; null while it is not read through. */
  telegramHistoryScan?: () => TopicHistoryScan | null;
  /** Topics a running session of this machine is bound to, and its own Lifeline topic; null when unreadable. */
  telegramInUse?: () => ReadonlySet<number> | null;
  /** Whether a topic has a fixed duty or a project in the registry; null when that could not be read. */
  telegramFixedTopic?: () => ((topicId: number) => boolean) | null;
  telegramLeader?: () => boolean;
  telegramHuman?: (id: number) => boolean;
  telegramHumanHistory?: {
    has(id: number): boolean;
    remember(rows: ReadonlyArray<{ id: number; machine: string }>): void;
  };
  telegramTopics?: () => Array<{ topicId: number; topicName: string | null; lastActivity: string | null; lastPreview: string | null }> & { partial?: boolean };
  /**
   * Slack conversations for the unified list (§4.9). Absent when Slack is not configured; returns
   * null when Slack is configured but the operator's Slack user id is unset (rows withheld, and
   * the list says so with `slackOwnerUnset: true`).
   */
  slackConversations?: () => Array<{ id: number; title: string | null; lastActivity: string | null; lastPreview: string | null }> | null;
  /** The inbound classifier (pause / stop decisions after persist). */
  sentinel?: { decideInboundDisposition(message: string, topicId?: number, messageKey?: string, useTelegramStopJudge?: boolean, history?: import('../core/emergencyStopJudge.js').StopHistory): Promise<{ disposition: string }> } | null;
  /** The pool fan-out (`?scope=pool`, §4.8). Absent ⇒ a pool read is this machine alone. */
  pool?: PoolReadCtx | null;
  /** The agent's current origin display bits (message-origin-all-platforms §5). Absent ⇒ all on. */
  originDisplay?: () => OriginDisplaySettings;
  /** Unread counts and read markers (mobile-unread-messages). Absent or off ⇒ no read fields, the read routes 503. */
  unread?: ConversationUnreadService | null;
  /** Conversations pinned to the top of the list, per person (conversation-list-pins). Absent ⇒ the pin route 503s and the list carries no pin fields. */
  listPins?: ConversationListPinStore | null;
  /** `mobilePairing.native.projectRows.enabled`, read live: false = the first page brings only its own chats and the pinned ones. */
  projectRowsBeside?: () => boolean;
  /** `mobilePairing.native.foldedTopics.enabled`, read live: false = the topics answer names every chat, as before. */
  foldedTopics?: () => boolean;
  /** Chats with an open question to the owner and those the owner placed (topicsKeptOpen); null when unreadable. */
  topicsKeptOpen?: () => Promise<ReadonlySet<number> | null>;
  /** Takes the function that GET /telegram/topics asks: the folded chats for this reader, null while that is not known. */
  foldedTopicsReader?: (read: (req: Request) => ReadonlySet<number> | null) => void;
  now?: () => number;
}

type Principal = { kind: 'device'; deviceId: string } | { kind: 'device-notify'; deviceId: string } | { kind: 'token' };
function principalOf(req: Request): Principal {
  return ((req as unknown as { instarPrincipal?: Principal }).instarPrincipal) ?? { kind: 'token' };
}

const SEND_RATE_PER_MIN = 20;
const off = (res: Response) => res.status(503).json({ error: 'native-conversations-off', detail: 'App conversations are turned off on this agent.' });
const hashOf = (...parts: string[]) => crypto.createHash('sha256').update(parts.join('\n')).digest('hex');

/**
 * Attachment rows for the app: the stored fields plus the per-file byte fact (§4.13), and for a
 * voice note the stored server transcript (§4.5.1) as `serverTranscript`, marked unsigned: the
 * phone never saw it, so it is never `transcript` and never part of `originVerified`. Never a
 * server path.
 */
export function attachmentRows(attachments: ReadonlyArray<AppAttachment>, svc: AppConversationService): Array<Record<string, unknown>> {
  return attachments.map((a) => {
    const t = a.kind === 'voice' || a.declaredKind === 'voice' ? svc.store.transcriptFor(a.attachmentId) : null;
    return {
      ...a, ...svc.media.byteFact(a.sha256, a.attachmentId),
      ...(t ? { serverTranscript: { text: transcriptForDelivery(t.text), provider: t.provider, at: t.at, machineId: t.machineId, signed: false, ...(t.late ? { late: true } : {}) } } : {}),
    };
  });
}

/** History rows for the app: the stored fields plus the verdict (§4.6). */
/**
 * message-origin-all-platforms §4: what the phone gets on an agent row. A missing record is a claim
 * (`false`) only for an event this machine wrote; another machine's event may have lost its record
 * to an older peer, so it reads `null` (`other-machine`).
 */
export function agentOriginRow(m: Pick<BrowsedMessage, 'agentOrigin' | 'machineId'>, ctx: { display: OriginDisplaySettings; selfMachineId: string; agentName?: string }): DeviceOriginRow {
  if (m.agentOrigin) return deviceOriginRow(m.agentOrigin, ctx.display, 'not-recorded', ctx.agentName);
  return deviceOriginRow(null, ctx.display, m.machineId === ctx.selfMachineId ? 'not-recorded' : 'other-machine', ctx.agentName);
}

/** The signing browser's device id, so a page can say "signed (this browser)" for its own key (§4.8). */
function originDeviceOf(m: { origin?: unknown }): { originDeviceId?: string } {
  const id = (m.origin as { deviceId?: unknown } | undefined)?.deviceId;
  return typeof id === 'string' ? { originDeviceId: id } : {};
}

export function historyRow(m: BrowsedMessage, verify: (m: BrowsedMessage) => OriginVerdict, svc?: AppConversationService,
  originCtx?: { display: OriginDisplaySettings; selfMachineId: string; agentName?: string }): Record<string, unknown> {
  const verdict = verify(m);
  // How the signing phone was approved (§4.6 display: "approved on dashboard"), only with a good verdict.
  const approvedVia = svc ? svc.originApprovedVia(m, verdict) : null;
  // A browser key's message (dashboard-conversations-browser-device §4.3), from the signed ledger row.
  const originClient = svc ? svc.originClient(m, verdict) : null;
  // Why a send ended as it did (app-conversations-in-the-pool §2.2), from the request record on this machine. Absent once that has aged out.
  const deliveryDetail = svc && m.role === 'operator' && (m.deliveryState === 'refused' || m.deliveryState === 'unknown') ? svc.deps.requests.detailForMessage(m.messageId) : null;
  return {
    ...(deliveryDetail ? { deliveryDetail } : {}),
    eventId: m.eventId, messageId: m.messageId, role: m.role, text: m.text, at: m.at, machineId: m.machineId,
    deliveryState: m.deliveryState, originVerified: verdict, ...(approvedVia ? { originApprovedVia: approvedVia } : {}), ...(originClient ? { originClient, ...originDeviceOf(m) } : {}),
    // People and roles §3.3: who sent an operator message, as recorded when it was accepted.
    ...(m.senderName ? { senderName: m.senderName } : {}), ...(m.senderRole ? { senderRole: m.senderRole } : {}),
    ...(m.attachments && svc ? { attachments: attachmentRows(m.attachments, svc) } : {}),
    // Work Board §2: a line the work board wrote is reported as the work board's, never as the agent's
    // own words, and carries no "which model wrote this" row (no model did).
    ...(m.systemSource ? { systemSource: m.systemSource } : {}),
    ...(m.role === 'agent' && originCtx && !m.systemSource ? { origin: agentOriginRow(m, originCtx) } : {}),
  };
}

/** The existing flat-row producer, shared by the owner graph inventory. */
export function localConversationListPage(deps: MobileConversationRouteDeps, limit: number, cursor: string | null, mapped?: Set<number>,
  dated?: (topicId: number, own: string | null) => string | null): {
  rows: ConversationListRow[]; more: boolean; slackOwnerUnset: boolean; partial: boolean;
} {
  const svc = deps.service;
  if (!svc) return { rows: [], more: false, slackOwnerUnset: false, partial: true };
  let partial = false;

    const c = parseListCursor(cursor);
    const page = svc!.store.listConversations({ limit, cursor: c ? cursor : null });
    const appRows: ConversationListRow[] = page.conversations.map((x) => ({
      id: x.conversationKey, platform: 'app', title: x.title, lastActivity: x.lastActivity ?? x.createdAt, lastPreview: x.lastPreview,
      ...(x.ownerPerson ? { ownerPerson: x.ownerPerson } : {}),
    }));
    let tgRows: ConversationListRow[] = [];
    if (deps.telegramTopics) {
      try {
        const topics = deps.telegramTopics();
        if (mapped) for (const t of topics) mapped.add(t.topicId);
        // Previews still being indexed: show every topic, but say the page is incomplete so no
        // reader records a missing preview as "no activity".
        if (topics.partial) partial = true;
        tgRows = topics
          .map((t): ConversationListRow => ({ id: t.topicId, platform: 'telegram', title: t.topicName, lastActivity: dated ? dated(t.topicId, t.lastActivity) : t.lastActivity, lastPreview: t.lastPreview }))
          .filter((r) => isAfterListCursor(r, c));
      } catch { partial = true; DegradationReporter.getInstance().report({feature:'Conversations.slack-inventory',primary:'Read local Slack inventory',fallback:'Return explicitly partial inventory',reason:'slack-inventory-unavailable',impact:'Some Slack conversations are unavailable',internalOnly:true}); }
    }
    let slackRows: ConversationListRow[] = [];
    let slackOwnerUnset = false;
    if (deps.slackConversations) {
      try {
        const list = deps.slackConversations();
        if (list === null) slackOwnerUnset = true;
        // A Slack id is this machine's own: every Slack row names the machine that serves it, and
        // the Slack routes refuse a request naming another machine (mobile-native-conversations §4.9).
        else slackRows = list
          .map((c): ConversationListRow => ({ id: c.id, platform: 'slack', title: c.title, lastActivity: c.lastActivity, lastPreview: c.lastPreview, machine: deps.machineId() }))
          .filter((r) => isAfterListCursor(r, c));
      } catch { partial = true; DegradationReporter.getInstance().report({feature:'Conversations.slack-inventory',primary:'Read local Slack inventory',fallback:'Return explicitly partial inventory',reason:'slack-inventory-unavailable',impact:'Some Slack conversations are unavailable',internalOnly:true}); }
    }
    const merged = mergeConversationPages([{ rows: appRows, more: page.nextCursor !== null }, { rows: tgRows, more: false }, { rows: slackRows, more: false }], limit);
    return { rows: merged.rows, more: merged.nextCursor !== null, slackOwnerUnset, partial };
}

/**
 * What the phone hears about a send that went through the router (app-conversations-in-the-pool §2.4).
 * `forwarded` only on the owner's acknowledgement after ingest; a `duplicate` alone never counts.
 */
export function answerRouted(s: Pick<AppConversationService, 'appendDelivery' | 'store'>, out: RouteOutcome, m: { key: string; messageId: string; seed: string }): { status: number; body: Record<string, unknown> } {
  // The owner took it durably. It dispatches next and appends the outcome itself under the same seed, so
  // nothing here may claim `delivered`: that would hide an `unknown` from a crash before the dispatch.
  if (out.action === 'forwarded') {
    return { status: 200, body: { ok: true, outcome: 'forwarded', forwarded: true, deliveryState: s.store.deliveryState(m.messageId) ?? 'pending' } };
  }
  if (out.action === 'rejected') {
    s.appendDelivery(m.key, m.messageId, 'refused', m.seed);
    return { status: 200, body: { ok: true, outcome: 'refused', deliveryState: 'refused' } };
  }
  // A stop arrived while this was on its way: it was never handed over, and it won't run after the stop.
  if (out.detail === 'app-stopped') {
    s.appendDelivery(m.key, m.messageId, 'refused', m.seed);
    return { status: 200, body: { ok: true, outcome: 'refused', deliveryState: 'refused', detail: APP_STOPPED_BEFORE_DELIVERY } };
  }
  // The attempt failed with no answer, so the owner may have it. `unknown` yields to the owner's own outcome.
  if (out.detail === 'app-stopped-unknown') {
    s.appendDelivery(m.key, m.messageId, 'unknown', m.seed);
    return { status: 200, body: { ok: true, outcome: 'unknown', deliveryState: 'unknown', detail: STOPPED_MAYBE_DELIVERED } };
  }
  const state = s.store.deliveryState(m.messageId);
  if (out.action === 'duplicate' && (state === 'delivered' || state === 'refused' || state === 'intercepted')) {
    return { status: 200, body: { ok: true, outcome: state, deliveryState: state } };
  }
  if (out.action === 'duplicate' || out.acked) {
    return { status: 202, body: { ok: true, outcome: 'waiting', deliveryState: 'pending', detail: 'Your message is saved and waiting for the machine that runs this conversation.' } };
  }
  return { status: 503, body: { error: 'owner-unavailable', detail: 'Your message is saved, but the machine that runs this conversation is not available right now. Try again shortly.' } };
}

type AnsweringMessage = Pick<BrowsedMessage, 'text' | 'origin' | 'receivedAt' | 'receipt' | 'attachments' | 'replyTo'>;
type BrowsedSource = StoredAppEvent & (MessageEvent | MediaMessageEvent);

/** The id inside `replyTo: { eventId }`, or null when it holds anything else. */
function replyEventId(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const { eventId, ...more } = raw as Record<string, unknown>;
  return typeof eventId === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(eventId) && Object.keys(more).length === 0 ? eventId : null;
}

/** One stored message of a live conversation, by its event id. */
function messageSource(s: AppConversationService, key: string, eventId: string): BrowsedSource | null {
  if (!s.liveConversation(key)) return null;
  const ev = s.store.getEvent(key, eventId);
  return ev && (ev.kind === 'message' || ev.kind === 'media-message') ? ev : null;
}

export function createMobileConversationRouter(deps: MobileConversationRouteDeps): Router {
  const router = Router();
  const now = deps.now ?? Date.now;
  const sendRate = new Map<string, number[]>();
  const mutationRate = new Map<string, number[]>();
  const svc = deps.service;
  const peerListPages = new ConversationPeerPages<PeerListPage>();
  const topicDates = new KnownTopicDates();
  const listShown = new ConversationListShown();
  /** The rows of the same machines, for every place in the list and every length of read (see there). */
  const peerKnownRows = new ConversationKnownRows<ConversationListRow>(conversationSortKey, listCursorFor, (r, c) => isAfterListCursor(r, parseListCursor(c)));
  /** What a reader reported as read here for topics another machine holds: its remembered count may be older. */
  const reportedRead = new Map<string, MessagePosition>();
  const creationProjection = deps.creationHierarchyProjection ?? (svc ? new AppCreationHierarchyProjection(svc.store, () => deps.creationHierarchySource?.()) : null);
  const ownerMetadata = (req: Request): boolean => {
    const principal = principalOf(req);
    return principal.kind === 'token' || (principal.kind === 'device' && devicePersonOf(req)?.role === 'owner');
  };
  const readableCreationRef = (req: Request, raw: string, capturedSource?: CreationHierarchySource | null): boolean => {
    try {
    const source = capturedSource === undefined ? deps.creationHierarchySource?.() : capturedSource;
    let resolved = source?.resolveRef(raw) ?? null;
    // Native App existence is directly verifiable even when Chief sources are unavailable.
    const appKey = raw.startsWith('app:') ? raw.slice(4) : raw;
    if (!resolved && isAppConversationKey(appKey) && svc?.liveConversation(appKey)) resolved = `app:${appKey}`;
    if (!resolved && /^telegram:[1-9][0-9]*$/.test(raw) && deps.telegramTopics?.().some((t) => `telegram:${t.topicId}` === raw)) resolved = raw;
    return !!resolved && deviceMayUse(deps.pairing, req, resolved);
    } catch { return false; /* @silent-fallback-ok: identity failure suppresses parent metadata and exposes unplaced/unknown; it cannot grant access. */ }
  };
  const creationScope = (req: Request): CreationHierarchyScope => {
    let source: CreationHierarchySource | null = null;
    try { source = deps.creationHierarchySource?.() ?? null; } catch { /* @silent-fallback-ok: unavailable hierarchy is explicitly unknown in the response, never empty authority. */ }
    const principal = principalOf(req);
    const person = devicePersonOf(req);
    const device = principal.kind === 'device' ? deps.pairing.devices.get(principal.deviceId) : null;
    return {
      key: principal.kind === 'token' ? 'bearer' : `device:${principal.deviceId}`,
      source,
      authorizationVersion: deps.creationAuthorizationVersion?.(req) ?? JSON.stringify([
        principal.kind, person?.role, person?.userId, person?.tier, person?.grants,
        device?.status, device?.role, device?.userId,
      ]),
      mayRead: (ref) => readableCreationRef(req, ref, source),
    };
  };


  /** Named only while every machine that answers now keeps the link; an older one would drop it and call the message unproven. */
  const repliesOn = (): boolean => { try { return deps.quotedReplies?.() !== false; } catch { return false; } }; // @silent-fallback-ok — unreadable machine list: no Reply button
  const replyRow = (req: Request, key: string, eventId: string): Record<string, unknown> => {
    const ev = messageSource(svc!, key, eventId);
    if (!ev || !deps.pairing.mayReadStored(devicePersonOf(req), key, ev)) return { state: 'unavailable' };
    const agent = deps.config.projectName ?? 'agent';
    return {
      state: 'available', eventId: ev.eventId, messageId: ev.messageId, at: ev.at,
      preview: messagePreview(ev.kind === 'media-message' ? { text: ev.text, attachments: ev.attachments } : { text: ev.text }),
      senderName: ev.role === 'agent' ? agent.charAt(0).toUpperCase() + agent.slice(1) : ev.senderName ?? svc!.ownerName(),
    };
  };
  /** Only a full valid signature proves which message was meant. A masked request keeps no signed body, and a row that
   *  only another machine holds was not checked here. */
  const unproven = (row: Record<string, unknown>): Record<string, unknown> => row.state === 'available' ? { ...row, verified: false } : row;
  /** What an answering message shows of the one it answers, for this reader and now. The stored address itself is never given out. */
  const replyField = (req: Request, key: string, m: AnsweringMessage, known?: OriginVerdict): { reply?: Record<string, unknown> } => {
    if (!m.replyTo) return {};
    const verdict = known ?? svc!.verify({ ...m, conversationKey: key });
    if (verdict === 'failed' || !m.replyTo.eventId) return { reply: { state: 'unavailable' } };
    const row = replyRow(req, key, m.replyTo.eventId);
    return { reply: verdict === 'verified' ? row : unproven(row) };
  };

  /** Sends and conversation mutations keep separate buckets, so renames can never starve sends. */
  const rateIn = (bucket: Map<string, number[]>, deviceId: string): boolean => {
    const t = now();
    const recent = (bucket.get(deviceId) ?? []).filter((x) => t - x < 60_000);
    if (recent.length >= SEND_RATE_PER_MIN) { bucket.set(deviceId, recent); return false; }
    recent.push(t); bucket.set(deviceId, recent);
    return true;
  };
  const rateOk = (deviceId: string): boolean => rateIn(sendRate, deviceId);

  /** Common gate: feature on, device principal. Returns the device id or null (answered). */
  const gate = (req: Request, res: Response): string | null => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.pairing.enabled() || !svc) { off(res); return null; }
    const p = principalOf(req);
    if (p.kind !== 'device') { res.status(403).json({ error: 'operator-device-required' }); return null; }
    return p.deviceId;
  };
  /**
   * Read gate: the device OR the agent's own Bearer token (agent awareness: the agent lists
   * conversations and reads history). Reading never edits a conversation. A pool
   * read can remember a human observation to keep that topic visible.
   */
  const readGate = (req: Request, res: Response): boolean => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.pairing.enabled() || !svc) { off(res); return false; }
    return true;
  };

  /**
   * People and roles §3.4: the one shared conversation check. An MSP phone gets the same 404 a
   * missing conversation gets, so it cannot probe for the owner's conversation ids.
   */
  const allowed = (req: Request, res: Response, key: string): boolean => {
    if (deviceMayUse(deps.pairing, req, key)) return true;
    res.status(404).json({ error: 'unknown-conversation' });
    return false;
  };

  const answerLookup = (res: Response, l: ChatLookup): boolean => {
    if (l.kind === 'done') { res.status(l.status).json(l.body); return true; }
    if (l.kind === 'in-progress') { res.status(202).json({ state: 'in-progress' }); return true; }
    if (l.kind === 'outcome-unknown') { res.status(409).json({ error: 'outcome-unknown', detail: 'This may or may not have taken effect. Check the conversation.' }); return true; }
    if (l.kind === 'request-id-reused') { res.status(409).json({ error: 'payload-conflict', detail: 'This request id was already used for something else.' }); return true; }
    return false;
  };

  const validRequestId = (res: Response, requestId: unknown): requestId is string => {
    if (typeof requestId !== 'string' || requestIdTime(requestId) === null) { res.status(400).json({ error: 'bad-request-id' }); return false; }
    return true;
  };

  /**
   * A mutation (create / rename / delete) through the request store. `apply` runs once, after the
   * reservation (whose `extra` already names the effect), and its result is recorded `done`.
   */
  const mutation = (
    res: Response, deviceId: string, requestId: string, hash: string, extra: Record<string, string>,
    apply: () => { status: number; body: Record<string, unknown> },
  ): void => {
    const store = svc!.deps.requests;
    if (answerLookup(res, store.lookup(deviceId, requestId, hash))) return;
    if (!rateIn(mutationRate, deviceId)) { res.status(429).json({ error: 'too-many-requests' }); return; }
    if (!requestIdAgeOk(requestId, now())) { res.status(400).json({ error: 'request-id-too-old' }); return; }
    let r: ReturnType<typeof store.reserve>;
    try { r = store.reserve(deviceId, requestId, hash, 0, extra); } catch {
      res.status(503).json(storageErrorResponse({ error: 'conversation-unavailable', detail: 'The request could not be recorded, so nothing was changed. Try again.' }, svc!.deps.stateDir));
      return;
    }
    if (r.kind === 'full') { res.status(429).json({ error: 'too-many-requests' }); return; }
    if (r.kind !== 'reserved') { answerLookup(res, r); return; }
    let result: { status: number; body: Record<string, unknown> };
    try { result = apply(); } catch (err) {
      store.markUnknown(deviceId, requestId);
      svc!.deps.reportDegradation?.('AppConversations.mutation', err instanceof Error ? err.message : String(err));
      res.status(409).json({ error: 'outcome-unknown', detail: 'This may or may not have taken effect. Check the conversation.' });
      return;
    }
    store.finish(deviceId, requestId, result);
    res.status(result.status).json(result.body);
  };

  // ── Create ──
  router.post('/mobile/conversations', (req: Request, res: Response) => {
    const deviceId = gate(req, res); if (!deviceId) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (!validRequestId(res, body.requestId)) return;
    const title = cleanConversationTitle(body.title);
    if (!title) { res.status(400).json({ error: 'bad-title', detail: 'A title of 1-80 characters is required.' }); return; }
    const hasParent = Object.prototype.hasOwnProperty.call(body, 'parentConversationKey');
    const parent = body.parentConversationKey === null ? null : normalizeCreationParentRef(body.parentConversationKey);
    if (hasParent && body.parentConversationKey !== null && parent === null) { res.status(400).json({ error: 'bad-parent' }); return; }
    // Preserve old no-parent hashes. Resolve intent identity before checking current existence,
    // so completed retries never rederive historical context from today's placement.
    const hash = hasParent ? hashOf('create', title, 'parent', JSON.stringify(parent)) : hashOf('create', title);
    const previous = svc!.deps.requests.lookup(deviceId, body.requestId as string, hash);
    if (previous.kind === 'done') {
      const child = (previous.body as { conversationKey?: unknown }).conversationKey;
      if (typeof child === 'string' && (!svc!.liveConversation(child) || !deviceMayUse(deps.pairing, req, child))) {
        res.status(404).json({ error: 'unknown-conversation' }); return;
      }
    }
    if (answerLookup(res, previous)) return;
    if (typeof parent === 'string' && !readableCreationRef(req, parent)) { res.status(404).json({ error: 'unknown-parent' }); return; }
    const conversationKey = newAppConversationKey();
    const creator = devicePersonOf(req);
    const ownerPerson = creator ? conversationOwnerFor(creator, deps.pairing.machineId()) : null;
    const context: AppCreationContext = {
      v: 1, source: { kind: 'person' },
      parentConversationKey: hasParent ? parent : null, parentBasis: 'explicit',
    };
    mutation(res, deviceId, body.requestId as string, hash,
      { op: 'create', conversationKey, title, creationContext: JSON.stringify(context), ...(ownerPerson ? { ownerMachine: ownerPerson.machineId, ownerUser: ownerPerson.userId } : {}) },
      () => {
        if (creator?.role === 'team' && creator.userId) deps.pairing.confineOwnConversation(conversationKey, creator.userId);
        return svc!.applyCreate(deviceId, body.requestId as string, conversationKey, title, ownerPerson, context);
      });
  });

  // ── List ──
  /**
   * This machine's own page strictly after `cursor`: app conversations from the store (its keyset
   * cursor has the same shape and order) and every Telegram topic, merged on ONE cursor so paging
   * never drops a row of either kind.
   */
  const localListPage = (limit: number, cursor: string | null, mapped?: Set<number>, dated?: Parameters<typeof localConversationListPage>[4]) =>
    localConversationListPage(deps, limit, cursor, mapped, dated);

  /** Every local row strictly after a cursor (the pre-filter for `unreadBeyondPage`, §3.5): in-memory rows plus one app page. */
  const localRowsAfter = (cursor: string | null): ConversationListRow[] => {
    const c = parseListCursor(cursor);
    const out: ConversationListRow[] = [];
    try {
      for (const x of svc!.store.listConversations({ limit: 500, cursor: c ? cursor : null }).conversations) {
        out.push({ id: x.conversationKey, platform: 'app', title: x.title, lastActivity: x.lastActivity ?? x.createdAt, lastPreview: null, ...(x.ownerPerson ? { ownerPerson: x.ownerPerson } : {}) });
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'work-card-visibility-unavailable') throw error;
      // @silent-fallback-ok: an ordinary history read failure leaves this optional hint false.
    }
    try {
      for (const t of deps.telegramTopics?.() ?? []) {
        const r: ConversationListRow = { id: t.topicId, platform: 'telegram', title: t.topicName, lastActivity: t.lastActivity, lastPreview: null };
        if (isAfterListCursor(r, c)) out.push(r);
      }
    } catch { /* @silent-fallback-ok — as above */ }
    try {
      for (const x of deps.slackConversations?.() ?? []) {
        const r: ConversationListRow = { id: x.id, platform: 'slack', title: x.title, lastActivity: x.lastActivity, lastPreview: null, machine: deps.machineId() };
        if (isAfterListCursor(r, c)) out.push(r);
      }
    } catch { /* @silent-fallback-ok — as above */ }
    return out;
  };

  /** The unread service when it is on, else null. */
  const unreadOn = (): ConversationUnreadService | null => (deps.unread && deps.unread.enabled() ? deps.unread : null);
  const pinsOn = (): boolean => isConversationPinsEnabled(deps.config);
  /** The reader of a list or history request: the phone's person, or the agent's forwarded `reader=` key (§3.5). */
  const readerOf = (req: Request): Reader | null => {
    const u = unreadOn();
    if (!u) return null;
    return u.resolveReader({ person: devicePersonOf(req), viaDevice: principalOf(req).kind === 'device', readerParam: req.query.reader });
  };

  // ── Conversation-list pins (docs/specs/conversation-list-pins.md) ──
  /** The pin store when the feature is on (`mobilePairing.native.listPins.enabled`, read live), else null. */
  const listPinsOn = (): ConversationListPinStore | null => (deps.listPins && isConversationListPinsEnabled(deps.config) ? deps.listPins : null);
  /** Whose pins: the phone's or browser's person, or the person a Bearer call names with `reader=` (the unread reader identity). */
  const pinReaderOf = (req: Request): { key: string; person: ResolvedPerson | null; viaDevice: boolean } | null => {
    const p = principalOf(req);
    if (p.kind === 'device') {
      const person = devicePersonOf(req);
      const key = readerKeyFor(person, deps.pairing.machineId());
      return key && person ? { key, person, viaDevice: true } : null;
    }
    if (p.kind === 'token' && isReaderKey(req.query.reader)) {
      let person: ResolvedPerson | null = null;
      try { person = personOfReaderKey(deps.pairing, req.query.reader); } catch { person = null; } // @silent-fallback-ok — fail closed: an unresolvable reader may see and pin nothing
      return { key: req.query.reader, person, viaDevice: false };
    }
    return null;
  };
  /** The paired app behind this request; null for a browser and for the agent's own read. */
  const pairedApp = (req: Request) => {
    const p = principalOf(req);
    const device = p.kind === 'device' ? deps.pairing.devices.get(p.deviceId) : null;
    return device && !isBrowserDevice(device) ? device : null;
  };
  /** Whose remembered rows a list read may use, whether or not unread or pins are on: one person's, or those of a
   *  service that names nobody. A person who cannot be told gets none. */
  const knownReaderOf = (req: Request): string | null => {
    if (principalOf(req).kind === 'token' && req.query.reader === undefined) return 'service';
    const reader = pinReaderOf(req);
    return reader?.person ? `person:${reader.key}` : null;
  };
  /** May this reader see the conversation? The phone's own check, or the named person's (fail closed). */
  const pinReaderMay = (req: Request, reader: { person: ResolvedPerson | null; viaDevice: boolean }, accessRef: string): boolean => {
    if (reader.viaDevice) return deviceMayUse(deps.pairing, req, accessRef);
    if (!reader.person) return false;
    try { return deps.pairing.mayUse(reader.person, accessRef, 'read'); } catch { return false; } // @silent-fallback-ok — fail closed: an unanswerable check hides the conversation
  };
  /** The canonical ref of a list row (the same one unread uses). */
  const canonicalRefOfRow = (r: ConversationListRow): string | null => {
    if (r.platform === 'app') return canonicalConversationRef(String(r.id));
    if (r.platform === 'telegram') return canonicalConversationRef(`telegram:${String(r.id)}`);
    return canonicalConversationRef(`slack:${r.machine ?? deps.machineId()}:${String(r.id)}`);
  };
  /** The access ref the shared check takes for a canonical ref (Slack: the `slack:` grant). */
  const pinAccessRef = (ref: string): string => (ref.startsWith('slack:') ? 'slack:' : accessRefOf(ref));

  // ── The folded chats, for the topics answer (GET /telegram/topics?scope=pool) ──
  const peerChats = new PeerChatFacts(now);
  let onlyElsewhere: { key: string; rows: ConversationListRow[] } = { key: '', rows: [] };
  let foldedSaid = '';
  /**
   * What the other machines said last of their own chats, asked again in the background at most every ten minutes, with
   * the rows they listed (`peerKnownRows`). No answer waits for it. Null = not known, for the topics answer.
   */
  const askOthers = (req: Request, checked: ReadonlyMap<string, string> | undefined): ReturnType<PeerChatFacts['look']> => {
    const reader = readerOf(req), known = knownReaderOf(req);
    const path = (cursor: string | null) => `/mobile/conversations?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}${reader ? `&reader=${encodeURIComponent(reader.key)}` : ''}`;
    const { asked, refused } = deps.pool ? peersFor(deps.pool, path(null)) : { asked: [], refused: [] };
    const ask = async (machineId: string, cursor: string | null): Promise<PeerChatAnswer> => {
      const ticket = peerKnownRows.ticket();
      const a = await askPeer(deps.pool!, asked.find((p) => p.machineId === machineId)!, path(cursor), MAX_POOL_LIST_BYTES, BACKGROUND_LIMIT_MS, (body): PeerChatAnswer => {
        if (!Array.isArray(body.conversations)) return 'refused';
        const rows = body.conversations.map((r) => ({ row: sanitizePeerConversation(r, machineId), human: (r as { agentWorkHuman?: unknown } | null)?.agentWorkHuman === true }));
        const next = typeof body.nextCursor === 'string' && body.nextCursor ? body.nextCursor : null;
        if (known !== null) peerKnownRows.learn(machineId, known, cursor, { rows: rows.flatMap(({ row }) => (row && isAfterListCursor(row, parseListCursor(cursor)) ? [row] : [])), more: next !== null }, ticket);
        return {
          rows: rows.flatMap(({ row, human }) => (row?.platform === 'telegram' ? [{ id: Number(row.id), lastActivity: row.lastActivity,
            keep: human || row.hasUnread === true || !!row.unreadMore || (row.unreadCount ?? 0) > 0 }] : [])),
          history: body.telegramHistory === undefined ? undefined : readTopicHistory(body.telegramHistory),
          lastAt: rows[rows.length - 1]?.row?.lastActivity ?? null, next, unreadBehind: body.unreadBeyondPage === true,
        };
      });
      if (a.kind === 'page') return a.value;
      if (a.kind === 'failed' && a.silent) return 'silent';
      peerKnownRows.forget(machineId); // it answered, and not with rows: what is remembered of it is void
      return a.kind === 'failed' ? 'refused' : 'nothing';
    };
    const facts = peerChats.look(asked.map((p) => p.machineId), [...(checked?.values() ?? [])].sort()[0] ?? null, ask, deps.topicsKeptOpen ?? (async () => null));
    return refused.length ? null : facts;
  };
  /**
   * An app makes a row from every topic it is told of, so a folded chat would stand there again. For the owner's paired
   * app this says which chats the list folds, with more reasons to keep one: an open question, and a place the owner
   * gave it. Null = not known (every other reader, a server just started, anything unreadable): then nothing is left out.
   */
  const foldedTopics = (req: Request): ReadonlySet<number> | null => {
    try {
      if (!deps.pairing.enabled() || !svc || deps.foldedTopics?.() === false || !ownerMetadata(req) || !pairedApp(req)) return null;
      const checked = deps.chiefOfStaff?.()?.noPersonFound, history = deps.telegramHumanHistory, scope = creationScope(req);
      if (deps.telegramLeader?.() !== true || !checked?.size || !history || !deps.topicsKeptOpen || !scope.source?.complete) return null;
      const scan = deps.telegramHistoryScan?.(), fixed = deps.telegramFixedTopic?.(), inUse = deps.telegramInUse?.(), topics = deps.telegramTopics?.();
      if (!scan || !fixed || !inUse || !topics || topics.partial) return null;
      const reader = readerOf(req), unread = unreadOn(), pinReader = pinReaderOf(req);
      const others = askOthers(req, checked);
      if (!others) return null;
      const own = new Map(topics.map((t) => [t.topicId, t.lastActivity]));
      const pinned = new Set((pinReader ? listPinsOn()?.pinnedFor(pinReader.key) ?? [] : []).map((p) => p.ref));
      const recorded = deps.recordedProjects?.() ?? null, readAt = now();
      const out = new Set<number>();
      for (const [key, checkedAt] of checked) {
        const id = Number(/^telegram:([1-9]\d*)$/.exec(key)?.[1]);
        if (!Number.isSafeInteger(id)) continue;
        const there = others(id), newest = topicDates.newest(id, own.get(id) ?? null);
        // A mark that is not known yet counts as unread.
        const mark = unread && reader ? unread.rowMark(reader, id) : { hasUnread: false };
        if (mayStandFolded({ checkedAt, logFrom: scan.from, lastActivity: (atMsOf(there.newest) ?? 0) > (atMsOf(newest) ?? 0) ? there.newest : newest, keeps: {
          project: scope.source.confirmedProjects.has(key) || listProjectFor(key, scope, recorded) !== undefined, fixed: fixed(id), pinned: pinned.has(key),
          unread: !mark || mark === 'later' || mark.hasUnread, inUse: inUse.has(id),
          person: scan.humans.has(id) || deps.telegramHuman?.(id) === true || history.has(id), elsewhere: there.keep,
        } }, readAt)) out.add(id);
      }
      if (foldedSaid !== (foldedSaid = String(out.size))) console.log(`[mobile] folded chats known for the topics answer: ${foldedSaid}`);
      return out;
    } catch { return null; } // @silent-fallback-ok: missing evidence leaves every chat in the answer.
  };
  deps.foldedTopicsReader?.(foldedTopics);

  router.get('/mobile/conversations/parent-preview', (req: Request, res: Response) => {
    if (!readGate(req, res)) return;
    if (!ownerMetadata(req)) { res.status(403).json({ error: 'owner-only' }); return; }
    if ((req.query.cursor !== undefined && typeof req.query.cursor !== 'string')
      || (req.query.limit !== undefined && (typeof req.query.limit !== 'string' || !/^[1-9][0-9]*$/.test(req.query.limit)))) {
      res.status(400).json({ error: 'bad-preview-page' }); return;
    }
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 50));
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
    const page = svc!.store.listConversations({ limit, cursor });
    const scope = creationScope(req);
    const rows = page.conversations.filter((c) => deviceMayUse(deps.pairing, req, c.conversationKey)).map((c) =>
      creationProjection?.preview(c.conversationKey, scope) ?? { conversationRef: `app:${c.conversationKey}`, action: 'unresolved', reason: 'hierarchy-evidence-not-ready' });
    res.json({ dryRun: true, canApply: false, rows, nextCursor: page.nextCursor });
  });

  router.get('/mobile/conversations', async (req: Request, res: Response) => {
    try {
    if (!svc && req.query.scope === undefined && principalOf(req).kind === 'token' && emptyDisabledConversationList(deps)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(503).json({ error: 'native-conversations-off', emptyLocalList: true, detail: 'App conversations are turned off on this agent.' });
      return;
    }
    if (!readGate(req, res)) return;
    if (req.query.scope !== undefined && req.query.scope !== 'pool') { res.status(400).json({ error: 'invalid-scope' }); return; }
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 50));
    // Only a list over all machines remembers what it has shown; every machine is asked with the plain cursor.
    const listReader = knownReaderOf(req) ?? '';
    const { cursor, shown, before: pageBefore } = listShown.open(listReader, typeof req.query.cursor === 'string' ? req.query.cursor : null);
    const ownerRead = ownerMetadata(req) && (principalOf(req).kind !== 'token'
      || req.query.reader === undefined || req.query.reader === 'owner');
    const history = req.query.scope === 'pool' && ownerRead ? deps.telegramHumanHistory : undefined;
    const inventory = new Set<number>();
    const mapped = history || (!cursor && ownerRead && deps.attentionTopics) ? inventory : undefined;
    // In a pool read this machine lists a chat at the newest date any machine gave for it. Where that date lies before
    // this page and the list has not shown the chat, the date came too late for it, and the chat stands at its own.
    const readAt = Date.now();
    const poolRead = req.query.scope === 'pool' && !!deps.pool && devicePersonOf(req)?.role !== 'team';
    const ownDates = new Map<number, string | null>();
    const local = localListPage(limit, cursor, inventory, poolRead ? (id, own) => {
      ownDates.set(id, own);
      const row = { id, platform: 'telegram' as const, title: null, lastActivity: topicDates.newest(id, own), lastPreview: null };
      return isAfterListCursor(row, parseListCursor(cursor)) || shown.has(conversationSortKey(row)) ? row.lastActivity : own;
    } : undefined);
    // Use only mapped, readable ids from this machine. Evidence is for local audit only.
    const attentionOut = () => {
      if (cursor || !mapped?.size || !deps.attentionTopics) return {};
      const { current, earlier } = deps.attentionTopics();
      const readable = (id: unknown) => typeof id === 'number' && Number.isSafeInteger(id) && id > 1
        && mapped.has(id) && deviceMayUse(deps.pairing, req, `telegram:${id}`);
      if (!readable(current)) return {};
      const history = new Set<string>();
      if (Array.isArray(earlier)) for (const item of earlier.slice(0, 128)) {
        if (typeof item?.evidence !== 'string' || !item.evidence.trim() || item.topicId === current || !readable(item.topicId)) continue;
        history.add(`telegram:${item.topicId}`);
      }
      return history.size ? { attention: { current: `telegram:${current}`, earlier: [...history] } } : {};
    };
    const ownerNote = local.slackOwnerUnset && deviceMayUse(deps.pairing, req, 'slack:') ? { slackOwnerUnset: true } : {};
    // People and roles §3.4: an MSP phone sees Telegram topics and its own app conversations only
    // (filtered after the merge, so the cursor still advances over rows it does not see).
    const person = devicePersonOf(req);
    /** A team phone's list line is the newest message it may read, so a held one is not shown there. */
    const shownPreview = (r: ConversationListRow): ConversationListRow => {
      if (person?.role !== 'team' || r.platform !== 'app') return r;
      const newest = svc!.store.browseMessages(String(r.id), null, 100).messages.filter((m) => deps.pairing.mayReadStored(person, String(r.id), m)).pop();
      return { ...r, lastPreview: newest ? messagePreview(newest) : null };
    };
    const visible = (rows: ConversationListRow[]): ConversationListRow[] => rows.filter((r) => {
      if (r.platform === 'telegram') return deviceMayUse(deps.pairing, req, `telegram:${String(r.id)}`);
      if (r.platform === 'slack') return deviceMayUse(deps.pairing, req, 'slack:');
      return !svc!.store.isHiddenConversation?.(String(r.id)) && deviceMayUse(deps.pairing, req, String(r.id));
    }).map(shownPreview);
    // Unread (§3.5): read fields for a reader on every visible row, the page total, and whether
    // anything after the page is unread. A Bearer read without a forwarded reader gets none.
    const unread = unreadOn();
    const reader = readerOf(req);
    if (unread && reader) unread.touchBaseline(reader);
    const self = deps.machineId();
    const strip = (r: ConversationListRow): ConversationListRow => { const { hasUnread: _h, unreadCount: _c, unreadMore: _m, readUpTo: _r, newestUnread: _n, asksAt: _a, ...rest } = r; return rest; };
    let muted: Set<string> | null = null;
    const mutedHere = (): Set<string> => (muted ??= new Set(reader ? listPinsOn()?.mutedFor(reader.key) ?? [] : []));
    const withFields = (rows: ConversationListRow[], keepPeerTelegram: boolean): ConversationListRow[] => rows.map((r) => {
      if (!unread || !reader) return strip(r);
      // App rows are counted here (every machine holds every app conversation); a Telegram row keeps
      // the count of the machine that listed it; a Slack row is always this machine's.
      if (keepPeerTelegram && r.platform === 'telegram' && r.machine && r.machine !== self) return r;
      // A date only another machine knows says nothing about the messages held here.
      const f = unread.rowFields(reader, r.platform === 'telegram' && ownDates.has(Number(r.id)) ? { ...r, lastActivity: ownDates.get(Number(r.id)) ?? null } : r);
      const asksAt = f?.hasUnread && r.platform === 'app' && mutedHere().has(`app:${String(r.id).toLowerCase()}`) ? unread.unreadAskedAt(reader, String(r.id), r.lastActivity) : undefined;
      return f ? { ...strip(r), ...unreadOut(f), ...(asksAt !== undefined ? { asksAt } : {}) } : strip(r);
    });
    const totals = (rows: ConversationListRow[], beyond: boolean): Record<string, unknown> => {
      if (!unread || !reader) return {};
      let unreadTotal = 0; let unreadTotalMore = false;
      for (const r of rows) {
        if (r.unreadCount !== undefined) unreadTotal += r.unreadCount; else if (r.hasUnread) unreadTotalMore = true;
        if (r.unreadMore) unreadTotalMore = true;
      }
      return { unreadTotal, unreadTotalMore, unreadBeyondPage: beyond };
    };
    const beyondLocal = (page: ConversationListRow[], more: boolean): boolean => {
      if (!unread || !reader || !more) return false;
      const last = page[page.length - 1];
      return visible(localRowsAfter(last ? listCursorFor(last) : cursor)).some((r) => {
        const f = unread.rowFields(reader, { ...r, lastActivity: r.lastActivity });
        return !!f && f.hasUnread;
      });
    };
    // A peer's preview cannot be judged here, so a team phone lists what this machine holds.
    // Chief of Staff §1.4: owner-role callers get `parentConversationKey` on every row and, on the first page
    // (no cursor), a separate `pinned` row; everyone else gets neither. A Bearer read is the operator's own, unless it
    // names another reader.
    const cosView = ownerRead ? (deps.chiefOfStaff?.() ?? null) : null;
    const rowKey = (r: ConversationListRow): string => (r.platform === 'app' ? `app:${String(r.id)}` : `${r.platform}:${String(r.id)}`);
    const scope = ownerRead ? creationScope(req) : null;
    if (scope && creationProjection && local.rows.some(row => row.platform === 'app')) {
      await creationProjection.waitForFirstList(scope);
    }
    // Only the agent's own non-pool read may report a human line to another machine.
    // A forwarded reader for someone else must never receive this evidence.
    const peerRead = ownerRead && principalOf(req).kind === 'token' && req.query.scope === undefined;
    const foldedKind = (row: ConversationListRow): { importKind?: FoldedKind } => {
      const kind = FOLDED_KINDS.find((k) => k === cosView?.importKinds?.get(rowKey(row)));
      return kind ? { importKind: kind } : {};
    };
    const withWork = async (rows: ConversationListRow[], appComplete: boolean, pages: PeerListPage[] = []) => {
      if (!scope) return rows;
      const here = new Map(local.rows.map(r => [rowKey(r), r.lastActivity]));
      let telegramWork: ReturnType<NonNullable<MobileConversationRouteDeps['telegramAgentWork']>> = null;
      try {
        if (scope.source?.complete && local.rows.some(r => r.platform === 'telegram'))
          telegramWork = deps.telegramAgentWork?.() ?? null;
      } catch { /* @silent-fallback-ok: an unavailable topic inventory leaves every topic visible. */ }
      return Promise.all(rows.map(async r => {
        const key = rowKey(r);
        try {
          if (r.platform === 'telegram') {
            const id = Number(r.id);
            const human = deps.telegramHuman?.(id) === true;
            const proof = human ? 'human' : telegramWork?.(id, r.lastActivity);
            if (proof === 'human') return peerRead ? { ...r, agentWorkHuman: true } : r;
            // The leader's own history must cover the row. An older page or silence
            // elsewhere cannot erase a confirmed human message or supply positive proof.
            if (proof !== true || deps.telegramLeader?.() !== true || deps.telegramHumanHistory?.has(id) !== false
              || !scope.source?.complete || scope.source.confirmedProjects.has(key)) return r;
          } else if (r.platform !== 'app' || !appComplete || pages.some(p => p.agentRows.get(key) !== r.lastActivity)) return r;
          if (r.projectConversationKey || r.ownerPerson || !r.lastActivity || !Number.isFinite(Date.parse(r.lastActivity))
            || here.get(key) !== r.lastActivity) return r;
          if (r.platform === 'app' && !(await svc?.store.onlyAgentMessages?.(String(r.id)))) return r;
          return { ...r, ...foldedKind(r), agentWorkOnly: true as const };
        } catch {
          // @silent-fallback-ok: missing work evidence never hides a conversation.
          return r;
        }
      }));
    };
    // A person's line in this machine's own log is remembered on every owner read, whatever else can be read, so that it
    // outlasts the shortening of the log.
    let ownScan: TopicHistoryScan | null = null;
    if (history) {
      try {
        ownScan = deps.telegramHistoryScan?.() ?? null;
        const here = [...inventory].filter((id) => (ownScan?.humans.has(id) || deps.telegramHuman?.(id) === true) && deviceMayUse(deps.pairing, req, `telegram:${id}`));
        if (here.length) history.remember(here.map((id) => ({ id, machine: self })));
      } catch { ownScan = null; /* @silent-fallback-ok: without the scan nothing is folded. */ }
    }
    // Folding for display (quietAgentChats), decided anew on every page. Only the machine that receives the messages may
    // say it, and every machine that answered must have read its own log through. One that gave no answer, or runs a
    // version that does not know the question, is not waited for: a person's line it held before is remembered, and one
    // it brings later counts at once.
    // Said on every page: a page without a folded chat does not tell an app whether later ones may bring one.
    const foldsQuietChats = !!history && deps.telegramLeader?.() === true;
    const withQuiet = (rows: ConversationListRow[], peers: Pick<PeerReads<PeerListPage>, 'results' | 'failed'>,
      localRows: ConversationListRow[], peerPages: Array<{ rows: ConversationListRow[] }>): ConversationListRow[] => {
      const checked = cosView?.noPersonFound;
      const scan = history ? ownScan : null;
      if (!foldsQuietChats || !history || !scan || !checked?.size || !scope?.source?.complete) return rows;
      if (peers.failed.some((p) => p.reason !== 'deadline' && p.reason !== 'unreachable')) return rows;
      if (peers.results.some((p) => !p.history && !p.olderVersion)) return rows;
      try {
        const fixed = deps.telegramFixedTopic?.(), inUse = deps.telegramInUse?.();
        if (!fixed || !inUse) return rows;
        const pinReader = pinReaderOf(req), pins = pinReader ? listPinsOn()?.pinnedFor(pinReader.key) ?? [] : [];
        const pinned = new Set(pins.map((p) => p.ref));
        const unreadSomewhere = new Set([...localRows, ...peerPages.flatMap((p) => p.rows)].filter((r) => r.hasUnread === true).map(rowKey));
        return rows.map((r) => {
          const id = Number(r.id), key = rowKey(r), checkedAt = checked.get(key);
          const last = r.platform === 'telegram' ? topicDates.newest(id, ownDates.get(id) ?? null) : null;
          const seenAt = (atMsOf(r.lastActivity) ?? 0) > (atMsOf(last) ?? 0) ? r.lastActivity : last;
          if (r.platform !== 'telegram' || !checkedAt) return r;
          return mayStandFolded({ checkedAt, lastActivity: seenAt, logFrom: scan.from, keeps: {
            project: !!r.projectConversationKey || scope.source!.confirmedProjects.has(key), fixed: fixed(id), pinned: pinned.has(key),
            unread: r.hasUnread === true || !!r.unreadMore || (r.unreadCount ?? 0) > 0 || unreadSomewhere.has(key),
            inUse: inUse.has(id) || peers.results.some((p) => p.history?.inUse.has(id)),
            person: scan.humans.has(id) || deps.telegramHuman?.(id) === true || history.has(id) || peers.results.some((p) => p.history?.humans.has(id)),
          } }, readAt) ? { ...r, quietAgentChat: true as const } : r;
        });
      } catch {
        // @silent-fallback-ok: missing evidence never folds a conversation.
        return rows;
      }
    };
    let recorded: RecordedProjects | null = null;
    try { recorded = scope ? deps.recordedProjects?.() ?? null : null; } catch { /* @silent-fallback-ok: unreadable project records leave the confirmed projects, as before. */ }
    const mayShowParent = (key: string): boolean => (key.startsWith('app:') ? !svc?.store.isHiddenConversation?.(key.slice(4)) : true) && deviceMayUse(deps.pairing, req, key);
    const mayAnswer = principalOf(req).kind === 'device' && repliesOn();
    const withTree = (rows: ConversationListRow[]): ConversationListRow[] => rows.map((r) => {
      const { projectConversationKey: _project, ...plain } = r;
      const base: ConversationListRow = mayAnswer && person && r.platform === 'app' && deps.pairing.mayUse(person, String(r.id), 'send') ? { ...plain, messageActions: { reply: true } } : plain;
      let row: ConversationListRow = base;
      if (base.platform === 'app') {
        const { parentConversationKey: _parent, creationSource: _source, hierarchyState: _state, ...ordinary } = base;
        row = scope && creationProjection ? { ...ordinary, ...creationProjection.fields(String(base.id), scope) } : ordinary;
      } else if (cosView?.parents.has(rowKey(base))) {
        const parent = cosView.parents.get(rowKey(base)) ?? null;
        // A parent this reader may not see is left out, never named.
        if (parent === null || mayShowParent(parent)) row = { ...base, parentConversationKey: parent };
      }
      const project = scope && listProjectFor(rowKey(row), scope, recorded,
        row.platform === 'app' ? row.parentConversationKey : undefined);
      return project ? { ...row, projectConversationKey: project } : row;
    });
    // The owner's paired app, unless the switch is off; never a browser.
    const ownerApp = ownerRead && deps.projectRowsBeside?.() !== false ? pairedApp(req) : null;
    /**
     * The first page itself carries whole last messages. Everywhere else a project chat has the short text, the same
     * beside that page and on its own: an app reads the first page again and again, and its words would change each time.
     */
    const brief = (rows: ConversationListRow[]): ConversationListRow[] => (ownerApp
      ? rows.map((r) => (r.projectConversationKey ? { ...r, lastPreview: shortPreview(r.lastPreview) } : r)) : rows);
    const pageOut = (rows: ConversationListRow[]): ConversationListRow[] => (cursor === null ? rows : brief(rows));
    const pinnedOut = (rows: ConversationListRow[]): Record<string, unknown> => {
      if (!cosView || !cosView.pinnedKey || cursor !== null) return {};
      const inPage = rows.find((r) => rowKey(r) === cosView.pinnedKey);
      const fromLocal = inPage ?? visible(localRowsAfter(null)).map((r) => ({ ...r, machine: self })).find((r) => rowKey(r) === cosView.pinnedKey);
      const [pinned] = fromLocal ? withTree(withFields([fromLocal], false)) : [];
      return pinned ? { pinned: inPage ? pinned : brief([pinned])[0] } : {};
    };
    /**
     * Conversation-list pins: on the first page only, for a resolvable reader, the reader's pinned refs
     * (newest pin first) and a full list row for each one found here or on an answering peer, so a pinned
     * conversation older than the page still leads the list. A ref with no row stays in `pinnedRefs` only.
     */
    const ownPinsOut = (rows: ConversationListRow[], peerRows: ConversationListRow[]): { pinnedRefs?: PinnedRef[]; pinnedRows?: ConversationListRow[]; mutedRefs?: string[] } => {
      const store = listPinsOn();
      if (!store || cursor !== null) return {};
      const pinReader = pinReaderOf(req);
      if (!pinReader) return {};
      let refs: PinnedRef[] = [];
      let mutedRefs: string[] = [];
      const visibleRef = (ref: string): boolean => !(ref.startsWith('app:') && svc!.store.isHiddenConversation?.(ref)) && pinReaderMay(req, pinReader, pinAccessRef(ref));
      try { refs = store.pinnedFor(pinReader.key); mutedRefs = store.mutedFor(pinReader.key).filter(visibleRef); } catch { return {}; } // @silent-fallback-ok — no pin fields rather than a failed list
      const shown = refs.filter((p) => visibleRef(p.ref));
      const byRef = new Map<string, ConversationListRow>();
      const offer = (r: ConversationListRow) => { const k = canonicalRefOfRow(r); if (k && !byRef.has(k)) byRef.set(k, r); };
      for (const r of rows) offer(r);
      const missing = () => shown.some((p) => !byRef.has(p.ref));
      if (missing()) for (const r of withTree(withFields(visible(peerRows), true))) offer(r);
      if (missing()) {
        try { for (const r of withTree(withFields(visible(localConversationListPage(deps, 200, null).rows.map((x) => ({ ...x, machine: self }))), false))) offer(r); } catch (error) {
          if (error instanceof Error && error.message === 'work-card-visibility-unavailable') throw error;
          // @silent-fallback-ok: a pinned row not found stays in pinnedRefs only.
        }
      }
      // An app conversation older than every page is read straight from the store (every machine holds it).
      for (const p of shown) {
        if (byRef.has(p.ref) || !p.ref.startsWith('app:')) continue;
        try {
          const c = svc!.store.getConversation(p.ref.slice(4));
          if (!c || c.tombstoned) continue;
          const raw: ConversationListRow = { id: c.conversationKey, platform: 'app', title: c.title, lastActivity: c.lastActivity ?? c.createdAt, lastPreview: c.lastPreview, machine: self, ...(c.ownerPerson ? { ownerPerson: c.ownerPerson } : {}) };
          for (const r of withTree(withFields(visible([raw]), false))) offer(r);
        } catch (error) {
          if (error instanceof Error && error.message === 'work-card-visibility-unavailable') throw error;
          // @silent-fallback-ok: a pinned row not found stays in pinnedRefs only.
        }
      }
      const inPage = new Set(rows);
      const pinnedRows = shown.map((p) => byRef.get(p.ref)).filter((r): r is ConversationListRow => !!r).map((r) => (inPage.has(r) ? r : brief([r])[0]));
      return { pinnedRefs: shown, pinnedRows, mutedRefs };
    };
    /**
     * An app shows a chat under its project only once the chat's row has come, and most project chats stand on later
     * pages. So the owner's paired app gets the rows of the others beside the pinned ones, on the first page only:
     * what is pinned is said by `pinnedRefs` alone. Never a browser, whose page shows every row here as pinned.
     * No other machine is waited for: a chat only another one holds comes as that machine listed it last (askOthers),
     * behind the chats of this one. Cursor and unread total stay those of the page. Each project's own chat comes first,
     * then the others, newest first. `left` counts for each project the known chats that found no room or are not read
     * yet, each once: nobody has to take the rows given for all.
     */
    const projectRowsBeside = (given: ConversationListRow[]): { rows: ConversationListRow[]; left: Map<string, number> } => {
      const out: ConversationListRow[] = [];
      const left = new Map<string, number>();
      if (cursor !== null || !ownerApp) return { rows: out, left };
      const say = (now: string): void => {
        const kind = `${poolRead ? 'all computers' : 'this computer'}, ${ownerApp.deviceKind === 'computer' ? 'computer app' : 'phone app'}`;
        if (projectRowsSaid.get(kind) !== now) console.log(`[mobile] project chats left out of the first list page (${kind}): ${now}`);
        projectRowsSaid.set(kind, now);
      };
      // Without a project every chat would look like one that fits.
      if (!scope?.source?.complete || !(scope.source.confirmedProjects.size || recorded?.keys.size)) { say('no projects known'); return { rows: out, left }; }
      const has = new Set(given.map(rowKey));
      if (cosView?.pinnedKey) has.add(cosView.pinnedKey);
      const own = localListPage(EVERY_LOCAL_ROW, null, undefined, poolRead ? (id, at) => topicDates.newest(id, at) : undefined).rows;
      const all = own.filter((r) => !has.has(rowKey(r))).map((r) => ({ ...r, machine: self }));
      let elsewhere: ConversationListRow[] = [];
      const known = poolRead ? knownReaderOf(req) : null;
      if (known !== null) {
        askOthers(req, cosView?.noPersonFound);
        for (const r of own) has.add(rowKey(r));
        // Most remembered rows are of chats this machine lists too. They are sorted out once for each round of asking, not at every read.
        const key = `${known}\n${peerChats.rounds}\n${peerKnownRows.voids}`;
        if (onlyElsewhere.key !== key) {
          const mine = new Set(own.map(rowKey));
          onlyElsewhere = { key, rows: mergeConversationPages((deps.pool?.resolvePeerUrls?.() ?? []).map((p) => ({ more: false,
            rows: (peerKnownRows.after(p.machineId, known, null, new Set())?.rows ?? []).filter((r) => r.platform !== 'slack' && !mine.has(rowKey(r))) })), EVERY_LOCAL_ROW).rows };
        }
        elsewhere = onlyElsewhere.rows.filter((r) => !has.has(rowKey(r)) && !(r.platform === 'app' && svc!.store.getConversation(String(r.id))));
      }
      let full = false;
      let noRoom = 0;
      let bytes = 1; // of the list as it is sent: its brackets, and a comma between two rows
      const inProjects = (rows: ConversationListRow[]) => withTree(visible(rows)).filter((r) => r.projectConversationKey); // newest first
      const isProjectChat = (r: ConversationListRow): boolean => rowKey(r) === r.projectConversationKey;
      for (const r of [all, elsewhere].map(inProjects).flatMap((rows) => [...rows.filter(isProjectChat), ...rows.filter((r) => !isProjectChat(r))])) {
        const leave = (): void => { left.set(r.projectConversationKey!, (left.get(r.projectConversationKey!) ?? 0) + 1); };
        if (full) { noRoom++; leave(); continue; }
        // These rows say that something is unread, not how much: an app adds up its icon number from the counts it was given,
        // and counting a Telegram chat that is not in memory reads the message log, once for each such chat.
        const mark = r.platform === 'telegram' && r.machine === self && unread && reader ? unread.rowMark(reader, Number(r.id)) : null;
        if (mark === 'later') { leave(); continue; } // it would look read; the next read brings it
        // A Telegram chat of another machine keeps that machine's word, less what was read since.
        const [whole] = mark ? [{ ...strip(r), ...unreadOut(mark) }] : withFields([r.machine === self ? r : readSince(r)], true);
        const { unreadCount: _count, unreadMore: _more, ...rest } = whole;
        const [row] = brief([rest]);
        bytes += Buffer.byteLength(JSON.stringify(row)) + 1;
        if (out.length >= PROJECT_ROWS_MAX || bytes > PROJECT_ROWS_MAX_BYTES) { full = true; noRoom++; leave(); continue; }
        out.push(row);
      }
      say(String(noRoom));
      return { rows: out, left };
    };
    const listPinsOut = (rows: ConversationListRow[], peerRows: ConversationListRow[]): Record<string, unknown> => {
      const own = ownPinsOut(rows, peerRows);
      try {
        const more = projectRowsBeside([...rows, ...(own.pinnedRows ?? [])]);
        return {
          ...own, ...(more.rows.length ? { pinnedRows: [...(own.pinnedRows ?? []), ...more.rows] } : {}),
          ...(more.left.size ? { projectRowsLeft: Object.fromEntries(more.left) } : {}),
        };
      } catch (error) {
        if (error instanceof Error && error.message === 'work-card-visibility-unavailable') throw error;
        return own; // @silent-fallback-ok: the page stays whole; the other project chats come with their own pages, as before.
      }
    };
    if (req.query.scope !== 'pool' || person?.role === 'team') {
      const m = mergeConversationPages([local], limit);
      const listed = withTree(withFields(visible(m.rows), false));
      const rows = await withWork(listed, !local.partial);
      const asked = peerRead && isSignedPeerRead(req), scan = asked ? deps.telegramHistoryScan?.() : null, inUse = scan ? deps.telegramInUse?.() : null;
      res.json({ ownerProjectionVersion: 1, ...(peerRead ? { telegramHistory: scan && inUse ? sendTopicHistory(scan, inUse, (id) => inventory.has(id) && deviceMayUse(deps.pairing, req, `telegram:${id}`)) : null } : {}), ...(deps.catchUp?.() ? { catchUp: true } : {}), conversations: pageOut(rows), nextCursor: m.nextCursor, listCoverageComplete: !local.partial, ...pinnedOut(listed), ...listPinsOut(listed, []), ...ownerNote, ...attentionOut(), ...totals(rows, beyondLocal(m.rows, m.nextCursor !== null)) });
      return;
    }
    // Pool read (§4.8): every answering machine's own page after the same cursor, merged on the
    // same order (lossless), duplicates collapsed; a dark machine is a `pool.failed` row.
    const readerQ = reader ? `&reader=${encodeURIComponent(reader.key)}` : '';
    const q = `/mobile/conversations?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}${readerQ}`;
    // Include even a late answer and a row beyond the merged page. Only record
    // topics known here that this reader may independently open. Batch per response.
    const observations: Array<{ id: number; machine: string }> = [];
    let poolReadFinished = false;
    // Also a chat only another machine lists, once its records were read: it may fold here, so a person's line and a
    // newer date must keep it.
    const readThrough = (id: number): boolean => cosView?.noPersonFound?.has(`telegram:${id}`) === true;
    const mayRemember = (id: number): boolean => (mapped?.has(id) || readThrough(id))
      && deviceMayUse(deps.pairing, req, `telegram:${id}`);
    const knownReader = knownReaderOf(req);
    const ticket = peerKnownRows.ticket();
    const take = (body: Record<string, unknown>, machineId: string): PeerListPage => {
      const raw = Array.isArray(body.conversations) ? body.conversations : null;
      const sanitized = (raw ?? []).slice(0, limit).map((r) => sanitizePeerConversation(r, machineId));
      const rows = sanitized.filter((r): r is ConversationListRow => r !== null && isAfterListCursor(r, parseListCursor(cursor)));
      const more = typeof body.nextCursor === 'string' && body.nextCursor.length > 0;
      const projected = body.ownerProjectionVersion === 1;
      for (const r of rows) if (r.platform === 'telegram' && (inventory.has(Number(r.id)) || readThrough(Number(r.id)))) topicDates.learn(Number(r.id), r.lastActivity);
      const written = history ? readTopicHistory(body.telegramHistory) : null;
      for (const id of written?.humans ?? []) if (mayRemember(id)) observations.push({ id, machine: machineId });
      // Keep this separate from sanitized rows, which may also be used for pins.
      const agentRows = new Map<string, string | null>();
      const seen = new Set<string>();
      sanitized.forEach((row, index) => {
        if (!row) return;
        const key = rowKey(row);
        if (row.platform === 'telegram' && history && raw?.[index]?.agentWorkHuman === true
          && mayRemember(Number(row.id))) {
          observations.push({ id: Number(row.id), machine: machineId });
        }
        if (seen.has(key)) agentRows.delete(key);
        else if (raw?.[index]?.agentWorkOnly === true) agentRows.set(key, row.lastActivity);
        seen.add(key);
      });
      if (poolReadFinished && observations.length) history?.remember(observations.splice(0));
      if (raw && knownReader !== null) peerKnownRows.learn(machineId, knownReader, cursor, { rows, more: more || raw.length > limit }, ticket);
      return { rows, more, agentRows, history: written, olderVersion: body.telegramHistory === undefined, complete: projected && body.listCoverageComplete === true && raw !== null
        && raw.length === rows.length && (body.nextCursor === null || more),
      beyond: projected && body.unreadBeyondPage === true, projectionIncomplete: !projected && body.unreadBeyondPage === true };
    };
    // It answered, and not with rows: whatever is remembered of it is void, for every place and length of read.
    const settled: Settled = (machineId, a) => {
      if (a.kind === 'page' || (a.kind === 'failed' && a.silent)) return;
      peerKnownRows.forget(machineId);
      peerListPages.drop(machineId);
    };
    // Only the first page does without a silent machine; a later page or a long one waits for every machine.
    const first = deps.pool && cursor === null && limit <= 50 && knownReader !== null ? await firstPeerPages(deps.pool, peerListPages, `${knownReader}\n${q}`, q, MAX_POOL_LIST_BYTES, take, settled) : null;
    const peers: PeerReads<PeerListPage> = first ?? (deps.pool
      ? await fetchPeers(deps.pool, q, MAX_POOL_LIST_BYTES, take, settled)
      : { results: [], failed: [], answered: new Set<string>(), allAnswered: true, known: [], silent: [], barred: [] });
    poolReadFinished = true;
    if (observations.length) history?.remember(observations.splice(0));
    peerKnownRows.retain(peers.known);
    peerListPages.retain(peers.known);
    for (const id of peers.barred) { peerKnownRows.forget(id); peerListPages.forget(id); }
    // A machine that gave no answer is shown from its last known rows. The read stays incomplete.
    const standIns: PeerListPage[] = [];
    const rowsAt = new Map<string, number>();
    if (peers.silent.length > 0) {
      for (const id of peers.silent) {
        const known = knownReader === null ? null : peerKnownRows.after(id, knownReader, cursor, shown);
        if (known) {
          rowsAt.set(id, known.at);
          standIns.push({ rows: known.rows, more: known.more, agentRows: new Map(), history: null, olderVersion: false, complete: false, beyond: false, projectionIncomplete: false });
        } else if (!peers.failed.some((f) => f.machineId === id)) {
          // An app that takes an empty `failed` as complete must not drop a machine's rows: a late machine is missing only while its rows are.
          peers.failed.push({ machineId: id, reason: 'deadline' });
        }
      }
    }
    const peerBeyond = peers.results.some((p) => p.beyond);
    const unreadProjectionIncomplete = peers.results.some((p) => p.projectionIncomplete);
    /** A remembered row's count is as old as its page: what the reader has read since then is taken off. */
    const readSince = (r: ConversationListRow): ConversationListRow => {
      if (!unread || !reader || r.platform !== 'telegram' || r.hasUnread !== true) return r;
      const ref = `telegram:${String(r.id)}`;
      const here = unread.readUpTo(reader, ref);
      const stored = here?.id ? here : null; // without an id it is only the day counting began here, not a message read
      const reported = reportedRead.get(`${reader.key}\n${ref}`) ?? null;
      const mark = stored && reported ? (comparePositions(reported, stored) > 0 ? reported : stored) : stored ?? reported;
      if (!mark || (r.readUpTo && comparePositions(mark, r.readUpTo) <= 0)) return r;
      const { unreadCount: _count, unreadMore: _more, newestUnread, ...rest } = r;
      // Two messages can carry one time, so a named one behind the mark keeps the row unread. A later date alone does too: something newer happened there.
      const later = newestUnread && comparePositions(newestUnread, mark) > 0 ? { newestUnread } : null;
      return !later && (atMsOf(r.lastActivity) ?? 0) <= mark.atMs ? { ...rest, hasUnread: false, unreadCount: 0, readUpTo: mark } : { ...rest, readUpTo: mark, ...later };
    };
    // This machine's own copy of an app conversation is newer than a remembered one.
    const remembered = standIns.map((p) => ({
      ...p, rows: p.rows.filter((r) => r.platform !== 'app' || !svc!.store.getConversation(String(r.id))).map(readSince),
    }));
    // A peer's Slack rows are never listed: a Slack conversation id is local to the machine that
    // minted it, and the Slack routes on this machine look ids up here, so a peer row could name a
    // different conversation that shares the number (and would otherwise collapse onto this
    // machine's row of the same id). Only this machine's own Slack rows are listed.
    const peerPages = [...peers.results, ...remembered].map((p) => ({
      ...p,
      rows: p.rows.filter(r => r.platform !== 'slack' && !deletedAppConversation(svc!, r.platform, String(r.id))),
    }));
    const localRows = withFields(local.rows.map((r) => ({ ...r, machine: self })), false);
    const merged = mergeConversationPages([{ rows: localRows, more: local.more }, ...peerPages], limit);
    // What this list has shown already is a second copy. Taken out after the merge, so the cursor still advances over it.
    const m = { ...merged, rows: merged.rows.filter((r) => !shown.has(conversationSortKey(r))) };
    // A peer's app row is checked against THIS machine's copy of the conversation: one not
    // replicated here yet is not shown to an MSP phone (fail closed).
    const rows = withFields(visible(m.rows), true);
    // Unread beyond this page: a peer said so, something local after the page is unread, or a visible
    // row the merge dropped past the page limit is unread (§3.5).
    let beyond = peerBeyond || beyondLocal(m.rows, local.more);
    if (unread && reader && !beyond) {
      const all = mergeConversationPages([{ rows: localRows, more: false }, ...peerPages.map((p) => ({ ...p, more: false }))], 10_000).rows;
      beyond = visible(all.slice(limit)).some((r) => r.hasUnread === true || (r.machine === self || r.platform === 'app' ? !!unread.rowFields(reader, r)?.hasUnread : false));
    }
    // The URL resolver can omit registered computers that have no usable endpoint.
    const registeredComputersCovered = deps.pool?.listPoolMachines?.().every((p) => p.machineId === self || peers.answered.has(p.machineId)) ?? true;
    const listCoverageComplete = !local.partial && peers.allAnswered && registeredComputersCovered && peers.results.every((p) => p.complete);
    const treeRows = withQuiet(await withWork(withTree(rows), listCoverageComplete && peers.answered.size === peers.results.length, peers.results), peers, localRows, peerPages);
    // Only what the reader gets counts as shown, not a row that is still hidden from them.
    const nextCursor = listShown.close(listReader, pageBefore, new Set(treeRows.map(conversationSortKey)), m.nextCursor);
    sendWithSteadyTag(res, { ownerProjectionVersion: 1, ...(deps.catchUp?.() ? { catchUp: true } : {}), conversations: pageOut(treeRows), ...pinnedOut(rows), ...listPinsOut(treeRows, peerPages.flatMap((p) => p.rows)), nextCursor, listCoverageComplete, ...(foldsQuietChats ? { foldsQuietChats: true } : {}), ...ownerNote, ...attentionOut(), pool: { failed: peers.failed, ...(req.query.waiting === '1' ? waitingOut(peers, first?.waiting, rowsAt) : {}) }, ...(unreadProjectionIncomplete ? { unreadProjectionIncomplete: true } : {}), ...totals(rows, beyond) });
    } catch (error) {
      if (error instanceof Error && error.message === 'work-card-visibility-unavailable') {
        res.status(503).json({ error: 'work-card-visibility-unavailable', detail: 'Work card visibility is not ready. Try this read again.' });
        return;
      }
      throw error;
    }
  });

  // ── Read reports (mobile-unread-messages §3.5) ──
  const unreadOff = (res: Response) => res.status(503).json({ error: 'unread-off', detail: 'Unread counts are turned off on this agent.' });
  router.post('/mobile/conversations/read', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.pairing.enabled() || !svc) { off(res); return; }
    const unread = unreadOn();
    if (!unread) { unreadOff(res); return; }
    const p = principalOf(req);
    if (p.kind !== 'device' && p.kind !== 'token') { res.status(403).json({ error: 'operator-device-required' }); return; }
    // The agent itself has no reader: a Bearer request carries the forwarded key or is refused.
    if (p.kind === 'token' && !isReaderKey(req.query.reader)) { res.status(400).json({ error: 'reader-required', detail: 'A Bearer read report must name the reader it is forwarded for.' }); return; }
    const reader = unread.resolveReader({ person: devicePersonOf(req), viaDevice: p.kind === 'device', readerParam: req.query.reader });
    if (!reader) { res.status(403).json({ error: 'operator-device-required' }); return; }
    const marks = ConversationUnreadService.parseMarks(req.body);
    if (!marks) { res.status(400).json({ error: 'bad-marks', detail: 'Send 1-50 marks, each with ref, id and atMs.' }); return; }
    if (reader.viaDevice) unread.touchBaseline(reader);
    // A request that carries `reader=` is never forwarded again (no loops, no pool-wide fan-out).
    const results = await unread.report(reader, marks, { forwarded: p.kind === 'token' });
    marks.forEach((mark, i) => {
      if (!mark.ref.startsWith('telegram:') || !(results[i]?.ok || results[i]?.error === 'pending')) return;
      const key = `${reader.key}\n${mark.ref}`;
      const pos = { atMs: Math.min(mark.atMs, now()), id: mark.id };
      const before = reportedRead.get(key);
      reportedRead.delete(key);
      reportedRead.set(key, before && comparePositions(before, pos) > 0 ? before : pos);
      if (reportedRead.size > 1000) reportedRead.delete(reportedRead.keys().next().value!);
    });
    if (p.kind === 'device' && reader.key === 'owner' && marks.some(m => m.ref.startsWith('app:'))) {
      noteAppDisplay(svc, deps.pairing, req, marks, results);
    }
    res.json({ results });
  });

  // ── Conversation-list pins (docs/specs/conversation-list-pins.md) ──
  const projectRowsSaid = new Map<string, string>(); // for each kind of read, what the log said last; said again when it changes
  const pinRate = new Map<string, number[]>();
  router.post('/mobile/conversations/pins', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.pairing.enabled() || !svc) { off(res); return; }
    const store = listPinsOn();
    if (!store) { res.status(503).json({ error: 'list-pins-off', detail: 'Pinning conversations is turned off on this agent.' }); return; }
    const p = principalOf(req);
    if (p.kind !== 'device' && p.kind !== 'token') { res.status(403).json({ error: 'operator-device-required' }); return; }
    // The agent itself pins nothing of its own: a Bearer call names the person it acts for.
    if (p.kind === 'token' && !isReaderKey(req.query.reader)) { res.status(400).json({ error: 'reader-required', detail: 'A Bearer pin must name the reader it is made for.' }); return; }
    const reader = pinReaderOf(req);
    if (!reader) { res.status(403).json({ error: 'operator-device-required' }); return; }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const ref = canonicalConversationRef(body.ref);
    // One choice per call. Only an app conversation can be muted: Telegram and Slack send their own notices.
    const kind = typeof body.pinned === 'boolean' && body.muted === undefined ? 'pinned' : typeof body.muted === 'boolean' && body.pinned === undefined ? 'muted' : null;
    if (!ref || !kind) { res.status(400).json({ error: 'bad-pin', detail: 'Send ref (app:<id>, telegram:<topic>, or slack:<machine>:<id>) and either pinned or muted (true or false).' }); return; }
    if (kind === 'muted' && !ref.startsWith('app:')) { res.status(400).json({ error: 'mute-app-only', detail: 'Only a conversation of the app can be muted here. For the others, mute it in Telegram or Slack.' }); return; }
    const on = body[kind] === true;
    // Taking back your own choice is always allowed (a conversation you lost access to can still be cleared).
    if (on || !(kind === 'pinned' ? store.isPinned(reader.key, ref) : store.isMuted(reader.key, ref))) {
      if (!pinReaderMay(req, reader, pinAccessRef(ref))) { res.status(404).json({ error: 'unknown-conversation' }); return; }
      if (ref.startsWith('app:') && !svc.liveConversation(ref.slice(4))) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    }
    if (!rateIn(pinRate, p.kind === 'device' ? p.deviceId : `token:${reader.key}`)) { res.status(429).json({ error: 'too-many-requests' }); return; }
    let r: ReturnType<ConversationListPinStore['setPinned']>;
    try { r = store.choose(reader.key, ref, kind === 'muted' ? { muted: on } : { pinned: on }); } catch (err) {
      DegradationReporter.getInstance().report({ feature: 'ConversationListPins.set', primary: 'Pin a conversation to the top of the list', fallback: 'Answer 503; nothing changed', reason: err instanceof Error ? err.message : String(err), impact: 'A pin did not save.', internalOnly: true });
      res.status(503).json({ error: 'list-pins-unavailable', detail: 'Your choice could not be saved. Try again.' });
      return;
    }
    if (r.outcome === 'pin-limit') { res.status(409).json({ error: 'pin-limit', detail: `You already have ${MAX_LIST_PINS_PER_READER} pinned conversations. Unpin one first.`, pinned: r.pinned }); return; }
    res.json({ ok: true, changed: r.outcome === 'changed', pinned: r.pinned, muted: store.isMuted(reader.key, ref) });
  });

  // ── Catch-up between my machines (§3.3): Bearer only, never a phone (not on the device allowlist) ──
  // POST /mobile/chief-of-staff/check-in — the owner's phone renews the operator lease (spec §4: "a message or
  // tap from an owner-admitted device"). The device allowlist admits owner phones only; the admission is
  // re-read here so a revoked or downgraded device never renews.
  router.post('/mobile/chief-of-staff/check-in', (req: Request, res: Response) => {
    const adm = mobileOwnerDeviceAdmission(deps.pairing, req);
    if (!adm || !adm.isCurrent()) { res.status(403).json({ error: 'owner-phone-required' }); return; }
    if (!deps.chiefOfStaffCheckIn) { res.status(503).json({ error: 'chief-of-staff not enabled on this agent' }); return; }
    const r = deps.chiefOfStaffCheckIn(`device:${adm.deviceId}`);
    if (!r.ok) { res.status(r.reason === 'no-signer' ? 503 : 409).json({ error: r.reason }); return; }
    res.json({ ok: true, lease: r.lease });
  });
  router.get('/mobile/conversations/read-markers', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.pairing.enabled() || !svc) { off(res); return; }
    const unread = unreadOn();
    if (!unread) { unreadOff(res); return; }
    if (principalOf(req).kind !== 'token') { res.status(403).json({ error: 'agent-token-required' }); return; }
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : null;
    const limit = Math.max(1, Math.min(CATCH_UP_PAGE, Number(req.query.limit) || CATCH_UP_PAGE));
    res.json(unread.exportPage(cursor, limit));
  });

  // ── Rename ──
  router.patch('/mobile/conversations/:key', (req: Request, res: Response) => {
    const deviceId = gate(req, res); if (!deviceId) return;
    const key = String(req.params.key);
    if (!allowed(req, res, key)) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (!validRequestId(res, body.requestId)) return;
    const title = cleanConversationTitle(body.title);
    if (!title) { res.status(400).json({ error: 'bad-title', detail: 'A title of 1-80 characters is required.' }); return; }
    const hash = hashOf('rename', key, title);
    const known = deps.service!.deps.requests.lookup(deviceId, body.requestId, hash);
    if (known.kind === 'none' && !svc!.liveConversation(key)) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    mutation(res, deviceId, body.requestId, hash, { op: 'rename', conversationKey: key, title }, () => {
      svc!.applyRename(deviceId, body.requestId as string, key, title);
      return { status: 200, body: { conversationKey: key, title: svc!.store.getConversation(key)?.title ?? title } };
    });
  });

  // ── Delete ──
  router.delete('/mobile/conversations/:key', (req: Request, res: Response) => {
    const deviceId = gate(req, res); if (!deviceId) return;
    const key = String(req.params.key);
    if (!allowed(req, res, key)) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    if (!validRequestId(res, body.requestId)) return;
    const hash = hashOf('delete', key);
    const known = svc!.deps.requests.lookup(deviceId, body.requestId, hash);
    if (known.kind === 'none' && !svc!.liveConversation(key)) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    mutation(res, deviceId, body.requestId, hash, { op: 'delete', conversationKey: key }, () => {
      svc!.applyDelete(deviceId, body.requestId as string, key);
      return { status: 200, body: { conversationKey: key, deleted: true } };
    });
  });

  // ── Send ──
  const sendApp = async (req: Request, res: Response, asReply: boolean): Promise<void> => {
    const deviceId = gate(req, res); if (!deviceId) return;
    const s = svc!;
    const requests = s.deps.requests;
    const key = String(req.params.key);
    if (!allowed(req, res, key)) return;
    const sender = devicePersonOf(req);
    const senderPerson = sender ? conversationOwnerFor(sender, deps.pairing.machineId()) : null;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!validRequestId(res, body.requestId)) return;
    const requestId = body.requestId;
    // Which message this one answers. An exact stop is only a stop: its quote is not looked at, so nothing can hold it up.
    if (!asReply && body.replyTo !== undefined) { res.status(400).json({ error: 'invalid-reply-reference' }); return; }
    const quotedId = asReply && !isExactStopMessage(text) ? replyEventId(body.replyTo) : null;
    if (asReply && !isExactStopMessage(text) && (!quotedId || req.originalUrl.includes('?'))) { res.status(400).json({ error: 'invalid-reply-reference' }); return; }
    // Media (§4.3): a body with attachments creates a `media-message`. An exact emergency stop
    // never waits on its files: it is handled as the text it is and the uploads simply expire.
    const wantsMedia = body.attachments !== undefined && !isExactStopMessage(text);
    if (wantsMedia && !deps.mediaEnabled) { res.status(400).json(mediaOffBody()); return; }
    let signedFiles: SignedAttachment[] | null = null;
    if (wantsMedia) {
      const checked = checkSignedFiles(body.attachments);
      if ('status' in checked) { res.status(checked.status).json(checked.body); return; }
      signedFiles = checked.files;
    }
    if ((text.length < 1 && !wantsMedia) || text.length > 4000) { res.status(400).json({ error: 'text must be 1-4000 characters' }); return; }
    // The idempotency hash covers the text and each file's signed fields (§4.3).
    const op = quotedId ? ['app-reply', quotedId] : ['app-send'];
    const hash = signedFiles ? hashOf(...op, key, text, ...signedFileHashParts(signedFiles)) : hashOf(...op, key, text);
    const seed = `${deviceId}\u0000${requestId}`;
    const messageId = derivedEventId('msg', seed);
    const eventId = derivedEventId('op', seed);

    // Step 2 — look up. Step 7 — a done/unknown request answers from the CURRENT delivery state.
    const prior = requests.lookup(deviceId, requestId, hash);
    if (prior.kind === 'done' || prior.kind === 'outcome-unknown') {
      featureEvidence.record('mobilePairing.native', { kind: 'held', reason: `duplicate send answered from record: ${prior.kind}`, context: { messageId, deviceId, priorKind: prior.kind } });
      const state = s.store.deliveryState(messageId);
      const recorded = prior.kind === 'done' ? prior.body : {};
      // Routed, or finished by the queue: the record was written before the outcome was known.
      const wasRouted = recorded.outcome === 'waiting' || recorded.outcome === 'forwarded' || recorded.outcome === 'unknown' || recorded.expiredForward === true;
      const definite = state === 'delivered' || state === 'refused' || state === 'intercepted';
      // Unchanged since the record was written: replay it below, words and status intact.
      const unchanged = wasRouted && state === recorded.deliveryState;
      if (!unchanged && (definite || (state === 'unknown' && wasRouted))) {
        // It has moved on from the record, so the record's words no longer hold.
        const settled = wasRouted ? { outcome: state, error: undefined, detail: undefined, expiredForward: undefined } : {};
        res.json({ ...recorded, ...settled, ok: true, conversationKey: key, eventId, messageId, deliveryState: state });
        return;
      }
    }
    if (answerLookup(res, prior)) return;

    const conv = s.liveConversation(key);
    if (!conv) { res.status(404).json({ error: 'unknown-conversation' }); return; }

    // A pruned old request must never become a NEW stop against a later session.
    // Retained results were answered above; fresh exact stops still bypass feature/rate gates.
    if (!requestIdAgeOk(requestId, now())) { res.status(400).json({ error: 'request-id-too-old' }); return; }

    // The answered message, as this person may see it now. Gone and "not yours to see" are one answer.
    const answered = (): BrowsedSource | null => {
      if (!quotedId) return null;
      const ev = messageSource(s, key, quotedId);
      return ev && deps.pairing.mayReadStored(devicePersonOf(req), key, ev) ? ev : null;
    };
    const sourceGone = (): void => { res.status(409).json({ error: 'reply-source-unavailable', detail: 'The message you’re replying to isn’t available. Your text wasn’t sent.' }); };
    let replyTo: StoredReplyReference | null = null;
    if (quotedId) {
      if (!repliesOn()) { res.status(503).json({ error: 'quoted-replies-unavailable', detail: 'Another computer of your agent needs an update before it can handle replies. Your text wasn’t sent.' }); return; }
      const source = answered();
      if (!source) { sourceGone(); return; }
      replyTo = { conversationKey: canonicalConversationKey(key), eventId: source.eventId, messageId: source.messageId };
    }

    // Step 2a — an exact emergency stop skips the feature setting and the rate limit.
    const exactStop = isExactStopMessage(text);
    if (!exactStop) {
      // Step 3 — preflight (its one effect: scanInbound may decline a leaked pending pairing).
      if (!isMobileChatEnabled(deps.config)) { res.status(503).json({ error: 'Chat from the app is turned off on this agent.' }); return; }
      if (!rateOk(deviceId)) { res.status(429).json({ error: 'too-many-requests' }); return; }
      deps.pairing.scanInbound(text);
    }
    // SEC-164 §3.5: after the device signature is checked, live keys are masked before the authority
    // tokens are removed, and their kinds join the signed redaction attestation, so the stored record
    // holds only the masked text and still verifies (the raw body is not kept when anything is removed).
    const credMasked = maskInbound(text, { enabled: appCredentialScrubOn(deps.config) });
    const credRemovedKinds = credMasked.outcome === 'masked' || credMasked.outcome === 'fallback' ? credMasked.kinds : [];
    const removed = removeAuthorityTokens(credMasked.text);
    const delivered = removed.text;

    // Media preflight (§4.3): every named upload must be this device's finished upload for this
    // conversation, with exactly the signed fields. Transcripts and filenames get the caption's
    // treatment, so a dictated code or a named invite never reaches a session or the store.
    const removedKinds = new Set<string>([...removed.kinds, ...credRemovedKinds]);
    let uploadIds: string[] = [];
    let stored: AppAttachment[] = [];
    if (signedFiles) {
      const pre = preflightMediaAttachments(s, { deviceId, conversationRef: `app:${key}`, messageId, files: signedFiles, scanInbound: (t) => deps.pairing.scanInbound(t), maskCredentials: appCredentialScrubOn(deps.config) });
      if (!pre.ok) { res.status(pre.status).json(pre.body); return; }
      uploadIds = pre.uploadIds;
      stored = pre.stored;
      for (const k of pre.removedKinds) removedKinds.add(k);
    }
    const classifiedText = [delivered, ...stored.map((a) => a.transcript ?? '')].filter(Boolean).join('\n');
    const credentialShaped = detectOutboundCredential([text, ...(signedFiles ?? []).map((a) => a.transcript ?? '')].join('\n')).detected;

    // `receivedAt` is when the device signature was accepted (the authenticator), so a request at
    // the edge of the 60 s window is judged by the same clock that admitted it.
    const t = deviceAdmittedAt(req) ?? now();
    const receivedAt = new Date(t).toISOString();
    const signed = buildSignedOrigin(req, deps.pairing, deviceId, delivered, [...removedKinds], s.deps.signer ?? null, receivedAt,
      (detail) => s.deps.reportDegradation?.('AppConversations.sign', detail), signedFiles ? stored : undefined);
    const base = {
      eventId, conversationKey: key, messageId, role: 'operator' as const, text: delivered,
      at: receivedAt, machineId: deps.machineId(), receivedAt,
      ...(signed.origin ? { origin: signed.origin } : {}), ...(signed.receipt ? { receipt: signed.receipt } : {}),
      ...(replyTo ? { replyTo } : {}),
      // People and roles §3.3: who sent it, recorded at accept time.
      ...(sender ? { senderName: sender.name, senderRole: sender.role } : {}), ...(senderPerson ? { senderPerson } : {}),
    };
    const msg: MessageEvent | MediaMessageEvent = signedFiles ? { ...base, kind: 'media-message', attachments: stored } : { ...base, kind: 'message' };
    // §4.1: the record exactly as stored and as journaled must fit, before any upload is claimed.
    if (msg.kind === 'media-message' && mediaRecordTooLarge(msg, signed.origin, deps.machineId())) {
      res.status(413).json({ error: 'message-too-large', detail: 'This message is too long to store. Shorten the text or send fewer files.' });
      return;
    }

    // Step 4 — reserve, then persist the message with its signed origin (fsync) BEFORE dispatch.
    let r: ReturnType<typeof requests.reserve>;
    try { r = requests.reserve(deviceId, requestId, hash, 0, { op: 'send', conversationKey: key, messageId }); } catch {
      featureEvidence.record('mobilePairing.native', { kind: 'error', reason: 'loss: request could not be recorded', context: { messageId, deviceId } });
      res.status(503).json(storageErrorResponse({ error: 'chat-unavailable', detail: 'The message could not be recorded, so it was not sent. Try again.' }, svc!.deps.stateDir));
      return;
    }
    if (r.kind === 'full') { res.status(429).json({ error: 'too-many-requests' }); return; }
    if (r.kind !== 'reserved') { answerLookup(res, r); return; }

    // Media (§4.3): claim every upload at once, make the bytes durable, and only then the event.
    if (msg.kind === 'media-message') {
      const refused = await claimMediaUploads(s, uploadIds, messageId, (detail) => s.deps.reportDegradation?.('AppMedia.publish', detail));
      if (refused) {
        featureEvidence.record('mobilePairing.native.media', { kind: 'error', reason: 'files could not be claimed for the message', context: { messageId, files: uploadIds.length, status: refused.status } });
        requests.release(deviceId, requestId); res.status(refused.status).json(refused.body); return;
      }
    }
    // The files took a moment: the answered message must still be there, and still this person's to see.
    if (replyTo && !answered()) {
      if (msg.kind === 'media-message') s.media.releaseClaim(uploadIds, messageId);
      requests.release(deviceId, requestId); sourceGone(); return;
    }
    // Publish and append with no await between them (media review finding 1): nothing can remove
    // a blob after it is published and before the event that references it is stored.
    try {
      if (msg.kind === 'media-message') publishMediaMessage(s, uploadIds, msg);
      else s.store.append(msg);
    } catch (err) {
      requests.release(deviceId, requestId);
      s.deps.reportDegradation?.('AppConversations.persist', err instanceof Error ? err.message : String(err));
      featureEvidence.record('mobilePairing.native', { kind: 'error', reason: 'loss: message could not be saved', context: { messageId, deviceId, files: stored.length } });
      if (stored.length > 0) featureEvidence.record('mobilePairing.native.media', { kind: 'error', reason: 'files not published: message could not be saved', context: { messageId, files: stored.length } });
      res.status(503).json(storageErrorResponse({ error: 'chat-unavailable', detail: 'The message could not be saved, so it was not sent. Try again.' }, svc!.deps.stateDir));
      return;
    }
    for (const a of stored) {
      featureEvidence.record('mobilePairing.native.media', { kind: 'fired', reason: 'file sent', context: { messageId, index: a.index, fileKind: a.kind, declaredKind: a.declaredKind, size: a.size, files: stored.length } });
    }
    const reclassified = stored.filter((a) => a.kind !== a.declaredKind).map((a) => a.index);
    const extras = {
      ...(removedKinds.size > 0 ? { redacted: true, removed: [...removedKinds] } : {}),
      ...(credentialShaped ? { credentialShaped: true } : {}),
      ...(reclassified.length > 0 ? { reclassified } : {}),
    };
    const finish = (status: number, b: Record<string, unknown>): void => {
      if (!requests.finish(deviceId, requestId, { status, body: b })) s.deps.reportDegradation?.('AppConversations.requestStore', 'could not record a finished request');
      res.status(status).json(b);
    };

    const memoryPersonId = sender && sender.role !== 'owner' ? sender.userId : null;
    // Wave 3 (D47 parity): the authenticated device's person is the owner ⇒ an Antigravity
    // session for this message may take the owner session lane. An unbound or unknown device
    // (no resolved person), a team member or an MSP user is not confirmed.
    const ownerConfirmed = !!sender && isOwnerPerson(sender);
    // A team member's stop ends their own conversation only, here or on the machine that owns it.
    const stopScope = sender?.role === 'team' ? 'conversation' : undefined;
    const router = s.poolRouter();
    const forwardOf = (urgent?: AppUrgent) => buildAppForward({ event: msg, seed, ownerName: sender?.name ?? null, memoryPersonId, ...(ownerConfirmed ? { ownerConfirmed: true as const } : {}), ...(urgent ? { urgent } : {}), ...(stopScope ? { stopScope } : {}) });
    const envelope = { via: 'mobile-device' as const, deviceId, eventId };
    const recordKey = `app:${key}`;
    /** A stop or pause goes to the conversation's current owner (app-conversations-in-the-pool §2.4). True: it ran here. */
    const urgentRoute = async (urgent: AppUrgent, outcome: string): Promise<boolean> => {
      if (!router) return true;
      if (urgent === 'stop' && s.deps.holdsLease()) {
        try { router.dropHeld(recordKey); } catch (err) { s.deps.reportDegradation?.('AppConversations.stop', err instanceof Error ? err.message : String(err)); } // @silent-fallback-ok — reported; the stop itself still goes out
      }
      const here = s.currentOwner(key);
      if (!s.deps.holdsLease()) {
        if (here) return true;
        // A stop that reaches a machine that isn't the holder runs today's local stop, which stops nothing here.
        if (urgent === 'stop') s.emergencyStop(key, stopScope);
        finish(503, { error: 'stop-not-confirmed', detail: STOP_NOT_CONFIRMED, conversationKey: key, eventId, messageId, ...extras });
        return false;
      }
      let out: Awaited<ReturnType<typeof router.route>> | null = null;
      try { out = await router.route({ sessionKey: recordKey, messageId, payload: forwardOf(urgent), senderEnvelope: envelope, appUrgent: urgent }); }
      catch (err) { s.deps.reportDegradation?.('AppConversations.forward', err instanceof Error ? err.message : String(err)); } // @silent-fallback-ok — reported; the phone hears the stop isn't confirmed
      if (out?.action === 'handled-locally') return true;
      // "Intercepted" only on the owner's acknowledgement: `onAccepted` ran before it, so the stop has taken effect.
      if (out?.action === 'forwarded') {
        s.appendDelivery(key, messageId, 'intercepted', seed);
        featureEvidence.record('mobilePairing.native', { kind: 'held', reason: `intercepted on the owner: ${urgent}`, context: { messageId, deviceId } });
        finish(200, { ok: true, outcome, forwarded: true, conversationKey: key, eventId, messageId, deliveryState: 'intercepted', ...extras });
        return false;
      }
      featureEvidence.record('mobilePairing.native', { kind: 'error', reason: `stop not confirmed: ${urgent}`, context: { messageId, deviceId, action: out?.action ?? 'threw' } });
      finish(503, { error: 'stop-not-confirmed', detail: STOP_NOT_CONFIRMED, conversationKey: key, eventId, messageId, ...extras });
      return false;
    };

    if (exactStop) {
      if (!(await urgentRoute('stop', 'sentinel-kill'))) return;
      s.noteEmergency(key);
      const stop = s.emergencyStop(key, stopScope);
      s.appendDelivery(key, messageId, 'intercepted', seed);
      featureEvidence.record('mobilePairing.native', { kind: 'held', reason: 'intercepted: exact emergency stop', context: { messageId, deviceId, stopped: typeof stop.stopped === 'number' ? stop.stopped : null } });
      finish(200, { ok: true, outcome: 'sentinel-kill', stopped: stop.stopped, conversationKey: key, eventId, messageId, deliveryState: 'intercepted', ...extras });
      return;
    }

    // Step 5 — the send goes to the serving-lease holder; a machine that isn't it keeps today's answer (§2.4).
    const alias = s.deps.registry.appAliasFor(key) ?? (() => { const m = s.deps.registry.mintAppAlias(key); return m.ok ? m.id : null; })();
    if (alias === null || !s.deps.holdsLease()) {
      featureEvidence.record('mobilePairing.native', { kind: 'error', reason: 'saved, not delivered: owner unavailable', context: { messageId, deviceId, aliasMinted: alias !== null } });
      finish(503, { error: 'owner-unavailable', detail: 'Your message is saved, but the machine that runs this conversation is not available right now. Try again shortly.', conversationKey: key, eventId, messageId, ...extras });
      return;
    }
    if (deps.sentinel && classifiedText) {
      try {
        const d = await deps.sentinel.decideInboundDisposition(classifiedText, alias, `app:${key}:${messageId}`, true,
          () => s.store.messagesBefore(msg, row => deps.pairing.mayReadStored(sender, key, row)));
        if (d.disposition === 'interrupt') s.pause(key); // the running step only; the message is delivered below
        if (d.disposition === 'kill' || d.disposition === 'pause') {
          if (!(await urgentRoute(d.disposition === 'kill' ? 'stop' : 'pause', d.disposition === 'kill' ? 'sentinel-kill' : 'sentinel-pause'))) return;
          s.noteEmergency(key);
          const out = d.disposition === 'kill' ? { outcome: 'sentinel-kill', stopped: s.emergencyStop(key, stopScope).stopped } : { outcome: 'sentinel-pause', paused: s.pause(key) };
          s.appendDelivery(key, messageId, 'intercepted', seed);
          featureEvidence.record('mobilePairing.native', { kind: 'held', reason: `intercepted: sentinel ${d.disposition}`, context: { messageId, deviceId, disposition: d.disposition } });
          finish(200, { ok: true, ...out, conversationKey: key, eventId, messageId, deliveryState: 'intercepted', ...extras });
          return;
        }
      } catch { /* @silent-fallback-ok — FAIL-OPEN: a classifier error routes the message normally, as on the Telegram path */ }
    }
    if (deps.historyAcquisition && msg.kind === 'message') {
      let answer: 'ignored'|'refused'|'handled';
      try { answer = await deps.historyAcquisition.handle(req, key, messageId, msg.text); }
      catch { answer = 'refused'; } // Sensitive commands never fall through to ordinary agent dispatch.
      if (answer !== 'ignored') {
        const state = answer === 'handled' ? 'intercepted' : 'refused';
        s.appendDelivery(key, messageId, state, seed);
        finish(answer === 'handled' ? 200 : 403, {ok:answer === 'handled', outcome:state, conversationKey:key, eventId, messageId,
          deliveryState:state, ...(answer === 'refused' ? {error:'private-owner-chat-required'} : {}), ...extras});
        return;
      }
    }
    // Routed (§2.4): a record naming another machine forwards the stored, signed event; a record mid-move
    // or a closed lease gate holds it; anything else is delivered here. Nothing in this path places.
    if (router) {
      let out: Awaited<ReturnType<typeof router.route>>;
      try {
        out = await router.route({ sessionKey: recordKey, messageId, payload: forwardOf(), senderEnvelope: envelope, ...(router.hasHeld(recordKey) ? { appBehindHeld: true } : {}) });
      } catch (err) { // @silent-fallback-ok — reported; the phone hears the outcome is unknown
        requests.markUnknown(deviceId, requestId);
        s.deps.reportDegradation?.('AppConversations.forward', err instanceof Error ? err.message : String(err));
        res.status(409).json({ error: 'outcome-unknown', eventId, messageId, detail: 'This message may or may not have reached the agent. Check the conversation.' });
        return;
      }
      if (out.action !== 'handled-locally') {
        const answered = answerRouted(s, out, { key, messageId, seed });
        featureEvidence.record('mobilePairing.native', { kind: answered.status === 200 ? 'fired' : answered.status === 202 ? 'held' : 'error', reason: `routed: ${out.action}`, context: { messageId, deviceId, action: out.action } });
        finish(answered.status, { ...answered.body, conversationKey: key, eventId, messageId, ...extras });
        return;
      }
    }
    try { if (!s.deps.registry.isAppBound(alias)) s.deps.registry.bindApp(alias); } catch (err) {
      // The message is already saved; a failed binding write must not leave the request hanging.
      requests.markUnknown(deviceId, requestId);
      s.deps.reportDegradation?.('AppConversations.bind', err instanceof Error ? err.message : String(err));
      featureEvidence.record('mobilePairing.native', { kind: 'error', reason: 'outcome unknown: binding write failed', context: { messageId, deviceId, alias } });
      res.status(409).json({ error: 'outcome-unknown', eventId, messageId, detail: 'This message is saved but may not have reached the agent. Check the conversation.' });
      return;
    }
    if (!s.deps.dispatch()) {
      // Nothing was dispatched: an honest refusal, not an unknown outcome.
      s.appendDelivery(key, messageId, 'refused', seed);
      featureEvidence.record('mobilePairing.native', { kind: 'error', reason: 'saved, not delivered: no dispatcher on this machine', context: { messageId, deviceId } });
      finish(503, { error: 'chat-unavailable', detail: 'Your message is saved, but a session can\'t start for it right now.', conversationKey: key, eventId, messageId, deliveryState: 'refused', ...extras });
      return;
    }
    // §4.5: one line per file before the caption, with a server-chosen path to a private copy.
    // §4.12: a file not on this machine is pulled first (≤ 60 s), else "[file still copying: …]"
    // and one "[file now available: …]" line follows when it lands.
    let outcome: 'delivered' | 'refused';
    let originVerdict: OriginVerdict = 'unknown';
    try {
      const credTeam = credRemovedKinds.length > 0 && (sender?.role === 'owner' || sender?.role === 'team' || !sender);
      const r = await dispatchStoredAppMessage(s, { key, alias, title: conv.title ?? 'Untitled', event: msg, ownerName: sender?.name ?? s.ownerName(), memoryPersonId, ...(ownerConfirmed ? { ownerConfirmed: true } : {}),
        ...(credRemovedKinds.length > 0 ? { sessionNote: sessionRemovedKeyNote(credTeam && !!deps.credentialNotice) } : {}) });
      // SEC-164 §4.5: the person who pasted the key gets one fixed notice in the same conversation.
      if (credTeam && deps.credentialNotice) {
        try { deps.credentialNotice({ conversationKey: key, messageId }); } catch { /* @silent-fallback-ok — the notice reports its own failures; the message is already delivered */ }
      }
      outcome = r.outcome;
      originVerdict = r.originVerdict;
    } catch (err) {
      try { s.appendDelivery(key, messageId, 'unknown', seed); } catch { /* @silent-fallback-ok — the request itself is recorded outcome-unknown below */ }
      requests.markUnknown(deviceId, requestId);
      s.deps.reportDegradation?.('AppConversations.dispatch', err instanceof Error ? err.message : String(err));
      featureEvidence.record('mobilePairing.native', { kind: 'error', reason: 'outcome unknown: dispatch threw', context: { messageId, deviceId, originVerdict, files: stored.length } });
      res.status(409).json({ error: 'outcome-unknown', eventId, messageId, detail: 'This message may or may not have reached the agent. Check the conversation.' });
      return;
    }
    s.appendDelivery(key, messageId, outcome, seed);
    featureEvidence.record('mobilePairing.native', { kind: outcome === 'delivered' && originVerdict !== 'failed' ? 'fired' : 'error', reason: originVerdict === 'failed' ? `failed verdict on a message: ${outcome}` : `message ${outcome}`, context: { messageId, deviceId, outcome, originVerdict, files: stored.length, redacted: removedKinds.size > 0, senderRole: sender?.role ?? null } });
    finish(200, { ok: true, outcome, conversationKey: key, eventId, messageId, deliveryState: outcome, ...extras });
  };
  router.post('/mobile/chat/app/:key', (req: Request, res: Response) => sendApp(req, res, false));
  // An answer to one message has its own path: a machine that does not know it says so, and the link is never lost in silence.
  router.post('/mobile/chat/app/:key/reply', (req: Request, res: Response) => sendApp(req, res, true));

  // Where a conversation runs and whether it can be brought back (app-conversations-in-the-pool §2.2). A
  // conversation whose machine is down has no session row, so the session menu can't say this.
  router.get('/mobile/conversations/:key/placement', (req: Request, res: Response) => {
    if (!readGate(req, res)) return;
    const key = String(req.params.key);
    if (!allowed(req, res, key)) return;
    if (!svc!.liveConversation(key)) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    res.json(getAppPoolMoves()?.placement(key) ?? { conversationRef: `app:${key}`, moved: false, bringBack: { can: false } });
  });

  const attachmentOpenTokens = new AppAttachmentOpenToken();
  const attachmentContext = (req: Request, key: string) => {
    if (!deps.mediaEnabled || !isMobileMediaEnabled(deps.config) || !svc?.media
      || deps.config.mobilePairing?.native?.attachmentBrowse?.enabled !== true || !svc.liveConversation(key)) return {};
    const owner = mobileOwnerDeviceAdmission(deps.pairing, req);
    if (!owner) return {};
    return { attachmentContext: attachmentOpenTokens.contextFor({
      deviceId: owner.deviceId, deviceKeyHash: owner.identity.keyHash,
      personId: owner.identity.userId, canonicalConversationKey: canonicalConversationKey(key),
    }) };
  };
  registerMobileAttachmentBrowseRoute(router, deps, attachmentOpenTokens);
  registerMobileAttachmentContentRoute(router, deps, attachmentOpenTokens);

  async function activity(req: Request, key: string, pages?: { machineId: string; working?: unknown }[]): Promise<Working> {
    try { return await readActivity(req, key, pages); }
    catch { return {}; } // @silent-fallback-ok — no activity evidence when placement is unreadable.
  }

  async function readActivity(req: Request, key: string, pages?: { machineId: string; working?: unknown }[]): Promise<Working> {
    if (req.query.before !== undefined) return {};
    const holder = deps.workingPeer?.(key);
    if (!holder) return (await deps.working?.(key)) ?? {};
    if (devicePersonOf(req)?.role === 'team') return {};
    if (pages) return workingField(pages.find(p => p.machineId === holder)?.working);
    // Only a device read may make a hop. A peer's own token read never forwards.
    if (!deps.pool || principalOf(req).kind !== 'device') return {};
    const path = `/mobile/chat/app/${encodeURIComponent(key)}/messages?limit=1`;
    const peer = peersFor(deps.pool, path).asked.find(p => p.machineId === holder);
    if (!peer) return {};
    const answer = await askPeer(deps.pool, peer, path, MAX_POOL_BROWSE_BYTES, 500,
      body => body.conversationKey === key ? workingField(body.working) : {});
    return answer.kind === 'page' && deps.workingPeer?.(key) === holder ? answer.value : {};
  }

  // ── Browse ──
  router.get('/mobile/chat/app/:key/messages', async (req: Request, res: Response) => {
    if (!readGate(req, res)) return;
    if (req.query.scope !== undefined && req.query.scope !== 'pool') { res.status(400).json({ error: 'invalid-scope' }); return; }
    const key = String(req.params.key);
    if (!allowed(req, res, key)) return;
    const reader = devicePersonOf(req);
    // A peer's rows cannot be judged here, so a team phone reads what this machine holds.
    const pool = req.query.scope === 'pool' && reader?.role !== 'team';
    const live = svc!.liveConversation(key);
    // §4.8: a pool read also covers what has not replicated here yet, so a conversation this
    // machine has never seen is read from the peers. One it knows is deleted stays a 404.
    const unseenHere = isAppConversationKey(key) && !svc!.store.getConversation(key);
    if (!live && !(pool && unseenHere)) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 100));
    const before = typeof req.query.before === 'string' ? req.query.before : null;
    const page = live ? svc!.store.browseMessages(key, before, limit) : { messages: [], nextBefore: null };
    const shown = page.messages.filter((m) => deps.pairing.mayReadStored(reader, key, m));
    const display = deps.originDisplay?.() ?? { ...DEFAULT_ORIGIN_DISPLAY };
    const originCtx = { display, selfMachineId: deps.machineId(), agentName: deps.config.projectName ?? 'agent' };
    const rows = shown.map((m) => {
      const row: Record<string, unknown> = { ...historyRow(m, (x) => svc!.verify({ ...x, conversationKey: key }), svc!, originCtx), ...replyField(req, key, m) };
      const heldFrom = reader === null || isOwnerPerson(reader) ? deps.pairing.heldFrom(key, m) : [];
      return heldFrom.length > 0 ? { ...row, heldFrom } : row;
    });
    // Unread (§3.5): a device reader's effective position, for the "Unread messages" divider.
    const unreadReader = principalOf(req).kind === 'device' ? readerOf(req) : null;
    const readUpTo = unreadReader && unreadOn() ? { readUpTo: unreadOn()!.readUpTo(unreadReader, `app:${key.toLowerCase()}`) } : {};
    // Pinned messages (conversation-pinned-messages) ride on every history answer, so a poll sees new pins.
    const pins = pinsOn() && live ? { pins: pinRowsFor(svc!.store, key, (id) => deps.pairing.mayReadMessageId(reader, key, id)) } : {};
    if (!pool) { res.json({ ...await activity(req, key), conversationKey: key, messages: rows, nextBefore: page.nextBefore, ...readUpTo, ...pins, ...attachmentContext(req, key) }); return; }
    // Pool read (§4.5/§4.8): each machine's page before the same boundary, merged by eventId
    // (this machine's row wins). A row only a peer holds is not yet replicated here, so this
    // machine cannot check it: `originVerified: "unknown"`, never the peer's verdict. Never
    // advances a sync cursor.
    const self = deps.machineId();
    const b = before ? before.split(',') : null;
    const isBefore = (at: string, eventId: string) => !b || b.length !== 2 || at < b[0]! || (at === b[0] && eventId < b[1]!);
    const q = `/mobile/chat/app/${encodeURIComponent(key)}/messages?limit=${limit}${before ? `&before=${encodeURIComponent(before)}` : ''}`;
    const peers = deps.pool
      ? await fetchPeers(deps.pool, q, MAX_POOL_BROWSE_BYTES, (body, machineId) => ({
        machineId, working: body.conversationKey === key ? body.working : undefined,
        rows: (Array.isArray(body.messages) ? body.messages.slice(0, limit) : [])
          .map((r) => sanitizePeerMessage(r, machineId, display, originCtx.agentName))
          .filter((r): r is Record<string, unknown> => r !== null && isBefore(String(r.at), String(r.eventId))),
        more: typeof body.nextBefore === 'string' && body.nextBefore.length > 0,
      }))
      : { results: [], failed: [] };
    const byId = new Map<string, Record<string, unknown>>();
    for (const r of rows) byId.set(String(r.eventId), { ...r, machine: self });
    // Only the address of a peer's answered message is taken over; its text is looked up here, for this reader.
    for (const p of peers.results) for (const r of p.rows) {
      const link = r.reply as { eventId?: unknown } | undefined;
      if (!link) continue;
      r.reply = typeof link.eventId === 'string' ? unproven(replyRow(req, key, link.eventId)) : { state: 'unavailable' };
    }
    for (const p of peers.results) for (const r of p.rows) {
      const mine = byId.get(String(r.eventId));
      if (!mine) { byId.set(String(r.eventId), r); continue; }
      // §4: on a collision this machine's row wins, except that a peer's recorded origin fills in one this machine cannot tell.
      const mineOrigin = mine.origin as { recorded?: unknown } | undefined, theirs = r.origin as { recorded?: unknown } | undefined;
      if (mineOrigin && mineOrigin.recorded !== true && theirs?.recorded === true) mine.origin = theirs;
    }
    // Not on this machine and no peer has it either: still unknown (unless a machine did not answer).
    if (!live && peers.results.length === 0 && peers.failed.length === 0) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    const desc = [...byId.values()].sort((x, y) => strCmp(String(y.at), String(x.at)) || strCmp(String(y.eventId), String(x.eventId)));
    const pageRows = desc.slice(0, limit);
    const more = desc.length > limit || page.nextBefore !== null || peers.results.some((p) => p.more);
    const oldest = pageRows[pageRows.length - 1];
    res.json({
      ...await activity(req, key, peers.results),
      conversationKey: key, messages: pageRows.reverse(),
      nextBefore: more && oldest ? `${String(oldest.at)},${String(oldest.eventId)}` : null, pool: { failed: peers.failed }, ...readUpTo, ...pins,
    });
  });

  // ── Reply notification preview (chat-media spec §4.11) ──
  // The phone's notification extension asks for the text to show; Apple only ever carries
  // "New reply". Open to the device, its notification read token, or the agent's token.
  router.get('/mobile/chat/app/:key/preview/:messageId', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!deps.pairing.enabled() || !svc) { off(res); return; }
    const p = principalOf(req);
    if (p.kind !== 'device' && p.kind !== 'device-notify' && p.kind !== 'token') { res.status(403).json({ error: 'device-required' }); return; }
    const key = String(req.params.key);
    const messageId = String(req.params.messageId);
    if (!isAppConversationKey(key) || !/^[a-z0-9._:-]{1,128}$/.test(messageId)) { res.status(400).json({ error: 'bad-request' }); return; }
    if (!deviceMayUse(deps.pairing, req, key)) { res.status(404).json({ error: 'not-found' }); return; }
    // A deleted conversation, or a reply not replicated to this machine yet: the phone keeps the generic text.
    const ev = svc.liveConversation(key) ? svc.store.getMessageEvent(key, messageId) : null;
    const m = ev as unknown as { role?: string; text?: unknown; attachments?: AppAttachment[] } | null;
    if (!m || m.role !== 'agent' || !deps.pairing.mayReadMessageId(devicePersonOf(req), key, messageId)) { res.status(404).json({ error: 'not-found' }); return; }
    const name = deps.config.projectName ?? 'agent';
    res.json({ title: name.charAt(0).toUpperCase() + name.slice(1), body: pushPreviewBody(m.attachments ?? [], typeof m.text === 'string' ? m.text : '') });
  });

  // ── Answered messages, fresh ──
  router.get('/mobile/chat/app/:key/reply-previews', (req: Request, res: Response) => {
    if (!readGate(req, res)) return;
    const key = String(req.params.key);
    if (!allowed(req, res, key)) return;
    if (!svc!.liveConversation(key)) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    const asked = (Array.isArray(req.query.eventId) ? req.query.eventId : [req.query.eventId]).map((eventId) => replyEventId({ eventId }));
    if (asked.length > 50 || asked.some((id) => !id)) { res.status(400).json({ error: 'invalid-event-id' }); return; }
    const reader = devicePersonOf(req);
    const messages = [...new Set(asked as string[])].flatMap((eventId) => {
      const ev = messageSource(svc!, key, eventId);
      if (!ev || !deps.pairing.mayReadStored(reader, key, ev)) return [];
      const field = replyField(req, key, ev);
      return field.reply ? [{ eventId, reply: field.reply }] : [];
    });
    res.json({ conversationKey: key, messages });
  });

  // ── Sync ──
  router.get('/mobile/chat/app/:key/events', async (req: Request, res: Response) => {
    if (!readGate(req, res)) return;
    const key = String(req.params.key);
    if (!allowed(req, res, key)) return;
    if (!isAppConversationKey(key) || !svc!.store.getConversation(key)) { res.status(404).json({ error: 'unknown-conversation' }); return; }
    const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 100));
    const page = svc!.store.syncEvents(key, typeof req.query.cursor === 'string' ? req.query.cursor : null, limit);
    res.json({
      ...(svc!.liveConversation(key) ? await activity(req, key) : {}),
      conversationKey: key,
      events: page.events.filter((e) => {
        // A message, and anything about one, such as its transcript or a pin (conversation-pinned-messages).
        if (e.kind === 'pin' && !pinsOn()) return false;
        const about = e.kind === 'pin' ? e.pinnedMessageId : (e as { messageId?: unknown }).messageId;
        // Text about a message that has not reached this machine waits for it.
        if (typeof about !== 'string' || (e.kind !== 'transcript' && e.kind !== 'pin' && !svc!.store.hasMessage(about))) return true;
        // A pin of a message not held in this conversation here cannot be checked, so it waits for the message.
        if (e.kind === 'pin' && !svc!.store.getMessageEvent(key, about)) return false;
        return deps.pairing.mayReadMessageId(devicePersonOf(req), key, about);
      }).map((e) => {
        const { origin: _origin, receipt: _receipt, ingestSeq: _seq, creationContext: _creationContext, replyTo: _replyTo, ...rest } = e as typeof e & { replyTo?: StoredReplyReference; origin?: DeviceSignedOrigin; receipt?: MachineReceipt; creationContext?: AppCreationContext };
        return {
          ...rest,
          ...(e.kind === 'message' || e.kind === 'media-message' ? (() => {
            const verdict = svc!.verify(e);
            const via = svc!.originApprovedVia(e, verdict);
            const client = svc!.originClient(e, verdict);
            return { originVerified: verdict, ...(via ? { originApprovedVia: via } : {}), ...(client ? { originClient: client, ...originDeviceOf(e) } : {}), ...replyField(req, key, e, verdict) };
          })() : {}),
          ...(e.kind === 'media-message' ? { attachments: attachmentRows(e.attachments, svc!) } : {}),
          // A server transcript is scrubbed on read too (a peer may have stored it unscrubbed).
          ...(e.kind === 'transcript' ? { text: transcriptForDelivery(e.text) } : {}),
        };
      }),
      cursor: page.cursor,
      ...attachmentContext(req, key),
    });
  });

  return router;
}

/**
 * The signed-origin fields of this request (§4.6) from the device record and the raw request,
 * plus this machine's receipt and (when tokens were removed) its redaction attestation. For a
 * redacted message the original signed body is NOT stored anywhere — only its hash.
 *
 * With no machine signer (no identity on this machine) the origin is still stored without a
 * receipt, so the message reads `unknown`, never `verified`; the gap is reported.
 */
export function buildSignedOrigin(
  req: Request, pairing: MobilePairingService, deviceId: string, storedText: string, removedKinds: ReadonlyArray<string>,
  signer: MachineSigner | null, receivedAt: string, report?: (detail: string) => void,
  attachments?: ReadonlyArray<AppAttachment>,
  /** Slack (§4.9): the canonical key the message is stored under, signed into a v2 receipt. */
  receiptConversationKey?: string,
): { origin?: DeviceSignedOrigin; receipt?: MachineReceipt } {
  const dev = pairing.devices.get(deviceId);
  const raw = (req as unknown as { rawBody?: Buffer }).rawBody ?? Buffer.alloc(0);
  const time = req.headers['x-instar-device-time'];
  const sig = req.headers['x-instar-device-sig'];
  // A browser's key is `browserPublicKey` (dashboard-conversations-browser-device §4.1 reader table).
  const devKey = deviceKeyOf(dev);
  if (!devKey || !dev?.host || typeof time !== 'string' || typeof sig !== 'string') return {};
  let keyHash: string;
  try { keyHash = crypto.createHash('sha256').update(Buffer.from(devKey, 'base64url')).digest('hex'); } catch { return {}; } // @silent-fallback-ok — an unreadable key stores no origin (history reads 'none')
  const bodySha256 = crypto.createHash('sha256').update(raw).digest('hex');
  const base = {
    // E2E-PAIRING: EXEMPT — no route added or changed; the stored Host is exercised end to end through the
    // production authenticator in tests/integration/mobile-multi-route.test.ts, and tests/e2e/mobile-native-conversations-alive.test.ts
    // still asserts `verified` on the paired route.
    // The Host the signature was actually verified against (another of this machine's names over
    // multi-route), so the stored record re-verifies; the paired host only when none was recorded.
    kind: 'device-signed' as const, v: 1 as const, deviceId, keyHash, publicKey: devKey, host: deviceAdmittedHost(req) ?? dev.host,
    method: req.method.toUpperCase(), pathWithQuery: req.originalUrl, timeMs: time, bodySha256, sig,
  };
  const redacted = removedKinds.length > 0;
  let origin: DeviceSignedOrigin;
  let receipt: MachineReceipt | undefined;
  try {
    origin = redacted
      ? { ...base, redaction: signer
        ? (attachments ? signRedactionV2(signer, bodySha256, storedText, [...removedKinds], attachments) : signRedaction(signer, bodySha256, storedText, [...removedKinds]))
        : { ...(attachments ? { v: 2 as const } : {}), kinds: [...removedKinds], machineId: 'unsigned' } }
      : { ...base, bodyB64: raw.toString('base64') };
    if (signer) receipt = signReceipt(signer, base, receivedAt, receiptConversationKey);
  } catch (err) {
    // @silent-fallback-ok — reported; the message is still stored and delivered, and reads `unknown`
    report?.(`this machine could not sign the receipt (${err instanceof Error ? err.message : String(err)}); the message reads "couldn't check"`);
    origin = redacted ? { ...base, redaction: { ...(attachments ? { v: 2 as const } : {}), kinds: [...removedKinds], machineId: 'unsigned' } } : { ...base, bodyB64: raw.toString('base64') };
    receipt = undefined;
  }
  if (!signer) report?.('this machine has no identity key, so app messages are stored without a machine receipt and read "couldn\'t check"');
  return { origin, ...(receipt ? { receipt } : {}) };
}

/** Owner name: `threadline.ownerName`, else "Operator" (§4.2). */
export function appOwnerName(config: InstarConfig): string {
  return cleanText(config.threadline?.ownerName) || 'Operator';
}

/**
 * The Telegram history join (§4.9), for a DEVICE reading GET /telegram/topics/:id/messages: each
 * row that carries an `eventId` is joined to the app conversation store (`telegram:<topicId>`) and
 * gets `originVerified` computed there; a row whose store event is missing reads `unknown`; a row
 * with no eventId (typed in Telegram itself) reads `none`. App-sent messages whose Telegram row
 * has rotated away are returned from the store, merged by eventId. Never throws.
 */
export function joinTelegramHistory(
  app: AppConversationService, topicId: number, rows: ReadonlyArray<Record<string, unknown>>, limit: number,
  { beforeMs = null, notBeforeMs = null }: { beforeMs?: number | null; notBeforeMs?: number | null } = {},
): Array<Record<string, unknown>> {
  const key = `telegram:${topicId}`;
  const out: Array<Record<string, unknown>> = rows.map((row) => {
    const eventId = typeof row.eventId === 'string' && row.eventId ? row.eventId : null;
    if (!eventId) return { ...row, originVerified: 'none' };
    let ev: ReturnType<AppConversationService['store']['getEvent']> = null;
    try { ev = app.store.getEvent(key, eventId); } catch { ev = null; } // @silent-fallback-ok — an unreadable store row reads "couldn't check"
    if (!ev || (ev.kind !== 'message' && ev.kind !== 'media-message')) return { ...row, originVerified: 'unknown' };
    // The app's "Delivered" mark reads this; without it an app-sent message looked unsent.
    let deliveryState: string | null = null;
    try { deliveryState = typeof ev.messageId === 'string' ? app.store.deliveryState(ev.messageId) : null; } catch { deliveryState = null; } // @silent-fallback-ok — no mark rather than a wrong one
    const delivered = deliveryState ? { deliveryState } : {};
    if (ev.kind === 'media-message') {
      // Files sent from the app (chat-media §4.9): the Telegram row holds the session's text
      // (file lines with server paths, then the caption). The device gets the STORED caption and
      // the attachments instead, so the verdict covers exactly what it shows and no path leaks.
      const verdict = app.verify(ev);
      const via = app.originApprovedVia(ev, verdict);
      const client = app.originClient(ev, verdict);
      return { ...row, ...delivered, text: ev.text, attachments: attachmentRows(ev.attachments, app), originVerified: verdict, ...(via ? { originApprovedVia: via } : {}), ...(client ? { originClient: client, ...originDeviceOf(ev) } : {}) };
    }
    // The verdict covers the STORED text; a Telegram row showing different text gets no verdict.
    if (typeof row.text === 'string' && row.text !== ev.text) return { ...row, ...delivered, originVerified: 'unknown' };
    const verdict = app.verify(ev);
    const via = app.originApprovedVia(ev, verdict);
    const client = app.originClient(ev, verdict);
    return { ...row, ...delivered, originVerified: verdict, ...(via ? { originApprovedVia: via } : {}), ...(client ? { originClient: client, ...originDeviceOf(ev) } : {}) };
  });
  const seen = new Set(out.map((r) => (typeof r.eventId === 'string' ? r.eventId : '')).filter(Boolean));
  let stored: BrowsedMessage[] = [];
  try {
    // Store-only rows have no Telegram message id and cannot qualify at a same-time boundary.
    const before = beforeMs === null ? null : { beforeTime: new Date(beforeMs).toISOString() };
    stored = app.store.browseMessages(key, before, Math.max(1, Math.min(100, limit))).messages;
  } catch { /* @silent-fallback-ok — the Telegram rows are still returned */ }
  for (const m of stored) {
    // A truncated peer still has rows below this time. Adding an older local
    // row would move the caller's next cursor past those unserved peer rows.
    if (notBeforeMs !== null && Date.parse(m.at) < notBeforeMs) continue;
    // A message refused before it reached the agent, or still in flight, is not Telegram history.
    if (seen.has(m.eventId) || m.role !== 'operator' || (m.deliveryState !== 'delivered' && m.deliveryState !== 'intercepted' && m.deliveryState !== 'unknown')) continue;
    out.push({ deliveryState: m.deliveryState,
      messageId: null, topicId, text: m.text, fromUser: m.role === 'operator', timestamp: m.at, sessionName: null,
      via: 'mobile-device', eventId: m.eventId, fromStore: true,
      ...(m.attachments ? { attachments: attachmentRows(m.attachments, app) } : {}),
      ...(() => {
        const rec = { ...m, conversationKey: key };
        const verdict = app.verify(rec);
        const via = app.originApprovedVia(rec, verdict);
        const client = app.originClient(rec, verdict);
        return { originVerified: verdict, ...(via ? { originApprovedVia: via } : {}), ...(client ? { originClient: client, ...originDeviceOf(rec) } : {}) };
      })(),
    });
  }
  return out.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp))).slice(-limit);
}

/**
 * Telegram media for a DEVICE's history read (media spec §4.9): a row whose Telegram message id
 * has a `platform-media` event gets that event's `attachments` (the app history row shape), and
 * EVERY row's text has its server paths replaced (`[photo]`, `[file: <name>]`, `[voice note]`), so
 * a device never sees a server path, with or without a recorded event. Never throws.
 *
 * Photos or files sent together become ONE row: number, time and reply of the first, all attachments in
 * order, every caption on its own line, and `joinedMessageIds` with the numbers of the others. When joining would leave
 * fewer than `minRows` rows, the oldest albums stay apart: a page that looks short reads as the start of the chat.
 */
export function withTelegramMediaForDevice(
  app: AppConversationService | null, topicId: number, rows: ReadonlyArray<Record<string, unknown>>, minRows = 0,
): Array<Record<string, unknown>> {
  const key = `telegram:${topicId}`;
  const out = rows.map((row) => {
    let attachments: AppAttachment[] | null = null;
    const pmid = typeof row.messageId === 'number' || (typeof row.messageId === 'string' && row.messageId) ? String(row.messageId) : null;
    if (app && pmid && row.fromUser === true && !row.fromStore) {
      try { attachments = app.store.getPlatformMedia(key, pmid)?.attachments ?? null; } catch { attachments = null; } // @silent-fallback-ok — the row is still returned, path-free, without attachments
    }
    const shown = typeof row.text === 'string' ? deviceTextForRow(row.text, attachments) : row.text;
    const files = attachments && app ? attachmentRows(attachments, app) : null;
    // A photo or file that can be opened here needs no word for it; a voice note, or one whose copy is not here, keeps it.
    const held = !!files?.length && files.every((a) => a.bytes === 'verified' && (a.declaredKind === 'photo' || a.declaredKind === 'file'));
    const text = held && typeof shown === 'string' ? captionOf(shown) : shown;
    return { ...row, text, ...(files ? { attachments: files } : {}) } as Record<string, unknown>;
  });
  const folded = new Set<number>();
  for (const album of photoAlbums(rows).reverse()) {
    if (rows.length - folded.size - (album.length - 1) < minRows) break;
    const files = album.flatMap((i) => (out[i]!.attachments as Array<Record<string, unknown>> | undefined) ?? []);
    // Each row above already lost the word for a file that can be opened here, and kept it otherwise.
    const text = album.map((i) => String(out[i]!.text)).filter(Boolean).join('\n');
    out[album[0]!] = {
      ...out[album[0]!], text, joinedMessageIds: album.slice(1).map((i) => rows[i]!.messageId),
      ...(files.length ? { attachments: files.map((a, index) => ({ ...a, index })) } : {}),
    };
    for (const i of album.slice(1)) folded.add(i);
  }
  return out.filter((_row, i) => !folded.has(i));
}


/** SEC-164: `security.credentialScrub.enabled`, read live from the settings file; unreadable is off. */
const appCredentialScrubReaders = new Map<string, () => boolean>();
function appCredentialScrubOn(config: { projectDir?: string } | null | undefined): boolean {
  const dir = config?.projectDir;
  if (!dir) return false;
  let reader = appCredentialScrubReaders.get(dir);
  if (!reader) { reader = credentialScrubEnabledReader(dir); appCredentialScrubReaders.set(dir, reader); }
  try { return reader(); } catch { return false; } // @silent-fallback-ok — an unreadable switch is off, as before
}
