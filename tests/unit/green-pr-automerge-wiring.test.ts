/**
 * Tier-1 wiring-integrity tests for buildGreenPrDeps (mergerunner-auto-arm-
 * handoff M2 + Blocker 4). Proves the constructed deps are REAL (not no-ops) and
 * the config-threading chain survives end-to-end:
 *   - mergeStrategy + armTimeoutMs reach the CONSTRUCTED MergeRunner (the runner
 *     is no longer hardcoded to --admin).
 *   - listOpenPrs requests the widened projection (autoMergeRequest) and derives
 *     PrSummary.autoMergeArmed.
 *   - refetchPr returns the widened shape (state + mergeCommitOid + autoMergeRequest).
 *   - disarmArmedEpisodes is a real gh --disable-auto seam (confirmed-disabled).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SafeFsExecutor } from '../../src/core/SafeFsExecutor.js';

import { artifactSha256 } from '../../scripts/lib/instar-dev-trace.mjs';
import { buildGreenPrDeps, buildGuardLatchStore, isAnalyzableGreenPrRepo, sanitizeGhFailure, stripHoldMarker, resolveGreenPrAgentNamespace, resolveGreenPrPaths, GH_PR_JSON_FIELDS, LIST_PR_JSON_FIELDS, REFETCH_PR_JSON_FIELDS, GH_PR_NOT_FOUND, reportUnknownGhJsonField, type GreenPrWiringOpts } from '../../src/monitoring/greenPrAutomergeWiring.js';
import { ghRowFromGraphqlPr, openPrNodeProblem, type GqlOpenPrListNode } from '../../src/monitoring/greenPrOpenPrList.js';
import { installedSafeMergePath } from '../../src/core/installedSafeMerge.js';
import { DefaultMergeRunner } from '../../src/monitoring/MergeRunner.js';

let dir: string;
let safeMergePath: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gpr-wiring-'));
  safeMergePath = path.join(dir, 'safe-merge.mjs');
  fs.writeFileSync(safeMergePath, '// fake\n');
});
afterEach(() => { try { SafeFsExecutor.safeRmSync(dir, { recursive: true, force: true, operation: 'test-cleanup' }); } catch { /* ignore */ } });

/** One page of the paged open-PR listing, as `gh api graphql` prints it. */
const openPrPage = (nodes: unknown[], viewer = 'me') => JSON.stringify({
  data: { viewer: { login: viewer }, repository: { pullRequests: { pageInfo: { hasNextPage: false, endCursor: null }, nodes } } },
});

/** One open-PR node with every field the paged query asks for (GitHub's real projection). */
const fullNode = (number: number, over: Record<string, unknown> = {}) => ({
  number, title: 't', isDraft: false, headRefName: `echo/${number}`, headRefOid: `h${number}`, baseRefName: 'main', baseRefOid: 'b'.repeat(40),
  mergeable: 'MERGEABLE', labels: { nodes: [] }, author: { __typename: 'User', login: 'me' }, autoMergeRequest: null,
  reviewDecision: null, createdAt: '2026-12-01T00:00:00Z', isCrossRepository: false, commits: { nodes: [] }, ...over,
});

/** A fake gh exec recording the calls; returns canned JSON per command shape. */
function fakeGh(responses: Record<string, { stdout: string; code?: number; stderr?: string }>) {
  const calls: string[][] = [];
  const ghExec = async (args: string[]) => {
    calls.push(args);
    // Match on a stable key: the first 2 args + any --json field list.
    const jsonIdx = args.indexOf('--json');
    const key = `${args[0]} ${args[1]}${jsonIdx >= 0 ? ' ' + args[jsonIdx + 1] : ''}`;
    for (const k of Object.keys(responses)) {
      if (key.startsWith(k)) return { stdout: responses[k].stdout, stderr: responses[k].stderr ?? '', code: responses[k].code ?? 0 };
    }
    return { stdout: '', stderr: '', code: 0 };
  };
  return { ghExec, calls };
}

function baseOpts(over: Partial<GreenPrWiringOpts> = {}): GreenPrWiringOpts {
  return {
    repoPath: dir,
    safeMergePath,
    stateDir: dir,
    machineId: 'm1',
    repo: 'JKHeadley/instar',
    agentNamespace: 'echo',
    mergeTimeoutMs: 1_500_000,
    mergeKillGraceMs: 60_000,
    holdsLease: () => true,
    leaseEpoch: () => 0,
    postAttentionAggregate: async () => {},
    auditPath: path.join(dir, 'audit.jsonl'),
    githubRuntime: () => ({
      executable: '/opt/homebrew/bin/gh',
      env: {
        PATH: '/opt/homebrew/bin:/usr/bin:/bin',
        GH_TOKEN: 'agent-token',
        GITHUB_TOKEN: 'agent-token',
      },
    }),
    ...over,
  };
}

describe('buildGreenPrDeps — config-threading (M2)', () => {
  it('uses the shared authenticated runtime on the default gh read path', async () => {
    const marker = path.join(dir, 'green-gh-env.txt');
    const fakeExecutable = path.join(dir, 'gh');
    fs.writeFileSync(fakeExecutable, `#!/bin/sh\nprintf '%s|%s' "$GH_TOKEN" "$GITHUB_TOKEN" > "${marker}"\nprintf '%s' '{"data":{"viewer":{"login":"me"},"repository":{"pullRequests":{"pageInfo":{"hasNextPage":false},"nodes":[]}}}}'\n`, { mode: 0o700 });
    const opts = baseOpts({
      ghExec: undefined,
      githubRuntime: () => ({
        executable: fakeExecutable,
        env: {
          ...process.env,
          PATH: dir,
          GH_TOKEN: 'agent-token',
          GITHUB_TOKEN: 'agent-token',
        },
      }),
    });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    await expect(deps.listOpenPrs()).resolves.toEqual([]);
    expect(fs.readFileSync(marker, 'utf8')).toBe('agent-token|agent-token');
  });

  it('threads mergeStrategy:auto + armTimeoutMs into the CONSTRUCTED MergeRunner', () => {
    const { ghExec } = fakeGh({});
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec, mergeStrategy: 'auto', armTimeoutMs: 45_000 }), latches);
    const runner = deps.runner as DefaultMergeRunner;
    expect(runner.resolvedStrategy).toBe('auto');
    expect(runner.resolvedArmTimeoutMs).toBe(45_000);
  });

  it('threads mergeStrategy:admin when configured', () => {
    const { ghExec } = fakeGh({});
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec, mergeStrategy: 'admin' }), latches);
    expect((deps.runner as DefaultMergeRunner).resolvedStrategy).toBe('admin');
  });

  it('defaults to the auto strategy with a 60s arm deadline when unset', () => {
    const { ghExec } = fakeGh({});
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), latches);
    const runner = deps.runner as DefaultMergeRunner;
    expect(runner.resolvedStrategy).toBe('auto');
    expect(runner.resolvedArmTimeoutMs).toBe(60_000);
  });
});

describe('buildGreenPrDeps — verifyFailedBefore reads the last finished Local Verify answer of one head', () => {
  it('only a failed test run of our own account counts; the pending notes above it do not hide it', async () => {
    const row = (state: string, description: string | null, over: object = {}) => ({ context: 'instar/local-verify', state, description, creator: { login: 'me' }, ...over });
    const red = row('failure', 'failed · 25m21s · unit 103459t/1f'), waiting = [row('pending', 'verifying'), row('pending', 'awaiting-verify')];
    const asked: string[][] = [];
    const read = async (stdout: string, code = 0) => {
      const ghExec = async (args: string[]) => { asked.push(args); return { code, stderr: '', stdout }; };
      const opts = baseOpts({ ghExec, expectedGhLogin: 'me' });
      return buildGreenPrDeps(opts, buildGuardLatchStore(opts)).verifyFailedBefore!('c'.repeat(40));
    };
    const list = (...rows: unknown[]) => read(JSON.stringify(rows));
    expect(await list(...waiting, red)).toBe(true);
    expect(asked[0]).toEqual(['api', `repos/${baseOpts().repo}/commits/${'c'.repeat(40)}/statuses?per_page=100`]);
    expect(await list(...waiting, row('failure', '#7 failed · 9m02s · unit 1t/1f'))).toBe(true); // a head two changes share
    expect(await list(...waiting, row('success', 'verified · 24m'), red)).toBe(false);
    expect(await list(...waiting, row('failure', 'error:install · 0m12s ·'), red)).toBe(false);
    expect(await list(row('failure', 'lane-counts · verified · 24m'))).toBe(false);
    expect(await list(...waiting)).toBe(false);
    expect(await list()).toBe(false);
    expect(await list({ ...red, creator: { login: 'someone-else' } }, { ...red, creator: null }, { ...red, context: 'unit' })).toBe(false);
    expect(await list(row('failure', null))).toBe(false);
    expect(await read('', 1)).toBeNull();
    expect(await read('{}')).toBeNull();
    expect(await read('not json')).toBeNull();
  });
});

describe('resolveGreenPrAgentNamespace', () => {
  it('prefers the explicit watcher prefix over project identity', () => {
    expect(resolveGreenPrAgentNamespace('agent', 'instar-codey')).toBe('agent');
  });

  it('preserves the project-name fallback for existing installs', () => {
    expect(resolveGreenPrAgentNamespace('', 'echo')).toBe('echo');
    expect(resolveGreenPrAgentNamespace(undefined, undefined)).toBe('agent');
  });
});

describe('buildGreenPrDeps — widened projections (Blocker 4)', () => {
  it('listOpenPrs requests autoMergeRequest in the paged query and derives autoMergeArmed', async () => {
    const node = (number: number, autoMergeRequest: unknown) => fullNode(number, { autoMergeRequest });
    const { ghExec, calls } = fakeGh({ 'api graphql': { stdout: openPrPage([node(1, { enabledAt: 't' }), node(2, null)]) } });
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), latches);
    const prs = await deps.listOpenPrs();
    // The listing asked GitHub for autoMergeRequest.
    const listCall = calls.find((c) => c[0] === 'api' && c[1] === 'graphql')!;
    expect(listCall.find((a) => a.startsWith('query='))).toContain('autoMergeRequest');
    expect(prs[0].autoMergeArmed).toBe(true);
    expect(prs[1].autoMergeArmed).toBe(false);
  });

  it('listOpenPrs reads every page past the first 100 own PRs and records one list-read audit line', async () => {
    // Watcher paging (2026-12-13 Pacific): #4661 ranked 155 of 155 and was never listed past the 100th own PR.
    const node = (number: number) => fullNode(number);
    const all = Array.from({ length: 155 }, (_, i) => node(i + 1));
    const pageCalls: string[][] = [];
    const ghExec = async (args: string[]) => {
      pageCalls.push(args);
      const cursor = args.find((a) => a.startsWith('endCursor='))?.slice('endCursor='.length);
      const index = cursor ? Number(cursor.slice(1)) : 0;
      const nodes = all.slice(index * 15, index * 15 + 15);
      const hasNextPage = index * 15 + 15 < all.length;
      return { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequests: {
        pageInfo: { hasNextPage, endCursor: hasNextPage ? `p${index + 1}` : null }, nodes } } } }) };
    };
    const opts = baseOpts({ ghExec });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    const prs = await deps.listOpenPrs();
    expect(prs.map((p) => p.number)).toEqual(all.map((n) => n.number));
    expect(pageCalls).toHaveLength(11);
    const lines = fs.readFileSync(opts.auditPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(lines.filter((l) => l.event === 'list-read')).toEqual([
      expect.objectContaining({ kind: 'green-pr-automerge', event: 'list-read', pages: 11, prs: 155, authored: 155, duplicates: 0 }),
    ]);
  });

  it('listOpenPrs never returns a partial list: a failed later page throws and records no list-read line', async () => {
    let n = 0;
    const ghExec = async () => (++n < 8
      ? { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequests: {
        pageInfo: { hasNextPage: true, endCursor: `p${n}` }, nodes: [fullNode(n)] } } } }) }
      : { code: 1, stderr: 'HTTP 502: Bad Gateway', stdout: '' });
    const opts = baseOpts({ ghExec });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    await expect(deps.listOpenPrs()).rejects.toThrow(/gh pr list failed: page 8/);
    expect(fs.existsSync(opts.auditPath) ? fs.readFileSync(opts.auditPath, 'utf8') : '').not.toContain('list-read');
  });

  it('listOpenPrs refuses a later page with a malformed node after complete earlier pages: throws, no list-read line', async () => {
    let n = 0;
    const ghExec = async () => {
      n += 1;
      const nodes = n < 3 ? [fullNode(n)] : [fullNode(n, { isDraft: undefined })];
      return { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequests: {
        pageInfo: { hasNextPage: n < 3, endCursor: n < 3 ? `p${n}` : null }, nodes } } } }) };
    };
    const opts = baseOpts({ ghExec });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    await expect(deps.listOpenPrs()).rejects.toThrow(/page 3: unreadable PR node #3 \(isDraft\)/);
    expect(fs.existsSync(opts.auditPath) ? fs.readFileSync(opts.auditPath, 'utf8') : '').not.toContain('list-read');
  });

  it('listOpenPrs refuses a later page whose completed check has no conclusion: throws instead of reading Actions SUCCESS', async () => {
    const green = { __typename: 'CheckRun', name: 'unit', status: 'COMPLETED', conclusion: 'SUCCESS', startedAt: '2026-12-01T00:00:00Z',
      completedAt: '2026-12-01T00:10:00Z', checkSuite: { workflowRun: { workflow: { name: 'CI' } } } };
    const corrupt = { ...green, conclusion: undefined };
    const checks = (c: unknown) => ({ commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [c] } } } }] } });
    let n = 0;
    const ghExec = async () => {
      n += 1;
      const nodes = n < 3 ? [fullNode(n, checks(green))] : [fullNode(n, checks(corrupt))];
      return { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequests: {
        pageInfo: { hasNextPage: n < 3, endCursor: n < 3 ? `p${n}` : null }, nodes } } } }) };
    };
    const opts = baseOpts({ ghExec });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    await expect(deps.listOpenPrs()).rejects.toThrow(/page 3: unreadable PR node #3 \(check context \(CheckRun\.conclusion\)\)/);
    expect(fs.existsSync(opts.auditPath) ? fs.readFileSync(opts.auditPath, 'utf8') : '').not.toContain('list-read');
    // The same pages with a valid check list normally and read SUCCESS under the Actions floor's rollup.
    n = 0;
    const okExec = async () => {
      n += 1;
      return { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequests: {
        pageInfo: { hasNextPage: n < 3, endCursor: n < 3 ? `p${n}` : null }, nodes: [fullNode(n, checks(green))] } } } }) };
    };
    const okOpts = baseOpts({ ghExec: okExec });
    const listed = await buildGreenPrDeps(okOpts, buildGuardLatchStore(okOpts)).listOpenPrs();
    expect(listed.map((p) => [p.number, p.statusRollup])).toEqual([[1, 'SUCCESS'], [2, 'SUCCESS'], [3, 'SUCCESS']]);
  });

  it('applyHoldMarker sets the title through the REST pull-request update, not gh pr edit (read:org scope)', async () => {
    const { ghExec, calls } = fakeGh({ 'pr view': { stdout: JSON.stringify({ title: 'Fix the thing' }) } });
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), latches);
    expect(await deps.applyHoldMarker(42, 'waiting on review')).toBe('[HOLD: waiting on review] '); // the exact prefix it added
    expect(calls.some((c) => c[0] === 'pr' && c[1] === 'edit')).toBe(false);
    const patch = calls.find((c) => c[0] === 'api' && c.includes('PATCH'))!;
    expect(patch).toBeDefined();
    expect(patch).toContain(`repos/${baseOpts({ ghExec }).repo}/pulls/42`);
    expect(patch[patch.indexOf('-f') + 1]).toBe('title=[HOLD: waiting on review] Fix the thing');
  });

  it('applyHoldMarker names the failing step with a locally written label (read, parse, edit)', async () => {
    const tok = 'ghp_' + 'A'.repeat(36);
    const read = fakeGh({ 'pr view': { stdout: '', code: 1, stderr: `HTTP 502: Bad Gateway (https://api.github.com/graphql)\nAuthorization: token ${tok}` } });
    const r1 = await buildGreenPrDeps(baseOpts({ ghExec: read.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: read.ghExec }))).applyHoldMarker(7, 'r');
    expect(r1).toMatchObject({ applied: false, step: 'read-title' });
    const d1 = (r1 as { detail: string }).detail;
    expect(d1).toBe('exit 1: HTTP 502 (GitHub server error)');
    expect(d1).not.toContain(tok);
    expect(d1).not.toContain('\n');
    const parse = fakeGh({ 'pr view': { stdout: 'not json' } });
    expect(await buildGreenPrDeps(baseOpts({ ghExec: parse.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: parse.ghExec }))).applyHoldMarker(7, 'r'))
      .toEqual({ applied: false, step: 'parse-title', detail: 'unreadable gh output (8 bytes)' });
    const edit = fakeGh({ 'pr view': { stdout: JSON.stringify({ title: 'Fix' }) }, 'api -X': { stdout: '{"message":"Validation Failed"}', code: 1, stderr: '' } });
    expect(await buildGreenPrDeps(baseOpts({ ghExec: edit.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: edit.ghExec }))).applyHoldMarker(7, 'r'))
      .toEqual({ applied: false, step: 'edit-title', detail: 'exit 1 (gh output not shown)' });
  });

  it('sanitizeGhFailure returns only locally written labels, never gh text (#4405 reviews)', () => {
    const f = (stderr: string, code = 1) => sanitizeGhFailure({ code, stderr });
    // synthetic secrets, built from parts so no real-looking credential sits in the source
    const pat = 'ghp' + '_' + 'Ab9'.repeat(12);
    const hy = 'abcdefghijklmnopqrst' + '-' + 'uvwxyzABCDEFGHIJKLMN';
    const dotted = 'abcdefghijklmnopqrst' + '.' + 'uvwxyzABCDEFGHIJKLM';
    // recognized HTTP statuses become a fixed label; GitHub's words are never repeated
    expect(f('HTTP 401: Bad credentials (https://api.github.com/graphql)')).toBe('exit 1: HTTP 401 (bad credentials)');
    expect(f('HTTP 404: Not Found (https://api.github.com/repos/JKHeadley/instar/pulls/4405)')).toBe('exit 1: HTTP 404 (not found)');
    expect(f('HTTP 422: Validation Failed\nPullRequest.base is invalid')).toBe('exit 1: HTTP 422 (validation failed)');
    expect(f('HTTP 502: Bad Gateway')).toBe('exit 1: HTTP 502 (GitHub server error)');
    expect(f('HTTP 418: something odd')).toBe('exit 1: HTTP 418');
    expect(f('gh: Not Found (HTTP 404)')).toBe('exit 1: HTTP 404 (not found)');
    expect(f('warning: could not read credential helper\nHTTP 403: Forbidden')).toBe('exit 1: HTTP 403 (forbidden)');
    // GraphQL errors become a fixed category
    expect(f('GraphQL: Pull request is not mergeable (mergePullRequest)')).toBe('exit 1: GraphQL error (not mergeable)');
    expect(f('GraphQL: Could not resolve to a PullRequest with the number of 9. (repository.pullRequest)')).toBe('exit 1: GraphQL error (not found)');
    expect(f('GraphQL: Resource not accessible by integration (updatePullRequest)')).toBe('exit 1: GraphQL error (not permitted)');
    expect(f('GraphQL: something new happened')).toBe('exit 1: GraphQL error (other)');
    // no input from any review round can reach the detail
    const leaks = [
      'HTTP 401: bad key 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b',
      'HTTP 401: token: ' + pat,
      'HTTP 400: login --token\tSHORTTOK1',
      'GraphQL: token ' + hy + ' is invalid',
      'GraphQL: token ' + dotted + ' is invalid',
      'GraphQL: otp 123456 rejected',
      'HTTP 401: card 4111 1111 1111 1111 rejected',
      'gh: key ' + dotted + ' bad (HTTP 401)',
      'cookie: s=abc1; t=def2; _gh_sess=ghi3',
      'Authorization: Basic mno5 pqr6',
      'error: login failed, password:\nhunter22',
      '{"message":"Bad credentials","token": "yz90abcdefgh"}',
      'HTTP 404: Not Found (https://hooks.slack.com/services/T00000000/B00000000/' + 'X'.repeat(24) + ')',
      'fatal: https://x-access-token:' + 'c'.repeat(40) + '@github.com/o/r failed',
      "the repository's settings don't allow this",
    ];
    for (const t of leaks) {
      expect(f(t)).toMatch(/^exit 1(?:: HTTP \d{3}(?: \([a-zA-Z ]+\))?|: GraphQL error \([a-z ]+\)| \(gh output not shown\))$/);
    }
    expect(f('cookie: s=abc1; t=def2')).toBe('exit 1 (gh output not shown)');
    // both output channels: stderr first, stdout when stderr is empty, and no output at all
    expect(sanitizeGhFailure({ code: 1, stderr: '', stdout: 'HTTP 502: Bad Gateway' })).toBe('exit 1: HTTP 502 (GitHub server error)');
    expect(sanitizeGhFailure({ code: 1, stderr: 'HTTP 403: Forbidden', stdout: 'HTTP 404: Not Found' })).toBe('exit 1: HTTP 403 (forbidden)');
    expect(sanitizeGhFailure({ code: 1, stderr: '', stdout: 'password: hunter22' })).toBe('exit 1 (gh output not shown)');
    expect(sanitizeGhFailure({ code: 2, stderr: '  ', stdout: '' })).toBe('exit 2, no output');
  });

  it('applyHoldMarker reports failure when the REST update fails, and does not write an already-held title', async () => {
    const failing = fakeGh({ 'pr view': { stdout: JSON.stringify({ title: 'Fix' }) }, 'api -X': { stdout: '', code: 1 } });
    const deps1 = buildGreenPrDeps(baseOpts({ ghExec: failing.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: failing.ghExec })));
    expect(await deps1.applyHoldMarker(7, 'r')).toEqual({ applied: false, step: 'edit-title', detail: 'exit 1, no output' });
    const held = fakeGh({ 'pr view': { stdout: JSON.stringify({ title: '[HOLD: x] Fix' }) } });
    const deps2 = buildGreenPrDeps(baseOpts({ ghExec: held.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: held.ghExec })));
    expect(await deps2.applyHoldMarker(7, 'r')).toBe(true);
    expect(held.calls.some((c) => c[0] === 'api')).toBe(false);
  });

  it('stripHoldMarker takes off exactly the given prefix and nothing a person added', () => {
    expect(stripHoldMarker('[HOLD: r] Fix the thing', '[HOLD: r] ')).toBe('Fix the thing');
    expect(stripHoldMarker('Fix the thing', '[HOLD: r] ')).toBeNull(); // already gone
    expect(stripHoldMarker('[HOLD: person] Fix', '[HOLD: r] ')).toBeNull(); // a marker it did not add
    expect(stripHoldMarker('[HOLD: person] [HOLD: r] Fix', '[HOLD: r] ')).toBeNull(); // a person's marker in front stays whole
    expect(stripHoldMarker('[HOLD: r] ', '[HOLD: r] ')).toBeNull(); // never an empty title
  });

  it('removeHoldMarker writes the title without the marker, and leaves a title that does not start with it untouched', async () => {
    const ours = fakeGh({ 'pr view': { stdout: JSON.stringify({ title: '[HOLD: r] Fix' }) } });
    const deps1 = buildGreenPrDeps(baseOpts({ ghExec: ours.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: ours.ghExec })));
    expect(await deps1.removeHoldMarker!(7, '[HOLD: r] ')).toBe('removed');
    const patch = ours.calls.find((c) => c[0] === 'api' && c.includes('PATCH'))!;
    expect(patch[patch.indexOf('-f') + 1]).toBe('title=Fix');
    const theirs = fakeGh({ 'pr view': { stdout: JSON.stringify({ title: '[HOLD: person] Fix' }) } });
    const deps2 = buildGreenPrDeps(baseOpts({ ghExec: theirs.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: theirs.ghExec })));
    expect(await deps2.removeHoldMarker!(7, '[HOLD: r] ')).toBe('absent');
    expect(theirs.calls.some((c) => c[0] === 'api')).toBe(false);
    const failing = fakeGh({ 'pr view': { stdout: JSON.stringify({ title: '[HOLD: r] Fix' }) }, 'api -X': { stdout: '', code: 1 } });
    const deps3 = buildGreenPrDeps(baseOpts({ ghExec: failing.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: failing.ghExec })));
    expect(await deps3.removeHoldMarker!(7, '[HOLD: r] ')).toBe('failed');
  });

  it('refetchPr returns the widened shape (state + mergeCommitOid + autoMergeRequest), mapping gh\'s mergeCommit.oid', async () => {
    // gh's PR JSON has `mergeCommit: { oid }` — there is NO `mergeCommitOid` field.
    const view = JSON.stringify({ title: 't', labels: [], isDraft: false, headRefOid: 'h1', state: 'MERGED', mergeCommit: { oid: 'squashBase' }, autoMergeRequest: { expectedHeadOid: 'h1' } });
    const { ghExec, calls } = fakeGh({ 'pr view': { stdout: view } });
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), latches);
    const r = await deps.refetchPr(1);
    expect(r).not.toBeNull();
    expect(r!.state).toBe('MERGED');
    expect(r!.mergeCommitOid).toBe('squashBase');
    expect(r!.autoMergeRequest?.expectedHeadOid).toBe('h1');
    // The view projection requested the widened fields — by gh's names.
    const viewCall = calls.find((c) => c[0] === 'pr' && c[1] === 'view')!;
    const jsonFields = viewCall[viewCall.indexOf('--json') + 1].split(',');
    expect(jsonFields).toContain('mergeCommit');
    expect(jsonFields).toContain('autoMergeRequest');
    expect(jsonFields).not.toContain('mergeCommitOid');
  });

  it('refetchPr: an unmerged PR (mergeCommit null) yields mergeCommitOid null', async () => {
    const view = JSON.stringify({ title: 't', labels: [], isDraft: false, headRefOid: 'h1', state: 'OPEN', mergeCommit: null, autoMergeRequest: null });
    const { ghExec } = fakeGh({ 'pr view': { stdout: view } });
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), buildGuardLatchStore(baseOpts({ ghExec })));
    const r = await deps.refetchPr(1);
    expect(r!.state).toBe('OPEN');
    expect(r!.mergeCommitOid).toBeNull();
  });

  it('reads the authenticated live main ref and rejects an unparseable SHA', async () => {
    const sha = 'a'.repeat(40);
    const { ghExec, calls } = fakeGh({ 'api repos/JKHeadley/instar/git/ref/heads/main': { stdout: JSON.stringify({ object: { sha } }) } });
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), buildGuardLatchStore(baseOpts({ ghExec })));
    expect(await deps.readMainHead?.()).toBe(sha);
    expect(calls).toContainEqual(['api', 'repos/JKHeadley/instar/git/ref/heads/main']);
    const unreadable = fakeGh({ 'api repos/JKHeadley/instar/git/ref/heads/main': { stdout: '{"object":{"sha":"short"}}' } });
    const unreadableDeps = buildGreenPrDeps(baseOpts({ ghExec: unreadable.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: unreadable.ghExec })));
    expect(await unreadableDeps.readMainHead?.()).toBeNull();
  });
});

describe('gh --json projections are pinned to fields gh actually supports (2026-10-24 vanished-every-PR fix)', () => {
  // gh answers `Unknown JSON field: "<name>"` + exit 1 for a field outside this set;
  // refetchPr then returned null and the watcher audited skipped:vanished for EVERY
  // PR (PR #2334 sat green and unmerged). No network: the pin is a constant check.
  it('every field in the refetchPr and listOpenPrs projections is a known gh PR JSON field', () => {
    for (const f of REFETCH_PR_JSON_FIELDS) expect(GH_PR_JSON_FIELDS, `refetchPr field ${f}`).toContain(f);
    for (const f of LIST_PR_JSON_FIELDS) expect(GH_PR_JSON_FIELDS, `listOpenPrs field ${f}`).toContain(f);
    expect(GH_PR_JSON_FIELDS).not.toContain('mergeCommitOid');
    expect(REFETCH_PR_JSON_FIELDS).toContain('mergeCommit');
    // The UNKNOWN-mergeability nudge only works if this read asks for the field.
    expect(REFETCH_PR_JSON_FIELDS).toContain('mergeable');
  });

  it('the LIVE gh calls carry exactly the pinned projections (no stray literal field list)', async () => {
    const view = JSON.stringify({ title: 't', labels: [], isDraft: false, headRefOid: 'h1', state: 'OPEN' });
    const { ghExec, calls } = fakeGh({ 'pr view': { stdout: view }, 'api graphql': { stdout: openPrPage([]) } });
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), buildGuardLatchStore(baseOpts({ ghExec })));
    await deps.refetchPr(1);
    await deps.listOpenPrs();
    const fieldsOf = (c: string[]) => c[c.indexOf('--json') + 1].split(',');
    const viewCall = calls.find((c) => c[0] === 'pr' && c[1] === 'view')!;
    expect(fieldsOf(viewCall)).toEqual([...REFETCH_PR_JSON_FIELDS]);
    // The paged listing returns rows carrying exactly the pinned list projection: a complete
    // node (every field the query asks for, as the paged validation requires) maps to all 16
    // keys in order, baseRefOid directly after baseRefName and carrying the node's value.
    expect(calls.some((c) => c[0] === 'pr' && c[1] === 'list')).toBe(false);
    const complete = fullNode(1, { baseRefOid: 'a'.repeat(40) });
    expect(openPrNodeProblem(complete)).toBeNull();
    const row = ghRowFromGraphqlPr(complete as GqlOpenPrListNode);
    const rowKeys = Object.keys(row);
    expect(rowKeys).toEqual([...LIST_PR_JSON_FIELDS]);
    expect(rowKeys).toHaveLength(16);
    expect(rowKeys.indexOf('baseRefOid')).toBe(rowKeys.indexOf('baseRefName') + 1);
    expect(row.baseRefOid).toBe('a'.repeat(40));
    for (const f of [...fieldsOf(viewCall), ...rowKeys]) expect(GH_PR_JSON_FIELDS).toContain(f);
  });

  it('the mapper omits baseRefOid only for a partial node; the paged validation refuses a node without its base', () => {
    // Existing partial-mapper behavior (unchanged): no base commit in, no baseRefOid key out.
    expect(Object.keys(ghRowFromGraphqlPr({ number: 1 }))).toEqual(LIST_PR_JSON_FIELDS.filter((f) => f !== 'baseRefOid'));
    expect(Object.keys(ghRowFromGraphqlPr(fullNode(1, { baseRefOid: '' }) as GqlOpenPrListNode))).not.toContain('baseRefOid');
    // A malformed paged node missing its base is still refused before mapping.
    const { baseRefOid: _drop, ...noBase } = fullNode(1);
    expect(openPrNodeProblem(noBase)).toBe('baseRefOid');
    expect(openPrNodeProblem(fullNode(1, { baseRefOid: '' }))).toBe('baseRefOid');
    expect(openPrNodeProblem(fullNode(1, { baseRefOid: null }))).toBe('baseRefOid');
  });

  it('an "Unknown JSON field" exit is a LOUD degradation naming the field (once per field), and is a failed read, not a vanished PR', async () => {
    const stderr = 'Unknown JSON field: "mergeCommitOid"\nAvailable fields:\n  additions\n';
    const { ghExec } = fakeGh({ 'pr view': { stdout: '', stderr, code: 1 } });
    const logged: string[] = [];
    const reported: Array<{ feature: string; reason: string }> = [];
    const opts = baseOpts({ ghExec, logger: (m) => logged.push(m), reportDegradation: (e) => reported.push({ feature: e.feature, reason: e.reason }) });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    await expect(deps.refetchPr(2334)).rejects.toThrow('gh pr view failed'); // never merged, and retried rather than dropped
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('"mergeCommitOid"');
    expect(logged[0]).toContain('refetchPr');
    expect(reported).toHaveLength(1);
    expect(reported[0].feature).toBe('GreenPrAutoMerger.refetchPr.unknownJsonField');
    expect(reported[0].reason).toContain('"mergeCommitOid"');
    // Same field again → the read still fails, but the report is not repeated.
    await expect(deps.refetchPr(2335)).rejects.toThrow('gh pr view failed');
    expect(logged).toHaveLength(1);
    expect(reported).toHaveLength(1);
  });

  it('a non-zero exit WITHOUT an unknown-field message (a vanished PR) reports nothing', async () => {
    const { ghExec } = fakeGh({ 'pr view': { stdout: '', stderr: 'GraphQL: Could not resolve to a PullRequest with the number of 99.', code: 1 } });
    const reported: unknown[] = [];
    const opts = baseOpts({ ghExec, reportDegradation: (e) => reported.push(e) });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    expect(await deps.refetchPr(99)).toBeNull();
    expect(reported).toHaveLength(0);
    expect(reportUnknownGhJsonField('some other error', 'refetchPr', undefined, () => { throw new Error('must not be called'); })).toBeNull();
  });
});

describe('buildGreenPrDeps — disarm seam (Blocker 3)', () => {
  it('disarmArmedEpisodes runs gh pr merge --disable-auto and confirms via an autoMergeRequest re-read', async () => {
    const { ghExec, calls } = fakeGh({
      'pr merge': { stdout: '' },
      'pr view autoMergeRequest': { stdout: JSON.stringify({ autoMergeRequest: null }) }, // confirmed disabled
    });
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), latches);
    const ok = await deps.disarmArmedEpisodes(99);
    expect(ok).toBe(true);
    const mergeCall = calls.find((c) => c[0] === 'pr' && c[1] === 'merge')!;
    expect(mergeCall).toContain('--disable-auto');
  });

  it('reports NOT confirmed-disabled when the re-read still shows auto-merge armed', async () => {
    const { ghExec } = fakeGh({
      'pr merge': { stdout: '' },
      'pr view autoMergeRequest': { stdout: JSON.stringify({ autoMergeRequest: { expectedHeadOid: 'h' } }) }, // still armed
    });
    const latches = buildGuardLatchStore(baseOpts({ ghExec }));
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), latches);
    expect(await deps.disarmArmedEpisodes(99)).toBe(false);
  });
});

describe('the watcher runs the INSTALLED safe-merge, never the checkout copy (ACT-150)', () => {
  it('resolveGreenPrPaths: repoPath is the working checkout, safeMergePath is the installed package copy', () => {
    const p = resolveGreenPrPaths(dir);
    expect(p.repoPath).toBe(dir);
    expect(p.safeMergePath).toBe(installedSafeMergePath());
    expect(p.safeMergePath).not.toBe(path.join(dir, 'scripts', 'safe-merge.mjs'));
    expect(fs.existsSync(p.safeMergePath)).toBe(true);
  });

  it('installedSafeMergePath is <package>/scripts/safe-merge.mjs beside dist/', () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
    expect(installedSafeMergePath()).toBe(path.join(root, 'scripts', 'safe-merge.mjs'));
  });

  it('the CONSTRUCTED MergeRunner gets the installed path (wiring integrity)', () => {
    const { ghExec } = fakeGh({});
    const { repoPath, safeMergePath: installed } = resolveGreenPrPaths(dir);
    const opts = baseOpts({ ghExec, repoPath, safeMergePath: installed });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    expect((deps.runner as DefaultMergeRunner).resolvedSafeMergePath).toBe(installedSafeMergePath());
  });

  it('isAnalyzableGreenPrRepo still requires the instar source checkout (git + its safe-merge marker) AND the installed copy', () => {
    const installed = installedSafeMergePath();
    // No .git → not analyzable.
    expect(isAnalyzableGreenPrRepo(dir, installed)).toBe(false);
    fs.mkdirSync(path.join(dir, '.git'));
    // A git repo that is not an instar checkout → not analyzable.
    expect(isAnalyzableGreenPrRepo(dir, installed)).toBe(false);
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.writeFileSync(path.join(dir, 'scripts', 'safe-merge.mjs'), '// stale checkout copy\n');
    expect(isAnalyzableGreenPrRepo(dir, installed)).toBe(true);
    // The installed copy missing → not analyzable, even with the checkout copy present.
    expect(isAnalyzableGreenPrRepo(dir, path.join(dir, 'nope', 'safe-merge.mjs'))).toBe(false);
  });
});

describe('buildGreenPrDeps — codeOwnedPaths reads CODEOWNERS from the base branch on GitHub (directive 2026-10-22)', () => {
  const CODEOWNERS = '# ownership\ndocs/STANDARDS-REGISTRY.md   @JKHeadley\n.github/CODEOWNERS @JKHeadley\n';
  const ghFor = (o: { codeowners?: { code: number; stdout?: string; stderr?: string }; files?: string[]; filesCode?: number; reviews?: object[]; reviewsCode?: number; reviewsRaw?: string }) => {
    const calls: string[][] = [];
    const ghExec = async (args: string[]) => {
      calls.push(args);
      const p = args[1] ?? '';
      if (p.includes('/contents/.github/CODEOWNERS')) {
        const c = o.codeowners ?? { code: 0, stdout: CODEOWNERS };
        return { stdout: c.stdout ?? '', stderr: c.stderr ?? '', code: c.code };
      }
      if (p.endsWith('/files')) return { stdout: (o.files ?? []).join('\n'), stderr: '', code: o.filesCode ?? 0 };
      if (p.endsWith('/reviews')) return { stdout: o.reviewsRaw ?? (o.reviews ?? []).map((r) => JSON.stringify(r)).join('\n'), stderr: '', code: o.reviewsCode ?? 0 };
      return { stdout: '', stderr: '', code: 0 };
    };
    return { ghExec, calls };
  };
  const prOf = { number: 9, title: 't', labels: [], isDraft: false, headRefName: 'echo/x', headRefOid: 'h', baseRefName: 'main', mergeable: 'MERGEABLE', statusRollup: 'SUCCESS' };
  const depsWith = (g: ReturnType<typeof ghFor>) => buildGreenPrDeps(baseOpts({ ghExec: g.ghExec }), buildGuardLatchStore(baseOpts({ ghExec: g.ghExec })));

  it('a constitution file is code-owned; CODEOWNERS is read at the PR base ref', async () => {
    const g = ghFor({ files: ['docs/STANDARDS-REGISTRY.md', 'src/a.ts'] });
    const v = await depsWith(g).codeOwnedPaths(prOf as never);
    expect(v).toEqual({ touches: true, files: ['docs/STANDARDS-REGISTRY.md'], protectedFiles: [], unverifiable: false });
    expect(g.calls.some((c) => c[1] === 'repos/JKHeadley/instar/contents/.github/CODEOWNERS?ref=main')).toBe(true);
  });

  it('an empty review decision is answered from the reviews: the owner on this head counts, nothing else does', async () => {
    const owned = { files: ['docs/STANDARDS-REGISTRY.md'] };
    const yes = { login: 'JKHeadley', state: 'APPROVED', commitId: 'h', submittedAt: '2026-11-06T07:46:00Z' };
    const pr = { ...prOf, reviewDecision: null } as never;
    expect((await depsWith(ghFor({ ...owned, reviews: [yes] })).codeOwnedPaths(pr)).ownerApproved).toBe(true);
    expect((await depsWith(ghFor({ ...owned, reviews: [{ ...yes, commitId: 'old' }] })).codeOwnedPaths(pr)).ownerApproved).toBeUndefined();
    expect((await depsWith(ghFor({ ...owned, reviews: [{ ...yes, login: 'someone' }] })).codeOwnedPaths(pr)).ownerApproved).toBeUndefined();
    expect((await depsWith(ghFor({ ...owned, reviewsCode: 1 })).codeOwnedPaths(pr)).ownerApproved).toBeUndefined();
    expect((await depsWith(ghFor({ ...owned, reviewsRaw: 'not json' })).codeOwnedPaths(pr)).ownerApproved).toBeUndefined();
    const stated = ghFor({ ...owned, reviews: [yes] });
    expect((await depsWith(stated).codeOwnedPaths({ ...prOf, reviewDecision: 'REVIEW_REQUIRED' } as never)).ownerApproved).toBeUndefined();
    expect(stated.calls.some((c) => (c[1] ?? '').endsWith('/reviews'))).toBe(false);
  });

  it('protected-but-not-code-owned paths (safe-merge, the watcher, .github/workflows) are not code-owned', async () => {
    const g = ghFor({ files: ['scripts/safe-merge.mjs', 'src/monitoring/GreenPrAutoMerger.ts', '.github/workflows/ci.yml'] });
    expect(await depsWith(g).codeOwnedPaths(prOf as never)).toEqual({
      touches: false, files: [], protectedFiles: ['scripts/safe-merge.mjs', 'src/monitoring/GreenPrAutoMerger.ts', '.github/workflows/ci.yml'], unverifiable: false,
    });
  });

  it('an unreadable CODEOWNERS or file list is unverifiable; a 404 CODEOWNERS owns nothing', async () => {
    expect((await depsWith(ghFor({ codeowners: { code: 1, stderr: 'HTTP 500' }, files: ['a'] })).codeOwnedPaths(prOf as never)).unverifiable).toBe(true);
    expect((await depsWith(ghFor({ filesCode: 1 })).codeOwnedPaths(prOf as never)).unverifiable).toBe(true);
    expect(await depsWith(ghFor({ codeowners: { code: 1, stderr: 'gh: Not Found (HTTP 404)' }, files: ['docs/STANDARDS-REGISTRY.md'] })).codeOwnedPaths(prOf as never))
      .toEqual({ touches: false, files: [], protectedFiles: [], unverifiable: false });
  });

  it('one failed read of CODEOWNERS or the file list is tried once more before unverifiable (#4759, 18 Dec)', async () => {
    // A fake whose given path fails `failures` times, then answers as the ordinary fake does.
    const flaky = (match: (p: string) => boolean, failures: number, o: Parameters<typeof ghFor>[0] = {}) => {
      const inner = ghFor(o);
      let left = failures;
      const ghExec = async (args: string[]) => {
        if (match(args[1] ?? '') && left > 0) { left--; inner.calls.push(args); return { stdout: '', stderr: 'HTTP 502: Bad Gateway', code: 1 }; }
        return inner.ghExec(args);
      };
      return { ghExec, calls: inner.calls };
    };
    const isCo = (p: string) => p.includes('/contents/.github/CODEOWNERS');
    const isFiles = (p: string) => p.endsWith('/files');
    const count = (g: { calls: string[][] }, m: (p: string) => boolean) => g.calls.filter((a) => m(a[1] ?? '')).length;
    const owned = { files: ['docs/STANDARDS-REGISTRY.md'] };

    // One failure on either read: the second try answers, so the PR is verifiable.
    const coOnce = flaky(isCo, 1, owned);
    expect((await depsWith(coOnce).codeOwnedPaths(prOf as never)).unverifiable).toBe(false);
    expect(count(coOnce, isCo)).toBe(2);
    const filesOnce = flaky(isFiles, 1, owned);
    const v = await depsWith(filesOnce).codeOwnedPaths(prOf as never);
    expect(v.unverifiable).toBe(false);
    expect(v.files).toEqual(['docs/STANDARDS-REGISTRY.md']);
    expect(count(filesOnce, isFiles)).toBe(2);

    // Two failures: still unverifiable (fail-closed), after exactly two tries, never a third.
    const coTwice = flaky(isCo, 2, owned);
    expect((await depsWith(coTwice).codeOwnedPaths(prOf as never)).unverifiable).toBe(true);
    expect(count(coTwice, isCo)).toBe(2);
    const filesTwice = flaky(isFiles, 2, owned);
    expect((await depsWith(filesTwice).codeOwnedPaths(prOf as never)).unverifiable).toBe(true);
    expect(count(filesTwice, isFiles)).toBe(2);

    // A 404 CODEOWNERS is an answer: read once, never retried.
    const missing = ghFor({ codeowners: { code: 1, stderr: 'gh: Not Found (HTTP 404)' }, files: ['a'] });
    expect((await depsWith(missing).codeOwnedPaths(prOf as never)).unverifiable).toBe(false);
    expect(count(missing, isCo)).toBe(1);
  });

  it('independentReviewAtHead reads the PR\'s trace and artifact at the head ref and applies the shared judge', async () => {
    const TRACE = '.instar/instar-dev-traces/t.json';
    const ART = 'upgrades/side-effects/a.md';
    const ARTIFACT = 'x'.repeat(300) + '\n\n## Second-pass review\n\n**Reviewer:** codey\n';
    const TC = '7'.repeat(40);
    const traceBody = (over: Record<string, unknown> = {}) => JSON.stringify({ phase: 'complete', artifactPath: ART, coveredFiles: ['scripts/safe-merge.mjs'], secondPass: 'true', reviewerConcurred: true, artifactSha256: artifactSha256(ARTIFACT), ...over });
    const mk = (traceText: string | null, files = [TRACE, 'scripts/safe-merge.mjs'], changedSinceTrace: string[] = [TRACE]) => {
      const calls: string[][] = [];
      const ghExec = async (args: string[]) => {
        calls.push(args);
        const p = args[1] ?? '';
        if (p.endsWith('/files')) return { stdout: files.join('\n'), stderr: '', code: 0 };
        if (p === `repos/JKHeadley/instar/contents/${TRACE}?ref=h`) return traceText == null ? { stdout: '', stderr: 'HTTP 404', code: 1 } : { stdout: traceText, stderr: '', code: 0 };
        if (p === `repos/JKHeadley/instar/contents/${ART}?ref=h`) return { stdout: ARTIFACT, stderr: '', code: 0 };
        if (p === `repos/JKHeadley/instar/commits?sha=h&path=${encodeURIComponent(TRACE)}&per_page=1`) return { stdout: `${TC}\n`, stderr: '', code: 0 };
        if (p === `repos/JKHeadley/instar/compare/${TC}...h`) return { stdout: changedSinceTrace.join('\n'), stderr: '', code: 0 };
        return { stdout: '', stderr: 'HTTP 404', code: 1 };
      };
      return { ghExec, calls };
    };
    const ok = mk(traceBody());
    expect(await depsWith(ok).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs'])).toEqual({ ok: true, unverifiable: false });
    expect(ok.calls.some((c) => c[1] === `repos/JKHeadley/instar/contents/${TRACE}?ref=h`)).toBe(true);
    expect((await depsWith(mk(traceBody({ coveredFiles: ['src/x.ts'] }))).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs'])).problem).toMatch(/not-covered/);
    expect((await depsWith(mk(traceBody({ reviewerConcurred: false }))).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs'])).ok).toBe(false);
    // Not at the head (pushed later) → absent from the head ref.
    expect((await depsWith(mk(null)).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs'])).ok).toBe(false);
    expect((await depsWith(mk(traceBody(), ['scripts/safe-merge.mjs'])).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs'])).problem).toBe('no-trace-in-pr');
    // Bound to the head: a flagged file changed after the trace's last commit needs a new review.
    const stale = await depsWith(mk(traceBody(), undefined, ['scripts/safe-merge.mjs'])).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs']);
    expect(stale).toMatchObject({ ok: false, problem: expect.stringMatching(/flagged-changed-after-trace:scripts\/safe-merge\.mjs/) });
    // GitHub's compare lists at most 300 files: a list that long may hide a flagged path → unverifiable.
    const many = Array.from({ length: 300 }, (_, i) => `src/gen/f${i}.ts`);
    const truncated = await depsWith(mk(traceBody(), undefined, many)).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs']);
    expect(truncated).toEqual({ ok: false, unverifiable: true, problem: 'review-binding-truncated' });
    const under = await depsWith(mk(traceBody(), undefined, many.slice(0, 299))).independentReviewAtHead!(prOf as never, ['scripts/safe-merge.mjs']);
    expect(under).toEqual({ ok: true, unverifiable: false });
  });
});

describe('first refused watcher listing', () => {
  it('wires the server hub and keeps one safe condition through changed faults and recovery', async () => {
    const server = fs.readFileSync(fileURLToPath(new URL('../../src/commands/server.ts', import.meta.url)), 'utf8');
    expect(server).toContain('get listAttention() { return telegram ?? undefined; }');
    const alerts: { id: string; summary: string }[] = [], cleared: string[] = [];
    const reply = { code: 1, stdout: '', stderr: 'private #456' };
    const opts = baseOpts({ ghExec: async () => reply, listAttention: {
      upsertAttentionItem: async (item) => { alerts.push(item); },
      clearAttentionCondition: ({ id }) => { cleared.push(id); },
    } });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    await expect(deps.listOpenPrs()).rejects.toThrow('page 1');
    await expect(deps.listOpenPrs()).rejects.toThrow('page 1');
    expect(alerts).toHaveLength(1);
    expect(JSON.stringify(alerts)).not.toMatch(/private|456/);
    reply.code = 0;
    reply.stdout = openPrPage([fullNode(72, { labels: null, title: 'private' })]);
    await expect(deps.listOpenPrs()).rejects.toThrow('#72');
    expect(alerts[1].id).toBe(alerts[0].id);
    expect(alerts[1].summary).toContain('#72');
    expect(JSON.stringify(alerts)).not.toContain('private');
    expect(cleared).toEqual([]);
    reply.stdout = openPrPage([]);
    await deps.listOpenPrs();
    await deps.listOpenPrs();
    expect(cleared).toEqual([alerts[0].id]);
    reply.code = 1;
    await expect(deps.listOpenPrs()).rejects.toThrow('page 1');
    expect(alerts).toHaveLength(3);
    expect(alerts[2].id).toBe(alerts[0].id);
  });

  it('keeps a scrubbed transport cause in the diagnostic and refreshes a changed cause on the same page', async () => {
    const alerts: string[] = [];
    let thrown = true;
    const opts = baseOpts({ ghExec: async () => {
      if (thrown) throw Object.assign(new Error('private #123'), { code: 'ENOTFOUND' });
      return { code: 0, stdout: openPrPage([{}]), stderr: '' };
    }, listAttention: {
      upsertAttentionItem: async (item) => { alerts.push(item.summary); },
      clearAttentionCondition: () => {},
    } });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    await expect(deps.listOpenPrs()).rejects.toThrow('GitHub request failed (ENOTFOUND)');
    thrown = false;
    await expect(deps.listOpenPrs()).rejects.toThrow('unreadable PR node');
    expect(alerts).toEqual([expect.stringContaining('GitHub request failed'), expect.stringContaining('incomplete pull request details')]);
    expect(alerts.join(' ')).not.toMatch(/private|#123|ENOTFOUND/);
  });

  it('keeps the listing result and retries a failed notification on the next listing', async () => {
    let calls = 0;
    const reply = { code: 1, stdout: openPrPage([]), stderr: 'original refusal' };
    const opts = baseOpts({ ghExec: async () => reply, listAttention: {
      upsertAttentionItem: async () => { calls++; throw new Error('hub unavailable'); },
      clearAttentionCondition: () => { throw new Error('hub unavailable'); },
    } });
    const deps = buildGreenPrDeps(opts, buildGuardLatchStore(opts));
    for (let i = 0; i < 2; i++) await expect(deps.listOpenPrs()).rejects.toThrow('original refusal');
    expect(calls).toBe(2);
    reply.code = 0;
    await expect(deps.listOpenPrs()).resolves.toEqual([]);
    expect(fs.readFileSync(opts.auditPath, 'utf8').match(/list-alert-failed/g)).toHaveLength(3);
  });

  // B38: an empty read was audited skipped:vanished for a PR that existed (#4602, 11 Dec 2026). Only gh's exact
  // not-found text is absence; every other failure throws, so a current-main hand-off retries it.
  it.each([
    ['a rate limit', 'GraphQL: API rate limit exceeded for user ID 1.'],
    ['an auth failure with a 404', 'HTTP 404: Not Found (https://api.github.com/graphql)'],
    ['a network failure', 'error connecting to api.github.com'],
    ['a not-found text that is not the whole answer', 'warning: Could not resolve to a PullRequest with the number of 7.'],
    ['an empty stderr', ''],
  ])('a failed exit from %s is a failed read, never a vanished PR', async (_name, stderr) => {
    const { ghExec } = fakeGh({ 'pr view': { stdout: '', stderr, code: 1 } });
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), buildGuardLatchStore(baseOpts({ ghExec })));
    await expect(deps.refetchPr(7)).rejects.toThrow('gh pr view failed');
  });

  it('unparseable gh output is a failed read, never a vanished PR', async () => {
    const { ghExec } = fakeGh({ 'pr view': { stdout: 'not json' } });
    const deps = buildGreenPrDeps(baseOpts({ ghExec }), buildGuardLatchStore(baseOpts({ ghExec })));
    await expect(deps.refetchPr(7)).rejects.toThrow('unparseable');
  });

  it('the not-found pattern matches gh\'s live answer exactly', () => {
    expect(GH_PR_NOT_FOUND.test('GraphQL: Could not resolve to a PullRequest with the number of 99999999. (repository.pullRequest)')).toBe(true);
    expect(GH_PR_NOT_FOUND.test('GraphQL: API rate limit exceeded')).toBe(false);
  });
});
