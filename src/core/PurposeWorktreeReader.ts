/**
 * Project Momentum S11: this machine's worktree readings (docs/specs/project-momentum-s11-purpose-review.md §6).
 *
 * Each machine's own server reads its own project worktrees: the head commit, the commit ids reachable since the
 * previous baseline (a first reading starts at the merge-base with the default branch), whether each commit was pushed
 * at read time, their patch ids, and the index modification time. It is a bounded read per worktree (a few git calls),
 * never a file walk: 480 worktrees took 3 minutes on 28 Nov and hung a run. The binding comes from the session binding
 * recorded on this machine; a worktree with none is bound to no project.
 *
 * Signal only: a reading is evidence of direction, never of delivery.
 */
import { safeFailureClass } from './safeErrorDetail.js';
import crypto from 'node:crypto';
import { momentumDegradationReporter } from './momentumDegradationReporter.js';
import { WORKTREE_READING_MAX_ENTRIES, WORKTREE_ENTRY_MAX_COMMITS } from './PurposeReviewRecords.js';

/** A read-only git call. `timedOut` is set when the call was killed for running too long (never a plain non-zero exit). */
export type GitRunner = (cwd: string, args: string[], input?: string) => Promise<{ code: number; stdout: string; timedOut?: boolean }>;

export interface WorktreeInput {
  path: string;
  /** The project binding recorded on this machine for the session working in this worktree; null when none. */
  conversationKey: string | null;
  /** The previous baseline's head for this worktree, or null for a first reading. */
  baselineHead?: string | null;
}

export interface WorktreeCommit { id: string; pushed: boolean; patchId: string | null }

export interface WorktreeEntry {
  pathHash: string;
  conversationKey: string | null;
  head: string | null;
  commits: WorktreeCommit[];
  truncated: boolean;
  leftOut: number;
  indexMtimeMs: number | null;
  /** The read failed for this worktree: its coverage is incomplete (never read as stale). */
  readError?: string;
}

export interface WorktreeReaderDeps {
  machineId: string;
  git: GitRunner;
  /** The index modification time of a worktree (a stat of its git index); null when unreadable. */
  indexMtime: (worktreePath: string) => number | null;
  now: () => number;
  defaultBranch?: string;
  maxCommits?: number;
}

const SHA = /^[0-9a-f]{7,64}$/;

export function pathHash(p: string): string { return crypto.createHash('sha256').update(`purpose-worktree\u0000${p}`).digest('hex'); }

/** Read one worktree, bounded. A git failure gives an entry with `readError`, so the window's coverage is incomplete. */
export async function readWorktree(w: WorktreeInput, d: WorktreeReaderDeps): Promise<WorktreeEntry> {
  const max = d.maxCommits ?? WORKTREE_ENTRY_MAX_COMMITS;
  const base: WorktreeEntry = { pathHash: pathHash(w.path), conversationKey: w.conversationKey, head: null, commits: [], truncated: false, leftOut: 0, indexMtimeMs: null };
  try {
    const head = (await d.git(w.path, ['rev-parse', 'HEAD'])).stdout.trim();
    if (!SHA.test(head)) return { ...base, readError: 'no-head' };
    base.head = head;
    base.indexMtimeMs = d.indexMtime(w.path);
    let since = w.baselineHead && SHA.test(w.baselineHead) ? w.baselineHead : null;
    if (!since) {
      const branch = d.defaultBranch ?? 'main';
      for (const ref of [`origin/${branch}`, branch]) {
        const mb = await d.git(w.path, ['merge-base', 'HEAD', ref]);
        if (mb.code === 0 && SHA.test(mb.stdout.trim())) { since = mb.stdout.trim(); break; }
      }
    }
    const range = since ? [`${since}..HEAD`] : ['HEAD'];
    const all = (await d.git(w.path, ['rev-list', '--reverse', ...range])).stdout.split('\n').map((s) => s.trim()).filter((s) => SHA.test(s));
    const unpushed = new Set((await d.git(w.path, ['rev-list', 'HEAD', '--not', '--remotes'])).stdout.split('\n').map((s) => s.trim()).filter((s) => SHA.test(s)));
    // Keep the newest commits when over the cap: the most recent work is what a window judges.
    const kept = all.length > max ? all.slice(all.length - max) : all;
    base.truncated = all.length > max;
    base.leftOut = all.length - kept.length;
    for (const id of kept) {
      const patch = await d.git(w.path, ['diff-tree', '-p', '--no-commit-id', '--root', id]);
      let patchId: string | null = null;
      if (patch.code === 0 && patch.stdout.trim()) {
        const pid = await d.git(w.path, ['patch-id', '--stable'], patch.stdout);
        const first = pid.stdout.trim().split(/\s+/)[0];
        patchId = first && /^[0-9a-f]{40,64}$/.test(first) ? first : null;
      }
      base.commits.push({ id, pushed: !unpushed.has(id), patchId });
    }
    return base;
  } catch (err) {
    momentumDegradationReporter.report({ feature: 'ProjectMomentum.purpose.worktreeReading', primary: 'Read a worktree head, commits and patch ids', fallback: 'Record the worktree with a read error (incomplete coverage)', reason: `worktree read failed: ${safeFailureClass(err)}`, impact: 'That project\'s in-progress evidence for this worktree is incomplete; a verdict that depends on it is couldn\'t-check.' }, base.pathHash);
    return { ...base, readError: 'git-failed' };
  }
}

/** One machine's reading: every worktree, paged at 200 entries per record body. */
export async function readMachineWorktrees(worktrees: ReadonlyArray<WorktreeInput>, d: WorktreeReaderDeps, opts: { prOpener?: boolean } = {}): Promise<Array<Record<string, unknown>>> {
  const readAt = d.now();
  const entries: WorktreeEntry[] = [];
  for (const w of worktrees) entries.push(await readWorktree(w, d)); // one at a time: bounded load on the machine
  return worktreeReadingBodies(d.machineId, entries, readAt, opts.prOpener === true);
}

/** Build `purpose-worktree-reading` bodies (valid under PurposeReviewRecords' field table), paged at 200 entries. */
export function worktreeReadingBodies(machineId: string, entries: ReadonlyArray<WorktreeEntry>, readAt: number, prOpener: boolean): Array<Record<string, unknown>> {
  const pages = Math.max(1, Math.ceil(entries.length / WORKTREE_READING_MAX_ENTRIES));
  const out: Array<Record<string, unknown>> = [];
  for (let p = 0; p < pages; p++) {
    const slice = entries.slice(p * WORKTREE_READING_MAX_ENTRIES, (p + 1) * WORKTREE_READING_MAX_ENTRIES);
    out.push({
      machineId, readAt, page: p, pages, prOpener,
      entries: slice.map((e) => ({
        pathHash: e.pathHash, conversationKey: e.conversationKey, head: e.head,
        commits: e.commits.map((c) => ({ id: c.id, pushed: c.pushed, ...(c.patchId ? { patchId: c.patchId } : {}) })),
        // A read error is recorded as truncated with nothing listed, so it reads as incomplete coverage, never as quiet.
        truncated: e.truncated || !!e.readError, leftOut: e.leftOut,
        ...(e.indexMtimeMs !== null ? { indexMtimeMs: e.indexMtimeMs } : {}),
        ...(e.readError ? { readError: e.readError } : {}),
      })),
      at: readAt,
    });
  }
  return out;
}

/**
 * §5 Only what is new counts: a commit counts only when its patch id is not in the previous baseline's set. A rebase or
 * force-push that rewrites old commits therefore adds nothing. A commit with no patch id is counted only when its commit
 * id is also absent from the baseline (it cannot be matched by content).
 */
export function newWorkSince(baseline: { patchIds: ReadonlySet<string>; commitIds: ReadonlySet<string> }, commits: ReadonlyArray<{ id: string; patchId?: string | null }>): Array<{ id: string; patchId: string | null }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; patchId: string | null }> = [];
  for (const c of commits) {
    if (baseline.commitIds.has(c.id)) continue;
    const pid = c.patchId ?? null;
    if (pid && baseline.patchIds.has(pid)) continue;
    const key = pid ?? c.id;
    if (seen.has(key)) continue; // the same change seen twice in one window counts once
    seen.add(key);
    out.push({ id: c.id, patchId: pid });
  }
  return out;
}

/** The baseline set a slot ends with (§5): every commit and patch id reachable, per PR and per worktree. */
export interface BaselineItem { ref: string; head: string | null; commitIds: string[]; patchIds: string[] }

export function baselineBody(args: { conversationKey: string; slotId: string; leaseEpoch: number; prs: BaselineItem[]; worktrees: BaselineItem[]; at: number }): Record<string, unknown> {
  const clip = (b: BaselineItem) => ({ ref: b.ref, head: b.head, commitIds: b.commitIds.slice(-WORKTREE_ENTRY_MAX_COMMITS), patchIds: b.patchIds.slice(-WORKTREE_ENTRY_MAX_COMMITS) });
  return { conversationKey: args.conversationKey, slotId: args.slotId, leaseEpoch: args.leaseEpoch, prs: args.prs.slice(0, 200).map(clip), worktrees: args.worktrees.slice(0, 200).map(clip), at: args.at };
}

/** The union of a previous baseline's sets, for newWorkSince. */
export function baselineSets(body: { prs?: unknown; worktrees?: unknown } | null): { patchIds: Set<string>; commitIds: Set<string> } {
  const patchIds = new Set<string>(); const commitIds = new Set<string>();
  if (!body) return { patchIds, commitIds };
  for (const list of [body.prs, body.worktrees]) {
    if (!Array.isArray(list)) continue;
    for (const it of list as Array<{ commitIds?: unknown; patchIds?: unknown }>) {
      if (Array.isArray(it.commitIds)) for (const c of it.commitIds) if (typeof c === 'string') commitIds.add(c);
      if (Array.isArray(it.patchIds)) for (const p of it.patchIds) if (typeof p === 'string') patchIds.add(p);
    }
  }
  return { patchIds, commitIds };
}

/**
 * §6 staleness watermark: a window that ends after the latest reading's watermark has incomplete coverage for that
 * machine's worktrees. Never read as stale.
 */
export function readingCoversWindow(latestReadAt: number | null, windowEnd: number): boolean {
  return latestReadAt !== null && latestReadAt >= windowEnd;
}

/** An entry is complete coverage only when it was read without error and not truncated (§6 Bounded commit lists). */
export function entryComplete(e: { truncated: boolean; readError?: string }): boolean { return !e.truncated && !e.readError; }
