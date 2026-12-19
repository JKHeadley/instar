import { describe, expect, it, vi } from 'vitest';
import { predictTrainMerge, TRAIN_COMMIT_ENV, type TrainGit } from '../../../src/localVerify/trainGit.js';
import type { GitStepResult } from '../../../src/localVerify/stalePreviewProof.js';

const sha = (digit: string) => digit.repeat(40);
const base = sha('1'), head = sha('2'), tree = sha('3'), commit = sha('4');
const ident = 'local-verify <noreply@local> 946684800 +0000';
const raw = `tree ${tree}\nparent ${base}\nparent ${head}\nauthor ${ident}\ncommitter ${ident}\n\nlocal-verify train prefix v1\n`;

function runner(over: Record<string, Partial<GitStepResult>> = {}) {
  const replies: Record<string, string> = {
    'rev-parse --is-shallow-repository': 'false\n',
    [`rev-parse --verify ${base}^{commit}`]: base + '\n',
    [`rev-parse --verify ${head}^{commit}`]: head + '\n',
    [`merge-base --all ${base} ${head}`]: sha('5') + '\n',
    [`merge-tree --write-tree ${base} ${head}`]: tree + '\n',
    [`commit-tree ${tree} -p ${base} -p ${head} -m local-verify train prefix v1`]: commit + '\n',
    [`cat-file commit ${commit}`]: raw,
  };
  const git: TrainGit = async args => {
    const stdout = replies[args.join(' ')];
    if (stdout === undefined) throw new Error('Unexpected Git step');
    return { status: 0, stdout, stderr: '', timedOut: false, ...over[args[0]] };
  };
  return vi.fn(git);
}

describe('predictTrainMerge', () => {
  it('requests fixed metadata only on commit-tree, pins parent order and writes no refs', async () => {
    const git = runner();
    expect(await predictTrainMerge(base, head, git)).toEqual({ tree, commit });
    expect(git.mock.calls.filter(([, opts]) => opts.write).map(([args]) => args[0])).toEqual(['merge-tree', 'commit-tree']);
    expect(git.mock.calls.filter(([, opts]) => opts.trainCommit).map(([args]) => args[0])).toEqual(['commit-tree']);
    expect(TRAIN_COMMIT_ENV.GIT_AUTHOR_DATE).toBe(TRAIN_COMMIT_ENV.GIT_COMMITTER_DATE);
  });

  it('refuses unsafe or identical inputs before calling Git', async () => {
    const git = runner();
    for (const id of [base, sha('0'), 'main', '--all', head + ' ']) {
      expect(await predictTrainMerge(base, id, git)).toBeNull();
    }
    expect(git).not.toHaveBeenCalled();
  });

  it('refuses malformed or incomplete answers even if Git printed a usable-looking tree', async () => {
    const cases: Record<string, Partial<GitStepResult>>[] = [
      { 'rev-parse': { stdout: 'true\n' } },
      { 'merge-base': { stdout: head + '\n' } },
      { 'merge-base': { stdout: base + '\n' + head + '\n' } },
      { 'merge-tree': { status: 1 } },
      { 'merge-tree': { stdout: tree + '\nother\n' } },
      { 'merge-tree': { timedOut: true } },
      { 'merge-tree': { overflow: true } },
      { 'commit-tree': { status: null } },
      { 'commit-tree': { stdout: head } },
      { 'cat-file': { stdout: raw.replace(base, head) } },
      { 'cat-file': { stdout: raw.replace('946684800', '946684801') } },
      { 'cat-file': { stdout: raw + '\n' } },
    ];
    for (const bad of cases) expect(await predictTrainMerge(base, head, runner(bad))).toBeNull();
    expect(await predictTrainMerge(base, head, async () => { throw new Error('unavailable'); })).toBeNull();
  });
});
