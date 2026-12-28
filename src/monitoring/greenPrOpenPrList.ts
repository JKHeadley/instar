/**
 * The auto-merger's open-PR listing, read a small GraphQL page at a time.
 *
 * `gh pr list --limit 100 --json ...statusCheckRollup` asks GitHub for 100 PRs a page with every
 * PR's checks. At 60 authored open PRs (102 open in the repo) that single page outran GitHub's
 * ~10 s GraphQL budget: every tick failed with HTTP 502, the breaker opened, and a verified PR
 * sat unmerged (2026-11-13 04:55-06:10 PST). Pages of OPEN_PR_LIST_PAGE_SIZE stay well inside
 * that budget. The same fault was fixed for Local Verify's reconciler in PR 3130.
 *
 * Each PR is returned in the row shape `gh pr list --json LIST_PR_JSON_FIELDS` printed, so
 * `mapPr` and everything downstream is unchanged.
 */

// RULE 3: EXEMPT — reads typed fields from GitHub's GraphQL API (check status and conclusion enums); it matches no terminal, CLI or provider output text.

export type GhExecResult = { stdout: string; stderr: string; code: number };
export type GhExecFn = (args: string[]) => Promise<GhExecResult>;

/**
 * PRs per GraphQL page (each PR carries up to 100 check contexts). Measured 2026-11-13 at 25 a
 * page: 0.7 to 6.1 s a page against GitHub's ~10 s budget, so 15 leaves room for a loaded GitHub.
 */
export const OPEN_PR_LIST_PAGE_SIZE = 15;
/**
 * Hard stop on pages read in one listing (600 open PRs on main). Past it the read fails; it is
 * never cut short silently. There is no row limit: the old `--limit 100` stopped discovery at the
 * 100th authored PR, so on 2026-12-13 (Pacific) #4661 (155th of 155) was never seen while #3922 was the
 * 100th. Every page is now read, and the page cap is the only bound.
 */
export const OPEN_PR_LIST_MAX_PAGES = 40;

type ListProblem = 'GitHub request failed' | 'incomplete pull request details' | 'conflicting copies of a pull request' | 'inconsistent or unreadable page';
/** Only the coordinates and fixed classification are safe for the hub. The message can contain gh stderr. */
export class OpenPrListError extends Error {
  constructor(message: string, readonly page: number, readonly problem: ListProblem, readonly pr?: number) {
    super(message);
  }
}

/** What one complete listing read: kept for the audit line, so a listing's cost is visible. */
export interface OpenPrListStats {
  /** GraphQL pages read (one `gh api graphql` call each). */
  pages: number;
  /** Distinct open PRs on main across all pages, any author. */
  prsSeen: number;
  /** Of those, the authenticated account's (the rows returned). */
  authored: number;
  /** Nodes repeated across a page boundary with the same identity, dropped. */
  duplicates: number;
}

const OPEN_PR_NODE_FIELDS = `
        number title isDraft headRefName headRefOid baseRefName baseRefOid mergeable reviewDecision createdAt updatedAt isCrossRepository
        labels(first: 50) { nodes { name } }
        author { __typename login }
        autoMergeRequest { enabledAt }
        commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 100) {
          nodes {
            __typename
            ... on StatusContext { context state createdAt }
            ... on CheckRun { name status conclusion startedAt completedAt checkSuite { workflowRun { workflow { name } } } }
          }
        } } } } }
`;

export const OPEN_PR_LIST_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    pullRequests(first: ${OPEN_PR_LIST_PAGE_SIZE}, after: $endCursor, states: OPEN, baseRefName: "main", orderBy: {field: CREATED_AT, direction: ASC}) {
      pageInfo { hasNextPage endCursor }
      nodes {
${OPEN_PR_NODE_FIELDS}
      }
    }
  }
}`;


/** Exact green handoffs are not discovery: read one current target beyond the bounded list. */
export const HANDOFF_PR_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  viewer { login }
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) { state ${OPEN_PR_NODE_FIELDS} }
  }
}`;

/** What `gh` prints for a time GitHub has not set (an unfinished check's completedAt). */
export const GH_ZERO_TIME = '0001-01-01T00:00:00Z';

interface GqlContext {
  __typename?: string;
  context?: string | null; state?: string | null; createdAt?: string | null;
  name?: string | null; status?: string | null; conclusion?: string | null;
  startedAt?: string | null; completedAt?: string | null;
  checkSuite?: { workflowRun?: { workflow?: { name?: string | null } | null } | null } | null;
}
export interface GqlOpenPrListNode {
  number: number;
  title?: string | null; isDraft?: boolean | null; headRefName?: string | null; headRefOid?: string | null;
  baseRefName?: string | null; baseRefOid?: string | null; mergeable?: string | null; reviewDecision?: string | null; createdAt?: string | null; updatedAt?: string | null;
  isCrossRepository?: boolean | null;
  labels?: { nodes?: Array<{ name?: string | null } | null> | null } | null;
  author?: { __typename?: string; login?: string | null } | null;
  autoMergeRequest?: { enabledAt?: string | null } | null;
  commits?: { nodes?: Array<{ commit?: { statusCheckRollup?: { contexts?: { nodes?: Array<GqlContext | null> | null } | null } | null } | null } | null> | null } | null;
}
interface GqlOpenPrListPage {
  data?: {
    viewer?: { login?: string | null } | null;
    repository?: { pullRequests?: {
      pageInfo?: { hasNextPage?: boolean | null; endCursor?: string | null } | null;
      nodes?: Array<GqlOpenPrListNode | null> | null;
    } | null } | null;
  } | null;
  errors?: unknown[];
}

/** One GraphQL PR node as the row `gh pr list --json LIST_PR_JSON_FIELDS` printed. */
export function ghRowFromGraphqlPr(n: GqlOpenPrListNode): Record<string, unknown> {
  const contexts = n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.contexts?.nodes ?? [];
  const statusCheckRollup = contexts
    .filter((c): c is GqlContext => !!c && typeof c === 'object')
    .map((c) => c.__typename === 'CheckRun'
      // `gh pr list` flattens the workflow name, prints an unfinished conclusion as '' and an
      // unset time as Go's zero time; keep each so every consumer reads what it read before.
      ? { __typename: 'CheckRun', name: c.name ?? '', status: c.status ?? '', conclusion: c.conclusion ?? '',
          startedAt: c.startedAt ?? GH_ZERO_TIME, completedAt: c.completedAt ?? GH_ZERO_TIME,
          workflowName: c.checkSuite?.workflowRun?.workflow?.name ?? '' }
      : { __typename: 'StatusContext', context: c.context ?? '', state: c.state ?? '', startedAt: c.createdAt ?? null });
  return {
    number: n.number,
    title: n.title ?? '',
    labels: (n.labels?.nodes ?? []).filter((l): l is { name?: string | null } => !!l).map((l) => ({ name: l.name ?? '' })),
    isDraft: n.isDraft === true,
    headRefName: n.headRefName ?? '',
    headRefOid: n.headRefOid ?? '',
    baseRefName: n.baseRefName ?? '',
    ...(typeof n.baseRefOid === 'string' && n.baseRefOid ? { baseRefOid: n.baseRefOid } : {}),
    mergeable: n.mergeable ?? 'UNKNOWN',
    statusCheckRollup,
    autoMergeRequest: n.autoMergeRequest ?? null,
    reviewDecision: n.reviewDecision ?? '',
    createdAt: n.createdAt ?? '',
    updatedAt: n.updatedAt ?? '',
    // `gh pr list` reports a bot author as `app/<login>`; keep that shape.
    author: n.author?.login ? { login: n.author.__typename === 'Bot' ? `app/${n.author.login}` : n.author.login } : null,
    isCrossRepository: n.isCrossRepository === true,
  };
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Why one listed PR node is not the complete projection the query asked for, or null when it is.
 * Checked BEFORE any default, author filter or dedupe, so a missing field never quietly becomes
 * "no labels", "not a draft" or "someone else's PR". Follows GitHub's GraphQL nullability:
 * fields GitHub declares non-null must be present and typed; `author` (null for a deleted
 * account), `reviewDecision`, `autoMergeRequest` and a commit's `statusCheckRollup` may be
 * null, but the key itself must be present (a missing key is a broken response, not a null).
 * `labels` is nullable in the schema but is the hold input: a null connection cannot prove a
 * PR is not held, so it is refused.
 */
export function openPrNodeProblem(n: unknown): string | null {
  if (!isObj(n)) return 'not an object';
  if (!Number.isSafeInteger(n.number) || (n.number as number) < 1) return 'number';
  for (const k of ['title', 'headRefName', 'headRefOid', 'baseRefName', 'baseRefOid', 'mergeable', 'createdAt'] as const) {
    if (!isStr(n[k])) return k;
  }
  for (const k of ['headRefName', 'headRefOid', 'baseRefName', 'baseRefOid', 'mergeable'] as const) {
    if (!(n[k] as string)) return k;
  }
  if (!Number.isFinite(Date.parse(n.createdAt as string))) return 'createdAt';
  if (typeof n.isDraft !== 'boolean') return 'isDraft';
  if (typeof n.isCrossRepository !== 'boolean') return 'isCrossRepository';
  if (!('reviewDecision' in n) || (n.reviewDecision !== null && !isStr(n.reviewDecision))) return 'reviewDecision';
  if (!('author' in n)) return 'author';
  if (n.author !== null && (!isObj(n.author) || !isStr(n.author.login) || !n.author.login || !isStr(n.author.__typename))) return 'author';
  if (!('autoMergeRequest' in n) || (n.autoMergeRequest !== null && !isObj(n.autoMergeRequest))) return 'autoMergeRequest';
  const labels = n.labels;
  if (!isObj(labels) || !Array.isArray(labels.nodes) || labels.nodes.some((l) => !isObj(l) || !isStr(l.name))) return 'labels';
  const commits = n.commits;
  if (!isObj(commits) || !Array.isArray(commits.nodes)) return 'commits';
  for (const c of commits.nodes) {
    if (!isObj(c) || !isObj(c.commit) || !('statusCheckRollup' in c.commit)) return 'commits';
    const rollup = c.commit.statusCheckRollup;
    if (rollup === null) continue;
    if (!isObj(rollup) || !isObj(rollup.contexts) || !Array.isArray(rollup.contexts.nodes)) return 'statusCheckRollup';
    for (const ctx of rollup.contexts.nodes) {
      const problem = checkContextProblem(ctx);
      if (problem) return `check context (${problem})`;
    }
  }
  return null;
}

/** GitHub's StatusState enum (a commit status). */
const STATUS_STATES = new Set(['ERROR', 'EXPECTED', 'FAILURE', 'PENDING', 'SUCCESS']);
/** GitHub's CheckStatusState enum (a check run's progress). */
const CHECK_STATUSES = new Set(['COMPLETED', 'IN_PROGRESS', 'PENDING', 'QUEUED', 'REQUESTED', 'WAITING']);
/** GitHub's CheckConclusionState enum (a finished check run's result). */
const CHECK_CONCLUSIONS = new Set(['ACTION_REQUIRED', 'CANCELLED', 'FAILURE', 'NEUTRAL', 'SKIPPED', 'STALE', 'STARTUP_FAILURE', 'SUCCESS', 'TIMED_OUT']);
const isTime = (v: unknown): boolean => isStr(v) && Number.isFinite(Date.parse(v));
const nullableTime = (o: Record<string, unknown>, k: string): boolean => k in o && (o[k] === null || isTime(o[k]));

/**
 * Why one check-rollup entry is not a complete StatusContext or CheckRun, or null when it is.
 * Checked on every page BEFORE normalization (ghRowFromGraphqlPr turns a missing conclusion into
 * '' and a missing workflow into ''), so malformed data can never read as a finished, passing
 * Actions check. Nullability follows GitHub's schema: a StatusContext's context, state and
 * createdAt are non-null; a CheckRun's name and status are non-null, its conclusion is null
 * or a known value (null is legitimate while it has not COMPLETED; a COMPLETED run needs one), its startedAt
 * and completedAt may be null, its checkSuite is non-null, and the suite's workflowRun may be
 * null (a check not made by Actions). Each nullable key must still be present.
 */
export function checkContextProblem(c: unknown): string | null {
  if (!isObj(c)) return 'null or not an object';
  if (c.__typename === 'StatusContext') {
    if (!isStr(c.context) || !c.context) return 'StatusContext.context';
    if (!isStr(c.state) || !STATUS_STATES.has(c.state)) return 'StatusContext.state';
    if (!isTime(c.createdAt)) return 'StatusContext.createdAt';
    return null;
  }
  if (c.__typename === 'CheckRun') {
    if (!isStr(c.name) || !c.name) return 'CheckRun.name';
    if (!isStr(c.status) || !CHECK_STATUSES.has(c.status)) return 'CheckRun.status';
    if (!('conclusion' in c)) return 'CheckRun.conclusion';
    if (c.conclusion !== null && (!isStr(c.conclusion) || !CHECK_CONCLUSIONS.has(c.conclusion))) return 'CheckRun.conclusion';
    if (c.status === 'COMPLETED' && c.conclusion === null) return 'CheckRun.conclusion (completed without one)';
    if (!nullableTime(c, 'startedAt')) return 'CheckRun.startedAt';
    if (!nullableTime(c, 'completedAt')) return 'CheckRun.completedAt';
    if (!isObj(c.checkSuite) || !('workflowRun' in c.checkSuite)) return 'CheckRun.checkSuite';
    const run = c.checkSuite.workflowRun;
    if (run !== null) {
      if (!isObj(run) || !isObj(run.workflow) || !isStr(run.workflow.name)) return 'CheckRun.workflowRun';
    }
    return null;
  }
  return 'unknown check type';
}

/**
 * The authenticated account's open PRs on main, oldest first, every page read.
 * Throws on any failed or unreadable page: a partial list is never returned as the whole list
 * (the caller's tick-failed breaker and its fail-toward-not-merging depend on that). Beyond
 * per-page reading it also refuses a listing it cannot prove complete and consistent: the
 * viewer changing between pages, a page larger than asked for, a page that claims a next page
 * but holds no PRs, a cursor already followed (no progress), any PR node missing a field the
 * query asked for (openPrNodeProblem, checked on every node before filtering), or one PR number
 * listed twice with any eligibility input different. A PR repeated identically across a page
 * boundary is kept once. Any refusal throws before a row is returned: nothing acts on part of
 * a listing.
 */
export async function listOpenPrRowsPaged(
  exec: GhExecFn,
  repo: string,
  onComplete?: (stats: OpenPrListStats) => void,
): Promise<Array<Record<string, unknown>>> {
  const [owner, name] = String(repo).split('/');
  if (!owner || !name) throw new Error('gh pr list failed: repo is not owner/name');
  const rows: Array<Record<string, unknown>> = [];
  /** PR number -> the full row (and author type) of its first listing. */
  const seen = new Map<number, string>();
  const followed = new Set<string>();
  let viewer: string | null = null;
  let duplicates = 0;
  let cursor: string | null = null;
  for (let page = 1; page <= OPEN_PR_LIST_MAX_PAGES; page++) {
    const fail = (why: string, problem: ListProblem = 'inconsistent or unreadable page', pr?: number) =>
      new OpenPrListError(`gh pr list failed: page ${page}: ${why}`, page, problem, pr);
    const args = ['api', 'graphql', '-F', `owner=${owner}`, '-F', `name=${name}`, '-f', `query=${OPEN_PR_LIST_QUERY}`];
    if (cursor) args.push('-F', `endCursor=${cursor}`);
    let r: GhExecResult;
    try {
      // One failed request must not throw away every page already read: the same read-only page is
      // asked for once more. A page GitHub did answer is never asked again, whatever it says.
      r = await exec(args).catch((): GhExecResult => ({ code: 1, stdout: '', stderr: '' }));
      if (r.code !== 0) r = await exec(args);
    } catch (error) {
      // Keep a diagnostic category without copying an arbitrary exception into the alert or log.
      const text = error instanceof Error ? error.message : '';
      const code = isObj(error) ? error.code : undefined;
      const cause = typeof code === 'string' && /^(ENOTFOUND|EAI_AGAIN|ETIMEDOUT|ECONNRESET|ECONNREFUSED|ENOENT|EACCES)$/.test(code)
        ? code : /timed? ?out/i.test(text) ? 'timeout' : /authenti|unauthorized/i.test(text) ? 'authentication' : 'unknown cause';
      throw fail(`GitHub request failed (${cause})`, 'GitHub request failed');
    }
    if (r.code !== 0) throw fail(String(r.stderr).slice(0, 200), 'GitHub request failed');
    let parsed: GqlOpenPrListPage;
    try { parsed = JSON.parse(r.stdout) as GqlOpenPrListPage; }
    catch { throw fail('unparseable output'); }
    const pageViewer = parsed?.data?.viewer?.login;
    const conn = parsed?.data?.repository?.pullRequests;
    if (parsed?.errors?.length || typeof pageViewer !== 'string' || !pageViewer || !conn || !Array.isArray(conn.nodes)
      || typeof conn.pageInfo?.hasNextPage !== 'boolean') {
      throw fail('unreadable GraphQL page');
    }
    if (viewer === null) viewer = pageViewer;
    else if (pageViewer !== viewer) throw fail('the signed-in account changed between pages');
    if (conn.nodes.length > OPEN_PR_LIST_PAGE_SIZE) throw fail(`more than ${OPEN_PR_LIST_PAGE_SIZE} PRs on one page`);
    for (const n of conn.nodes) {
      const problem = openPrNodeProblem(n);
      if (problem) {
        const pr = isObj(n) && typeof n.number === 'number' && Number.isSafeInteger(n.number) && n.number > 0 ? n.number : undefined;
        throw fail(`unreadable PR node${pr ? ` #${pr}` : ''} (${problem})`, 'incomplete pull request details', pr);
      }
      const node = n as GqlOpenPrListNode;
      // Every eligibility input (author, hold labels, draft, cross-repo, title, refs, review,
      // mergeability, auto-merge, checks) is compared: a PR repeated across a page boundary
      // must be the same row both times, or the listing is not one consistent read.
      const row = ghRowFromGraphqlPr(node);
      // A comment between two pages moves this time and nothing that matters here.
      const identity = JSON.stringify([node.author?.__typename ?? null, { ...row, updatedAt: '' }]);
      const prior = seen.get(node.number);
      if (prior !== undefined) {
        if (prior !== identity) throw fail(`PR #${node.number} listed twice with different contents`, 'conflicting copies of a pull request', node.number);
        duplicates++;
        continue;
      }
      seen.set(node.number, identity);
      // `--author @me`: ownership is by author, as before. A null author (a deleted account) is
      // a real answer and is never the viewer.
      if (node.author?.login !== viewer) continue;
      rows.push(row);
    }
    if (conn.pageInfo.hasNextPage !== true) {
      try { onComplete?.({ pages: page, prsSeen: seen.size, authored: rows.length, duplicates }); }
      catch { /* @silent-fallback-ok: the stats line is observability only; the complete list is still returned */ }
      return rows;
    }
    const next = conn.pageInfo.endCursor;
    if (typeof next !== 'string' || !next) throw fail('next page has no cursor');
    if (conn.nodes.length === 0) throw fail('an empty page claims a next page');
    if (next === cursor || followed.has(next)) throw fail('the next-page cursor repeats one already followed');
    followed.add(next);
    cursor = next;
  }
  throw new Error(`gh pr list failed: more than ${OPEN_PR_LIST_MAX_PAGES} pages of open PRs`);
}

/** Same authenticated-author scope as discovery, with current open/main state proven directly. */
export async function readHandoffPrRow(exec: GhExecFn, repo: string, pr: number): Promise<Record<string, unknown> | null> {
  const parts = String(repo).split('/');
  if (parts.length !== 2 || !parts[0] || !parts[1] || !Number.isSafeInteger(pr) || pr < 1) throw new Error('handoff PR read: invalid target');
  const args = ['api', 'graphql', '-F', `owner=${parts[0]}`, '-F', `name=${parts[1]}`, '-F', `number=${pr}`, '-f', `query=${HANDOFF_PR_QUERY}`];
  let r = await exec(args);
  // One more read at once, while the line still waits for this landing: after a failed read the next run starts on a main that is about to move.
  if (r.code !== 0) r = await exec(args);
  if (r.code !== 0) throw new Error('handoff PR read failed');
  const data = JSON.parse(r.stdout) as { errors?: unknown[]; data?: { viewer?: { login?: unknown }; repository?: { pullRequest?: (GqlOpenPrListNode & { state?: unknown }) | null } | null } };
  const viewer = data.data?.viewer?.login;
  if (data.errors?.length || typeof viewer !== 'string' || !viewer || !data.data?.repository) throw new Error('handoff PR read: unreadable response');
  const node = data.data.repository.pullRequest;
  if (!node) return null;
  if (node.number !== pr || node.state !== 'OPEN' || node.baseRefName !== 'main' || node.author?.login !== viewer
    || node.isCrossRepository !== false || typeof node.isDraft !== 'boolean' || typeof node.title !== 'string'
    || typeof node.headRefName !== 'string' || !node.headRefName || typeof node.headRefOid !== 'string' || !node.headRefOid
    || !Array.isArray(node.labels?.nodes) || node.labels.nodes.some((label) => !label || typeof label.name !== 'string')) return null;
  return ghRowFromGraphqlPr(node);
}
