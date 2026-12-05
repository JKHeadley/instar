/**
 * graph-owner-groups-recreate §2.3 item 4: re-verify the owner's stored phone approval, at run start, on resume and
 * before recording each new change. Nothing is trusted from the record itself without re-checking it:
 *   - the stored presence signature verifies against the stored presence key, over the exact signed message;
 *   - the signed line names exactly this request and this manifest hash (`approve-widening <requestId> <hash>`);
 *   - the presence key is still the device's current accepted key (acceptance current, same key hash);
 *   - the device still passes the phone-only rules (recreateApproverVerdict: phone, allowlist, rooted in a phone);
 *   - the run's lifetime has not ended.
 * Returns the VerifiedRecreateApproval the genesis hold and the replay consume, or a refusal reason.
 */
import { verifyPresenceSignature } from './mobileConsoleTicket.js';
import { permissionPresenceMessage } from './mobilePermissionsRoutes.js';
import { keyHashOf } from '../core/MobileDeviceKeys.js';
import { recreateApproverVerdict, type RecreateApproverDeps } from '../core/trustJourney/recreateApprover.js';
import type { RecreateApprovalRecord } from '../core/trustJourney/TrustJourneyStore.js';
import type { VerifiedRecreateApproval } from '../core/GraphGenesisHold.js';
import type { RecreateManifest } from '../core/GraphOwnerRecreateManifest.js';

export type ApprovalCheck = { ok: true; approval: VerifiedRecreateApproval } | { ok: false; reason: string };

export interface ApprovalCheckDeps extends RecreateApproverDeps {
  record(manifestHash: string): RecreateApprovalRecord | null;
  now(): Date;
}

/** The checks shared by run start and promotion: everything about the stored record itself, at a given time. */
function verifyStoredApproval(r: RecreateApprovalRecord, manifestHash: string, at: Date, deps: RecreateApproverDeps): { ok: true } | { ok: false; reason: string } {
  if (r.manifestHash !== manifestHash) return { ok: false, reason: 'recreate-approval-other-manifest' };
  if (!(new Date(r.expiresAt).getTime() > at.getTime())) return { ok: false, reason: 'recreate-approval-expired' };
  if (r.presenceLine !== `approve-widening ${r.requestId} ${manifestHash}`) return { ok: false, reason: 'recreate-approval-line-mismatch' };
  if (!verifyPresenceSignature(r.presenceKey, permissionPresenceMessage(r.deviceId, r.presenceHost, r.presenceChallenge, r.presenceLine), r.presenceSignature)) {
    return { ok: false, reason: 'recreate-approval-signature-invalid' };
  }
  const acceptance = deps.currentAcceptance(r.deviceId);
  if (!acceptance || acceptance.acceptanceId !== r.acceptanceId) return { ok: false, reason: 'recreate-approval-acceptance-changed' };
  if (acceptance.presenceKeyHash !== keyHashOf(r.presenceKey)) return { ok: false, reason: 'recreate-approval-key-changed' };
  const device = recreateApproverVerdict(r.deviceId, deps);
  return device.ok ? { ok: true } : { ok: false, reason: device.reason };
}

/**
 * At promotion: a change recorded under a stored approval stays authorized if the approval still re-verifies
 * (signature, acceptance and key unchanged, phone rules) and the change was recorded before the lifetime ended.
 * It does not require the approval to still be open, so a recorded change may commit after the run closes, but an
 * owner who unpairs the phone or withdraws approvals stops every change not yet committed.
 */
export function recreateApprovalCurrentForIntent(approvalId: string, recordedAt: string, deps: RecreateApproverDeps & { recordById(id: string): RecreateApprovalRecord | null }): 'current' | 'revoked' | 'unavailable' {
  const r = deps.recordById(approvalId);
  if (!r) return 'unavailable';
  return verifyStoredApproval(r, r.manifestHash, new Date(recordedAt), deps).ok ? 'current' : 'revoked';
}

export function checkRecreateApproval(manifest: RecreateManifest, manifestHash: string, deps: ApprovalCheckDeps): ApprovalCheck {
  const r = deps.record(manifestHash);
  if (!r) return { ok: false, reason: 'recreate-approval-missing' };
  const v = verifyStoredApproval(r, manifestHash, deps.now(), deps);
  if (!v.ok) return v;
  return { ok: true, approval: { manifestHash, creatorMachineId: manifest.creatorMachineId, memberIds: manifest.members.map(m => m.machineId), verified: true } };
}
