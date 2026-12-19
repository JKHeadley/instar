/**
 * Project Momentum S10: the running S10 runtime on this server, for the route mounts (routes.ts) and the Chief of Staff
 * executor (server.ts) to reach without threading a new option through AgentServer. Null whenever Momentum is not built
 * on this server, so every reader falls back to its pre-S10 behaviour.
 */
import type { S10Runtime } from './projectMomentumS10Runtime.js';

let current: S10Runtime | null = null;

export function setProjectMomentumS10(rt: S10Runtime | null): void { current = rt; }
export function getProjectMomentumS10(): S10Runtime | null { return current; }

/**
 * §6: the mesh send for routing a stopgap action to the machine that owns the session, available whether or not
 * Momentum is built here (with Momentum off, the legacy behaviour still runs on the owning machine).
 */
let meshSend: ((machineId: string, command: Record<string, unknown>) => Promise<unknown>) | null = null;
export function setMomentumMeshSend(fn: typeof meshSend): void { meshSend = fn; }
export function getMomentumMeshSend(): typeof meshSend { return meshSend; }
