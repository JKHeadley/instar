/**
 * Server-boot wiring for the host-wide shared spawn cap (docs/specs/host-wide-spawn-cap.md D1).
 *
 * Kept OUT of `server.ts` on purpose: that file's start function sits at the type checker's
 * control-flow-analysis size limit, so the wiring lives here and the server calls three one-liners.
 *
 * - `wireHostSpawnSemaphore`: configure the process-wide semaphore with the agent's own cap, the
 *   reservation, and the SHARED-cap deps (agent id, version, kill switch, heartbeat, reserve share,
 *   audit sink `logs/spawn-cap.jsonl`), then declare this process's row and start the heartbeat.
 *   `intelligence.spawnCap.sharedCap: false` is the kill switch: the process enforces its own value
 *   and declares `enforces: 'own'`.
 * - `spawnCapSaturated`: the machine-load reader; an UNREADABLE holders file reads as saturated (the
 *   safe side) until the next lock holder quarantines it.
 * - `feedSpawnCapPressure`: the server's native memory-pressure tier rides this process's declaration
 *   row (every process on the host reads one tier); the row is pushed at once when the tier changes.
 */
import path from 'node:path';

import { BoundedJsonlAudit } from './BoundedJsonlAudit.js';
import {
  configureHostSpawnSemaphore, getHostSpawnSemaphore, startHostSpawnDeclarationHeartbeat,
  type InteractivePriorityConfig,
} from './hostSpawnSemaphore.js';
import type { NativeMemoryPressure } from './machineLoadReport.js';
import type { InstarConfig } from './types.js';

export function wireHostSpawnSemaphore(config: InstarConfig, interactivePriority: InteractivePriorityConfig): void {
  const sc = config.intelligence?.spawnCap;
  const audit = new BoundedJsonlAudit({ file: path.join(config.stateDir, 'logs', 'spawn-cap.jsonl') });
  configureHostSpawnSemaphore({
    maxConcurrent: sc?.maxConcurrent,
    acquireMs: sc?.acquireMs,
    waitersMax: sc?.waitersMax,
    interactivePriority,
    sharedCap: {
      agentId: config.projectName,
      instarVersion: config.version ?? '0.0.0',
      enforces: sc?.sharedCap === false ? 'own' : 'shared',
      heartbeatMs: sc?.declarationHeartbeatMs,
      reserveShare: sc?.reserveShare,
      audit: (row) => audit.append({ at: new Date().toISOString(), ...row }),
    },
  });
  startHostSpawnDeclarationHeartbeat();
}

/** trustworthy-machine-load: is the host's spawn cap full (or unknowable, which counts as full)? */
export function spawnCapSaturated(): boolean {
  const st = getHostSpawnSemaphore().peek();
  return st.holdersUnreadable === true || st.liveHolders >= st.cap;
}

/** D1.3: record the sampler's native memory-pressure tier; a tier CHANGE pushes the row at once. */
export function feedSpawnCapPressure(tier: NativeMemoryPressure | null | undefined): void {
  const sem = getHostSpawnSemaphore();
  if (sem.notePressureSample(tier ?? null)) sem.declare();
}
