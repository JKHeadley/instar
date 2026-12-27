// safe-fs-allow: test file — SafeFsExecutor used for tmpdir cleanup.
// safe-git-allow: test file — no git calls.
/**
 * Tier-3 E2E "feature is alive" test for the reading side of Level 1 (docs/specs/level1-everyday-answers.md): the
 * By parser accepts device and telegram, and the level1-endorsement kind is registered and readable. The phone's
 * way through the real server is in phone-work-cards-alive.test.ts, so AgentServer is not started: this drives the
 * production pieces as server.ts wires them — the kind registration server.ts imports, the production state-sync
 * store resolution (resolveFinalStateSyncStores), a real CoherenceJournal, ReplicatedRecordEmitter,
 * ReplicatedPeerStreamReader and device-key ledger, and the verifying reader — and checks that it is live where the
 * device-key ledger is live, dark where it is not, and that only the named places write either value.
 */
import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { CoherenceJournal } from '../../src/core/CoherenceJournal.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedPeerStreamReader } from '../../src/core/ReplicatedPeerStreamReader.js';
import { HybridLogicalClock } from '../../src/core/HybridLogicalClock.js';
import { ConflictStore } from '../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../src/core/RollbackUnmerge.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { resolveFinalStateSyncStores, type FinalStateSyncStoresInput } from '../../src/core/resolveStateSyncStores.js';
import { MobileDeviceKeyLedger, ledgerRowId, type ActivationRow } from '../../src/core/MobileDeviceKeyLedger.js';
import { deviceFingerprint, keyHashOf } from '../../src/core/MobileDeviceKeys.js';
import { signerKeyHashOf, type MachineSigner } from '../../src/core/AppRecordSignatures.js';
import { generateSigningKeyPair, sign as edSign } from '../../src/core/MachineIdentity.js';
import { workCardRecordStoreSchema, buildRecord } from '../../src/core/WorkCardStore.js';
import {
  LEVEL1_ENDORSEMENT_KIND_REGISTRATION, LEVEL1_ENDORSEMENT_STORE_KEY, buildLevel1EndorsementRecordData, endorsementMessage, type Level1Endorsement,
} from '../../src/core/Level1EndorsementReplicatedStore.js';
import { createLevel1EndorsementReader } from '../../src/server/level1EndorsementReader.js';
import { makeDevice } from '../helpers/mobileDevice.js';

const ROOT = path.resolve(__dirname, '../..');
const AGENT = crypto.createHash('sha256').update('level1-e2e-agent').digest('hex');
const tmpDirs: string[] = [];
afterAll(() => { for (const d of tmpDirs) SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/e2e/level1-reader-release-alive.test.ts' }); });

function storesFor(appNativeOn: boolean, journal: unknown) {
  const input: FinalStateSyncStoresInput = {
    _stateSyncStoresBase: undefined, coherenceJournal: journal, config: { monitoring: {} } as never,
    _appNativeOn: appNativeOn, _appUnreadOn: false, _accountFollowMeEnabled: false, _pinReplicateEnabled: false,
    _staleOwnerReleaseResolved: false, _chiefOfStaffStoreOn: false, _workBoardOn: false, _projectAppsOn: false,
    _projectAppsCustomOn: false, _suggestionDecisionsOn: false, _ownedRepoOn: false, _telegramTopicNamesOn: false,
  };
  return resolveFinalStateSyncStores(input);
}

function boot(appNativeOn: boolean) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l1-reader-e2e-')); tmpDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'state'), { recursive: true });
  const registry = new ReplicatedKindRegistry();
  registry.register(LEVEL1_ENDORSEMENT_KIND_REGISTRATION); // as server.ts does at boot
  const journal = new CoherenceJournal({ stateDir: dir, machineId: 'm1', flushIntervalMs: 1_000_000 });
  journal.open(); journal.setReplicatedKindRegistry(registry);
  const resolved = storesFor(appNativeOn, journal);
  const stores = () => resolved;
  const streams = new ReplicatedPeerStreamReader({ stateDir: dir, registry, selfMachineId: 'm1', autoRebuild: true });
  let t = Date.now();
  const emitter = new ReplicatedRecordEmitter({ journal, clock: new HybridLogicalClock({ node: 'm1', now: () => (t += 1) }), registry, origin: 'm1', stores, loadWitness: (s, k) => streams.loadWitness(s, k) });
  const kp = generateSigningKeyPair();
  const hash = signerKeyHashOf(kp.publicKey);
  const signer: MachineSigner = { machineId: () => 'm1', signerKeyHash: () => hash, sign: (p) => ({ machineId: 'm1', signerKeyHash: hash, sig: edSign(p, kp.privateKey) }) };
  const ledger = new MobileDeviceKeyLedger({ stateDir: dir, signer, keyLookup: () => ({ status: 'ok', publicKeyPem: kp.publicKey }) });
  const reader = createLevel1EndorsementReader({
    registry, stores, streams, droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
    conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }), agentId: () => AGENT, ledgerRows: () => ledger.rows(),
  });
  const pairing = makeDevice(); const presence = makeDevice();
  const deviceId = crypto.randomUUID();
  const row = ledger.recordActivation({ id: deviceId, publicKey: pairing.publicKey, host: 'echo.example.dev' } as never, 'telegram-dm', '2026-12-01T10:00:00.000Z') as ActivationRow;
  const fields = { agentId: AGENT, deviceId, keyFingerprint: deviceFingerprint(pairing.publicKey), activationRowId: ledgerRowId(row), endorsedAt: '2026-12-01T10:05:00.000Z' };
  const endorsement: Level1Endorsement = { ...fields, presenceKey: presence.publicKey, presenceKeyHash: keyHashOf(presence.publicKey), endorsementSignature: presence.sign(endorsementMessage(fields)) };
  const emit = () => { const r = emitter.emit(LEVEL1_ENDORSEMENT_STORE_KEY, deviceId, buildLevel1EndorsementRecordData(endorsement)); journal.flush(); return r.outcome; };
  return { journal, resolved, reader, deviceId, emit };
}

describe('Level 1 reader release E2E (feature is alive)', () => {
  it('server.ts registers the level1-endorsement kind at boot', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/commands/server.ts'), 'utf8');
    expect(src).toMatch(/import\('\.\.\/core\/Level1EndorsementReplicatedStore\.js'\)/);
    expect(src).toContain('replicatedKindRegistry.register(LEVEL1_ENDORSEMENT_KIND_REGISTRATION)');
  });

  it('where the device-key ledger replicates, the store is on and a record is readable and verified', () => {
    const b = boot(true);
    try {
      expect(b.resolved?.[LEVEL1_ENDORSEMENT_STORE_KEY]).toEqual({ enabled: true });
      expect(b.resolved?.mobileDeviceKeyLedger).toEqual({ enabled: true });
      expect(b.reader.read(b.deviceId)).toEqual({ ok: false, reason: 'none' });
      expect(b.emit()).toBe('emitted');
      expect(b.reader.read(b.deviceId)).toMatchObject({ ok: true, endorsement: { deviceId: b.deviceId } });
    } finally { b.journal.close(); }
  });

  it('where it does not, the store stays dark: nothing emits and nothing reads', () => {
    const b = boot(false);
    try {
      expect(b.resolved?.[LEVEL1_ENDORSEMENT_STORE_KEY]).toBeUndefined();
      expect(b.emit()).not.toBe('emitted');
      expect(b.reader.read(b.deviceId)).toEqual({ ok: false, reason: 'none' });
    } finally { b.journal.close(); }
  });

  it('a work-card record carrying a device or telegram proof is accepted by the live schema', () => {
    for (const proof of ['device', 'telegram']) {
      const h = { physical: Date.now(), logical: 0, node: 'm1' };
      const d = buildRecord('tap', 'wc_0123456789abcdef', { at: new Date().toISOString(), by: { kind: 'person', personKey: 'justin', proof }, action: 'hold' })(h, 'm1');
      expect(workCardRecordStoreSchema.validate(d!, { countDroppedField: () => {}, countJailReject: () => {} } as never), proof).not.toBeNull();
    }
  });

  it('server.ts gives the phone routes the endorsements, and no other source writes a level 1 proof or endorsement', () => {
    const boot = fs.readFileSync(path.join(ROOT, 'src/commands/server.ts'), 'utf8');
    expect(boot).toContain('server.mobilePairing.endorsements = _endorsements');
    const svc = fs.readFileSync(path.join(ROOT, 'src/core/WorkBoardService.ts'), 'utf8');
    // The person arm is exactly PersonWriteBy: no inline person arm and no By/ByProof arm (comments ignored).
    const principal = svc.match(/export type WorkPrincipal\s*=([\s\S]*?)\n(?:\n|export )/)?.[1]
      ?.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(principal).toMatch(/\|\s*PersonWriteBy\s*;\s*$/);
    expect(principal).not.toMatch(/'person'/);
    expect(principal).not.toMatch(/\bBy(?:Proof)?\b/);
    // tsc enforces the exact proof set (catches aliases too); this keeps that compile-time guard from being removed.
    expect(svc).toContain("export const WORK_PRINCIPAL_PERSON_PROOF_IS_NARROW: ExactlyEqual<Extract<WorkPrincipal, { kind: 'person' }>['proof'], 'pin' | 'presence' | 'telegram' | 'device'> = true;");
    const store = fs.readFileSync(path.join(ROOT, 'src/core/WorkCardStore.ts'), 'utf8');
    const writer = store.match(/export type PersonWriteBy\s*=\s*\{([^}]+)\};/)?.[1];
    expect(writer).toMatch(/(?:^|;)\s*proof:\s*'pin'\s*\|\s*'presence'\s*\|\s*'telegram'\s*\|\s*'device'\s*;/);
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { walk(p); continue; }
        if (!p.endsWith('.ts')) continue;
        const rel = path.relative(ROOT, p).split(path.sep).join('/');
        const src = fs.readFileSync(p, 'utf8');
        // A work-card or principal value stamped with a Level 1 proof (type unions like `proof: 'telegram' | 'pin'` do not match).
        // The owner's tap under a Telegram message is the one writer of `telegram`; `device` comes only from the phone routes' own check.
        const allowed = rel === 'src/server/workCardTelegramTap.ts' ? /proof:\s*'device'\s*[,}]/ : /proof:\s*'(device|telegram)'\s*[,}]/;
        const decidesIt = rel === 'src/server/everydayPhoneTap.ts' || rel === 'src/server/mobilePermissionsRoutes.ts';
        if (!decidesIt && allowed.test(src)) offenders.push(`${rel} (proof literal)`);
        if (rel === 'src/core/Level1EndorsementReplicatedStore.ts' || rel === 'src/server/level1EndorsementReader.ts') continue;
        // Only the store (definition) and the reader may name the endorsement store; any other mention is a writer.
        if (/buildLevel1EndorsementRecordData|LEVEL1_ENDORSEMENT_STORE_KEY|['"`]level1Endorsement['"`]/.test(src)) offenders.push(rel);
      }
    };
    walk(path.join(ROOT, 'src'));
    expect(offenders).toEqual([]);
  });
});
