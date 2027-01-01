/**
 * An everyday answer from the owner's phone with one touch instead of Face ID (docs/specs/level1-everyday-answers.md).
 * One question, asked when the challenge is issued and again when the tap is recorded: may the phone's pairing key
 * sign THIS act now? Whatever is not plainly yes keeps Face ID, and a Face ID signature is accepted in every case.
 */
import { versionAtLeast } from '../core/poolSignedReads.js';
import { deviceFingerprint, deviceKeyOf, isBrowserDevice, keyHashOf } from '../core/MobileDeviceKeys.js';
import { ledgerRowId } from '../core/MobileDeviceKeyLedger.js';
import type { Request } from 'express';
import type { WorkBoardService } from '../core/WorkBoardService.js';
import type { WorkBoardRouteDeps } from './workBoardRoutes.js';
import { isAgentInternalCard, isCardId, SHOWN_CARD_TAPS } from '../core/WorkCardStore.js';
import { parseLevel1Endorsement, type Level1Endorsement } from '../core/Level1EndorsementReplicatedStore.js';
import { currentActivationKeyHash, endorsementCovers, verifyLevel1Endorsement, type EndorsementVerdict } from './level1EndorsementReader.js';
import { tapPinReason, type CardScope } from './everydayCards.js';
import { approverPresenceKey, proveCandidatePresenceKey } from './mobileApprover.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import type { PermissionAction } from './mobilePermissionsRoutes.js';

/** The first line of what the pairing key signs: a Face ID signature is never valid as this one, nor the reverse. */
export const DEVICE_TAP_VERSION = 'instar-permission-device-v1';
/** The first release that reads a tap recorded with `proof: 'device'`. An older machine would stop at such a record. */
export const DEVICE_TAP_READER_RELEASE = '1.3.2216';

/** The everyday card taps (everydayCards.ts) that let work go on. Those that stop, close or sign off (`SHOWN_CARD_TAPS`) count only with the hash of the card as shown. */
const CARD_TAPS: ReadonlySet<string> = new Set(['approve', 'retry', 'answer', 'unhold', 'unarchive']);

/** The owner's Face ID evidence for a phone's pairing key: the replicated record, read and written. */
export interface EndorsementPort {
  read: (deviceId: string) => EndorsementVerdict;
  /** True when the record is on its way to every machine. */
  write: (e: Level1Endorsement) => boolean;
  agentId: () => string | null;
}

export interface EverydayPhoneDeps {
  /** The stored card, and whether it is one only the phone may decide; null when it is not here. */
  card: (cardId: string) => { scope: CardScope; phoneOnly: boolean } | null;
  /** The version each OTHER registered machine reports, null where one reports none. */
  otherMachineVersions: () => ReadonlyArray<string | null>;
}

/** What the phone's Face ID key has to confirm once, so that this phone's pairing key counts. */
export interface EndorseOffer { agentId: string; activationRowId: string; keyFingerprint: string }
export type TapProof = { proof: 'device'; key: string } | { proof: 'presence'; endorse?: EndorseOffer };

/** Attribute only this handoff to the signed device. No tap or reusable approval proof leaves this check. */
export function passCardFromDevice(svc: WorkBoardService, deps: WorkBoardRouteDeps, req: Request): ReturnType<WorkBoardService['passOwner']> {
  const c = deps.caller(req);
  if (c.kind !== 'device' || (!c.isOwner && !c.team) || !c.personKey) return { ok: false, status: 403, error: 'team-device-required' };
  const id = String(req.params.id);
  const v = isCardId(id) ? svc.view(id) : null;
  if (!v?.card.created || v.card.redacted || v.joinedInto || (!c.isOwner && (isAgentInternalCard(v.card) || !c.mayRead(v.card.conversationKey)))) {
    return { ok: false, status: 404, error: 'not-found' };
  }
  if (deps.phoneOnlyCard?.(id)) return { ok: false, status: 403, error: 'server-owned-card' };
  return svc.passOwner({ kind: 'person', personKey: c.personKey, isOwner: c.isOwner, proof: 'device' },
    id, req.body?.previous, req.body?.to, deps.memberCanRead ?? (() => false));
}

function everydayAct(action: PermissionAction, deps: EverydayPhoneDeps): boolean {
  if (action.kind === 'project-pause' || action.kind === 'project-item-check' || action.kind === 'project-finish') return true;
  if (action.kind !== 'work-card-tap') return false;
  // An app that does not send the hash keeps Face ID for these, as before.
  if (!CARD_TAPS.has(action.tap.action) && !(SHOWN_CARD_TAPS.has(action.tap.action) && action.tap.materialHash)) return false;
  const c = deps.card(action.target);
  return !!c && tapPinReason(c.scope, c.phoneOnly, { action: action.tap.action }) === null;
}

/** The pairing key of a phone the owner holds in the hand: never a computer or a browser, where the agent could press. */
function phoneKey(svc: MobilePairingService, deviceId: string): string | null {
  const d = svc.devices.get(deviceId);
  if (!d || isBrowserDevice(d) || d.deviceKind === 'computer' || d.localBinding) return null;
  return deviceKeyOf(d) ?? null;
}

function endorseOffer(svc: MobilePairingService, port: EndorsementPort, deviceId: string, key: string): EndorseOffer | null {
  const agentId = port.agentId();
  const rows = svc.keyLedger?.rows() ?? [];
  if (!agentId || currentActivationKeyHash(rows, deviceId) !== keyHashOf(key)) return null;
  const row = rows.find((r) => r.type === 'activation' && r.deviceId === deviceId && r.keyHash === keyHashOf(key));
  return row ? { agentId, activationRowId: ledgerRowId(row), keyFingerprint: deviceFingerprint(key) } : null;
}

export function tapProof(svc: MobilePairingService, deviceId: string, action: PermissionAction, deps: EverydayPhoneDeps | undefined): TapProof {
  const port = svc.endorsements;
  if (!deps || !port) return { proof: 'presence' };
  try {
    if (!everydayAct(action, deps)) return { proof: 'presence' };
    if (!deps.otherMachineVersions().every((v) => versionAtLeast(v, DEVICE_TAP_READER_RELEASE))) return { proof: 'presence' };
    const key = phoneKey(svc, deviceId);
    const presenceKey = approverPresenceKey(svc, deviceId);
    if (!key || !presenceKey) return { proof: 'presence' };
    if (endorsementCovers(port.read(deviceId), { keyFingerprint: deviceFingerprint(key), presenceKey })) return { proof: 'device', key };
    const endorse = endorseOffer(svc, port, deviceId, key);
    return { proof: 'presence', ...(endorse ? { endorse } : {}) };
  } catch { return { proof: 'presence' }; } // @silent-fallback-ok: what cannot be read keeps Face ID, as before
}

export function deviceTapMessage(deviceId: string, host: string, challenge: string, line: string): string {
  return `${DEVICE_TAP_VERSION}\n${deviceId}\n${host.toLowerCase()}\n${challenge}\n${line}`;
}

/** Only that this key signed these bytes; that the key may do so was decided by `tapProof`. */
export function deviceTapSigned(key: string, message: string, sig: unknown): boolean {
  return proveCandidatePresenceKey(key, message, sig);
}

/** Keeps the endorsement that came with a proven Face ID tap. Answers why not, or null when it is kept. */
export function keepEndorsement(svc: MobilePairingService, deviceId: string, sent: unknown): string | null {
  const port = svc.endorsements;
  const key = phoneKey(svc, deviceId);
  const presenceKey = approverPresenceKey(svc, deviceId);
  if (!port || !key || !presenceKey) return 'not-offered';
  try {
    const offer = endorseOffer(svc, port, deviceId, key);
    if (!offer) return 'not-offered';
    const b = (sent && typeof sent === 'object' ? sent : {}) as Record<string, unknown>;
    const e = parseLevel1Endorsement({ ...offer, deviceId, presenceKey, presenceKeyHash: keyHashOf(presenceKey), endorsedAt: b.endorsedAt, endorsementSignature: b.endorsementSignature });
    if (!e) return 'malformed';
    const v = verifyLevel1Endorsement(e, { agentId: offer.agentId, recordKey: deviceId, ledgerRows: svc.keyLedger?.rows() ?? [] });
    if (!v.ok) return v.reason;
    return port.write(e) ? null : 'not-stored';
  } catch { return 'not-stored'; } // @silent-fallback-ok: the caller writes the reason into the audit; the tap itself is done
}
