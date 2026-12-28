/**
 * Unit test files that may share test processes (`monitoring.localVerify.laneShards.shareProcesses`).
 *
 * The files named in SHARED_LIST_PATH run first, several files one after the other in each process.
 * Only a clean pass there counts. Every other file, and every listed file that did not pass cleanly,
 * then runs as before, each in a process of its own: a shared process can never make a run red.
 * The check of main never shares, so once a day every file is seen in a process of its own.
 *
 * A file that leaves something behind, passes only alone, or is red in the check of main takes itself
 * off the list on this machine (SHARED_OFF_FILE). Test code could write that file: it can only send a
 * file back to a process of its own.
 */
import type { FileCounts, ParsedLaneReport } from './laneReport.js';

export const SHARED_LIST_PATH = 'tests/setup/shared-process-files.json';
export const SHARED_OFF_FILE = 'shared-process-off.json';
export const SHARED_PART = 'unit-shared';
export const SHARED_FLAGS: readonly string[] = Object.freeze(['--no-isolate', '--poolOptions.forks.isolate=false']);
/** Names the file the guard in tests/setup/shared-process-guard.ts writes to; without it the guard does nothing. */
export const SHARED_LEAKS_ENV = 'LOCAL_VERIFY_SHARED_LEAKS_FILE';
const MAX_BYTES = 2 * 1024 * 1024;

const names = (v: unknown): string[] => (Array.isArray(v) ? v.filter((f): f is string => typeof f === 'string') : []);

function readJson(text: string | null): unknown {
  if (text === null || text.length > MAX_BYTES) return null;
  try { return JSON.parse(text); } catch { return null; } // @silent-fallback-ok: an unreadable list means every file keeps a process of its own
}

export function readSharedOff(text: string | null): Record<string, string> {
  const v = readJson(text);
  return v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string')) : {};
}

/** A filter of the test tool matches any path that contains it: a path that could match a second file stays out. */
const plain = (f: string): boolean => f.lastIndexOf('tests/') === 0 && f.indexOf('.test.ts') === f.length - '.test.ts'.length;

/** The files of this lane part that share processes: listed, not taken off, not touched by the change itself. */
export function sharedFiles(files: readonly string[], listText: string | null, off: Readonly<Record<string, string>>, changed: ReadonlySet<string> | null): string[] {
  if (changed === null) return [];
  const listed = new Set(names(readJson(listText)));
  const odd = files.map((f) => f.toLowerCase()).filter((f) => !plain(f));
  return files.filter((f) => {
    const l = f.toLowerCase();
    return listed.has(f) && !(f in off) && !changed.has(f) && plain(l) && !odd.some((o) => o.includes(l));
  }).sort();
}

const cleanPass = (c: FileCounts | undefined): boolean => !!c && c.failed === 0 && !c.message && c.passed + c.skipped + c.todo > 0;

/** The files whose shared pass counts; null when the process as a whole cannot be trusted, and then every file runs again. */
export function sharedPasses(files: readonly string[], part: { report: ParsedLaneReport | null; status: number | null; signal: string | null; unhandled: number | null; taskUpdateTimeouts?: number }): Set<string> | null {
  if (!part.report || part.signal || (part.status !== 0 && part.status !== 1) || part.unhandled === null || part.taskUpdateTimeouts) return null;
  const wanted = new Set(files);
  if ([...part.report.files.keys()].some((f) => !wanted.has(f))) return null;
  const passed = new Set(files.filter((f) => cleanPass(part.report!.files.get(f))));
  // A failed exit has to be explained by a file that did not pass.
  return part.status === 1 && passed.size === files.length ? null : passed;
}

/** The guard's lines: file -> what it left behind. */
export function readLeaks(text: string | null, files: readonly string[]): Record<string, string> {
  const wanted = new Set(files);
  const out: Record<string, string> = {};
  for (const line of (text ?? '').slice(0, MAX_BYTES).split('\n')) {
    const v = readJson(line || null) as { file?: unknown; left?: unknown } | null;
    if (v && typeof v.file === 'string' && wanted.has(v.file)) out[v.file] = `left behind: ${names(v.left).slice(0, 5).join(', ')}`.slice(0, 300);
  }
  return out;
}
