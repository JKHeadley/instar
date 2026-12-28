import { it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { LiveConfig } from '../../src/config/LiveConfig.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { ReplicatedKindRegistry } from '../../src/core/ReplicatedRecordEnvelope.js';
import { PROJECT_MOMENTUM_KIND_REGISTRATION, gatedMomentumWrite } from '../../src/core/ProjectMomentumRecords.js';
import { startProjectMomentumForServer } from '../../src/server/projectMomentumRuntime.js';

// Boot the actual gate without querying a real account or starting background work.
vi.mock('../../src/core/githubRuntime.js', () => ({ createAuthenticatedGhExec: () => null }));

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
