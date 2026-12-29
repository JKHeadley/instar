import { expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MultiMachineCoordinator } from '../../src/core/MultiMachineCoordinator.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { StateManager } from '../../src/core/StateManager.js';
import { SleepController, sleepRequestWriter } from '../../src/monitoring/SleepController.js';

it('a normally initialized single machine can request sleep after the idle period', async () => {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sleep-lease-'));
  const coordinator = new MultiMachineCoordinator(new StateManager(stateDir), { stateDir });
  try {
    const registry = coordinator.managers.identityManager;
    const self = await registry.generateIdentity({ name: 'desk' });
    coordinator.start();
    expect(coordinator.enabled).toBe(true);
    expect(coordinator.holdsLease()).toBe(true);
    const startedAt = Date.now();
    let now = startedAt;
    const controller = new SleepController({
      sample: () => ({
        now, lastActivityAt: null, lastInboundAt: null, runningSessions: 0,
        leaseActive: coordinator.enabled,
        holdsLease: coordinator.enabled ? coordinator.holdsLease() : false,
        inflightWork: false, nextScheduledJobAt: now + 600_000,
      }),
      requestSleep: sleepRequestWriter(stateDir),
    }, { enabled: true, dryRun: false, startedAt, thresholds: { deepIdleMs: 900_000 } });
    now += 899_999;
    expect(controller.tick().decision).toBe('idle-shallow');
    now++;
    expect(controller.tick().decision).toBe('would-sleep');
    expect(fs.existsSync(path.join(stateDir, 'state', 'sleep-requested.json'))).toBe(true);
    expect(coordinator.holdsLease()).toBe(true);

    // A peer that has never sent a heartbeat still counts on the next sample.
    const data = registry.loadRegistry();
    data.machines.m_offline = { ...data.machines[self.machineId], role: 'standby', lastSeen: new Date(0).toISOString() };
    registry.saveRegistry(data);
    expect(controller.tick().decision).toBe('keep-awake');
    data.machines.m_offline.status = 'pending';
    registry.saveRegistry(data);
    expect(controller.tick().decision).toBe('keep-awake');
    data.machines.m_offline.status = 'revoked';
    registry.saveRegistry(data);
    expect(controller.tick().decision).toBe('would-sleep');
    registry.saveRegistry({ ...data, machines: {} });
    expect(controller.tick().decision).toBe('keep-awake');
    fs.writeFileSync(registry.registryPath, '{');
    expect(controller.tick().decision).toBe('keep-awake');
  } finally {
    coordinator.stop();
    SafeFsExecutor.safeRmSync(stateDir, { recursive: true, force: true, operation: 'sleep-lease-test' });
  }
});
