// safe-fs-allow: test fixture teardown uses SafeFsExecutor.safeRmSync on tmp dirs only.
/**
 * Rollout step 5b (docs/specs/threadline-standalone-pairing.md D9/D11): the pairing method
 * as a sixth replicated field, the merge rule, inheritance wired on merge (gated), the
 * upgrade migration, and mixed-version behaviour. The merge tests run the real substrate:
 * CoherenceJournal (own stream), JournalSyncApplier (peer apply + commit observer),
 * ReplicatedPeerStreamReader, the no-clobber union reader, and AgentTrustManager.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { isAcceptableIdentityKey } from '@sagemindai/threadline-core';
import { generateIdentityKeyPair } from '../../../src/threadline/ThreadlineCrypto.js';

import {
  THREADLINE_PAIRING_KIND_REGISTRATION,
  THREADLINE_PAIRING_RECORD_KIND,
  THREADLINE_PAIRING_STORE_KEY,
  THREADLINE_PAIRING_STORE_KNOWN_FIELDS,
  REPLICATED_PAIRING_STATE,
  addPairingMethodWitnesses,
  buildThreadlinePairingRecordData,
  buildThreadlinePairingTombstoneData,
  deriveThreadlinePairingRecordKey,
  revokedPairings,
  evaluateInheritedVerification,
  pairingResultToOriginRecord,
  threadlinePairingRecordStoreSchema,
  type MergedPairingView,
  type VerifiedPairingResult,
} from '../../../src/core/ThreadlinePairingReplicatedStore.js';
import { ReplicatedKindRegistry, validateReplicatedEnvelope } from '../../../src/core/ReplicatedRecordEnvelope.js';
import { CoherenceJournal, type JournalEntry } from '../../../src/core/CoherenceJournal.js';
import { JournalSyncApplier, type ApplyBatchStream } from '../../../src/core/JournalSyncApplier.js';
import { ReplicatedPeerStreamReader } from '../../../src/core/ReplicatedPeerStreamReader.js';
import { ReplicatedRecordEmitter } from '../../../src/core/ReplicatedRecordEmitter.js';
import { ConflictStore } from '../../../src/core/ConflictStore.js';
import { DroppedOriginRegistry } from '../../../src/core/RollbackUnmerge.js';
import type { HlcTimestamp } from '../../../src/core/HybridLogicalClock.js';
import type { OriginRecord } from '../../../src/core/UnionReader.js';
import { AgentTrustManager } from '../../../src/threadline/AgentTrustManager.js';
import { MessageEncryptor, deriveX25519PublicKey } from '../../../src/threadline/client/MessageEncryptor.js';
import { ThreadlineClient, ENCRYPT_TO_LOOKUP_FAILED } from '../../../src/threadline/client/ThreadlineClient.js';
import * as pinModule from '../../../src/threadline/encryptToPinned.js';
import { createEncryptToPinnedResolver, createEncryptToPinnedCounters, type EncryptToPinnedMode } from '../../../src/threadline/encryptToPinned.js';
import { assertCanShareCredential } from '../../../src/threadline/CredentialShareGate.js';
import {
  applyReplicatedPairingInheritance,
  attachThreadlinePairingReplication,
  isThreadlinePairingReplicationEnabled,
  type PairingReplicationWiring,
} from '../../../src/threadline/pairingReplicationWiring.js';
import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';

const SELF = 'm_self';
const PEER_A = 'm_peer_a';
const PEER_C = 'm_peer_c';
const VERIFIED_AT = '2026-10-01T12:00:00.000Z';
const ENFORCE: EncryptToPinnedMode = { enabled: true, dryRun: false };
const GATE_ON = { multiMachine: { stateSync: { threadlinePairing: { enabled: true, dryRun: true } } } };
const GATE_OFF = { multiMachine: { stateSync: { threadlinePairing: { enabled: false, dryRun: true } } } };

const peer = () => {
  // A real Ed25519 key: random bytes are often not a curve point, which pinning refuses (SEC-16, #2229).
  const key = generateIdentityKeyPair().publicKey.toString('hex');
  return { key, fp: key.slice(0, 32) };
};
const hlc = (physical: number, node: string, logical = 0): HlcTimestamp => ({ physical, logical, node });
const result = (p: { key: string; fp: string }, over: Partial<VerifiedPairingResult> = {}): VerifiedPairingResult => ({
  peerFp: p.fp, peerIdentityPub: p.key, state: REPLICATED_PAIRING_STATE, verifiedAt: VERIFIED_AT, verifiedOnMachine: PEER_A, ...over,
});
function view(p: { key: string; fp: string }, origin: string, method?: unknown, conflicted = false): MergedPairingView {
  const data = buildThreadlinePairingRecordData({ result: result(p, { verifiedOnMachine: origin }), hlc: hlc(1000, origin), origin })!;
  if (method !== undefined) data.pairingMethod = method;
  return { recordKey: data.recordKey as string, origin, data, conflicted };
}
function schemaValidate(raw: Record<string, unknown>) {
  let dropped = 0;
  const out = threadlinePairingRecordStoreSchema.validate(raw, { countDroppedField: () => { dropped++; }, countJailReject: () => {} });
  return { out, dropped };
}

// ── 1. Schema ────────────────────────────────────────────────────────────

describe('the sixth field: pairingMethod', () => {
  const p = peer();
  const base = { op: 'put', peerFp: p.fp, peerIdentityPub: p.key, state: 'mutual-verified', verifiedAt: VERIFIED_AT, verifiedOnMachine: PEER_A };

  it('is a known field (six in total)', () => {
    expect(THREADLINE_PAIRING_STORE_KNOWN_FIELDS).toContain('pairingMethod');
    expect(THREADLINE_PAIRING_STORE_KNOWN_FIELDS).toHaveLength(6);
  });

  it('accepts invite and sas and keeps them', () => {
    for (const m of ['invite', 'sas']) {
      const { out, dropped } = schemaValidate({ ...base, pairingMethod: m });
      expect(out).not.toBeNull();
      expect(out!.pairingMethod).toBe(m);
      expect(dropped).toBe(0);
    }
  });

  it('an unknown value is treated as ABSENT, not a rejected record (counted as dropped)', () => {
    for (const bad of ['inherited', 'magic', '<x>', 5, null, true]) {
      const { out, dropped } = schemaValidate({ ...base, pairingMethod: bad });
      expect(out).not.toBeNull();
      expect(out).not.toHaveProperty('pairingMethod');
      expect(dropped).toBe(1);
    }
  });

  it('a missing value stays absent (the merge treats absent as sas)', () => {
    const { out, dropped } = schemaValidate(base);
    expect(out).not.toBeNull();
    expect(out).not.toHaveProperty('pairingMethod');
    expect(dropped).toBe(0);
    const d = evaluateInheritedVerification([view(p, PEER_A)], p.fp, undefined);
    expect(d).toMatchObject({ honor: true, pairingMethod: 'sas', pairingMethodKnown: false });
  });

  it('survives the full envelope validator (not dropped as unknown)', () => {
    let dropped = 0;
    const raw = { ...buildThreadlinePairingRecordData({ result: result(p, { pairingMethod: 'invite' }), hlc: hlc(1, PEER_A), origin: PEER_A })! };
    const env = validateReplicatedEnvelope(raw, threadlinePairingRecordStoreSchema, {
      bumpSchemaReject: () => {}, bumpDroppedField: () => { dropped++; }, bumpJailReject: () => {},
    });
    expect(env.ok).toBe(true);
    if (env.ok) expect(env.data.pairingMethod).toBe('invite');
    expect(dropped).toBe(0);
  });

  it('a tombstone may name the revoked key; a non-hex key is dropped and the revoke still stands', () => {
    const keyed = schemaValidate({ op: 'delete', deletedAt: VERIFIED_AT, peerIdentityPub: p.key });
    expect(keyed.out).toEqual({ deletedAt: VERIFIED_AT, peerIdentityPub: p.key });
    expect(keyed.dropped).toBe(0);
    const bad = schemaValidate({ op: 'delete', deletedAt: VERIFIED_AT, peerIdentityPub: '<zz>' });
    expect(bad.out).toEqual({ deletedAt: VERIFIED_AT });
    expect(bad.dropped).toBe(1);
    const built = buildThreadlinePairingTombstoneData({ peerFp: p.fp, hlc: hlc(1, SELF), origin: SELF, deletedAt: VERIFIED_AT, peerIdentityPub: p.key })!;
    expect(built.peerIdentityPub).toBe(p.key);
  });

  it('the sender includes invite|sas and omits anything else', () => {
    const withInvite = buildThreadlinePairingRecordData({ result: result(p, { pairingMethod: 'invite' }), hlc: hlc(1, SELF), origin: SELF })!;
    expect(withInvite.pairingMethod).toBe('invite');
    const withSas = buildThreadlinePairingRecordData({ result: result(p, { pairingMethod: 'sas' }), hlc: hlc(1, SELF), origin: SELF })!;
    expect(withSas.pairingMethod).toBe('sas');
    const bogus = buildThreadlinePairingRecordData({ result: result(p, { pairingMethod: 'inherited' as never }), hlc: hlc(1, SELF), origin: SELF })!;
    expect(bogus).not.toHaveProperty('pairingMethod');
    expect(pairingResultToOriginRecord(result(p, { pairingMethod: 'invite' }), SELF)!.data.pairingMethod).toBe('invite');
  });
});

// ── 2. Merge rule ────────────────────────────────────────────────────────

describe('merge rule: invite if ANY honoured view with the same single key says invite', () => {
  const p = peer();
  it('any invite → invite', () => {
    expect(evaluateInheritedVerification([view(p, PEER_A, 'sas', true), view(p, PEER_C, 'invite', true)], p.fp, undefined))
      .toMatchObject({ honor: true, pairingMethod: 'invite', pairingMethodKnown: true });
  });
  it('invite + absent (an older machine) → invite (mixed versions never downgrade)', () => {
    expect(evaluateInheritedVerification([view(p, PEER_A, 'invite', true), view(p, PEER_C, undefined, true)], p.fp, undefined))
      .toMatchObject({ honor: true, pairingMethod: 'invite', pairingMethodKnown: true });
  });
  it('all absent → sas, method not known', () => {
    expect(evaluateInheritedVerification([view(p, PEER_A), view(p, PEER_C)], p.fp, undefined))
      .toMatchObject({ honor: true, pairingMethod: 'sas', pairingMethodKnown: false });
  });
  it('sas only → sas, method known', () => {
    expect(evaluateInheritedVerification([view(p, PEER_A, 'sas')], p.fp, undefined))
      .toMatchObject({ honor: true, pairingMethod: 'sas', pairingMethodKnown: true });
  });
  it('different keys for the same fingerprint → no inheritance at all', () => {
    const other = { key: p.fp + 'c'.repeat(32), fp: p.fp };
    const d = evaluateInheritedVerification([view(p, PEER_A, 'invite', true), view(other, PEER_C, 'invite', true)], p.fp, undefined);
    expect(d.honor).toBe(false);
  });
});

describe('addPairingMethodWitnesses (sequential mixed versions)', () => {
  const p = peer();
  const rec = (origin: string, key: string, method?: 'invite' | 'sas', op: 'put' | 'delete' = 'put'): OriginRecord => {
    const recordKey = deriveThreadlinePairingRecordKey(p.fp)!;
    const data: Record<string, unknown> = op === 'put'
      ? { peerFp: p.fp, peerIdentityPub: key, state: REPLICATED_PAIRING_STATE, verifiedAt: VERIFIED_AT, verifiedOnMachine: origin, ...(method ? { pairingMethod: method } : {}) }
      : { deletedAt: VERIFIED_AT };
    return { origin, envelope: { recordKey, hlc: hlc(1000, origin), op, origin }, data };
  };

  it('a later record without the field does not hide an earlier invite from another origin (same key)', () => {
    const winner = view(p, PEER_C); // union winner: older machine, no field
    const all = [rec(PEER_C, p.key), rec(PEER_A, p.key, 'invite')];
    const views = addPairingMethodWitnesses([winner], () => all);
    expect(views).toHaveLength(2);
    expect(evaluateInheritedVerification(views, p.fp, undefined)).toMatchObject({ honor: true, pairingMethod: 'invite' });
  });

  it('never adds a witness for a different key, a tombstone, or a dropped origin', () => {
    const winner = view(p, PEER_C);
    const all = [rec(PEER_C, p.key), rec(PEER_A, 'dd'.repeat(32), 'invite'), rec('m_x', p.key, 'invite', 'delete'), rec('m_dropped', p.key, 'invite')];
    const views = addPairingMethodWitnesses([winner], () => all, new Set(['m_dropped']));
    expect(views).toHaveLength(1);
    expect(evaluateInheritedVerification(views, p.fp, undefined)).toMatchObject({ honor: true, pairingMethod: 'sas', pairingMethodKnown: false });
  });
});

// ── 3. Inheritance on merge (real substrate) ─────────────────────────────

describe('inheritance wired on merge', () => {
  let dir: string;
  let journal: CoherenceJournal;
  let applier: JournalSyncApplier;
  let reader: ReplicatedPeerStreamReader;
  let registry: ReplicatedKindRegistry;
  let trust: AgentTrustManager;
  let wiring: PairingReplicationWiring | null;
  const seq: Record<string, number> = {};

  let tick = 5000;
  /** The server's attach call, verbatim in shape: real journal-backed emitter, real streams. */
  function makeWiring(config: unknown): PairingReplicationWiring | null {
    return attachThreadlinePairingReplication({
      config: config as never,
      trust,
      emitter: new ReplicatedRecordEmitter({
        journal,
        clock: { tick: () => hlc(++tick, SELF) },
        registry,
        origin: SELF,
        stores: () => ({ threadlinePairing: { enabled: true } }),
        loadWitness: (store, rk) => reader.loadWitness(store, rk),
      }),
      ownOrigin: SELF,
      registry,
      stores: { threadlinePairing: { enabled: true } },
      streams: reader,
      droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
      conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
    });
  }

  function applyEntry(origin: string, data: Record<string, unknown>): void {
    seq[origin] = (seq[origin] ?? 0) + 1;
    const entry: JournalEntry = { seq: seq[origin], ts: new Date(2026, 9, 1).toISOString(), machine: origin, kind: THREADLINE_PAIRING_RECORD_KIND, data };
    const batch: ApplyBatchStream[] = [{ kind: THREADLINE_PAIRING_RECORD_KIND, incarnation: `inc-${origin}`, entries: [entry] }];
    applier.apply(origin, batch);
  }

  /** A peer machine's record arrives through the real applier; the commit observer is the merge hook. */
  function applyPeer(origin: string, p: { key: string; fp: string }, physical: number, method?: 'invite' | 'sas', observed?: number): void {
    applyEntry(origin, buildThreadlinePairingRecordData({
      result: result(p, { verifiedOnMachine: origin, pairingMethod: method }), hlc: hlc(physical, origin), origin,
      ...(observed !== undefined ? { observed: hlc(observed, 'witness') } : {}),
    })!);
  }

  /** A peer machine's revoke (tombstone) arrives through the real applier. */
  function applyRevoke(origin: string, p: { key: string; fp: string }, physical: number, opts: { observed?: number; keyed?: boolean } = {}): void {
    applyEntry(origin, buildThreadlinePairingTombstoneData({
      peerFp: p.fp, hlc: hlc(physical, origin), origin, deletedAt: VERIFIED_AT,
      ...(opts.keyed === false ? {} : { peerIdentityPub: p.key }),
      ...(opts.observed !== undefined ? { observed: hlc(opts.observed, 'witness') } : {}),
    })!);
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pairing-merge-'));
    registry = new ReplicatedKindRegistry();
    registry.register(THREADLINE_PAIRING_KIND_REGISTRATION);
    journal = new CoherenceJournal({ stateDir: dir, machineId: SELF, flushIntervalMs: 1_000_000 });
    journal.open();
    journal.setReplicatedKindRegistry(registry);
    applier = new JournalSyncApplier({ stateDir: dir, replicatedRegistry: registry });
    reader = new ReplicatedPeerStreamReader({ stateDir: dir, registry, selfMachineId: SELF, autoRebuild: false });
    trust = new AgentTrustManager({ stateDir: dir, machineId: SELF });
    wiring = null;
    // The server's observer: index first, then the merge hook (null unless the gate is on).
    applier.setReplicatedRecordCommitObserver((_s, kind, entries) => {
      reader.observeCommittedEntries(kind, entries);
      wiring?.onRecordsCommitted(kind);
    });
    for (const k of Object.keys(seq)) delete seq[k];
    tick = 5000;
  });
  afterEach(() => {
    if (vi.isFakeTimers()) vi.useRealTimers();
    try { journal.close(); } catch { /* best effort */ }
    trust.flush();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/pairing-replication-merge.test.ts' });
  });

  function machines(invited = peer(), standby = false, second?: crypto.KeyObject) {
    expect(pinModule).toHaveProperty('InvitePins');
    const otherDir = path.join(dir, 'origin');
    fs.mkdirSync(path.join(otherDir, 'threadline'), { recursive: true });
    const origin = new AgentTrustManager({ stateDir: otherDir, machineId: PEER_A });
    expect(origin.markInviteVerified(invited.fp, { peerIdentityPub: invited.key, via: 'fixture' })).toBe(true);
    origin.flush();
    const switches = { send: undefined as boolean | undefined, receive: undefined as boolean | undefined,
      allow: true, active: true, now: Date.now() };
    const pair = crypto.generateKeyPairSync('ed25519');
    const common = {
      active: (id: string) => id === SELF || (switches.active && id === PEER_A) || (!!second && id === PEER_C),
      now: () => switches.now,
      sign: (text: string) => crypto.sign(null, Buffer.from(text), pair.privateKey).toString('base64'),
      verify: (id: string, text: string, sig: string) => {
        const key = id === PEER_A ? pair.publicKey : id === PEER_C ? second : undefined;
        return !!key && crypto.verify(null, Buffer.from(text), key, Buffer.from(sig, 'base64'));
      },
    };
    const restartOrigin = (list: AgentTrustManager | undefined) =>
      new pinModule.InvitePins({ ...common, self: PEER_A, trust: list, stateDir: otherDir,
        enabled: () => switches.send, allowed: () => true });
    const sender = restartOrigin(origin);
    const restart = () => new pinModule.InvitePins({ ...common, self: SELF, trust, stateDir: dir,
      enabled: () => switches.receive, allowed: () => switches.allow });
    const receiver = standby ? new pinModule.InvitePins({ ...common, self: SELF, trust: undefined, stateDir: dir,
      enabled: () => switches.receive, allowed: () => switches.allow }) : restart();
    const sync = async (target = receiver, source = sender) => {
      const offer = target.begin(PEER_A)!;
      await target.receive(PEER_A, offer, source.advertise(SELF, offer), async page => source.serve(SELF, page));
    };
    return { sender, receiver, invited, origin, switches, sync, restart, restartOrigin, verify: common.verify };
  }

  it('a relay successor can use a delayed invite pin without inheriting trust when sharing is unset', async () => {
    const probe = peer();
    const send = createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE,
      counters: createEncryptToPinnedCounters(), outboundInvite: fp => fp === probe.fp ? Buffer.from(probe.key, 'hex') : null });
    expect(send(probe.fp, 'send')).toEqual(Buffer.from(probe.key, 'hex'));
    const { receiver, invited, sync, sender, switches } = machines();
    const resolve = createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE,
      counters: createEncryptToPinnedCounters(), outboundInvite: fp => receiver.resolve(fp) });
    expect(resolve(invited.fp, 'send')).toBeNull();
    const offer = receiver.begin(PEER_A)!;
    await receiver.receive(PEER_A, offer, sender.advertise(SELF, offer), async () => undefined);
    expect(receiver.health()).toMatchObject({ state: 'degraded', missing: 1 });
    expect(resolve(invited.fp, 'send')).toBeNull();
    expect(resolve(peer().fp, 'send')).toBeNull();
    await sync();
    expect(resolve(invited.fp, 'send')).toEqual(Buffer.from(invited.key, 'hex'));
    expect(receiver.health()).toMatchObject({ state: 'covered', missing: 0 });
    expect(resolve(invited.fp, 'check')).toBeNull();
    switches.receive = true;
    wiring = makeWiring(GATE_ON);
    await sync();
    expect(resolve(invited.fp, 'send')).toEqual(Buffer.from(invited.key, 'hex'));
    expect(trust.getProfileByFingerprint(invited.fp)).toBeNull();
    expect(reader.listRecordKeys(THREADLINE_PAIRING_STORE_KEY)).toHaveLength(0);
  });

  it('two old polls and an unsolicited pull disclose no invite while ordinary records progress', () => {
    const { sender, receiver, invited, switches } = machines();
    for (let i = 0; i < 2; i++) {
      expect(sender.advertise(SELF)).toBeUndefined();
      const other = peer();
      applyPeer(PEER_A, other, 1000 + i, 'sas');
      expect(reader.listRecordKeys(THREADLINE_PAIRING_STORE_KEY)).toHaveLength(i + 1);
    }
    const offer = receiver.begin(PEER_A)!;
    expect(sender.serve(SELF, { offer, token: 'absent', offset: 0 })).toBeUndefined();
    const ticket = sender.advertise(SELF, offer)!;
    expect(JSON.stringify(ticket)).not.toContain(invited.key);
    const page = { offer: receiver.begin(PEER_A)!, token: ticket.token, offset: 0 };
    expect(sender.serve(PEER_C, page)).toBeUndefined();
    expect(sender.serve(SELF, page)).toEqual([invited.key]);
    switches.send = false;
    expect(sender.serve(SELF, page)).toBeUndefined();
    expect(sender.advertise(SELF, offer)).toBeUndefined();
    switches.send = undefined;
    switches.now += 16_000;
    expect(sender.advertise(SELF, offer)).toBeUndefined();
    switches.receive = false;
    expect(receiver.begin(PEER_A)).toBeUndefined();
  });

  it('a refusal before receipt or use invalidates evidence until a fresh exchange', async () => {
    const { receiver, sender, switches, sync, invited } = machines();
    const tampered = receiver.begin(PEER_A)!;
    await receiver.receive(PEER_A, tampered, sender.advertise(SELF, tampered), async () => [peer().key]);
    expect(receiver.resolve(invited.fp)).toBeNull();
    const offer = receiver.begin(PEER_A)!;
    await receiver.receive(PEER_A, offer, sender.advertise(SELF, offer), async page => {
      const keys = sender.serve(SELF, page);
      switches.allow = false;
      return keys;
    });
    switches.allow = true;
    expect(receiver.resolve(invited.fp)).toBeNull();
    await sync();
    expect(receiver.resolve(invited.fp)).toEqual(Buffer.from(invited.key, 'hex'));
    switches.allow = false;
    expect(receiver.resolve(invited.fp)).toBeNull();
    switches.allow = true;
    expect(receiver.resolve(invited.fp)).toBeNull();
    await sync();
    switches.active = false;
    expect(receiver.resolve(invited.fp)).toBeNull();
    switches.active = true;
    expect(receiver.resolve(invited.fp)).toBeNull();
    await sync();
    expect(receiver.resolve(invited.fp)).toEqual(Buffer.from(invited.key, 'hex'));
  });

  function ordinaryClient(resolve: ReturnType<typeof createEncryptToPinnedResolver>) {
    const client = new ThreadlineClient({ acquireAllowed: () => true, name: 'fixture', stateDir: dir });
    client.setEncryptToResolver(resolve);
    const sent: unknown[] = [];
    Object.assign(client, { identity: { fingerprint: 'fixture' }, relayClient: { sendMessage: (e: unknown) => sent.push(e) } });
    return { client, sent };
  }

  it('disabled sharing leaves ordinary delivery available and reports missing coverage while withdrawals still refuse', async () => {
    const { receiver, switches, origin, sync, invited } = machines();
    const other = peer();
    expect(origin.markInviteVerified(other.fp, { peerIdentityPub: other.key, via: 'fixture' })).toBe(true);
    await sync();
    expect(origin.markVerificationFailed(invited.fp, 'withdrawn')).toBe(true);
    await sync();
    switches.receive = false;
    const { client, sent } = ordinaryClient(createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE,
      counters: createEncryptToPinnedCounters(), outboundInvite: fp => receiver.resolve(fp) }));
    client.sendAuto(other.fp, 'ordinary');
    expect(() => client.sendAuto(invited.fp, 'blocked')).toThrow();
    expect(sent).toHaveLength(1);
    expect(receiver.health()).toMatchObject({ state: 'degraded', missing: 1, withdrawn: 1 });
    switches.receive = undefined;
    expect(receiver.resolve(other.fp)).toBeNull();
    await sync();
    expect(receiver.resolve(other.fp)).toEqual(Buffer.from(other.key, 'hex'));
    expect(receiver.resolve(invited.fp)).toBe(false);
  });

  it('a signed standby reply preserves an existing pin until origin opt-out and cannot restore it', async () => {
    const { sync, restart, restartOrigin, switches, invited, verify } = machines(peer(), true);
    await sync();
    const holder = restart();
    const standby = restartOrigin(undefined);
    const offer = holder.begin(PEER_A)!;
    const reply = standby.advertise(SELF, offer)!;
    expect(reply).toMatchObject({ token: 'cannot-say', marks: [], offer });
    const text = JSON.stringify(['threadline-invite-pin/v1', PEER_A, SELF, offer, reply.token, []]);
    expect(verify(PEER_A, text, reply.signature)).toBe(true);
    const pull = vi.fn(async () => undefined);
    await holder.receive(PEER_A, offer, reply, pull);
    expect(pull).not.toHaveBeenCalled();
    expect(holder.resolve(invited.fp)).toEqual(Buffer.from(invited.key, 'hex'));
    switches.send = false;
    await sync(holder, standby);
    expect(holder.resolve(invited.fp)).toBeNull();
    switches.send = undefined;
    await sync(holder, standby);
    expect(holder.resolve(invited.fp)).toBeNull();
    await sync(holder);
    expect(holder.resolve(invited.fp)).toEqual(Buffer.from(invited.key, 'hex'));
    const current = holder.begin(PEER_A)!;
    await holder.receive(PEER_A, current, { ...reply, offer: current }, pull);
    expect(holder.resolve(invited.fp)).toBeNull();
    await sync(holder);
    expect(holder.resolve(invited.fp)).toEqual(Buffer.from(invited.key, 'hex'));
    await holder.receive(PEER_A, holder.begin(PEER_A)!, reply, pull);
    expect(holder.resolve(invited.fp)).toBeNull();
  });

  function failDecisions() {
    const rename = fs.renameSync;
    return vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (String(to).endsWith('outbound-invite-decisions.json')) throw new Error('fixture write failed');
      rename(from, to);
    });
  }

  it('a publication waits for a durable retry so a cleared profile still withdraws after restart', async () => {
    const { sender, receiver, origin, invited, sync, restartOrigin } = machines();
    const failed = failDecisions();
    try {
      expect(sender.advertise(SELF, receiver.begin(PEER_A)!)).toBeUndefined();
      expect(sender.health().state).toBe('degraded');
    } finally { failed.mockRestore(); }
    await sync();
    expect(receiver.resolve(invited.fp)).toEqual(Buffer.from(invited.key, 'hex'));
    const empty = vi.spyOn(origin, 'listProfiles').mockReturnValue([]);
    try { await sync(receiver, restartOrigin(origin)); }
    finally { empty.mockRestore(); }
    expect(receiver.resolve(invited.fp)).toBe(false);
  });

  it('a failed withdrawal write retires the old page across restart and retries unchanged decisions', async () => {
    const { receiver, origin, invited, sync, sender, restart } = machines();
    await sync();
    expect(receiver.resolve(invited.fp)).toEqual(Buffer.from(invited.key, 'hex'));
    expect(origin.markVerificationFailed(invited.fp, 'withdrawn')).toBe(true);
    origin.flush();
    expect(sender.advertise(SELF, receiver.begin(PEER_A)!)!.marks[0].withdrawn).toBe(true);
    const failed = failDecisions();
    try {
      await sync();
      expect(receiver.resolve(invited.fp)).toBe(false);
      expect(receiver.resolve(peer().fp)).toBeNull();
      expect(receiver.health().state).toBe('degraded');
    } finally { failed.mockRestore(); }
    const again = restart();
    expect(again.resolve(invited.fp)).toBe(false);
    await sync(again);
    expect(again.health().state).toBe('withdrawn');
    fs.writeFileSync(path.join(dir, 'threadline', 'outbound-invite-marks.json'), '{');
    expect(restart().resolve(invited.fp)).toBe(false);
  });

  it('a failed page rename during opt-out invalidates only that origin across restart until fresh delivery', async () => {
    const pair = crypto.generateKeyPairSync('ed25519');
    const { receiver, invited, switches, sync, restart, restartOrigin } = machines(peer(), false, pair.publicKey);
    const other = peer();
    const stateDir = path.join(dir, 'second');
    fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
    const list = new AgentTrustManager({ stateDir, machineId: PEER_C });
    expect(list.markInviteVerified(other.fp, { peerIdentityPub: other.key, via: 'fixture' })).toBe(true);
    list.flush();
    const second = new pinModule.InvitePins({ stateDir, self: PEER_C, trust: list,
      enabled: () => undefined, allowed: () => true, active: id => id === SELF || id === PEER_C,
      now: () => switches.now, verify: () => false,
      sign: text => crypto.sign(null, Buffer.from(text), pair.privateKey).toString('base64') });
    const offer = receiver.begin(PEER_C)!;
    await receiver.receive(PEER_C, offer, second.advertise(SELF, offer), async page => second.serve(SELF, page));
    await sync();
    const check = (target: typeof receiver, available: boolean) => {
      expect(target.resolve(other.fp)).toEqual(Buffer.from(other.key, 'hex'));
      expect(target.resolve(invited.fp)).toEqual(available ? Buffer.from(invited.key, 'hex') : null);
    };
    check(receiver, true);
    const folder = path.join(dir, 'threadline');
    const file = path.join(folder, 'outbound-invite-marks.json');
    const original = fs.readFileSync(file, 'utf8');
    const rename = fs.renameSync;
    const failed = vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
      if (String(to) === file) throw new Error('fixture page rename failed');
      rename(from, to);
    });
    switches.send = false;
    try { await sync(); } finally { failed.mockRestore(); }
    check(receiver, false);
    expect(fs.readFileSync(file, 'utf8')).toBe(original);
    const holder = restart();
    check(holder, false);
    expect(fs.readdirSync(folder).filter(name => name.includes('outbound-invite-marks.json')))
      .toEqual(['outbound-invite-marks.json']);
    switches.send = undefined;
    await sync(holder, restartOrigin(undefined));
    check(holder, false);
    await sync(holder);
    check(holder, true);
    check(restart(), true);
  });

  it('the next page discloses no keys when the writer opts out during a pull', async () => {
    const { sender, receiver, origin, switches, invited } = machines();
    for (let i = 0; i < 32; i++) {
      const p = peer();
      expect(origin.markInviteVerified(p.fp, { peerIdentityPub: p.key, via: 'fixture' })).toBe(true);
    }
    origin.flush();
    const offer = receiver.begin(PEER_A)!;
    const pages: number[] = [];
    await receiver.receive(PEER_A, offer, sender.advertise(SELF, offer), async page => {
      pages.push(page.offset);
      if (page.offset) switches.send = false;
      const keys = sender.serve(SELF, page);
      if (page.offset) expect(keys).toBeUndefined();
      return keys;
    });
    expect(pages).toEqual([0, 32]);
    expect(receiver.resolve(invited.fp)).toBeNull();
  });

  it('a withdrawal during opt-out survives restart, catch-up and delayed replay', async () => {
    const { sender, receiver, switches, sync, invited, origin, restart } = machines();
    await sync();
    const old = receiver.begin(PEER_A)!;
    const stale = sender.advertise(SELF, old)!;
    switches.receive = false;
    expect(receiver.resolve(invited.fp)).toBeNull();
    expect(origin.markVerificationFailed(invited.fp, 'withdrawn')).toBe(true);
    origin.flush();
    switches.receive = undefined;
    const next = restart();
    expect(next.resolve(invited.fp)).toBeNull();
    await sync(next);
    const again = restart();
    const offer = again.begin(PEER_A)!;
    await again.receive(PEER_A, offer, stale, async () => [invited.key]);
    expect(again.resolve(invited.fp)).toBe(false);
    await sync(again);
    expect(again.resolve(invited.fp)).toBe(false);
    expect(trust.getProfileByFingerprint(invited.fp)).toBeNull();
  });

  it('a restarted standby encrypts to the invited key after the holder has been offline for over a minute', async () => {
    const recipient = generateIdentityKeyPair();
    const key = recipient.publicKey.toString('hex');
    const { invited, sync, switches, restart } = machines({ key, fp: key.slice(0, 32) }, true);
    await sync();
    switches.now += 90_000;
    const successor = restart();
    successor.begin(PEER_A); // No response from the former holder.
    const client = new ThreadlineClient({ acquireAllowed: () => true, name: 'fixture', stateDir: dir });
    client.setEncryptToResolver(createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE,
      counters: createEncryptToPinnedCounters(), outboundInvite: fp => successor.resolve(fp) }));
    const own = generateIdentityKeyPair();
    const wire: Parameters<MessageEncryptor['decrypt']>[0][] = [];
    Object.assign(client, {
      encryptor: new MessageEncryptor(own.privateKey, own.publicKey),
      relayClient: { sendMessage: (envelope: typeof wire[number]) => wire.push(envelope) },
    });
    expect(client.hasEncryptedSendPath(invited.fp)).toBe(false);
    client.send(invited.fp, 'parcel');
    expect(wire).toHaveLength(1);
    const reader = new MessageEncryptor(recipient.privateKey, recipient.publicKey);
    expect(reader.decrypt(wire[0], own.publicKey, deriveX25519PublicKey(own.privateKey)).content).toBe('parcel');
    expect(trust.getProfileByFingerprint(invited.fp)).toBeNull();
  });

  it('a delayed withdrawal wins over an older page still in flight and its replay after restart', async () => {
    const { sender, receiver, origin, invited, sync, restart } = machines();
    const old = receiver.begin(PEER_A)!;
    const ticket = sender.advertise(SELF, old)!;
    let replay!: string[];
    await receiver.receive(PEER_A, old, ticket, async page => {
      replay = sender.serve(SELF, page)!;
      expect(replay).toEqual([invited.key]);
      expect(origin.markVerificationFailed(invited.fp, 'withdrawn')).toBe(true);
      origin.flush();
      await sync();
      return replay;
    });
    expect(receiver.resolve(invited.fp)).toBe(false);
    const again = restart();
    const current = again.begin(PEER_A)!;
    await again.receive(PEER_A, current, ticket, async () => replay);
    expect(again.resolve(invited.fp)).toBe(false);
  });

  it('a damaged page cache preserves a withdrawal without blocking an unrelated send', async () => {
    const { invited, origin, sync, restart } = machines();
    const other = peer();
    expect(origin.markInviteVerified(other.fp, { peerIdentityPub: other.key, via: 'fixture' })).toBe(true);
    origin.flush();
    await sync();
    expect(origin.markVerificationFailed(invited.fp, 'withdrawn')).toBe(true);
    origin.flush();
    await sync();
    fs.writeFileSync(path.join(dir, 'threadline', 'outbound-invite-marks.json'), '{');
    const again = restart();
    const resolve = createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE,
      counters: createEncryptToPinnedCounters(), outboundInvite: fp => again.resolve(fp) });
    expect(resolve(invited.fp, 'send')).toBe(ENCRYPT_TO_LOOKUP_FAILED);
    expect(resolve(other.fp, 'send')).toBeNull();
    expect(again.health()).toMatchObject({ state: 'degraded', missing: 1, withdrawn: 1 });
    const { client, sent } = ordinaryClient(resolve);
    expect(() => client.sendAuto(invited.fp, 'blocked')).toThrow();
    client.sendAuto(peer().fp, 'ordinary');
    expect(sent).toHaveLength(1);
    await sync(again);
    expect(again.resolve(other.fp)).toEqual(Buffer.from(other.key, 'hex'));
    expect(again.health()).toMatchObject({ state: 'covered', missing: 0 });
    expect(again.resolve(invited.fp)).toBe(false);
  });

  function fleet() {
    expect(pinModule).toHaveProperty('InvitePins');
    vi.useFakeTimers({ toFake: ['Date'] });
    const at = (hour: number) => vi.setSystemTime(Date.parse(VERIFIED_AT) + hour * 3_600_000);
    at(0);
    const { fp, key } = peer();
    const keys = new Map([PEER_A, SELF, PEER_C].map(id => [id, crypto.generateKeyPairSync('ed25519')] as const));
    function machine(id: string) {
      const stateDir = path.join(dir, id);
      fs.mkdirSync(path.join(stateDir, 'threadline'), { recursive: true });
      const list = new AgentTrustManager({ stateDir, machineId: id });
      const pins = new pinModule.InvitePins({ self: id, stateDir, trust: list,
        enabled: () => undefined, allowed: () => true, active: other => keys.has(other),
        sign: data => crypto.sign(null, Buffer.from(data), keys.get(id)!.privateKey).toString('base64'),
        verify: (other, data, sig) => crypto.verify(null, Buffer.from(data), keys.get(other)!.publicKey, Buffer.from(sig, 'base64')),
      });
      const confirm = () => {
        expect(list.markInviteVerified(fp, { peerIdentityPub: key, via: 'fixture' })).toBe(true);
        list.flush();
      };
      const own = peer();
      const words = (finish = true, clearFailed = false) => {
        const pairing = list.startStaticPairing(fp, {
          ownIdentityPub: Buffer.from(own.key, 'hex'), ownFp: own.fp, clearFailed, peerIdentityPub: Buffer.from(key, 'hex'),
        });
        expect(pairing.outcome).toBe('started');
        if (finish && pairing.outcome === 'started') {
          expect(list.markMutualVerified(fp, { pairingId: pairing.pairingId, operatorConfirm: true })).toBe(true);
        }
        list.flush();
      };
      return { id, pins, list, confirm, words };
    }
    type Machine = ReturnType<typeof machine>;
    const sync = async (source: Machine, target: Machine, withPage = true) => {
      const offer = target.pins.begin(source.id)!;
      const ticket = source.pins.advertise(target.id, offer)!;
      expect(ticket).toBeDefined();
      await target.pins.receive(source.id, offer, ticket, async page => withPage ? source.pins.serve(target.id, page) : undefined);
      return ticket.marks[0].at;
    };
    const a = machine(PEER_A), b = machine(SELF), c = machine(PEER_C);
    a.confirm();
    const withdraw = (pause = false) => {
      expect(pause ? a.list.demoteInvitePairing(fp, 'duplicate') : a.list.markVerificationFailed(fp, 'removed')).toBe(true);
      a.list.flush();
    };
    const start = async (pause = false, confirmHour = 2) => {
      await sync(a, c);
      at(1);
      withdraw(pause);
      await sync(a, c);
      expect(c.pins.resolve(fp)).toBe(false);
      at(confirmHour);
      b.confirm();
    };
    return { a, b, c, fp, key: Buffer.from(key, 'hex'), start, sync, withdraw, at, machine };
  }

  it('a later confirmation supplies the invite key on takeover and on return to the paused machine', async () => {
    const { a, b, c, fp, key, start, sync } = fleet();
    await start(true);
    await sync(b, c);
    await sync(b, a);
    expect(c.pins.resolve(fp)).toEqual(key);
    expect(c.pins.health()).toMatchObject({ state: 'covered', withdrawn: 0 });
    expect(a.pins.resolve(fp)).toEqual(key);
    expect(a.list.getProfileByFingerprint(fp)?.pairingState).toBe('invite-accepted');
  });

  it('a later confirmation restores other holders while an explicit local unpairing still refuses', async () => {
    const { a, b, c, fp, key, start, sync } = fleet();
    await start();
    await sync(b, c);
    await sync(b, a);
    expect(c.pins.resolve(fp)).toEqual(key);
    expect(a.pins.resolve(fp)).toBe(false);
  });

  it('a later explicit withdrawal supersedes a pause even when the holder missed a reconfirmation', async () => {
    const { a, b, c, fp, key, start, sync, withdraw, at } = fleet();
    await start(true);
    await sync(b, c);
    expect(c.pins.resolve(fp)).toEqual(key);
    at(3);
    withdraw();
    expect(await sync(a, c)).toBe(Date.now());
    expect(c.pins.resolve(fp)).toBe(false);
    at(4);
    b.confirm();
    await sync(b, c);
    expect(c.pins.resolve(fp)).toEqual(key);
    at(5);
    a.confirm();
    expect(Reflect.get(a.list.getProfileByFingerprint(fp)!, 'verificationFailedAt')).toBeUndefined();
    at(6);
    withdraw();
    await sync(a, c);
    expect(c.pins.resolve(fp)).toBe(false);
  });

  it('profile edits cannot renew an explicit withdrawal or a previously published legacy withdrawal', async () => {
    const { a, b, c, fp, key, sync, withdraw, at } = fleet();
    await sync(a, c);
    at(1);
    withdraw();
    const event = Date.now();
    at(2);
    b.confirm();
    await sync(b, c);
    at(3);
    const profile = a.list.getProfileByFingerprint(fp)!;
    profile.updatedAt = new Date().toISOString();
    expect(await sync(a, c)).toBe(event);
    expect(c.pins.resolve(fp)).toEqual(key);
    Reflect.deleteProperty(profile, 'verificationFailedAt');
    expect(await sync(a, c)).toBe(event);
    expect(c.pins.resolve(fp)).toEqual(key);
  });

  it('a tie, an undated pause or a conflicting key cannot authorize a send', async () => {
    const { a, b, c, fp, start, sync, at } = fleet();
    await start(true, 1);
    await sync(b, c);
    expect(c.pins.resolve(fp)).toBe(false);
    at(3);
    b.confirm();
    await sync(b, a);
    const local = a.list.getProfileByFingerprint(fp)!;
    expect(a.pins.resolve(fp)).toBeTruthy();
    const original = local.invitePausedAt;
    for (const invalid of [undefined, 'invalid']) {
      local.invitePausedAt = invalid;
      expect(a.pins.resolve(fp)).toBe(false);
    }
    local.invitePausedAt = original;
    local.peerIdentityPub = fp + peer().key.slice(32);
    expect(a.pins.resolve(fp)).toBe(false);
  });

  it('a later withdrawal blocks even a locally confirmed invite until a newer local pairing', async () => {
    const { a, b, fp, sync, withdraw, at } = fleet();
    await sync(a, b);
    at(1);
    b.confirm();
    at(2);
    withdraw();
    await sync(a, b);
    expect(b.pins.resolve(fp)).toBe(false);
    for (const invalid of [undefined, 'invalid']) {
      b.list.getProfileByFingerprint(fp)!.verifiedAt = invalid;
      expect(b.pins.resolve(fp)).toBe(false);
    }
    at(3);
    b.confirm();
    expect(b.pins.resolve(fp)).toBeNull();
  });

  it('a signed confirmation without its key leaves the withdrawal in force and coverage missing', async () => {
    const { a, b, c, fp, key, start, sync, at, machine } = fleet();
    await start();
    await sync(b, c, false);
    expect(c.pins.resolve(fp)).toBe(false);
    expect(c.pins.health()).toMatchObject({ state: 'degraded', missing: 1 });
    at(3);
    a.confirm();
    await sync(a, c, false);
    const again = machine(PEER_C);
    expect(again.pins.resolve(fp)).toBe(false);
    await sync(a, again);
    expect(again.pins.resolve(fp)).toEqual(key);
  });

  it('a cleared profile withdraws at first observation and keeps that time after restart', async () => {
    const { a, b, c, fp, sync, at, machine } = fleet();
    await sync(a, c);
    at(1);
    b.confirm();
    await sync(b, c);
    at(2);
    const cleared = Date.now();
    const empty = vi.spyOn(a.list, 'listProfiles').mockReturnValue([]);
    try { expect(await sync(a, c)).toBe(cleared); } finally { empty.mockRestore(); }
    expect(c.pins.resolve(fp)).toBe(false);
    at(3);
    const again = machine(PEER_A);
    const absent = vi.spyOn(again.list, 'listProfiles').mockReturnValue([]);
    try { expect(await sync(again, c)).toBe(cleared); } finally { absent.mockRestore(); }
  });

  it('words alone never advertise an invitation or block ordinary routing after removal', () => {
    const { b, c, fp } = fleet();
    b.words();
    const marks = () => b.pins.advertise(c.id, c.pins.begin(b.id))?.marks;
    expect(marks()).toEqual([]);
    expect(b.pins.resolve(fp)).toBeNull();
    expect(b.list.markVerificationFailed(fp, 'removed')).toBe(true);
    expect(b.pins.resolve(fp)).toBeNull();
    expect(marks()).toEqual([]);
  });

  it('confirming a published invitation by words keeps both holders pinned at the confirmation time', async () => {
    const { a, c, fp, key, at, sync } = fleet();
    await sync(a, c);
    at(1);
    a.words();
    const confirmed = Date.now();
    expect(a.pins.resolve(fp)).toEqual(key);
    at(2);
    expect(await sync(a, c)).toBe(confirmed);
    expect(c.pins.resolve(fp)).toEqual(key);
    expect(a.pins.resolve(fp)).toEqual(key);
  });

  it('a holder verified by words uses a matching remote invitation only for sends', async () => {
    const { a, b, fp, key, at, sync } = fleet();
    b.words();
    const resolve = createEncryptToPinnedResolver({ trustManager: b.list, mode: () => ENFORCE,
      counters: createEncryptToPinnedCounters(), outboundInvite: id => b.pins.resolve(id) });
    expect(resolve(fp, 'check')).toBeNull();
    at(1);
    a.confirm();
    await sync(a, b);
    expect(b.pins.resolve(fp)).toEqual(key);
    expect(resolve(fp, 'send')).toEqual(key);
    expect(resolve(fp, 'check')).toBeNull();
    expect(b.list.markVerificationFailed(fp, 'mismatch')).toBe(true);
    expect(b.pins.resolve(fp)).toBe(false);
  });

  it('unfinished words and unfinished invite acceptance both allow the matching inherited key', async () => {
    const { a, b, c, fp, key, sync } = fleet();
    b.words(false);
    expect(c.list.recordInviteAccepted(fp, { peerIdentityPub: key.toString('hex') })).toBe(true);
    await sync(a, b);
    await sync(a, c);
    expect(b.pins.resolve(fp)).toEqual(key);
    expect(c.pins.resolve(fp)).toEqual(key);
  });

  it('starting a words check preserves the published key and its original time on both holders', async () => {
    const { a, c, fp, key, at, sync } = fleet();
    const original = await sync(a, c);
    at(1);
    a.words(false);
    expect(a.pins.resolve(fp)).toEqual(key);
    expect(await sync(a, c)).toBe(original);
    expect(c.pins.resolve(fp)).toEqual(key);
  });

  it('only a later words confirmation lifts a withdrawal without supplying a withdrawn key', async () => {
    const { a, b, fp, at, sync, withdraw } = fleet();
    await sync(a, b);
    at(1);
    withdraw();
    await sync(a, b);
    b.words();
    expect(b.pins.resolve(fp)).toBe(false);
    at(2);
    const pairingId = b.list.getProfileByFingerprint(fp)!.pairingId!;
    expect(b.list.markMutualVerified(fp, { pairingId, operatorConfirm: true })).toBe(true);
    expect(b.pins.resolve(fp)).toBeNull();
  });

  it('a failed words check withdraws a published invitation and a pending retry preserves the withdrawal', async () => {
    const { a, c, fp, at, sync } = fleet();
    await sync(a, c);
    at(1);
    a.words(false);
    expect(a.list.markVerificationFailed(fp, 'mismatch')).toBe(true);
    const failed = Date.now();
    expect(a.pins.resolve(fp)).toBe(false);
    at(2);
    expect(await sync(a, c)).toBe(failed);
    expect(c.pins.resolve(fp)).toBe(false);
    at(3);
    a.words(false, true);
    expect(await sync(a, c)).toBe(failed);
    expect(a.pins.resolve(fp)).toBe(false);
    expect(c.pins.resolve(fp)).toBe(false);
  });

  it('a retry started before any sync keeps the failed words check until a later confirmation', async () => {
    const { a, c, fp, key, at, sync } = fleet();
    await sync(a, c);
    at(1);
    a.words(false);
    expect(a.list.markVerificationFailed(fp, 'mismatch')).toBe(true);
    const failed = Date.now();
    at(2);
    a.words(false, true);
    expect(a.pins.resolve(fp)).toBe(false);
    expect(await sync(a, c)).toBe(failed);
    expect(a.pins.resolve(fp)).toBe(false);
    expect(c.pins.resolve(fp)).toBe(false);
    at(3);
    const pairingId = a.list.getProfileByFingerprint(fp)!.pairingId!;
    expect(a.list.markMutualVerified(fp, { pairingId, operatorConfirm: true })).toBe(true);
    const confirmed = Date.now();
    expect(await sync(a, c)).toBe(confirmed);
    expect(a.pins.resolve(fp)).toEqual(key);
    expect(c.pins.resolve(fp)).toEqual(key);
  });

  it('an invite key conflict refuses locally before the next advert and withdraws on takeover', async () => {
    const { a, c, fp, at, sync } = fleet();
    await sync(a, c);
    at(1);
    expect(a.list.inheritReplicatedVerification(fp, { peerIdentityPub: peer().key })).toBe(false);
    expect(a.list.getProfileByFingerprint(fp)).toMatchObject({ pairingMethod: 'invite', pairingState: 'pending-verification' });
    expect(a.pins.resolve(fp)).toBe(false);
    await sync(a, c);
    expect(c.pins.resolve(fp)).toBe(false);
  });

  it('gate off: no wiring, a received record is NOT inherited', () => {
    expect(isThreadlinePairingReplicationEnabled(GATE_OFF)).toBe(false);
    expect(isThreadlinePairingReplicationEnabled({})).toBe(false);
    wiring = makeWiring(GATE_OFF);
    expect(wiring).toBeNull();
    const p = peer();
    applyPeer(PEER_A, p, 1000, 'invite');
    expect(reader.listRecordKeys(THREADLINE_PAIRING_STORE_KEY)).toHaveLength(1); // the record did land
    expect(trust.getProfileByFingerprint(p.fp)).toBeNull();
  });

  it('gate on: a received invite record is inherited WITH its method, and enforce encrypts to the pinned key here', () => {
    wiring = makeWiring(GATE_ON);
    expect(wiring).not.toBeNull();
    const p = peer();
    applyPeer(PEER_A, p, 1000, 'invite');
    expect(trust.getProfileByFingerprint(p.fp)).toMatchObject({
      pairingState: 'identity-verified', pairingMethod: 'invite', peerIdentityPub: p.key, inheritedFromMachine: PEER_A,
    });
    const counters = createEncryptToPinnedCounters();
    const resolve = createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE, counters });
    expect(resolve(p.fp, 'send')!.toString('hex')).toBe(p.key);
    expect(counters.encryptedToPinned).toBe(1);
  });

  it('a record from an older machine (no field) is inherited as inherited, and enforce keeps the older rule', () => {
    wiring = makeWiring(GATE_ON);
    const p = peer();
    applyPeer(PEER_C, p, 1000);
    expect(trust.getProfileByFingerprint(p.fp)).toMatchObject({ pairingState: 'identity-verified', pairingMethod: 'inherited' });
    expect(createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE })(p.fp, 'send')).toBeNull();
  });

  it('a sas record is inherited as sas (not invite)', () => {
    wiring = makeWiring(GATE_ON);
    const p = peer();
    applyPeer(PEER_A, p, 1000, 'sas');
    expect(trust.getProfileByFingerprint(p.fp)!.pairingMethod).toBe('sas');
    expect(createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE })(p.fp, 'send')).toBeNull();
  });

  it('mixed versions, sequential: a LATER record without the field never downgrades a known invite', () => {
    wiring = makeWiring(GATE_ON);
    const p = peer();
    applyPeer(PEER_A, p, 1000, 'invite');
    applyPeer(PEER_C, p, 2000); // older machine re-verified the same key later, no field
    expect(trust.getProfileByFingerprint(p.fp)!.pairingMethod).toBe('invite');
    // and the same origin replacing its own record without the field (an older build) too
    applyPeer(PEER_A, p, 3000);
    expect(trust.getProfileByFingerprint(p.fp)!.pairingMethod).toBe('invite');
  });

  it('never swaps a locally established mutual-verified pin for a different key', () => {
    wiring = makeWiring(GATE_ON);
    const local = peer();
    expect(trust.markInviteVerified(local.fp, { peerIdentityPub: local.key, via: 'finish' })).toBe(true);
    // Same fingerprint, different tail, and a VALID curve point, so only the local-wins rule
    // (not the SEC-16 weak-key check) can be what keeps the local pin.
    let forgedKey = '';
    do { forgedKey = local.fp + crypto.randomBytes(16).toString('hex'); } while (!isAcceptableIdentityKey(Buffer.from(forgedKey, 'hex')));
    const forged = { fp: local.fp, key: forgedKey };
    applyPeer(PEER_A, forged, 1000, 'invite');
    expect(trust.getProfileByFingerprint(local.fp)).toMatchObject({
      pairingState: 'mutual-verified', pairingMethod: 'invite', peerIdentityPub: local.key, source: 'mutual-verified',
    });
    expect(wiring!.applyNow()).toMatchObject({ localWins: 1, inherited: 0 });
  });

  it('is idempotent: re-running the pass leaves an inherited profile untouched', () => {
    wiring = makeWiring(GATE_ON);
    const p = peer();
    applyPeer(PEER_A, p, 1000, 'invite');
    const before = JSON.stringify(trust.getProfileByFingerprint(p.fp));
    expect(wiring!.applyNow()).toMatchObject({ peers: 1, unchanged: 1, inherited: 0 });
    expect(JSON.stringify(trust.getProfileByFingerprint(p.fp))).toBe(before);
  });

  it('migration: re-sends local invite pairings once (gate on), idempotent across restarts', () => {
    const inv = peer(), sas = peer(), inh = peer();
    expect(trust.markInviteVerified(inv.fp, { peerIdentityPub: inv.key, via: 'finish' })).toBe(true); // no emitter yet: the pre-upgrade state
    expect(trust.recordPendingVerification(sas.fp, { pairingId: 'pid', peerIdentityPub: sas.key, sasWords: ['a', 'b'], sasFingerprint: 'sfp' })).toBe(true);
    expect(trust.markMutualVerified(sas.fp, { pairingId: 'pid', operatorConfirm: true })).toBe(true);
    expect(trust.inheritReplicatedVerification(inh.fp, { peerIdentityPub: inh.key, pairingMethod: 'invite' })).toBe(true);
    expect(reader.listRecordKeys(THREADLINE_PAIRING_STORE_KEY)).toHaveLength(0);

    wiring = makeWiring(GATE_ON); // attach runs start(): migration, then a pass
    journal.flush();
    expect(reader.listRecordKeys(THREADLINE_PAIRING_STORE_KEY)).toHaveLength(1); // only the LOCAL invite pairing
    const own = reader.loadOriginRecords(THREADLINE_PAIRING_STORE_KEY, deriveThreadlinePairingRecordKey(inv.fp)!);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ origin: SELF, data: { pairingMethod: 'invite', peerIdentityPub: inv.key } });
    expect(own[0].envelope.hlc.physical).toBeGreaterThan(5000); // a fresh timestamp

    // Next start: the own stream already carries 'invite' for that key — nothing re-sent.
    expect(makeWiring(GATE_ON)!.start().republished).toBe(0);
    expect(wiring!.start().republished).toBe(0);
    journal.flush();
    expect(reader.loadOriginRecords(THREADLINE_PAIRING_STORE_KEY, deriveThreadlinePairingRecordKey(inv.fp)!)[0].envelope.hlc.physical)
      .toBe(own[0].envelope.hlc.physical);
  });

  it('migration does nothing with the gate off', () => {
    const inv = peer();
    trust.markInviteVerified(inv.fp, { peerIdentityPub: inv.key, via: 'finish' });
    expect(makeWiring(GATE_OFF)).toBeNull();
    trust.markVerificationFailed(inv.fp, 'x'); // no sender attached either: nothing emitted
    journal.flush();
    expect(reader.listRecordKeys(THREADLINE_PAIRING_STORE_KEY)).toHaveLength(0);
  });

  it('a new invite verification sends the method; a new SAS verification sends sas', () => {
    wiring = makeWiring(GATE_ON);
    const inv = peer(), sas = peer();
    trust.markInviteVerified(inv.fp, { peerIdentityPub: inv.key, via: 'finish' });
    trust.recordPendingVerification(sas.fp, { pairingId: 'pid', peerIdentityPub: sas.key, sasWords: ['a'], sasFingerprint: 'sfp' });
    trust.markMutualVerified(sas.fp, { pairingId: 'pid', operatorConfirm: true });
    journal.flush();
    expect(reader.loadOriginRecords(THREADLINE_PAIRING_STORE_KEY, deriveThreadlinePairingRecordKey(inv.fp)!)[0].data.pairingMethod).toBe('invite');
    expect(reader.loadOriginRecords(THREADLINE_PAIRING_STORE_KEY, deriveThreadlinePairingRecordKey(sas.fp)!)[0].data.pairingMethod).toBe('sas');
  });
});

describe('revokes forget the INHERITED pin', () => {
  let dir: string;
  let journal: CoherenceJournal;
  let applier: JournalSyncApplier;
  let reader: ReplicatedPeerStreamReader;
  let registry: ReplicatedKindRegistry;
  let trust: AgentTrustManager;
  let wiring: PairingReplicationWiring | null;
  const seq: Record<string, number> = {};

  function applyEntry(origin: string, data: Record<string, unknown>): void {
    seq[origin] = (seq[origin] ?? 0) + 1;
    const entry: JournalEntry = { seq: seq[origin], ts: new Date(2026, 9, 1).toISOString(), machine: origin, kind: THREADLINE_PAIRING_RECORD_KIND, data };
    applier.apply(origin, [{ kind: THREADLINE_PAIRING_RECORD_KIND, incarnation: `inc-${origin}`, entries: [entry] }]);
  }
  const put = (origin: string, p: { key: string; fp: string }, physical: number, method?: 'invite' | 'sas', observed?: number) =>
    applyEntry(origin, buildThreadlinePairingRecordData({
      result: result(p, { verifiedOnMachine: origin, pairingMethod: method }), hlc: hlc(physical, origin), origin,
      ...(observed !== undefined ? { observed: hlc(observed, 'witness') } : {}),
    })!);
  const revoke = (origin: string, p: { key: string; fp: string }, physical: number, opts: { observed?: number; keyed?: boolean } = {}) =>
    applyEntry(origin, buildThreadlinePairingTombstoneData({
      peerFp: p.fp, hlc: hlc(physical, origin), origin, deletedAt: VERIFIED_AT,
      ...(opts.keyed === false ? {} : { peerIdentityPub: p.key }),
      ...(opts.observed !== undefined ? { observed: hlc(opts.observed, 'witness') } : {}),
    })!);

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pairing-revoke-'));
    registry = new ReplicatedKindRegistry();
    registry.register(THREADLINE_PAIRING_KIND_REGISTRATION);
    journal = new CoherenceJournal({ stateDir: dir, machineId: SELF, flushIntervalMs: 1_000_000 });
    journal.open();
    journal.setReplicatedKindRegistry(registry);
    applier = new JournalSyncApplier({ stateDir: dir, replicatedRegistry: registry });
    reader = new ReplicatedPeerStreamReader({ stateDir: dir, registry, selfMachineId: SELF, autoRebuild: false });
    trust = new AgentTrustManager({ stateDir: dir, machineId: SELF });
    let tick = 9000;
    wiring = attachThreadlinePairingReplication({
      config: GATE_ON, trust,
      emitter: new ReplicatedRecordEmitter({
        journal, clock: { tick: () => hlc(++tick, SELF) }, registry, origin: SELF,
        stores: () => ({ threadlinePairing: { enabled: true } }),
        loadWitness: (store, rk) => reader.loadWitness(store, rk),
      }),
      ownOrigin: SELF, registry, stores: { threadlinePairing: { enabled: true } }, streams: reader,
      droppedOrigins: new DroppedOriginRegistry({ stateDir: dir }),
      conflictStore: new ConflictStore({ stateDir: dir, now: () => new Date() }),
    });
    applier.setReplicatedRecordCommitObserver((_s, kind, entries) => {
      reader.observeCommittedEntries(kind, entries);
      wiring?.onRecordsCommitted(kind);
    });
    for (const k of Object.keys(seq)) delete seq[k];
  });
  afterEach(() => {
    try { journal.close(); } catch { /* best effort */ }
    trust.flush();
    SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/pairing-replication-merge.test.ts' });
  });

  it('a revoke (person unpaired on machine A) removes the inherited pin: credentials refused, encrypt-to-pinned null', () => {
    const p = peer();
    put(PEER_A, p, 1000, 'invite');
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBe('identity-verified');
    expect(assertCanShareCredential(trust, p.fp).allow).toBe(true);
    expect(createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE })(p.fp, 'send')!.toString('hex')).toBe(p.key);

    revoke(PEER_A, p, 2000);
    const prof = trust.getProfileByFingerprint(p.fp)!;
    expect(prof.pairingState).toBeUndefined();
    expect(prof.peerIdentityPub).toBeUndefined();
    expect(prof.source).toBe('setup-default');
    expect(trust.isCredentialShareAllowedByFingerprint(p.fp)).toBe(false);
    expect(assertCanShareCredential(trust, p.fp).allow).toBe(false);
    expect(createEncryptToPinnedResolver({ trustManager: trust, mode: () => ENFORCE })(p.fp, 'send')).toBeNull();
  });

  it('a revoke from ANOTHER machine that saw the put (witness) also applies', () => {
    const p = peer();
    put(PEER_A, p, 1000, 'invite');
    revoke(PEER_C, p, 2000, { observed: 1000 });
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBeUndefined();
  });

  it('a tombstone from an older machine (no key) revokes by fingerprint', () => {
    const p = peer();
    put(PEER_A, p, 1000, 'invite');
    revoke(PEER_A, p, 2000, { keyed: false });
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBeUndefined();
  });

  it('a locally established pairing is untouched by a revoke', () => {
    const local = peer();
    expect(trust.markInviteVerified(local.fp, { peerIdentityPub: local.key, via: 'finish' })).toBe(true);
    revoke(PEER_A, local, 2000);
    expect(trust.getProfileByFingerprint(local.fp)).toMatchObject({ pairingState: 'mutual-verified', peerIdentityPub: local.key, source: 'mutual-verified' });
    expect(trust.isCredentialShareAllowedByFingerprint(local.fp)).toBe(true);
  });

  it('a revoke for key K does not touch an inherited pin to a different key', () => {
    const p = peer();
    trust.inheritReplicatedVerification(p.fp, { peerIdentityPub: p.key, pairingMethod: 'invite' });
    revoke(PEER_A, { fp: p.fp, key: p.fp + '0'.repeat(32) }, 2000);
    expect(trust.getProfileByFingerprint(p.fp)).toMatchObject({ pairingState: 'identity-verified', peerIdentityPub: p.key });
    expect(trust.isCredentialShareAllowedByFingerprint(p.fp)).toBe(true);
  });

  it('a revoke then a NEWER record re-inherits (the newer one wins)', () => {
    const p = peer();
    put(PEER_A, p, 1000, 'invite');
    revoke(PEER_A, p, 2000);
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBeUndefined();
    put(PEER_A, p, 3000, 'invite');
    expect(trust.getProfileByFingerprint(p.fp)).toMatchObject({ pairingState: 'identity-verified', pairingMethod: 'invite', peerIdentityPub: p.key });
    // and from another machine that saw the revoke
    revoke(PEER_A, p, 4000);
    put(PEER_C, p, 5000, 'invite', 4000);
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBe('identity-verified');
  });

  it('a NEWER put already in force is not undone by an older revoke arriving late', () => {
    const p = peer();
    put(PEER_C, p, 3000, 'invite', 2000); // C re-paired after seeing A's revoke at 2000
    revoke(PEER_A, p, 2000);              // the older revoke lands afterwards
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBe('identity-verified');
  });

  it('a revoke CONCURRENT with a put (no order) fails closed', () => {
    const p = peer();
    put(PEER_A, p, 1000, 'invite');
    put(PEER_C, p, 1500, 'invite');      // concurrent puts, same key: inherited
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBe('identity-verified');
    revoke(PEER_A, p, 2000);             // A revoked, C never saw it: open conflict with a tombstone
    expect(trust.getProfileByFingerprint(p.fp)!.pairingState).toBeUndefined();
  });

  it('revokedPairings respects the union winner', () => {
    const p = peer();
    put(PEER_A, p, 1000);
    revoke(PEER_A, p, 2000);
    const rk = deriveThreadlinePairingRecordKey(p.fp)!;
    const tomb = reader.loadOriginRecords(THREADLINE_PAIRING_STORE_KEY, rk);
    expect(revokedPairings(new Map([[rk, { recordKey: rk, value: null, conflict: null, divergenceFlag: false }]]), () => tomb).get(rk))
      .toMatchObject({ unkeyed: false });
    expect(revokedPairings(new Map([[rk, { recordKey: rk, value: tomb[0], conflict: null, divergenceFlag: false }]]), () => tomb).size).toBe(0);
  });
});

describe('applyReplicatedPairingInheritance — local authority', () => {
  it('a local invite-accepted (possibly paused) pairing is not overridden', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pairing-local-'));
    try {
      const t = new AgentTrustManager({ stateDir: dir });
      const p = peer();
      t.recordInviteAccepted(p.fp, { peerIdentityPub: p.key });
      expect(applyReplicatedPairingInheritance([view(p, PEER_A, 'invite')], t)).toMatchObject({ localWins: 1, inherited: 0 });
      expect(t.getProfileByFingerprint(p.fp)!.pairingState).toBe('invite-accepted');
      t.flush();
    } finally {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'tests/unit/threadline/pairing-replication-merge.test.ts' });
    }
  });
});
