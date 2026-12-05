/** Shared fixture: a genuine stored re-creation approval with a real P-256 low-S presence signature. */
import crypto from 'node:crypto';
import { type ApprovalCheckDeps } from '../../../src/server/GraphOwnerRecreateApprovalCheck.js';
import { permissionPresenceMessage } from '../../../src/server/mobilePermissionsRoutes.js';
import { keyHashOf } from '../../../src/core/MobileDeviceKeys.js';
import type { RecreateApprovalRecord, DeviceAcceptanceRecord } from '../../../src/core/trustJourney/TrustJourneyStore.js';
import type { RecreateManifest } from '../../../src/core/GraphOwnerRecreateManifest.js';

export function pkey() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  return { raw: Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url'), privateKey };
}
const N = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
export function lowS(der: Buffer): Buffer {
  const rLen = der[3]; const r = der.subarray(4, 4 + rLen); const sLen = der[5 + rLen]; let s = BigInt('0x' + der.subarray(6 + rLen, 6 + rLen + sLen).toString('hex'));
  if (s > N / 2n) s = N - s;
  let sHex = s.toString(16); if (sHex.length % 2) sHex = '0' + sHex; let sb = Buffer.from(sHex, 'hex'); if (sb[0] & 0x80) sb = Buffer.concat([Buffer.from([0]), sb]);
  const body = Buffer.concat([Buffer.from([2, r.length]), r, Buffer.from([2, sb.length]), sb]);
  return Buffer.concat([Buffer.from([0x30, body.length]), body]);
}

export const HASH = 'a'.repeat(64), REQ = 'tr-aaaaaaaaaaaa-ABC123', DEVICE = 'owner-phone', HOST = 'echo.example.dev', CHALLENGE = 'challenge-1';
export const manifest: RecreateManifest = { purpose: 'graph-owner-recreate', agentId: 'echo', sourceHash: 'b'.repeat(64), entries: [],
  creatorMachineId: 'm_' + 'c'.repeat(32), members: [{ machineId: 'm_' + 'c'.repeat(32), name: 'Studio' }] };

export function setup(over: { line?: string; expiresAt?: string; tamperSig?: boolean; keyChanged?: boolean; acceptanceId?: string; approvedVia?: string } = {}) {
  const presence = pkey();
  const line = over.line ?? `approve-widening ${REQ} ${HASH}`;
  let sig = lowS(crypto.sign('sha256', Buffer.from(permissionPresenceMessage(DEVICE, HOST, CHALLENGE, line)), { key: presence.privateKey, dsaEncoding: 'der' })).toString('base64url');
  if (over.tamperSig) sig = lowS(crypto.sign('sha256', Buffer.from('something else'), { key: presence.privateKey, dsaEncoding: 'der' })).toString('base64url');
  const record: RecreateApprovalRecord = { approvalId: 'c1', requestId: REQ, consumptionId: 'c1', acceptanceId: 'acc-1', manifestHash: HASH, deviceId: DEVICE,
    presenceSignature: sig, presenceChallenge: CHALLENGE, presenceHost: HOST, presenceLine: line, presenceKey: presence.raw,
    admissionKeyHash: 'a'.repeat(64), admissionUserId: 'owner', expiresAt: over.expiresAt ?? '2099-01-01T00:00:00Z', at: '2026-11-29T00:00:00Z' };
  const acceptance: DeviceAcceptanceRecord = { acceptanceId: over.acceptanceId ?? 'acc-1', principal: 'owner', deviceId: DEVICE, keyFingerprint: 'fp',
    presenceKeyHash: over.keyChanged ? 'f'.repeat(64) : keyHashOf(presence.raw), keyPolicy: 'biometryCurrentSet', disclosureHash: 'd', via: 'local-install', acceptedAt: '2026-11-01T00:00:00Z' };
  const deps: ApprovalCheckDeps = {
    record: (h) => (h === HASH ? record : null), now: () => new Date('2026-11-30T00:00:00Z'),
    device: (id) => id === DEVICE ? { deviceId: id, name: 'phone', active: true, keyFingerprint: 'fp', presenceKeyHash: acceptance.presenceKeyHash, deviceKind: 'phone', localInstall: false, approvedVia: over.approvedVia ?? 'telegram-dm' } : null,
    currentAcceptance: (id) => (id === DEVICE ? acceptance : null), acceptanceHistory: () => [{ ...acceptance, withdrawn: false }], deviceApproval: () => null,
  };
  return deps;
}

