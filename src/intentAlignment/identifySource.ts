/**
 * identifySource(row) — who wrote this message, from the row in hand (docs/specs/user-intent-alignment.md §3).
 *
 * A read-only sibling of WorkBoardRequestGate.verifySource (which is unchanged): the same row arms, applied to the
 * row intake already holds instead of a lookup by id. The app-event device arm applies to ANY row that carries an
 * app `eventId` or a mobile-device origin, whatever its conversation key prefix, so a message sent from the app
 * into Telegram or Slack is identified by its device. Adds the Slack row arm (from `slack-messages.jsonl` rows).
 *
 * An invariant decision (enumerable domain): the verdict is a person or one of a closed set of reasons, computed
 * only from recorded row fields. Never text.
 */

export type IdentifyReason = 'not-a-person' | 'forwarded' | 'unproven-provenance' | 'no-requester' | 'agent-row' | 'relay-row';

export interface IdentifyFlags { viaDevice: boolean; forwarded: boolean; mirroredEventId: string | null }

export type IdentifyVerdict =
  | { person: { personKey: string; isOwner: boolean }; flags: IdentifyFlags }
  | { person: null; reason: IdentifyReason; flags: IdentifyFlags };

export interface IdentifyDeps {
  machineId: string;
  ownerPersonKey: () => string | null;
  deviceRecord: (deviceId: string) => { status: string; revokedAt?: string; userId?: string; role?: 'owner' | 'msp' | 'team' } | null;
  telegramOwnerId: () => number | null;
  teamPersonForTelegramId: (id: number) => string | null;
  slackOwnerId: () => string | null;
  teamPersonForSlackId: (id: string) => string | null;
}

export type IdentifyRow =
  | { provider: 'telegram'; row: { fromUser: boolean; forwarded?: boolean; telegramUserId?: number; via?: string; deviceId?: string; eventId?: string; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string }; rowOrigin?: string } }
  | { provider: 'slack'; row: { user?: string; bot?: boolean; fromUser?: boolean; via?: string; deviceId?: string; eventId?: string; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string } } }
  | { provider: 'app'; row: { role: 'operator' | 'agent'; eventId?: string; deviceId?: string | null; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string } } };

function deviceArm(d: IdentifyDeps, deviceId: string | null | undefined, senderRole: string | undefined, senderPerson: { machineId: string; userId: string } | undefined): { personKey: string; isOwner: boolean } | 'unproven-provenance' | 'no-requester' {
  if (!deviceId) return 'unproven-provenance';
  const dev = d.deviceRecord(deviceId);
  if (!dev || dev.status !== 'active' || dev.revokedAt) return 'unproven-provenance';
  const role = dev.role ?? 'owner';
  if (senderRole !== undefined && senderRole !== role) return 'unproven-provenance';
  if (senderPerson && (senderPerson.userId !== (dev.userId ?? '') || senderPerson.machineId !== d.machineId)) return 'unproven-provenance';
  if (role === 'owner') { const owner = d.ownerPersonKey(); return owner ? { personKey: owner, isOwner: true } : 'no-requester'; }
  return dev.userId ? { personKey: dev.userId, isOwner: false } : 'no-requester';
}

export function identifySource(input: IdentifyRow, d: IdentifyDeps): IdentifyVerdict {
  const r = input.row as Record<string, unknown>;
  const eventId = typeof r.eventId === 'string' && r.eventId ? r.eventId : null;
  const viaDevice = r.via === 'mobile-device' || input.provider === 'app' || eventId !== null;
  const flags: IdentifyFlags = { viaDevice, forwarded: r.forwarded === true, mirroredEventId: input.provider === 'app' ? null : eventId };
  const fail = (reason: IdentifyReason): IdentifyVerdict => ({ person: null, reason, flags });
  const ok = (p: { personKey: string; isOwner: boolean }): IdentifyVerdict => ({ person: p, flags });

  if (input.provider === 'app') {
    if (input.row.role !== 'operator') return fail('agent-row');
    const p = deviceArm(d, input.row.deviceId, input.row.senderRole, input.row.senderPerson);
    return typeof p === 'string' ? fail(p) : ok(p);
  }
  // The app-event device arm, for a channel row mirroring an app event (any key prefix).
  if (viaDevice) {
    if (input.provider === 'telegram' && (!input.row.fromUser || input.row.rowOrigin)) return fail(input.row.rowOrigin ? 'relay-row' : 'agent-row');
    if (input.provider === 'slack' && input.row.bot) return fail('agent-row');
    const row = input.row as { deviceId?: string; senderRole?: 'owner' | 'msp' | 'team'; senderPerson?: { machineId: string; userId: string } };
    const p = deviceArm(d, row.deviceId, row.senderRole, row.senderPerson);
    return typeof p === 'string' ? fail(p) : ok(p);
  }
  if (input.provider === 'telegram') {
    const row = input.row;
    if (row.rowOrigin) return fail('relay-row');
    if (!row.fromUser) return fail('agent-row');
    // Native: only an explicit `forwarded: false` proves the words are the sender's own.
    if (row.forwarded !== false) return fail(row.forwarded === true ? 'forwarded' : 'unproven-provenance');
    if (typeof row.telegramUserId !== 'number') return fail('no-requester');
    if (row.telegramUserId === d.telegramOwnerId()) { const o = d.ownerPersonKey(); return o ? ok({ personKey: o, isOwner: true }) : fail('no-requester'); }
    const m = d.teamPersonForTelegramId(row.telegramUserId);
    return m ? ok({ personKey: m, isOwner: false }) : fail('no-requester');
  }
  // Slack row arm (new): a bot row is the agent's own; the owner by configured id; a member by linked id.
  const row = input.row;
  if (row.bot || row.fromUser === false) return fail('agent-row');
  if (typeof row.user !== 'string' || !row.user) return fail('no-requester');
  const ownerId = d.slackOwnerId();
  if (ownerId && row.user === ownerId) { const o = d.ownerPersonKey(); return o ? ok({ personKey: o, isOwner: true }) : fail('no-requester'); }
  const m = d.teamPersonForSlackId(row.user);
  return m ? ok({ personKey: m, isOwner: false }) : fail('no-requester');
}
