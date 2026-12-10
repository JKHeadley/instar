/**
 * Removing a device that can approve (identity-security piece 3a §6; mobile-approver-mark §3.5).
 *
 * A private-chat tap cannot retire an enrolled owner key across machines. For a kept-only key on a valid, never-enrolled
 * Basic record, the tap may remove that approval locally; the last local approver remains protected.
 */
import crypto from 'node:crypto';
import { ownerRecordRouteDeps } from '../core/ownerRecordWiring.js';
import type { MobilePairingService } from './mobilePairingRoutes.js';
import { approverPresenceKey, isKeptApprover, liveOwnerKeys, mayApprove, retireApprovalKey } from './mobileApprover.js';

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING = 20;
const pending = new Map<string, { deviceId: string; at: number; localOnly: boolean }>();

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

/** Kept-only approvals predate owner keys. They may be removed locally only while the record is still Basic. */
function basicKeptKey(svc: MobilePairingService, deviceId: string): string | null {
  const state = ownerRecordRouteDeps()?.store.state();
  if (!state || state.status !== 'ok' || state.level !== 'basic' || state.everEnrolled) return null;
  const key = approverPresenceKey(svc, deviceId);
  if (!key || !isKeptApprover(svc, deviceId, key)) return null;
  return key;
}

/** Preserve the last-approver refusal for both signed owner keys and Basic kept-only keys. */
export function isLastApprover(svc: MobilePairingService, deviceId: string): boolean {
  if (isLastOwnerKey(svc, deviceId)) return true;
  if (!basicKeptKey(svc, deviceId)) return false;
  return svc.devices.list().filter((d) => d.id !== deviceId && mayApprove(svc, d.id)).length === 0;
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
  const localOnly = basicKeptKey(svc, deviceId) !== null;
  const text = localOnly
    ? `Someone asked to remove ${name} (${d?.fingerprint ?? deviceId}) as an approving device on this computer. Approving here removes its local approval and device access on this computer only; other computers may still accept it. To remove it everywhere, set up owner-key approval first. Nothing changes unless you approve.`
    : `Someone asked to remove ${name} (${d?.fingerprint ?? deviceId}), a device that approves changes to ${svc.deps.config.projectName ?? 'this agent'}. This message cannot safely remove its approval across your computers. To finish, open Approvers on another approving phone and sign the removal there. Nothing changes from this message.`;
  pending.set(nonce, { deviceId, at: now, localOnly });
  let sent: number | null = null;
  try { sent = await svc.deps.ownerDM(text, `md:d:${nonce}`, `md:a:${nonce}`); } catch { sent = null; /* @silent-fallback-ok: answered as unavailable; the device keeps its right */ }
  if (sent === null) { pending.delete(nonce); return { kind: 'unavailable' }; }
  return { kind: 'sent' };
}

/** Whether a private-chat tap belongs to a pending approver removal. */
export function isApproverRevokeNonce(nonce: string): boolean { prune(Date.now()); return pending.has(nonce); }

/**
 * A chat tap cannot sign the owner record. It may only remove a kept-only key locally while the record is valid Basic
 * and has never enrolled an owner key; all enrolled-key removals still require the signed owner-record route.
 */
export function takeApproverRevokeTap(svc: MobilePairingService, nonce: string, approve: boolean, revoke: (deviceId: string, localOnly?: boolean) => boolean): { text: string; done: boolean } {
  const p = pending.get(nonce);
  pending.delete(nonce);
  if (!p) return { text: 'This request has already ended.', done: false };
  if (!approve) return { text: 'Kept. Nothing changed.', done: false };
  if (p.localOnly) {
    const key = basicKeptKey(svc, p.deviceId);
    if (!key) return { text: 'This device no longer has a removable Basic approval. Nothing changed.', done: false };
    if (isLastApprover(svc, p.deviceId)) return { text: 'This is the last device that can approve changes. Nothing changed; add another approving device first.', done: false };
    try { retireApprovalKey(svc.deps.stateDir, key); }
    catch { return { text: 'I could not safely record the removal, so nothing changed. Try again.', done: false }; }
    let removed = false;
    try { removed = revoke(p.deviceId, true); } catch { /* @silent-fallback-ok: the key is already retired locally; explain incomplete device cleanup below */ }
    return removed
      ? { text: 'Removed on this computer only. Other computers may still accept this approval.', done: true }
      : { text: 'The approval is disabled on this computer, but I could not confirm removal of the device access. Check the device list before retrying.', done: false };
  }
  return { text: 'Nothing changed yet. Open Approvers on another approving phone and sign the removal so every computer stops accepting this key.', done: false };
}

export function resetApproverRevokeForTests(): void { pending.clear(); }
