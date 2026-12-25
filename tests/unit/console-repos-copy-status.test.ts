/**
 * Repositories page: a configured remote is no proof of a copy. The line of a repository and the headline
 * say what the registry checked (remote set or not, work not pushed), never that a copy exists or does not.
 */
import { describe, it, expect } from 'vitest';
import { buildReposPage } from '../../dashboard/console/repos-model.js';

const REMOTE = [{ name: 'origin', host: 'example.com', ownerAccount: 'team', offMachine: true }];
const repo = (over: Record<string, unknown> = {}) => ({
  displayPath: '~/demo/app', state: 'ok', remotes: REMOTE, hasOffMachineRemote: true, pastGrace: false,
  singleCopy: { commits: 0, branches: 0, oldestAt: null, branchNames: [] }, uncommitted: { files: 0, complete: true }, ...over,
});
const pageOf = (r: Record<string, unknown>) => buildReposPage({ ok: true, status: 200, data: {
  scope: 'pool', defects: [], scan: { state: 'complete' }, machines: [{ machineId: 'm1', machineName: 'Machine A', source: 'self', repos: [r] }],
} });
const lineOf = (r: Record<string, unknown>) => pageOf(r).machines![0].repos[0].line;

describe('what a repository line claims', () => {
  it('a remote with one unpushed commit: names the remote and the unpushed work, claims no copy', () => {
    expect(lineOf(repo({ singleCopy: { commits: 1, branches: 1 } }))).toBe('Remote: example.com/team · 1 branch not pushed.');
    expect(lineOf(repo({ singleCopy: { commits: 1, branches: 0 } }))).toBe('Remote: example.com/team · 1 commit not pushed.');
  });

  it('a remote and nothing unpushed: says what was seen, not that the work is copied', () => {
    expect(lineOf(repo())).toBe('Remote: example.com/team · nothing unpushed seen.');
  });

  it('no remote off the machine: says so, and does not claim that no copy exists', () => {
    const local = { remotes: [{ name: 'disk', host: null, offMachine: false }], hasOffMachineRemote: false };
    expect(lineOf(repo({ ...local, singleCopy: { commits: 3, branches: 2 } }))).toBe('No off-machine remote · 2 branches not pushed.');
    expect(lineOf(repo({ ...local, remotes: [] }))).toBe('No off-machine remote.');
  });

  it('unpushed work that was not read is "not checked", never "nothing"', () => {
    expect(lineOf(repo({ singleCopy: undefined }))).toBe('Remote: example.com/team · unpushed work not checked.');
  });

  it('a repository that could not be read claims nothing, even with a remote', () => {
    expect(lineOf(repo({ state: 'unknown' }))).toBe('Could not read it.');
  });
});

it('the headline without defects does not promise a copy, also above a repository with no remote', () => {
  expect(pageOf(repo({ remotes: [], hasOffMachineRemote: false })).headline).toBe('No overdue unpushed work found');
});
