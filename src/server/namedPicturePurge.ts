import { randomUUID } from 'node:crypto';
import type { AppConversationService } from '../core/AppConversationService.js';
import { PLATFORM_CONVERSATION_KEY_RE } from '../core/AppConversationStore.js';
import { canonicalConversationKey, isAppConversationKey, parseAppCanonicalKey } from '../core/appConversationText.js';
import { canonicalJson, sha256Hex, type CardDecision, type CardFold } from '../core/WorkCardStore.js';
import type { WorkBoardService, WorkPrincipal } from '../core/WorkBoardService.js';
import { requestIdAgeOk } from '../core/MobileChatRequests.js';

const kind = 'remove-named-pictures';
const options = ['Delete them', 'Keep them'];
const refuse = (status: number, error: string) => ({ status, body: { error } });

/** Resolve the whole list again at a Delete tap. New unrelated arrivals never enlarge the selection. */
function selection(app: AppConversationService, key: string, ids: unknown, expiresAt: string, backup: unknown, later: unknown, machines: unknown, laptop: unknown) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 32 || new Set(ids).size !== ids.length
    || !ids.every(id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id))) return null;
  const lines: string[] = [];
  const sources: string[] = [];
  const dates = new Set<string>();
  const hashes: string[] = [];
  const attachmentIds: string[] = [...ids].sort();
  for (const id of attachmentIds) {
    const ref = app.store.mediaRef(id);
    if (!ref || ref.purged || ref.canonicalKey !== canonicalConversationKey(key)) return null;
    const event = app.store.getMessageEvent(key, ref.messageId) ?? app.store.getEvent(key, ref.messageId);
    if (!event || (event.kind !== 'media-message' && event.kind !== 'platform-media')) return null;
    const file = event.attachments[ref.idx];
    if (!file || file.kind !== 'photo' || file.attachmentId !== id || file.sha256 !== ref.sha256) return null;
    hashes.push(file.sha256);
    const message = event.kind === 'platform-media' ? event.platformMessageId : event.messageId;
    if (!/^[A-Za-z0-9._:-]{1,128}$/.test(message) || !Number.isFinite(Date.parse(event.at))) return null;
    sources.push(message);
    dates.add(new Date(event.at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Los_Angeles' }));
    lines.push(`${new Date(event.at).toISOString()} · Message ${message} · Picture ${ref.idx + 1}`);
  }
  if (!Array.isArray(machines) || !machines.every(m => typeof m === 'string')) return null;
  const places: string[] = [...machines].sort();
  let sync: { machine: string; agent: string; checkFrom: string | null; action: string } | null = null;
  if (laptop != null) {
    if (typeof laptop !== 'object' || Object.keys(laptop).some(k => !['machine', 'agent', 'checkFrom'].includes(k))) return null;
    const { machine, agent, checkFrom } = laptop as Record<string, unknown>;
    if (typeof machine !== 'string' || !places.includes(machine) || machine === app.deps.machineId()
      || typeof agent !== 'string' || !/^[\p{L}][\p{L} -]{0,39}$/u.test(agent)) return null;
    if (checkFrom != null && (typeof checkFrom !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(checkFrom)
      || !Number.isFinite(Date.parse(checkFrom)) || new Date(checkFrom).toISOString().slice(0, 10) !== checkFrom)) return null;
    sync = { machine, agent, checkFrom: typeof checkFrom === 'string' ? checkFrom : null, action: 'remove-stored-session-and-restored-attachments-on-sync' };
  }
  const holders = app.replicator.pictureHolders(hashes, places, sync?.machine ?? null);
  if (!holders) return null;
  const archives = backup == null ? [] : archiveScopes(backup);
  if (!archives || typeof later !== 'boolean') return null;
  const drive = archives.find(a => a.kind === 'external-drive');
  const online = archives.find(a => a.kind === 'online');
  if (later && !drive) return null;
  const count = (n: number) => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
  const photos = lines.length === 1 ? 'One photo' : `${count(lines.length)} photos`;
  const copies = holders.length === 1 ? 'one of our computers' : `${count(holders.length)} of our computers`;
  const title = `${photos[0].toUpperCase()}${photos.slice(1)}${dates.size === 1 ? ' from ' + [...dates][0] : ''}, on ${copies}`;
  const need = [
    `Paired computers, including those that reconnect later — ${places.join(', ')}.`,
    ...(sync ? [`When your laptop syncs, ${sync.agent} will also remove its stored copies of ${lines.length === 1 ? 'this photo' : 'these ' + photos}, including temporary session copies, if present.`] : []),
    'This includes later restores of the same attachments. Separate uploads stay.',
    ...(drive ? [`${drive.count} backup ${drive.count === 1 ? 'archive' : 'archives'} on our external drive. ${drive.custodian} will remove only these photos, keeping other files.`] : []),
    ...(online ? [`We'll ask ${online.custodian} to remove the photos from the ${online.count} listed online ${online.count === 1 ? 'backup' : 'backups'}, including hidden versions.`] : []),
    ...(later ? ['Also remove exact copies made from these messages before you approve, if we find them later in the same stores. Only the listed external-drive archives qualify.'] : []),
    ...(!archives.length ? ['Backups stay.'] : []),
    ...(sync?.checkFrom ? [`From ${new Date(sync.checkFrom).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}, we may check on your laptop that they're gone.`] : []),
    "Can't be undone. Your messages stay.",
    'Text, other pictures and Telegram stay too.',
  ].join('\n');
  const text = [title, ...lines, need, `This choice expires on ${expiresAt}.`].join('\n');
  return { title, need, question: { text, options }, attachmentIds, hashes, sources, holders, places, sync, archives };
}

// Identifiers are content digests, never paths or instructions. The archive custodian must
// independently match the list before acting. The live-media service cannot edit archives.
function archiveScopes(scopes: unknown) {
  if (!Array.isArray(scopes) || scopes.length > 2) return null;
  const result: Array<{ kind: string; custodian: string; action: string; count: number; digest: string; inventory: unknown[] }> = [];
  for (const scope of scopes) {
    if (!scope || Object.keys(scope).sort().join(',') !== 'custodian,digest,inventory,kind') return null;
    const { kind, digest, inventory, custodian } = scope;
    if (typeof custodian !== 'string' || !/^[\p{L}][\p{L} -]{0,39}$/u.test(custodian)) return null;
    if ((kind !== 'external-drive' && kind !== 'online') || result.some(a => a.kind === kind)
      || !Array.isArray(inventory) || !inventory.length || inventory.length > 32) return null;
    const seen = new Set<string>();
    for (const item of inventory) {
      // Only immutable object and version identifiers. The private inventory includes hidden versions.
      if (!item || Object.keys(item).sort().join(',') !== 'archive,state,versions' || item.state !== 'confirmed'
        || typeof item.archive !== 'string' || !/^[a-f0-9]{64}$/.test(item.archive) || seen.has(item.archive)
        || !Array.isArray(item.versions) || !item.versions.length || new Set(item.versions).size !== item.versions.length
        || !item.versions.every((v: unknown) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v))) return null;
      seen.add(item.archive);
    }
    if (sha256Hex(canonicalJson(inventory)) !== digest) return null;
    result.push({ kind, custodian, action: kind === 'online' ? 'request-online-custodian' : 'separate-drive-custodian',
      count: inventory.length, digest, inventory });
  }
  return result;
}

// The existing phone signs questionId even for an answer without a materialHash.
function questionId(cardId: string, decision: CardDecision, question: unknown) {
  return `wc:${cardId}:q:${sha256Hex(canonicalJson({ decision, question }))}`;
}

export function requestPictures(board: WorkBoardService, app: AppConversationService, body: Record<string, unknown>) {
  if (Object.keys(body).some(k => !['conversationKeys', 'attachmentIds', 'expiresAt', 'backupScopes', 'laterDriveCopies', 'machines', 'laptop'].includes(k))) return refuse(400, 'invalid-picture-request');
  const keys = body.conversationKeys;
  const key = Array.isArray(keys) && keys.length === 1 && typeof keys[0] === 'string' ? parseAppCanonicalKey(keys[0]) ?? keys[0] : '';
  const now = Date.now();
  const expiry = typeof body.expiresAt === 'string' ? Date.parse(body.expiresAt) : NaN;
  if (!board.ownerKey() || (!isAppConversationKey(key) && !PLATFORM_CONVERSATION_KEY_RE.test(key))
    || !(expiry > now && expiry <= now + 86_400_000)) return refuse(400, 'invalid-picture-request');
  const expiresAt = new Date(expiry).toISOString();
  const selected = selection(app, key, body.attachmentIds, expiresAt, body.backupScopes, body.laterDriveCopies ?? false, body.machines, body.laptop);
  if (!selected) return refuse(409, 'pictures-unavailable');
  const { title, need, question, attachmentIds, hashes, sources, holders, places, sync, archives } = selected;
  const params = { attachmentIds, hashes, sources, holders, places, sync, archives, laterDriveCopies: body.laterDriveCopies ?? false, requestId: `${now}-${randomUUID()}`, machine: app.deps.machineId() };
  const decision: CardDecision = { kind, level: 3, expiresAt, action: { version: 1, target: key, params } };
  if (question.text.length > 8000 || canonicalJson(params).length > 16_000) return refuse(413, 'inventory-too-large');
  const writer = { kind: 'agent', server: true } as const;
  const card = board.createCard(writer, {
    title, need, carrier: 'owner', outward: false, doneWhen: [{ id: 'choice', text: 'You chose whether to keep the pictures.' }],
    recommendation: 'Check the dates and messages before choosing.', whyYou: 'Only you can delete these pictures with Face ID.',
  });
  if (!card.ok) return refuse(card.status, card.error);
  const { cardId } = card;
  const result = board.setWaitingOn(writer, cardId, { principal: 'owner', question },
    { decision, recordKey: questionId(cardId, decision, question) });
  if (!result.ok) return refuse(result.status, result.error);
  return { status: 201, body: { cardId, expiresAt, link: `/messages/link?platform=card&cardId=${cardId}` } };
}

/** Only the live permissions callback supplies evidence. Never execute an answer read from history. */
export function preparePictureTap(card: CardFold, input: Record<string, unknown>, who: WorkPrincipal,
  app?: AppConversationService | null, evidence?: { deviceId: string; message: string; signature: string }) {
  const q = card.openQuestion;
  const d = q?.decision;
  if (!q || !d || d.kind !== kind) return null;
  if (!app || !evidence || who.kind !== 'person' || !who.isOwner || who.proof !== 'presence') return refuse(403, 'owner-presence-required');
  const { target, params } = d.action;
  const { requestId, machine } = params;
  const now = Date.now();
  if (machine !== app.deps.machineId() || typeof requestId !== 'string' || !requestIdAgeOk(requestId, now)
    || !(Date.parse(d.expiresAt) > now) || d.action.version !== 1 || d.level !== 3
    || input.action !== 'answer' || input.questionId !== q.id || !options.some(o => o === input.answer)
    || q.id !== questionId(card.cardId, d, { text: q.text, options: q.options })
    || card.holds.length || card.archives.length || card.done) return refuse(409, 'stale-picture-request');
  const deleting = input.answer === options[0];
  if (canonicalJson(q.options) !== canonicalJson(options)) return refuse(409, 'pictures-changed');
  // Keep grants no removal authority, even when a peer inventory has aged out.
  const sets: Record<string, string[]> = {};
  if (deleting) {
    if (!Array.isArray(params.archives)) return refuse(409, 'scope-missing');
    const scopes = params.archives.map(({ kind, custodian, digest, inventory }) => ({ kind, custodian, digest, inventory }));
    const laptop = params.sync as { machine: string; agent: string; checkFrom: string | null } | null;
    const selected = selection(app, target, params.attachmentIds, d.expiresAt, scopes, params.laterDriveCopies, params.places,
      laptop && { machine: laptop.machine, agent: laptop.agent, checkFrom: laptop.checkFrom });
    if (!selected || canonicalJson(selected.sync) !== canonicalJson(params.sync)
      || canonicalJson(selected.sources) !== canonicalJson(params.sources)
      || selected.question.text !== q.text || card.title !== selected.title || card.need !== selected.need
      || canonicalJson(selected.holders) !== canonicalJson(params.holders)
      || canonicalJson(selected.archives) !== canonicalJson(params.archives)
      || canonicalJson(selected.hashes) !== canonicalJson(params.hashes)) return refuse(409, 'pictures-changed');
    sets[canonicalConversationKey(target)] = selected.attachmentIds;
  }
  // Both answers and every owner phone contend for the same durable one-use key.
  // An empty purge recovers Keep without ever appending a removal event.
  const journalKey = `decision-${card.cardId}`;
  const requests = app.deps.requests;
  return {
    commit: () => {
      if (!(Date.parse(d.expiresAt) > Date.now())) return 'expired';
      const receipt = canonicalJson({ decision: d, disclosure: q.text, options: q.options, cardId: card.cardId, questionId: q.id, tap: input, evidence, approvedAt: new Date().toISOString() });
      const r = requests.reserve(journalKey, requestId, sha256Hex(receipt), 0,
        { op: 'purge', conversationKey: '', sets: JSON.stringify(sets), pictureReceipt: receipt });
      if (r.kind !== 'reserved') return 'picture-choice-used';
      const body = deleting ? app.applyPurge(journalKey, requestId, sets) : { ok: true, purged: 0 };
      requests.finish(journalKey, requestId, { status: 200, body });
      return null;
    },
  };
}
