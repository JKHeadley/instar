// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
/**
 * docs/specs/level1-everyday-answers.md §1 ("The signing key must be the one the owner confirmed with Face ID") and
 * Verification: the `level1-endorsement` kind's schema, the signed bytes against the shared vectors, and the verifying
 * reader — replay from replicated data alone, revoked and re-activated activation rows, a bad signature or a
 * fingerprint mismatch, fail closed with an older valid record present, and presence-key rebinding.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import type { OriginRecord } from '../../src/core/UnionReader.js';
import { ConflictStore } from '../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../src/core/RollbackUnmerge.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { deviceKeyHashOf } from '../../src/core/AppRecordSignatures.js';
import { deviceFingerprint, keyHashOf } from '../../src/core/MobileDeviceKeys.js';
import { ledgerRowId, validateLedgerRow, type ActivationRow, type LedgerRow, type RevocationRow } from '../../src/core/MobileDeviceKeyLedger.js';
import {
  LEVEL1_ENDORSEMENT_KIND_REGISTRATION, LEVEL1_ENDORSEMENT_RECORD_KIND, LEVEL1_ENDORSEMENT_STORE_KEY, LEVEL1_ENDORSEMENT_TIER,
  LEVEL1_ENDORSEMENT_FIELDS, level1EndorsementStoreSchema, endorsementMessage, parseLevel1Endorsement, type Level1Endorsement,
} from '../../src/core/Level1EndorsementReplicatedStore.js';
import {
  createLevel1EndorsementReader, verifyLevel1Endorsement, endorsementCovers, currentActivationKeyHash,
} from '../../src/server/level1EndorsementReader.js';
import { makeDevice } from '../helpers/mobileDevice.js';

const VECTORS = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../fixtures/level1-endorsement-vectors.json'), 'utf8')) as {
  domain: string;
  valid: Array<Level1Endorsement & { name: string; pairingPublicKey: string; message: string; messageUtf8Hex: string }>;
  invalid: Array<Level1Endorsement & { name: string; pairingPublicKey: string; reason: string }>;
};
const ctx = () => ({ countDroppedField: () => {}, countJailReject: () => {} }) as never;
const AGENT = crypto.createHash('sha256').update('level1-unit-agent').digest('hex');
const dirs: string[] = [];
afterAll(() => { for (const d of dirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/level1-endorsement.test.ts' }); });

function activation(publicKey: string, deviceId: string, machineId: string, activatedAt: string): ActivationRow {
  const row = validateLedgerRow({ type: 'activation', keyHash: deviceKeyHashOf(publicKey), publicKey, deviceId, host: 'echo.example.dev', approvedVia: 'telegram-dm', activatedAt, machineId, signerKeyHash: 'a'.repeat(64), sig: 'sig' });
  if (!row || row.type !== 'activation') throw new Error('bad activation row');
  return row;
}
function revocation(publicKey: string, deviceId: string, machineId: string, revokedAt: string): RevocationRow {
  const row = validateLedgerRow({ type: 'revocation', keyHash: deviceKeyHashOf(publicKey), deviceId, revokedAt, machineId, signerKeyHash: 'a'.repeat(64), sig: 'sig' });
  if (!row || row.type !== 'revocation') throw new Error('bad revocation row');
  return row;
}

/** What the app does on a Face ID tap: sign the endorsement bytes with the presence key. */
function endorse(presence: ReturnType<typeof makeDevice>, row: ActivationRow, endorsedAt: string, over: Partial<Level1Endorsement> = {}): Level1Endorsement {
  const fields = { agentId: AGENT, deviceId: row.deviceId, keyFingerprint: deviceFingerprint(row.publicKey), activationRowId: ledgerRowId(row), endorsedAt, ...over };
  return {
    ...fields,
    presenceKey: presence.publicKey,
    presenceKeyHash: keyHashOf(presence.publicKey),
    endorsementSignature: presence.sign(endorsementMessage(fields)),
    ...over,
  } as Level1Endorsement;
}

/** A reader over in-memory per-origin records (what the journal's own and peer streams hold). */
function rig(opts: { storeOn?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l1-endorse-unit-')); dirs.push(dir);
  const registry = new ReplicatedKindRegistry();
  registry.register(LEVEL1_ENDORSEMENT_KIND_REGISTRATION);
  const records = new Map<string, OriginRecord[]>();
  let ledger: LedgerRow[] = [];
  let ledgerBroken = false;
  let t = Date.parse('2026-12-03T20:00:00Z');
  const put = (origin: string, e: Level1Endorsement, recordKey = e.deviceId) => {
    const hlc = { physical: (t += 1000), logical: 0, node: origin };
    const list = (records.get(recordKey) ?? []).filter((r) => r.origin !== origin); // one record per origin: the latest
    list.push({ origin, envelope: { recordKey, hlc, op: 'put', origin }, data: { ...e, recordKey, hlc, op: 'put', origin } });
    records.set(recordKey, list);
  };
  const reader = createLevel1EndorsementReader({
    registry,
    stores: () => ({ [LEVEL1_ENDORSEMENT_STORE_KEY]: { enabled: opts.storeOn !== false } }),
    streams: { listRecordKeys: () => [...records.keys()], loadOriginRecords: (_s, k) => records.get(k) ?? [] },
    droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
    conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
    agentId: () => AGENT,
    ledgerRows: () => { if (ledgerBroken) throw new Error('EIO'); return ledger; },
  });
  return { reader, put, setLedger: (rows: LedgerRow[]) => { ledger = rows; }, breakLedger: () => { ledgerBroken = true; } };
}

describe('the level1-endorsement kind', () => {
  it('registers its own kind on its own store, tier low', () => {
    expect(LEVEL1_ENDORSEMENT_KIND_REGISTRATION.kind).toBe('level1-endorsement');
    expect(LEVEL1_ENDORSEMENT_RECORD_KIND).toBe('level1-endorsement');
    expect(LEVEL1_ENDORSEMENT_KIND_REGISTRATION.store).toBe('level1Endorsement');
    expect(LEVEL1_ENDORSEMENT_TIER).toBe('low');
    const reg = new ReplicatedKindRegistry();
    reg.register(LEVEL1_ENDORSEMENT_KIND_REGISTRATION);
    expect(reg.getByStore('level1Endorsement')).toBeTruthy();
  });

  it('knows exactly the eight spec fields, and requires each one', () => {
    expect([...level1EndorsementStoreSchema.knownFields].sort()).toEqual(['activationRowId', 'agentId', 'deviceId', 'endorsedAt', 'endorsementSignature', 'keyFingerprint', 'presenceKey', 'presenceKeyHash']);
    const v = VECTORS.valid[0];
    const full: Record<string, unknown> = {};
    for (const k of LEVEL1_ENDORSEMENT_FIELDS) full[k] = v[k];
    expect(level1EndorsementStoreSchema.validate({ ...full, extra: 'x' }, ctx())).toEqual(full);
    for (const k of LEVEL1_ENDORSEMENT_FIELDS) {
      const missing = { ...full }; delete missing[k];
      expect(level1EndorsementStoreSchema.validate(missing, ctx()), k).toBeNull();
    }
  });

  it('rejects malformed shapes (and a newline that would change the signed lines)', () => {
    const base = VECTORS.valid[0];
    const bad: Array<Partial<Level1Endorsement>> = [
      { agentId: 'not-hex' }, { deviceId: 'a/b' }, { keyFingerprint: '6983c7a98387d347' }, { activationRowId: 'revocation:x' },
      { activationRowId: base.activationRowId.replace(base.deviceId, 'other-device') }, { presenceKeyHash: 'zz' },
      { endorsedAt: 'yesterday' }, { endorsedAt: '2026-12-03T22:14:05Z\nx' }, { presenceKey: 'not base64url!' }, { endorsementSignature: 'x'.repeat(200) },
    ];
    for (const over of bad) expect(parseLevel1Endorsement({ ...base, ...over }), JSON.stringify(over)).toBeNull();
  });
});

describe('the signed bytes (shared vectors)', () => {
  it('rebuilds each vector message, byte for byte', () => {
    expect(VECTORS.domain).toBe('instar-level1-endorse-v1');
    for (const v of VECTORS.valid) {
      expect(endorsementMessage(v)).toBe(v.message);
      expect(Buffer.from(endorsementMessage(v), 'utf8').toString('hex')).toBe(v.messageUtf8Hex);
      expect(keyHashOf(v.presenceKey)).toBe(v.presenceKeyHash);
      expect(deviceFingerprint(v.pairingPublicKey)).toBe(v.keyFingerprint);
    }
  });

  const ledgerFor = (v: { pairingPublicKey: string; deviceId: string }) => [activation(v.pairingPublicKey, v.deviceId, 'm_vector', '2026-12-01T00:00:00.000Z')];

  it('every valid vector verifies from the record and the ledger alone', () => {
    for (const v of VECTORS.valid) {
      const rows = ledgerFor(v);
      expect(ledgerRowId(rows[0])).toBe(v.activationRowId);
      expect(verifyLevel1Endorsement(parseLevel1Endorsement(v)!, { agentId: v.agentId, recordKey: v.deviceId, ledgerRows: rows }), v.name).toEqual({ ok: true });
    }
  });

  it('every invalid vector is refused for its stated reason', () => {
    for (const v of VECTORS.invalid) {
      const e = parseLevel1Endorsement(v);
      expect(e, v.name).not.toBeNull();
      expect(verifyLevel1Endorsement(e!, { agentId: v.agentId, recordKey: v.deviceId, ledgerRows: ledgerFor(v) }), v.name).toEqual({ ok: false, reason: v.reason });
    }
  });
});

describe('the verifying reader', () => {
  const D = 'c2a0c5a4-6f0e-4a55-9a51-0c3f4f8a1d11';
  const pairing = makeDevice();
  const presence = makeDevice();
  const row = activation(pairing.publicKey, D, 'm_a', '2026-12-01T10:00:00.000Z');

  it('replay: a second machine verifies an endorsement from replicated data alone, long after any challenge', () => {
    const r = rig();
    r.setLedger([row]);
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    const v = r.reader.read(D);
    expect(v.ok).toBe(true);
    expect(r.reader.readAll().get(D)?.ok).toBe(true);
  });

  it('nothing stored, or the store off, is unendorsed', () => {
    const r = rig();
    r.setLedger([row]);
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'none' });
    const off = rig({ storeOn: false });
    off.setLedger([row]);
    off.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    expect(off.reader.read(D)).toEqual({ ok: false, reason: 'none' });
    expect(off.reader.readAll().size).toBe(0);
  });

  it('a revoked activation row is ignored, including after the same key bytes are re-activated', () => {
    const r = rig();
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    r.setLedger([row, revocation(pairing.publicKey, D, 'm_a', '2026-12-02T09:00:00.000Z')]);
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'activation-revoked' });
    // The same key bytes activated again (another machine's row for the same pairing): still revoked.
    const again = activation(pairing.publicKey, D, 'm_b', '2026-12-02T10:00:00.000Z');
    r.setLedger([row, revocation(pairing.publicKey, D, 'm_a', '2026-12-02T09:00:00.000Z'), again]);
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'activation-revoked' });
    // Re-paired under a new device id: the old endorsement does not carry over; the new device needs its own.
    const D2 = 'd2b1c5a4-6f0e-4a55-9a51-0c3f4f8a1d22';
    const repaired = activation(pairing.publicKey, D2, 'm_b', '2026-12-02T11:00:00.000Z');
    r.setLedger([row, revocation(pairing.publicKey, D, 'm_a', '2026-12-02T09:00:00.000Z'), repaired]);
    expect(r.reader.read(D2)).toEqual({ ok: false, reason: 'none' });
    r.put('m_b', endorse(presence, repaired, '2026-12-02T11:05:00.000Z'));
    expect(r.reader.read(D2).ok).toBe(true);
  });

  it('an activation row that is no longer the device\'s current one is ignored (pairing-key replacement)', () => {
    const r = rig();
    const replacement = makeDevice();
    const newer = activation(replacement.publicKey, D, 'm_a', '2026-12-02T10:00:00.000Z');
    r.setLedger([row, newer]);
    expect(currentActivationKeyHash([row, newer], D)).toBe(newer.keyHash);
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'activation-not-current' });
    // An activation row the ledger does not hold at all.
    const unknown = rig();
    unknown.setLedger([newer]);
    unknown.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    expect(unknown.reader.read(D)).toEqual({ ok: false, reason: 'activation-unknown' });
  });

  it('a bad signature is ignored and the device stays unendorsed', () => {
    const r = rig();
    r.setLedger([row]);
    const good = endorse(presence, row, '2026-12-01T10:05:00.000Z');
    r.put('m_a', { ...good, endorsedAt: '2026-12-01T10:06:00.000Z' }); // the bytes changed after signing
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'bad-signature' });
    const other = makeDevice();
    r.put('m_a', { ...good, endorsementSignature: other.sign(endorsementMessage(good)) });
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'bad-signature' });
  });

  it('a fingerprint that is not the activated key\'s is ignored, even when correctly signed', () => {
    const r = rig();
    r.setLedger([row]);
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z', { keyFingerprint: deviceFingerprint(makeDevice().publicKey) }));
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'fingerprint-mismatch' });
  });

  it('a presence key that does not hash to presenceKeyHash, another agent, or another record key is ignored', () => {
    const r = rig();
    r.setLedger([row]);
    r.put('m_a', { ...endorse(presence, row, '2026-12-01T10:05:00.000Z'), presenceKeyHash: keyHashOf(makeDevice().publicKey) });
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'presence-key-hash-mismatch' });
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z', { agentId: 'f'.repeat(64) }));
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'wrong-agent' });
    const elsewhere = rig();
    elsewhere.setLedger([row]);
    elsewhere.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'), 'e3b1c5a4-6f0e-4a55-9a51-0c3f4f8a1d33');
    expect(elsewhere.reader.read('e3b1c5a4-6f0e-4a55-9a51-0c3f4f8a1d33')).toEqual({ ok: false, reason: 'wrong-device' });
  });

  it('fail closed: a newer invalid record wins over an older valid one, and nothing falls back to it', () => {
    const r = rig();
    r.setLedger([row]);
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    expect(r.reader.read(D).ok).toBe(true);
    const good = endorse(presence, row, '2026-12-01T10:07:00.000Z');
    r.put('m_b', { ...good, endorsedAt: '2026-12-01T10:08:00.000Z' }); // newer, from another machine, does not verify
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'bad-signature' });
    expect(r.reader.readAll().get(D)?.ok).toBe(false);
  });

  it('two machines endorsing at once resolve to one record, the latest', () => {
    const r = rig();
    const replacement = makeDevice();
    const newer = activation(replacement.publicKey, D, 'm_b', '2026-12-02T10:00:00.000Z');
    r.setLedger([row, newer]);
    r.put('m_a', endorse(presence, row, '2026-12-02T10:01:00.000Z'));
    r.put('m_b', endorse(presence, newer, '2026-12-02T10:01:00.000Z'));
    const v = r.reader.read(D);
    expect(v.ok).toBe(true);
    if (v.ok) { expect(v.endorsement.activationRowId).toBe(ledgerRowId(newer)); expect(v.divergence).toBe(true); }
    // A tap whose key does not match the winner is not covered.
    expect(endorsementCovers(v, { keyFingerprint: deviceFingerprint(pairing.publicKey), presenceKey: presence.publicKey })).toBe(false);
    expect(endorsementCovers(v, { keyFingerprint: deviceFingerprint(replacement.publicKey), presenceKey: presence.publicKey })).toBe(true);
  });

  it('presence-key rebinding: a re-enrolled presence key is not covered while the pairing key survives', () => {
    const r = rig();
    r.setLedger([row]);
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    const v = r.reader.read(D);
    const fp = deviceFingerprint(pairing.publicKey);
    expect(endorsementCovers(v, { keyFingerprint: fp, presenceKey: presence.publicKey })).toBe(true);
    const reEnrolled = makeDevice();
    expect(endorsementCovers(v, { keyFingerprint: fp, presenceKey: reEnrolled.publicKey })).toBe(false);
    expect(endorsementCovers(v, { keyFingerprint: fp, presenceKey: null })).toBe(false);
    // The next Face ID endorsement with the new presence key covers it again.
    r.put('m_a', endorse(reEnrolled, row, '2026-12-01T11:00:00.000Z'));
    expect(endorsementCovers(r.reader.read(D), { keyFingerprint: fp, presenceKey: reEnrolled.publicKey })).toBe(true);
  });

  it('an unreadable ledger endorses nothing', () => {
    const r = rig();
    r.put('m_a', endorse(presence, row, '2026-12-01T10:05:00.000Z'));
    r.breakLedger();
    expect(r.reader.read(D)).toEqual({ ok: false, reason: 'ledger-unreadable' });
  });
});
