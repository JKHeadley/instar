/**
 * The verifying reader for `level1-endorsement` records (docs/specs/level1-everyday-answers.md §1).
 *
 * For each device id it takes the single latest record through the replicated-store union (tier 'low') and
 * re-verifies the owner's Face ID evidence inside it, from replicated data alone:
 *  - the record names this agent and its own record key;
 *  - the presence key hashes to `presenceKeyHash`;
 *  - the presence key signed the exact endorsement bytes (`endorsementMessage`);
 *  - the named activation row is in the device-key ledger, its pairing is not revoked, and it is the device's
 *    current activation;
 *  - `keyFingerprint` is the fingerprint of the key that row activated.
 * Fail closed: when the latest record fails any check the device is unendorsed. An older record is never used
 * instead (the union only ever offers the latest one).
 *
 * The reader grants nothing by itself: everydayPhoneTap.ts asks it whether a phone's pairing key may sign an everyday
 * act, and writes the record through `createEndorsementPort` below when a Face ID tap brought the evidence.
 *
 * The signature check goes through the approver module's possession proof (`proveCandidatePresenceKey`), which says
 * only that the key signed these bytes; who may approve is still decided by `approverPresenceKey` alone.
 */
import type { ReplicatedKindRegistry, StateSyncStores } from '../core/ReplicatedRecordEnvelope.js';
import type { OriginRecord } from '../core/UnionReader.js';
import { ReplicatedStoreReader } from '../core/ReplicatedStoreReader.js';
import { ledgerRowId, type ActivationRow, type LedgerRow } from '../core/MobileDeviceKeyLedger.js';
import { deviceFingerprint, keyHashOf } from '../core/MobileDeviceKeys.js';
import {
  LEVEL1_ENDORSEMENT_STORE_KEY, LEVEL1_ENDORSEMENT_TIER, buildLevel1EndorsementRecordData, endorsementMessage, parseLevel1Endorsement, type Level1Endorsement,
} from '../core/Level1EndorsementReplicatedStore.js';
import type { ReplicatedRecordEmitter } from '../core/ReplicatedRecordEmitter.js';
import type { EndorsementPort } from './everydayPhoneTap.js';
import { proveCandidatePresenceKey } from './mobileApprover.js';

export type EndorsementRefusal =
  | 'none' | 'malformed' | 'wrong-agent' | 'wrong-device' | 'presence-key-hash-mismatch' | 'bad-signature'
  | 'activation-unknown' | 'activation-revoked' | 'activation-not-current' | 'fingerprint-mismatch' | 'ledger-unreadable' | 'no-agent-id';

export type EndorsementVerdict =
  | { ok: true; endorsement: Level1Endorsement; divergence: boolean }
  | { ok: false; reason: EndorsementRefusal };

/**
 * The device's current activation in the ledger: of its pairings (keyHash + deviceId) with no revocation row, the
 * one activated last (by its earliest activation row). Null when it has none, or when two tie (fail closed).
 */
export function currentActivationKeyHash(rows: ReadonlyArray<LedgerRow>, deviceId: string): string | null {
  const activatedAt = new Map<string, string>();
  const revoked = new Set<string>();
  for (const r of rows) {
    if (r.deviceId !== deviceId) continue;
    if (r.type === 'revocation') { revoked.add(r.keyHash); continue; }
    const cur = activatedAt.get(r.keyHash);
    if (cur === undefined || r.activatedAt < cur) activatedAt.set(r.keyHash, r.activatedAt);
  }
  let best: { keyHash: string; at: string } | null = null;
  let tie = false;
  for (const [keyHash, at] of activatedAt) {
    if (revoked.has(keyHash)) continue;
    if (!best || at > best.at) { best = { keyHash, at }; tie = false; } else if (at === best.at) tie = true;
  }
  return best && !tie ? best.keyHash : null;
}

/** Verify one endorsement against this agent's id and the device-key ledger rows. Pure apart from the crypto. */
export function verifyLevel1Endorsement(
  e: Level1Endorsement,
  ctx: { agentId: string; recordKey: string; ledgerRows: ReadonlyArray<LedgerRow> },
): { ok: true } | { ok: false; reason: EndorsementRefusal } {
  if (e.agentId !== ctx.agentId) return { ok: false, reason: 'wrong-agent' };
  if (e.deviceId !== ctx.recordKey) return { ok: false, reason: 'wrong-device' };
  if (keyHashOf(e.presenceKey) !== e.presenceKeyHash) return { ok: false, reason: 'presence-key-hash-mismatch' };
  if (!proveCandidatePresenceKey(e.presenceKey, endorsementMessage(e), e.endorsementSignature)) return { ok: false, reason: 'bad-signature' };
  const named = ctx.ledgerRows.find((r): r is ActivationRow => r.type === 'activation' && ledgerRowId(r) === e.activationRowId);
  if (!named || named.deviceId !== e.deviceId) return { ok: false, reason: 'activation-unknown' };
  if (ctx.ledgerRows.some((r) => r.type === 'revocation' && r.keyHash === named.keyHash && r.deviceId === named.deviceId)) return { ok: false, reason: 'activation-revoked' };
  if (currentActivationKeyHash(ctx.ledgerRows, e.deviceId) !== named.keyHash) return { ok: false, reason: 'activation-not-current' };
  if (deviceFingerprint(named.publicKey) !== e.keyFingerprint) return { ok: false, reason: 'fingerprint-mismatch' };
  return { ok: true };
}

/**
 * Whether a verified endorsement still covers the device's keys as they are now: its current pairing-key fingerprint
 * and its current approver presence key. A re-enrolled presence key, or a replaced pairing key, needs a fresh one.
 */
export function endorsementCovers(v: EndorsementVerdict, keysNow: { keyFingerprint: string | null; presenceKey: string | null }): boolean {
  if (!v.ok || !keysNow.keyFingerprint || !keysNow.presenceKey) return false;
  return v.endorsement.keyFingerprint === keysNow.keyFingerprint && v.endorsement.presenceKeyHash === keyHashOf(keysNow.presenceKey);
}

export interface Level1EndorsementReaderDeps {
  registry: ReplicatedKindRegistry;
  stores: () => StateSyncStores | undefined;
  streams: { listRecordKeys(store: string): string[]; loadOriginRecords(store: string, recordKey: string): OriginRecord[] };
  droppedOrigins: ConstructorParameters<typeof ReplicatedStoreReader>[0]['droppedOrigins'];
  conflictStore: ConstructorParameters<typeof ReplicatedStoreReader>[0]['conflictStore'];
  /** This agent's canonical id; null when it has no readable identity (then nothing is endorsed). */
  agentId: () => string | null;
  /** The device-key ledger's rows (MobileDeviceKeyLedger.rows); throws when the ledger cannot be read. */
  ledgerRows: () => ReadonlyArray<LedgerRow>;
}

export interface Level1EndorsementReader {
  /** The verdict on the latest record for one device id. */
  read(deviceId: string): EndorsementVerdict;
  /** The verdict per device id, for every device id the store holds. */
  readAll(): Map<string, EndorsementVerdict>;
}

export function createLevel1EndorsementReader(deps: Level1EndorsementReaderDeps): Level1EndorsementReader {
  const reader = () => new ReplicatedStoreReader({
    registry: deps.registry,
    stores: deps.stores(),
    tierOf: () => LEVEL1_ENDORSEMENT_TIER,
    loadOriginRecords: (store, rk) => (store === LEVEL1_ENDORSEMENT_STORE_KEY ? deps.streams.loadOriginRecords(store, rk) : []),
    listRecordKeys: (store) => (store === LEVEL1_ENDORSEMENT_STORE_KEY ? deps.streams.listRecordKeys(store) : []),
    droppedOrigins: deps.droppedOrigins,
    conflictStore: deps.conflictStore,
  });
  const judge = (recordKey: string, value: OriginRecord | null, divergence: boolean): EndorsementVerdict => {
    if (!value || value.envelope.op !== 'put') return { ok: false, reason: 'none' };
    const e = parseLevel1Endorsement(value.data);
    if (!e) return { ok: false, reason: 'malformed' };
    const agentId = deps.agentId();
    if (!agentId) return { ok: false, reason: 'no-agent-id' };
    let ledgerRows: ReadonlyArray<LedgerRow>;
    try { ledgerRows = deps.ledgerRows(); } catch { return { ok: false, reason: 'ledger-unreadable' }; } // @silent-fallback-ok: fail closed; an unreadable ledger endorses nothing and the tap keeps Face ID
    const v = verifyLevel1Endorsement(e, { agentId, recordKey, ledgerRows });
    return v.ok ? { ok: true, endorsement: e, divergence } : v;
  };
  return {
    read(deviceId) {
      const r = reader().read(LEVEL1_ENDORSEMENT_STORE_KEY, deviceId);
      return judge(deviceId, r.value, r.divergenceFlag);
    },
    readAll() {
      const out = new Map<string, EndorsementVerdict>();
      for (const [k, r] of reader().readAll(LEVEL1_ENDORSEMENT_STORE_KEY)) out.set(k, judge(k, r.value, r.divergenceFlag));
      return out;
    },
  };
}

/** The record read and written, for the phone's everyday taps. Only a record that is on its way counts as written. */
export function createEndorsementPort(deps: Level1EndorsementReaderDeps & { emitter: Pick<ReplicatedRecordEmitter, 'emit'> }): EndorsementPort {
  const reader = createLevel1EndorsementReader(deps);
  return {
    read: (deviceId) => reader.read(deviceId),
    write: (e) => deps.emitter.emit(LEVEL1_ENDORSEMENT_STORE_KEY, e.deviceId, buildLevel1EndorsementRecordData(e)).outcome === 'emitted',
    agentId: deps.agentId,
  };
}
