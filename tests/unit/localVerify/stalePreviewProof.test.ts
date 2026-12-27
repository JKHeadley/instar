/**
 * Tier-1 tests for the stale merge preview proof (docs/specs/local-verify-stale-preview-proof.md):
 * the pure decisions (every field on both sides of its boundary) and the Git adapter on REAL Git
 * fixtures reproducing #4656 (squash and merge landings), #4659's two-commit dependent, the
 * conflicting Group 6s example, a criss-cross history, missing objects and shallow histories.
 * The adapter must never write to the verifier's own clone and must leave no scratch behind.
 */

import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  STALE_PREVIEW_LIMITS, computeIndependentMerge, decideIndependentMerge, decideStalePreview, independentMergeBusy,
  type IndependentMergeResult, type PreviewView, type ScratchGitRunner, type StalePreviewFacts,
} from '../../../src/localVerify/stalePreviewProof.js';
import { buildStalePreviewFixture, cleanupStalePreviewFixtures, type StalePreviewGitFixture } from '../../helpers/stalePreviewGitFixture.js';

// The calculation only fetches from the fixture's remote, so each kind of fixture is built once.
// Each case gets its own copy of the agent home, the only place the calculation may write.
const built = new Map<string, StalePreviewGitFixture>();
afterAll(() => cleanupStalePreviewFixtures());

function fixtureFor(opts: NonNullable<Parameters<typeof buildStalePreviewFixture>[0]>): StalePreviewGitFixture {
  const key = JSON.stringify(opts);
  const shared = built.get(key) ?? buildStalePreviewFixture(opts);
  built.set(key, shared);
  const home = path.join(fs.mkdtempSync(path.join(shared.root, 'case-')), 'home');
  fs.cpSync(shared.home, home, { recursive: true });
  return { ...shared, home, verifyRoot: path.join(home, path.relative(shared.home, shared.verifyRoot)) };
}

const h = (c: string) => c.repeat(40);
// The #4656 labels: pre-landing main, parent head, landing, dependent head, tested tree.
const M0 = h('3'); // 370643e4
const P = h('6'); // 60f99126
const L = h('d'); // de7b971c
const C = h('1'); // 195730dc
const T = h('e'); // ea62c407
const PT = h('f'); // f651f1c3

function preview(over: Partial<PreviewView> = {}): PreviewView {
  return { state: 'OPEN', baseRefName: 'main', baseSha: M0, headSha: C, mergeable: 'MERGEABLE', commitSha: h('8'), parents: [M0, C], tree: T, ...over };
}
function facts(over: Partial<StalePreviewFacts> = {}): StalePreviewFacts {
  return {
    enabled: true,
    stack: { pr: 4656, headSha: C, testedTree: T, basePr: 4655, baseHeadSha: P, observedMainSha: M0, baseVerifiedTree: PT },
    liveMain: L, preview: preview(), mainInfo: { parents: [M0], tree: PT }, baseMergedAtMain: true, ...over,
  };
}

describe('decideStalePreview', () => {
  it('admits #4656: the preview names the pinned pre-landing main and is otherwise exact; main is the direct squash landing', () => {
    expect(decideStalePreview(facts())).toEqual({ kind: 'eligible' });
  });

  it('admits a two-parent merge landing only with the pinned base head second', () => {
    expect(decideStalePreview(facts({ mainInfo: { parents: [M0, P], tree: PT } }))).toEqual({ kind: 'eligible' });
    expect(decideStalePreview(facts({ mainInfo: { parents: [M0, h('9')], tree: PT } }))).toEqual({ kind: 'refused', reason: 'landing-second-parent-differs' });
    expect(decideStalePreview(facts({ mainInfo: { parents: [P, M0], tree: PT } }))).toEqual({ kind: 'refused', reason: 'not-direct-landing-on-pinned-main' });
  });

  it('leaves a fresh or missing preview to the ordinary path (unchanged behaviour)', () => {
    expect(decideStalePreview(facts({ preview: preview({ parents: [L, C] }) }))).toEqual({ kind: 'not-applicable', reason: 'preview-fresh' });
    expect(decideStalePreview(facts({ preview: null }))).toEqual({ kind: 'not-applicable', reason: 'preview-unavailable' });
    expect(decideStalePreview(facts({ enabled: false, preview: preview({ parents: [L, C] }) }))).toEqual({ kind: 'not-applicable', reason: 'preview-fresh' });
  });

  it('refuses when the switch is off', () => {
    expect(decideStalePreview(facts({ enabled: false }))).toEqual({ kind: 'refused', reason: 'disabled' });
  });

  it.each([
    ['PR not open', { preview: preview({ state: 'CLOSED' }) }, 'preview-pr-not-open'],
    ['PR not targeting main', { preview: preview({ baseRefName: 'release' }) }, 'preview-base-not-main'],
    ['preview head differs (stale child)', { preview: preview({ headSha: h('2') }) }, 'preview-head-differs'],
    ['not mergeable', { preview: preview({ mergeable: 'UNKNOWN' }) }, 'preview-not-mergeable'],
    ['one parent', { preview: preview({ parents: [M0] }) }, 'preview-parents-invalid'],
    ['three parents', { preview: preview({ parents: [M0, C, h('2')] }) }, 'preview-parents-invalid'],
    ['second parent differs', { preview: preview({ parents: [M0, h('2')] }) }, 'preview-second-parent-differs'],
    ['preview tree differs from the tested tree', { preview: preview({ tree: h('a') }) }, 'preview-tree-differs'],
    ['stale first parent is not the pinned main', { preview: preview({ parents: [h('4'), C] }) }, 'stale-parent-not-pinned-main'],
    ['main unreadable', { mainInfo: null }, 'main-unreadable'],
    ['main tree is not the base verified tree (unrelated landing)', { mainInfo: { parents: [M0], tree: h('a') } }, 'main-tree-differs'],
    ['an intervening commit (main first parent is not the pinned main)', { mainInfo: { parents: [h('4')], tree: PT } }, 'not-direct-landing-on-pinned-main'],
    ['an octopus landing', { mainInfo: { parents: [M0, P, h('4')], tree: PT } }, 'landing-shape-unsupported'],
    ['a root commit at main', { mainInfo: { parents: [], tree: PT } }, 'landing-shape-unsupported'],
    ['the parent PR landing is not confirmed (unrelated same-tree commit)', { baseMergedAtMain: false }, 'base-landing-not-confirmed'],
    ['main did not move', { liveMain: M0, preview: preview({ parents: [h('4'), C] }) }, 'main-not-moved'],
  ] as const)('refuses one-field mismatch: %s', (_name, over, reason) => {
    expect(decideStalePreview(facts(over as Partial<StalePreviewFacts>))).toEqual({ kind: 'refused', reason });
  });

  it('refuses invalid stack evidence', () => {
    expect(decideStalePreview(facts({ stack: { ...facts().stack, baseHeadSha: 'nope' } }))).toEqual({ kind: 'refused', reason: 'stack-evidence-invalid' });
    expect(decideStalePreview(facts({ stack: { ...facts().stack, basePr: 4656 } }))).toEqual({ kind: 'refused', reason: 'stack-evidence-invalid' });
  });
});

describe('decideIndependentMerge', () => {
  const ok = (over: Partial<Extract<IndependentMergeResult, { ok: true }>> = {}): IndependentMergeResult =>
    ({ ok: true, tree: T, mergeBase: M0, mainParents: [M0], childHasBaseHead: true, usedAlternates: true, ms: 5, ...over });
  const x = { liveMainParents: [M0], testedTree: T, previewTree: T };
  it('proves only when the computed tree equals BOTH the tested tree and the preview tree', () => {
    expect(decideIndependentMerge(ok(), x)).toEqual({ kind: 'proven' });
    expect(decideIndependentMerge(ok({ tree: h('a') }), x)).toEqual({ kind: 'differs', reason: 'independent-tree-differs-tested' });
    expect(decideIndependentMerge(ok(), { ...x, previewTree: h('a') })).toEqual({ kind: 'differs', reason: 'independent-tree-differs-preview' });
  });
  it('a conflict is a definite different answer; any other refusal gives no proof', () => {
    expect(decideIndependentMerge({ ok: false, reason: 'conflict', ms: 1 }, x)).toEqual({ kind: 'differs', reason: 'independent-merge-conflict' });
    for (const reason of ['timeout', 'objects-unavailable', 'shallow-history', 'merge-base-ambiguous', 'fetch-failed', 'busy', 'merge-output-unsupported'] as const) {
      expect(decideIndependentMerge({ ok: false, reason, ms: 1 }, x)).toEqual({ kind: 'unavailable', reason: `git-${reason}` });
    }
  });
  it('refuses when Git sees different main parents than GitHub, or the dependent lacks the pinned base head', () => {
    expect(decideIndependentMerge(ok({ mainParents: [h('4')] }), x)).toEqual({ kind: 'unavailable', reason: 'git-main-parents-differ' });
    expect(decideIndependentMerge(ok({ childHasBaseHead: false }), x)).toEqual({ kind: 'differs', reason: 'child-lacks-pinned-base-head' });
  });
});

describe('computeIndependentMerge on real Git', () => {
  const scratchLeft = (verifyRoot: string) => {
    const d = path.join(verifyRoot, 'stale-preview');
    return fs.existsSync(d) ? fs.readdirSync(d) : [];
  };

  it('#4656 squash landing: live main first, dependent second, Git\'s own merge base, yields the tested tree; nothing written to the verifier clone', async () => {
    const f = fixtureFor({ sourceClone: 'main-only' });
    const source = path.join(f.verifyRoot, 'repo.git');
    const before = f.snapshot(source);
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: true, tree: f.trees.C, mergeBase: f.ids.M0, mainParents: [f.ids.M0], childHasBaseHead: true, usedAlternates: true });
    expect(f.snapshot(source)).toEqual(before); // read-only input: no refs or objects added
    expect(scratchLeft(f.verifyRoot)).toEqual([]); // scratch removed
    expect(independentMergeBusy()).toBe(false);
  });

  it('#4656 with a merge landing: the merge base is the parent head itself and the tree is the same', async () => {
    const f = fixtureFor({ sourceClone: 'main-only' });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.Lm, headSha: f.ids.C, ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: true, tree: f.trees.C, mergeBase: f.ids.P, mainParents: [f.ids.M0, f.ids.P], childHasBaseHead: true });
  });

  it('#4659 shape: a dependent two commits above the parent head merges clean to its own tree', async () => {
    const f = fixtureFor({ sourceClone: 'main-only' });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C2, ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: true, tree: f.trees.C2, childHasBaseHead: true });
  });

  it('Group 6s: the real merge base is the pre-landing main and the squash landing conflicts (never a simulated base)', async () => {
    const f = fixtureFor({ sourceClone: 'main-only' });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C6, ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: false, reason: 'conflict' });
    expect(decideIndependentMerge(r, { liveMainParents: [f.ids.M0], testedTree: f.trees.C, previewTree: f.trees.C }).kind).toBe('differs');
    expect(scratchLeft(f.verifyRoot)).toEqual([]);
  });

  it('a dependent that does not contain the pinned base head is reported (stale child)', async () => {
    const f = fixtureFor({ sourceClone: 'main-only' });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.C6 });
    expect(r).toMatchObject({ ok: true, childHasBaseHead: false });
  });

  it('a criss-cross history has two merge bases: ambiguous, no proof', async () => {
    const f = fixtureFor({ sourceClone: 'none' });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.X1, headSha: f.ids.Y1, ancestorSha: f.ids.A });
    expect(r).toMatchObject({ ok: false, reason: 'merge-base-ambiguous' });
  });

  it('peer objects missing everywhere: the fetch fails and gives no proof', async () => {
    const f = fixtureFor({ sourceClone: 'main-only' });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: h('5'), ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: false, reason: 'fetch-failed' });
    expect(scratchLeft(f.verifyRoot)).toEqual([]);
  });

  it('a complete verifier clone that already holds both commits needs no fetch (and is still never written)', async () => {
    const f = fixtureFor({ sourceClone: 'full' });
    const source = path.join(f.verifyRoot, 'repo.git');
    const before = f.snapshot(source);
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: 'https://github.com/JKHeadley/instar.git', mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: true, tree: f.trees.C, usedAlternates: true, fetched: false });
    expect(f.snapshot(source)).toEqual(before);
  });

  it('no verifier clone at all: every object comes from the fetch', async () => {
    const f = fixtureFor({ sourceClone: 'none' });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: true, tree: f.trees.C, usedAlternates: false });
  });

  it('a shallow verifier clone is never used as input', async () => {
    const f = fixtureFor({ sourceClone: 'shallow' });
    expect(fs.existsSync(path.join(f.verifyRoot, 'repo.git', 'shallow'))).toBe(true);
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P });
    expect(r).toMatchObject({ ok: true, tree: f.trees.C, usedAlternates: false });
  });

  it('a shallow source of objects (incomplete history) gives no proof', async () => {
    const f = fixtureFor({ sourceClone: 'none', shallowRemote: true });
    const r = await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P });
    expect(r.ok).toBe(false);
    expect(['shallow-history', 'fetch-failed', 'objects-unavailable', 'merge-base-unavailable']).toContain((r as { reason: string }).reason);
  });

  it('refuses invalid input and a verify root of the wrong shape without running Git', async () => {
    const f = fixtureFor({ sourceClone: 'none' });
    const calls: string[][] = [];
    const git: ScratchGitRunner = async (args) => { calls.push(args); return { status: 0, stdout: '', stderr: '', timedOut: false }; };
    expect(await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: 'x', headSha: f.ids.C, ancestorSha: f.ids.P }, { git }))
      .toMatchObject({ ok: false, reason: 'invalid-input' });
    expect(await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: 'ssh://evil/x', mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P }, { git }))
      .toMatchObject({ ok: false, reason: 'invalid-input' });
    expect(await computeIndependentMerge({ verifyRoot: f.home, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P }, { git }))
      .toMatchObject({ ok: false, reason: 'verify-root-invalid' });
    expect(calls).toEqual([]);
  });

  it('is single-flight: a second call while one runs is refused busy', async () => {
    const f = fixtureFor({ sourceClone: 'none' });
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const git: ScratchGitRunner = async (args) => { if (args[0] === 'init') await gate; return { status: 1, stdout: '', stderr: 'stop', timedOut: false }; };
    const first = computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P }, { git });
    expect(await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P }, { git }))
      .toMatchObject({ ok: false, reason: 'busy' });
    release();
    expect(await first).toMatchObject({ ok: false, reason: 'scratch-failed' });
    expect(independentMergeBusy()).toBe(false);
  });

  it('a step that times out gives no proof, and the whole calculation is bounded', async () => {
    const f = fixtureFor({ sourceClone: 'none' });
    const budgets: number[] = [];
    const git: ScratchGitRunner = async (args, o) => {
      budgets.push(o.timeoutMs);
      if (args[0] === 'init') { fs.mkdirSync(o.gitDir, { recursive: true }); return { status: 0, stdout: '', stderr: '', timedOut: false }; }
      return { status: null, stdout: '', stderr: '', timedOut: true };
    };
    expect(await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P }, { git }))
      .toMatchObject({ ok: false, reason: 'timeout' });
    expect(Math.max(...budgets)).toBeLessThanOrEqual(STALE_PREVIEW_LIMITS.fetchMs);
    expect(fs.readdirSync(path.join(f.verifyRoot, 'stale-preview'))).toEqual([]);
  });

  it('an unexpected merge-tree output (an unsupported Git) gives no proof', async () => {
    const f = fixtureFor({ sourceClone: 'none' });
    const git: ScratchGitRunner = async (args, o) => {
      if (args[0] === 'init') { fs.mkdirSync(o.gitDir, { recursive: true }); return { status: 0, stdout: '', stderr: '', timedOut: false }; }
      if (args[0] === 'rev-parse') return { status: 0, stdout: 'false\n', stderr: '', timedOut: false };
      if (args[0] === 'cat-file') return { status: 0, stdout: `tree ${h('7')}\nparent ${f.ids.M0}\n\nmsg\n`, stderr: '', timedOut: false };
      if (args[0] === 'merge-base') return { status: 0, stdout: `${args[2] === f.ids.P ? f.ids.P : f.ids.M0}\n`, stderr: '', timedOut: false };
      if (args[0] === 'merge-tree') return { status: 0, stdout: 'usage: git merge-tree\n', stderr: '', timedOut: false };
      return { status: 0, stdout: '', stderr: '', timedOut: false };
    };
    expect(await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P }, { git }))
      .toMatchObject({ ok: false, reason: 'merge-output-unsupported' });
  });

  it('removes its own crash leftovers older than the bound, and nothing else in its folder', async () => {
    const f = fixtureFor({ sourceClone: 'none' });
    const dir = path.join(f.verifyRoot, 'stale-preview');
    fs.mkdirSync(path.join(dir, 'sp-0123456789abcdef.git'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'not-ours'), { recursive: true });
    const old = (Date.now() - STALE_PREVIEW_LIMITS.leftoverMs - 60_000) / 1000;
    fs.utimesSync(path.join(dir, 'sp-0123456789abcdef.git'), old, old);
    await computeIndependentMerge({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, mainSha: f.ids.L, headSha: f.ids.C, ancestorSha: f.ids.P });
    expect(fs.readdirSync(dir).sort()).toEqual(['not-ours']);
  });
});
