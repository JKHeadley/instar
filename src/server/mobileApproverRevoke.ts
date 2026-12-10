/**
 * Removing a device that can approve (identity-security piece 3a §6; mobile-approver-mark §3.5).
 *
 * A private-chat tap is not an owner-key signature and cannot retire approval across machines. It only directs the
 * owner to the signed removal flow; no local pairing or approval state changes here.
 * The last device that can approve can't be removed until recovery exists (piece 3d).
 */
import crypto from 'node:crypto';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import { approverPresenceKey, liveOwnerKeys } from './mobileApprover.js';

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING = 20;
const pending = new Map<string, { deviceId: string; at: number }>();

function prune(now: number): void {
  for (const [n, p] of pending) if (now - p.at >= PENDING_TTL_MS) pending.delete(n);
}

/** True when the device's key is the record's only owner key (§6: refused until recovery exists). */
export function isLastOwnerKey(svc: MobilePairingService, deviceId: string): boolean {
  const key = approverPresenceKey(svc, deviceId);
  if (!key) return false;
  const live = liveOwnerKeys(svc);
  return live.length <= 1 && live.some((k) => k.publicKey === key);
}

export type ApproverRevokeAsk = { kind: 'sent' } | { kind: 'no-private-chat' } | { kind: 'unavailable' } | { kind: 'too-many' };

/** §6: ask the owner, in the private chat, to confirm removing an approving device. */
export async function askOwnerToRevokeApprover(svc: MobilePairingService, deviceId: string, now = Date.now()): Promise<ApproverRevokeAsk> {
  if (svc.approvalPath() !== 'telegram' || !svc.deps.ownerDM) return { kind: 'no-private-chat' };
  prune(now);
  for (const [n, p] of pending) if (p.deviceId === deviceId) pending.delete(n); // one live ask per device
  if (pending.size >= MAX_PENDING) return { kind: 'too-many' };
  const nonce = crypto.randomBytes(12).toString('hex');
  const d = svc.devices.get(deviceId);
  const name = d?.label ?? d?.deviceName ?? 'A device';
  const text = `Someone asked to remove ${name} (${d?.fingerprint ?? deviceId}), a device that approves changes to ${svc.deps.config.projectName ?? 'this agent'}. This message cannot safely remove its approval across your computers. To finish, open Approvers on another approving phone and sign the removal there. Nothing changes from this message.`;
  pending.set(nonce, { deviceId, at: now });
  let sent: number | null = null;
  try { sent = await svc.deps.ownerDM(text, `md:d:${nonce}`, `md:a:${nonce}`); } catch { sent = null; /* @silent-fallback-ok: answered as unavailable; the device keeps its right */ }
  if (sent === null) { pending.delete(nonce); return { kind: 'unavailable' }; }
  return { kind: 'sent' };
}

/** Whether a private-chat tap belongs to a pending approver removal. */
export function isApproverRevokeNonce(nonce: string): boolean { prune(Date.now()); return pending.has(nonce); }

/**
 * A chat tap cannot sign the owner record, so it must never retire a key or revoke its pairing. The signed
 * owner-record route performs the removal on every machine; this handler only explains that next step.
 */
export function takeApproverRevokeTap(svc: MobilePairingService, nonce: string, approve: boolean, revoke: (deviceId: string) => boolean): { text: string; done: boolean } {
  void svc;
  void revoke;
  const p = pending.get(nonce);
  pending.delete(nonce);
  if (!p) return { text: 'This request has already ended.', done: false };
  if (!approve) return { text: 'Kept. Nothing changed.', done: false };
  return { text: 'Nothing changed yet. Open Approvers on another approving phone and sign the removal so every computer stops accepting this key.', done: false };
}

export function resetApproverRevokeForTests(): void { pending.clear(); }
