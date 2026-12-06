/**
 * The Antigravity account slot folder (spec antigravity-ai-pro-lane §3.1).
 *
 * `~/.instar/accounts/<agent>/antigravity-cli-<slot>/` holds the two agy homes
 * (`toolless/` for reviews, `tools/` for sessions and jobs — config.ts, D1), the run logs
 * (`run-logs/`, D12), review workspaces and `quota-state.json`. It is:
 *   - mode 0700, and everything Instar creates in it is created under umask 077;
 *   - excluded from Time Machine as a whole (`tmutil addexclusion`). At sign-in and at
 *     every upgrade the exclusion is checked with `tmutil isexcluded`; a missing one is
 *     added again, and an Attention item is raised ONLY if that fails.
 * It lives outside the agent home, so Instar's own sync, backup and replication never
 * see it, and follow-me signs in on the other machine rather than copying it (§10).
 */
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../../../core/SafeFsExecutor.js';
import { agySlotFolderOf } from './config.js';

/**
 * The slot folder for an agy home or a pool row's configHome: `<slot>/toolless` or
 * `<slot>/tools` → `<slot>`; the slot folder itself → itself; any other path (an
 * explicit home outside the slot layout) → its parent, the layout's old rule.
 */
export function agySlotFolderForHome(home: string): string {
  return agySlotFolderOf(home) ?? path.dirname(home);
}

/** Create (or tighten) the slot folder to 0700. Returns the folder. */
export function ensureAgySlotFolder(slotDir: string): string {
  withUmask077(() => fs.mkdirSync(slotDir, { recursive: true, mode: 0o700 }));
  fs.chmodSync(slotDir, 0o700);
  return slotDir;
}

/** Run `fn` with umask 077 so files and folders it creates are private to this user. */
export function withUmask077<T>(fn: () => T): T {
  const prev = process.umask(0o077);
  try {
    return fn();
  } finally {
    process.umask(prev);
  }
}

type Exec = (file: string, args: string[]) => Promise<{ code: number; stdout: string; stderr: string }>;

const defaultExec: Exec = (file, args) => new Promise((resolve) => {
  execFile(file, args, { timeout: 30_000 }, (err, stdout, stderr) => {
    const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
    resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
  });
});

export type BackupExclusionOutcome =
  | { state: 'excluded' }
  | { state: 're-excluded' }
  | { state: 'not-applicable'; why: string }
  | { state: 'failed'; detail: string };

/** `tmutil isexcluded` prints `[Excluded]` for an excluded item and `[Included]` otherwise. */
function isExcludedOutput(stdout: string): boolean | null {
  if (/\[Excluded\]/.test(stdout)) return true;
  if (/\[Included\]/.test(stdout)) return false;
  return null;
}

/**
 * Check the whole slot folder is excluded from Time Machine; re-add the exclusion when
 * it is not. `onFailure` (the Attention item) is called only when re-adding fails.
 */
export async function ensureSlotBackupExclusion(
  slotDir: string,
  opts: { exec?: Exec; platform?: NodeJS.Platform; onFailure?: (detail: string) => void } = {},
): Promise<BackupExclusionOutcome> {
  if ((opts.platform ?? process.platform) !== 'darwin') return { state: 'not-applicable', why: 'Time Machine is macOS only' };
  const exec = opts.exec ?? defaultExec;
  const check = async () => {
    const r = await exec('/usr/bin/tmutil', ['isexcluded', slotDir]);
    return r.code === 0 ? isExcludedOutput(r.stdout) : null;
  };
  if (await check() === true) return { state: 'excluded' };
  const add = await exec('/usr/bin/tmutil', ['addexclusion', slotDir]);
  if (add.code === 0 && await check() === true) return { state: 're-excluded' };
  const detail = `could not exclude ${slotDir} from Time Machine: ${(add.stderr || add.stdout).trim().slice(0, 200) || `exit ${add.code}`}`;
  try { opts.onFailure?.(detail); } catch { /* @silent-fallback-ok — attention is observability */ }
  return { state: 'failed', detail };
}

// ─── Run logs (round-6 decision D12, retention round-7 D34) ──────────────────
//
// EVERY agy run log — interactive sessions, jobs, review passes, the canary and
// probes — lives in `<slot>/run-logs/`: a 0700 folder, files 0600 (created under
// umask 077 before agy opens them; agy truncates/appends and keeps the mode). A run
// log names the signed-in email (applyAuthResult), so it never sits in the agent
// state dir (0644, replicated) or a shared tmp dir.
//
// Retention (D34): a LIVE run's log is never removed (registered live at creation,
// finished when the run ends; callers may also protect paths). Probe logs keep their
// own ring of the newest AGY_PROBE_LOG_RING. Every other finished log is kept
// AGY_RUN_LOG_MAX_AGE_MS (7 days), under a AGY_RUN_LOG_SLOT_CEILING_BYTES (200 MB)
// per-slot ceiling that removes the oldest finished logs first. Removal goes
// through SafeFsExecutor.

/** Finished run logs older than this are removed. */
export const AGY_RUN_LOG_MAX_AGE_MS = 7 * 24 * 3_600_000;
/** Per-slot size ceiling for the run-logs folder (oldest finished logs go first). */
export const AGY_RUN_LOG_SLOT_CEILING_BYTES = 200 * 1024 * 1024;
/** Probe logs (identity / model list) keep only this many, newest first. */
export const AGY_PROBE_LOG_RING = 5;
/** Identity lines are read from the head of a run log only (D34). */
export const AGY_LOG_IDENTITY_HEAD_BYTES = 64 * 1024;

/** The kinds of agy run that write a log (part of the file name, for triage and retention). */
export type AgyRunLogKind = 'interactive' | 'job' | 'review' | 'canary' | 'probe';

/** Logs of runs still alive in this process (never pruned). */
const liveRunLogs = new Set<string>();

/** Mark a run's log live (never pruned until markAgyRunLogFinished). */
export function markAgyRunLogLive(file: string): void {
  liveRunLogs.add(path.resolve(file));
}

/** The run ended: its log becomes subject to retention. */
export function markAgyRunLogFinished(file: string): void {
  liveRunLogs.delete(path.resolve(file));
}

/** Is this log registered live? */
export function isAgyRunLogLive(file: string): boolean {
  return liveRunLogs.has(path.resolve(file));
}

/** Test-only: forget every live registration. */
export function _resetAgyRunLogLiveness(): void {
  liveRunLogs.clear();
}

/** `<slot>/run-logs` for an agy home (either purpose) or a slot folder. */
export function agyRunLogDir(homeOrSlot: string): string {
  return path.join(agySlotFolderForHome(homeOrSlot), 'run-logs');
}

/** The slot's job scratch folder (0700): each job's private dir with its 0600 prompt file. */
export function agyJobScratchRoot(homeOrSlot: string): string {
  return path.join(agySlotFolderForHome(homeOrSlot), 'job-scratch');
}

/** Create (or tighten) the slot's job scratch folder to 0700 and return it. */
export function ensureAgyJobScratchRoot(homeOrSlot: string): string {
  const dir = agyJobScratchRoot(homeOrSlot);
  withUmask077(() => fs.mkdirSync(dir, { recursive: true, mode: 0o700 }));
  fs.chmodSync(dir, 0o700);
  return dir;
}

/**
 * Remove every job scratch dir (`agy-scratch-*`) under `root` that is not a live run's
 * (`liveDirs`): the cleanup for exit paths no shell trap sees (SIGKILL, a server crash,
 * a spawn that failed after the prompt file was written). Never throws; returns removed dirs.
 */
export function sweepAgyJobScratch(root: string, liveDirs: ReadonlySet<string>): string[] {
  const removed: string[] = [];
  let names: string[] = [];
  try { names = fs.readdirSync(root); } catch { /* @silent-fallback-ok — no scratch folder yet */ return removed; }
  for (const n of names) {
    if (!n.startsWith('agy-scratch-')) continue;
    const dir = path.join(root, n);
    if (liveDirs.has(dir)) continue;
    try {
      SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'antigravity-cli:job-scratch-sweep' });
      removed.push(dir);
    } catch {
      // @silent-fallback-ok — retried at the next sweep.
    }
  }
  return removed;
}

/** A filename-safe tag (session name, job slug…), bounded. */
function safeTag(tag: string): string {
  return tag.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 100) || 'run';
}

/** The path one run's log will have (no side effects). Unique per (kind, tag, time). */
export function agyRunLogPath(homeOrSlot: string, kind: AgyRunLogKind, tag: string, nowMs: number): string {
  return path.join(agyRunLogDir(homeOrSlot), `${kind}-${safeTag(tag)}-${nowMs}.log`);
}

/** Create `<slot>/run-logs` 0700 (tightening an existing looser folder). Returns it. */
export function ensureAgyRunLogDir(homeOrSlot: string): string {
  const dir = agyRunLogDir(homeOrSlot);
  withUmask077(() => fs.mkdirSync(dir, { recursive: true, mode: 0o700 }));
  fs.chmodSync(dir, 0o700);
  return dir;
}

/**
 * Create one run's log file (empty, 0600) in `<slot>/run-logs`, register it LIVE,
 * apply retention to the folder, and return the path to pass as `--log-file`. The
 * caller calls markAgyRunLogFinished when the run ends. Throws when the folder
 * cannot be created — callers decide their own fallback.
 */
export function createAgyRunLog(homeOrSlot: string, kind: AgyRunLogKind, tag: string, nowMs: number): string {
  ensureAgyRunLogDir(homeOrSlot);
  const file = agyRunLogPath(homeOrSlot, kind, tag, nowMs);
  withUmask077(() => fs.writeFileSync(file, '', { mode: 0o600, flag: 'a' }));
  fs.chmodSync(file, 0o600);
  markAgyRunLogLive(file);
  pruneAgyRunLogs(path.dirname(file), { nowMs });
  return file;
}

/** True when `file` sits directly in a slot's run-logs folder. */
export function isAgyRunLogPath(file: string): boolean {
  return path.basename(path.dirname(path.resolve(file))) === 'run-logs';
}

/** The first `maxBytes` of a log (identity lines are read from the head only, D34). '' when unreadable. */
export function readAgyLogHead(file: string, maxBytes: number = AGY_LOG_IDENTITY_HEAD_BYTES): string {
  let fd: number | null = null;
  try {
    fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(Math.max(0, Math.min(maxBytes, fs.fstatSync(fd).size)));
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    return buf.subarray(0, n).toString('utf8');
  } catch {
    // @silent-fallback-ok — an unreadable log has no identity line; callers treat that as unverified.
    return '';
  } finally {
    if (fd !== null) try { fs.closeSync(fd); } catch { /* @silent-fallback-ok — close of a read-only fd */ }
  }
}

export interface AgyRunLogPruneOptions {
  nowMs?: number;
  maxAgeMs?: number;
  ceilingBytes?: number;
  probeRing?: number;
  /** Extra paths never removed (e.g. logs of sessions known running after a restart). */
  protect?: ReadonlySet<string>;
}

/**
 * Apply D34 retention to one run-logs folder. Never removes a live or protected log.
 * Returns how many files were removed; never throws.
 */
export function pruneAgyRunLogs(dir: string, opts: AgyRunLogPruneOptions = {}): number {
  const nowMs = opts.nowMs ?? Date.now();
  const maxAge = opts.maxAgeMs ?? AGY_RUN_LOG_MAX_AGE_MS;
  const ceiling = opts.ceilingBytes ?? AGY_RUN_LOG_SLOT_CEILING_BYTES;
  const ring = opts.probeRing ?? AGY_PROBE_LOG_RING;
  const protect = new Set([...(opts.protect ?? [])].map((p) => path.resolve(p)));
  let entries: Array<{ file: string; mtimeMs: number; size: number; probe: boolean }>;
  try {
    entries = fs.readdirSync(dir)
      .filter((n) => n.endsWith('.log'))
      .map((n) => {
        const file = path.resolve(dir, n);
        try {
          const st = fs.statSync(file);
          return { file, mtimeMs: st.mtimeMs, size: st.size, probe: n.startsWith('probe-') };
        } catch {
          /* @silent-fallback-ok — vanished between readdir and stat */
          return null;
        }
      })
      .filter((e): e is { file: string; mtimeMs: number; size: number; probe: boolean } => e !== null);
  } catch {
    // @silent-fallback-ok — an unreadable folder is pruned on the next run.
    return 0;
  }
  const keep = (e: { file: string }) => liveRunLogs.has(e.file) || protect.has(e.file);
  const doomed = new Set<string>();
  // Probe ring: the newest `ring` finished probe logs stay.
  const probes = entries.filter((e) => e.probe && !keep(e)).sort((a, b) => b.mtimeMs - a.mtimeMs || b.file.localeCompare(a.file));
  for (const e of probes.slice(ring)) doomed.add(e.file);
  // Age: finished logs older than maxAge go.
  for (const e of entries) if (!keep(e) && nowMs - e.mtimeMs > maxAge) doomed.add(e.file);
  // Ceiling: oldest finished logs first until the folder fits.
  let total = entries.filter((e) => !doomed.has(e.file)).reduce((sum, e) => sum + e.size, 0);
  if (total > ceiling) {
    const oldestFirst = entries.filter((e) => !keep(e) && !doomed.has(e.file)).sort((a, b) => a.mtimeMs - b.mtimeMs || a.file.localeCompare(b.file));
    for (const e of oldestFirst) {
      if (total <= ceiling) break;
      doomed.add(e.file);
      total -= e.size;
    }
  }
  let removed = 0;
  for (const file of doomed) {
    try {
      SafeFsExecutor.safeUnlinkSync(file, { operation: 'antigravity-cli:run-log-prune' });
      removed++;
    } catch {
      // @silent-fallback-ok — a log that cannot be removed now is retried at the next prune.
    }
  }
  return removed;
}
