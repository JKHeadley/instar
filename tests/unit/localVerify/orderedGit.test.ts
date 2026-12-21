import { SafeFsExecutor } from '../../../src/core/SafeFsExecutor.js';
import { SafeGitExecutor } from '../../../src/core/SafeGitExecutor.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, it, onTestFinished } from 'vitest';
import { predictTrainMerge, TRAIN_COMMIT_ENV, type TrainGit } from '../../../src/localVerify/trainGit.js';
import { planTrainPrefix, recomputeTrainPlan } from '../../../src/localVerify/trainPrefix.js';
import { validOrdered, validPair } from '../../../src/localVerify/trainDispatch.js';
import { rollingProof } from '../../../src/localVerify/orderedRolling.js';

// Independent object stores, no network, shared refs or local alternates.
// Each fixture owns exactly one randomly allocated temporary directory.
function store() {
  const cwd = mkdtempSync(join(tmpdir(), 'ordered-git-'));
  onTestFinished(() => {
    SafeFsExecutor.safeRmSync(cwd, { recursive: true, force: true, operation: 'orderedGit.test.ts' });
  });
  const git = (args: string[], input = '') => SafeGitExecutor.execSync(args, {
    cwd, input, operation: 'ordered-git-fixture', timeout: 5000,
    env: { PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_TERMINAL_PROMPT: '0', ...TRAIN_COMMIT_ENV },
  }).trim();
  git(['init', '--template=', '--quiet']);
  const tree = (file: string, text: string) => {
    writeFileSync(join(cwd, file), text);
    git(['add', '--', file]);
    const id = git(['write-tree']);
    git(['rm', '--cached', '--', file]);
    return id;
  };
  const mainSha = git(['commit-tree', git(['write-tree']), '-m', 'main']);
  const change = (name: string, text: string) => git(['commit-tree', tree(name, text), '-p', mainSha, '-m', name]);
  const cars = ['a','b','c','d'].map((name, i) => ({ pr: i + 1, headSha: change(name, name) }));
  const step: TrainGit = async (args, opts) => {
    try {
      return { status: 0, stdout: opts.write ? git([...args]) + '\n' : SafeGitExecutor.readSync(args, { cwd, operation: opts.operation, timeout: 5000 }), stderr: '', timedOut: false };
    } catch (error) {
      const failed = error as { status?: number; stdout?: string; stderr?: string };
      if (failed.status !== 1) throw error;
      return { status: 1, stdout: failed.stdout ?? '', stderr: failed.stderr ?? '', timedOut: false };
    }
  };
  const deps = { isCurrent: () => true, mergeTree: (base: string, head: string) => predictTrainMerge(base, head, step) };
  const snapshot = { mainSha, cars, leaseEpoch: 2, leaseHolder: 'coordinator', verifierVersion: 'v', policyHash: 'a'.repeat(64) };
  return { git, snapshot, change, deps };
}

it('independently rebuilds four heads and accepts only exact first-parent landings in order', async () => {
  const a = store(), b = store();
  const plan = (await planTrainPrefix(a.snapshot, a.deps))!;
  expect(plan).toBeTruthy();
  const [first,,,last] = plan.cars;
  const pins = [first.pr, first.headSha, last.pr, last.headSha, plan.mainSha] as const;
  expect(validPair(plan, ...pins)).toBe(false);
  expect(validOrdered(plan, ...pins)).toBe(true);
  expect(await recomputeTrainPlan(b.snapshot, plan, b.deps)).toEqual(plan);
  const altered = JSON.parse(JSON.stringify(plan));
  altered.cars[1].headSha = last.headSha;
  expect(validOrdered(altered, ...pins)).toBe(false);
  expect(await recomputeTrainPlan(b.snapshot, altered, b.deps)).toBeNull();
  let main = plan.mainSha;
  const evidence = new Map<string, { pr: number; head: string; parentSha: string; tree: string }>();
  const read = async (pr: number, head: string, id: string) => {
    const found = evidence.get(id);
    return found?.pr === pr && found.head === head ? found : null;
  };
  for (const car of plan.cars.slice(0, -1)) {
    expect(await rollingProof(plan, main, read)).toBe(false);
    const tree = a.git(['merge-tree', '--write-tree', main, car.headSha]);
    const landed = a.git(['commit-tree', tree, '-p', main, '-p', car.headSha, '-m', 'actual landing']);
    evidence.set(landed, { pr: car.pr, head: car.headSha, parentSha: main, tree });
    main = landed;
  }
  expect(await rollingProof(plan, main, read)).toBe(true);
  expect(a.git(['merge-tree', '--write-tree', main, last.headSha])).toBe(plan.prefix.at(-1)!.tree);
  const unrelated = a.git(['commit-tree', evidence.get(main)!.tree, '-p', main, '-m', 'unrelated']);
  expect(await rollingProof(plan, unrelated, read)).toBe(false);
  const tip = evidence.get(main)!;
  for (const delta of [{ tree: plan.prefix[0].tree }, { head: first.headSha }, { parentSha: plan.mainSha }]) {
    evidence.set(main, { ...tip, ...delta });
    expect(await rollingProof(plan, main, read)).toBe(false);
  }
  const conflict = { ...a.snapshot, cars: [first, { pr: 5, headSha: a.change('a', 'conflicting') }] };
  expect(await planTrainPrefix(conflict, a.deps)).toBeNull();
}, 20000);
