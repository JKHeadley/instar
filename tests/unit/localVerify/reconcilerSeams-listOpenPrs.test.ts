/**
 * The status reconciler's open-PR listing reads GitHub in small GraphQL pages. One
 * `gh pr list --limit 1000` call asked for 100 PRs (with every PR's checks) per page; past
 * ~100 open PRs that page timed out on GitHub (HTTP 502) and every pass failed, so the
 * Local Verify queue admitted nothing (2026-11-13, 102 open PRs).
 */
import { describe, expect, it } from 'vitest';
import { buildReconcilerGitHubSeams, OPEN_PR_PAGE_SIZE, OPEN_PRS_QUERY, type GhRunner } from '../../../src/localVerify/reconcilerSeams.js';

const sha = (c: string) => c.repeat(40);

const node = (n: number, extra: Record<string, unknown> = {}) => ({
  number: n, headRefOid: sha('a'), baseRefName: 'main', headRefName: `echo/pr-${n}`, isCrossRepository: false,
  author: { __typename: 'User', login: 'EchoOfDawn' },
  commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { pageInfo: { hasNextPage: false }, nodes: [
    { __typename: 'StatusContext', context: 'instar/local-verify', state: 'PENDING' },
    { __typename: 'CheckRun', name: 'Build', status: 'QUEUED', conclusion: null },
    { __typename: 'CheckRun', name: 'Type Check', status: 'COMPLETED', conclusion: 'SUCCESS' },
  ] } } } }] },
  ...extra,
});
const page = (nodes: unknown[], pageInfo: unknown = { hasNextPage: false, endCursor: null }) =>
  ({ data: { repository: { pullRequests: { pageInfo, nodes } } } });
/** A page `gh --paginate` followed to the next one: hasNextPage true with that page's cursor. */
const more = (nodes: unknown[], endCursor: string) => page(nodes, { hasNextPage: true, endCursor });

function fakeGh(stdout: string | null): { gh: GhRunner; calls: string[][] } {
  const calls: string[][] = [];
  const gh: GhRunner = async (args) => {
    calls.push(args);
    return stdout === null ? { ok: false, status: 502, stderr: 'HTTP 502: 502 Bad Gateway' } : { ok: true, stdout };
  };
  return { gh, calls };
}

describe('reconciler listOpenPrs (paged GraphQL)', () => {
  it('asks GitHub for small pages of open PRs on main, following every page', async () => {
    const { gh, calls } = fakeGh(JSON.stringify([page([node(1)])]));
    await buildReconcilerGitHubSeams('JKHeadley/instar', gh).listOpenPrs();
    expect(calls).toHaveLength(1);
    const args = calls[0];
    expect(args.slice(0, 4)).toEqual(['api', 'graphql', '--paginate', '--slurp']);
    expect(args).toContain('owner=JKHeadley');
    expect(args).toContain('name=instar');
    expect(args).toContain(`query=${OPEN_PRS_QUERY}`);
    expect(args).not.toContain('pr');
    expect(OPEN_PR_PAGE_SIZE).toBeLessThanOrEqual(25);
    expect(OPEN_PRS_QUERY).toContain(`first: ${OPEN_PR_PAGE_SIZE}`);
    expect(OPEN_PRS_QUERY).toContain('states: OPEN');
    expect(OPEN_PRS_QUERY).toContain('baseRefName: "main"');
    // gh --paginate needs the cursor variable and the connection's pageInfo.
    expect(OPEN_PRS_QUERY).toContain('$endCursor: String');
    expect(OPEN_PRS_QUERY).toContain('pageInfo { hasNextPage endCursor }');
  });

  it('joins every page into one list with the same shape gh pr list gave', async () => {
    const { gh } = fakeGh(JSON.stringify([more([node(30), node(29)], 'c1'), page([node(28)])]));
    const prs = await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs();
    expect(prs?.map((p) => p.number)).toEqual([30, 29, 28]);
    expect(prs?.[0]).toEqual({
      number: 30, headSha: sha('a'), baseRefName: 'main', headRefName: 'echo/pr-30', author: 'EchoOfDawn', isCrossRepository: false,
      rollup: [
        { kind: 'status', context: 'instar/local-verify', state: 'PENDING' },
        // gh pr list reported an unfinished check's conclusion as '' (GraphQL gives null).
        { kind: 'check', name: 'Build', status: 'QUEUED', conclusion: '' },
        { kind: 'check', name: 'Type Check', status: 'COMPLETED', conclusion: 'SUCCESS' },
      ],
      rollupTruncated: false,
    });
  });

  it('reports a bot author as app/<login>, as gh pr list did', async () => {
    const { gh } = fakeGh(JSON.stringify([page([node(5, { author: { __typename: 'Bot', login: 'dependabot' } }), node(6, { author: null })])]));
    const prs = await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs();
    expect(prs?.map((p) => p.author)).toEqual(['app/dependabot', null]);
  });

  it('marks a PR whose checks run past one page as truncated, and a PR with no checks as empty', async () => {
    const many = node(8);
    (many.commits.nodes[0].commit.statusCheckRollup.contexts.pageInfo as { hasNextPage: boolean }).hasNextPage = true;
    const none = node(9, { commits: { nodes: [{ commit: { statusCheckRollup: null } }] } });
    const { gh } = fakeGh(JSON.stringify([page([many, none])]));
    const prs = await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs();
    expect(prs?.map((p) => [p.number, p.rollupTruncated, p.rollup.length])).toEqual([[8, true, 3], [9, false, 0]]);
  });

  it('is a failed read (null), never a short list, when GitHub fails or a page is bad', async () => {
    const cases: Array<string | null> = [
      null, // HTTP 502
      'not json',
      '[]', // no pages at all
      JSON.stringify([more([node(1)], 'c1'), { errors: [{ message: 'timeout' }] }]),
      JSON.stringify([more([node(1)], 'c1'), { data: { repository: null } }]),
      JSON.stringify([page([node(1), { number: 'x' }])]),
    ];
    for (const c of cases) {
      const { gh } = fakeGh(c);
      expect(await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs(), String(c)).toBeNull();
    }
  });

  // reconciler-page-sequence (13 Dec 2026): the outer connection's pageInfo is the only proof the
  // page sequence is whole. Without these checks a sequence gh cut short (or a page with no
  // pageInfo, which gh does not follow) returned the first pages as if they were every open PR.
  it('is a failed read when the outer pageInfo is missing or malformed', async () => {
    const bad: unknown[] = [
      undefined, // no pageInfo at all
      null,
      {}, // no hasNextPage
      { hasNextPage: 'false', endCursor: null }, // not a boolean
      { hasNextPage: null, endCursor: null },
      { hasNextPage: 0, endCursor: null },
    ];
    for (const pi of bad) {
      const p = page([node(1)]);
      if (pi === undefined) delete (p.data.repository.pullRequests as { pageInfo?: unknown }).pageInfo;
      else (p.data.repository.pullRequests as { pageInfo?: unknown }).pageInfo = pi;
      const { gh } = fakeGh(JSON.stringify([p]));
      expect(await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs(), JSON.stringify(pi)).toBeNull();
    }
  });

  it('is a failed read when the sequence is cut short (the last page says more follow)', async () => {
    for (const seq of [
      [more([node(3)], 'c1')],
      [more([node(3)], 'c1'), more([node(2)], 'c2')],
    ]) {
      const { gh } = fakeGh(JSON.stringify(seq));
      expect(await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs()).toBeNull();
    }
  });

  it('is a failed read when a page follows a terminal page', async () => {
    for (const seq of [
      [page([node(3)]), page([node(2)])],
      [more([node(3)], 'c1'), page([node(2)]), page([node(1)])],
      [page([]), page([])],
    ]) {
      const { gh } = fakeGh(JSON.stringify(seq));
      expect(await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs()).toBeNull();
    }
  });

  it('is a failed read when a continuing page has no usable cursor', async () => {
    for (const cursor of [null, undefined, '', 7, {}]) {
      const first = page([node(3)], { hasNextPage: true, endCursor: cursor });
      const { gh } = fakeGh(JSON.stringify([first, page([node(2)])]));
      expect(await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs(), String(cursor)).toBeNull();
    }
  });

  it('is a failed read when a cursor repeats (the same page served again)', async () => {
    const { gh } = fakeGh(JSON.stringify([more([node(3)], 'c1'), more([node(2)], 'c1'), page([node(1)])]));
    expect(await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs()).toBeNull();
  });

  it('reads a whole multi-page sequence in order', async () => {
    const { gh } = fakeGh(JSON.stringify([more([node(5), node(4)], 'c1'), more([node(3)], 'c2'), page([node(2), node(1)], { hasNextPage: false, endCursor: 'c3' })]));
    const prs = await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs();
    expect(prs?.map((p) => p.number)).toEqual([5, 4, 3, 2, 1]);
  });

  it('a single page that is not an array (no --slurp wrapper) still reads when complete', async () => {
    const { gh } = fakeGh(JSON.stringify(page([node(1)])));
    expect((await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs())?.map((p) => p.number)).toEqual([1]);
  });

  it('an empty repo is an empty list, not a failure', async () => {
    const { gh } = fakeGh(JSON.stringify([page([])]));
    expect(await buildReconcilerGitHubSeams('o/r', gh).listOpenPrs()).toEqual([]);
  });

  it('a malformed repo name is a failed read and calls nothing', async () => {
    const { gh, calls } = fakeGh(JSON.stringify([page([])]));
    expect(await buildReconcilerGitHubSeams('no-slash', gh).listOpenPrs()).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
