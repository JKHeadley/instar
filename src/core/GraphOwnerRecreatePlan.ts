/**
 * graph-owner-groups-recreate §2.1: the read-only plan.
 *
 * Reads the owner's recorded conversation-group decisions from an old graph source folder, from ONE captured
 * snapshot, and turns them into a plan of entries the owner will sign. Nothing on disk changes. A source the
 * builder does not fully understand is refused, never guessed: replaying a decision the tool misreads could
 * misplace the owner's conversations.
 *
 * Accepted shape, per group (checked from the real source on 2026-11-29: 84 owner events, 21 groups):
 *   create-effort (empty projectScope) · set-effort-title header op (its title sealed in a bundle) ·
 *   set-primary-placement of ONE conversation, relation 'coordinates', no earlier placement ·
 *   set-front-door naming exactly that placement.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { canonicalHash } from './GraphWitnessTypes.js';
import { openGraphBundle } from './GraphWitnessCrypto.js';
import { titleCommitment, canonicalTitle } from './EffortHeaderStore.js';

export interface RecreateConversation { platform: 'telegram'; chatId: string; topicId: number; name: string }
export interface RecreateEntry { oldGroupId: string; title: string; conversation: RecreateConversation }
export interface RecreatePlan { entries: RecreateEntry[]; planHash: string; sourceHash: string }

/** The app shows at most 40 summary lines of at most 400 characters each (InstarApp/TrustApprovalData.swift:57-63). */
export const PREVIEW_MAX_LINES = 40;
export const PREVIEW_MAX_LINE_CHARS = 400;
/** Lines 1 and 2 of the preview are fixed text (§2.3); each group adds one line. */
const PREVIEW_FIXED_LINES = 2;

export class RecreatePlanRefusal extends Error {
  constructor(readonly code: 'graph-owner-recreate-plan-shape' | 'graph-owner-recreate-preview-too-large'
    | 'graph-owner-recreate-name-unavailable' | 'graph-owner-recreate-text-unsafe' | 'graph-owner-recreate-title-unverified',
    readonly detail: string) { super(code); }
}

/** One owner event, as captured. Only the plaintext core and packet binding are read; bodies stay sealed except titles. */
interface CapturedEvent { file: string; coreType: string; core: Record<string, unknown>; packet: { agentId: string; eventId: string }; bundle: unknown | null }

/**
 * Printable-text rule for anything shown in the line Face ID covers (§2.3, mirroring parseTrustChange's rule at
 * routes.ts:1294): no control characters, no '<' or '>', no line or paragraph separators, no bidirectional overrides or isolates.
 */
export function isSafePreviewText(value: string): boolean {
  // eslint-disable-next-line no-control-regex
  return value.length > 0 && !/[\u0000-\u001f\u007f-\u009f<>\u2028\u2029\u202a-\u202e\u2066-\u2069]/.test(value);
}

/**
 * Capture every owner event under `sourceDir` in ONE read: each `<hash>.source.json` and its `<hash>.bundle.json`.
 * The entries and `sourceHash` are both derived from this same in-memory snapshot (§2.1, verification round 7), so
 * they can never disagree. Non-owner events are skipped here; they are not the owner's decisions.
 */
export function captureOwnerEvents(sourceDir: string, ownerPrincipal: string): { events: CapturedEvent[]; sourceHash: string } {
  const names = fs.readdirSync(sourceDir).filter(name => /^[0-9a-f]{64}\.source\.json$/.test(name)).sort();
  const events: CapturedEvent[] = [];
  for (const name of names) {
    const raw = JSON.parse(fs.readFileSync(path.join(sourceDir, name), 'utf8')) as { core?: Record<string, unknown>; coreType?: string; packet?: { agentId?: unknown; eventId?: unknown } };
    const core = raw.core;
    if (!core || core.principal !== ownerPrincipal) continue;
    const packet = raw.packet;
    if (!packet || typeof packet.agentId !== 'string' || typeof packet.eventId !== 'string') {
      throw new RecreatePlanRefusal('graph-owner-recreate-plan-shape', `owner event ${name} has no packet binding`);
    }
    const bundleFile = path.join(sourceDir, name.replace(/\.source\.json$/, '.bundle.json'));
    const bundle = fs.existsSync(bundleFile) ? JSON.parse(fs.readFileSync(bundleFile, 'utf8')) : null;
    events.push({ file: name, coreType: String(raw.coreType ?? ''), core, packet: { agentId: packet.agentId, eventId: packet.eventId }, bundle });
  }
  const sourceHash = canonicalHash(events.map(e => ({ file: e.file, coreType: e.coreType, core: e.core, eventId: e.packet.eventId })));
  return { events, sourceHash };
}

/**
 * §2.5 step 6.1, on the M5 with its server stopped and BEFORE its folders move: recompute the source hash from a
 * fresh capture and compare it with the signed manifest's. A mismatch means an owner decision landed after the
 * preview; the caller undoes the journaled steps and builds a fresh preview, so that decision is never lost.
 */
export function recheckSourceHash(sourceDir: string, ownerPrincipal: string, signedSourceHash: string): { ok: true } | { ok: false; reason: 'graph-owner-recreate-source-changed' } {
  return captureOwnerEvents(sourceDir, ownerPrincipal).sourceHash === signedSourceHash ? { ok: true } : { ok: false, reason: 'graph-owner-recreate-source-changed' };
}

function shape(detail: string): never { throw new RecreatePlanRefusal('graph-owner-recreate-plan-shape', detail); }
const id = (ref: unknown): string | null => (ref && typeof ref === 'object' && typeof (ref as { id?: unknown }).id === 'string') ? (ref as { id: string }).id : null;

export interface BuildRecreatePlanOptions {
  /** The owner principal whose events are re-created: `owner:<agentId>`. */
  ownerPrincipal: string;
  sourceDir: string;
  machineId: string;
  sealingPrivateKey: crypto.KeyLike;
  /** The Telegram topic's own name, from the topic registry at plan time. Null refuses the plan. */
  conversationName(chatId: string, topicId: number): string | null;
}

/** Build the plan from one captured snapshot. Throws RecreatePlanRefusal on anything outside the accepted shape. */
export function buildRecreatePlan(options: BuildRecreatePlanOptions): RecreatePlan {
  const { events, sourceHash } = captureOwnerEvents(options.sourceDir, options.ownerPrincipal);
  const creates = new Map<string, CapturedEvent>();
  const titles = new Map<string, CapturedEvent>();
  const placements = new Map<string, CapturedEvent>();
  const fronts = new Map<string, CapturedEvent>();
  for (const e of events) {
    const op = e.core.op ?? e.core.kind;
    if (op === 'create-effort') {
      const groupId = id(e.core.subject);
      if (!groupId || creates.has(groupId)) shape('create-effort without a unique group id');
      if (!Array.isArray(e.core.projectScope) || e.core.projectScope.length !== 0) shape(`group ${groupId}: projectScope is not empty`);
      creates.set(groupId, e);
    } else if (op === 'set-effort-title') {
      const headerId = typeof e.core.headerId === 'string' ? e.core.headerId : shape('title without a headerId');
      if (titles.has(headerId)) shape(`header ${headerId}: more than one title`);
      titles.set(headerId, e);
    } else if (op === 'set-primary-placement') {
      const groupId = e.core.parent && (e.core.parent as { kind?: unknown }).kind === 'effort' ? id(e.core.parent) : null;
      if (!groupId) shape('placement whose parent is not a group');
      if (placements.has(groupId)) shape(`group ${groupId}: more than one placement`);
      if (e.core.relation !== 'coordinates') shape(`group ${groupId}: relation is not coordinates`);
      if (!Array.isArray(e.core.replacesPlacementEventIds) || e.core.replacesPlacementEventIds.length !== 0) shape(`group ${groupId}: placement replaces an earlier one`);
      const subject = e.core.subject as { kind?: unknown; platform?: unknown; chatId?: unknown; topicId?: unknown } | undefined;
      if (!subject || subject.kind !== 'conversation' || subject.platform !== 'telegram' || typeof subject.chatId !== 'string' || !Number.isSafeInteger(subject.topicId)) {
        shape(`group ${groupId}: placed subject is not one Telegram conversation`);
      }
      placements.set(groupId, e);
    } else if (op === 'set-front-door') {
      const groupId = id(e.core.subject);
      if (!groupId || fronts.has(groupId)) shape('main-conversation step without a unique group');
      fronts.set(groupId, e);
    } else {
      shape(`unsupported owner event kind ${String(op)}`);
    }
  }
  const entries: RecreateEntry[] = [];
  for (const [groupId, create] of [...creates].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const headerId = typeof create.core.headerId === 'string' ? create.core.headerId : shape(`group ${groupId}: create has no headerId`);
    const title = titles.get(headerId) ?? shape(`group ${groupId}: no title`);
    const placement = placements.get(groupId) ?? shape(`group ${groupId}: no placement`);
    const front = fronts.get(groupId) ?? shape(`group ${groupId}: no main conversation`);
    const observed = front.core.observedPlacementEventIds;
    if (!Array.isArray(observed) || observed.length !== 1 || observed[0] !== placement.core.eventId) shape(`group ${groupId}: main conversation does not name its own placement`);
    if (!Array.isArray(front.core.replacesFrontDoorEventIds) || front.core.replacesFrontDoorEventIds.length !== 0) shape(`group ${groupId}: main conversation replaces an earlier one`);
    const subject = placement.core.subject as { chatId: string; topicId: number };
    const frontDoor = front.core.frontDoor as { chatId?: unknown; topicId?: unknown } | undefined;
    if (!frontDoor || frontDoor.chatId !== subject.chatId || frontDoor.topicId !== subject.topicId) shape(`group ${groupId}: main conversation is not the placed one`);
    entries.push({ oldGroupId: groupId, title: openTitle(title, options), conversation: { platform: 'telegram', chatId: subject.chatId, topicId: subject.topicId, name: conversationName(subject, options) } });
  }
  const used = new Set([...creates.values(), ...titles.values(), ...placements.values(), ...fronts.values()]);
  if (used.size !== events.length) shape('owner events that belong to no complete group');
  checkPreview(entries);
  return { entries, planHash: canonicalHash(entries), sourceHash };
}

function openTitle(event: CapturedEvent, options: BuildRecreatePlanOptions): string {
  if (!event.bundle) throw new RecreatePlanRefusal('graph-owner-recreate-title-unverified', `title ${event.file} has no bundle`);
  let body: { title?: unknown; salt?: unknown };
  try {
    const bytes = openGraphBundle(event.bundle as Parameters<typeof openGraphBundle>[0], options.machineId, options.sealingPrivateKey, event.packet);
    try { body = JSON.parse(bytes.toString('utf8')); } finally { bytes.fill(0); }
  } catch {
    // A title that cannot be opened on this machine is never guessed.
    throw new RecreatePlanRefusal('graph-owner-recreate-title-unverified', `title ${event.file} cannot be opened here`);
  }
  if (typeof body.title !== 'string' || typeof body.salt !== 'string') throw new RecreatePlanRefusal('graph-owner-recreate-title-unverified', `title ${event.file} body malformed`);
  const title = canonicalTitle(body.title);
  // The decrypted title must match the commitment the owner's event carries.
  if (titleCommitment(title, body.salt) !== event.core.titleCommitment) throw new RecreatePlanRefusal('graph-owner-recreate-title-unverified', `title ${event.file} does not match its commitment`);
  if (!isSafePreviewText(title)) throw new RecreatePlanRefusal('graph-owner-recreate-text-unsafe', `title ${event.file} has characters the preview cannot show safely`);
  return title;
}

function conversationName(subject: { chatId: string; topicId: number }, options: BuildRecreatePlanOptions): string {
  const name = options.conversationName(subject.chatId, subject.topicId);
  if (!name) throw new RecreatePlanRefusal('graph-owner-recreate-name-unavailable', `topic ${subject.topicId} has no readable name`);
  if (!isSafePreviewText(name)) throw new RecreatePlanRefusal('graph-owner-recreate-text-unsafe', `topic ${subject.topicId} name has characters the preview cannot show safely`);
  return name;
}

/** The exact per-group preview line (§2.3); the size checks apply to this text. */
export function previewLine(entry: RecreateEntry): string {
  return `${entry.title} — ${entry.conversation.name} (Telegram chat ${entry.conversation.chatId}, topic ${entry.conversation.topicId})`;
}

/** Refuse a plan the owner could not see in full, or whose lines could be mistaken for one another. Never split or truncate. */
export function checkPreview(entries: RecreateEntry[]): void {
  if (entries.length + PREVIEW_FIXED_LINES > PREVIEW_MAX_LINES) {
    throw new RecreatePlanRefusal('graph-owner-recreate-preview-too-large', `${entries.length} groups need more than ${PREVIEW_MAX_LINES} lines`);
  }
  const seen = new Map<string, string>();
  for (const entry of entries) {
    const line = previewLine(entry);
    if (line.length > PREVIEW_MAX_LINE_CHARS) throw new RecreatePlanRefusal('graph-owner-recreate-preview-too-large', `group ${entry.oldGroupId}: line longer than ${PREVIEW_MAX_LINE_CHARS} characters`);
    const target = `${entry.conversation.chatId}:${entry.conversation.topicId}`;
    const prior = seen.get(line);
    if (prior !== undefined && prior !== target) throw new RecreatePlanRefusal('graph-owner-recreate-plan-shape', `two groups would read identically: ${entry.oldGroupId}`);
    seen.set(line, target);
  }
}
