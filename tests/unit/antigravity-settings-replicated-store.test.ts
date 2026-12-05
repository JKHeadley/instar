/**
 * D114: the agent-wide Antigravity settings (`antigravity.admission.*` reserve and
 * `reviewerModels`) ride a small replicated record store on ReplicatedRecordEmitter.
 * Newest generation wins; a same-generation conflict keeps the stricter reserve and the
 * NEWER model ladder; config.json seeds it once. agentReserve.ts reads from it.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ReplicatedRecordEmitter } from '../../src/core/ReplicatedRecordEmitter.js';
import { ReplicatedKindRegistry, validateReplicatedEnvelope } from '../../src/core/ReplicatedRecordEnvelope.js';
import { HybridLogicalClock, type HlcTimestamp } from '../../src/core/HybridLogicalClock.js';
import { JOURNAL_KINDS } from '../../src/core/CoherenceJournal.js';
import { resolveFinalStateSyncStores } from '../../src/core/resolveStateSyncStores.js';
import {
  AGY_SETTINGS_KIND_REGISTRATION,
  AGY_SETTINGS_RECORD_KEY,
  AGY_SETTINGS_RECORD_KIND,
  AGY_SETTINGS_SEED_REASON,
  AGY_SETTINGS_STORE_KEY,
  agySettingsSeedFromConfig,
  buildAgySettingsPut,
  foldAgySettingsReplicas,
  mergeAgySettings,
  validateAgySettingsFields,
  type AgySettingsRecord,
} from '../../src/providers/adapters/antigravity-cli/settingsReplicatedStore.js';
import {
  AgyAgentReserveStore,
  agyReserveReplicationSeams,
  mergeAgyAgentReserve,
  AGY_RESERVE_REPLICA_SYNC_MS,
  type AgyAgentReserve,
} from '../../src/providers/adapters/antigravity-cli/agentReserve.js';

const NOW = Date.parse('2026-12-02T05:00:00Z');
const rec = (gen: number, five: number, week: number, over: Partial<AgySettingsRecord> = {}): AgySettingsRecord =>
  ({ minFiveHourPct: five, minWeeklyPct: week, reason: 'r', setAtMs: NOW, setBy: 'm', generation: gen, ...over });
const hlc = (physical: number, node = 'm-a'): HlcTimestamp => ({ physical, logical: 0, node });
const NOOP = { bumpSchemaReject: () => {}, bumpDroppedField: () => {}, bumpJailReject: () => {} };

function tmpDir(): string { return fs.mkdtempSync(path.join(os.tmpdir(), 'agy-settings-')); }
function rm(d: string): void { SafeFsExecutor.safeRmSync(d, { recursive: true, force: true, operation: 'tests/unit/antigravity-settings-replicated-store.test.ts' }); }

function realEmitter(enabled: boolean, origin = 'm-self') {
  const registry = new ReplicatedKindRegistry();
  registry.register(AGY_SETTINGS_KIND_REGISTRATION);
  const captured: Array<{ kind: string; data: Record<string, unknown> }> = [];
  const emitter = new ReplicatedRecordEmitter({
    journal: { emitReplicatedRecord: (kind, data) => { captured.push({ kind, data }); return 'accepted'; } },
    clock: new HybridLogicalClock({ node: origin, now: () => NOW }),
    registry,
    origin,
    stores: () => ({ [AGY_SETTINGS_STORE_KEY]: { enabled } }),
    loadWitness: () => undefined,
  });
  return { emitter, captured };
}

describe('D114 kind registration', () => {
  it('the kind is in the journal static registry and registers on the dynamic one', () => {
    expect(JOURNAL_KINDS).toContain(AGY_SETTINGS_RECORD_KIND);
    const r = new ReplicatedKindRegistry();
    expect(() => r.register(AGY_SETTINGS_KIND_REGISTRATION)).not.toThrow();
  });

  it('the store is on with the antigravity-cli framework and the journal; off without either; enabled:false is the kill switch', () => {
    const base = {
      _stateSyncStoresBase: undefined, config: { monitoring: { failureCallouts: { enabled: false } } } as never,
      _appNativeOn: false, _appUnreadOn: false, _accountFollowMeEnabled: false, _pinReplicateEnabled: false,
      _staleOwnerReleaseResolved: false, _chiefOfStaffStoreOn: false, _workBoardOn: false, _projectAppsOn: false,
      _projectAppsCustomOn: false, _suggestionDecisionsOn: false, _ownedRepoOn: false, _telegramTopicNamesOn: false,
    };
    expect(resolveFinalStateSyncStores({ ...base, coherenceJournal: {}, _antigravitySettingsOn: true })?.antigravitySettings).toEqual({ enabled: true });
    expect(resolveFinalStateSyncStores({ ...base, coherenceJournal: null, _antigravitySettingsOn: true })?.antigravitySettings).toBeUndefined();
    expect(resolveFinalStateSyncStores({ ...base, coherenceJournal: {}, _antigravitySettingsOn: false })?.antigravitySettings).toBeUndefined();
    expect(resolveFinalStateSyncStores({ ...base, coherenceJournal: {}, _antigravitySettingsOn: true, _stateSyncStoresBase: { antigravitySettings: { enabled: false } } })?.antigravitySettings).toEqual({ enabled: false });
  });
});

describe('D114 record validation', () => {
  it('accepts a well-formed record; rejects out-of-range, reasonless, fractional generation, junk models', () => {
    expect(validateAgySettingsFields(rec(1, 20, 15) as never)).toEqual(rec(1, 20, 15));
    expect(validateAgySettingsFields({ ...rec(1, 60, 15) } as never)).toBeNull();
    expect(validateAgySettingsFields({ ...rec(1, 20, 15), reason: ' ' } as never)).toBeNull();
    expect(validateAgySettingsFields({ ...rec(1.5, 20, 15) } as never)).toBeNull();
    expect(validateAgySettingsFields({ ...rec(1, 20, 15), reviewerModels: ['ok', 7] } as never)).toBeNull();
    expect(validateAgySettingsFields({ ...rec(1, 20, 15), reviewerModels: ['bad\nname'] } as never)).toBeNull();
    expect(validateAgySettingsFields({ ...rec(1, 20, 15), setBy: '../etc' } as never)).toBeNull();
  });

  it('a real emitter emits a record the envelope validator accepts, keyed `agent`', () => {
    const { emitter, captured } = realEmitter(true);
    const out = emitter.emit(AGY_SETTINGS_STORE_KEY, AGY_SETTINGS_RECORD_KEY, buildAgySettingsPut(rec(2, 25, 15, { reviewerModels: ['gemini-3-pro'] })));
    expect(out.outcome).toBe('emitted');
    expect(captured).toHaveLength(1);
    expect(captured[0].kind).toBe(AGY_SETTINGS_RECORD_KIND);
    const v = validateReplicatedEnvelope(captured[0].data, AGY_SETTINGS_KIND_REGISTRATION.schema, NOOP);
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.storeFields).toEqual(expect.objectContaining({ generation: 2, minFiveHourPct: 25, reviewerModels: ['gemini-3-pro'] }));
    expect(captured[0].data.recordKey).toBe('agent');
  });

  it('a disabled store emits nothing (dark gate)', () => {
    const { emitter, captured } = realEmitter(false);
    emitter.emit(AGY_SETTINGS_STORE_KEY, AGY_SETTINGS_RECORD_KEY, buildAgySettingsPut(rec(1, 20, 15)));
    expect(captured).toHaveLength(0);
  });
});

describe('D114 merge', () => {
  it('newest generation wins either way round', () => {
    expect(mergeAgySettings({ record: rec(1, 40, 40) }, { record: rec(2, 10, 5) })?.record).toEqual(rec(2, 10, 5));
    expect(mergeAgySettings({ record: rec(3, 10, 5) }, { record: rec(2, 40, 40) })?.record).toEqual(rec(3, 10, 5));
  });

  it('same generation, conflicting reserve: the stricter of each wins, in either order', () => {
    const a = { record: rec(4, 30, 10, { setBy: 'm-a' }) };
    const b = { record: rec(4, 20, 25, { setBy: 'm-b' }) };
    const ab = mergeAgySettings(a, b)!.record, ba = mergeAgySettings(b, a)!.record;
    expect(ab).toEqual(ba);
    expect([ab.minFiveHourPct, ab.minWeeklyPct, ab.generation, ab.setBy]).toEqual([30, 25, 4, 'merged']);
  });

  it('same generation, conflicting model ladder: the NEWER write wins (not the lexically smaller)', () => {
    const older = { record: rec(2, 20, 15, { reviewerModels: ['a-model'], setAtMs: NOW }) };
    const newer = { record: rec(2, 20, 15, { reviewerModels: ['z-model'], setAtMs: NOW + 5 }) };
    expect(mergeAgySettings(older, newer)?.record.reviewerModels).toEqual(['z-model']);
    expect(mergeAgySettings(newer, older)?.record.reviewerModels).toEqual(['z-model']);
    // Same wall time: the HLC decides.
    const h1 = { record: rec(2, 20, 15, { reviewerModels: ['a-model'] }), hlc: hlc(NOW + 9) };
    const h0 = { record: rec(2, 20, 15, { reviewerModels: ['z-model'] }), hlc: hlc(NOW) };
    expect(mergeAgySettings(h0, h1)?.record.reviewerModels).toEqual(['a-model']);
    expect(mergeAgySettings(h1, h0)?.record.reviewerModels).toEqual(['a-model']);
  });

  it('a mixed conflict keeps the stricter reserve AND the newer ladder', () => {
    const a = { record: rec(5, 35, 10, { reviewerModels: ['old'], setAtMs: NOW }) };
    const b = { record: rec(5, 20, 20, { reviewerModels: ['new'], setAtMs: NOW + 1 }) };
    const m = mergeAgySettings(a, b)!.record;
    expect([m.minFiveHourPct, m.minWeeklyPct, m.reviewerModels]).toEqual([35, 20, ['new']]);
  });

  it('three machines converge in every arrival order', () => {
    const xs = [
      { record: rec(3, 25, 10, { setBy: 'm-a', setAtMs: NOW, reviewerModels: ['x'] }), hlc: hlc(NOW, 'm-a') },
      { record: rec(3, 15, 30, { setBy: 'm-b', setAtMs: NOW + 2, reviewerModels: ['y'] }), hlc: hlc(NOW + 2, 'm-b') },
      { record: rec(2, 50, 50, { setBy: 'm-c', setAtMs: NOW + 9 }), hlc: hlc(NOW + 9, 'm-c') },
    ];
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const outs = orders.map((o) => JSON.stringify(o.reduce<ReturnType<typeof mergeAgySettings>>((acc, i) => mergeAgySettings(acc, xs[i]), null)!.record));
    expect(new Set(outs).size).toBe(1);
    const r = JSON.parse(outs[0]) as AgySettingsRecord;
    expect([r.generation, r.minFiveHourPct, r.minWeeklyPct, r.reviewerModels]).toEqual([3, 25, 30, ['y']]);
  });

  it('the old peer-pull merge (mergeAgyAgentReserve) follows the same rule', () => {
    const older = rec(2, 20, 15, { reviewerModels: ['a-model'] }) as AgyAgentReserve;
    const newer = rec(2, 20, 15, { reviewerModels: ['z-model'], setAtMs: NOW + 1 }) as AgyAgentReserve;
    expect(mergeAgyAgentReserve(older, newer)?.reviewerModels).toEqual(['z-model']);
  });
});

describe('D114 replica fold', () => {
  const entry = (origin: string, r: AgySettingsRecord, extra: Record<string, unknown> = {}) =>
    ({ origin, data: { ...r, recordKey: 'agent', op: 'put', origin, hlc: hlc(r.setAtMs, origin), ...extra } });

  it('folds every origin; skips dropped origins, forged envelopes, other keys, deletes and invalid rows', () => {
    const good = entry('m-a', rec(2, 20, 15));
    const stricter = entry('m-b', rec(3, 30, 15));
    expect(foldAgySettingsReplicas([good, stricter])?.record.generation).toBe(3);
    expect(foldAgySettingsReplicas([good, stricter], new Set(['m-b']))?.record.generation).toBe(2);
    expect(foldAgySettingsReplicas([{ ...stricter, envelopeOrigin: 'm-x' }, good])?.record.generation).toBe(2);
    expect(foldAgySettingsReplicas([entry('m-b', rec(9, 30, 15), { recordKey: 'other' }), good])?.record.generation).toBe(2);
    expect(foldAgySettingsReplicas([entry('m-b', rec(9, 30, 15), { op: 'delete' }), good])?.record.generation).toBe(2);
    expect(foldAgySettingsReplicas([entry('m-b', rec(9, 90, 15)), good])?.record.generation).toBe(2);
    expect(foldAgySettingsReplicas([])).toBeNull();
  });
});

describe('D114 seed from config.json', () => {
  it('builds generation 1 from antigravity.admission + reviewerModels; null when config sets nothing', () => {
    expect(agySettingsSeedFromConfig({ admission: { minFiveHourPct: 30 } }, NOW, 'm-self'))
      .toEqual({ minFiveHourPct: 30, minWeeklyPct: 15, reason: AGY_SETTINGS_SEED_REASON, setAtMs: NOW, setBy: 'm-self', generation: 1 });
    expect(agySettingsSeedFromConfig({ reviewerModels: ['gemini-3-pro'] }, NOW, null)?.reviewerModels).toEqual(['gemini-3-pro']);
    expect(agySettingsSeedFromConfig({ admission: { minFiveHourPct: 90, minWeeklyPct: 15 } }, NOW, null)?.minFiveHourPct).toBe(50);
    expect(agySettingsSeedFromConfig({}, NOW, null)).toBeNull();
    expect(agySettingsSeedFromConfig(undefined, NOW, null)).toBeNull();
  });
});

describe('D114 AgyAgentReserveStore reads from the replicated store', () => {
  it('set() emits the new generation through a real emitter', () => {
    const dir = tmpDir();
    try {
      const { emitter, captured } = realEmitter(true);
      const store = new AgyAgentReserveStore({ stateDir: dir, selfMachineId: () => 'm-self', replication: agyReserveReplicationSeams({ emitter }) });
      store.set({ minFiveHourPct: 25, minWeeklyPct: 15, reason: 'owner works mornings', reviewerModels: ['gemini-3-pro'] }, NOW);
      expect(captured).toHaveLength(1);
      expect(captured[0].data).toEqual(expect.objectContaining({ generation: 1, minFiveHourPct: 25, setBy: 'm-self', reviewerModels: ['gemini-3-pro'], recordKey: 'agent' }));
    } finally { rm(dir); }
  });

  it('current() folds a peer replica in (newer generation), at most every sync interval, and never re-emits a merge', () => {
    const dir = tmpDir();
    try {
      let now = NOW;
      const emitted: AgyAgentReserve[] = [];
      let replicas: Array<{ origin: string; data: Record<string, unknown> }> = [];
      let loads = 0;
      const store = new AgyAgentReserveStore({
        stateDir: dir, now: () => now,
        replication: { emit: (r) => emitted.push(r), loadReplicas: () => { loads++; return replicas; } },
      });
      store.set({ minFiveHourPct: 20, minWeeklyPct: 15, reason: 'mine' }, NOW);
      emitted.length = 0;
      replicas = [{ origin: 'm-peer', data: { ...rec(4, 35, 20, { setBy: 'm-peer', reviewerModels: ['peer-model'] }), recordKey: 'agent', op: 'put', origin: 'm-peer', hlc: hlc(NOW, 'm-peer') } }];
      const before = loads;
      expect(store.values()).toEqual({ minFiveHourPct: 20, minWeeklyPct: 15 }); // inside the interval: not read yet
      expect(loads).toBe(before);
      now += AGY_RESERVE_REPLICA_SYNC_MS;
      expect(store.values()).toEqual({ minFiveHourPct: 35, minWeeklyPct: 20 });
      expect(store.reviewerModels()).toEqual(['peer-model']);
      expect(store.current()?.generation).toBe(4);
      expect(emitted).toHaveLength(0);
      // The next local write builds on the replicated generation.
      expect(store.set({ minFiveHourPct: 10, minWeeklyPct: 10, reason: 'looser' }, NOW + 1).generation).toBe(5);
    } finally { rm(dir); }
  });

  it('a broken replica reader never breaks the gate read', () => {
    const dir = tmpDir();
    try {
      const store = new AgyAgentReserveStore({ stateDir: dir, replication: { loadReplicas: () => { throw new Error('disk'); } } });
      store.set({ minFiveHourPct: 20, minWeeklyPct: 15, reason: 'x' }, NOW);
      expect(store.values()).toEqual({ minFiveHourPct: 20, minWeeklyPct: 15 });
    } finally { rm(dir); }
  });

  it('seedFromConfig seeds ONCE: writes and emits generation 1, then never again; a config edit does not override', () => {
    const dir = tmpDir();
    try {
      const emitted: AgyAgentReserve[] = [];
      const store = new AgyAgentReserveStore({ stateDir: dir, selfMachineId: () => 'm-self', replication: { emit: (r) => emitted.push(r), loadReplicas: () => [] } });
      const seeded = store.seedFromConfig({ admission: { minFiveHourPct: 30, minWeeklyPct: 20 }, reviewerModels: ['gemini-3-pro'] }, NOW);
      expect(seeded).toEqual(expect.objectContaining({ generation: 1, reason: AGY_SETTINGS_SEED_REASON, minFiveHourPct: 30 }));
      expect(emitted).toHaveLength(1);
      expect(store.seedFromConfig({ admission: { minFiveHourPct: 5, minWeeklyPct: 5 } }, NOW + 1)).toBeNull();
      expect(store.values()).toEqual({ minFiveHourPct: 30, minWeeklyPct: 20 });
      expect(emitted).toHaveLength(1);
    } finally { rm(dir); }
  });

  it('seedFromConfig does not seed when a peer already holds a record (the replica is adopted instead)', () => {
    const dir = tmpDir();
    try {
      const emitted: AgyAgentReserve[] = [];
      const peer = { origin: 'm-peer', data: { ...rec(3, 40, 10, { setBy: 'm-peer' }), recordKey: 'agent', op: 'put', origin: 'm-peer', hlc: hlc(NOW, 'm-peer') } };
      const store = new AgyAgentReserveStore({ stateDir: dir, replication: { emit: (r) => emitted.push(r), loadReplicas: () => [peer] } });
      expect(store.seedFromConfig({ admission: { minFiveHourPct: 5, minWeeklyPct: 5 } }, NOW)).toBeNull();
      expect(store.current()?.generation).toBe(3);
      expect(emitted).toHaveLength(0);
    } finally { rm(dir); }
  });

  it('agyReserveReplicationSeams reads the peer-stream reader for the settings store only', () => {
    const asked: string[] = [];
    const seams = agyReserveReplicationSeams({
      peerStreams: { loadAllOriginRecords: (store) => { asked.push(store); return new Map([['m-p', [{ origin: 'm-p', envelope: { origin: 'm-p' }, data: { x: 1 } }]]]); } },
    });
    expect(seams.emit).toBeUndefined();
    expect(seams.loadReplicas!()).toEqual([{ origin: 'm-p', envelopeOrigin: 'm-p', data: { x: 1 } }]);
    expect(asked).toEqual([AGY_SETTINGS_STORE_KEY]);
  });
});
