// safe-fs-allow: test file — temp dirs via mkdtemp/rm only.
// safe-git-allow: test file — no git calls.
/**
 * Integration (docs/specs/level1-everyday-answers.md §1, Multi-machine posture "The level1-endorsement kind"):
 * two machines, each with a real CoherenceJournal, ReplicatedRecordEmitter, ReplicatedPeerStreamReader,
 * ConflictStore, DroppedOriginRegistry and device-key ledger. Machine A's endorsement record (emitted here by the
 * test, standing in for the writer that arrives with row 5c) reaches B through the real JournalSyncApplier, and A's
 * machine-signed ledger row reaches B's ledger the way replication delivers it. B then verifies the endorsement from
 * that replicated data alone; a later revocation, or a newer record that does not verify, leaves B unendorsed.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { JournalSyncApplier } from '../../src/core/JournalSyncApplier.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { ConflictStore } from '../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../src/core/RollbackUnmerge.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { MobileDeviceKeyLedger, ledgerRowId, type ActivationRow } from '../../src/core/MobileDeviceKeyLedger.js';
import { deviceFingerprint, keyHashOf } from '../../src/core/MobileDeviceKeys.js';
import { signerKeyHashOf, type MachineKeyLookup, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import {
  LEVEL1_ENDORSEMENT_KIND_REGISTRATION, LEVEL1_ENDORSEMENT_RECORD_KIND, LEVEL1_ENDORSEMENT_STORE_KEY,
  buildLevel1EndorsementRecordData, endorsementMessage, type Level1Endorsement,
} from '../../src/core/Level1EndorsementReplicatedStore.js';
import { createLevel1EndorsementReader } from '../../src/server/level1EndorsementReader.js';
import { makeDevice } from '../helpers/mobileDevice.js';

const OP = 'tests/integration/level1-endorsement-replication.test.ts';
const AGENT = crypto.createHash('sha256').update('level1-integration-agent').digest('hex');
const HOST = 'echo.example.dev';

interface Machine {
  id: string; dir: string; journal: CoherenceJournal; ledger: MobileDeviceKeyLedger;
  emit: (e: Level1Endorsement) => string;
  reader: ReturnType<typeof createLevel1EndorsementReader>;
}

describe('level1-endorsement records across machines', () => {
  let root: string;
  const machines: Machine[] = [];
  const keys = new Map<string, { publicKey: string; hash: string }>();
  const keyLookup: MachineKeyLookup = (m, h) => { const k = keys.get(m); return k && k.hash === h ? { status: 'ok', publicKeyPem: k.publicKey } : { status: 'unknown' }; };

  beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'l1-endorse-int-')); machines.length = 0; keys.clear(); });
  afterEach(() => {
    for (const m of machines) { try { m.journal.close(); } catch { /* closed */ } }
    SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: OP });
  });

  function machine(id: string): Machine {
    const dir = path.join(root, id);
    fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
    const registry = new ReplicatedKindRegistry();
    registry.register(LEVEL1_ENDORSEMENT_KIND_REGISTRATION);
    const journal = new CoherenceJournal({ stateDir: dir, machineId: id, flushIntervalMs: 1_000_000 });
    journal.open();
    journal.setReplicatedKindRegistry(registry);
    const streams = new ReplicatedPeerStreamReader({ stateDir: dir, registry, selfMachineId: id, autoRebuild: true });
    const stores = () => ({ [LEVEL1_ENDORSEMENT_STORE_KEY]: { enabled: true } });
    let t = Date.now();
    const emitter = new ReplicatedRecordEmitter({
      journal, clock: new HybridLogicalClock({ node: id, now: () => (t += 1) }), registry, origin: id, stores,
      loadWitness: (store, recordKey) => streams.loadWitness(store, recordKey),
    });
    const kp = generateSigningKeyPair();
    const hash = signerKeyHashOf(kp.publicKey);
    keys.set(id, { publicKey: kp.publicKey, hash });
    const signer: MachineSigner = { machineId: () => id, signerKeyHash: () => hash, sign: (p) => ({ machineId: id, signerKeyHash: hash, sig: edSign(p, kp.privateKey) }) };
    const ledger = new MobileDeviceKeyLedger({ stateDir: dir, signer, keyLookup });
    const reader = createLevel1EndorsementReader({
      registry, stores, streams,
      droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
      conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
      agentId: () => AGENT,
      ledgerRows: () => ledger.rows(),
    });
    const emit = (e: Level1Endorsement) => { const r = emitter.emit(LEVEL1_ENDORSEMENT_STORE_KEY, e.deviceId, buildLevel1EndorsementRecordData(e)); journal.flush(); return r.outcome; };
    const m = { id, dir, journal, ledger, emit, reader };
    machines.push(m);
    return m;
  }

  const carry = (from: Machine, to: Machine) => {
    from.journal.flush();
    const entries = from.journal.readTail(LEVEL1_ENDORSEMENT_RECORD_KIND as never, 10_000).entries.sort((x, y) => x.seq - y.seq);
    const reg = new ReplicatedKindRegistry(); reg.register(LEVEL1_ENDORSEMENT_KIND_REGISTRATION);
    return new JournalSyncApplier({ stateDir: to.dir, replicatedRegistry: reg }).apply(from.id, [{ kind: LEVEL1_ENDORSEMENT_RECORD_KIND as never, incarnation: `${from.id}-1`, entries }]);
  };

  /** A's phone pairing activates on A; the machine-signed row reaches B as ledger replication delivers it. */
  function pairOnA(A: Machine, B: Machine) {
    const pairing = makeDevice();
    const presence = makeDevice();
    const deviceId = crypto.randomUUID();
    const row = A.ledger.recordActivation({ id: deviceId, publicKey: pairing.publicKey, host: HOST } as never, 'telegram-dm', '2026-12-01T10:00:00.000Z') as ActivationRow;
    expect(row).toBeTruthy();
    expect(B.ledger.ingestReplicated(row)).toBe('accepted');
    const fields = { agentId: AGENT, deviceId, keyFingerprint: deviceFingerprint(pairing.publicKey), activationRowId: ledgerRowId(row), endorsedAt: '2026-12-01T10:05:00.000Z' };
    const endorsement: Level1Endorsement = { ...fields, presenceKey: presence.publicKey, presenceKeyHash: keyHashOf(presence.publicKey), endorsementSignature: presence.sign(endorsementMessage(fields)) };
    return { pairing, presence, deviceId, row, endorsement };
  }

  it('an endorsement emitted on A is read and verified on B from replicated data alone', () => {
    const A = machine('m_a'); const B = machine('m_b');
    const p = pairOnA(A, B);
    expect(B.reader.read(p.deviceId)).toEqual({ ok: false, reason: 'none' });

    expect(A.emit(p.endorsement)).toBe('emitted');
    expect(A.reader.read(p.deviceId).ok).toBe(true);
    expect(carry(A, B)).toMatchObject({ forgedEntries: 0, invalidEntries: 0 });

    const v = B.reader.read(p.deviceId);
    expect(v).toMatchObject({ ok: true, endorsement: { deviceId: p.deviceId, keyFingerprint: deviceFingerprint(p.pairing.publicKey) } });
    expect(B.reader.readAll().get(p.deviceId)?.ok).toBe(true);

    // A revocation that reaches B later leaves the device unendorsed there.
    const rev = A.ledger.recordRevocation({ id: p.deviceId, publicKey: p.pairing.publicKey } as never, '2026-12-02T09:00:00.000Z');
    expect(B.ledger.ingestReplicated(rev)).toBe('accepted');
    expect(B.reader.read(p.deviceId)).toEqual({ ok: false, reason: 'activation-revoked' });
  });

  it('a newer record from A that does not verify makes B fail closed, with the older valid one still in the journal', () => {
    const A = machine('m_a'); const B = machine('m_b');
    const p = pairOnA(A, B);
    expect(A.emit(p.endorsement)).toBe('emitted');
    carry(A, B);
    expect(B.reader.read(p.deviceId).ok).toBe(true);

    expect(A.emit({ ...p.endorsement, endorsedAt: '2026-12-01T10:09:00.000Z' })).toBe('emitted'); // bytes changed after signing
    expect(carry(A, B)).toMatchObject({ forgedEntries: 0, invalidEntries: 0 });
    expect(B.reader.read(p.deviceId)).toEqual({ ok: false, reason: 'bad-signature' });
  });
});
