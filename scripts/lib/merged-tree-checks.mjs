// safe-git-allow: read-only git only (ls-tree, cat-file). Nothing is checked out or written.
/**
 * Merged-tree checks for scripts/landing-preflight.mjs: rules that only show once a head is
 * merged onto the CURRENT base. A head cut before a rule existed (or before a file entered a
 * certified set) passes its own pre-push and then fails only in the full run, after the whole
 * run time is spent. Both rules here judge the trial merge tree with the same code the full run
 * uses, in seconds, read-only.
 *
 *   stageBMergedTreeVerdict  the Stage-B certified-set code check (scripts/lib/stage-b-closure.mjs)
 *   fixedWaitMergedTreeVerdict  the fixed-wait ratchet (scripts/lib/fixed-wait-count.mjs)
 *
 * Each returns { verdict: 'ok' | 'refuse' | 'unknown', detail, fix? }. 'refuse' is only ever a
 * PROVEN mismatch; anything that could not be read is 'unknown', never a refusal. The two rules
 * are independent: neither reads the other's inputs.
 */
import { spawnSync } from 'node:child_process';
import { certifiedCodeCheck } from './stage-b-closure.mjs';
import { countFixedWaits, isRatchetedTestPath, judgeFixedWaits, FIXED_WAIT_BASELINE, FIXED_WAIT_RATCHET_SELF } from './fixed-wait-count.mjs';

const GIT_TIMEOUT_MS = 30_000;
const GIT_MAX_BUFFER = 256 * 1024 * 1024;

/** A read that could not tell. Reported as "could not run", never as a mismatch. */
export class TreeReadError extends Error {}

function runGit(args, cwd, input) {
  const r = spawnSync('git', args, { cwd, input, maxBuffer: GIT_MAX_BUFFER, timeout: GIT_TIMEOUT_MS });
  if (r.error || r.status !== 0) {
    throw new TreeReadError(`git ${args[0]} failed: ${String(r.error?.message ?? r.stderr ?? '').trim().slice(0, 200)}`);
  }
  return r.stdout;
}

/** One `ls-tree -z` record: "<mode> <type> <oid>\t<path>". The path is everything after the FIRST tab. */
export function parseLsTreeLine(line) {
  const tab = line.indexOf('\t');
  if (tab < 0) throw new TreeReadError(`unreadable ls-tree record: ${line.slice(0, 80)}`);
  const [mode, type, oid] = line.slice(0, tab).split(' ');
  return { rel: line.slice(tab + 1), mode, type, oid };
}

/** A regular (non-executable or executable) file: what fs reads the same way in a working tree. */
export const isRegularFile = (e) => e.type === 'blob' && (e.mode === '100644' || e.mode === '100755');

/**
 * A reader over one git tree (a commit or the tree id `git merge-tree --write-tree` prints).
 * exists() is false only when git answered and the path is absent; any git failure throws.
 */
export function gitTreeReader(tree, cwd) {
  if (!/^[0-9a-f]{40,64}$/.test(String(tree))) throw new TreeReadError(`not a tree id: ${String(tree).slice(0, 80)}`);
  const entries = new Map();
  const entry = (rel) => {
    // A path outside the repository is absent, as it is on disk; git would refuse the pathspec.
    if (rel.startsWith('../') || rel.startsWith('/') || rel === '..') return null;
    if (!entries.has(rel)) {
      const out = runGit(['ls-tree', '-z', '--full-tree', tree, '--', rel], cwd).toString('utf8');
      const found = out.split('\0').filter(Boolean).map(parseLsTreeLine).find((e) => e.rel === rel);
      entries.set(rel, found ?? null);
    }
    return entries.get(rel);
  };
  return {
    // Only a regular file is a file. A symlink, directory or submodule at a path the checks read
    // has no equivalent here to the working-tree read the full run makes, so it is unknown.
    exists: (rel) => {
      const e = entry(rel);
      if (!e) return false;
      if (!isRegularFile(e)) throw new TreeReadError(`not a regular file in the merged tree (mode ${e.mode}): ${rel}`);
      return true;
    },
    read: (rel) => {
      const e = entry(rel);
      if (!e || !isRegularFile(e)) throw new TreeReadError(`not a regular file in the merged tree: ${rel}`);
      return runGit(['cat-file', 'blob', e.oid], cwd);
    },
    /** Every entry under `dir` (files and links) with its mode and object id, from one ls-tree call. */
    list: (dir) => {
      const out = runGit(['ls-tree', '-r', '-z', '--full-tree', tree, '--', dir], cwd).toString('utf8');
      return out.split('\0').filter(Boolean).map(parseLsTreeLine);
    },
    /** Many blobs in one `git cat-file --batch` call; a missing object throws. */
    readMany: (oids) => {
      if (oids.length === 0) return new Map();
      const out = runGit(['cat-file', '--batch'], cwd, oids.join('\n') + '\n');
      const blobs = new Map();
      let at = 0;
      for (const oid of oids) {
        const nl = out.indexOf(0x0a, at);
        const header = out.subarray(at, nl).toString('utf8').split(' ');
        if (header[1] !== 'blob') throw new TreeReadError(`object not readable: ${oid}`);
        const size = Number(header[2]);
        blobs.set(oid, out.subarray(nl + 1, nl + 1 + size));
        at = nl + 1 + size + 1;
      }
      return blobs;
    },
  };
}

const STAGE_B_FIX = 'the head changes certified Stage-B code: run and approve a fresh canary, embed its evidence, then rebind with `node scripts/stage-b-certified-fingerprint.mjs --write` in the head (never a digest-only update), or rebase so the change is no longer in the certified closure';

/** The Stage-B certified-set code check on the merged tree. */
export function stageBMergedTreeVerdict(reader) {
  let result;
  try {
    result = certifiedCodeCheck(reader);
  } catch (e) {
    return { verdict: 'unknown', detail: `the merged tree's Stage-B certified set could not be read: ${String(e?.message ?? e).slice(0, 240)}` };
  }
  if (result.problems.length === 0) {
    return { verdict: 'ok', detail: `the merged tree matches the certified Stage-B code (${result.man.certified.length} certified, closure ${result.closure.length})` };
  }
  return { verdict: 'refuse', detail: `the merged tree fails the Stage-B code check the full run applies: ${result.problems.join('; ')}`, fix: STAGE_B_FIX };
}

const FIXED_WAIT_FIX = 'wait on the condition with waitFor() from tests/helpers/setup.ts, or mark a deliberate wait with `// fixed-wait-ok: <reason>`; never raise the baseline';

/** The fixed-wait ratchet on the merged tree: the same counter, file set and baseline rule. */
export function fixedWaitMergedTreeVerdict(reader) {
  let counts;
  let baseline;
  try {
    // The ratchet applies only when its test is there; that test reads the baseline unconditionally.
    // Both absent: no ratchet. Exactly one present: inconsistent, so unknown, never a pass.
    const hasTest = reader.exists(FIXED_WAIT_RATCHET_SELF);
    const hasBaseline = reader.exists(FIXED_WAIT_BASELINE);
    if (!hasTest && !hasBaseline) {
      return { verdict: 'ok', detail: 'the merged tree has no fixed-wait ratchet (neither its test nor its baseline), so the full run applies none' };
    }
    if (hasTest !== hasBaseline) {
      throw new TreeReadError(`the ratchet ${hasTest ? 'test is present without its baseline' : 'baseline is present without its test'}`);
    }
    baseline = JSON.parse(reader.read(FIXED_WAIT_BASELINE).toString('utf8'));
    if (!baseline || typeof baseline.perFile !== 'object') throw new Error('baseline has no perFile');
    const files = reader.list('tests').filter((f) => isRatchetedTestPath(f.rel));
    // A linked or non-regular test input reads differently from the working tree the ratchet walks.
    const odd = files.find((f) => !isRegularFile(f));
    if (odd) throw new TreeReadError(`a ratcheted test path is not a regular file (mode ${odd.mode}): ${odd.rel}`);
    const blobs = reader.readMany(files.map((f) => f.oid));
    counts = files.map((f) => [f.rel, countFixedWaits(blobs.get(f.oid).toString('utf8'))]);
  } catch (e) {
    return { verdict: 'unknown', detail: `the merged tree's tests or fixed-wait baseline could not be read: ${String(e?.message ?? e).slice(0, 240)}` };
  }
  const { over } = judgeFixedWaits(counts, baseline);
  return over.length
    ? { verdict: 'refuse', detail: `the merged tree adds fixed waits the ratchet refuses: ${over.join('; ')}`, fix: FIXED_WAIT_FIX }
    : { verdict: 'ok', detail: `no test file in the merged tree is above its fixed-wait baseline (${counts.length} files)` };
}
