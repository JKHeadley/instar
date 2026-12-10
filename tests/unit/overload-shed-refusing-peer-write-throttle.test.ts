// safe-fs-allow: test fixture cleanup uses SafeFsExecutor.safeRmSync on tmp dirs only.
/**
 * OverloadShedPlanner: a peer that keeps refusing work must not make the planner rewrite
 * its state file on every 15 s tick (a sync write on a machine that is already overloaded).
 * The stamp is persisted when first seen and then at most once a minute.
 */
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { OverloadShedPlanner, DEFAULT_OVERLOAD_SHED } from '../../src/core/OverloadShedPlanner.js';
import { PlacementExecutor } from '../../src/core/PlacementExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import type { MachineCapacity } from '../../src/core/types.js';
import type { MachineLoadReport } from '../../src/core/machineLoadReport.js';

const SELF = 'm_self';
const PEER = 'm_peer';

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length) SafeFsExecutor.safeRmSync(dirs.pop()!, { recursive: true, force: true, operation: 'tests/unit/overload-shed-refusing-peer-write-throttle.test.ts cleanup' });
});

function row(id: string, over: Partial<MachineCapacity> = {}): MachineCapacity {
  return {
    machineId: id, online: true, clockSkewStatus: 'ok', loadAvg: 1, activeSessionCount: 1, maxSessions: 10, memPressure: 'low',
    loadVerdict: 'ok', liveness: { state: 'live', evidenceAgeMs: 5_000, evidenceAt: 'x', source: 'direct' }, ...over,
  };
}
const refusingReport: MachineLoadReport = {
  bootId: 'b', seq: 1, sampleAgeMs: 0, platform: 'darwin', cores: 8, totalMemBytes: 1, loadPerCore: 0.5,
  cpuIdlePct: 60, memAvailablePct: 50, memPressureNative: 'normal', eventLoopLagP99Ms: 10,
  sessionsActive: 1, sessionsMax: 10, spawnCapSaturated: false, testRunnerSaturated: false,
  verdict: 'ok', uptimeS: 1000, admissionEnforced: true, acceptingWork: false,
};

describe('OverloadShedPlanner — refusing-peer stamp is persisted at most once a minute', () => {
  it('writes on first sight, not on the next 15 s ticks, and again after 60 s', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'overload-shed-throttle-'));
    dirs.push(dir);
    const statePath = path.join(dir, 'state', 'overload-shed.json');
    const t0 = 1_700_000_000_000;
    let now = t0;
    const planner = new OverloadShedPlanner({
      config: () => ({ ...DEFAULT_OVERLOAD_SHED, enabled: true }),
      selfMachineId: () => SELF,
      admission: () => ({ acceptingWork: true, enforced: true }), // not a source: only the peer stamp can dirty the state
      capacities: () => [row(SELF), row(PEER, { loadReport: refusingReport, loadReportAgeMs: 1_000 })],
      ownedTopics: () => [],
      ownerOf: () => SELF,
      placement: new PlacementExecutor(),
      statePath,
      now: () => now,
    });
    const persisted = (): number => JSON.parse(fs.readFileSync(statePath, 'utf-8')).lastRefusingAt[PEER];

    planner.tick();
    expect(persisted()).toBe(t0);
    for (let i = 1; i <= 3; i++) {
      now = t0 + i * 15_000;
      planner.tick();
      expect(persisted()).toBe(t0); // no rewrite inside the minute
    }
    // The in-memory stamp still moves every tick, so the peer stays barred as a target.
    expect(planner.status().recentlyRefusingPeers).toEqual([PEER]);
    now = t0 + 60_000;
    planner.tick();
    expect(persisted()).toBe(t0 + 60_000);
  });
});
