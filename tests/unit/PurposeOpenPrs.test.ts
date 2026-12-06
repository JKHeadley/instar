/**
 * S11 amendment ask 1: open pull requests as direction evidence (docs/specs/project-momentum-s11-purpose-review.md,
 * "Amendment after PR review"), on a real temporary git repository read through the pass's own git runner.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SafeGitExecutor } from '../../src/core/SafeGitExecutor.js';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';
import { parseOpenPrList, readOpenPrList, openPrsTiedTo, readOpenPrCommits, openPrEvidence, OpenPrCommitCache, OPEN_PR_MAX_COMMITS } from '../../src/core/PurposeOpenPrs.js';
import type { GitRunner } from '../../src/core/PurposeWorktreeReader.js';
import { gatherEvidence, type EvidenceSources } from '../../src/core/PurposeEvidence.js';
import { purposeWorktreeGit } from '../../src/server/purposeReviewServiceRuntime.js';
import type { ReadingView, PrLink } from '../../src/core/PurposePrCredit.js';

const KEY = 'telegram:141868';
const OTHER = 'telegram:150026';
let root = '';
let repo = '';
const READ_VERBS = new Set(['rev-parse', 'log', 'show', 'status', 'diff', 'cat-file', 'ls-files', 'merge-base']);
const sh = (cwd: string, ...args: string[]) => String((READ_VERBS.has(args[0]) ? SafeGitExecutor.readSync(args, { cwd, encoding: 'utf8', operation: 'tests/unit/PurposeOpenPrs.test.ts:fixture' }) : SafeGitExecutor.execSync(args, { cwd, encoding: 'utf8', operation: 'tests/unit/PurposeOpenPrs.test.ts:fixture' })) ?? '').trim();
const commit = (msg: string) => { fs.appendFileSync(path.join(repo, 'a.txt'), `${msg}\n`); sh(repo, 'add', '.'); sh(repo, 'commit', '-q', '-m', msg); return sh(repo, 'rev-parse', 'HEAD'); };
const reading = (key: string | null, commits: Array<{ id: string; pushed: boolean }>, machineId = 'm1', readAt = 10): ReadingView => ({ machineId, readAt, entries: [{ conversationKey: key, commits }] });

let c1 = ''; let c2 = '';
beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'purpose-openpr-'));
  repo = path.join(root, 'work');
  fs.mkdirSync(repo);
  sh(repo, 'init', '-q', '-b', 'main');
  sh(repo, 'config', 'user.name', 't');
  sh(repo, 'config', 'user.email', 't@x');
  commit('base');
  sh(repo, 'checkout', '-q', '-b', 'feature');
  c1 = commit('one');
  c2 = commit('two');
});
afterAll(() => { SafeFsExecutor.safeRmSync(root, { recursive: true, force: true, operation: 'tests/unit/PurposeOpenPrs.test.ts:cleanup' }); });

describe('S11 amendment ask 1: open pull requests', () => {
  it('parses the forge list strictly; anything else is a failed read (null), never "no open pull requests"', () => {
    expect(parseOpenPrList('[{"number":7,"headRefOid":"abcdef1"}]')).toEqual([{ pr: 7, headSha: 'abcdef1' }]);
    expect(parseOpenPrList('[]')).toEqual([]);
    expect(parseOpenPrList('not json')).toBeNull();
    expect(parseOpenPrList('{"number":7}')).toBeNull();
    expect(parseOpenPrList('[{"number":7}]')).toBeNull();
  });

  it('ties a pull request only through a link or a bound unpushed reading; a reading tie between two projects ties neither', () => {
    const prs = [{ pr: 1, headSha: 'aaaaaaa' }, { pr: 2, headSha: 'bbbbbbb' }, { pr: 3, headSha: 'ccccccc' }];
    const links: PrLink[] = [{ pr: 3, headSha: 'ccccccc', conversationKey: KEY, linkedAt: 1, machineId: 'm1' }];
    const readings = [reading(KEY, [{ id: 'aaaaaaa', pushed: false }]), reading(KEY, [{ id: 'bbbbbbb', pushed: false }]), reading(OTHER, [{ id: 'bbbbbbb', pushed: false }]), reading(null, [{ id: 'ccccccc', pushed: false }])];
    expect(openPrsTiedTo(KEY, prs, links, readings).map((p) => p.pr)).toEqual([1, 3]);
    // A pushed sighting never ties anything.
    expect(openPrsTiedTo(KEY, [{ pr: 9, headSha: 'ddddddd' }], [], [reading(KEY, [{ id: 'ddddddd', pushed: true }])])).toEqual([]);
    // A reading that saw an earlier commit unpushed still ties the pull request after the head moved on.
    expect(openPrsTiedTo(KEY, [{ pr: 4, headSha: 'eeeeeee' }], [], [reading(KEY, [{ id: 'fffffff', pushed: false }])], () => ['fffffff']).map((p) => p.pr)).toEqual([4]);
  });

  it('reads the commits since the merge-base with patch ids through the pass\'s own git runner', async () => {
    const r = await readOpenPrCommits(purposeWorktreeGit, repo, { pr: 5, headSha: c2 });
    expect(r?.commits.map((c) => c.id)).toEqual([c1, c2]);
    expect(r?.commits.every((c) => /^[0-9a-f]{40}$/.test(String(c.patchId)))).toBe(true);
  });

  it('a head this checkout does not hold reads as no checkout (null patch ids), which the evidence reader makes couldn\'t-check', async () => {
    const r = await readOpenPrCommits(purposeWorktreeGit, repo, { pr: 6, headSha: '1234567890abcdef1234567890abcdef12345678' });
    expect(r?.commits).toEqual([{ id: '1234567890abcdef1234567890abcdef12345678', patchId: null }]);
    const src: EvidenceSources = { mergedPrs: () => [], openPrs: () => [r!], outgoing: () => [], sessionMessages: () => [], checks: () => [], lifecycle: () => 'active', machines: () => [] };
    expect(gatherEvidence([], src, KEY, { start: 0, end: 10 }, 20).couldntCheck).toMatch(/no checkout/);
  });

  it('a failed forge list, or a tied pull request that cannot be read, is null (couldn\'t check), never empty', async () => {
    const cache = new OpenPrCommitCache();
    expect(await openPrEvidence({ conversationKey: KEY, list: null, links: [], readings: [], cache, read: async () => null })).toBeNull();
    const tied = [{ pr: 8, headSha: c2 }];
    const readings = [reading(KEY, [{ id: c2, pushed: false }])];
    expect(await openPrEvidence({ conversationKey: KEY, list: { prs: tied, truncated: false }, links: [], readings, cache, read: async () => null })).toBeNull();
    const ok = await openPrEvidence({ conversationKey: KEY, list: { prs: tied, truncated: false }, links: [], readings, cache, read: (p) => readOpenPrCommits(purposeWorktreeGit, repo, p) });
    expect(ok?.[0].commits).toHaveLength(2);
    // Cached by pull request and head: the second read never calls git again.
    let calls = 0;
    await openPrEvidence({ conversationKey: KEY, list: { prs: tied, truncated: false }, links: [], readings, cache, read: async () => { calls++; return null; } });
    expect(calls).toBe(0);
  });

  it('new open-PR commits become in-progress items; the same commits a slot later are context only', async () => {
    const r = (await readOpenPrCommits(purposeWorktreeGit, repo, { pr: 5, headSha: c2 }))!;
    const src = (over: Partial<EvidenceSources> = {}): EvidenceSources => ({ mergedPrs: () => [], openPrs: () => [r], outgoing: () => [], sessionMessages: () => [], checks: () => [], lifecycle: () => 'active', machines: () => [], ...over });
    const first = gatherEvidence([], src(), KEY, { start: 0, end: 10 }, 20);
    expect(first.inProgress.map((i) => i.source)).toEqual(['open-pr-commit']);
    const baseline = { origin: 'm1', data: { recordType: 'purpose-baseline', writerRole: 'server', conversationKey: KEY, recordKey: 'b', op: 'put', hlc: { physical: 1, logical: 0, node: 'm1' }, body: { conversationKey: KEY, slotId: 's1', leaseEpoch: 1, prs: first.baseline.prs, worktrees: [], at: 10 } } } as never;
    const second = gatherEvidence([baseline], src(), KEY, { start: 10, end: 20 }, 30);
    expect(second.inProgress).toEqual([]);
    expect(second.earlierContext[0]).toMatch(/unchanged since the last baseline/);
  });

  it('a truncated forge list (one at its limit, as with 331 open pull requests and a 200 limit) is unknown, never a complete list', async () => {
    const page = JSON.stringify(Array.from({ length: 200 }, (_, i) => ({ number: i + 1, headRefOid: 'abcdef1' })));
    expect(readOpenPrList(page, 200)).toMatchObject({ truncated: true });
    expect(readOpenPrList(page, 1_000)).toMatchObject({ truncated: false });
    expect(readOpenPrList('nope', 200)).toBeNull();
    const ev = await openPrEvidence({ conversationKey: KEY, list: readOpenPrList(page, 200), links: [], readings: [], cache: new OpenPrCommitCache(), read: async () => null });
    expect(ev).toMatchObject({ unknown: expect.stringMatching(/limit of 200/) });
    const src: EvidenceSources = { mergedPrs: () => [], openPrs: () => ev as never, outgoing: () => [], sessionMessages: () => [], checks: () => [], lifecycle: () => 'active', machines: () => [] };
    const e = gatherEvidence([], src, KEY, { start: 0, end: 10 }, 20);
    expect(e.couldntCheck).toBeNull();
    expect(e.unknownSources?.[0]).toMatch(/^open pull requests/);
  });

  it('a cat-file timeout is a failed read, never "no checkout"', async () => {
    const slow: GitRunner = async () => ({ code: 1, stdout: '', timedOut: true });
    expect(await readOpenPrCommits(slow, repo, { pr: 5, headSha: c2 })).toBeNull();
  });

  it('patch ids are read for at most the newest OPEN_PR_MAX_COMMITS commits; a longer pull request is partial', async () => {
    const ids = Array.from({ length: OPEN_PR_MAX_COMMITS + 5 }, (_, i) => (i + 1).toString(16).padStart(40, '0'));
    let patchCalls = 0;
    const fake: GitRunner = async (_cwd, args) => {
      if (args[0] === 'cat-file') return { code: 0, stdout: '' };
      if (args[0] === 'merge-base') return { code: 0, stdout: 'f'.repeat(40) };
      if (args[0] === 'rev-list') return { code: 0, stdout: ids.join('\n') };
      if (args[0] === 'diff-tree') return { code: 0, stdout: `diff ${args[4]}` };
      patchCalls++; return { code: 0, stdout: `${'a'.repeat(40)} x` };
    };
    const r = await readOpenPrCommits(fake, repo, { pr: 9, headSha: ids[ids.length - 1] });
    expect(r?.commits).toHaveLength(OPEN_PR_MAX_COMMITS);
    expect(r?.commits[0].id).toBe(ids[5]);
    expect(r?.truncated).toBe(true);
    expect(patchCalls).toBe(OPEN_PR_MAX_COMMITS);
    const src: EvidenceSources = { mergedPrs: () => [], openPrs: () => [r!], outgoing: () => [], sessionMessages: () => [], checks: () => [], lifecycle: () => 'active', machines: () => [] };
    expect(gatherEvidence([], src, KEY, { start: 0, end: 10 }, 20).truncations.some((t) => /open pull request 9/.test(t))).toBe(true);
  });
});
