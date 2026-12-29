/**
 * stoppedCommands — a person's stop also ends the commands the session had started.
 *
 * Ending a session closes its terminal. Claude Code then ends its own commands; Codex starts each
 * command in a process group of its own, and those run on. The link between a command and its
 * session is only visible while the session lives, so the process tree is read right before the
 * session is ended (`noteCommands`) and worked off afterwards (`endNotedCommands`).
 *
 * What is signalled: single process numbers that stood below this session's own pane at the stop,
 * each one checked again (number, start time, parent) right before every signal. Never a name, a
 * pattern or a group. Any doubt means no signal, and the program is named to the person instead.
 * A program that had cut itself loose earlier is only named.
 */
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { withSyncOp } from './InFlightSyncOpMarker.js';

/** How the commands of a stopped session ended. `running` names programs only, never a command line. */
export type StoppedCommands = { state: 'ended' } | { state: 'unknown' } | { state: 'running'; names: string[] };

export interface ProcessRow {
  pid: number;
  ppid: number;
  zombie: boolean;
  /** Identity of the start: the kernel's own tick count on Linux, ps's start second elsewhere. */
  start: string;
  startedMs: number;
  name: string;
}

export interface NotedCommands {
  pane: number;
  /** Who takes over a program whose parent ended: 1, or on Linux an ancestor of the pane (a "subreaper"). */
  adopters: ReadonlySet<number>;
  /** Never signalled: 0, 1, the pane itself, the tmux server, our server and everything above it. */
  refused: ReadonlySet<number>;
  /** Parents before children. The pane is in it, so that its end is watched too. */
  noted: Map<number, ProcessRow>;
  /** Seen below this pane earlier, already cut loose at the stop. Named, never signalled. */
  loose: ProcessRow[];
}

const POLITE_MS = 3_000;
const HARD_MS = 1_000;
const POLL_MS = 200;
const PS_TIMEOUT_MS = 1_500;
const PS_COLUMNS = 'pid=,ppid=,stat=,lstart=,comm=';
const PS_ENV = () => ({ ...process.env, LC_ALL: 'C' });

/** `ps -o pid=,ppid=,stat=,lstart=,comm=` under LC_ALL=C: the start is always five words. */
export function parseProcessRows(out: string): Map<number, ProcessRow> {
  const rows = new Map<number, ProcessRow>();
  for (const line of out.split('\n')) {
    const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\d{4})\s+(.+)$/);
    if (!m) continue;
    const start = m[4].replace(/\s+/g, ' ');
    rows.set(Number(m[1]), {
      pid: Number(m[1]), ppid: Number(m[2]), zombie: m[3].startsWith('Z'), start, startedMs: Date.parse(start),
      name: programName(m[5]),
    });
  }
  return rows;
}

/** The program's own short name, safe to show: no path, no arguments. */
function programName(command: string): string {
  return path.basename(command).replace(/[^\w.+ -]/g, '').trim().slice(0, 30) || 'a program';
}

/** Linux: ps works its start second out anew each time and may differ by one; the kernel's ticks do not. */
function exactStart(row: ProcessRow): ProcessRow {
  if (process.platform !== 'linux') return row;
  try {
    const stat = fs.readFileSync(`/proc/${row.pid}/stat`, 'utf-8');
    const ticks = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
    return { ...row, start: ticks ? `ticks:${ticks}` : 'unreadable' };
  } catch {
    // @silent-fallback-ok — ended meanwhile, or unreadable: no start matches, so nothing is signalled
    return { ...row, start: 'unreadable' };
  }
}

const same = (a: ProcessRow | undefined, b: ProcessRow): boolean =>
  !!a && !a.zombie && b.start !== 'unreadable' && exactStart(a).start === b.start;

/** Programs seen below a pane while the session ran (the watchdog's own look), per session id. */
const seenBelow = new Map<string, Map<number, { startedMs: number; name: string }>>();

/** Called with what the watchdog has just read anyway; starts no program of its own. */
export function rememberCommands(sessionId: string, below: ReadonlyArray<{ pid: number; elapsedMs: number; command: string }>, now = Date.now()): void {
  const seen = seenBelow.get(sessionId) ?? new Map<number, { startedMs: number; name: string }>();
  const current = new Set(below.map((c) => c.pid));
  for (const pid of seen.keys()) if (!current.has(pid) && !exists(pid)) seen.delete(pid);
  for (const c of below) seen.set(c.pid, { startedMs: now - c.elapsedMs, name: programName(c.command.split(' ')[0]) });
  seenBelow.delete(sessionId); // last again: the oldest entry is the one longest without a look
  seenBelow.set(sessionId, seen);
  if (seenBelow.size > 200) seenBelow.delete(seenBelow.keys().next().value!);
}

function exists(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch (err) { return (err as NodeJS.ErrnoException).code !== 'ESRCH'; } // @silent-fallback-ok — only ESRCH proves that it has ended
}

/** The part of the note that needs no process: which rows belong to the pane, and which are never touched. */
export function noteFromRows(rows: ReadonlyMap<number, ProcessRow>, pane: number, tmuxServer: number, ownServer: number, sessionId = ''): NotedCommands | null {
  const root = rows.get(pane);
  if (!root) return null;
  const above = (pid: number): Set<number> => {
    const up = new Set<number>();
    for (let p = rows.get(pid)?.ppid; p !== undefined && p > 0 && !up.has(p); p = rows.get(p)?.ppid) up.add(p);
    return up;
  };
  const refused = new Set([0, 1, pane, tmuxServer, ownServer, ...above(ownServer), ...above(pane)]);
  const children = new Map<number, ProcessRow[]>();
  for (const row of rows.values()) children.set(row.ppid, [...(children.get(row.ppid) ?? []), row]);
  const noted = new Map<number, ProcessRow>([[pane, exactStart(root)]]);
  for (const parent of noted.keys()) { // a Map's keys include those added on the way: parents first
    for (const row of children.get(parent) ?? []) {
      // Our own server, a tmux server and all that hangs below them go on, wherever they were started.
      if (!noted.has(row.pid) && !refused.has(row.pid)) noted.set(row.pid, exactStart(row));
    }
  }
  const adopters = new Set([1, ...above(pane)]);
  const loose: ProcessRow[] = [];
  for (const [pid, before] of seenBelow.get(sessionId) ?? []) {
    const row = rows.get(pid);
    if (row && !noted.has(pid) && !refused.has(pid) && adopters.has(row.ppid) && Math.abs(row.startedMs - before.startedMs) <= 3_000) loose.push(exactStart(row));
  }
  return { pane, adopters, refused, noted, loose };
}

/** Read the tree below the session's own pane. Null = it could not be read: the stop goes on, nothing is signalled. */
export function noteCommands(tmuxPath: string, tmuxSession: string, sessionId: string): NotedCommands | null {
  try {
    const run = (file: string, args: string[], limit: { maxBuffer: number }) => withSyncOp(() => spawnSync(file, args, {
      encoding: 'utf-8', timeout: PS_TIMEOUT_MS, env: PS_ENV(), ...limit,
    }));
    const panes = run(tmuxPath, ['list-panes', '-t', `=${tmuxSession}:`, '-F', '#{pane_pid} #{pid}'], { maxBuffer: 16 * 1024 * 1024 });
    const ids = (panes?.stdout ?? '').match(/^(\d+) (\d+)/);
    if (panes?.status !== 0 || !ids) return null;
    const table = run('ps', ['-axo', PS_COLUMNS], { maxBuffer: 16 * 1024 * 1024 });
    if (table?.status !== 0) return null;
    return noteFromRows(parseProcessRows(table.stdout ?? ''), Number(ids[1]), Number(ids[2]), process.pid, sessionId);
  } catch {
    // @silent-fallback-ok — the stop itself never fails over this; the person hears that it could not be checked
    return null;
  }
}

/** Every process, or only `pids`. Null = ps could not say. */
function readRows(pids?: number[]): Promise<Map<number, ProcessRow> | null> {
  return new Promise((resolve) => {
    execFile('ps', [...(pids ? ['-p', pids.join(',')] : ['-ax']), '-o', PS_COLUMNS], {
      encoding: 'utf8', timeout: PS_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 16 * 1024 * 1024, env: PS_ENV(),
    }, (err, stdout) => {
      // ps ends with 1 when none of the asked numbers runs any more: an answer, not a failure.
      const failed = err && !(pids && (err as { code?: unknown }).code === 1);
      resolve(failed ? null : parseProcessRows(String(stdout ?? '')));
    });
  });
}

export interface EndDeps {
  read: (pids?: number[]) => Promise<ReadonlyMap<number, ProcessRow> | null>;
  signal: (pid: number, signal: 'SIGTERM' | 'SIGKILL') => void;
  politeMs: number;
  hardMs: number;
}

/** End what was noted: polite first, hard after a few seconds. Holds nothing on disk, so nothing is signalled after a restart. */
export async function endNotedCommands(note: NotedCommands | null, deps: Partial<EndDeps> = {}): Promise<StoppedCommands> {
  if (!note) return { state: 'unknown' };
  const read = deps.read ?? readRows;
  const send = deps.signal ?? ((pid, signal) => { process.kill(pid, signal); });
  const late = new Map<number, ProcessRow>();
  const signalled = new Set<string>();

  const signalOne = async (target: ProcessRow, signal: 'SIGTERM' | 'SIGKILL'): Promise<void> => {
    if (!Number.isInteger(target.pid) || target.pid <= 1 || note.refused.has(target.pid)) return;
    if (signalled.has(`${target.pid}:${signal}`)) return;
    const now = await read([target.pid, target.ppid]);
    const row = now?.get(target.pid);
    if (!now || !row || !same(row, target)) return;
    const parent = note.noted.get(target.ppid);
    const parentGone = !parent || !same(now.get(target.ppid), parent);
    if (row.ppid !== target.ppid && !(parentGone && note.adopters.has(row.ppid))) return;
    signalled.add(`${target.pid}:${signal}`);
    try { send(target.pid, signal); } catch { /* @silent-fallback-ok — ended by itself, or not ours: the last look below decides what is said */ }
  };

  /** What still runs of the noted ones. Children that came after the note are remembered to be named. */
  const look = async (): Promise<ProcessRow[] | null> => {
    const rows = await read();
    if (!rows) return null;
    for (const row of rows.values()) {
      if (note.noted.has(row.pid) || note.refused.has(row.pid)) continue;
      const parent = note.noted.get(row.ppid) ?? late.get(row.ppid);
      if (parent && same(rows.get(row.ppid), parent)) late.set(row.pid, exactStart(row));
    }
    return [...note.noted.values(), ...late.values(), ...note.loose].filter((p) => same(rows.get(p.pid), p));
  };

  const mine = (left: ProcessRow[]) => left.filter((p) => note.noted.has(p.pid));
  const round = async (signal: 'SIGTERM' | 'SIGKILL', forMs: number): Promise<ProcessRow[] | null> => {
    const until = Date.now() + forMs;
    let left = await look();
    for (const target of left ? mine(left) : []) await signalOne(target, signal);
    while (left && (mine(left).length > 0 || left.some((p) => late.has(p.pid))) && Date.now() < until) {
      await new Promise((r) => setTimeout(r, POLL_MS));
      left = await look();
    }
    return left;
  };

  let left = await round('SIGTERM', deps.politeMs ?? POLITE_MS);
  if (left && mine(left).length > 0) left = await round('SIGKILL', deps.hardMs ?? HARD_MS);
  if (!left) return { state: 'unknown' };
  return left.length === 0 ? { state: 'ended' } : { state: 'running', names: [...new Set(left.map((p) => p.name))] };
}

/** What the person is told instead of "Session terminated." when that would not be the whole truth; null when it is. */
export function commandsLeftSentence(left: StoppedCommands | null | undefined): string | null {
  if (!left || left.state === 'ended') return null;
  if (left.state === 'unknown') return 'The session has ended, but I could not check whether the commands it started have ended too.';
  const shown = left.names.slice(0, 5).join(', ') + (left.names.length > 5 ? ' and others' : '');
  return `The session has ended, but something it started is still running: ${shown}.`;
}
