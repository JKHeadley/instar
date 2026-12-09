// safe-git-allow: read-only git (rev-parse, merge-base, diff --name-only, ls-files, show) to scope ratchet tests to a branch's own files.
/**
 * Ratchet scope: "which files did this branch change?"
 *
 * A whole-tree ratchet (a fixed count over all of src/) fails on whichever
 * pull request rebases next, not on the one that added the counted thing, and
 * holds that unrelated pull request red. A ratchet that asks this helper
 * judges a branch only on the files the branch changed, and keeps the
 * whole-tree check on main.
 *
 * `branchRatchetScope()` returns null, meaning "judge the whole tree", when:
 *   - INSTAR_RATCHET_FULL=1 is set,
 *   - git or origin/main cannot be read (no repo, shallow checkout),
 *   - HEAD is origin/main or an ancestor of it (merge-base === HEAD).
 * Otherwise it returns the merge-base and every file changed since it:
 * committed on the branch, staged, unstaged, and untracked.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { sanitizedGitEnv } from './git-test-env.js';

export type GitRunner = (args: string[], cwd: string) => string;

export interface RatchetScope {
  /** The merge-base commit of HEAD and the base ref. */
  base: string;
  /** Repo-relative paths (forward slashes) the branch changed. */
  changed: string[];
}

export interface RatchetScopeOptions {
  /** Repo root. Defaults to the repo this helper lives in. */
  cwd?: string;
  /** Defaults to process.env. */
  env?: NodeJS.ProcessEnv;
  /** Defaults to 'origin/main'. */
  baseRef?: string;
  /** Injected for tests. Defaults to running the real git binary. */
  git?: GitRunner;
}

const REPO_ROOT = path.resolve(__dirname, '..', '..');

export const realGit: GitRunner = (args, cwd) =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf-8',
    env: sanitizedGitEnv(),
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 64 * 1024 * 1024,
  });

function lines(out: string): string[] {
  return out.split('\n').map((l) => l.trim()).filter(Boolean);
}

export function branchRatchetScope(opts: RatchetScopeOptions = {}): RatchetScope | null {
  const env = opts.env ?? process.env;
  if (env.INSTAR_RATCHET_FULL === '1') return null;
  const cwd = opts.cwd ?? REPO_ROOT;
  const git = opts.git ?? realGit;
  const baseRef = opts.baseRef ?? 'origin/main';
  try {
    const head = git(['rev-parse', 'HEAD'], cwd).trim();
    const base = git(['merge-base', 'HEAD', baseRef], cwd).trim();
    if (!head || !base || head === base) return null;
    const changed = new Set<string>([
      ...lines(git(['diff', '--name-only', base, 'HEAD'], cwd)),
      ...lines(git(['diff', '--name-only', 'HEAD'], cwd)),
      ...lines(git(['ls-files', '--others', '--exclude-standard'], cwd)),
    ]);
    return { base, changed: [...changed].sort() };
  } catch {
    // @silent-fallback-ok: no git or no base ref means the whole-tree check runs, the stricter direction.
    return null;
  }
}

/**
 * The text of a repo-relative file at `commit`, or null when the file did
 * not exist there (a file the branch added).
 */
export function readAtCommit(
  commit: string,
  relPath: string,
  opts: { cwd?: string; git?: GitRunner } = {},
): string | null {
  const git = opts.git ?? realGit;
  try {
    return git(['show', `${commit}:${relPath}`], opts.cwd ?? REPO_ROOT);
  } catch {
    // @silent-fallback-ok: absent at the base means the branch added the file; its base count is zero.
    return null;
  }
}
