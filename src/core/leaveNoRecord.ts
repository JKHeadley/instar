import type { IntelligenceOptions } from './types.js';

/** For an engine with no way to keep a call out of its own session files: refuse, never run it with a record. */
export function refuseLeaveNoRecord(options: IntelligenceOptions | undefined, engine: string): void {
  if (options?.leaveNoRecord) throw new Error(`${engine} cannot run a call without keeping a record of it`);
}
