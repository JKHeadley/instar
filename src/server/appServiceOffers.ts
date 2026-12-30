// The first list of recommended services uses an existing private owner chat.
// E2E-PAIRING: tests/e2e/mobile-telegram-free-alive.test.ts
import type { Request } from 'express';
import type { AppConversationService } from '../core/AppConversationService.js';
import type { ReadMark, ReadMarkResult } from '../core/ConversationUnreadService.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import { deviceKeyHashOf } from '../core/AppRecordSignatures.js';
import { derivedEventId, isAppConversationKey } from '../core/appConversationText.js';
import { deviceKeyOf, isBrowserDevice } from '../core/MobileDeviceKeys.js';
import { mobileOwnerDeviceAdmission, revalidateQueuedOwnerAdmissionSnapshot } from './mobileOwnerDeviceAdmission.js';
import { confirmAppReply, isMigrationComplete, readDeliveredFirstResult } from '../recommended/offerPrerequisites.js';

const reported = new Set<string>();
function hold(reason: string): null {
  if (!reported.has(reason)) {
    reported.add(reason);
    console.warn('[recommended-services] The first app list is waiting. ' + reason);
  }
  return null;
}

function privateChat(app: AppConversationService, pairing: MobilePairingService, key: string, userId: string | null) {
  const why = notPrivate(app, pairing, key, userId);
  return why === null || hold(why);
}

/** Why this chat may not carry a message meant for the owner alone; null when it may. */
function notPrivate(app: AppConversationService, pairing: MobilePairingService, key: string, userId: string | null): string | null {
  const c = app.liveConversation(key);
  if (!c?.createdAt || c.ownerPerson) return 'The conversation is unavailable or belongs to someone else.';
  const team = pairing.teamLog();
  if (!team || team.healthState() === 'unreadable' || team.gaps().length || team.ownerOf(key)
      || team.isConfined(key) !== false || (pairing.teamOn() && pairing.teamRefusal() !== null)) {
    return 'The private audience cannot be verified.';
  }
  if ([...team.state().grants.values()].some(g => g.has(key)) ||
      Object.values(pairing.grants.all()).some(g => g.ownerConversations)) return 'The conversation is shared.';
  let native = false;
  for (const device of pairing.devices.list()) {
    if (device.status !== 'active' || device.scope || (device.role ?? 'owner') !== 'owner') continue;
    const publicKey = deviceKeyOf(device);
    if (!publicKey || (device.userId ?? null) !== userId) return 'The owner is ambiguous.';
    const identity = { userId, role: 'owner' as const, keyHash: deviceKeyHashOf(publicKey) };
    if (!revalidateQueuedOwnerAdmissionSnapshot(pairing, { deviceId: device.id, identity }).ok) {
      return 'An owner device cannot be verified.';
    }
    if (!isBrowserDevice(device)) native = true;
  }
  return native ? null : 'No active owner phone is available.';
}

/**
 * A notice for an owner without Telegram: one message in the newest private chat the owner has written in, with the
 * push of an ordinary answer. One notice id is stored once a day in a chat, so a repeat after a crash adds nothing. Null when no such chat is served here, so the caller tries again later. Never a shared chat.
 */
export function sendAppOwnerNotice(app: AppConversationService | null | undefined, pairing: MobilePairingService | null | undefined,
  noticeId: string, text: string): string | null {
  if (!app || !pairing || !app.deps.holdsLease()) return null;
  const phone = pairing.devices.list().find(d => d.status === 'active' && !d.scope && (d.role ?? 'owner') === 'owner' && !isBrowserDevice(d));
  if (!phone) return null;
  for (const { conversationKey: key } of app.store.listConversations({ limit: 50 }).conversations) {
    if (!app.serves(key) || notPrivate(app, pairing, key, phone.userId ?? null) !== null) continue;
    // A message in a chat nobody has ever written in is sent and not seen.
    if (!app.store.browseMessages(key, null, 100).messages.some(m => m.role === 'operator')) continue;
    const at = new Date().toISOString();
    const seed = `${noticeId}:${at.slice(0, 10)}`;
    const messageId = derivedEventId('am', key, 'owner-notice', seed), eventId = derivedEventId('ae', key, 'owner-notice', seed);
    // Stored already: no second push. It would ring every hour when the note that it was told cannot be saved.
    if (app.store.hasEvent(key, eventId)) return messageId;
    app.store.append({ kind: 'message', role: 'agent', conversationKey: key, at, machineId: app.deps.machineId(), messageId, eventId, text });
    app.onAgentReplyAppended(key, messageId);
    return messageId;
  }
  return null;
}

export function noteAppDisplay(app: AppConversationService, pairing: MobilePairingService,
  req: Request, marks: ReadMark[], results: ReadMarkResult[]): void {
  try {
    const dir = app.deps.stateDir;
    if (!isMigrationComplete(dir) || readDeliveredFirstResult(dir)) return;
    const owner = mobileOwnerDeviceAdmission(pairing, req);
    if (!owner || isBrowserDevice(pairing.devices.get(owner.deviceId))) return;
    for (const [i, mark] of marks.entries()) {
      if (!results[i]?.ok || results[i]?.ref !== mark.ref || !mark.ref.startsWith('app:')) continue;
      const key = mark.ref.slice(4);
      if (!isAppConversationKey(key)) continue;
      const event = app.store.getEvent(key, mark.id);
      if (!event || (event.kind !== 'message' && event.kind !== 'media-message') || event.role !== 'agent'
          || event.conversationKey !== key || Date.parse(event.at) !== mark.atMs) continue;
      if (privateChat(app, pairing, key, owner.identity.userId)) {
        confirmAppReply(dir, key, event.eventId, event.messageId, owner.identity.userId);
      }
    }
  } catch {
    // @silent-fallback-ok: display evidence is optional for unread counts. A later report can retry.
    hold('The display receipt could not be verified or saved.');
  }
}

// Check the append even if a Telegram topic became available between the append and ledger write.
export function appListReceipt(app: AppConversationService | null | undefined, listId: string): string | null {
  if (!app) return null;
  const first = readDeliveredFirstResult(app.deps.stateDir);
  if (first?.carrier !== 'app') return null;
  const key = first.conversationKey;
  const messageId = derivedEventId('am', key, 'recommended-services', listId);
  const saved = app.store.getMessageEvent(key, messageId);
  return saved?.kind === 'message' && saved.role === 'agent' &&
    saved.eventId === derivedEventId('offer', key, listId) ? messageId : null;
}

export function appOfferDestination(app?: AppConversationService | null, pairing?: MobilePairingService | null) {
  if (!app || !pairing) return null;
  try {
    const first = readDeliveredFirstResult(app.deps.stateDir);
    if (first?.carrier !== 'app' || !isMigrationComplete(app.deps.stateDir)) return null;
    const key = first.conversationKey;
    const ready = () => privateChat(app, pairing, key, first.userId)
      && ((app.deps.holdsLease() && app.serves(key)) || hold('This machine does not hold the lease and conversation.'));
    if (!ready()) return null;
    return { ownMessages(): { texts: string[]; newest: string } | null {
      if (!ready()) return null;
      const own = app.store.browseMessages(key, null).messages
        .filter((m) => m.role === 'operator' && !m.agentOrigin && !m.systemSource && !m.senderPerson && (m.senderRole ?? 'owner') === 'owner' && m.text.trim());
      return own.length ? { texts: own.map((m) => m.text), newest: own[own.length - 1]!.eventId } : null;
    }, send(text: string, listId: string): string | null {
      if (!ready()) return null;
      const messageId = derivedEventId('am', key, 'recommended-services', listId);
      const eventId = derivedEventId('offer', key, listId);
      if (!app.store.hasEvent(key, eventId)) {
        app.store.append({ kind: 'message', role: 'agent', conversationKey: key, at: new Date().toISOString(),
          machineId: app.deps.machineId(), messageId, eventId, text });
        app.onAgentReplyAppended(key, messageId);
      }
      // This receipt proves storage only. The earlier display mark was for the session answer.
      return appListReceipt(app, listId);
    } };
  } catch {
    // @silent-fallback-ok: an unreadable audience never admits a send or setup.
    return hold('The app destination could not be verified.');
  }
}
