/**
 * ActionEvidenceStore — the action-evidence record (docs/specs/access-evidence-observe.md §1, §2, §6).
 *
 * Covers the validator (refusals, field-too-long, unknown fields, audience, the 90-day ceiling,
 * rate-limit needing retryAfter, credential checks), verification labels, freshness, version
 * order (tombstone, revival, stale-version), the head caps, the live quota with archive moves,
 * global store-full, pendingArchive crash replay, serialized writes, the emit-status mapping and
 * reconcile (including a missing status), and the in-memory index.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HybridLogicalClock, type HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { EmitResult } from '../../src/core/ReplicatedRecordEmitter.js';
import {
  ActionEvidenceStore,
  DAY_MS,
  MAX_EXPIRY_MS,
  actionEvidenceId,
  effectiveExpiryMs,
  freshnessOf,
  replicationStatusFor,
  resolveDevGatedEnabled,
  validateActionEvidenceWrite,
  type AccountRef,
  type ActionEvidenceEmitPort,
  type ActionEvidenceRecord,
  type ActionEvidenceStoreDeps,
} from '../../src/core/ActionEvidenceStore.js';

const T0 = Date.parse('2026-11-28T12:00:00.000Z');
const POOL: AccountRef = { poolAccountId: 'acct-1' };
const OTHER: AccountRef = { poolAccountId: 'acct-2' };
const PROFILE: AccountRef = { profileId: 'p1', service: 'vendor', identity: 'agent@example.com' };

/** A credential shape built at runtime so no literal key sits in the source. */
const FAKE_ANTHROPIC_KEY = ['sk', 'ant', 'api03', 'Q'.repeat(40)].join('-');
/** A high-entropy run with no provider prefix. */
const HIGH_ENTROPY = 'Zq8xP2mK9vR4tL7wN3bY6cH1jF5gD0sAuEoIiW';

function resolveAccount(ref: AccountRef): { ownerPrincipal: string } | null {
  if ('poolAccountId' in ref) {
    if (ref.poolAccountId === 'acct-1') return { ownerPrincipal: 'owner@example.com' };
    if (ref.poolAccountId === 'acct-2') return { ownerPrincipal: 'other@example.com' };
    return null;
  }
  return ref.profileId === 'p1' ? { ownerPrincipal: 'owner@example.com' } : null;
}

function input(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    accountRef: POOL,
    service: 'vendor',
    operation: 'rename-app',
    resourceScope: 'app:client-portal',
    evidenceKind: 'capability-check',
    outcome: 'available',
    toolResultRef: 'transcript:echo-session/toolu_01abc',
    ...over,
  };
}

let tmp: string;
let now: number;

function makeStore(over: Partial<ActionEvidenceStoreDeps> = {}, clock?: HybridLogicalClock): ActionEvidenceStore {
  const store = new ActionEvidenceStore({
    stateDir: tmp,
    machineId: 'm_local',
    now: () => now,
    clock: clock ?? new HybridLogicalClock({ node: 'm_local', now: () => now }),
    resolveAccount,
    ...over,
  });
  store.load();
  return store;
}

function peerRecord(over: Partial<ActionEvidenceRecord> = {}, version: HlcTimestamp = { physical: now, logical: 0, node: 'm_peer' }): ActionEvidenceRecord {
  const key = { accountRef: POOL, service: 'vendor', operation: 'rename-app', resourceScope: 'app:client-portal' };
  return {
    ...key,
    id: actionEvidenceId(key),
    version,
    deleted: false,
    evidenceKind: 'capability-check',
    outcome: 'available',
    toolResultRef: 'transcript:peer-session/toolu_9',
    verification: 'claimed',
    observedAt: new Date(version.physical).toISOString(),
    provenance: { machineId: 'm_peer', sessionName: 'peer-session' },
    ownerPrincipal: 'owner@example.com',
    audience: 'owner-private',
    ...over,
  };
}

async function settle(store: ActionEvidenceStore): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setImmediate(r));
    await store.idle();
  }
}

function fakeEmitter(results: EmitResult[]): ActionEvidenceEmitPort & { calls: ActionEvidenceRecord[] } {
  const calls: ActionEvidenceRecord[] = [];
  return {
    calls,
    emit(record) {
      calls.push(record);
      return results.length > 1 ? results.shift()! : results[0];
    },
  };
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'action-evidence-store-'));
  now = T0;
});

afterEach(() => {
  SafeFsExecutor.safeRmSync(tmp, { recursive: true, force: true, operation: 'tests/unit/action-evidence-store.test.ts:afterEach' });
});

describe('validator', () => {
  it('accepts a complete write and labels verification by the transcript reference', () => {
    const claimed = validateActionEvidenceWrite(input(), now);
    expect(claimed.ok && claimed.value.verification).toBe('claimed');
    const { toolResultRef: _ref, ...noRef } = input();
    const unverified = validateActionEvidenceWrite(noRef, now);
    expect(unverified.ok && unverified.value.verification).toBe('unverified');
  });

  it('normalises the key and hashes it into a stable 24-hex id', () => {
    const a = validateActionEvidenceWrite(input({ service: 'Vendor', operation: 'Rename-App' }), now);
    const b = validateActionEvidenceWrite(input(), now);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) {
      expect(a.value.id).toBe(b.value.id);
      expect(a.value.id).toMatch(/^[0-9a-f]{24}$/);
    }
    const other = validateActionEvidenceWrite(input({ operation: 'edit-redirect-uri' }), now);
    expect(other.ok && b.ok && other.value.id !== b.value.id).toBe(true);
  });

  it('refuses over-long fields with field-too-long and never truncates', () => {
    const op = validateActionEvidenceWrite(input({ operation: 'a'.repeat(129) }), now);
    expect(op).toMatchObject({ ok: false, code: 'field-too-long', field: 'operation' });
    expect(validateActionEvidenceWrite(input({ operation: 'a'.repeat(128) }), now).ok).toBe(true);
    const scope = validateActionEvidenceWrite(input({ resourceScope: `app:${'x'.repeat(509)}` }), now);
    expect(scope).toMatchObject({ ok: false, code: 'field-too-long', field: 'resourceScope' });
    const note = validateActionEvidenceWrite(input({ outcome: 'limited', limitation: 'permission', ownerAction: 'a'.repeat(281) }), now);
    expect(note).toMatchObject({ ok: false, code: 'field-too-long', field: 'ownerAction' });
  });

  it('drops unknown and server-set fields and names them', () => {
    const r = validateActionEvidenceWrite(
      input({ password: 'x', observedAt: '2020-01-01T00:00:00Z', verification: 'claimed', accountRef: { poolAccountId: 'acct-1', token: 'y' } }),
      now,
    );
    expect(r.ok).toBe(true);
    expect(r.droppedFields.sort()).toEqual(['accountRef.token', 'observedAt', 'password', 'verification']);
    if (r.ok) expect(r.value).not.toHaveProperty('password');
  });

  it('refuses any audience but owner-private', () => {
    expect(validateActionEvidenceWrite(input({ audience: 'team' }), now)).toMatchObject({ ok: false, code: 'audience-not-supported' });
    expect(validateActionEvidenceWrite(input({ audience: 'owner-private' }), now).ok).toBe(true);
  });

  it('enforces the 90-day ceiling with an expiry reason', () => {
    const tooFar = new Date(now + MAX_EXPIRY_MS + 60_000).toISOString();
    expect(validateActionEvidenceWrite(input({ expiresAt: tooFar, expiryReason: 'vendor contract' }), now))
      .toMatchObject({ ok: false, code: 'expiry-beyond-ceiling' });
    const inRange = new Date(now + 60 * DAY_MS).toISOString();
    expect(validateActionEvidenceWrite(input({ expiresAt: inRange }), now)).toMatchObject({ ok: false, code: 'expiry-reason-required' });
    expect(validateActionEvidenceWrite(input({ expiresAt: inRange, expiryReason: 'role is permanent' }), now).ok).toBe(true);
    expect(validateActionEvidenceWrite(input({ expiryReason: 'no expiry given' }), now)).toMatchObject({ ok: false, code: 'field-not-applicable' });
    expect(validateActionEvidenceWrite(input({ expiresAt: new Date(now - 1000).toISOString(), expiryReason: 'x' }), now))
      .toMatchObject({ ok: false, code: 'invalid-field', field: 'expiresAt' });
  });

  it('requires a named limitation, an owner action for four of them, and retryAfter for rate-limit', () => {
    expect(validateActionEvidenceWrite(input({ outcome: 'limited' }), now)).toMatchObject({ ok: false, code: 'limitation-required' });
    expect(validateActionEvidenceWrite(input({ outcome: 'limited', limitation: 'permission' }), now))
      .toMatchObject({ ok: false, code: 'owner-action-required' });
    expect(validateActionEvidenceWrite(input({ outcome: 'limited', limitation: 'permission', ownerAction: 'Grant the Admin role on the app' }), now).ok).toBe(true);
    expect(validateActionEvidenceWrite(input({ outcome: 'limited', limitation: 'rate-limit' }), now))
      .toMatchObject({ ok: false, code: 'retry-after-required' });
    expect(validateActionEvidenceWrite(input({ outcome: 'limited', limitation: 'rate-limit', retryAfter: new Date(now + 3_600_000).toISOString() }), now).ok).toBe(true);
    expect(validateActionEvidenceWrite(input({ limitation: 'scope' }), now)).toMatchObject({ ok: false, code: 'field-not-applicable' });
  });

  it('refuses credential-shaped values and high-entropy notes', () => {
    expect(validateActionEvidenceWrite(input({ outcome: 'limited', limitation: 'policy', ownerAction: `Paste ${FAKE_ANTHROPIC_KEY}` }), now))
      .toMatchObject({ ok: false, code: 'credential-shaped', field: 'ownerAction' });
    expect(validateActionEvidenceWrite(input({ resourceScope: `app:${FAKE_ANTHROPIC_KEY}` }), now))
      .toMatchObject({ ok: false, code: 'credential-shaped', field: 'resourceScope' });
    expect(validateActionEvidenceWrite(input({ outcome: 'limited', limitation: 'policy', ownerAction: `Use ${HIGH_ENTROPY}` }), now))
      .toMatchObject({ ok: false, code: 'credential-shaped', field: 'ownerAction' });
  });

  it('refuses malformed key fields and missing required fields', () => {
    expect(validateActionEvidenceWrite(input({ operation: 'rename app' }), now)).toMatchObject({ ok: false, code: 'invalid-field', field: 'operation' });
    expect(validateActionEvidenceWrite(input({ resourceScope: 'no-prefix' }), now)).toMatchObject({ ok: false, code: 'invalid-field', field: 'resourceScope' });
    expect(validateActionEvidenceWrite(input({ evidenceKind: 'sign-in' }), now)).toMatchObject({ ok: false, code: 'invalid-field', field: 'evidenceKind' });
    expect(validateActionEvidenceWrite(input({ accountRef: undefined }), now)).toMatchObject({ ok: false, code: 'missing-field', field: 'accountRef' });
    expect(validateActionEvidenceWrite(input({ toolResultRef: 'operation-log:1' }), now)).toMatchObject({ ok: false, code: 'invalid-field', field: 'toolResultRef' });
    expect(validateActionEvidenceWrite('nope', now)).toMatchObject({ ok: false, code: 'invalid-body' });
  });
});

describe('freshness', () => {
  it('uses 7 days for checks and permission results and 30 days for readbacks, computed on read', () => {
    const check = peerRecord();
    expect(freshnessOf(check, now + 7 * DAY_MS - 1)).toBe('fresh');
    expect(freshnessOf(check, now + 7 * DAY_MS)).toBe('stale');
    const readback = peerRecord({ evidenceKind: 'completion-readback', outcome: 'completed' });
    expect(freshnessOf(readback, now + 29 * DAY_MS)).toBe('fresh');
    expect(freshnessOf(readback, now + 30 * DAY_MS)).toBe('stale');
  });

  it('honours an explicit expiry, clamps it to the 90-day ceiling, and reports a tombstone as revoked', () => {
    const explicit = peerRecord({ expiresAt: new Date(now + 2 * DAY_MS).toISOString(), expiryReason: 'short' });
    expect(freshnessOf(explicit, now + 3 * DAY_MS)).toBe('stale');
    const beyond = peerRecord({ expiresAt: new Date(now + 200 * DAY_MS).toISOString(), expiryReason: 'x' });
    expect(effectiveExpiryMs(beyond)).toBe(now + MAX_EXPIRY_MS);
    expect(freshnessOf(peerRecord({ deleted: true }), now)).toBe('revoked');
  });

  it('reads stale through the store once the default lifetime passes', async () => {
    const store = makeStore();
    const w = await store.write(input());
    expect(w.ok && w.record.freshness).toBe('fresh');
    now += 8 * DAY_MS;
    expect(store.query({ service: 'vendor' })[0].freshness).toBe('stale');
    expect(store.freshForService('vendor')).toHaveLength(0);
  });
});

describe('writes and the account check', () => {
  it('stamps server fields, sets the owner from the resolver, and labels the session name claimed', async () => {
    const store = makeStore();
    const w = await store.write({ ...input(), observedAt: '2001-01-01T00:00:00Z' }, { sessionName: 'echo-session' });
    expect(w.ok).toBe(true);
    if (!w.ok) return;
    expect(w.record.observedAt).toBe(new Date(now).toISOString());
    expect(w.record.provenance).toEqual({ machineId: 'm_local', sessionName: 'echo-session' });
    expect(w.record.sessionNameStatus).toBe('claimed');
    expect(w.record.ownerPrincipal).toBe('owner@example.com');
    expect(w.record.origin).toBe('local');
    expect(w.record.authority).toBe('local');
    expect(w.droppedFields).toEqual(['observedAt']);
  });

  it('refuses an account that is in neither the registry nor the pool', async () => {
    const store = makeStore();
    const w = await store.write(input({ accountRef: { poolAccountId: 'invented' } }));
    expect(w).toMatchObject({ ok: false, code: 'unknown-account' });
    expect(store.getStats().refusals['unknown-account']).toBe(1);
  });

  it('accepts a browser-profile account reference', async () => {
    const store = makeStore();
    const w = await store.write(input({ accountRef: PROFILE }));
    expect(w.ok).toBe(true);
  });

  it('writes the live file with mode 0600', async () => {
    const store = makeStore();
    await store.write(input());
    expect(fs.statSync(store.filePath).mode & 0o777).toBe(0o600);
  });

  it('serializes concurrent writes through one queue', async () => {
    const store = makeStore();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => store.write(input({ resourceScope: `app:app-${i}` }))),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    const onDisk = JSON.parse(fs.readFileSync(store.filePath, 'utf-8'));
    expect(onDisk.records).toHaveLength(20);
    expect(onDisk.heads).toHaveLength(20);
  });
});

describe('version order', () => {
  it('revokes with a tombstone, then a re-check makes the key live again at a newer version', async () => {
    const store = makeStore();
    const first = await store.write(input());
    if (!first.ok) throw new Error('write failed');
    const id = first.record.id;
    const revoked = await store.revoke(id, 'Owner removed the role');
    expect(revoked.ok && revoked.record.freshness).toBe('revoked');
    expect(store.head(id)?.deleted).toBe(true);
    expect(store.resolveActionRef(id)).toEqual({ status: 'unresolved', reason: 'revoked' });
    expect(await store.revoke(id, 'again')).toMatchObject({ ok: false, code: 'already-revoked' });

    now += 1000;
    const revived = await store.write(input());
    expect(revived.ok && revived.record.freshness).toBe('fresh');
    expect(store.head(id)?.deleted).toBe(false);
    expect(store.resolveActionRef(id).status).toBe('resolved');

    const reasons = store.readArchive().map((e) => e.reason).sort();
    expect(reasons).toEqual(['revoked', 'tombstone']);
  });

  it('refuses a replayed older write after a tombstone (stale-version) and advances the stream', async () => {
    const store = makeStore();
    const old = peerRecord({}, { physical: now - 10_000, logical: 0, node: 'm_peer' });
    expect((await store.applyReplica('m_peer', 1, old)).status).toBe('applied');
    const tomb = peerRecord({ deleted: true, evidenceKind: undefined, outcome: undefined, toolResultRef: undefined, verification: undefined },
      { physical: now - 5_000, logical: 0, node: 'm_peer' });
    expect((await store.applyReplica('m_peer', 2, tomb)).status).toBe('applied');
    expect((await store.applyReplica('m_peer', 3, old)).status).toBe('stale-version');
    expect(store.streamPosition('m_peer')).toBe(3);
    expect(store.getStats().replicaRefusals['stale-version']).toBe(1);
    expect(store.get(old.id)?.freshness).toBe('revoked');
  });

  it('keeps the watermark across a restart so the refusal still holds', async () => {
    const store = makeStore();
    const old = peerRecord({}, { physical: now - 10_000, logical: 0, node: 'm_peer' });
    await store.applyReplica('m_peer', 1, old);
    await store.applyReplica('m_peer', 2, peerRecord({ deleted: true }, { physical: now - 5_000, logical: 0, node: 'm_peer' }));
    const reopened = makeStore();
    expect(reopened.head(old.id)?.deleted).toBe(true);
    expect(reopened.streamPosition('m_peer')).toBe(2);
    expect((await reopened.applyReplica('m_other', 1, { ...old, provenance: { machineId: 'm_other' }, version: { ...old.version, node: 'm_other' } })).status)
      .toBe('stale-version');
  });

  it('resolves a same-key race by version and archives the losing version', async () => {
    const store = makeStore();
    const newer = peerRecord({}, { physical: now, logical: 5, node: 'm_peer' });
    const older = peerRecord({ provenance: { machineId: 'm_other' } }, { physical: now, logical: 5, node: 'm_other' });
    await store.applyReplica('m_peer', 1, newer);
    expect((await store.applyReplica('m_other', 1, older)).status).toBe('lost-race');
    expect(store.get(newer.id)?.version.node).toBe('m_peer');
    expect(store.readArchive().map((e) => e.reason)).toEqual(['lost-race']);
  });

  it('treats an entry applied twice as a no-op', async () => {
    const store = makeStore();
    const r = peerRecord();
    await store.applyReplica('m_peer', 1, r);
    expect((await store.applyReplica('m_peer', 1, r)).status).toBe('duplicate');
    expect((await store.applyReplica('m_peer', 2, r)).status).toBe('duplicate');
    expect(store.streamPosition('m_peer')).toBe(2);
  });
});

describe('caps and the byte bound', () => {
  it('refuses new keys past the per-account head cap while re-checks still work', async () => {
    const store = makeStore({ limits: { maxHeadsPerAccount: 2 } });
    expect((await store.write(input({ resourceScope: 'app:a' }))).ok).toBe(true);
    expect((await store.write(input({ resourceScope: 'app:b' }))).ok).toBe(true);
    expect(await store.write(input({ resourceScope: 'app:c' }))).toMatchObject({ ok: false, code: 'store-full' });
    now += 1000;
    expect((await store.write(input({ resourceScope: 'app:a' }))).ok).toBe(true);
    expect((await store.write(input({ accountRef: OTHER, resourceScope: 'app:c' }))).ok).toBe(true);
  });

  it('moves the oldest stale record to the archive when the live quota is full, and refuses when none is stale', async () => {
    const store = makeStore({ limits: { maxLivePerAccount: 2 } });
    await store.write(input({ resourceScope: 'app:a' }));
    now += 1000;
    await store.write(input({ resourceScope: 'app:b' }));
    expect(await store.write(input({ resourceScope: 'app:c' }))).toMatchObject({ ok: false, code: 'store-full' });

    now += 8 * DAY_MS;
    const c = await store.write(input({ resourceScope: 'app:c' }));
    expect(c.ok).toBe(true);
    const evicted = store.readArchive().filter((e) => e.reason === 'quota');
    expect(evicted.map((e) => e.record.resourceScope)).toEqual(['app:a']);
    const aId = actionEvidenceId({ accountRef: POOL, service: 'vendor', operation: 'rename-app', resourceScope: 'app:a' });
    expect(store.get(aId)).toBeUndefined();
    expect(store.head(aId)).toBeDefined();
    // Another account is unaffected by this account's quota.
    expect((await store.write(input({ accountRef: OTHER, resourceScope: 'app:a' }))).ok).toBe(true);
  });

  it('refuses new keys for every account once the shared byte bound is reached, but re-checks replace in place', async () => {
    const store = makeStore({ limits: { maxLiveBytes: 4_000 } });
    let refused = false;
    for (let i = 0; i < 50 && !refused; i++) {
      const r = await store.write(input({ resourceScope: `app:app-${i}` }));
      if (!r.ok) {
        expect(r.code).toBe('store-full');
        refused = true;
      }
    }
    expect(refused).toBe(true);
    expect(await store.write(input({ accountRef: OTHER, resourceScope: 'app:fresh' }))).toMatchObject({ ok: false, code: 'store-full' });
    now += 1000;
    expect((await store.write(input({ resourceScope: 'app:app-0' }))).ok).toBe(true);
    // A replica with a new key is refused and its stream position is NOT advanced.
    const replica = peerRecord({ resourceScope: 'app:from-peer', id: actionEvidenceId({ accountRef: POOL, service: 'vendor', operation: 'rename-app', resourceScope: 'app:from-peer' }) });
    expect(await store.applyReplica('m_peer', 1, replica)).toEqual({ status: 'retry', code: 'store-full' });
    expect(store.streamPosition('m_peer')).toBe(0);
    expect(store.getStats().refusals['store-full']).toBeGreaterThanOrEqual(2);
    expect(store.getStats().replicaRefusals['store-full']).toBe(1);
  });
});

describe('archive and crash replay', () => {
  it('appends pending archive entries left by a crash at the next load, without duplicates', async () => {
    // Block the archive directory so the append after the live write fails (a crash stand-in).
    const archiveDir = path.join(tmp, 'action-evidence-archive');
    fs.writeFileSync(archiveDir, 'not a directory');
    const store = makeStore();
    await store.write(input());
    now += 1000;
    await store.write(input());
    expect(store.getStats().archiveAppendFailures).toBeGreaterThan(0);
    const live = JSON.parse(fs.readFileSync(store.filePath, 'utf-8'));
    expect(live.pendingArchive).toHaveLength(1);

    fs.renameSync(archiveDir, `${archiveDir}.blocked`);
    const reopened = makeStore();
    expect(reopened.readArchive()).toHaveLength(1);
    const again = makeStore();
    expect(again.readArchive()).toHaveLength(1);
    const month = new Date(now).toISOString().slice(0, 7);
    expect(fs.statSync(path.join(archiveDir, `${month}.jsonl`)).mode & 0o777).toBe(0o600);
  });

  it('clears appended entries from the live file on the next write', async () => {
    const store = makeStore();
    await store.write(input());
    now += 1000;
    await store.write(input());
    now += 1000;
    await store.write(input({ resourceScope: 'app:other' }));
    const live = JSON.parse(fs.readFileSync(store.filePath, 'utf-8'));
    expect(live.pendingArchive).toHaveLength(0);
    expect(store.readArchive()).toHaveLength(1);
  });
});

describe('replication status', () => {
  it('maps every EmitOutcome to a status', () => {
    expect(replicationStatusFor({ outcome: 'emitted', seq: 4 })).toBe('emit-pending');
    expect(replicationStatusFor({ outcome: 'emitted' })).toBe('emit-retry:unconfirmed');
    expect(replicationStatusFor({ outcome: 'unconfirmed' })).toBe('emit-retry:unconfirmed');
    expect(replicationStatusFor({ outcome: 'error' })).toBe('emit-retry:error');
    expect(replicationStatusFor({ outcome: 'disabled' })).toBe('local-only');
    expect(replicationStatusFor({ outcome: 'skipped' })).toBe('local-only');
    expect(replicationStatusFor({ outcome: 'dropped:locked-out' })).toBe('emit-retry:locked-out');
    expect(replicationStatusFor({ outcome: 'dropped:rate-limited' })).toBe('emit-retry:rate-limited');
    expect(replicationStatusFor({ outcome: 'dropped:error' })).toBe('emit-retry:error');
    expect(replicationStatusFor({ outcome: 'dropped:schema-rejected' })).toBe('emit-failed');
    expect(replicationStatusFor({ outcome: 'dropped:not-replicated-kind' })).toBe('emit-failed');
    expect(replicationStatusFor({ outcome: 'dropped:oversize' })).toBe('emit-failed');
    expect(replicationStatusFor({ outcome: 'dropped:deduped' })).toBe('queued');
  });

  it('stays emit-pending until the durable await resolves, then becomes queued', async () => {
    let release!: () => void;
    const durable = new Promise<void>((r) => { release = r; });
    const store = makeStore({ emitter: fakeEmitter([{ outcome: 'emitted', seq: 7 }]), awaitDurableSeq: () => durable });
    const w = await store.write(input());
    expect(w.ok && w.record.replication).toBe('emit-pending');
    release();
    await settle(store);
    expect(w.ok && store.replicationStatus(w.record.id)).toBe('queued');
    const onDisk = JSON.parse(fs.readFileSync(store.filePath, 'utf-8'));
    expect(Object.values(onDisk.replication)).toEqual(['queued']);
  });

  it('records a failed durable await as a retry', async () => {
    const store = makeStore({ emitter: fakeEmitter([{ outcome: 'emitted', seq: 7 }]), awaitDurableSeq: () => Promise.reject(new Error('timeout')) });
    const w = await store.write(input());
    await settle(store);
    expect(w.ok && store.replicationStatus(w.record.id)).toBe('emit-retry:durable-timeout');
  });

  it('marks a permanent drop emit-failed and counts it, and a disabled store local-only', async () => {
    const failing = makeStore({ emitter: fakeEmitter([{ outcome: 'dropped:schema-rejected' }]) });
    const f = await failing.write(input());
    expect(f.ok && f.record.replication).toBe('emit-failed');
    expect(failing.getStats().emitFailed).toBe(1);

    const dark = makeStore({ stateDir: path.join(tmp, 'dark'), emitter: fakeEmitter([{ outcome: 'disabled' }]) });
    const d = await dark.write(input());
    expect(d.ok && d.record.replication).toBe('local-only');

    const unwired = makeStore({ stateDir: path.join(tmp, 'unwired') });
    const u = await unwired.write(input());
    expect(u.ok && u.record.replication).toBe('local-only');
  });

  it('reconcile re-emits retrying records and leaves queued and failed ones alone', async () => {
    const emitter = fakeEmitter([{ outcome: 'dropped:rate-limited' }, { outcome: 'emitted', seq: 3 }]);
    const store = makeStore({ emitter, awaitDurableSeq: async () => undefined });
    const w = await store.write(input());
    expect(w.ok && w.record.replication).toBe('emit-retry:rate-limited');
    const result = await store.reconcile();
    expect(result.reemitted).toBe(1);
    await settle(store);
    expect(w.ok && store.replicationStatus(w.record.id)).toBe('queued');
    expect((await store.reconcile()).reemitted).toBe(0);
    expect(emitter.calls).toHaveLength(2);
  });

  it('reconcile re-emits a record whose status is missing (a crash after the commit)', async () => {
    const store = makeStore({ emitter: fakeEmitter([{ outcome: 'emitted', seq: 1 }]), awaitDurableSeq: async () => undefined });
    const w = await store.write(input());
    await settle(store);
    const live = JSON.parse(fs.readFileSync(store.filePath, 'utf-8'));
    live.replication = {};
    fs.writeFileSync(store.filePath, JSON.stringify(live), { mode: 0o600 });

    const emitter = fakeEmitter([{ outcome: 'emitted', seq: 2 }]);
    const reopened = makeStore({ emitter, awaitDurableSeq: async () => undefined });
    expect(w.ok && reopened.replicationStatus(w.record.id)).toBeUndefined();
    expect((await reopened.reconcile()).reemitted).toBe(1);
    expect(emitter.calls[0].id).toBe(w.ok ? w.record.id : '');
    await settle(reopened);
    expect(w.ok && reopened.replicationStatus(w.record.id)).toBe('queued');
  });

  it('reconcile re-checks local-only records only when asked', async () => {
    const emitter = fakeEmitter([{ outcome: 'disabled' }, { outcome: 'emitted', seq: 1 }]);
    const store = makeStore({ emitter, awaitDurableSeq: async () => undefined });
    await store.write(input());
    expect((await store.reconcile()).reemitted).toBe(0);
    expect((await store.reconcile({ includeLocalOnly: true })).reemitted).toBe(1);
  });

  it('never re-emits replicas, and gives them no replication status', async () => {
    const emitter = fakeEmitter([{ outcome: 'emitted', seq: 1 }]);
    const store = makeStore({ emitter, awaitDurableSeq: async () => undefined });
    const r = peerRecord();
    await store.applyReplica('m_peer', 1, r);
    expect(store.replicationStatus(r.id)).toBeUndefined();
    expect((await store.reconcile()).reemitted).toBe(0);
    expect(store.get(r.id)).toMatchObject({ origin: 'm_peer', authority: 'remote-advisory' });
  });
});

describe('index and actionRef resolution', () => {
  it('indexes by id and service on write, replica apply and reload', async () => {
    const store = makeStore();
    await store.write(input());
    await store.write(input({ service: 'mail', operation: 'send-as', resourceScope: 'mailbox:support' }));
    await store.applyReplica('m_peer', 1, peerRecord({
      service: 'portal', resourceScope: 'app:x',
      id: actionEvidenceId({ accountRef: POOL, service: 'portal', operation: 'rename-app', resourceScope: 'app:x' }),
    }));
    expect(store.query({ service: 'vendor' })).toHaveLength(1);
    expect(store.query({ service: 'portal' })[0].origin).toBe('m_peer');
    expect(store.services()).toEqual(['mail', 'portal', 'vendor']);
    expect(store.query({ account: 'acct-1' })).toHaveLength(3);
    expect(store.query({ account: 'acct-2' })).toHaveLength(0);
    const reopened = makeStore();
    expect(reopened.query({ service: 'portal' })).toHaveLength(1);
    expect(reopened.services()).toEqual(['mail', 'portal', 'vendor']);
  });

  it('resolves an actionRef by full key or by id, and only for the exact key', async () => {
    const store = makeStore();
    const w = await store.write(input());
    if (!w.ok) throw new Error('write failed');
    const key = { accountRef: POOL, service: 'vendor', operation: 'rename-app', resourceScope: 'app:client-portal' };
    expect(store.resolveActionRef(key)).toMatchObject({ status: 'resolved', record: { id: w.record.id } });
    expect(store.resolveActionRef(w.record.id).status).toBe('resolved');
    expect(store.resolveActionRef({ ...key, operation: 'edit-redirect-uri' })).toEqual({ status: 'unresolved', reason: 'no-record' });
    expect(store.resolveActionRef('a'.repeat(24))).toEqual({ status: 'unresolved', reason: 'no-record' });
    expect(store.resolveActionRef('not-an-id')).toEqual({ status: 'unresolved', reason: 'invalid-ref' });
  });
});

describe('settings', () => {
  it('resolves an omitted dev-gated setting to on for development agents only', () => {
    expect(resolveDevGatedEnabled(undefined, true)).toBe(true);
    expect(resolveDevGatedEnabled(undefined, false)).toBe(false);
    expect(resolveDevGatedEnabled(false, true)).toBe(false);
    expect(resolveDevGatedEnabled(true, false)).toBe(true);
  });
});
