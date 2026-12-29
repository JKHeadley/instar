/**
 * Real seams for LocalVerifyService (the server-side half). Everything here is
 * asynchronous or a constant-time syscall, so nothing blocks the server's event
 * loop: gh and ps run through async execFile; the run child is spawned detached
 * (its own process group) and unref'd.
 */

import { HOST_MAIN, isTestJob, newestHostMainRun, notTested, testFileOf } from './hostMain.js';
import { SQUASH_AUDIT_INPUTS } from '../../scripts/local-verify-floor.mjs';
import { execFile, spawn } from 'node:child_process';
import { PEER_LIMITS } from './peer.js';
import { readMainCommit } from './mainCommitRead.js';
import { releaseDelta, releaseVersion } from './releaseDelta.js';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { getHostTestRunnerSemaphore, resolveCap } from '../core/hostTestRunnerSemaphore.js';
import type { ChildHandle, LocalVerifyServiceSeams, PrView } from './LocalVerifyService.js';
import { LaunchdNoFallbackError, launchdLabelPrefix, spawnViaLaunchd } from './launchdSpawn.js';
import { buildFailureMarkSeams } from './changeCausedMarks.js';

const execFileAsync = promisify(execFile);

/** Environment keys passed through to the run child; everything else is dropped. */
export const LOCAL_VERIFY_ENV_ALLOWLIST: readonly string[] = Object.freeze([
  'PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TERM', 'TZ', 'INSTAR_TEST_WORKERS',
]);

export function scrubbedEnv(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of LOCAL_VERIFY_ENV_ALLOWLIST) {
    const v = env[k];
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

/** A full page means the list may be cut short, so it is not used as a complete list. */
const OPEN_PR_LIST_LIMIT = 1000;

export interface DefaultServiceSeamOpts {
  repo: string;
  /** Stable per-agent claim key; absent in isolated tests. */
  priorityKey?: string;
  /** The explicit per-agent GitHub environment (as MergeRunner uses); null = gh unavailable. */
  resolveGitHubEnv: () => NodeJS.ProcessEnv | null;
  /** The agent's own GitHub login (green-PR `expectedGhLogin`); change-caused marks act only as it. Empty ⇒ never. */
  expectedGhLogin?: string;
  /**
   * macOS: start each run child as its own launchd job with `ProcessType Interactive`, so the
   * run and its lanes use the performance cores instead of the efficiency cores every
   * session-descended process is kept on (see launchdSpawn.ts). Any failure before the run
   * starts falls back to the plain detached spawn. Ignored on other platforms.
   */
  performanceCores?: { stateDir: string; onFallback?: (reason: string) => void };
}

export function argsInExpectedGroup(row: string, expectedPgid: number): string | null {
  const match = /^\s*(\d+)[ \t]+([^\r\n]+)$/.exec(row.trim());
  return match && Number(match[1]) === expectedPgid ? match[2].trim() || null : null;
}

const completionDeadlineMs = PEER_LIMITS.completionOpenMs;

// A delayed output callback cannot hold the number after both exit and expiry.
export async function completionOutput(
  child: Pick<import('node:child_process').ChildProcess, 'pid' | 'once'>,
  output: Promise<{ stdout: string }>,
): Promise<string | null> {
  const exited = new Promise<void>(resolve => {
    child.once('exit', () => resolve());
    child.once('error', () => { if (child.pid === undefined) resolve(); });
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>(resolve => {
    timer = setTimeout(() => resolve(null), completionDeadlineMs);
    timer.unref?.();
  });
  try {
    const value = output.then(row => row.stdout, () => null);
    const result = await Promise.race([Promise.all([exited, value]), deadline]);
    if (result) return result[1];
    await exited;
    return null;
  } finally { clearTimeout(timer); }
}

/** Why a call of the GitHub program failed, without its own words: a time limit, an HTTP status or an exit code. */
function ghFailure(e: unknown): string {
  const x = e as { killed?: boolean; code?: unknown; stderr?: unknown };
  if (x?.killed) return 'time limit';
  const status = /\bHTTP (\d{3})\b/.exec(typeof x?.stderr === 'string' ? x.stderr : '')?.[1];
  return status ? `HTTP ${status}` : `exit ${String(x?.code ?? 'unknown')}`;
}

export function buildDefaultServiceSeams(opts: DefaultServiceSeamOpts): Omit<LocalVerifyServiceSeams, 'onStarved' | 'onRecord'> {
  const gh = async (args: string[], completion = false, failed?: (why: string) => void): Promise<string | null> => {
    const env = opts.resolveGitHubEnv();
    if (!env) { failed?.('no GitHub sign-in'); return null; }
    try {
      const command = execFileAsync('gh', args, {
        env, maxBuffer: 4 * 1024 * 1024,
        ...(completion ? { timeout: completionDeadlineMs, killSignal: 'SIGKILL' as const } : { timeout: 30_000 }),
      });
      return completion ? await completionOutput(command.child, command) : (await command).stdout;
    } catch (e) {
      failed?.(ghFailure(e));
      return null; // @silent-fallback-ok: an unreadable PR refuses the request (pr-unreadable)
    }
  };
  const readRepositoryResource = (resource: string, projection: string) =>
    gh(['api', 'repos/' + opts.repo + '/' + resource, '--jq', projection]);
  const branchHead = async (baseRefName: string): Promise<string | null> => {
    if (!/^[A-Za-z0-9._/-]{1,200}$/.test(baseRefName)) return null;
    const out = await gh(['api', `repos/${opts.repo}/branches/${baseRefName}`, '--jq', '.commit.sha']);
    const sha = out?.trim() ?? '';
    return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
  };
  const readObject = (resource: string) => gh(['api', `repos/${opts.repo}/git/${resource}`]);
  const readCommitTreeSha = async (commitSha: string): Promise<string | null> => {
    if (!/^[0-9a-f]{40}$/.test(commitSha)) return null;
    const out = await gh(['api', `repos/${opts.repo}/git/commits/${commitSha}`, '--jq', '{sha, tree: .tree.sha}']);
    if (!out) return null;
    try {
      const commit = JSON.parse(out) as { sha?: unknown; tree?: unknown } | null;
      return commit?.sha === commitSha && typeof commit.tree === 'string' && /^[0-9a-f]{40}$/.test(commit.tree)
        ? commit.tree : null;
    } catch { return null; } // @silent-fallback-ok: an unproved commit-to-tree binding requires a real main run
  };
  const readAuditInputTree = async (treeSha: string): Promise<string | null> => {
    // Compare Git objects, including the whole audits subtree. A capped commit
    // file list cannot establish that the sensitive inputs were unchanged.
    const scope = SQUASH_AUDIT_INPUTS.map((name) => `.path == ${JSON.stringify(name)}`).join(' or ');
    const out = await gh(['api', `repos/${opts.repo}/git/trees/${treeSha}?recursive=1`, '--jq',
      `{sha, truncated, entries: [.tree[] | select(${scope}) | {path, mode, sha}]}`]);
    if (!out) return null;
    try {
      const tree = JSON.parse(out) as { sha?: unknown; truncated?: unknown; entries?: unknown };
      if (tree.sha !== treeSha || tree.truncated !== false || !Array.isArray(tree.entries)) return null;
      const entries = new Map<string, string>();
      for (const entry of tree.entries) {
        if (!entry || !SQUASH_AUDIT_INPUTS.some((name) => name === entry.path) || entries.has(entry.path)
          || typeof entry.mode !== 'string' || !/^[0-7]{6}$/.test(entry.mode)
          || typeof entry.sha !== 'string' || !/^[0-9a-f]{40}$/.test(entry.sha)) return null;
        entries.set(entry.path, `${entry.mode}:${entry.sha}`);
      }
      if (entries.size !== SQUASH_AUDIT_INPUTS.length) return null;
      return JSON.stringify(SQUASH_AUDIT_INPUTS.map((name) => entries.get(name)));
    } catch { return null; } // @silent-fallback-ok: unproved audit input equality requires a real main run
  };
  // Change-caused marks: their own gh call, which keeps the HTTP status so a post that may have landed is told apart.
  // Change-caused marks: their own gh call, which keeps the HTTP status so a post that may have landed is
  // told apart. `pin` binds one resolved GitHub environment for the identity read and the post.
  const ghWith = (env: NodeJS.ProcessEnv) => async (args: string[]) => {
    try {
      const { stdout } = await execFileAsync('gh', args, { env, timeout: 30_000, maxBuffer: 4 * 1024 * 1024 });
      return { ok: true as const, stdout };
    } catch (e) { // @silent-fallback-ok: the failure is returned with its HTTP status; each caller refuses or reports it
      const err = e as { stderr?: string | Buffer; message?: string; killed?: boolean };
      const detail = String(err.stderr ?? err.message ?? '');
      const m = /HTTP (\d{3})/.exec(detail);
      return { ok: false as const, status: m ? Number(m[1]) : null, timedOut: err.killed === true, detail };
    }
  };
  const failureMarks = buildFailureMarkSeams(opts.repo, opts.expectedGhLogin ?? '', async (args) => {
    const env = opts.resolveGitHubEnv();
    if (!env) return { ok: false as const, status: null, timedOut: false, detail: 'no explicit GitHub identity' };
    return ghWith(env)(args);
  }, () => {
    const env = opts.resolveGitHubEnv();
    return env ? ghWith(env) : null;
  });
  return {
    failureMarks,
    setSuitePriority(active: boolean): void {
      if (!opts.priorityKey) return;
      getHostTestRunnerSemaphore().setMergeGatePriority(opts.priorityKey, active);
    },
    async prView(pr: number): Promise<PrView | null> {
      // title/body/files feed the main-red repair match (mainRedHold.ts); gh lists the first 100 files.
      // labels: `merge-throughput` ranks the PR ahead of ordinary PRs (prPriority).
      const out = await gh(['pr', 'view', String(pr), '--repo', opts.repo, '--json', 'author,isCrossRepository,headRefName,headRefOid,baseRefName,baseRefOid,mergeable,title,body,files,labels,isDraft']);
      if (!out) return null;
      try {
        const v = JSON.parse(out) as PrView & { files?: unknown };
        const files = Array.isArray(v.files) ? (v.files as Array<{ path?: unknown }>).filter((f) => !!f && typeof f.path === 'string').map((f) => ({ path: f.path as string })) : null;
        const raw = v as { labels?: unknown };
        const labels = Array.isArray(raw.labels) ? (raw.labels as Array<{ name?: unknown }>).filter((l) => !!l && typeof l.name === 'string').map((l) => ({ name: l.name as string })) : null;
        const mergeable = v.mergeable === 'MERGEABLE' || v.mergeable === 'CONFLICTING' || v.mergeable === 'UNKNOWN' ? v.mergeable : null;
        return { ...v, mergeable, files, labels };
      } catch {
        // @silent-fallback-ok: malformed GitHub PR data cannot provide base or head proof, so callers refuse the hand-off.
        return null;
      }
    },
    baseHead: branchHead,
    readMainForDispatch: () => branchHead('main'),
    async prospectiveMergeTree(pr) {
      const [owner, name] = opts.repo.split('/');
      if (!Number.isSafeInteger(pr) || pr < 1 || !owner || !name) return null;
      const query = 'query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){state baseRefName baseRefOid headRefOid mergeable potentialMergeCommit{oid tree{oid} parents(first:2){nodes{oid}}}}}}';
      const out = await gh(['api', 'graphql', '-f', `query=${query}`, '-F', `owner=${owner}`, '-F', `name=${name}`, '-F', `number=${pr}`]);
      if (!out) return null;
      try {
        const root = JSON.parse(out) as { data?: { repository?: { pullRequest?: unknown } } };
        const row = root.data?.repository?.pullRequest as {
          state?: unknown; baseRefName?: unknown; baseRefOid?: unknown; headRefOid?: unknown; mergeable?: unknown;
          potentialMergeCommit?: { oid?: unknown; tree?: { oid?: unknown }; parents?: { nodes?: Array<{ oid?: unknown }> } } | null;
        } | null;
        const commit = row?.potentialMergeCommit;
        const parents = commit?.parents?.nodes?.map((parent) => parent?.oid);
        if (row?.state !== 'OPEN' || typeof row.baseRefName !== 'string'
          || typeof row.baseRefOid !== 'string' || !/^[0-9a-f]{40}$/.test(row.baseRefOid)
          || typeof row.headRefOid !== 'string' || !/^[0-9a-f]{40}$/.test(row.headRefOid)
          || row.mergeable !== 'MERGEABLE' || !commit
          || typeof commit.oid !== 'string' || !/^[0-9a-f]{40}$/.test(commit.oid)
          || typeof commit.tree?.oid !== 'string' || !/^[0-9a-f]{40}$/.test(commit.tree.oid)
          || !parents || parents.length !== 2 || typeof parents[0] !== 'string' || !/^[0-9a-f]{40}$/.test(parents[0]) || parents[1] !== row.headRefOid) return null;
        // parents[0] is NOT compared with baseRefOid here: that PR field can lag live main (a fresh
        // preview on live main would be dropped, and a stale one kept). Callers compare parents[0]
        // with the live main SHA they read independently.
        return { state: row.state, baseRefName: row.baseRefName, baseSha: row.baseRefOid, headSha: row.headRefOid,
          mergeable: row.mergeable, commitSha: commit.oid, parents: parents as string[], tree: commit.tree.oid };
      } catch { return null; } // @silent-fallback-ok: missing or stale GitHub potential merge evidence requires a full verify
    },
    async compareMainHeads(previous, head) {
      if (![previous, head].every(sha => /^[0-9a-f]{40}$/.test(sha))) return null;
      const out = await gh(['api', `repos/${opts.repo}/compare/${previous}...${head}?per_page=1`,
        '--jq', '[.base_commit.sha, .merge_base_commit.sha, .status] | @tsv']);
      if (!out) return null;
      return out.trim() === `${previous}\t${previous}\tahead`;
    },
    async changedPaths(from, to) {
      if (![from, to].every((sha) => /^[0-9a-f]{40}$/.test(sha))) return null;
      const out = await gh(['api', `repos/${opts.repo}/compare/${from}...${to}?per_page=1`, '--jq', '[.files[] | {filename, previous_filename, status}]']);
      if (!out) return null;
      try {
        const rows: unknown = JSON.parse(out);
        if (!Array.isArray(rows)) return null;
        // GitHub lists at most 300 files: a list that long may be cut short, and reading it again changes nothing.
        if (rows.length >= 300) return [];
        const paths: string[] = [];
        for (const r of rows) {
          // An absent or unknown status could hide an old name.
          if (!['added', 'removed', 'modified', 'changed', 'unchanged', 'copied', 'renamed'].includes(r?.status)) return null;
          const names = r.status === 'renamed' || r.previous_filename ? [r.filename, r.previous_filename] : [r.filename];
          if (!names.every((n): n is string => typeof n === 'string' && n.length > 0)) return null;
          paths.push(...names);
        }
        return paths;
      } catch { return null; } // @silent-fallback-ok: an unreadable list keeps the ordinary stale-base rule
    },
    releasePreviewDelta: (before, after) => releaseDelta(readObject, before, after),
    async commitInfo(sha, observation) {
      if (!/^[0-9a-f]{40}$/.test(sha)) return null;
      const args = ['api', `repos/${opts.repo}/commits/${sha}`, '--jq', '{sha, author: .commit.author, committer: .commit.committer, subject: (.commit.message | split("\n")[0]), parents: [.parents[].sha], tree: .commit.tree.sha, files: [(.files // [])[] | {filename, patch}]}'];
      const out = observation ? await readMainCommit(sha, observation, async timeout => {
        const env = opts.resolveGitHubEnv();
        if (!env) return null;
        const result = await execFileAsync('gh', args, { env, timeout, maxBuffer: 4 * 1024 * 1024 });
        return result.stdout;
      }) : await gh(args);
      if (!out) return null;
      try {
        const o = JSON.parse(out) as { sha?: string; author?: { name: string; email: string }; committer?: { name: string; email: string }; subject?: unknown; parents?: unknown; tree?: unknown; files?: unknown };
        if (typeof o.subject !== 'string' || !Array.isArray(o.parents) || !o.parents.every((x) => typeof x === 'string')) return null;
        const files = Array.isArray(o.files) && o.files.every((x) => !!x && typeof (x as { filename?: unknown }).filename === 'string')
          ? (o.files as Array<{ filename: string; patch?: unknown }>).map((x) => ({ filename: x.filename, patch: typeof x.patch === 'string' ? x.patch : null }))
          : null;
        const identity = (who: typeof o.author) => `${who?.name} <${who?.email}>`;
        const version = releaseVersion(o.subject, identity(o.author), identity(o.committer));
        // A read that failed says nothing about the release; one that was read and is not right has no proof either.
        let unread = false;
        const noted = async (read: Promise<string | null>) => { const answer = await read; if (answer === null) unread = true; return answer; };
        const parent = version && o.sha === sha && o.parents.length === 1 ? await noted(readCommitTreeSha(o.parents[0])) : null;
        const proof = parent && version && typeof o.tree === 'string' ? await releaseDelta((resource) => noted(readObject(resource)), parent, o.tree, version) : null;
        return { ...(proof ? { releaseDelta: proof } : unread ? { releaseUnread: true as const } : {}), subject: o.subject, parents: o.parents as string[], tree: typeof o.tree === 'string' ? o.tree : undefined, files };
      } catch { return null; } // @silent-fallback-ok: unreadable ⇒ verify as usual
    },
    async squashLanding(sha) {
      if (!/^[0-9a-f]{40}$/.test(sha)) return null;
      // GitHub's associated-pulls route is authoritative for a commit present
      // on the default branch. Verify the actual landing fields as well.
      const out = await gh(['api', `repos/${opts.repo}/commits/${sha}/pulls?per_page=100`, '--jq',
        '[.[] | {pr: .number, mergedAt: .merged_at, merge: .merge_commit_sha, head: .head.sha, base: .base.ref, repo: .base.repo.full_name}]']);
      if (!out) return null;
      try {
        const rows: unknown = JSON.parse(out);
        // Refuse a full page: another matching association could be omitted.
        if (!Array.isArray(rows) || rows.length >= 100) return null;
        const matches = rows.filter((row) => row && typeof row.mergedAt === 'string' && Number.isFinite(Date.parse(row.mergedAt))
          && row.merge === sha && row.base === 'main' && typeof row.repo === 'string'
          && row.repo.toLowerCase() === opts.repo.toLowerCase());
        if (matches.length !== 1) return null;
        const { pr, head: headSha } = matches[0];
        return Number.isSafeInteger(pr) && pr > 0 && typeof headSha === 'string' && /^[0-9a-f]{40}$/.test(headSha)
          ? { pr, headSha } : null;
      } catch { return null; } // @silent-fallback-ok: an unreadable landing earns no verification credit
    },
    async squashAuditInputsUnchanged(baseSha, landedSha) {
      const [baseTreeSha, landedTreeSha] = await Promise.all([readCommitTreeSha(baseSha), readCommitTreeSha(landedSha)]);
      if (baseTreeSha === null || landedTreeSha === null) return false;
      const [base, landed] = await Promise.all([readAuditInputTree(baseTreeSha), readAuditInputTree(landedTreeSha)]);
      return base !== null && landed !== null && base === landed;
    },
    async mergedPr(pr, sha, headSha) {
      if (!Number.isSafeInteger(pr) || pr < 1) return false;
      const out = await gh(['api', `repos/${opts.repo}/pulls/${pr}`, '--jq',
        '{merged, merge: .merge_commit_sha, head: .head.sha, base: .base.ref}']);
      if (!out) return false;
      try {
        const result = JSON.parse(out) as { merged?: unknown; merge?: unknown; head?: unknown; base?: unknown };
        return result.merged === true && result.merge === sha && result.head === headSha && result.base === 'main';
      } catch { return false; } // @silent-fallback-ok: an unreadable landing earns no verification credit
    },
    async mergedPrOnMain(pr, main, headSha) {
      // Only for releasing a dependency pin. Credit still uses exact mergedPr.
      const oid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s) && s !== '0'.repeat(40);
      if (!Number.isSafeInteger(pr) || pr < 1 || !oid(main) || !oid(headSha)) return false;
      const raw = await readRepositoryResource(`pulls/${pr}`,
        '{number, merged, merge: .merge_commit_sha, head: .head.sha, base: .base.ref, repo: .base.repo.full_name}');
      if (!raw) return false;
      try {
        const row = JSON.parse(raw);
        if (row?.number !== pr || row.merged !== true || row.base !== 'main' || row.head !== headSha
          || typeof row.repo !== 'string' || row.repo.toLowerCase() !== opts.repo.toLowerCase() || !oid(row.merge)) return false;
        if (row.merge === main) return true;
        // Query two immutable commit IDs. The merge commit itself must be
        // the merge base. A matching tree or the PR head alone cannot prove it.
        const comparison = await readRepositoryResource(`compare/${row.merge}...${main}?per_page=1`,
          '{base: .base_commit.sha, ancestor: .merge_base_commit.sha, status, ahead_by, behind_by}');
        if (!comparison) return false;
        const proof = JSON.parse(comparison);
        return proof?.base === row.merge && proof.ancestor === row.merge && proof.status === 'ahead'
          && proof.behind_by === 0 && Number.isSafeInteger(proof.ahead_by) && proof.ahead_by > 0;
      } catch { return false; } // @silent-fallback-ok: no proven landing, no dependency clearance
    },
    async landingOf(pr) {
      const raw = await readRepositoryResource(`pulls/${pr}`, '{number, state, merged, merge: .merge_commit_sha, base: .base.ref}');
      if (!raw) return null;
      try {
        const row = JSON.parse(raw) as { number?: unknown; state?: unknown; merged?: unknown; merge?: unknown; base?: unknown };
        if (row?.number !== pr) return null;
        if (row.merged === true) return row.base === 'main' && typeof row.merge === 'string' && /^[0-9a-f]{40}$/.test(row.merge) ? { state: 'merged', sha: row.merge } : null;
        return row.merged === false && (row.state === 'open' || row.state === 'closed') ? { state: row.state } : null;
      } catch { return null; } // @silent-fallback-ok: an unreadable pull request stays an open survivor
    },
    async hostMainRun() {
      const raw = await readRepositoryResource(`actions/workflows/${HOST_MAIN.workflow}/runs?branch=main&status=completed&per_page=100`,
        '[.workflow_runs[] | {id, sha: .head_sha, conclusion, at: .updated_at}]');
      try {
        let rows = raw ? JSON.parse(raw) as Array<{ id: number }> : null;
        // A red whose test jobs never started says nothing about main: the run before it counts.
        for (let left = 5; left > 0; left--) {
          const run = rows ? newestHostMainRun(rows) : null;
          if (!rows || !run || run === 'none' || !run.red) return run;
          const jobs = await readRepositoryResource(`actions/runs/${run.id}/jobs?per_page=100&filter=latest`, '[.jobs[] | select(.conclusion != "skipped") | .name]');
          if (!jobs) return null;
          if ((JSON.parse(jobs) as string[]).some(isTestJob)) return run;
          rows = rows.filter((r) => r.id !== run.id);
        }
        return null;
      } catch { return null; } // @silent-fallback-ok: unreadable is no answer
    },
    async hostRunFailures(id) {
      const raw = await readRepositoryResource(`actions/runs/${id}/jobs?per_page=100&filter=latest`,
        '[.jobs[] | select(.conclusion == "failure" or .conclusion == "timed_out") | {id, name}]');
      if (!raw) return null;
      try {
        const files = new Set<string>();
        const rest: string[] = [];
        const untested: string[] = [];
        for (const [i, job] of (JSON.parse(raw) as Array<{ id: number; name: string }>).entries()) {
          let named = false;
          if (i < HOST_MAIN.maxJobs && isTestJob(job.name)) {
            const notes = await readRepositoryResource(`check-runs/${job.id}/annotations?per_page=100`, '[.[] | select(.annotation_level == "failure") | {path, title, message}]');
            if (!notes) return null;
            const read = JSON.parse(notes) as Array<{ path?: unknown; title?: unknown; message?: unknown }>;
            if (notTested(read)) { untested.push(job.name); continue; }
            for (const note of read) {
              const file = testFileOf(note);
              if (file) { files.add(file); named = true; }
            }
          }
          if (!named) rest.push(job.name);
        }
        const all = [...files].sort();
        if (all.length > HOST_MAIN.maxFiles) rest.push(`${all.length - HOST_MAIN.maxFiles} more test files`);
        return { files: all.slice(0, HOST_MAIN.maxFiles), rest: rest.sort(), ...(untested.length ? { untested: untested.sort() } : {}) };
      } catch { return null; } // @silent-fallback-ok: unreadable is no answer; the caller asks again
    },
    completionOpen(pr) {
      return this.isPrOpen(pr, 'completion');
    },
    async isPrOpen(pr: number, purpose?: 'completion'): Promise<boolean | null> {
      const out = await gh(['pr', 'view', String(pr), '--repo', opts.repo, '--json', 'number,state'],
        purpose === 'completion');
      if (!out) return null;
      try {
        const row = JSON.parse(out) as { number?: number; state?: string };
        if (row?.number !== pr) return null;
        if (row.state === 'OPEN') return true;
        return row.state === 'CLOSED' || row.state === 'MERGED' ? false : null;
      } catch { return null; } // @silent-fallback-ok: unreadable state gives no permission to cancel.
    },
    async listOpenPrs(failed?: (why: string) => void): Promise<ReadonlySet<number> | null> {
      const out = await gh(['pr', 'list', '--repo', opts.repo, '--state', 'open', '--limit', String(OPEN_PR_LIST_LIMIT), '--json', 'number'], false, failed);
      if (!out) return null;
      try {
        const rows = JSON.parse(out) as Array<{ number?: unknown }>;
        if (!Array.isArray(rows) || rows.length >= OPEN_PR_LIST_LIMIT) return null; // may be cut short
        const numbers = rows.map((row) => row.number);
        return numbers.every((n): n is number => typeof n === 'number') ? new Set(numbers) : null;
      } catch { return null; } // @silent-fallback-ok: the caller falls back to per-PR reads
    },
    spawnRun(a): ChildHandle {
      const pc = opts.performanceCores;
      if (pc && process.platform === 'darwin') {
        try {
          return spawnViaLaunchd(a, {
            dir: path.join(pc.stateDir, 'state', 'local-verify', 'launchd'),
            labelPrefix: launchdLabelPrefix(pc.stateDir),
            cwd: process.cwd(),
          });
        } catch (e) {
          if (e instanceof LaunchdNoFallbackError) throw e; // a launchd job may still be running: never start it twice
          pc.onFallback?.(e instanceof Error ? e.message : String(e)); // the plain spawn below still runs it
        }
      }
      const fd = fs.openSync(a.logFile, 'a', 0o600);
      const child = spawn(a.command, a.args, { env: a.env, detached: true, stdio: ['ignore', fd, fd] });
      fs.closeSync(fd);
      if (!child.pid) throw new Error('spawn produced no pid');
      child.unref();
      const exited = new Promise<{ status: number | null; signal: string | null }>((resolve) => {
        child.on('exit', (status, signal) => resolve({ status: status ?? null, signal: signal ?? null }));
        child.on('error', () => resolve({ status: null, signal: null }));
      });
      return { pid: child.pid, exited };
    },
    isGroupAlive(pgid: number): boolean {
      // A slot remains occupied until the kernel confirms the process group is absent.
      try { process.kill(-pgid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code !== 'ESRCH'; }
    },
    isPidAlive(pid: number): boolean {
      // Dead only on ESRCH (no such process). Anything else, EPERM included, means it exists.
      try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code !== 'ESRCH'; }
    },
    killGroup(pgid: number, signal: 'SIGTERM' | 'SIGKILL'): void {
      try { process.kill(-pgid, signal); } catch { /* @silent-fallback-ok: already gone */ }
    },
    async readProcessArgs(pid: number, expectedPgid?: number): Promise<string | null> {
      try {
        if (expectedPgid !== undefined) {
          // One row from one lookup. Never join identity and group across PID reuse.
          const { stdout } = await execFileAsync('ps', ['-ww', '-o', 'pgid=', '-o', 'args=', '-p', String(pid)], { timeout: 5_000 });
          return argsInExpectedGroup(stdout, expectedPgid);
        }
        const { stdout } = await execFileAsync('ps', ['-o', 'args=', '-p', String(pid)], { timeout: 5_000 });
        return stdout.trim() || null;
      } catch {
        return null; // @silent-fallback-ok: unreadable identity keeps the record (orphan-reap-incomplete)
      }
    },
    orderedSlotVacant(): boolean {
      try { return getHostTestRunnerSemaphore().confirmedSuiteVacant(); }
      catch { return false; } // @silent-fallback-ok: no proof keeps the slot fenced.
    },
    foreignSuiteHolders(): Array<{ pid: number }> {
      try {
        return getHostTestRunnerSemaphore().status({ includeRecentEvents: false }).liveHolders.map((h) => ({ pid: h.pid }));
      } catch {
        return []; // @silent-fallback-ok: the bound is watch-only; an unreadable holders file is no observation
      }
    },
    suiteCapacity(): number {
      try {
        const semaphore = getHostTestRunnerSemaphore();
        // The verifier child receives scrubbedEnv(), which drops the server's
        // per-process cap override. Its cap is the shared tuning-file value.
        // Reserve the next slot whenever either side sees a cap of one.
        const serverCap = semaphore.resolveContext().suiteCap.cap;
        const childCap = resolveCap('suite', scrubbedEnv(), semaphore.resolveContext().tuning.file).cap;
        return Math.min(serverCap, childCap);
      } catch { return 1; } // @silent-fallback-ok: unknown capacity keeps a runnable verifier's next-slot claim
    },
  };
}
