/**
 * Local release proof for a pass whose base was overtaken by a release commit
 * (Operations release-proof-20261218.md; Chief 8a79361b).
 *
 * The landing step credits a pass across a release commit only when the change the PR's merge
 * makes on live main differs from its tested merge by exactly the certified release change.
 * Until now it read that from GitHub's cached merge preview, which GitHub does not rebuild for
 * a release commit (both previews of 18 Dec named an older first parent), and it read the tested
 * merge tree through GitHub's API, where a tree computed by a local run does not exist. So the
 * credit never fired and every landing cost the runs in flight a second full run.
 *
 * This module computes the same evidence locally, in an isolated scratch repository under this
 * agent's verify root (the stale preview proof's isolation, its own folder and names):
 *   1. the tested merge again: `merge-tree --write-tree testedBase head` must equal the record's
 *      merge tree exactly (the runner's own call, orchestrator step 1);
 *   2. the prospective merge on live main: `merge-tree --write-tree main head`, conflict-free;
 *   3. `releaseDelta(tested tree, prospective tree)` over the scratch repository's own trees,
 *      which must equal the certified release digest (the caller compares).
 * Never checks out candidate code, never runs hooks or configured merge drivers (the funnel
 * disables global and system config), never writes outside its scratch, never passes a merge
 * base, and removes the scratch afterwards. Never throws. Single-flight per process.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { bareConfigTemplate } from './orchestrator.js';
import { digestRows, releaseDelta, releaseDeltaRows } from './releaseDelta.js';
import { RELEASE_CHAIN_LIMITS, composedReleaseDigest } from './releaseChain.js';
import { realScratchGit, type GitStepResult, type ScratchGitRunner } from './stalePreviewProof.js';

const SHA = /^[0-9a-f]{40}$/;

export const RELEASE_PROOF_LIMITS = Object.freeze({
  /** Whole calculation, including any fetch. */
  totalMs: 120_000,
  /** The fetch of the three exact commits (objects missing from the verifier's own clone). */
  fetchMs: 90_000,
  /** Each local Git step. */
  stepMs: 20_000,
  /** A scratch repository older than this is a crash leftover, removed at the next call. */
  leftoverMs: 10 * 60_000,
  /**
   * Output bound for one tree listing (`ls-tree -z`), the only step whose answer grows with the
   * repository. The shared Git step bound (64 Ki characters) cut the upgrades/ listing: 182,433
   * characters for 2,728 entries at v1.3.2238 (about 67 per entry), so no release-crossing pass
   * could get credit (#4759, 18 Dec). 4 Mi characters holds about 62,700 entries; upgrades/ gains one
   * file per release, so at 106 releases a day it is reached in about 18 months. Over the bound the
   * listing is refused and named, never parsed.
   */
  treeListingChars: 4 * 1024 * 1024,
});

export interface ReleaseProofInput {
  /** `<agentHome>/.worktrees/.verify`. */
  verifyRoot: string;
  remoteUrl: string;
  /** The base the pass was tested on. */
  testedBase: string;
  /** Live main, read independently (a certified release child of `testedBase`). */
  mainSha: string;
  /** The PR head the pass tested, unchanged. */
  headSha: string;
  /**
   * The certified releases between the tested base and live main, oldest first, with their sole
   * parents (releaseChain.walkReleaseChain). Absent = the single-release proof as before. Given,
   * each release's change is computed here too, so the caller can bind it to its certified digest
   * and compare the composed change (releaseChain.composeReleaseRows) with the PR's delta.
   */
  releases?: ReadonlyArray<{ sha: string; parent: string }>;
}

export type ReleaseProofRefusal =
  | 'invalid-input' | 'busy' | 'verify-root-invalid' | 'scratch-failed' | 'fetch-failed' | 'timeout'
  | 'shallow-history' | 'objects-unavailable' | 'conflict' | 'merge-failed' | 'merge-output-unsupported' | 'delta-unavailable'
  | 'chain-invalid' | 'chain-not-composable';

export type ReleaseProofResult =
  | { ok: true; testedTree: string; prospectiveTree: string; delta: string; usedAlternates: boolean; fetched: boolean; ms: number;
      /** Only with `releases`: each release's own digest (oldest first) and their composed digest. */
      chain?: { perRelease: Array<{ sha: string; delta: string }>; composed: string } }
  | { ok: false; reason: ReleaseProofRefusal; detail?: string; stage?: 'tested' | 'prospective' | 'chain'; ms: number };

let busy = false;

/** Test-only: whether a calculation is in progress. */
export function releaseProofBusy(): boolean { return busy; }

/**
 * A `releaseDelta` reader over the scratch repository: `trees/<sha>` answers in the shape
 * releaseDelta reads from GitHub's API (one level, complete). Blobs are never needed: the
 * caller's comparison passes no version (as the remote path does). Anything else reads null.
 */
export function scratchTreeReader(
  step: (args: string[], op: string, maxOutputChars?: number) => Promise<GitStepResult | 'timeout'>,
  onFail: (why: string) => void = () => {},
): (resource: string) => Promise<string | null> {
  return async (resource) => {
    const m = /^trees\/([0-9a-f]{40})$/.exec(resource);
    if (!m) return null;
    const id = m[1].slice(0, 12);
    const max = RELEASE_PROOF_LIMITS.treeListingChars;
    const r = await step(['ls-tree', '-z', m[1]], 'ls-tree', max);
    // Fail closed, and say why: a listing is used only when it is complete.
    if (r === 'timeout') { onFail(`ls-tree ${id}: timeout`); return null; }
    // The collector keeps exactly the bound it applied, so the kept length names that bound.
    if (r.overflow) { onFail(`ls-tree ${id}: listing over ${r.stdout.length} characters`); return null; }
    if (r.status !== 0) { onFail(`ls-tree ${id}: exit ${r.status}: ${r.stderr.trim().slice(0, 160)}`); return null; }
    // -z ends every record with NUL: a non-empty answer without a final NUL was cut.
    if (r.stdout !== '' && !r.stdout.endsWith('\0')) { onFail(`ls-tree ${id}: no final NUL after ${r.stdout.length} characters`); return null; }
    const tree: Array<{ path: string; mode: string; type: string; sha: string }> = [];
    for (const rec of r.stdout.split('\0')) {
      if (rec === '') continue;
      const tab = rec.indexOf('\t');
      const meta = /^([0-7]{6}) (blob|tree|commit) ([0-9a-f]{40})$/.exec(tab > 0 ? rec.slice(0, tab) : '');
      if (!meta) { onFail(`ls-tree ${id}: unparsable record ${JSON.stringify(rec.slice(0, 80))}`); return null; }
      tree.push({ path: rec.slice(tab + 1), mode: meta[1], type: meta[2], sha: meta[3] });
    }
    return JSON.stringify({ sha: m[1], truncated: false, tree });
  };
}

/** Compute the local release proof. Never throws. */
export async function computeReleaseProof(input: ReleaseProofInput, deps: {
  git?: ScratchGitRunner; now?: () => number; randomHex?: () => string;
  removeTree?: (target: string, verifyRoot: string) => Promise<void>;
} = {}): Promise<ReleaseProofResult> {
  const now = deps.now ?? Date.now;
  const t0 = now();
  const ms = () => now() - t0;
  const chainIn = input.releases;
  const chainOk = chainIn === undefined || (Array.isArray(chainIn) && chainIn.length >= 1 && chainIn.length <= RELEASE_CHAIN_LIMITS.maxSteps
    && chainIn.every((r) => r && SHA.test(r.sha) && SHA.test(r.parent) && r.sha !== r.parent)
    && chainIn[chainIn.length - 1].sha === input.mainSha && new Set(chainIn.map((r) => r.sha)).size === chainIn.length);
  const shas = [input.testedBase, input.mainSha, input.headSha];
  // The release commits and their parents must be present too (the main and the base are among them).
  const objects = [...new Set([...shas, ...(chainIn ?? []).flatMap((r) => [r.sha, r.parent])])];
  if (!chainOk || !shas.every((s) => typeof s === 'string' && SHA.test(s)) || new Set(shas).size !== 3
    || typeof input.remoteUrl !== 'string' || !/^(?:https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.git|file:\/\/\/\S+|\/\S+)$/.test(input.remoteUrl)) {
    return { ok: false, reason: 'invalid-input', ms: ms() };
  }
  const root = path.resolve(input.verifyRoot);
  if (path.basename(root) !== '.verify' || path.basename(path.dirname(root)) !== '.worktrees') return { ok: false, reason: 'verify-root-invalid', ms: ms() };
  if (busy) return { ok: false, reason: 'busy', ms: ms() };
  busy = true;
  const git = deps.git ?? realScratchGit;
  const removeTree = deps.removeTree ?? defaultRemoveTree;
  const scratchParent = path.join(root, 'release-proof');
  const scratch = path.join(scratchParent, `rp-${(deps.randomHex ?? (() => crypto.randomBytes(8).toString('hex')))()}.git`);
  let made = false;
  try {
    try {
      fs.mkdirSync(scratchParent, { recursive: true, mode: 0o700 });
      await sweepLeftovers(scratchParent, root, now(), removeTree);
    } catch (e) {
      return { ok: false, reason: 'scratch-failed', detail: errText(e), ms: ms() };
    }
    const left = () => RELEASE_PROOF_LIMITS.totalMs - ms();
    const step = async (args: string[], write: boolean, op: string, cap: number = RELEASE_PROOF_LIMITS.stepMs, maxOutputChars?: number): Promise<GitStepResult | 'timeout'> => {
      const budget = Math.min(cap, left());
      if (budget <= 0) return 'timeout';
      const r = await git(args, { verifyRoot: root, gitDir: scratch, timeoutMs: budget, write, operation: `local-verify:release-proof:${op}`, ...(maxOutputChars ? { maxOutputChars } : {}) });
      return r.timedOut ? 'timeout' : r;
    };
    const init = await step(['init', '--bare', '--quiet', '--template=', scratch], true, 'init');
    made = true;
    if (init === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (init.status !== 0) return { ok: false, reason: 'scratch-failed', detail: init.stderr.trim().slice(0, 200), ms: ms() };
    let usedAlternates = false;
    try {
      // The verifier's fixed config: no hooks, no gc, GitHub's merge behaviour.
      fs.writeFileSync(path.join(scratch, 'config'), bareConfigTemplate(input.remoteUrl), { mode: 0o600 });
      // Read-only input: the verifier's own clone, only when its history is complete (never shallow).
      const source = path.join(root, 'repo.git');
      if (fs.existsSync(path.join(source, 'objects')) && !fs.existsSync(path.join(source, 'shallow'))) {
        fs.mkdirSync(path.join(scratch, 'objects', 'info'), { recursive: true });
        fs.writeFileSync(path.join(scratch, 'objects', 'info', 'alternates'), path.join(source, 'objects') + '\n', { mode: 0o600 });
        usedAlternates = true;
      }
    } catch (e) {
      return { ok: false, reason: 'scratch-failed', detail: errText(e), ms: ms() };
    }
    let haveAll = usedAlternates;
    for (const c of objects) {
      if (!haveAll) break;
      const present = await step(['cat-file', '-e', `${c}^{commit}`], false, 'presence');
      if (present === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
      haveAll = present.status === 0;
    }
    let fetched = false;
    if (!haveAll) {
      const f = await step(['fetch', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head', 'origin', ...objects], true, 'fetch', RELEASE_PROOF_LIMITS.fetchMs);
      if (f === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
      if (f.status !== 0) return { ok: false, reason: 'fetch-failed', detail: f.stderr.trim().slice(0, 200), ms: ms() };
      fetched = true;
    }
    const shallow = await step(['rev-parse', '--is-shallow-repository'], false, 'shallow-check');
    if (shallow === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (shallow.status !== 0 || shallow.stdout.trim() !== 'false') return { ok: false, reason: 'shallow-history', ms: ms() };
    for (const c of objects) {
      const present = await step(['cat-file', '-e', `${c}^{commit}`], false, 'presence-after');
      if (present === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
      if (present.status !== 0) return { ok: false, reason: 'objects-unavailable', detail: c.slice(0, 12), ms: ms() };
    }
    // The runner's own call for its tested tree (orchestrator step 1): first side = the base.
    const merge = async (base: string, stage: 'tested' | 'prospective'): Promise<string | Extract<ReleaseProofResult, { ok: false }>> => {
      const mt = await step(['merge-tree', '--write-tree', base, input.headSha], true, `merge-tree-${stage}`);
      if (mt === 'timeout') return { ok: false, reason: 'timeout', stage, ms: ms() };
      if (mt.status === 1) return { ok: false, reason: 'conflict', stage, ms: ms() };
      if (mt.status !== 0) return { ok: false, reason: 'merge-failed', stage, detail: mt.stderr.trim().slice(0, 200), ms: ms() };
      const tree = mt.stdout.split('\n')[0]?.trim() ?? '';
      return SHA.test(tree) ? tree : { ok: false, reason: 'merge-output-unsupported', stage, ms: ms() };
    };
    const testedTree = await merge(input.testedBase, 'tested');
    if (typeof testedTree !== 'string') return testedTree;
    const prospectiveTree = await merge(input.mainSha, 'prospective');
    if (typeof prospectiveTree !== 'string') return prospectiveTree;
    // The first reason wins: the reader's (the failing step) is more exact than releaseDelta's own.
    let why: string | undefined;
    const note = (w: string) => { why ??= w; };
    const read = scratchTreeReader((args, op, max) => step(args, false, op, RELEASE_PROOF_LIMITS.stepMs, max), note);
    const delta = await releaseDelta(read, testedTree, prospectiveTree, undefined, note);
    if (!delta) return { ok: false, reason: 'delta-unavailable', ...(why ? { detail: why.slice(0, 200) } : {}), ms: ms() };
    if (!chainIn) return { ok: true, testedTree, prospectiveTree, delta, usedAlternates, fetched, ms: ms() };
    // The chain: each release's own change, computed here from its exact commits (its sole parent
    // re-read, never trusted from the input), then composed path by path (releaseChain.ts).
    const perRows: string[][] = [];
    const perRelease: Array<{ sha: string; delta: string }> = [];
    for (const rel of chainIn) {
      // `log`, not `rev-list`: the scoped runner admits only LOCAL_VERIFY_CLONE_VERBS (SafeGitExecutor), and
      // `rev-list` is refused there in production (Scaling a5825536). One line: the commit, then its parents.
      const pl = await step(['log', '-1', '--format=%H%x20%P', '--no-show-signature', '--no-notes', rel.sha], false, 'release-parents');
      if (pl === 'timeout') return { ok: false, reason: 'timeout', stage: 'chain', ms: ms() };
      const ids = pl.status === 0 ? pl.stdout.trim().split(' ') : [];
      if (ids.length !== 2 || ids[0] !== rel.sha || ids[1] !== rel.parent) return { ok: false, reason: 'chain-invalid', stage: 'chain', detail: rel.sha.slice(0, 12), ms: ms() };
      const trees: string[] = [];
      for (const c of [rel.parent, rel.sha]) {
        const tr = await step(['rev-parse', '--verify', '--end-of-options', `${c}^{tree}`], false, 'release-tree');
        if (tr === 'timeout') return { ok: false, reason: 'timeout', stage: 'chain', ms: ms() };
        const t = tr.status === 0 ? tr.stdout.trim() : '';
        if (!SHA.test(t)) return { ok: false, reason: 'chain-invalid', stage: 'chain', detail: c.slice(0, 12), ms: ms() };
        trees.push(t);
      }
      const rows = await releaseDeltaRows(read, trees[0], trees[1], undefined, note);
      if (!rows) return { ok: false, reason: 'delta-unavailable', stage: 'chain', ...(why ? { detail: why.slice(0, 200) } : {}), ms: ms() };
      perRows.push(rows);
      perRelease.push({ sha: rel.sha, delta: digestRows(rows) });
    }
    const composed = composedReleaseDigest(perRows);
    if (!composed) return { ok: false, reason: 'chain-not-composable', stage: 'chain', ms: ms() };
    return { ok: true, testedTree, prospectiveTree, delta, usedAlternates, fetched, ms: ms(), chain: { perRelease, composed } };
  } catch (e) {
    return { ok: false, reason: 'merge-failed', detail: errText(e), ms: ms() };
  } finally {
    if (made || fs.existsSync(scratch)) await removeTree(scratch, root).catch(() => undefined); // @silent-fallback-ok: a leftover is swept by the next call (leftoverMs)
    busy = false;
  }
}

/**
 * Pure: whether a computed proof credits the pass. The tested tree must be the record's exactly,
 * and the delta must be the certified release digest exactly.
 */
export function decideReleaseProof(r: ReleaseProofResult, x: { recordMergeTree: string; certifiedDelta: string }):
  { credit: true } | { credit: false; reason: string } {
  if (!r.ok) return { credit: false, reason: `git-${r.reason}${r.stage ? `-${r.stage}` : ''}` };
  if (r.testedTree !== x.recordMergeTree) return { credit: false, reason: 'tested-tree-differs' };
  if (!/^[0-9a-f]{64}$/.test(x.certifiedDelta) || r.delta !== x.certifiedDelta) return { credit: false, reason: 'release-delta-differs' };
  return { credit: true };
}

/**
 * Pure: whether a computed CHAIN proof credits the pass (Chief 884b32ec). The tested tree must be
 * the record's exactly; every release, in order, must be the one the walk certified, with its
 * locally computed change equal to its certified digest; and the PR's delta must equal the
 * releases' composed change exactly. With one release this is decideReleaseProof.
 */
export function decideReleaseChainProof(r: ReleaseProofResult, x: { recordMergeTree: string; certified: ReadonlyArray<{ sha: string; delta: string }> }):
  { credit: true } | { credit: false; reason: string } {
  if (!r.ok) return { credit: false, reason: `git-${r.reason}${r.stage ? `-${r.stage}` : ''}` };
  if (r.testedTree !== x.recordMergeTree) return { credit: false, reason: 'tested-tree-differs' };
  const c = r.chain;
  if (!c || x.certified.length === 0 || c.perRelease.length !== x.certified.length) return { credit: false, reason: 'chain-length-differs' };
  for (let i = 0; i < x.certified.length; i++) {
    const want = x.certified[i], got = c.perRelease[i];
    if (!/^[0-9a-f]{64}$/.test(want.delta) || got.sha !== want.sha) return { credit: false, reason: 'chain-release-differs' };
    if (got.delta !== want.delta) return { credit: false, reason: 'release-delta-uncertified' };
  }
  if (r.delta !== c.composed) return { credit: false, reason: 'release-delta-differs' };
  return { credit: true };
}

function errText(e: unknown): string { return (e instanceof Error ? e.message : String(e)).slice(0, 200); }

async function defaultRemoveTree(target: string, verifyRoot: string): Promise<void> {
  await SafeFsExecutor.safeRm(target, { recursive: true, force: true, operation: 'local-verify:release-proof-scratch', localVerifyScopeOk: { verifyRoot } });
}

/** Remove this feature's own crash leftovers (only `rp-*.git` in its own folder, older than leftoverMs). */
async function sweepLeftovers(dir: string, verifyRoot: string, now: number, removeTree: (t: string, r: string) => Promise<void>): Promise<void> {
  for (const name of fs.readdirSync(dir)) {
    if (!/^rp-[0-9a-f]{16}\.git$/.test(name)) continue;
    const target = path.join(dir, name);
    try {
      const st = fs.lstatSync(target);
      if (!st.isDirectory() || now - st.mtimeMs < RELEASE_PROOF_LIMITS.leftoverMs) continue;
      await removeTree(target, verifyRoot);
    } catch { /* @silent-fallback-ok: retried at the next call */ }
  }
}
