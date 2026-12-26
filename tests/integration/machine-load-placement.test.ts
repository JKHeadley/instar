/**
 * Integration test (§L4): placement goes by the load the machine itself measures. A
 * machine that names no running session but is busy is NOT chosen for new work; the
 * machine that is really free is.
 */
import { describe, it, expect } from 'vitest';
import { PlacementExecutor } from '../../src/core/PlacementExecutor.js';
import type { MachineCapacity } from '../../src/core/types.js';

describe('machine load → PlacementExecutor (§L4)', () => {
  it('a machine with no sessions but a high measured load is not selected for placement', () => {
    const capacities: MachineCapacity[] = [
      { machineId: 'busybox', online: true, clockSkewStatus: 'ok', loadAvg: 14, activeSessionCount: 0, maxSessions: 10, memPressure: 'high', capabilities: ['sessions'] },
      { machineId: 'freebox', online: true, clockSkewStatus: 'ok', loadAvg: 0.3, activeSessionCount: 0, maxSessions: 10, memPressure: 'low', capabilities: ['sessions'] },
    ];

    const decision = new PlacementExecutor().decide({ sessionKey: 'new', topicMetadata: {}, machineRegistry: capacities, reason: 'new' });
    expect(decision.outcome).toBe('placed');
    expect(decision.chosenMachine).toBe('freebox');
  });
});
