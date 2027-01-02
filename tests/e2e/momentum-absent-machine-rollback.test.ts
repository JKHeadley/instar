import { it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { MachineEvidenceStore } from '../../src/core/MachineEvidenceStore.js';
import { MachinePoolRegistry } from '../../src/core/MachinePoolRegistry.js';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { PROJECT_MOMENTUM_KIND_REGISTRATION, gatedMomentumWrite } from '../../src/core/ProjectMomentumRecords.js';
import { startProjectMomentumForServer } from '../../src/server/projectMomentumRuntime.js';
import { ChiefOfStaffLoop, CHIEF_OF_STAFF_LOOP_DEFAULTS } from '../../src/core/ChiefOfStaffLoop.js';
import { buildBindingPut } from '../../src/core/ChiefOfStaffStore.js';

// Boot the actual gate without querying a real account or starting background work.
vi.mock('../../src/core/githubRuntime.js', () => ({ createAuthenticatedGhExec: () => null }));

it('keeps the Momentum gate open for a sleeping reader only while its pairing and report hold', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momentum-readers-'));
  const config = { stateDir, projectDir: stateDir, projectName: 'sample', projectMomentum: { enabled: true } };
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(config));
  const liveConfig = new LiveConfig(stateDir);
  const registry = new ReplicatedKindRegistry();
  registry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);
  const self = { projectMomentumS12: true, projectMomentumS12b: true };
  let now = Date.now();
  let pairing: string | null = 'first';
  const start = () => new MachinePoolRegistry({
    evidenceStore: new MachineEvidenceStore(stateDir, () => now),
    listMachines: () => [{ machineId: 'home' }, { machineId: 'away' }],
    selfMachineId: () => 'home', pairingOf: () => pairing, now: () => now,
    clockSkewToleranceMs: 300000, failoverThresholdMs: 60000,
  });
  vi.useFakeTimers();
  try {
    start().recordHeartbeat({ machineId: 'away', seamlessnessFlags: { stateSyncReceive: self } });
    now += 9 * 86400000;
    let pool = start();
    const runtime = await startProjectMomentumForServer(() => ({
      journal: { flush() {}, readKindComplete: () => ({ complete: true, entries: [] }) },
      registry, selfMachineId: 'home',
      s12Pool: { machines: () => pool.momentumGateMachines?.() ?? [], selfReceive: () => self },
      deps: { config, liveConfig, selfMachineId: 'home', holdsLease: () => false, localVerify: () => null,
        runningSessions: () => [], cosLoop: () => null, subscribeStop: null, codexRolloutFor: () => null } as never,
    }));
    const gate = runtime.s12bGateOpen!;
    expect(gate()).toBe(true);
    const capacity = pool.getCapacity('away')!;
    expect(capacity.online).toBe(false);
    expect(capacity.seamlessnessFlags).toBeUndefined();
    for (const other of ['second', null]) {
      pairing = other;
      pool = start();
      expect(gate()).toBe(false);
    }
    pairing = 'first';
    pool = start();
    expect(gate()).toBe(true);
    pool.recordHeartbeat({ machineId: 'away', seamlessnessFlags: { stateSyncReceive: self } });
    pool.recordHeartbeat({ machineId: 'away', seamlessnessFlags: { stateSyncReceive: { projectMomentumS12: true } } });
    expect(gate()).toBe(false);
    pool = start();
    expect(gate()).toBe(false);
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
    liveConfig.stop();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/momentum-absent-machine-rollback.test.ts' });
  }
}, 30000);

it('reads temporary absences at startup and restores the write guard when the setting is removed', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momentum-rollback-'));
  const configFile = path.join(stateDir, 'config.json');
  const until = new Date(Date.now() + 3600000).toISOString();
  const config = { stateDir, projectDir: stateDir, projectName: 'sample', projectMomentum: { enabled: true, absentMachines: [{ machineId: 'away', until }] } };
  fs.writeFileSync(configFile, JSON.stringify(config));
  const liveConfig = new LiveConfig(stateDir);
  const registry = new ReplicatedKindRegistry();
  registry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);
  const self = { projectMomentumS12: true, projectMomentumS12b: true };
  const peer = { machineId: 'away', stateSyncReceive: null };
  vi.useFakeTimers();
  try {
    const runtime = await startProjectMomentumForServer(() => ({
      journal: { flush() {}, readKindComplete: () => ({ complete: true, entries: [] }) },
      registry, selfMachineId: 'home',
      s12Pool: { machines: () => [peer], selfReceive: () => self },
      deps: { config, liveConfig, selfMachineId: 'home', holdsLease: () => false, localVerify: () => null,
        runningSessions: () => [], cosLoop: () => null, subscribeStop: null, codexRolloutFor: () => null } as never,
    }));
    const gate = runtime.s12bGateOpen!;
    expect(gate()).toBe(true);
    const emitted: string[] = [];
    const write = gatedMomentumWrite(gate, r => { emitted.push(r.type); return { outcome: 'emitted' }; });
    write({ type: 'owner-card' });
    fs.writeFileSync(configFile, JSON.stringify({ projectMomentum: { enabled: true } }));
    liveConfig.forceRefresh();
    expect(liveConfig.get('projectMomentum.absentMachines', [])).toEqual([]);
    expect(gate()).toBe(false);
    expect(write({ type: 'owner-card' }).outcome).toBe('gated:projectMomentumS12');
    expect(write({ type: 'momentum-state' }).outcome).toBe('emitted');
    expect(emitted).toEqual(['owner-card', 'momentum-state']);
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
    liveConfig.stop();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/momentum-absent-machine-rollback.test.ts' });
  }
}, 30000);

it('checks an ordinary project on five machines even when one report is old and keeps enrollment separate', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momentum-inspection-'));
  const config = { stateDir, projectDir: stateDir, projectName: 'sample', projectMomentum: { enabled: true } };
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(config));
  const liveConfig = new LiveConfig(stateDir);
  const registry = new ReplicatedKindRegistry();
  registry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);
  const old = Date.now() - 4 * 86400000;
  const pool = ['home', 'east', 'west', 'north', 'south'].map(machineId => ({ machineId, lastSeen: machineId === 'west' ? old : Date.now() }));
  let complete = true;
  const key = 'telegram:11';
  const data = { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: key, recordKey: 'node:11',
    hlc: { physical: old, logical: 0, node: 'home' }, op: 'put',
    body: { conversationKey: key, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' },
      target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] } };
  const entries = [{ data }];
  let pacing: (key: string) => unknown = () => undefined;
  vi.useFakeTimers();
  try {
    await startProjectMomentumForServer(() => ({
      journal: { flush() {}, readKindComplete: () => ({ complete, entries }) },
      registry, selfMachineId: 'home',
      onReady: pm => { pacing = pm.pacing; },
      deps: { config, liveConfig, selfMachineId: 'home', holdsLease: () => false, localVerify: () => null,
        enrollmentMachines: () => pool, runningSessions: () => [], cosLoop: () => null, subscribeStop: null, codexRolloutFor: () => null } as never,
    }));
    expect(pacing('telegram:22')).toBe('inspect-only');
    expect(pacing(key)).toEqual(expect.any(Object));
    complete = false;
    expect(pacing('telegram:22')).toBe('unknown');
    complete = true;
    entries.push({ data: { ...data, conversationKey: 'telegram:22', recordKey: 'node:22', body: { ...data.body, nodeId: '' } } });
    expect(pacing('telegram:22')).toBe('unknown');
    entries.pop();
    pool.splice(1);
    expect(pacing('telegram:22')).toBeNull();
    pool.pop();
    expect(pacing('telegram:22')).toBe('unknown');
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
    liveConfig.stop();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/momentum-absent-machine-rollback.test.ts' });
  }
}, 30000);

it('reads the journal a few times in a round over the projects, not once more for every project there is', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'momentum-round-'));
  const config = { stateDir, projectDir: stateDir, projectName: 'sample', projectMomentum: { enabled: true } };
  fs.writeFileSync(path.join(stateDir, 'config.json'), JSON.stringify(config));
  const liveConfig = new LiveConfig(stateDir);
  const registry = new ReplicatedKindRegistry();
  registry.register(PROJECT_MOMENTUM_KIND_REGISTRATION);
  const at = Date.now() - 3600000;
  const hlc = { physical: at, logical: 0, node: 'home' };
  const keys = Array.from({ length: 20 }, (_, i) => `telegram:${100 + i}`);
  const followed = keys.slice(0, 3);
  const entries = followed.map((key) => ({ data: { recordType: 'milestone-node', writerRole: 'project-session', conversationKey: key, recordKey: `node:${key}`, hlc, op: 'put',
    body: { conversationKey: key, nodeId: 'n1', parentId: 'root', title: 't', result: 'r', check: { type: 'pr-merged', spec: '1' },
      target: '2026-11-30T00:00:00Z', forecast: 'f', status: 'active', confidence: 'medium', dependsOn: [] } } }));
  const bound = keys.map((key) => ({ data: buildBindingPut({ conversationKey: key, goal: `Sample ${key}`, checkCadenceHours: 24, doneDefinition: [{ id: 'a', kind: 'judgment', text: 'Done' }],
    linked: { repos: ['o/r'], branches: ['b'] }, confirmedBy: 'owner', confirmedAt: new Date(at).toISOString() } as never)(hlc, 'home')!, origin: 'home' }));
  let reads = 0;
  let readings = 0;
  let complete = true;
  let pacing: (key: string) => never = () => null as never;
  const cos = new ChiefOfStaffLoop({ now: () => Date.now(), machineId: 'home', enabled: () => true, holdsLease: () => true, config: () => CHIEF_OF_STAFF_LOOP_DEFAULTS,
    momentumPacing: (key: string) => pacing(key), journal: { loadUnion: () => bound } } as never);
  const parkedAsked = vi.spyOn(cos, 'projectsSummary');
  let holds = false;
  const advertises = { projectMomentumS12: true, projectMomentumS12b: true };
  vi.useFakeTimers();
  try {
    const runtime = await startProjectMomentumForServer(() => ({
      journal: { flush() { readings += 1; }, readKindComplete: () => { reads += 1; return { complete, entries }; } },
      registry, selfMachineId: 'home',
      s12Pool: { machines: () => [], selfReceive: () => advertises },
      onReady: pm => { pacing = pm.pacing as never; },
      deps: { config, liveConfig, selfMachineId: 'home', holdsLease: () => holds, localVerify: () => null,
        enrollmentMachines: () => [{ machineId: 'home' }], runningSessions: () => [], cosLoop: () => cos, subscribeStop: null, codexRolloutFor: () => null,
        s12b: { inventoryReaders: { profileListings: async () => [], vaultItemNames: async () => [], capabilityRegistry: async () => [], accessHeld: async () => [] },
          resolveChiefOfStaff: async () => null, resolveConversation: async () => null, sendRequest: async () => ({ delivered: false }), wake: async () => ({ sent: false }) } } as never,
    }));
    expect(cos.projectsSummary()).toHaveLength(20);
    // A list of all projects reads the journal once, also an unreadable one, and says of each project what a question about it alone says.
    for (const readable of [true, false]) {
      complete = readable;
      expect(cos.projectsSummary()).toEqual(keys.map((key) => cos.projectsSummary(key)[0]));
      for (const list of [() => cos.projectsSummary(), () => cos.projectsOverview()!]) {
        // Every reading begins with one flush, whether it goes to the journal or to the saved history.
        readings = 0;
        expect(list()).toHaveLength(20);
        expect(readings).toBe(1);
      }
    }
    complete = true;
    parkedAsked.mockClear();
    holds = true;
    reads = 0;
    await runtime.ownerFix!.tick();
    expect(parkedAsked.mock.calls).toEqual(followed.map((key) => [key]));
    expect(reads).toBeLessThan(keys.length);
  } finally {
    vi.clearAllTimers();
    vi.useRealTimers();
    liveConfig.stop();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'tests/e2e/momentum-absent-machine-rollback.test.ts' });
  }
}, 30000);
