/**
 * The auto-merger's paged open-PR listing (greenPrOpenPrList).
 *
 * 2026-11-13: the single `gh pr list --limit 100` call got HTTP 502 from GitHub at 60 authored
 * open PRs, every tick failed, and a verified PR sat unmerged. These tests pin the paged read:
 * every page is followed, only the account's own PRs are kept, a failed or unreadable page is a
 * failed listing (never a short list), and each row means the same to mapPr as gh's row did.
 */
import { describe, expect, it } from 'vitest';
import {
  GH_ZERO_TIME, ghRowFromGraphqlPr, listOpenPrRowsPaged, OPEN_PR_LIST_MAX_PAGES, OPEN_PR_LIST_PAGE_SIZE,
  OPEN_PR_LIST_QUERY, HANDOFF_PR_QUERY, openPrNodeProblem, checkContextProblem, readHandoffPrRow, type GhExecResult, type GqlOpenPrListNode, type OpenPrListStats,
} from '../../src/monitoring/greenPrOpenPrList.js';
import { LIST_PR_JSON_FIELDS, mapPr } from '../../src/monitoring/greenPrAutomergeWiring.js';
import { NO_CHECKS_ROLLUP } from '../../src/monitoring/greenPrLogic.js';

const node = (number: number, login = 'me', over: Partial<GqlOpenPrListNode> = {}): GqlOpenPrListNode => ({
  number, title: `t${number}`, isDraft: false, headRefName: `echo/${number}`, headRefOid: `sha${number}`, baseRefName: 'main',
  baseRefOid: 'b'.repeat(40), mergeable: 'MERGEABLE', reviewDecision: null, createdAt: '2026-11-01T00:00:00Z', isCrossRepository: false,
  labels: { nodes: [{ name: 'merge-throughput' }] }, author: { __typename: 'User', login }, autoMergeRequest: null,
  commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [] } } } }] }, ...over,
});
const page = (nodes: unknown[], next: string | null, viewer: unknown = 'me', extra: Record<string, unknown> = {}): GhExecResult => ({
  code: 0, stderr: '',
  stdout: JSON.stringify({ data: { viewer: { login: viewer }, repository: { pullRequests: { pageInfo: { hasNextPage: next !== null, endCursor: next }, nodes } } }, ...extra }),
});
/** A fake gh that serves pages in order and records the cursor each call carried. */
function pagedGh(pages: GhExecResult[]) {
  const cursors: Array<string | null> = [];
  const calls: string[][] = [];
  const exec = async (args: string[]) => {
    calls.push(args);
    cursors.push(args.find((a) => a.startsWith('endCursor='))?.slice('endCursor='.length) ?? null);
    return pages[calls.length - 1] ?? { code: 1, stdout: '', stderr: 'no more pages' };
  };
  return { exec, cursors, calls };
}

/** Split nodes into GitHub-sized pages (OPEN_PR_LIST_PAGE_SIZE each), cursors c1..cN. */
function listing(nodes: unknown[], viewer: unknown = 'me'): GhExecResult[] {
  const out: GhExecResult[] = [];
  for (let i = 0; i < nodes.length || out.length === 0; i += OPEN_PR_LIST_PAGE_SIZE) {
    const last = i + OPEN_PR_LIST_PAGE_SIZE >= nodes.length;
    out.push(page(nodes.slice(i, i + OPEN_PR_LIST_PAGE_SIZE), last ? null : `c${out.length + 1}`, viewer));
  }
  return out;
}

describe('listOpenPrRowsPaged', () => {
  it('follows every page with the cursor GitHub returned, keeping oldest-first order', async () => {
    const gh = pagedGh([page([node(1), node(2)], 'c1'), page([node(3)], 'c2'), page([node(4)], null)]);
    const rows = await listOpenPrRowsPaged(gh.exec, 'JKHeadley/instar');
    expect(rows.map((r) => r.number)).toEqual([1, 2, 3, 4]);
    expect(gh.cursors).toEqual([null, 'c1', 'c2']);
    expect(gh.calls[0].slice(0, 2)).toEqual(['api', 'graphql']);
    expect(gh.calls[0]).toEqual(expect.arrayContaining(['owner=JKHeadley', 'name=instar', `query=${OPEN_PR_LIST_QUERY}`]));
  });

  it('asks for small pages, oldest first, open PRs on main only', () => {
    expect(OPEN_PR_LIST_PAGE_SIZE).toBeLessThanOrEqual(15);
    expect(OPEN_PR_LIST_QUERY).toContain(`first: ${OPEN_PR_LIST_PAGE_SIZE}`);
    expect(OPEN_PR_LIST_QUERY).toContain('states: OPEN');
    expect(OPEN_PR_LIST_QUERY).toContain('baseRefName: "main"');
    expect(OPEN_PR_LIST_QUERY).toContain('direction: ASC');
  });

  it("keeps only the authenticated account's PRs (the old --author @me)", async () => {
    const gh = pagedGh([page([node(1, 'someone-else'), node(2, 'me'), node(3, 'me', { author: null })], null)]);
    expect((await listOpenPrRowsPaged(gh.exec, 'o/r')).map((r) => r.number)).toEqual([2]);
  });

  it('reads past the old 100-PR limit to the last page (no first-hundred cutoff)', async () => {
    const pages = listing(Array.from({ length: 155 }, (_, i) => node(i + 1)));
    const gh = pagedGh(pages);
    const rows = await listOpenPrRowsPaged(gh.exec, 'o/r');
    expect(rows).toHaveLength(155);
    expect(rows.at(-1)!.number).toBe(155);
    expect(gh.calls).toHaveLength(Math.ceil(155 / OPEN_PR_LIST_PAGE_SIZE));
  });

  it('a page that fails twice fails the whole listing, never a short list', async () => {
    const bad = { code: 1, stdout: '', stderr: 'HTTP 502: 502 Bad Gateway' };
    const gh = pagedGh([page([node(1)], 'c1'), bad, bad, page([node(2)], null)]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/gh pr list failed: page 2: HTTP 502/);
    expect(gh.cursors).toEqual([null, 'c1', 'c1']);
  });

  it.each([
    ['a failed call', async (): Promise<GhExecResult> => ({ code: 1, stdout: '', stderr: 'net/http: TLS handshake timeout' })],
    ['a thrown call', async (): Promise<GhExecResult> => { throw new Error('timed out'); }],
  ])('%s is asked for once more with the same cursor, and the listing completes', async (_name, failOnce) => {
    const gh = pagedGh([page([node(1)], 'c1'), page([node(2)], null)]);
    const asked: string[][] = [];
    const exec = async (args: string[]) => {
      asked.push(args);
      return asked.length === 2 ? failOnce() : gh.exec(args);
    };
    expect((await listOpenPrRowsPaged(exec, 'o/r')).map((r) => r.number)).toEqual([1, 2]);
    expect(asked).toHaveLength(3);
    expect(asked[2]).toEqual(asked[1]);
  });

  it.each([
    ['GraphQL errors', page([node(1)], null, 'me', { errors: [{ message: 'timeout' }] })],
    ['no viewer login', page([node(1)], null, null)],
    ['a null PR node', page([null], null)],
    ['a missing connection', { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: null } }) }],
    ['unparseable output', { code: 0, stderr: '', stdout: '<html>502</html>' }],
    ['a next page with no cursor', { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequests: { pageInfo: { hasNextPage: true, endCursor: null }, nodes: [] } } } }) }],
  ])('%s is a failed listing', async (_name, bad) => {
    const gh = pagedGh([bad]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/^gh pr list failed: page 1: /);
    // Refused on the page itself: no further page was asked for.
    expect(gh.calls).toHaveLength(1);
  });

  it('refuses to read past the page cap instead of returning a cut list', async () => {
    let n = 0;
    const exec = async () => page([node(++n, 'someone-else')], `c${n}`);
    await expect(listOpenPrRowsPaged(exec, 'o/r')).rejects.toThrow(/more than/);
    expect(n).toBe(OPEN_PR_LIST_MAX_PAGES);
  });

  it('a repo that is not owner/name fails before any call', async () => {
    const gh = pagedGh([]);
    await expect(listOpenPrRowsPaged(gh.exec, 'instar')).rejects.toThrow(/owner\/name/);
    expect(gh.calls).toHaveLength(0);
  });
});

describe('listOpenPrRowsPaged — every page, proven complete (watcher paging)', () => {
  it.each([99, 100, 101, 155])('%i authored open PRs are all returned, oldest first', async (count) => {
    const gh = pagedGh(listing(Array.from({ length: count }, (_, i) => node(i + 1))));
    const rows = await listOpenPrRowsPaged(gh.exec, 'o/r');
    expect(rows.map((r) => r.number)).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    expect(gh.calls).toHaveLength(Math.ceil(count / OPEN_PR_LIST_PAGE_SIZE));
  });

  it('mixed authors and drafts over many pages: only own PRs, drafts kept for the gates to judge', async () => {
    const nodes = Array.from({ length: 160 }, (_, i) => node(i + 1, i % 3 === 0 ? 'someone-else' : 'me', { isDraft: i % 5 === 0 }));
    const stats: OpenPrListStats[] = [];
    const rows = await listOpenPrRowsPaged(pagedGh(listing(nodes)).exec, 'o/r', (s) => stats.push(s));
    const own = nodes.filter((n) => n.author!.login === 'me');
    expect(rows.map((r) => r.number)).toEqual(own.map((n) => n.number));
    expect(rows.filter((r) => r.isDraft === true).length).toBe(own.filter((n) => n.isDraft).length);
    expect(rows.some((r) => (r.number as number) > 100)).toBe(true);
    expect(stats).toEqual([{ pages: Math.ceil(160 / OPEN_PR_LIST_PAGE_SIZE), prsSeen: 160, authored: own.length, duplicates: 0 }]);
  });

  it('a PR repeated with the same identity across a page boundary is kept once', async () => {
    const stats: OpenPrListStats[] = [];
    const gh = pagedGh([page([node(1), node(2)], 'c1'), page([node(2), node(3)], null)]);
    const rows = await listOpenPrRowsPaged(gh.exec, 'o/r', (s) => stats.push(s));
    expect(rows.map((r) => r.number)).toEqual([1, 2, 3]);
    expect(stats[0]).toMatchObject({ prsSeen: 3, authored: 3, duplicates: 1 });
  });

  it('a PR listed twice whose only difference is the time of its last change is kept once, with that time', async () => {
    const at = (updatedAt: string) => node(2, 'me', { updatedAt } as Partial<GqlOpenPrListNode>);
    const gh = pagedGh([page([node(1), at('2026-12-01T00:00:00Z')], 'c1'), page([at('2026-12-01T00:00:09Z')], null)]);
    const rows = await listOpenPrRowsPaged(gh.exec, 'o/r');
    expect(rows.map((r) => [r.number, r.updatedAt])).toEqual([[1, ''], [2, '2026-12-01T00:00:00Z']]);
  });

  it.each([
    ['a different head', { headRefOid: 'moved' }],
    ['a different author', { author: { __typename: 'User', login: 'someone-else' } }],
    ['a different author type', { author: { __typename: 'Bot', login: 'me' } }],
    ['a different creation time', { createdAt: '2026-12-01T00:00:00Z' }],
    ['a hold label added', { labels: { nodes: [{ name: 'merge-throughput' }, { name: 'hold' }] } }],
    ['a different draft state', { isDraft: true }],
    ['a different cross-repository flag', { isCrossRepository: true }],
    ['a different title', { title: 'changed' }],
    ['a different head branch', { headRefName: 'echo/other' }],
    ['a different base', { baseRefOid: 'c'.repeat(40) }],
    ['a different review decision', { reviewDecision: 'APPROVED' }],
    ['a different mergeability', { mergeable: 'CONFLICTING' }],
    ['auto-merge armed', { autoMergeRequest: { enabledAt: 't' } }],
    ['different checks', { commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [{ __typename: 'StatusContext', context: 'ci', state: 'FAILURE', createdAt: '2026-11-01T00:00:00Z' }] } } } }] } }],
  ])('a PR listed twice with %s fails the listing', async (_why, over) => {
    const gh = pagedGh([page([node(1), node(2)], 'c1'), page([node(2, 'me', over as Partial<GqlOpenPrListNode>)], null)]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/^gh pr list failed: page 2: PR #2 listed twice with different contents/);
  });

  it('a conflicting duplicate of an eligible earlier PR fails even when the duplicate belongs to someone else now', async () => {
    const gh = pagedGh([page([node(1), node(2)], 'c1'), page([node(2, 'someone-else')], null)]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/PR #2 listed twice/);
  });

  it('the signed-in account changing between pages fails the listing', async () => {
    const gh = pagedGh([page([node(1)], 'c1', 'me'), page([node(2, 'other')], null, 'other')]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/page 2: the signed-in account changed/);
  });

  it('a cursor that repeats (a loop) fails at once instead of spinning to the page cap', async () => {
    const gh = pagedGh([page([node(1)], 'c1'), page([node(2)], 'c2'), page([node(3)], 'c1')]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/page 3: the next-page cursor repeats/);
    expect(gh.calls).toHaveLength(3);
  });

  it('a cursor that does not move fails at once', async () => {
    const gh = pagedGh([page([node(1)], 'c1'), page([node(2)], 'c1')]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/page 2: the next-page cursor repeats/);
  });

  it('an empty page that claims a next page fails (no progress)', async () => {
    const gh = pagedGh([page([node(1)], 'c1'), page([], 'c2')]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/page 2: an empty page claims a next page/);
  });

  it('a page larger than asked for fails (the response is not the query it answers)', async () => {
    const gh = pagedGh([page(Array.from({ length: OPEN_PR_LIST_PAGE_SIZE + 1 }, (_, i) => node(i + 1)), null)]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/page 1: more than/);
  });

  it('a page with no hasNextPage answer is unreadable, never taken as the last page', async () => {
    const gh = pagedGh([{ code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: 'me' }, repository: { pullRequests: { pageInfo: {}, nodes: [node(1)] } } } }) }]);
    await expect(listOpenPrRowsPaged(gh.exec, 'o/r')).rejects.toThrow(/page 1: unreadable GraphQL page/);
  });

  it.each([
    ['a rate-limited later page (HTTP 403)', { code: 1, stdout: '', stderr: 'HTTP 403: API rate limit exceeded for user' }],
    ['a RATE_LIMITED GraphQL error on a later page', page([node(200)], null, 'me', { errors: [{ type: 'RATE_LIMITED', message: 'API rate limit exceeded' }] })],
    ['a 502 on the last page', { code: 1, stdout: '', stderr: 'HTTP 502: 502 Bad Gateway' }],
  ])('%s fails the whole listing: no partial rows, no stats line', async (_name, bad) => {
    const pages = listing(Array.from({ length: 150 }, (_, i) => node(i + 1)));
    pages[pages.length - 1] = bad as GhExecResult;
    const stats: OpenPrListStats[] = [];
    await expect(listOpenPrRowsPaged(pagedGh(pages).exec, 'o/r', (s) => stats.push(s))).rejects.toThrow(new RegExp(`^gh pr list failed: page ${pages.length}: `));
    expect(stats).toEqual([]);
  });

  it('a throwing stats callback never costs the complete list', async () => {
    const rows = await listOpenPrRowsPaged(pagedGh(listing([node(1)])).exec, 'o/r', () => { throw new Error('audit down'); });
    expect(rows.map((r) => r.number)).toEqual([1]);
  });
});

describe('listOpenPrRowsPaged — every node is the full projection before any default or filter', () => {
  const without = (key: string, n: Record<string, unknown> = node(2) as unknown as Record<string, unknown>) => {
    const copy = { ...n }; delete copy[key]; return copy;
  };
  it('openPrNodeProblem accepts the real projection, including a legitimate null author, review decision, auto-merge and rollup', () => {
    expect(openPrNodeProblem(node(1))).toBeNull();
    expect(openPrNodeProblem(node(1, 'me', { author: null }))).toBeNull();
    expect(openPrNodeProblem(node(1, 'me', { reviewDecision: 'APPROVED', autoMergeRequest: { enabledAt: 't' } }))).toBeNull();
    expect(openPrNodeProblem(node(1, 'me', { commits: { nodes: [{ commit: { statusCheckRollup: null } }] } }))).toBeNull();
    expect(openPrNodeProblem(node(1, 'me', { commits: { nodes: [] } }))).toBeNull();
  });

  it('a missing author field is a broken response; a null author is a real answer (never the viewer)', async () => {
    expect(openPrNodeProblem(without('author'))).toBe('author');
    const rows = await listOpenPrRowsPaged(pagedGh([page([node(1), node(2, 'me', { author: null })], null)]).exec, 'o/r');
    expect(rows.map((r) => r.number)).toEqual([1]);
    await expect(listOpenPrRowsPaged(pagedGh([page([node(1), without('author')], null)]).exec, 'o/r'))
      .rejects.toThrow(/page 1: unreadable PR node #2 \(author\)/);
  });

  it.each([
    'number', 'title', 'isDraft', 'headRefName', 'headRefOid', 'baseRefName', 'baseRefOid', 'mergeable', 'reviewDecision',
    'createdAt', 'isCrossRepository', 'labels', 'author', 'autoMergeRequest', 'commits',
  ])('a node without %s is refused, never defaulted', (key) => {
    expect(openPrNodeProblem(without(key))).not.toBeNull();
  });

  it.each([
    ['a null draft flag', { isDraft: null }], ['a null cross-repository flag', { isCrossRepository: null }],
    ['a null label connection (a hold cannot be ruled out)', { labels: null }], ['a label without a name', { labels: { nodes: [{}] } }],
    ['a null label', { labels: { nodes: [null] } }], ['an empty head', { headRefOid: '' }], ['an unparseable creation time', { createdAt: 'soon' }],
    ['an author without a login', { author: { __typename: 'User' } }], ['an author without a type', { author: { login: 'me' } }],
    ['a commit without its rollup key', { commits: { nodes: [{ commit: {} }] } }],
    ['a rollup without contexts', { commits: { nodes: [{ commit: { statusCheckRollup: {} } }] } }],
    ['a non-integer number', { number: 1.5 }],
  ])('%s is refused', (_name, over) => {
    expect(openPrNodeProblem({ ...node(2), ...over })).not.toBeNull();
  });

  it("someone else's malformed node still fails the listing (validated before the author filter)", async () => {
    const bad = without('isDraft', node(2, 'someone-else') as unknown as Record<string, unknown>);
    await expect(listOpenPrRowsPaged(pagedGh([page([node(1), bad], null)]).exec, 'o/r')).rejects.toThrow(/unreadable PR node #2 \(isDraft\)/);
  });

  it('earlier complete pages with eligible rows, then a malformed node on a later page: the whole listing fails, no stats', async () => {
    const pages = listing(Array.from({ length: 60 }, (_, i) => node(i + 1)));
    const lastNodes = Array.from({ length: 15 }, (_, i) => node(46 + i)) as unknown as Array<Record<string, unknown>>;
    lastNodes[14] = without('labels', lastNodes[14]);
    pages[3] = page(lastNodes, null);
    const stats: OpenPrListStats[] = [];
    await expect(listOpenPrRowsPaged(pagedGh(pages).exec, 'o/r', (s) => stats.push(s))).rejects.toThrow(/^gh pr list failed: page 4: unreadable PR node #60 \(labels\)/);
    expect(stats).toEqual([]);
  });
});

describe('ghRowFromGraphqlPr — same meaning to mapPr as the gh pr list row', () => {
  const contexts = (nodes: unknown[]) => ({ commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes } } } }] } } as Partial<GqlOpenPrListNode>);
  const run = (name: string, status: string, conclusion: string | null, completedAt: string | null = '2026-11-13T10:00:00Z') => ({
    __typename: 'CheckRun', name, status, conclusion, startedAt: '2026-11-13T09:50:00Z', completedAt,
    checkSuite: { workflowRun: { workflow: { name: 'CI' } } },
  });

  it('carries exactly the pinned list projection, in order', () => {
    expect(Object.keys(ghRowFromGraphqlPr(node(1)))).toEqual([...LIST_PR_JSON_FIELDS]);
  });

  it('maps the plain fields the merger reads', () => {
    const pr = mapPr(ghRowFromGraphqlPr(node(7, 'me', { isDraft: true, reviewDecision: 'APPROVED', autoMergeRequest: { enabledAt: 't' }, isCrossRepository: true })));
    expect(pr).toMatchObject({
      number: 7, title: 't7', labels: ['merge-throughput'], isDraft: true, headRefName: 'echo/7', headRefOid: 'sha7', baseRefName: 'main',
      reviewDecision: 'APPROVED', createdAt: '2026-11-01T00:00:00Z', mergeable: 'MERGEABLE', autoMergeArmed: true, authorLogin: 'me', isCrossRepository: true,
    });
  });

  it('all workflow checks green reads SUCCESS (the workflow name survives the flattening)', () => {
    expect(mapPr(ghRowFromGraphqlPr(node(1, 'me', contexts([run('Unit', 'COMPLETED', 'SUCCESS')])))).statusRollup).toBe('SUCCESS');
  });

  it('an unfinished check reads PENDING (GraphQL null conclusion becomes gh\'s empty string)', () => {
    const row = ghRowFromGraphqlPr(node(1, 'me', contexts([run('Unit', 'IN_PROGRESS', null, null)])));
    const entry = (row.statusCheckRollup as Array<{ conclusion: string; completedAt: string; startedAt: string }>)[0];
    expect(entry.conclusion).toBe('');
    // gh printed an unset time as Go's zero time, never null.
    expect(entry.completedAt).toBe(GH_ZERO_TIME);
    expect(entry.startedAt).toBe('2026-11-13T09:50:00Z');
    expect(mapPr(row).statusRollup).toBe('PENDING');
  });

  it('a failed check reads FAILURE and is listed with its completion time', () => {
    const pr = mapPr(ghRowFromGraphqlPr(node(1, 'me', contexts([run('Unit', 'COMPLETED', 'SUCCESS'), run('E2E', 'COMPLETED', 'FAILURE')]))));
    expect(pr.statusRollup).toBe('FAILURE');
    expect(pr.failingChecks).toEqual([{ name: 'E2E', completedAt: Date.parse('2026-11-13T10:00:00Z') }]);
  });

  it('only a commit status (no workflow check) still reads as no checks run', () => {
    const pr = mapPr(ghRowFromGraphqlPr(node(1, 'me', contexts([{ __typename: 'StatusContext', context: 'Vercel', state: 'SUCCESS', createdAt: '2026-11-13T10:00:00Z' }]))));
    expect(pr.statusRollup).toBe(NO_CHECKS_ROLLUP);
  });

  it('no rollup at all reads as no checks run; a bot author keeps gh\'s app/ prefix', () => {
    const row = ghRowFromGraphqlPr(node(1, 'me', { commits: { nodes: [] }, author: { __typename: 'Bot', login: 'dependabot' } }));
    expect(mapPr(row).statusRollup).toBe(NO_CHECKS_ROLLUP);
    expect(mapPr(row).authorLogin).toBe('app/dependabot');
  });
});


describe('exact handoff target lookup', () => {
  const response = (n: unknown, viewer: unknown = 'me') => ({ code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: viewer }, repository: { pullRequest: n } } }) });
  it('reads exactly one authenticated-author open main target without paging the discovery list', async () => {
    const calls: string[][] = [];
    const row = await readHandoffPrRow(async (args) => { calls.push(args); return response({ ...node(3714), state: 'OPEN' }); }, 'o/r', 3714);
    expect(row?.number).toBe(3714); expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual(expect.arrayContaining(['number=3714', `query=${HANDOFF_PR_QUERY}`]));
    expect(HANDOFF_PR_QUERY).toContain('pullRequest(number: $number)');
  });
  it.each([
    ['other author', { author: { login: 'other' } }], ['wrong number', { number: 3715 }],
    ['closed', { state: 'CLOSED' }], ['merged', { state: 'MERGED' }], ['other base', { baseRefName: 'release' }],
    ['fork', { isCrossRepository: true }], ['unknown repository', { isCrossRepository: null }],
    ['unknown draft', { isDraft: null }], ['unknown title', { title: null }], ['unknown labels', { labels: null }],
    ['unknown head', { headRefOid: null }],
  ])('does not project %s as an eligible exact target', async (_name, over) => {
    expect(await readHandoffPrRow(async () => response({ ...node(3714), state: 'OPEN', ...over }), 'o/r', 3714)).toBeNull();
  });
  it('asks once more at once after a failed read, and never a third time', async () => {
    const failed = { code: 1, stdout: '', stderr: 'i/o timeout' };
    const run = async (answers: Array<typeof failed>) => {
      const calls: string[][] = [];
      const row = await readHandoffPrRow(async (args) => { calls.push(args); return answers[calls.length - 1] ?? response({ ...node(9999), state: 'OPEN' }); }, 'o/r', 3714).catch(() => 'failed' as const);
      return { row, calls };
    };
    const recovered = await run([failed, response({ ...node(3714), state: 'OPEN' })]);
    expect(recovered.row).toMatchObject({ number: 3714 });
    expect(recovered.calls).toHaveLength(2); expect(recovered.calls[1]).toEqual(recovered.calls[0]);
    const twice = await run([failed, failed]);
    expect(twice.row).toBe('failed'); expect(twice.calls).toHaveLength(2);
    // A real answer is final, also when it says the change is closed.
    const closed = await run([response({ ...node(3714), state: 'CLOSED' })]);
    expect(closed.row).toBeNull(); expect(closed.calls).toHaveLength(1);
  });
  it('returns absent and fails closed on unreadable API responses', async () => {
    expect(await readHandoffPrRow(async () => response(null), 'o/r', 3714)).toBeNull();
    await expect(readHandoffPrRow(async () => response(node(3714), null), 'o/r', 3714)).rejects.toThrow();
    await expect(readHandoffPrRow(async () => ({ code: 1, stdout: '', stderr: 'error' }), 'o/r', 3714)).rejects.toThrow();
    await expect(readHandoffPrRow(async () => ({ code: 0, stdout: '{}', stderr: '' }), 'o/r', 3714)).rejects.toThrow();
  });
});


describe('check contexts are validated before normalization (watcher paging r2, 2026-12-13 Pacific)', () => {
  const withChecks = (nodes: unknown[], number = 2) => node(number, 'me', { commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes } } } }] } } as Partial<GqlOpenPrListNode>);
  const run = (over: Record<string, unknown> = {}) => ({
    __typename: 'CheckRun', name: 'Unit', status: 'COMPLETED', conclusion: 'SUCCESS', startedAt: '2026-11-13T09:50:00Z',
    completedAt: '2026-11-13T10:00:00Z', checkSuite: { workflowRun: { workflow: { name: 'CI' } } }, ...over,
  });
  const status = (over: Record<string, unknown> = {}) => ({ __typename: 'StatusContext', context: 'Vercel', state: 'SUCCESS', createdAt: '2026-11-13T10:00:00Z', ...over });
  const without = (o: Record<string, unknown>, key: string) => { const c = { ...o }; delete c[key]; return c; };

  it.each([
    ['a finished green run', run()],
    ['a pending run: null conclusion, null times', run({ status: 'IN_PROGRESS', conclusion: null, startedAt: null, completedAt: null })],
    ['a queued run', run({ status: 'QUEUED', conclusion: null, startedAt: null, completedAt: null })],
    ['a check not made by Actions (null workflow run)', run({ checkSuite: { workflowRun: null } })],
    ['a finished failing run', run({ conclusion: 'FAILURE' })],
    ['a commit status', status()],
    ['a pending commit status', status({ state: 'PENDING' })],
  ])('accepts %s', (_name, ctx) => {
    expect(checkContextProblem(ctx)).toBeNull();
    expect(openPrNodeProblem(withChecks([ctx]))).toBeNull();
  });

  it.each([
    ['a null entry', null],
    ['an unknown variant', { __typename: 'CheckSuite', name: 'x' }],
    ['no variant at all', without(run(), '__typename')],
    ['a completed run without its conclusion key', without(run(), 'conclusion')],
    ['a completed run with a null conclusion', run({ conclusion: null })],
    ['a completed run with an empty conclusion', run({ conclusion: '' })],
    ['a completed run with an unknown conclusion', run({ conclusion: 'GREEN' })],
    ['a run without a name', without(run(), 'name')],
    ['a run with an unknown status', run({ status: 'DONE' })],
    ['a run without startedAt', without(run(), 'startedAt')],
    ['a run with an unparseable completedAt', run({ completedAt: 'later' })],
    ['a run without its check suite', without(run(), 'checkSuite')],
    ['a suite without its workflowRun key', run({ checkSuite: {} })],
    ['a workflow run without its workflow', run({ checkSuite: { workflowRun: {} } })],
    ['a workflow without a name', run({ checkSuite: { workflowRun: { workflow: {} } } })],
    ['a status without its context', without(status(), 'context')],
    ['a status with an unknown state', status({ state: 'GREEN' })],
    ['a status with a null state', status({ state: null })],
    ['a status with an unparseable creation time', status({ createdAt: 't' })],
  ])('refuses %s, on the node as a whole', (_name, ctx) => {
    expect(checkContextProblem(ctx)).not.toBeNull();
    expect(openPrNodeProblem(withChecks([run(), ctx]))).toMatch(/^check context \(/);
  });

  it('a malformed completed run cannot read as Actions SUCCESS: the listing fails instead of normalizing it', async () => {
    // Without validation, ghRowFromGraphqlPr turns the missing conclusion into '' and deriveRollup read SUCCESS.
    const bad = without(run(), 'conclusion');
    expect(mapPr(ghRowFromGraphqlPr(withChecks([bad]))).statusRollup).toBe('SUCCESS');
    await expect(listOpenPrRowsPaged(pagedGh([page([node(1), withChecks([bad])], null)]).exec, 'o/r'))
      .rejects.toThrow(/page 1: unreadable PR node #2 \(check context \(CheckRun\.conclusion\)\)/);
  });

  it('earlier eligible pages, then a corrupt check on a later page: the whole listing fails, no rows, no stats', async () => {
    const nodes: unknown[] = Array.from({ length: 59 }, (_, i) => node(i + 1));
    nodes.push(withChecks([run(), null], 60));
    const stats: OpenPrListStats[] = [];
    await expect(listOpenPrRowsPaged(pagedGh(listing(nodes)).exec, 'o/r', (s) => stats.push(s)))
      .rejects.toThrow(/^gh pr list failed: page 4: unreadable PR node #60 \(check context \(null or not an object\)\)/);
    expect(stats).toEqual([]);
  });

  it("someone else's corrupt check also fails the listing (validated before the author filter)", async () => {
    const other = node(2, 'someone-else', { commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [{ __typename: 'Mystery' }] } } } }] } } as Partial<GqlOpenPrListNode>);
    await expect(listOpenPrRowsPaged(pagedGh([page([node(1), other], null)]).exec, 'o/r')).rejects.toThrow(/unknown check type/);
  });

  it('valid checks on every page list normally, with their real rollups', async () => {
    const nodes = [withChecks([run()], 1), withChecks([run({ status: 'IN_PROGRESS', conclusion: null, completedAt: null })], 2), withChecks([status()], 3)];
    const rows = await listOpenPrRowsPaged(pagedGh(listing(nodes)).exec, 'o/r');
    expect(rows.map((r) => mapPr(r).statusRollup)).toEqual(['SUCCESS', 'PENDING', NO_CHECKS_ROLLUP]);
  });
});
