import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { artifactSha256 } from '../../../scripts/lib/instar-dev-trace.mjs';
import { runVerify, type VerifyRunInput } from '../../../src/localVerify/orchestrator.js';
import * as trainParser from '../../../src/localVerify/trainParser.js';
import { realSeams } from '../../../src/localVerify/orchestratorSeams.js';
import { computeTrainPlan } from '../../../src/localVerify/trainScratch.js';
import { buildStalePreviewFixture, cleanupStalePreviewFixtures } from '../../helpers/stalePreviewGitFixture.js';

afterEach(() => cleanupStalePreviewFixtures());

const trace = '.instar/instar-dev-traces/2026-10-22-fix-abc.json';
const artifactPath = 'upgrades/side-effects/fix.md';
const artifact = '# Side-effects review\n\n' + 'A real review of what this change touches and why it is safe. '.repeat(6)
  + '\n\n## Second-pass review (if required)\n\n**Reviewer:** codey\n**Independent read of the artifact: concur**\n';

async function setup(review = false, changeTest = false) {
  const f = buildStalePreviewFixture({ sourceClone: 'none' });
  // Independent heads. A changes a.txt. B branches directly from main and changes b.txt.
  f.git(['checkout', '-q', '-b', 'independent', f.ids.M0]);
  fs.writeFileSync(path.join(f.remote, 'b.txt'), 'child\n');
  if (changeTest) {
    fs.mkdirSync(path.join(f.remote, 'tests/unit'), { recursive: true });
    fs.writeFileSync(path.join(f.remote, 'tests/unit/added.test.ts'), "it('added', () => {});");
  }
  if (review) {
    for (const file of [trace, artifactPath]) fs.mkdirSync(path.dirname(path.join(f.remote, file)), { recursive: true });
    fs.writeFileSync(path.join(f.remote, artifactPath), artifact);
    fs.writeFileSync(path.join(f.remote, trace), JSON.stringify({
      phase: 'complete', artifactPath, coveredFiles: ['a.txt', 'b.txt'], secondPass: 'true',
      reviewerConcurred: true, artifactSha256: artifactSha256(artifact),
    }));
  }
  f.git(['add', '-A']);
  f.git(['commit', '-q', '-m', 'Independent child']);
  const headSha = f.git(['rev-parse', 'HEAD']);
  const snapshot = {
    mainSha: f.ids.M0, leaseEpoch: 8, leaseHolder: 'studio',
    policyHash: 'b'.repeat(64), verifierVersion: 'vh3:' + 'a'.repeat(32),
    cars: [{ pr: 41, headSha: f.ids.P }, { pr: 42, headSha }],
  };
  const train = await computeTrainPlan({ verifyRoot: f.verifyRoot, remoteUrl: f.remote, snapshot });
  if (!train) throw new Error('fixture did not plan');
  const input: VerifyRunInput = {
    train, repo: 'owner/repo', pr: 42, headSha, baseSha: f.ids.P, stackReviewBaseSha: f.ids.M0,
    baseRefName: 'main', agentHome: f.home, remoteUrl: f.remote, nodeVersion: process.version,
    policyHash: snapshot.policyHash, verifierVersion: snapshot.verifierVersion, machineId: 'worker',
    attempt: { id: 'a'.repeat(32), coordinatorMachineId: 'studio', leaseEpoch: 8 },
    protectedList: [], baseEnv: {},
  };
  const seams = realSeams(() => {}, f.verifyRoot);
  delete seams.reapLeftovers;
  delete seams.sampleHost;
  // Stop at the install boundary without starting npm or any suite.
  const exec = vi.fn(async () => ({
    status: 1, signal: null, stdout: '', stderr: 'fixture stop', deadlineKilled: false, pid: null,
  }));
  const git = vi.fn(seams.git);
  const run = () => runVerify(input, { ...seams, git, exec });
  return { f, train, input, git, exec, run };
}

describe('predicted child worker', () => {
  it('rebuilds both commits, measures actual main and checks out the entire predicted union', async () => {
    const { f, train, input, git, run } = await setup();
    const result = await run();
    expect(result).toMatchObject({ kind: 'record', record: {
      outcome: 'error', errorStep: 'npm-ci', headSha: input.headSha, baseSha: f.ids.P,
      mergeTree: train.prefix[1].tree,
    } });
    const args = git.mock.calls.map(([a]) => a);
    expect(args.filter(a => a[0] === 'fetch').map(a => a.slice(-3))).toEqual([[f.ids.M0, f.ids.P, input.headSha]]);
    expect(args.filter(a => a[0] === 'merge-tree').map(a => a.slice(-2)))
      .toEqual([[f.ids.M0, f.ids.P], [train.prefix[0].commit, input.headSha]]);
    expect(args.filter(a => a[0] === 'worktree' && a[1] === 'add').map(a => a.at(-1)))
      .toEqual([f.ids.M0, f.ids.M0, train.prefix[1].commit]); // main in the run's folder; the install fails, so main in its own
    if (result.kind !== 'record' || !result.keptWorktree) throw new Error('expected diagnostic checkout');
    expect(fs.readFileSync(path.join(result.keptWorktree, 'a.txt'), 'utf8')).toBe('y\n');
    expect(fs.readFileSync(path.join(result.keptWorktree, 'b.txt'), 'utf8')).toBe('child\n');
  });

  it.each([0, 1])('refuses a mismatched tree at step %i before running anything', async index => {
    const { train, input, run, exec } = await setup();
    input.train = { ...train, prefix: train.prefix.map((s, i) => i === index ? { ...s, tree: 'e'.repeat(40) } : s) };
    expect(await run()).toMatchObject({ record: { errorStep: 'train-recompute', mergeTree: '' } });
    expect(exec).not.toHaveBeenCalled();
  });

  it('classifies an added test before the first install using the verifier parser', async () => {
    const { run, exec } = await setup(false, true);
    const load = vi.spyOn(trainParser, 'loadTrainParser');
    try {
      expect(await run()).toMatchObject({ record: { errorStep: 'npm-ci', skipsAdded: false, testsRemoved: false } });
      expect(load).toHaveBeenCalledOnce();
      expect(load.mock.invocationCallOrder[0]).toBeLessThan(exec.mock.invocationCallOrder[0]);
    } finally {
      load.mockRestore();
    }
  });

  it('requires ordinary verification before any install if the trusted parser is unavailable', async () => {
    const { run, exec } = await setup(false, true);
    const load = vi.spyOn(trainParser, 'loadTrainParser').mockImplementation(() => { throw new Error('missing parser'); });
    try {
      expect(await run()).toMatchObject({ record: { errorStep: 'train-review' } });
      expect(exec).not.toHaveBeenCalled();
    } finally {
      load.mockRestore();
    }
  });

  it('rejects detached main, child, policy, verifier or coordinator identity before fetch', async () => {
    const { input, run, exec, git } = await setup();
    const initial = { ...input };
    for (const mismatch of [
      { stackReviewBaseSha: 'a'.repeat(40) }, { pr: 39 }, { policyHash: 'c'.repeat(64) },
      { verifierVersion: 'other' }, { attempt: { ...input.attempt!, leaseEpoch: 9 } },
      { attempt: { ...input.attempt!, coordinatorMachineId: 'different' } },
    ]) {
      Object.assign(input, initial, mismatch);
      expect(await run()).toMatchObject({ record: { errorStep: 'train-input' } });
    }
    expect(git.mock.calls.some(([a]) => a[0] === 'fetch')).toBe(false);
    expect(exec).not.toHaveBeenCalled();
  });

  it('does not let a child review grant credit for a protected parent edit', async () => {
    const { input, run, exec } = await setup(true);
    input.protectedList = ['a.txt'];
    expect(await run()).toMatchObject({ record: { protectedPath: true, errorStep: 'train-review' } });
    expect(exec).not.toHaveBeenCalled();
  });

  it('retains the review when the child alone supplied the flagged content and evidence', async () => {
    const { input, run } = await setup(true);
    input.protectedList = ['b.txt'];
    expect(await run()).toMatchObject({ record: {
      protectedPath: true, independentReview: { trace, concurred: true }, errorStep: 'npm-ci',
    } });
  });
});
