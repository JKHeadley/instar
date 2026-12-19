/**
 * Stale merge preview proof for a stacked pass (docs/specs/local-verify-stale-preview-proof.md).
 *
 * GitHub's potential merge commit for a dependent PR can keep naming the OLD main as its first
 * parent for half an hour after the dependent's own base PR landed (#4656: 36 min 37 s). The
 * stacked proof waits that out and, at the tenth unavailable read, owes the dependent a full
 * repeat run. This module lets ONE narrow case through instead, behind
 * `monitoring.localVerify.stalePreviewProof` (absent, invalid or false = off):
 *
 *   - the preview's only defect is its first parent, which is exactly the pinned pre-landing main;
 *   - live main is the direct landing of the stack's own base PR at its pinned head (one commit
 *     on top of that same pre-landing main; a two-parent landing names the pinned head second),
 *     and live main's tree is the base's verified tree;
 *   - an independent, read-only Git merge of exact live main (first) and the unchanged dependent
 *     head (second), with Git's own single merge base, is clean and yields exactly the tested tree
 *     AND the preview tree.
 *
 * Two halves: `decideStalePreview` / `decideIndependentMerge` are pure; `computeIndependentMerge`
 * is the Git adapter. It works in a throwaway bare repository under this agent's verify root
 * (`<agentHome>/.worktrees/.verify/stale-preview/sp-<hex>.git`) whose only link to existing
 * objects is a read-only alternates entry naming the verifier's own clone. It never touches the
 * agent's checkout, index, refs or object store, never runs candidate code (no checkout, no
 * hooks, no configured merge drivers, global and system Git config disabled by the funnel), never
 * passes a merge base, and removes the scratch repository afterwards.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ChildProcess } from 'node:child_process';
import { SafeGitExecutor } from '../core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../core/SafeFsExecutor.js';
import { bareConfigTemplate } from './orchestrator.js';
import { TRAIN_COMMIT_ENV } from './trainGit.js';

const SHA = /^[0-9a-f]{40}$/;

/** Bounds of the stale preview proof (spec §Safety limits). */
export const STALE_PREVIEW_LIMITS = Object.freeze({
  /** Whole calculation, including the fetch. */
  totalMs: 120_000,
  /** The fetch of the two exact commits (objects missing from the verifier's own clone). */
  fetchMs: 90_000,
  /** Each local Git step (merge base, object read, merge-tree). */
  stepMs: 20_000,
  /** Output kept from any Git step. */
  maxOutputChars: 64 * 1024,
  /** A scratch repository older than this is a leftover of a crash and is removed at the next call. */
  leftoverMs: 10 * 60_000,
  /** Re-offer evidence kept in memory (one per dependent PR head). */
  maxRememberedProofs: 50,
});

/** GitHub's potential merge commit as the service reads it (serviceSeams.prospectiveMergeTree). */
export interface PreviewView {
  state: string; baseRefName: string; baseSha: string; headSha: string; mergeable: string;
  commitSha: string; parents: string[]; tree: string;
}

/** The stack evidence this decision is bound to. */
export interface StalePreviewStack {
  pr: number;
  headSha: string;
  /** The dependent's tested merge tree (its exact green). */
  testedTree: string;
  basePr: number;
  baseHeadSha: string;
  /** Main as it was pinned when the stack was admitted (the pre-landing main). */
  observedMainSha: string;
  /** The tree the base PR's own exact green verified. */
  baseVerifiedTree: string;
}

export interface StalePreviewFacts {
  enabled: boolean;
  stack: StalePreviewStack;
  /** Live main, read independently of the PR row. */
  liveMain: string;
  preview: PreviewView | null;
  mainInfo: { parents: readonly string[]; tree?: string } | null;
  /** GitHub says the base PR merged with merge commit = live main and head = the pinned base head. */
  baseMergedAtMain: boolean;
}

export type StalePreviewDecision =
  /** Not this exception's case (no preview, or the preview is already on live main): the ordinary path decides. */
  | { kind: 'not-applicable'; reason: 'preview-unavailable' | 'preview-fresh' }
  | { kind: 'refused'; reason: string }
  | { kind: 'eligible' };

/**
 * Whether a stale preview may be checked independently. Pure. Every field is compared exactly;
 * the PR row's `baseSha` is never trusted for main (it can lag), live main is.
 */
export function decideStalePreview(f: StalePreviewFacts): StalePreviewDecision {
  const p = f.preview;
  const s = f.stack;
  if (!p) return { kind: 'not-applicable', reason: 'preview-unavailable' };
  if (p.parents[0] === f.liveMain) return { kind: 'not-applicable', reason: 'preview-fresh' };
  if (!f.enabled) return { kind: 'refused', reason: 'disabled' };
  if (!SHA.test(f.liveMain) || !SHA.test(s.headSha) || !SHA.test(s.baseHeadSha) || !SHA.test(s.observedMainSha)
    || !SHA.test(s.testedTree) || !SHA.test(s.baseVerifiedTree) || !Number.isSafeInteger(s.pr) || !Number.isSafeInteger(s.basePr)
    || s.pr < 1 || s.basePr < 1 || s.pr === s.basePr) return { kind: 'refused', reason: 'stack-evidence-invalid' };
  if (s.observedMainSha === f.liveMain) return { kind: 'refused', reason: 'main-not-moved' };
  if (p.state !== 'OPEN') return { kind: 'refused', reason: 'preview-pr-not-open' };
  if (p.baseRefName !== 'main') return { kind: 'refused', reason: 'preview-base-not-main' };
  if (p.headSha !== s.headSha) return { kind: 'refused', reason: 'preview-head-differs' };
  if (p.mergeable !== 'MERGEABLE') return { kind: 'refused', reason: 'preview-not-mergeable' };
  if (p.parents.length !== 2 || !p.parents.every((x) => SHA.test(x))) return { kind: 'refused', reason: 'preview-parents-invalid' };
  if (p.parents[1] !== s.headSha) return { kind: 'refused', reason: 'preview-second-parent-differs' };
  if (!SHA.test(p.commitSha) || !SHA.test(p.tree)) return { kind: 'refused', reason: 'preview-ids-invalid' };
  if (p.tree !== s.testedTree) return { kind: 'refused', reason: 'preview-tree-differs' };
  if (p.parents[0] !== s.observedMainSha) return { kind: 'refused', reason: 'stale-parent-not-pinned-main' };
  const m = f.mainInfo;
  if (!m || !Array.isArray(m.parents)) return { kind: 'refused', reason: 'main-unreadable' };
  if (m.tree !== s.baseVerifiedTree) return { kind: 'refused', reason: 'main-tree-differs' };
  if (m.parents.length < 1 || m.parents.length > 2) return { kind: 'refused', reason: 'landing-shape-unsupported' };
  if (m.parents[0] !== s.observedMainSha) return { kind: 'refused', reason: 'not-direct-landing-on-pinned-main' };
  if (m.parents.length === 2 && m.parents[1] !== s.baseHeadSha) return { kind: 'refused', reason: 'landing-second-parent-differs' };
  if (!f.baseMergedAtMain) return { kind: 'refused', reason: 'base-landing-not-confirmed' };
  return { kind: 'eligible' };
}

/** What the Git adapter reports. */
export type IndependentMergeResult =
  | { ok: true; tree: string; mergeBase: string; mainParents: string[]; childHasBaseHead: boolean; usedAlternates: boolean; fetched?: boolean; ms: number }
  | { ok: false; reason: IndependentMergeRefusal; detail?: string; ms: number };

export type IndependentMergeRefusal =
  | 'invalid-input' | 'busy' | 'verify-root-invalid' | 'scratch-failed' | 'fetch-failed' | 'timeout'
  | 'shallow-history' | 'objects-unavailable' | 'merge-base-unavailable' | 'merge-base-ambiguous'
  | 'conflict' | 'merge-failed' | 'merge-output-unsupported';

export type StalePreviewMergeVerdict =
  | { kind: 'proven' }
  /** The calculation could not give proof: the ordinary bounded wait continues. */
  | { kind: 'unavailable'; reason: string }
  /** The calculation gave a definite different answer: the existing failure path (an ordinary verify). */
  | { kind: 'differs'; reason: string };

/** The independent calculation against the pinned evidence. Pure. */
export function decideIndependentMerge(r: IndependentMergeResult, x: {
  liveMainParents: readonly string[]; testedTree: string; previewTree: string;
}): StalePreviewMergeVerdict {
  if (!r.ok) return r.reason === 'conflict' ? { kind: 'differs', reason: 'independent-merge-conflict' } : { kind: 'unavailable', reason: `git-${r.reason}` };
  if (r.mainParents.length !== x.liveMainParents.length || r.mainParents.some((p, i) => p !== x.liveMainParents[i])) {
    return { kind: 'unavailable', reason: 'git-main-parents-differ' };
  }
  if (!r.childHasBaseHead) return { kind: 'differs', reason: 'child-lacks-pinned-base-head' };
  if (r.tree !== x.testedTree) return { kind: 'differs', reason: 'independent-tree-differs-tested' };
  if (r.tree !== x.previewTree) return { kind: 'differs', reason: 'independent-tree-differs-preview' };
  return { kind: 'proven' };
}

// ── The Git adapter ──────────────────────────────────────────────────

export interface IndependentMergeInput {
  /** `<agentHome>/.worktrees/.verify` (must be well formed; the funnel checks it again). */
  verifyRoot: string;
  /** Fetch source for commits the verifier's own clone lacks (the repository's GitHub URL). */
  remoteUrl: string;
  /** Live main: the merge's FIRST side. */
  mainSha: string;
  /** The unchanged dependent head: the merge's SECOND side. */
  headSha: string;
  /** The pinned base head, which must be in the dependent's history. */
  ancestorSha: string;
}

/**
 * `overflow` is latched the moment stdout passes the step's output bound, before the output is cut and
 * the child killed. A cut answer is never complete, whatever the exit status: a child can exit 0
 * before the kill lands, and the cut can fall on a record boundary.
 */
export interface GitStepResult { status: number | null; stdout: string; stderr: string; timedOut: boolean; overflow?: boolean }

/**
 * One Git step in the scratch repository. `write` = init, fetch, merge-tree (they write objects into the scratch only).
 * `maxOutputChars` raises the stdout bound for one step (default STALE_PREVIEW_LIMITS.maxOutputChars); stderr keeps the default.
 */
export type ScratchGitRunner = (args: string[], o: { verifyRoot: string; gitDir: string; timeoutMs: number; write: boolean; operation: string; maxOutputChars?: number; trainCommit?: boolean }) => Promise<GitStepResult>;

/** Collect a spawned git child with a hard deadline that kills its process group. */
function collect(child: ChildProcess, timeoutMs: number, maxChars: number, maxErrChars: number = maxChars): Promise<GitStepResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let overflow = false;
    let done = false;
    const kill = () => {
      try { if (child.pid) process.kill(-child.pid, 'SIGKILL'); } catch { /* @silent-fallback-ok: already gone */ }
      try { child.kill('SIGKILL'); } catch { /* @silent-fallback-ok: already gone */ }
    };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    timer.unref?.();
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (c: string) => {
      if (overflow) return;
      stdout += c;
      // Latch first, then cut and kill: the latch is what tells a caller the answer is incomplete.
      if (stdout.length > maxChars) { overflow = true; stdout = stdout.slice(0, maxChars); kill(); }
    });
    child.stderr?.on('data', (c: string) => { stderr += c; if (stderr.length > maxErrChars) stderr = stderr.slice(-maxErrChars); });
    const finish = (status: number | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ status, stdout, stderr, timedOut, ...(overflow ? { overflow: true } : {}) });
    };
    child.once('error', () => finish(null));
    child.once('close', (code) => finish(typeof code === 'number' ? code : null));
  });
}

/** The real runner: SafeGitExecutor with the local-verify clone carve-out (scratch must be under verifyRoot). */
export const realScratchGit: ScratchGitRunner = async (args, o) => {
  const scope = { verifyRoot: o.verifyRoot, gitDir: o.gitDir };
  const errMax = STALE_PREVIEW_LIMITS.maxOutputChars;
  const max = o.maxOutputChars ?? errMax;
  try {
    if (o.write) {
      const child = SafeGitExecutor.spawn(args, {
        cwd: o.verifyRoot, operation: o.operation, localVerifyCloneOk: scope, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
        ...(o.trainCommit === true && args[0] === 'commit-tree' ? { env: TRAIN_COMMIT_ENV } : {}),
      });
      return await collect(child, o.timeoutMs, max, errMax);
    }
    const child = SafeGitExecutor.readStream(args, { cwd: o.verifyRoot, operation: o.operation, localVerifyCloneOk: scope, timeout: o.timeoutMs, stdio: 'pipe' });
    return await collect(child, o.timeoutMs + 1_000, max, errMax);
  } catch (e) {
    // A funnel refusal (scope, verb) is a refusal of the step, never a pass.
    return { status: null, stdout: '', stderr: e instanceof Error ? e.message.slice(0, 300) : String(e).slice(0, 300), timedOut: false };
  }
};

let busy = false;

/** Test-only: whether a calculation is in progress. */
export function independentMergeBusy(): boolean { return busy; }

/**
 * Compute the prospective merge of exact `mainSha` (first) and `headSha` (second) in an isolated
 * scratch repository, using Git's own merge base. Never throws. Single-flight per process.
 */
export async function computeIndependentMerge(input: IndependentMergeInput, deps: {
  git?: ScratchGitRunner; now?: () => number; randomHex?: () => string;
  removeTree?: (target: string, verifyRoot: string) => Promise<void>;
} = {}): Promise<IndependentMergeResult> {
  const now = deps.now ?? Date.now;
  const t0 = now();
  const ms = () => now() - t0;
  if (!SHA.test(input.mainSha) || !SHA.test(input.headSha) || !SHA.test(input.ancestorSha) || input.mainSha === input.headSha
    || typeof input.remoteUrl !== 'string' || !/^(?:https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.git|file:\/\/\/\S+|\/\S+)$/.test(input.remoteUrl)) {
    return { ok: false, reason: 'invalid-input', ms: ms() };
  }
  const root = path.resolve(input.verifyRoot);
  if (path.basename(root) !== '.verify' || path.basename(path.dirname(root)) !== '.worktrees') return { ok: false, reason: 'verify-root-invalid', ms: ms() };
  if (busy) return { ok: false, reason: 'busy', ms: ms() };
  busy = true;
  const git = deps.git ?? realScratchGit;
  const removeTree = deps.removeTree ?? defaultRemoveTree;
  const scratchParent = path.join(root, 'stale-preview');
  const scratch = path.join(scratchParent, `sp-${(deps.randomHex ?? (() => crypto.randomBytes(8).toString('hex')))()}.git`);
  let made = false;
  try {
    try {
      fs.mkdirSync(scratchParent, { recursive: true, mode: 0o700 });
      await sweepLeftovers(scratchParent, root, now(), removeTree);
    } catch (e) {
      return { ok: false, reason: 'scratch-failed', detail: errText(e), ms: ms() };
    }
    const left = () => STALE_PREVIEW_LIMITS.totalMs - ms();
    const step = async (args: string[], write: boolean, op: string, cap: number = STALE_PREVIEW_LIMITS.stepMs): Promise<GitStepResult | 'timeout'> => {
      const budget = Math.min(cap, left());
      if (budget <= 0) return 'timeout';
      const r = await git(args, { verifyRoot: root, gitDir: scratch, timeoutMs: budget, write, operation: `local-verify:stale-preview:${op}` });
      return r.timedOut ? 'timeout' : r;
    };
    const init = await step(['init', '--bare', '--quiet', '--template=', scratch], true, 'init');
    made = true;
    if (init === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (init.status !== 0) return { ok: false, reason: 'scratch-failed', detail: init.stderr.trim().slice(0, 200), ms: ms() };
    let usedAlternates = false;
    try {
      // The fixed verifier config: no hooks, no gc, GitHub's merge behaviour (no directory-rename guesses).
      fs.writeFileSync(path.join(scratch, 'config'), bareConfigTemplate(input.remoteUrl), { mode: 0o600 });
      // Read-only input: the verifier's own clone, only when its history is complete (never a shallow one).
      const source = path.join(root, 'repo.git');
      if (fs.existsSync(path.join(source, 'objects')) && !fs.existsSync(path.join(source, 'shallow'))) {
        fs.mkdirSync(path.join(scratch, 'objects', 'info'), { recursive: true });
        fs.writeFileSync(path.join(scratch, 'objects', 'info', 'alternates'), path.join(source, 'objects') + '\n', { mode: 0o600 });
        usedAlternates = true;
      }
    } catch (e) {
      return { ok: false, reason: 'scratch-failed', detail: errText(e), ms: ms() };
    }
    // Objects a peer pushed (or a run on another machine fetched) may be missing here: fetch the two
    // exact commits, unless the verifier's own (complete) clone already has both.
    let haveBoth = usedAlternates;
    for (const c of [input.mainSha, input.headSha]) {
      if (!haveBoth) break;
      const present = await step(['cat-file', '-e', `${c}^{commit}`], false, 'presence');
      if (present === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
      haveBoth = present.status === 0;
    }
    let fetchedObjects = false;
    if (!haveBoth) {
      const fetched = await step(['fetch', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head', 'origin', input.mainSha, input.headSha], true, 'fetch', STALE_PREVIEW_LIMITS.fetchMs);
      if (fetched === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
      if (fetched.status !== 0) return { ok: false, reason: 'fetch-failed', detail: fetched.stderr.trim().slice(0, 200), ms: ms() };
      fetchedObjects = true;
    }
    const shallow = await step(['rev-parse', '--is-shallow-repository'], false, 'shallow-check');
    if (shallow === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (shallow.status !== 0 || shallow.stdout.trim() !== 'false') return { ok: false, reason: 'shallow-history', ms: ms() };
    const mainObj = await step(['cat-file', 'commit', input.mainSha], false, 'main-commit');
    if (mainObj === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (mainObj.status !== 0) return { ok: false, reason: 'objects-unavailable', detail: 'main', ms: ms() };
    const mainParents = commitParents(mainObj.stdout);
    const childObj = await step(['cat-file', '-e', `${input.headSha}^{commit}`], false, 'child-commit');
    if (childObj === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (childObj.status !== 0) return { ok: false, reason: 'objects-unavailable', detail: 'child', ms: ms() };
    // Git's own merge base, exactly one (a criss-cross history is ambiguous and gives no proof).
    const base = await step(['merge-base', '--all', input.mainSha, input.headSha], false, 'merge-base');
    if (base === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (base.status !== 0) return { ok: false, reason: 'merge-base-unavailable', detail: base.stderr.trim().slice(0, 200), ms: ms() };
    const bases = base.stdout.split('\n').map((l) => l.trim()).filter(Boolean);
    if (bases.length !== 1 || !SHA.test(bases[0])) return { ok: false, reason: bases.length > 1 ? 'merge-base-ambiguous' : 'merge-base-unavailable', ms: ms() };
    // The pinned base head is in the dependent's history: merge-base(ancestor, head) is the ancestor itself.
    const anc = await step(['merge-base', '--all', input.ancestorSha, input.headSha], false, 'ancestry');
    if (anc === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    const ancLines = anc.status === 0 ? anc.stdout.split('\n').map((l) => l.trim()).filter(Boolean) : [];
    const childHasBaseHead = ancLines.length === 1 && ancLines[0] === input.ancestorSha;
    // The same call the verifier makes for its tested tree (orchestrator step 1): first side = main.
    const mt = await step(['merge-tree', '--write-tree', input.mainSha, input.headSha], true, 'merge-tree');
    if (mt === 'timeout') return { ok: false, reason: 'timeout', ms: ms() };
    if (mt.status === 1) return { ok: false, reason: 'conflict', ms: ms() };
    if (mt.status !== 0) return { ok: false, reason: 'merge-failed', detail: mt.stderr.trim().slice(0, 200), ms: ms() };
    const tree = mt.stdout.split('\n')[0]?.trim() ?? '';
    if (!SHA.test(tree)) return { ok: false, reason: 'merge-output-unsupported', ms: ms() };
    return { ok: true, tree, mergeBase: bases[0], mainParents, childHasBaseHead, usedAlternates, fetched: fetchedObjects, ms: ms() };
  } catch (e) {
    return { ok: false, reason: 'merge-failed', detail: errText(e), ms: ms() };
  } finally {
    if (made || fs.existsSync(scratch)) await removeTree(scratch, root).catch(() => undefined); // @silent-fallback-ok: a leftover is swept by the next call (leftoverMs)
    busy = false;
  }
}

function commitParents(raw: string): string[] {
  const out: string[] = [];
  for (const line of raw.split('\n')) {
    if (line === '') break; // headers end at the first blank line
    const m = /^parent ([0-9a-f]{40})$/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}

function errText(e: unknown): string { return (e instanceof Error ? e.message : String(e)).slice(0, 200); }

async function defaultRemoveTree(target: string, verifyRoot: string): Promise<void> {
  await SafeFsExecutor.safeRm(target, { recursive: true, force: true, operation: 'local-verify:stale-preview-scratch', localVerifyScopeOk: { verifyRoot } });
}

/** Remove this feature's own scratch repositories left by a crash (only `sp-*.git` in its own folder, older than leftoverMs). */
async function sweepLeftovers(dir: string, verifyRoot: string, now: number, removeTree: (t: string, r: string) => Promise<void>): Promise<void> {
  for (const name of fs.readdirSync(dir)) {
    if (!/^sp-[0-9a-f]{16}\.git$/.test(name)) continue;
    const target = path.join(dir, name);
    try {
      const st = fs.lstatSync(target);
      if (!st.isDirectory() || now - st.mtimeMs < STALE_PREVIEW_LIMITS.leftoverMs) continue;
      await removeTree(target, verifyRoot);
    } catch { /* @silent-fallback-ok: retried at the next call */ }
  }
}
