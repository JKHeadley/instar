// safe-fs-allow: caller owns temporary home cleanup via SafeFsExecutor.
/**
 * Real production watcher, deps and routes over a repository with more than 100 open PRs on
 * main (watcher paging, 2026-12-13 Pacific: #4661 ranked 155 of 155 and the first-100 listing
 * never saw it). Only GitHub (a paged `gh api graphql` fake with real cursors, serving GitHub's
 * real node projection), the clock and the merge process are replaced. Verify requests go to a
 * REAL LocalVerifyService (`request(pr, …)`, wired as server.ts wires it: asked for by hand only on a main that is unknown),
 * built over instrumented seams: prView, isPrOpen and baseHead each count their own calls, so
 * the GitHub reads a request costs before its dedupe and queue check are measured, by kind,
 * apart from the listing's GraphQL pages. Another suite holds the machine, so nothing starts:
 * admitted work stays queued and the real queue cap (ten) fills naturally, then refuses.
 */
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { buildGreenPrDeps, buildGuardLatchStore, type GreenPrWiringOpts } from '../../src/monitoring/greenPrAutomergeWiring.js';
import { GreenPrAutoMerger, mainOnlyUnknown, type LocalVerifyHook } from '../../src/monitoring/GreenPrAutoMerger.js';
import { OPEN_PR_LIST_PAGE_SIZE } from '../../src/monitoring/greenPrOpenPrList.js';
import { LocalVerifyService, type LocalVerifyServiceSeams, type PrView } from '../../src/localVerify/LocalVerifyService.js';
import { createRoutes, type RouteContext } from '../../src/server/routes.js';

export const PAGING_LOGIN = 'EchoOfDawn';
export const PAGING_OPEN_PRS = 155;

export interface PagingFixtureOpts {
  /** PR numbers holding a passing local verify record at their CURRENT head. Default: [155]. */
  verified?: number[];
  /** PR numbers whose record is for an older head (a stale record). */
  staleRecord?: number[];
  /** PR numbers carrying the `hold` label. */
  held?: number[];
  /** A machine that has just taken the lead: what its own main record says (null: it has none yet). Default: healthy. */
  newLeader?: { mainRecord: Record<string, unknown> | null };
  /** GitHub's list of statuses for a PR's current head, newest first. Default: an answer that is no list. */
  statuses?: Record<number, unknown[]>;
}

export type PagingFault = 'http-502' | 'rate-limit' | 'loop-cursor' | 'viewer-change' | 'malformed-node' | 'conflicting-duplicate' | 'corrupt-check' | 'null-check';
/** GitHub reads the real Local Verify request made, by seam (each one remote call in production). */
export interface VerifySeamReads { prView: number; isPrOpen: number; baseHead: number }


export function watcherPagingFixture(home: string, o: PagingFixtureOpts = {}) {
  const stateDir = path.join(home, '.instar'); fs.mkdirSync(stateDir, { recursive: true });
  const verified = new Set(o.verified ?? [PAGING_OPEN_PRS]);
  const stale = new Set(o.staleRecord ?? []);
  const held = new Set(o.held ?? []);
  const merged = new Set<number>();
  /** Pushes per PR: each moves the PR's head. */
  const pushes = new Map<number, number>();
  const headOf = (n: number): string => (n + (pushes.get(n) ?? 0) * 100_000).toString(16).padStart(40, 'a');
  // Mixed authors and drafts: every 4th PR is someone else's, every 7th of ours is a draft.
  const own = (n: number): boolean => n % 4 !== 0;
  const node = (n: number) => ({
    number: n, state: 'OPEN', title: `change ${n}`, labels: { nodes: held.has(n) ? [{ name: 'hold' }] : [] },
    isDraft: own(n) && n % 7 === 0 && !verified.has(n), headRefName: own(n) ? `echo/change-${n}` : `other/change-${n}`, headRefOid: headOf(n),
    baseRefName: 'main', baseRefOid: 'b'.repeat(40), mergeable: 'MERGEABLE', author: { __typename: 'User', login: own(n) ? PAGING_LOGIN : 'someone-else' },
    isCrossRepository: false, autoMergeRequest: null, reviewDecision: null,
    createdAt: new Date(Date.UTC(2026, 9, 1) + n * 60_000).toISOString(), updatedAt: new Date(Date.UTC(2026, 9, 2) + n * 60_000).toISOString(),
    commits: { nodes: [] },
  });
  const open = (): number[] => Array.from({ length: PAGING_OPEN_PRS }, (_, i) => i + 1).filter((n) => !merged.has(n));
  /** Pages (1-based) to answer with a failure, and how. */
  const faults = new Map<number, PagingFault>();
  const calls: string[][] = [], attempts: Array<{ pr: number; headRefOid: string }> = [];
  let listPages = 0, directReads = 0;
  const clock = { t: Date.UTC(2026, 11, 13, 8, 0, 0) };
  const ghExec = async (args: string[]) => {
    calls.push(args);
    if (args[0] === 'api' && args[1] === 'user') return { code: 0, stdout: `${PAGING_LOGIN}\n`, stderr: '' };
    if (args[0] === 'api' && args[1] === 'graphql') {
      const direct = args.find((a) => a.startsWith('number='));
      if (direct) {
        directReads++;
        const n = Number(direct.slice('number='.length));
        return { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: PAGING_LOGIN }, repository: { pullRequest: merged.has(n) ? null : node(n) } } }) };
      }
      listPages++;
      const cursor = args.find((a) => a.startsWith('endCursor='))?.slice('endCursor='.length);
      const index = cursor ? Number(cursor.slice(1)) : 0;
      const fault = faults.get(index + 1);
      if (fault === 'http-502') return { code: 1, stdout: '', stderr: 'HTTP 502: 502 Bad Gateway' };
      if (fault === 'rate-limit') return { code: 1, stdout: '', stderr: 'HTTP 403: API rate limit exceeded for user' };
      const numbers = open();
      const nodes: Array<Record<string, unknown>> = numbers.slice(index * OPEN_PR_LIST_PAGE_SIZE, (index + 1) * OPEN_PR_LIST_PAGE_SIZE).map(node);
      // A node missing a field GitHub always sends, or a repeat of the previous page's last PR
      // whose hold label changed between the two reads.
      if (fault === 'malformed-node') { const last = { ...nodes[nodes.length - 1] }; delete last.isDraft; nodes[nodes.length - 1] = last; }
      // A finished Actions run with no conclusion (it would normalize to '' and read SUCCESS), or a null check entry.
      if (fault === 'corrupt-check' || fault === 'null-check') {
        const ctx = fault === 'null-check' ? null : { __typename: 'CheckRun', name: 'unit', status: 'COMPLETED', startedAt: '2026-12-13T07:00:00Z',
          completedAt: '2026-12-13T07:10:00Z', checkSuite: { workflowRun: { workflow: { name: 'CI' } } } };
        nodes[nodes.length - 1] = { ...nodes[nodes.length - 1], commits: { nodes: [{ commit: { statusCheckRollup: { contexts: { nodes: [ctx] } } } }] } };
      }
      if (fault === 'conflicting-duplicate' && index > 0) {
        const prev = node(numbers[index * OPEN_PR_LIST_PAGE_SIZE - 1]);
        nodes[0] = { ...prev, labels: { nodes: [{ name: 'hold' }] } };
      }
      const hasNextPage = (index + 1) * OPEN_PR_LIST_PAGE_SIZE < numbers.length;
      const endCursor = !hasNextPage ? null : fault === 'loop-cursor' ? 'p1' : `p${index + 1}`;
      const viewer = fault === 'viewer-change' ? 'someone-else' : PAGING_LOGIN;
      return { code: 0, stderr: '', stdout: JSON.stringify({ data: { viewer: { login: viewer }, repository: { pullRequests: { pageInfo: { hasNextPage, endCursor }, nodes } } } }) };
    }
    const listed = Object.keys(o.statuses ?? {}).find((n) => args[0] === 'api' && String(args[1]).endsWith(`/commits/${headOf(Number(n))}/statuses?per_page=100`));
    if (listed) return { code: 0, stdout: JSON.stringify(o.statuses![Number(listed)]), stderr: '' };
    if (args[0] === 'pr' && args[1] === 'view') {
      const n = Number(args[2]);
      const row = node(n);
      return { code: 0, stderr: '', stdout: JSON.stringify({ ...row, state: merged.has(n) ? 'MERGED' : 'OPEN', labels: row.labels.nodes }) };
    }
    if (args[0] === 'api' && String(args[1]).includes('/contents/.github/CODEOWNERS')) return { code: 0, stdout: '', stderr: '' };
    if (args[0] === 'api' && String(args[1]).includes('/files')) return { code: 0, stdout: 'src/x.ts\n', stderr: '' };
    return { code: 0, stdout: '{}', stderr: '' };
  };
  const alerts: { id: string; summary: string }[] = [], clears: string[] = [];
  const opts: GreenPrWiringOpts = { repoPath: home, safeMergePath: path.join(home, 'safe-merge.mjs'), stateDir, machineId: 'm_paging',
    repo: 'JKHeadley/instar', agentNamespace: 'echo', expectedGhLogin: PAGING_LOGIN, mergeTimeoutMs: 1_500_000,
    mergeKillGraceMs: 60_000, holdsLease: () => true, leaseEpoch: () => 1, postAttentionAggregate: async () => {},
    listAttention: {
      upsertAttentionItem: async (item) => { alerts.push(item); },
      clearAttentionCondition: ({ id }) => { clears.push(id); },
    },
    auditPath: path.join(home, 'logs/green-pr-automerge.jsonl'), ghExec, now: () => clock.t };
  const latches = buildGuardLatchStore(opts), deps = buildGreenPrDeps(opts, latches);
  deps.runner = { probeContract: async () => ({ ok: true, version: 2 }), reapOrphan: async () => ({ reaped: false }),
    run: async (a) => { attempts.push(a); merged.add(a.pr); return { outcome: 'merged', confirmedMerged: true }; } };
  const watcher = new GreenPrAutoMerger(deps, { agentNamespace: 'echo', repo: opts.repo, enabled: true, expectedGhLogin: PAGING_LOGIN });
  // The real Local Verify service the production watcher calls, over instrumented seams.
  const lvStateDir = path.join(home, 'lv');
  fs.mkdirSync(path.join(lvStateDir, 'state', 'local-verify'), { recursive: true });
  const mainRecord = o.newLeader ? o.newLeader.mainRecord : {
    v: 1, machineId: 'm_paging', state: 'healthy', redHead: null, lastGreenHead: null, reason: 'green', updatedAt: '2026-12-13T00:00:00.000Z',
  };
  if (mainRecord) fs.writeFileSync(path.join(lvStateDir, 'state', 'local-verify', 'main-health.json'), JSON.stringify(mainRecord));
  const seamReads: VerifySeamReads = { prView: 0, isPrOpen: 0, baseHead: 0 };
  /** PRs GitHub reports closed to Local Verify's own reads (closed after the listing was read). */
  const closedRemote = new Set<number>();
  let prViewThrows = false;
  let pid = 7000;
  const spawned: number[] = [];
  const seams: LocalVerifyServiceSeams = {
    // Not async: a throwing read rejects request() itself (the watcher's verify-request-failed path).
    prView: (n: number): Promise<PrView | null> => {
      seamReads.prView++;
      if (prViewThrows) throw new Error('gh unavailable');
      const row = node(n);
      return Promise.resolve({ author: { login: row.author.login }, isCrossRepository: row.isCrossRepository, headRefName: row.headRefName,
        headRefOid: row.headRefOid, baseRefName: row.baseRefName, baseRefOid: row.baseRefOid, mergeable: 'MERGEABLE',
        title: row.title, body: '', files: [{ path: 'src/x.ts' }], labels: row.labels.nodes });
    },
    isPrOpen: async (n) => { seamReads.isPrOpen++; return !merged.has(n) && !closedRemote.has(n); },
    baseHead: async () => { seamReads.baseHead++; return 'b'.repeat(40); },
    spawnRun: () => { const p = ++pid; spawned.push(p); return { pid: p, exited: new Promise(() => {}) }; },
    isGroupAlive: (g) => spawned.includes(g),
    killGroup: () => {},
    readProcessArgs: async () => null,
    // Another suite holds this machine (the backlog case): nothing is dispatched, so the service's
    // own pre-start reads (base refresh, still-open check) never run and every counted read is a
    // request's own. Admitted entries stay queued and the real cap refuses the rest.
    foreignSuiteHolders: () => [{ pid: 1 }],
    suiteCapacity: () => 1,
    now: () => clock.t,
    setTimer: () => {},
  };
  const verifyService = new LocalVerifyService({
    repo: opts.repo, stateDir: lvStateDir, agentHome: home, expectedGhLogin: PAGING_LOGIN, operatorGhLogin: null,
    verifierVersion: '1.0.0', nodePath: '/usr/bin/node', mainEntry: path.join(home, 'runVerifyMain.js'),
    remoteUrl: 'https://github.com/JKHeadley/instar.git', machineId: 'm_paging', nodeVersion: 'v24',
    protectedList: ['.github/'], baseEnv: { PATH: '/usr/bin' },
  }, seams);
  const verifyRequests: number[] = [];
  const verifyResults: Array<{ pr: number; result: unknown }> = [];
  const verifyHook: LocalVerifyHook = { effectiveFloor: () => 'local', mainHealth: () => (o.newLeader ? verifyService.mainHealth().state : 'healthy'),
    mainState: () => verifyService.mainHealth(),
    hasRecord: (pr, candidate, base) => base === 'main' && ((verified.has(pr) && candidate === headOf(pr)) || (stale.has(pr) && candidate === headOf(pr + 1000))),
    // Exactly the production binding (server.ts): the real service's request.
    requestVerify: async (pr, at) => {
      verifyRequests.push(pr);
      const result = await verifyService.request(pr, { explicit: at !== undefined && mainOnlyUnknown(verifyService.mainHealth()) && verifyService.getRecord(pr, at.head, at.base) === null });
      verifyResults.push({ pr, result });
      return result;
    } };
  watcher.attachLocalVerify(verifyHook);
  const app = express(); app.use(express.json()); app.use(createRoutes({
    config: { projectName: 'paging', projectDir: home, stateDir, port: 0 } as never,
    sessionManager: { listRunningSessions: () => [] } as never, state: { getJobState: () => null, getSession: () => null } as never,
    greenPrAutoMerger: watcher, guardLatchStore: latches, startTime: new Date(),
  } as unknown as RouteContext));
  const auditLines = (): Array<Record<string, unknown>> => {
    try { return fs.readFileSync(opts.auditPath, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); }
    catch { /* @silent-fallback-ok: no audit file yet means no lines */ return []; }
  };
  return {
    alerts, clears, watcher, app, deps, attempts, calls, verifyRequests, verifyResults, verifyService, verifyHook, auditLines, headOf,
    listPages: () => listPages, directReads: () => directReads, clock,
    /** Copy of the per-seam read counts so far. */
    seamReads: (): VerifySeamReads => ({ ...seamReads }),
    /** All GitHub reads the real request made (prView + isPrOpen + baseHead). */
    verifyReads: () => seamReads.prView + seamReads.isPrOpen + seamReads.baseHead,
    /** Make Local Verify's PR read throw (request() rejects), or stop throwing. */
    failVerifyReads: (on: boolean) => { prViewThrows = on; },
    /** GitHub now reports the PR closed to Local Verify (it closed after the listing was read). */
    closeRemote: (pr: number) => { closedRemote.add(pr); },
    verify: (pr: number) => { verified.add(pr); },
    push: (pr: number) => { pushes.set(pr, (pushes.get(pr) ?? 0) + 1); },
    isMerged: (pr: number) => merged.has(pr),
    /** Add or remove the `hold` label (a held PR is listed but never ready for a verify). */
    hold: (pr: number) => { held.add(pr); },
    unhold: (pr: number) => { held.delete(pr); },
    fault: (page: number, kind: PagingFault) => { faults.set(page, kind); },
    clearFaults: () => faults.clear(),
  };
}
