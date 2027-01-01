/**
 * Git/fs-backed signal sources + side-effects for the OrphanedWorkSentinel.
 * Kept separate from the classifier so the sentinel stays unit-testable with
 * fakes. Reuses the AgentWorktreeReaper's git helpers (listWorktrees / isClean /
 * isInUse) so worktree discovery + process-cwd liveness have ONE implementation.
 *
 * All git queries are read-only (SafeGitExecutor.readSync). "Preservation" is a
 * NON-destructive patch write (git diff → a file under the state dir): it never
 * mutates the worktree, its index, or any ref — the stranded work stays exactly
 * where it is (this sentinel never removes a worktree), and the patch is belt-
 * and-suspenders insurance against a LATER reaper.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { makeAgentWorktreeReaperDeps, type ReadGit } from './agentWorktreeGit.js';
import type { WorktreeEnumeration } from './worktreeEnumeration.js';
import type {
  OrphanedWorkSentinelDeps,
  OrphanedWorktreeInfo,
  OrphanedWorkEvent,
} from './OrphanedWorkSentinel.js';

const readGitOpts = (cwd: string) => ({
  cwd,
  encoding: 'utf-8' as const,
  timeout: 30_000,
  operation: 'src/monitoring/orphanedWorkGit.ts',
  // The agent home is a checkout of the instar source tree, so reads trip the
  // SourceTreeGuard without these. readSync still rejects any destructive shape.
  sourceTreeReadOk: true,
  sourceTreeWorktreeManagerOk: true,
});

const defaultReadGit: ReadGit = (args, cwd) => SafeGitExecutor.readSync(args, readGitOpts(cwd));

/**
 * Build the production deps for the OrphanedWorkSentinel.
 *
 * @param opts.raiseAttention injected by the server wiring (needs the attention
 *   store); called with the durable event for ONE deduped attention item.
 */
export function makeOrphanedWorkSentinelDeps(opts: {
  instarRepo: string;
  worktreesDir: string;
  stateDir: string;
  raiseAttention?: (event: OrphanedWorkEvent) => void;
  readGit?: ReadGit;
  cwdRoots?: () => Set<string>;
  inboundLinks?: () => Promise<Set<string> | null>;
  notifyReader?: (events: OrphanedWorkEvent[], olderThan72Hours?: number) => Promise<boolean>;
  readerName?: () => string | null;
  fileOnly?: boolean;
  deferSurface?: boolean;
  passesInWorker?: boolean;
  record?: (event: OrphanedWorkEvent) => void;
  now?: () => number;
}): OrphanedWorkSentinelDeps {
  const readGit = opts.readGit ?? defaultReadGit;
  // Reuse the reaper's git helpers for the shared signals (one implementation).
  const base = makeAgentWorktreeReaperDeps({
    instarRepo: opts.instarRepo,
    worktreesDir: opts.worktreesDir,
    readGit,
    cwdRoots: opts.cwdRoots,
    inboundLinks: opts.inboundLinks,
    now: opts.now,
  });

  const eventsLog = path.join(opts.stateDir, 'orphaned-work.jsonl');
  const patchesDir = path.join(opts.stateDir, 'orphaned-work-patches');
  const loadReported = (): Set<string> => {
    const out = new Set<string>();
    try {
      for (const line of fs.readFileSync(eventsLog, 'utf8').split('\n')) {
        try { const e = JSON.parse(line) as OrphanedWorkEvent; if ((e?.deliveredTo || (opts.fileOnly && e?.recordedLocally === true)) && e.path && e.workSig) out.add(`${e.path}::${e.workSig}`); } catch { /* @silent-fallback-ok: a malformed row never suppresses a future finding */ }
      }
    } catch { /* @silent-fallback-ok: absent history means every finding is eligible */ }
    return out;
  };

  // The classifier inspects one path at a time. Use the same status for
  // recency, signature and counts, refreshing it on every evaluation.
  let inspected: { path: string; status: string | null } | undefined;
  const stillPresent = (p: string) => {
    try { fs.lstatSync(p); return true; }
    catch (err) { /* @silent-fallback-ok: only confirmed absence skips a copy */ return (err as NodeJS.ErrnoException).code !== 'ENOENT'; }
  };
  const readStatus = (p: string): string | null => {
    try {
      if (opts.fileOnly) fs.lstatSync(path.join(p, '.git')); // never fall through to a parent checkout
      return readGit(['-C', p, 'status', '--porcelain'], p);
    } catch { /* @silent-fallback-ok: unreadable status keeps the copy with unknown counts */ return null; }
  };
  const porcelain = (p: string) => inspected?.path === p ? inspected.status : readStatus(p);

  const slug = (p: string): string => path.basename(p).replace(/[^a-z0-9-]+/gi, '-');
  const workDetails = (p: string) => {
    const status = porcelain(p);
    if (status === null) return { statusUnknown: true as const, lastChangeAt: null };
    const lines = status.split('\n').filter(Boolean);
    let newest = 0;
    for (const line of lines) {
      const rel = line.slice(3).trim();
      if (!rel) continue;
      try { newest = Math.max(newest, fs.statSync(path.join(p, rel.includes(' -> ') ? rel.split(' -> ')[1] : rel)).mtimeMs); } catch { /* omit unreadable file */ }
    }
    return { changedFiles: lines.filter((line) => !line.startsWith('?? ')).length, newFiles: lines.filter((line) => line.startsWith('?? ')).length, lastChangeAt: newest || null };
  };

  return {
    preparePass: base.preparePass,
    fileOnly: opts.fileOnly,
    notifyReader: opts.fileOnly ? async () => true : opts.notifyReader,
    readerName: opts.readerName,
    deferSurface: opts.deferSurface,
    passesInWorker: opts.passesInWorker,
    loadReported,
    workDetails,
    listWorktrees: (): WorktreeEnumeration<OrphanedWorktreeInfo> => base.listWorktrees(),

    // The timed scan's listing: git runs off the main thread (the blocking read
    // held it for 0.5 to 7.7 s every 10 minutes with hundreds of worktrees). The
    // awaited output, or its error, is handed to the reaper's own listWorktrees,
    // so the filtering and the failure result are that code's, not a copy.
    listWorktreesAsync: async (): Promise<WorktreeEnumeration<OrphanedWorktreeInfo>> => {
      const args = ['-C', opts.instarRepo, 'worktree', 'list', '--porcelain'];
      let listing: ReadGit;
      try {
        // An injected readGit (tests) is honoured, so a fake git is never bypassed.
        const out = opts.readGit ? opts.readGit(args, opts.instarRepo) : await SafeGitExecutor.read(args, readGitOpts(opts.instarRepo));
        listing = () => out;
      } catch (err) {
        // @silent-fallback-ok: not swallowed, listWorktrees below turns the rethrown error into its { ok: false } result
        listing = () => { throw err; };
      }
      return makeAgentWorktreeReaperDeps({ instarRepo: opts.instarRepo, worktreesDir: opts.worktreesDir, readGit: listing }).listWorktrees();
    },

    hasUncommittedWork: (p: string): boolean => {
      inspected = undefined;
      // Do not let Git discover the parent repository for an unregistered folder.
      if (opts.fileOnly) {
        try { fs.lstatSync(path.join(p, '.git')); }
        catch {
          // @silent-fallback-ok: keep unregistered local folders for inspection unless already removed
          inspected = { path: p, status: null };
          return stillPresent(p);
        }
      }
      if (base.isClean(p)) return false;
      const status = readStatus(p);
      inspected = { path: p, status };
      if (status !== null) return status.trim() !== '';
      // Removal can race the worker listing. Only confirmed absence is safe to skip.
      return stillPresent(p);
    },

    isInUse: (p: string): boolean => base.isInUse(p),

    workSignature: (p: string): string => {
      // Content-sensitive: the dirty file SET (porcelain) plus the tracked diff,
      // so re-stranded work that GREW (new edits, not just the same files) gets a
      // new signature and re-surfaces, while an unchanged frozen state dedupes.
      let diff = '';
      try { diff = readGit(['-C', p, 'diff', 'HEAD'], p); } catch { /* best-effort */ }
      return crypto.createHash('sha256').update((porcelain(p) ?? 'unknown') + '\x00' + diff).digest('hex').slice(0, 12);
    },

    lastActivityMs: (p: string): number | null => {
      // Newest mtime among the DIRTY files + the index — bounded by the number of
      // changed files (cheap), and exactly the set whose recency tells us whether
      // the work is still being actively written.
      let newest = 0;
      const consider = (abs: string) => {
        try { const m = fs.statSync(abs).mtimeMs; if (m > newest) newest = m; }
        catch { /* missing/unreadable → ignore */ }
      };
      consider(path.join(p, '.git', 'index'));
      for (const line of (porcelain(p) ?? '').split('\n')) {
        const rel = line.slice(3).trim(); // strip the 2-char status + space
        if (!rel) continue;
        // Rename lines look like "old -> new"; stat the new path.
        const file = rel.includes(' -> ') ? rel.split(' -> ')[1] : rel;
        consider(path.join(p, file));
      }
      return newest > 0 ? newest : null;
    },

    preserve: (info: OrphanedWorktreeInfo): void => {
      // NON-destructive: capture the tracked diff (read-only) + the untracked
      // file list to a durable patch under the state dir. Never touches the
      // worktree, its index, or any ref.
      fs.mkdirSync(patchesDir, { recursive: true });
      const diff = readGit(['-C', info.path, 'diff', 'HEAD'], info.path);
      const untracked = readGit(['-C', info.path, 'ls-files', '--others', '--exclude-standard'], info.path);
      const stamp = String(opts.now ? opts.now() : Date.now());
      const file = path.join(patchesDir, `${slug(info.path)}-${stamp}.patch`);
      const header =
        `# Orphaned-work preservation patch\n` +
        `# worktree: ${info.path}\n` +
        `# branch: ${info.branch ?? '(detached)'}\n` +
        `# head: ${info.headSha}\n` +
        `# untracked files (NOT in the diff below):\n` +
        untracked.split('\n').filter(Boolean).map((u) => `#   ${u}`).join('\n') +
        `\n# --- tracked diff (git apply this) ---\n`;
      fs.writeFileSync(file, header + diff, 'utf-8');
    },

    record: opts.record ?? ((event: OrphanedWorkEvent): void => {
      fs.mkdirSync(opts.stateDir, { recursive: true });
      if (opts.fileOnly) appendLocalFinding(eventsLog, event);
      else fs.appendFileSync(eventsLog, JSON.stringify(event) + '\n', 'utf-8');
    }),

    raiseAttention: opts.raiseAttention,

    now: opts.now,
  };
}

/** The server is the sole writer. Keep complete lines byte for byte, including
 * a valid final object whose newline was interrupted. Never parse a byte offset
 * as a string index (paths can contain multiple-byte characters). */
export function appendLocalFinding(
  file: string, event: OrphanedWorkEvent,
  append: (fd: number, line: string) => void = (fd, line) => fs.appendFileSync(fd, line, 'utf8'),
): void {
  const fd = fs.openSync(file, 'a+');
  try {
    let size = fs.fstatSync(fd).size;
    const last = Buffer.alloc(1);
    if (size && fs.readSync(fd, last, 0, 1, size - 1) !== 1) throw new Error('Cannot read abandoned work list');
    if (size && last[0] !== 10) {
      // Read the list only during recovery. Use an explicit offset on every platform.
      const bytes = Buffer.alloc(size);
      if (fs.readSync(fd, bytes, 0, size, 0) !== size || fs.fstatSync(fd).size !== size) throw new Error('Abandoned work list changed during recovery');
      const start = bytes.lastIndexOf(10) + 1;
      let complete = true;
      try { JSON.parse(bytes.subarray(start).toString('utf8')); }
      catch (err) {
        if (!(err instanceof SyntaxError)) throw err;
        complete = false;
      }
      if (complete) {
        fs.appendFileSync(fd, '\n');
        size++;
      } else {
        fs.ftruncateSync(fd, start);
        size = start;
      }
    }
    try { append(fd, JSON.stringify(event) + '\n'); }
    catch (err) {
      fs.ftruncateSync(fd, size);
      throw err;
    }
  } finally { fs.closeSync(fd); }
}
