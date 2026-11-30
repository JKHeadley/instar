// RULE 3: EXEMPT — the only stdout it parses is GitHub's documented `gh pr list --json <fields>` output (open pull
// requests' numbers, head refs and head commits); it infers no agent-framework or provider state, and unparseable output
// is a failed read (unknown), never an empty list.
/**
 * Project Momentum S11: open pull requests as direction evidence (docs/specs/project-momentum-s11-purpose-review.md §5,
 * §6; Amendment after PR review, ask 1).
 *
 * Model-free. The lease holder lists the forge's open pull requests once per window (the same `gh pr list --json` path
 * the merged-PR read uses), keeps those it can tie to the project, and reads each one's commits with their patch ids from
 * its own checkout through the read-only worktree git runner (`purposeWorktreeGit`). Open pull requests are direction
 * evidence only: nothing here credits delivery, and nothing settles a merged pull request's credit.
 *
 * Tying an open pull request to a project uses only machine-written facts (§6: a branch name, a committer and a
 * `Project:` line never tie anything):
 *   - a `purpose-pr-link` record for the pull request naming the project, or
 *   - a worktree reading bound to the project that held the pull request's head, or any commit now on it, unpushed.
 * A pull request tied to two projects by readings (and no link) is tied to neither.
 *
 * Unknown is never empty:
 *   - a failed forge list is null (the project is couldn't-check, as before);
 *   - a forge list that came back at its limit may have been cut, so it is `{ unknown }`, never a complete list;
 *   - a pull request whose head is not in this checkout returns its commits with null patch ids, which the evidence
 *     reader records as "couldn't check (no checkout)" (§5); a git call that timed out is a failed read, never
 *     "no checkout";
 *   - at most OPEN_PR_MAX_COMMITS commits per pull request get a patch id (the newest); a longer pull request is marked
 *     `truncated`, which the evidence reader records as incomplete coverage.
 */
import type { GitRunner } from './PurposeWorktreeReader.js';
import type { PrLink, ReadingView } from './PurposePrCredit.js';

export interface OpenPr { pr: number; headSha: string }
export interface OpenPrCommits { pr: number; head: string; commits: Array<{ id: string; patchId: string | null }>; truncated?: boolean }
/** The forge's open list for a window: complete, failed (null), or possibly cut at its limit (`truncated`). */
export type OpenPrList = { prs: OpenPr[]; truncated: boolean } | null;

const SHA = /^[0-9a-f]{7,64}$/;
/** Commits given a patch id per open pull request, newest kept (a starting value, Fixed limits); beyond it, partial. */
export const OPEN_PR_MAX_COMMITS = 50;
/** The forge list limit. A list that comes back with exactly this many may have been cut, so it is never complete. */
export const OPEN_PR_LIST_LIMIT = 1_000;

/** Parse `gh pr list --state open --json number,headRefOid --limit <limit>`; a list at the limit is marked truncated. */
export function readOpenPrList(stdout: string, limit = OPEN_PR_LIST_LIMIT): OpenPrList {
  const prs = parseOpenPrList(stdout);
  return prs === null ? null : { prs, truncated: prs.length >= limit };
}

/** Parse `gh pr list --state open --json number,headRefOid` output; null when it is not that shape (a failed read). */
export function parseOpenPrList(stdout: string): OpenPr[] | null {
  let raw: unknown;
  try { raw = JSON.parse(stdout); } catch { return null; } // @silent-fallback-ok: unparseable forge output is a failed read (null: couldn't check), never "no open pull requests"
  if (!Array.isArray(raw)) return null;
  const out: OpenPr[] = [];
  for (const r of raw as Array<Record<string, unknown>>) {
    if (!r || typeof r.number !== 'number' || typeof r.headRefOid !== 'string' || !SHA.test(r.headRefOid)) return null;
    out.push({ pr: r.number, headSha: r.headRefOid });
  }
  return out;
}

/**
 * Which open pull requests are tied to this project. `commitsOf` gives the commits already read for a pull request (so a
 * reading that saw an earlier commit unpushed still ties it after later pushes moved the head).
 */
export function openPrsTiedTo(conversationKey: string, prs: ReadonlyArray<OpenPr>, links: ReadonlyArray<PrLink>, readings: ReadonlyArray<ReadingView>, commitsOf: (pr: number) => ReadonlyArray<string> = () => []): OpenPr[] {
  const out: OpenPr[] = [];
  for (const p of prs) {
    if (links.some((l) => l.pr === p.pr && l.conversationKey === conversationKey)) { out.push(p); continue; }
    const ids = new Set([p.headSha, ...commitsOf(p.pr)]);
    const projects = new Set<string>();
    for (const r of readings) for (const e of r.entries) {
      if (!e.conversationKey) continue;
      if (e.commits.some((c) => c.pushed === false && ids.has(c.id))) projects.add(e.conversationKey);
    }
    if (projects.size === 1 && projects.has(conversationKey)) out.push(p);
  }
  return out;
}

/**
 * Read one open pull request's commits since its merge-base with the default branch, each with its patch id, from this
 * machine's checkout. A head this checkout does not hold gives every commit a null patch id (no checkout, §5); a git
 * failure past that point is a failed read (null).
 */
export async function readOpenPrCommits(git: GitRunner, repoDir: string, pr: OpenPr, defaultBranch = 'main', max = OPEN_PR_MAX_COMMITS): Promise<OpenPrCommits | null> {
  const present = await git(repoDir, ['cat-file', '-e', `${pr.headSha}^{commit}`]);
  if (present.timedOut) return null; // a slow checkout is a failed read, never "this checkout does not hold it"
  if (present.code !== 0) return { pr: pr.pr, head: pr.headSha, commits: [{ id: pr.headSha, patchId: null }] };
  let since: string | null = null;
  for (const ref of [`origin/${defaultBranch}`, defaultBranch]) {
    const mb = await git(repoDir, ['merge-base', pr.headSha, ref]);
    if (mb.code === 0 && SHA.test(mb.stdout.trim())) { since = mb.stdout.trim(); break; }
  }
  if (!since) return null; // no merge-base with the default branch: the commit range is unknown, a failed read
  const list = await git(repoDir, ['rev-list', '--reverse', `${since}..${pr.headSha}`]);
  if (list.code !== 0) return null;
  const all = list.stdout.split('\n').map((x) => x.trim()).filter((x) => SHA.test(x));
  const kept = all.length > max ? all.slice(all.length - max) : all;
  const commits: Array<{ id: string; patchId: string | null }> = [];
  for (const id of kept) {
    const patch = await git(repoDir, ['diff-tree', '-p', '--no-commit-id', '--root', id]);
    if (patch.code !== 0) return null;
    let patchId: string | null = null;
    if (patch.stdout.trim()) {
      const pid = await git(repoDir, ['patch-id', '--stable'], patch.stdout);
      const first = pid.stdout.trim().split(/\s+/)[0];
      patchId = pid.code === 0 && first && /^[0-9a-f]{40,64}$/.test(first) ? first : null;
      if (patchId === null) return null; // a non-empty patch with no patch id is a failed read, never "nothing new"
    } else {
      patchId = `empty:${id}`; // an empty commit (a merge with no diff) matches only itself
    }
    commits.push({ id, patchId });
  }
  return { pr: pr.pr, head: pr.headSha, commits, ...(all.length > max ? { truncated: true } : {}) };
}

/** A per-process cache of commit reads by pull request and head: a commit's patch id never changes. */
export class OpenPrCommitCache {
  private readonly m = new Map<string, OpenPrCommits>();
  get(pr: OpenPr): OpenPrCommits | undefined { return this.m.get(`${pr.pr}@${pr.headSha}`); }
  set(v: OpenPrCommits): void {
    if (this.m.size > 2_000) this.m.clear();
    this.m.set(`${v.pr}@${v.head}`, v);
  }
  commitIdsOf(pr: number): string[] { const out: string[] = []; for (const v of this.m.values()) if (v.pr === pr) out.push(...v.commits.map((c) => c.id)); return out; }
}

/**
 * One project's open pull requests with commits, for the evidence reader's `openPrs` source. Null when the forge list
 * failed or any tied pull request's commits could not be read (couldn't check); `{ unknown }` when the forge list may
 * have been cut at its limit. Never an empty list standing in for either.
 */
export async function openPrEvidence(args: {
  conversationKey: string;
  list: OpenPrList;
  links: ReadonlyArray<PrLink>;
  readings: ReadonlyArray<ReadingView>;
  cache: OpenPrCommitCache;
  read: (pr: OpenPr) => Promise<OpenPrCommits | null>;
}): Promise<OpenPrCommits[] | null | { unknown: string }> {
  if (args.list === null) return null;
  if (args.list.truncated) return { unknown: `the forge's open list came back at its limit of ${args.list.prs.length}, so it may be cut` };
  const tied = openPrsTiedTo(args.conversationKey, args.list.prs, args.links, args.readings, (n) => args.cache.commitIdsOf(n));
  const out: OpenPrCommits[] = [];
  for (const p of tied) {
    let c = args.cache.get(p);
    if (!c) {
      const r = await args.read(p);
      if (!r) return null;
      // A no-checkout read is not cached: a later fetch may bring the head here.
      if (r.commits.every((x) => x.patchId !== null)) args.cache.set(r);
      c = r;
    }
    out.push(c);
  }
  return out;
}
