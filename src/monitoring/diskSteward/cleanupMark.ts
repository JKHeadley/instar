/**
 * Empty files that say whether an agent's automatic cleanups are alive, readable from outside.
 *
 * An agent has two cleaners, one for caches and one for work copies, and they used to say so only
 * inside that agent. Each keeps its own pair, so a living one never hides a dead one. The daily
 * whole-disk measurement reads only the times here and opens no settings and no content:
 *   last-cleanup-<cleaner>   its time = the cleanup last ended well, or looked and had no reason to run
 *   cleanup-off-<cleaner>    present = the cleanup is switched off (or only a preview)
 */
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../core/SafeFsExecutor.js';

export const CLEANERS = ['caches', 'work-copies'] as const;
export type Cleaner = (typeof CLEANERS)[number];
const aliveFile = (which: Cleaner): string => `last-cleanup-${which}`;
const offFile = (which: Cleaner): string => `cleanup-off-${which}`;
/** A cleanup that is on and silent for longer than this has stopped. */
export const CLEANUP_STOPPED_AFTER_MS = 2 * 86_400_000;
/** The regular watch renews the time at most this often. */
export const CLEANUP_RENEW_MS = 86_400_000;

/** Where an agent keeps its disk marks, from its `.instar` folder. */
export const cleanupMarkDir = (stateDir: string): string => path.join(stateDir, 'state', 'disk-steward');

export type CleanupState = 'alive' | 'stopped' | 'off' | 'never-seen';
export interface AgentCleanup { agent: string; cleaner: Cleaner; state: CleanupState; at?: number }

function put(dir: string, name: string, now: number): void {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name);
  fs.closeSync(fs.openSync(file, 'a', 0o600));
  fs.utimesSync(file, new Date(now), new Date(now));
}

/** The cleanup is alive now. Throws when the disk refuses the write; the caller logs it. */
export function markCleanupAlive(dir: string, which: Cleaner, now: number): void { put(dir, aliveFile(which), now); }

/** Set or remove the "switched off" file, so a choice changed later is never shown wrongly. */
export function markCleanupOff(dir: string, which: Cleaner, off: boolean, now: number): void {
  const file = path.join(dir, offFile(which));
  const there = fs.existsSync(file);
  if (off && !there) put(dir, offFile(which), now);
  if (!off && there) SafeFsExecutor.safeUnlinkSync(file, { operation: 'src/monitoring/diskSteward/cleanupMark.ts:markCleanupOff' });
}

/** What the files of one cleaner of the agent at `agentPath` say. A link, a missing file and a time in the future count as never seen. */
export function readCleanup(lstat: (p: string) => fs.Stats | null, agentPath: string, cleaner: Cleaner, now: number): Omit<AgentCleanup, 'agent'> {
  const timeOf = (name: string): number | null => {
    const st = lstat(path.join(cleanupMarkDir(path.join(agentPath, '.instar')), name));
    return st && !st.isSymbolicLink() && st.isFile() && st.mtimeMs <= now + 60_000 ? st.mtimeMs : null;
  };
  if (timeOf(offFile(cleaner)) !== null) return { cleaner, state: 'off' };
  const at = timeOf(aliveFile(cleaner));
  if (at === null) return { cleaner, state: 'never-seen' };
  return { cleaner, state: now - at > CLEANUP_STOPPED_AFTER_MS ? 'stopped' : 'alive', at };
}
