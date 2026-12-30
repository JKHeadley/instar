/**
 * greenPrAutomergeWiring — builds the real gh / fs / lease / latch dependencies
 * for the GreenPrAutoMerger (green-pr-automerge-enforcement). Extracted from
 * server.ts so the dependency construction is itself unit-testable (Testing
 * Integrity: wiring-integrity tests prove deps are real, not nulls/no-ops).
 *
 * Repo-gated: the watcher only runs in the dev/maintainer environment where an
 * analyzable instar git repo AND scripts/safe-merge.mjs are present. On a plain
 * npm install both are absent → the server constructs nothing → routes 503.
 *
 * All gh goes through `execFile` (no shell). The list query is pinned oldest-first
 * server-side. Identity (R4) is `gh api user`. Audit is one JSONL line per
 * transition. State is per-machine (machine-local BY DESIGN).
 *
 * RULE 3.1 RATIONALE
 *   Criticality: high — these adapters surface the PR/identity/code-owner
 *                state the merge watcher acts on.
 *   Frequency:   per-tick (≤ once per ~10-minute interval).
 *   Stability:   stable — every read uses `gh ... --json`/`gh api --jq`
 *                STRUCTURED output, never regex over human gh text.
 *   Fallback:    a failing/unparseable list call THROWS (→ the watcher's
 *                tick-failed canary feeds the breaker); codeOwnedPaths failure →
 *                `unverifiable:true` (→ skip, never merge); identity unresolved →
 *                skip. Every path fails toward NOT merging.
 *   Verdict:     deterministic; safe-merge re-verifies at act time, so a misread
 *                here can only cause a refusal, never an unintended merge.
 */

import { extractRulesetReviewPolicy, parseCodeowners, codeOwnedFiles, codeOwnerApprovedAtHead } from '../../scripts/local-verify-floor.mjs';
import { independentReviewProblem, isTracePath } from '../../scripts/lib/instar-dev-trace.mjs';
import fs from 'node:fs';
import path from 'node:path';

import { LOCAL_VERIFY_STATUS_CONTEXT } from '../localVerify/statusProjection.js';
import { isInstarSourceCheckout, mayLeadTestLine, type LeadAtStart } from '../localVerify/leadEligibility.js';
import {
  createAuthenticatedGhExec,
  createAuthenticatedGitHubCliRuntimeResolver,
  type AuthenticatedGitHubCliRuntime,
} from '../core/githubRuntime.js';
import { installedSafeMergePath } from '../core/installedSafeMerge.js';
import { DegradationReporter } from './DegradationReporter.js';
import { GuardLatchStore, type GuardLatchEntry, type LeadStateGate } from './GuardLatchStore.js';
import { MergeLeadHandover } from './MergeLeadHandover.js';
import type { AgentStopFacts } from './agentStopRelease.js';
import { GitHubReadJournal, journaledGhExec } from './githubReadJournal.js';
import { DefaultMergeRunner } from './MergeRunner.js';
import type { AttentionObservation } from '../messaging/TelegramAdapter.js';
import { OpenPrListError, listOpenPrRowsPaged, readHandoffPrRow } from './greenPrOpenPrList.js';
import {
  type GreenPrAutoMergerDeps,
  type GreenPrState,
  type CodeOwnedPathsVerdict,
  type IndependentReviewVerdict,
  freshState,
} from './GreenPrAutoMerger.js';
import { latestRunPerCheck, failingChecksFromRollup, FAILING_CONCLUSIONS, NO_CHECKS_ROLLUP, agentOwnership, type PrSummary } from './greenPrLogic.js';

/**
 * The verifier's protected list (local-verify `protectedList`): a PR touching these
 * is recorded `protectedPath`, which the local floor admits only with an independent
 * second-pass review (spec local-verify-merge-authority.md). The watcher itself no
 * longer routes these to the operator (directive 2026-10-22); only CODEOWNERS-owned
 * files wait for the operator, through GitHub's code-owner review.
 */
export const PROTECTED_PATH_PREFIXES = [
  '.github/',
  'scripts/safe-merge.mjs',
  'src/monitoring/GreenPrAutoMerger.ts',
  'src/monitoring/MergeRunner.ts',
  'src/monitoring/GuardLatchStore.ts',
  'src/monitoring/MergeLeadHandover.ts',
  'src/monitoring/greenPrLogic.ts',
  'scripts/latest-run-per-check.mjs',
  'src/core/installedSafeMerge.ts',
  'src/monitoring/floorDriftCanary.ts',
  'src/monitoring/greenPrAutomergeWiring.ts',
  // audit-convergence-enforcement §3: an audit-report PR gets a human eye instead
  // of auto-merging (the ADV-3 shape≠depth mitigation), AND the validator's own
  // enforcing machinery is protected from being neutered by an auto-merged PR
  // (adversarial-R4 finding-2 — same precedent as protecting safe-merge above).
  // (This is the ARM-TIME protection — the common case: a PR opened WITH the audit
  // report is routed to the operator. The adversarial arm-then-push TOCTOU hardening
  // — the gather() re-check + re-adoption — ships as a tracked follow-up: ACT-1192.)
  'docs/audits/',
  'scripts/write-audit-convergence.mjs',
  'scripts/audit-secret-patterns.mjs',
  'tests/unit/audit-convergence-reports.test.ts',
];
/** Gate scripts the floor contexts execute (extend, never shrink). */
export const PROTECTED_GATE_SCRIPTS = [
  'scripts/safe-merge.mjs',
];

/**
 * The `--json` fields `gh pr view` / `gh pr list` accept (gh 2.97.0, `gh pr view
 * --json` with no field list prints this set). A field outside it makes gh print
 * `Unknown JSON field: "<name>"` and exit 1 — which `refetchPr` used to read as
 * "the PR vanished", so EVERY pull request audited `skipped:vanished` and the
 * watcher armed nothing (2026-10-24, PR #2334 sat green and unmerged: the list
 * carried `mergeCommitOid`; the real field is `mergeCommit`, an object with
 * `.oid`). The unit test pins every projection in this file to this set, so a
 * field drift fails a test instead of silently nulling every PR.
 */
export const GH_PR_JSON_FIELDS: readonly string[] = [
  'additions', 'assignees', 'author', 'autoMergeRequest', 'baseRefName', 'baseRefOid', 'body',
  'changedFiles', 'closed', 'closedAt', 'closingIssuesReferences', 'comments', 'commits', 'createdAt',
  'deletions', 'files', 'fullDatabaseId', 'headRefName', 'headRefOid', 'headRepository',
  'headRepositoryOwner', 'id', 'isCrossRepository', 'isDraft', 'labels', 'latestReviews',
  'maintainerCanModify', 'mergeCommit', 'mergeStateStatus', 'mergeable', 'mergedAt', 'mergedBy',
  'milestone', 'number', 'potentialMergeCommit', 'projectCards', 'projectItems', 'reactionGroups',
  'reviewDecision', 'reviewRequests', 'reviews', 'state', 'statusCheckRollup', 'title', 'updatedAt', 'url',
];

/** gh's exact answer for a pull request number that does not exist; nothing looser counts as absent. */
export const GH_PR_NOT_FOUND = /^GraphQL: Could not resolve to a PullRequest with the number of \d+\./m;
/** The `refetchPr` projection (act-time pre-arm gate + armed-episode reconciliation read). */
export const REFETCH_PR_JSON_FIELDS: readonly string[] = [
  'title', 'labels', 'isDraft', 'headRefOid', 'baseRefOid', 'baseRefName', 'state', 'mergeCommit', 'autoMergeRequest',
  // Belt-and-braces for the watcher's nudge of a verified PR listed as UNKNOWN: a direct
  // read makes GitHub compute mergeability; requesting the field makes that explicit.
  'mergeable',
];

/** The agent-stop condition's candidate read (green-pr-agent-stop-release). */
export const AGENT_STOP_PR_JSON_FIELDS: readonly string[] = [
  'number', 'body', 'state', 'mergedAt', 'baseRefName', 'mergeCommit',
];

/**
 * The `listOpenPrs` projection: the keys of every row the paged listing (greenPrOpenPrList) returns,
 * in order. `baseRefOid` follows `baseRefName`: the paged listing refuses a node without a base
 * commit, so every listed row carries it (ghRowFromGraphqlPr omits it only for a partial node).
 */
export const LIST_PR_JSON_FIELDS: readonly string[] = [
  'number', 'title', 'labels', 'isDraft', 'headRefName', 'headRefOid', 'baseRefName', 'baseRefOid', 'mergeable',
  'statusCheckRollup', 'autoMergeRequest', 'reviewDecision', 'createdAt', 'updatedAt',
  // merge-line-author-eligibility: ownership by author on a same-repo head.
  'author', 'isCrossRepository',
];

const UNKNOWN_JSON_FIELD_RE = /Unknown JSON field:\s*"([^"]+)"/i;
const reportedUnknownJsonFields = new Set<string>();

/**
 * A non-zero `gh ... --json` exit whose stderr names an unknown field is a FIELD
 * DRIFT (our projection vs the installed gh), never a fact about the PR. Surface
 * it loudly — once per field per process — through the degradation reporter and
 * the wiring logger; the caller still fails toward NOT merging (returns null).
 */
export function reportUnknownGhJsonField(
  stderr: string,
  seam: string,
  logger?: (msg: string) => void,
  report: (event: Parameters<DegradationReporter['report']>[0]) => void = (e) => DegradationReporter.getInstance().report(e),
): string | null {
  const field = UNKNOWN_JSON_FIELD_RE.exec(stderr ?? '')?.[1] ?? null;
  if (!field) return null;
  const msg = `[green-pr-automerge] gh rejected the --json field "${field}" in ${seam}; every PR reads as vanished until the projection is fixed (gh: ${stderr.trim().split('\n')[0]})`;
  if (reportedUnknownJsonFields.has(field)) return field;
  reportedUnknownJsonFields.add(field);
  try { logger?.(msg); } catch { /* @silent-fallback-ok: a logger failure must not hide the degradation report below */ }
  try {
    report({
      feature: `GreenPrAutoMerger.${seam}.unknownJsonField`,
      primary: `gh ${seam} read with the projection this build ships`,
      fallback: 'the read returns null — the watcher audits skipped:vanished and arms/merges nothing',
      reason: `Why: the installed gh does not know the --json field "${field}" (field drift between the wiring and gh).`,
      impact: 'Green PRs are never armed or merged until the projection matches the installed gh.',
    });
  } catch { /* @silent-fallback-ok: the reporter may be unconfigured in tests; the logger line above already carried the field */ }
  return field;
}

/**
 * The two paths the watcher is built from (ACT-150):
 *  - `repoPath` — the server's working directory, looked at only for the
 *    source-checkout marker (every read goes to GitHub);
 *  - `safeMergePath` — the INSTALLED safe-merge that ships with the running
 *    server, never the checkout's copy. The checkout can sit on any branch with
 *    uncommitted edits (2026-10-22: an old branch, 279 uncommitted changes and a
 *    pre-local-verify safe-merge, which the watcher then spawned). Spec:
 *    local-verify-merge-authority.md §2.
 */
export function resolveGreenPrPaths(cwd: string, installed: () => string = installedSafeMergePath): { repoPath: string; safeMergePath: string } {
  return { repoPath: cwd, safeMergePath: installed() };
}

/**
 * The watcher runs only on a machine that may lead the test line (an instar source
 * checkout, or the lead at start with test machines: localVerify/leadEligibility.ts)
 * AND only when the safe-merge it will run (the installed copy) exists. The checkout's
 * own safe-merge is a marker here, never the script that runs.
 */
export function isAnalyzableGreenPrRepo(repoPath: string, safeMergePath: string, lead?: LeadAtStart): boolean {
  try {
    return mayLeadTestLine(repoPath, lead) && fs.existsSync(safeMergePath);
  } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */
    return false;
  }
}

/**
 * The one agent the operator-token phase allows (docs/specs/green-pr-automerge-fleet-rung.md).
 * The parent design (green-pr-automerge-enforcement.md) calls the operator-token phase
 * "the single-dev-agent phase" and requires a scoped GitHub App credential "before any
 * second agent is armed". `developmentAgent` is a per-agent flag, not one agent, so the
 * single agent is pinned here. Widening it is the scoped GitHub App change.
 */
export const GREEN_PR_OPERATOR_TOKEN_AGENT = 'echo';

/**
 * Who may run the merge watcher (maturation fleet rung, 2026-12-18). The switch is on
 * by default for every agent; the watcher is built only for the pinned development agent
 * in an instar checkout. Everywhere else it is not built (routes 503).
 */
export type GreenPrBootDecision = 'build' | 'no-repo' | 'not-development-agent' | 'not-authorized-agent';
export function greenPrBootDecision(input: { analyzableRepo: boolean; developmentAgent: unknown; agentNamespace: string }): GreenPrBootDecision {
  if (!input.analyzableRepo) return 'no-repo';
  if (input.developmentAgent !== true) return 'not-development-agent';
  if (input.agentNamespace !== GREEN_PR_OPERATOR_TOKEN_AGENT) return 'not-authorized-agent';
  return 'build';
}

/** The boot log line for a watcher that is not built (kept out of server.ts: TS2563 size limit). */
export function greenPrInertLine(decision: Exclude<GreenPrBootDecision, 'build'>): string {
  if (decision === 'no-repo') return '  GreenPrAutoMerge enabled in config but no analyzable instar repo + safe-merge found — staying inert';
  return '  GreenPrAutoMerge on, but until a scoped GitHub App credential exists merging runs only on the single development agent — staying inert';
}

/**
 * Whether a built watcher starts, and its boot log line. On by default for every agent
 * (fleet rung), but arming is a per-agent act: when the ONLY configuration issue is an
 * empty expectedGhLogin the agent was never armed, which is inert, not an error.
 */
export function greenPrStartOutcome(m: {
  invariantOk: boolean;
  configurationOk: boolean;
  configurationIssues: readonly string[];
  invariantReason?: string | null;
}): { start: boolean; level: 'green' | 'dim' | 'red'; message: string } {
  if (m.invariantOk && m.configurationOk) {
    return { start: true, level: 'green', message: '  GreenPrAutoMerger enabled (auto-merges green self-authored PRs — Phase 7 machinery)' };
  }
  if (!m.invariantOk) {
    return { start: false, level: 'red', message: `  GreenPrAutoMerger NOT started — timeout invariant violated: ${m.invariantReason}` };
  }
  if (m.configurationIssues.length === 1 && m.configurationIssues[0] === 'expectedGhLogin is empty') {
    return { start: false, level: 'dim', message: '  GreenPrAutoMerge on but not armed for this agent (no expectedGhLogin) — staying inert' };
  }
  return { start: false, level: 'red', message: `  GreenPrAutoMerger NOT started — configuration invalid: ${m.configurationIssues.join(', ')}` };
}

/** Does any changed file touch a protected path (the verifier's protectedPath flag)? */
export function diffTouchesProtected(files: string[]): boolean {
  return files.some((f) => PROTECTED_PATH_PREFIXES.some((p) => f === p || f.startsWith(p)));
}

export interface GreenPrWiringOpts {
  repoPath: string;
  safeMergePath: string;
  stateDir: string;
  machineId: string;
  repo: string;
  agentNamespace: string;
  /** merge-line-author-eligibility: the agent's GitHub login (ownership by author for holds). */
  expectedGhLogin?: string;
  mergeTimeoutMs: number;
  mergeKillGraceMs: number;
  /**
   * mergerunner-auto-arm-handoff. The two runner-path fields threaded into
   * MergeRunnerConfig: `mergeStrategy` ('auto' default | 'admin') selects
   * --auto vs --admin; `armTimeoutMs` is the --auto spawn deadline (60s).
   */
  mergeStrategy?: 'auto' | 'admin';
  armTimeoutMs?: number;
  /** Lease accessors (single-machine: () => true / () => 0). */
  holdsLease: () => boolean;
  leaseEpoch: () => number;
  /** Merged peer guard-latch view (single-machine: () => []). */
  readPeerLatches?: () => GuardLatchEntry[];
  /** What this machine knows about the stops of the machine that led before it. */
  leadState?: LeadStateGate;
  /** Replication writer (optional). */
  journal?: { emitGuardLatch: (d: Record<string, unknown>) => void };
  /** Dedicated hub condition for incomplete discovery. */
  listAttention?: {
    upsertAttentionItem(item: AttentionObservation): Promise<unknown>;
    clearAttentionCondition(match: { id: string }, resolution: string, options: { reconcile: true }): unknown;
  };
  postAttentionAggregate: (lines: string[]) => Promise<void>;
  auditPath: string;
  now?: () => number;
  logger?: (msg: string) => void;
  /** Test seam: override the gh exec. */
  ghExec?: (args: string[]) => Promise<{ stdout: string; stderr: string; code: number }>;
  /** Test seam: where a gh `--json` field drift is reported (default: DegradationReporter). */
  reportDegradation?: (event: Parameters<DegradationReporter['report']>[0]) => void;
  /** Test seam: explicit GitHub runtime shared by reads and safe-merge. */
  githubRuntime?: () => AuthenticatedGitHubCliRuntime;
}

/** Resolve the watcher-owned branch prefix without conflating it with identity. */
export function resolveGreenPrAgentNamespace(
  configured: unknown,
  projectName: unknown,
): string {
  if (typeof configured === 'string' && configured.trim()) return configured.trim();
  if (typeof projectName === 'string' && projectName.trim()) return projectName.trim();
  return 'agent';
}

const LEAD_STATE_NOTICE = 'green-pr-automerge:lead-state-unknown';

/** The slice of LocalVerifyService the handover uses; absent until that service is built. */
export interface HandoverHolds {
  operatorQueue(): { held: Array<{ pr: number; reason: string }> } | null;
  operatorHold(a: { pr: number; by: string; reason: string }): Promise<{ ok: boolean }>;
  operatorMergeMarker(pr: number): string | null;
  operatorRelease(a: { pr: number; by: string; removeMarker?: () => Promise<boolean> }): Promise<{ ok: boolean; code?: string }>;
}

/**
 * Stops and held changes move with the lead (MergeLeadHandover). Built on every machine of a line with
 * test machines, also on one that only helps: it has to note who leads BEFORE it takes over. Null
 * without test machines: then no other machine can have led.
 */
export function buildMergeLeadHandover(o: {
  peers: unknown;
  repoPath: string;
  stateDir: string;
  machineId: string;
  lease: () => { holdsLease(): boolean; currentEpoch(): number; currentLease(): { holder: string } | null } | null;
  store: () => GuardLatchStore | null;
  service: () => HandoverHolds | null;
  /** Takes the title mark a hold set here off GitHub; without it a hold with a mark is not ended. */
  watcher: () => { removeHold(pr: number, marker: string): Promise<{ ok: boolean }> } | null;
  auditPath: string;
  /** The operator's notice list, and the address of a dashboard page; absent = no notice. */
  attention?: () => Pick<NonNullable<GreenPrWiringOpts['listAttention']>, 'upsertAttentionItem' | 'clearAttentionCondition'> | null;
  dashboardLink?: () => string | null;
}): MergeLeadHandover | null {
  if (!Array.isArray(o.peers) || o.peers.length === 0) return null;
  return new MergeLeadHandover({
    stateDir: o.stateDir,
    machineId: o.machineId,
    mustKnow: !isInstarSourceCheckout(o.repoPath),
    leading: () => o.lease()?.holdsLease() ?? true,
    epoch: () => o.lease()?.currentEpoch() ?? 0,
    holder: () => o.lease()?.currentLease()?.holder ?? null,
    store: o.store,
    holdsRead: () => o.service() !== null,
    holds: () => {
      const svc = o.service();
      if (!svc || svc.operatorQueue() === null) return null;
      return {
        list: () => svc.operatorQueue()?.held ?? [],
        hold: async (pr, by, reason) => (await svc.operatorHold({ pr, by, reason })).ok,
        release: async (pr, by) => {
          // Only the machine that set the hold knows the mark it put into the title: this is the one moment it can go.
          const marker = svc.operatorMergeMarker(pr);
          const r = await svc.operatorRelease({ pr, by, ...(marker ? { removeMarker: async () => (await o.watcher()?.removeHold(pr, marker))?.ok === true } : {}) });
          return r.ok || r.code === 'not-held';
        },
      };
    },
    tell: (why) => {
      const to = o.attention?.();
      if (!to) return;
      try {
        if (why === null) { to.clearAttentionCondition({ id: LEAD_STATE_NOTICE }, 'the state is known or merging was turned back on', { reconcile: true }); return; }
        const link = o.dashboardLink?.();
        void to.upsertAttentionItem({
          id: LEAD_STATE_NOTICE, category: 'degradation', priority: 'HIGH', sourceContext: 'green-pr-automerge',
          title: 'Finished changes wait for you',
          summary: 'The computer that runs the tests failed and another one took over. It cannot tell whether merging had been stopped, so it merges nothing. Nothing is lost.\n'
            + `If you did not stop merging, open ${link ? `${link} ` : 'Development in the dashboard '}and tap "Turn auto-merge back on" (it asks for your PIN). If the first computer comes back, this settles itself.`,
        } as AttentionObservation).catch(() => { /* @silent-fallback-ok: the Needs-you row on the dashboard shows the same */ });
      } catch { /* @silent-fallback-ok: the Needs-you row on the dashboard shows the same */ }
    },
    audit: (e) => {
      try { fs.appendFileSync(o.auditPath, `${JSON.stringify({ ts: new Date().toISOString(), kind: 'green-pr-automerge', ...e })}\n`); }
      catch { /* @silent-fallback-ok: the audit row is observability; the verdict does not depend on it */ }
    },
  });
}

/** Build the GuardLatchStore for this install. */
export function buildGuardLatchStore(opts: GreenPrWiringOpts): GuardLatchStore {
  return new GuardLatchStore({
    stateDir: opts.stateDir,
    machineId: opts.machineId,
    journal: opts.journal as never,
    leaseEpoch: opts.leaseEpoch,
    readPeerEntries: opts.readPeerLatches,
    leadState: opts.leadState,
    now: opts.now ? () => new Date(opts.now!()) : undefined,
    logger: opts.logger,
  });
}

/** Real GitHub reads behind an agent stop's release condition. A failed read is never "met". */
export function buildAgentStopFacts(opts: GreenPrWiringOpts): AgentStopFacts {
  const exec = opts.ghExec ?? createAuthenticatedGhExec({
    stateDir: opts.stateDir,
    resolveRuntime: opts.githubRuntime ?? createAuthenticatedGitHubCliRuntimeResolver({ stateDir: opts.stateDir }),
  });
  return {
    mergedPrsCiting: async (marker) => {
      const r = await exec(['pr', 'list', '--repo', opts.repo, '--state', 'merged', '--limit', '5', '--search', `"${marker}" in:body`, '--json', AGENT_STOP_PR_JSON_FIELDS.join(',')]);
      if (r.code !== 0) return null;
      try {
        const rows = JSON.parse(r.stdout) as Array<Record<string, unknown>>;
        if (!Array.isArray(rows)) return null;
        return rows.map((row) => ({
          number: Number(row.number),
          body: typeof row.body === 'string' ? row.body : '',
          state: String(row.state ?? ''),
          mergedAt: typeof row.mergedAt === 'string' ? row.mergedAt : null,
          baseRefName: String(row.baseRefName ?? ''),
          mergeCommitOid: typeof (row.mergeCommit as { oid?: unknown } | null)?.oid === 'string' ? (row.mergeCommit as { oid: string }).oid : null,
        }));
      } catch { /* @silent-fallback-ok: an unparseable read is never "met" */ return null; }
    },
    commitInReleaseTag: async (commit, version) => {
      if (!/^[0-9a-f]{7,64}$/i.test(commit) || !/^\d+\.\d+\.\d+$/.test(version)) return 'unreadable';
      const r = await exec(['api', `repos/${opts.repo}/compare/${commit}...v${version}`, '--jq', '.status']);
      if (r.code !== 0) return 'unreadable';
      const status = r.stdout.trim();
      if (status === 'ahead' || status === 'identical') return 'contained';
      if (status === 'behind' || status === 'diverged') return 'not-contained';
      return 'unreadable';
    },
  };
}

/** Build the full GreenPrAutoMerger deps (real gh adapters). */
export function buildGreenPrDeps(opts: GreenPrWiringOpts, latches: GuardLatchStore): GreenPrAutoMergerDeps {
  const githubRuntime = opts.githubRuntime
    ?? createAuthenticatedGitHubCliRuntimeResolver({ stateDir: opts.stateDir });
  const rawExec = opts.ghExec ?? createAuthenticatedGhExec({
    stateDir: opts.stateDir,
    resolveRuntime: githubRuntime,
  });
  const now = opts.now ?? (() => Date.now());
  // Every failed gh call leaves one journal line with a fixed category, its time and its place in a
  // failing streak; the first success after a streak says so. Record only: answers are unchanged.
  // (`audit` is declared below; the journal only writes once a call has run.)
  const readJournal = new GitHubReadJournal('merge-watcher', { now, audit: (e) => audit({ kind: 'green-pr-automerge', ...e }) });
  const exec = journaledGhExec(rawExec, readJournal, now);

  const runner = new DefaultMergeRunner(
    {
      stateDir: opts.stateDir,
      repo: opts.repo,
      safeMergePath: opts.safeMergePath,
      mergeTimeoutMs: opts.mergeTimeoutMs,
      mergeKillGraceMs: opts.mergeKillGraceMs,
      expectedContractVersion: 2,
      resolveGitHubEnv: () => {
        try {
          return githubRuntime().env;
        } catch { /* @silent-fallback-ok: missing explicit GitHub identity makes the autonomous act path refuse */
          return null;
        }
      },
      // mergerunner-auto-arm-handoff M2: the runner selects --auto vs --admin and
      // the auto-path deadline from these (config → GreenPrAutoMergerConfig →
      // buildGreenPrDeps → MergeRunnerConfig). Defaults keep the arm path.
      mergeStrategy: opts.mergeStrategy ?? 'auto',
      armTimeoutMs: opts.armTimeoutMs ?? 60_000,
    },
    {
      confirmMerged: async (pr, repo) => {
        const r = await exec(['pr', 'view', String(pr), '--repo', repo, '--json', 'state,mergedAt']);
        if (r.code !== 0) return false;
        try { const j = JSON.parse(r.stdout); return j.state === 'MERGED' || !!j.mergedAt; } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ return false; }
      },
      prState: async (pr, repo) => {
        const r = await exec(['pr', 'view', String(pr), '--repo', repo, '--json', 'state']);
        if (r.code !== 0) return 'UNKNOWN';
        try { return String(JSON.parse(r.stdout).state ?? 'UNKNOWN'); } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ return 'UNKNOWN'; }
      },
      logger: opts.logger,
    },
  );

  const audit = (event: Record<string, unknown>): void => {
    try {
      const dir = path.dirname(opts.auditPath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.appendFileSync(opts.auditPath, JSON.stringify({ ts: new Date(now()).toISOString(), ...event }) + '\n', { mode: 0o600 });
    } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ /* audit failure is non-fatal */ }
  };

  // The adapter admits the row synchronously, before awaiting delivery. Keep one
  // condition per repository. Reconcile on the first complete read after a restart.
  const id = `green-pr-automerge:list:${opts.repo}`;
  let lastListing: { key: string | null } | undefined;
  function observeListing(failure: { error: unknown } | null): void {
    const error = failure?.error;
    const where = error instanceof OpenPrListError
      ? ` on page ${error.page}${error.pr ? ` at pull request #${error.pr}` : ''}` : '';
    const problem = error instanceof OpenPrListError ? error.problem : 'incomplete listing';
    const key = failure ? problem + where : null;
    if (key === lastListing?.key) return;
    const observation = { key };
    const missed = () => {
      if (lastListing === observation) lastListing = undefined;
      audit({ kind: 'green-pr-automerge', event: 'list-alert-failed', operation: failure ? 'open' : 'clear' });
    };
    try {
      const hub = opts.listAttention;
      if (!hub) {
        if (failure) missed();
        return;
      }
      lastListing = observation;
      if (!failure) {
        hub.clearAttentionCondition({ id }, 'The merge watcher read the entire pull request list again.', { reconcile: true });
        return;
      }
      void hub.upsertAttentionItem({
        id, conditionKey: id, category: 'degradation', priority: 'HIGH', sourceContext: 'green-pr-automerge',
        title: 'The merge watcher could not read the full pull request list',
        summary: `The listing for ${opts.repo} failed${where} (${problem}). The watcher skipped automatic selection for this pass. Check the listing error in the watcher log.`,
      }).catch(missed);
    } catch { missed(); }
  }

  const statePath = path.join(opts.stateDir, 'state', 'green-pr-automerge.json');
  const loadState = (): GreenPrState => {
    try {
      const raw = fs.readFileSync(statePath, 'utf-8');
      const obj = JSON.parse(raw) as GreenPrState;
      return { ...freshState(), ...obj };
    } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ return freshState(); }
  };
  const saveState = (state: GreenPrState): void => {
    try {
      const dir = path.dirname(statePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = statePath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
      fs.renameSync(tmp, statePath);
    } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ /* best-effort */ }
  };

  return {
    holdsLease: opts.holdsLease,
    leaseEpoch: opts.leaseEpoch,
    rulesetReviewPolicy: async () => {
      // The same ruleset read safe-merge's review precheck uses (a non-admin can read it).
      const r = await exec(['api', `repos/${opts.repo}/rules/branches/main`]);
      if (r.code !== 0) throw new Error(`ruleset read failed: ${r.stderr.slice(0, 200)}`);
      return extractRulesetReviewPolicy(JSON.parse(r.stdout));
    },
    verifyFailedBefore: async (headSha) => {
      // The LIST of statuses, newest first: the combined status shows only the last one, and a new leader's own
      // "awaiting-verify" already stands over the red. "failed" is a failed test run; a cut or broken run says "error".
      const r = await exec(['api', `repos/${opts.repo}/commits/${headSha}/statuses?per_page=100`]);
      if (r.code !== 0) return null;
      try {
        const rows = JSON.parse(r.stdout) as Array<{ context?: string; state?: string; description?: string | null; creator?: { login?: string } | null }>;
        const last = rows.find((s) => s.context === LOCAL_VERIFY_STATUS_CONTEXT && s.creator?.login === opts.expectedGhLogin && s.state !== 'pending');
        return last?.state === 'failure' && /^(#\d+ )?failed · /.test(last.description ?? '');
      } catch { /* @silent-fallback-ok: an unreadable answer asks for the test, as before */ return null; }
    },
    listOpenPrs: async () => {
      // Paged (greenPrOpenPrList): the single `gh pr list --limit 100` call with every PR's
      // checks got HTTP 502 from GitHub once enough PRs were open. Rows keep the `gh pr list`
      // shape (LIST_PR_JSON_FIELDS), including autoMergeRequest so gather() still skips an
      // already-armed PR for free. A failed page throws and feeds the tick-failed breaker.
      // Every page is read (no first-100 cutoff); the `list-read` line records each complete
      // listing's cost so a growing open-PR count is visible before it nears the page cap.
      try {
        const rows = await listOpenPrRowsPaged(exec, opts.repo, (s) => audit({
          kind: 'green-pr-automerge', event: 'list-read', pages: s.pages, prs: s.prsSeen, authored: s.authored, duplicates: s.duplicates,
        }));
        const mapped = rows.map(mapPr);
        observeListing(null);
        return mapped;
      } catch (error) {
        observeListing({ error });
        throw error;
      }
    },
    refetchHandoffPr: async (pr) => {
      const row = await readHandoffPrRow(exec, opts.repo, pr);
      return row ? mapPr(row) : null;
    },
    readMainHead: async () => {
      const r = await exec(['api', `repos/${opts.repo}/git/ref/heads/main`]);
      if (r.code !== 0) return null;
      try {
        const sha = JSON.parse(r.stdout)?.object?.sha;
        return typeof sha === 'string' && /^[0-9a-f]{40}$/i.test(sha) ? sha : null;
      } catch { /* @silent-fallback-ok: unreadable live main refuses a proof-bearing handoff */ return null; }
    },
    codeOwnedPaths: async (pr: PrSummary): Promise<CodeOwnedPathsVerdict> => {
      // CODEOWNERS is read at runtime from the PR's base branch on GitHub (the copy GitHub
      // enforces), never the local checkout, which can sit on any branch.
      const unverifiable: CodeOwnedPathsVerdict = { touches: false, files: [], unverifiable: true };
      const base = pr.baseRefName || 'main';
      // One failed GitHub read here used to leave a passing hand-off waiting, and the runs in
      // flight paid for it (#4759, 18 Dec: one failed read cost a full M5 run). So each read gets
      // ONE more try before the answer is 'cannot tell'. A 404 is an answer, not a failure: it is
      // never retried. Still fail-closed: two failures leave the PR waiting, as before.
      const readTwice = async (args: string[]) => {
        const first = await exec(args);
        return first.code === 0 || /HTTP 404/.test(first.stderr) ? first : exec(args);
      };
      const co = await readTwice(['api', `repos/${opts.repo}/contents/.github/CODEOWNERS?ref=${encodeURIComponent(base)}`, '-H', 'Accept: application/vnd.github.raw']);
      let rules: ReturnType<typeof parseCodeowners> = null;
      if (co.code === 0) rules = parseCodeowners(co.stdout);
      else if (/HTTP 404/.test(co.stderr)) rules = []; // no CODEOWNERS on the base: nothing is code-owned
      if (!rules) return unverifiable;
      // Enumerate changed files to exhaustion via the API (paginated).
      const r = await readTwice(['api', `repos/${opts.repo}/pulls/${pr.number}/files`, '--paginate', '--jq', '.[].filename']);
      if (r.code !== 0) return unverifiable;
      const changed = r.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
      const files = codeOwnedFiles(changed, rules);
      // GitHub leaves reviewDecision empty for a ruleset's code-owner review, so an empty
      // decision is answered from the reviews. A read failure leaves the PR waiting.
      let ownerApproved = false;
      if (files.length > 0 && !pr.reviewDecision) {
        const rv = await exec(['api', `repos/${opts.repo}/pulls/${pr.number}/reviews`, '--paginate', '--jq', '.[] | {login: .user.login, state, commitId: .commit_id, submittedAt: .submitted_at}']);
        if (rv.code === 0) {
          try {
            const reviews = rv.stdout.split('\n').map((s) => s.trim()).filter(Boolean).map((l) => JSON.parse(l));
            ownerApproved = codeOwnerApprovedAtHead({ reviewDecision: pr.reviewDecision, files: changed, rules, reviews, headSha: pr.headRefOid });
          } catch { /* @silent-fallback-ok: unparseable reviews count as no approval; the PR keeps waiting and GitHub enforces the rule */ ownerApproved = false; }
        }
      }
      return { touches: files.length > 0, files, protectedFiles: changed.filter((f) => diffTouchesProtected([f])), unverifiable: false, ...(ownerApproved ? { ownerApproved: true } : {}) };
    },
    independentReviewAtHead: async (pr: PrSummary, flaggedPaths: string[]): Promise<IndependentReviewVerdict> => {
      // The changed files that are trace files (added or modified), read AT THE HEAD, so a
      // trace pushed after this head never counts for it. Same judge as the verifier.
      const r = await exec(['api', `repos/${opts.repo}/pulls/${pr.number}/files`, '--paginate', '--jq', '.[] | select(.status != "removed") | .filename']);
      if (r.code !== 0) return { ok: false, unverifiable: true, problem: 'files-unreadable' };
      const raw = async (p: string): Promise<string | null> => {
        const x = await exec(['api', `repos/${opts.repo}/contents/${p}?ref=${pr.headRefOid}`, '-H', 'Accept: application/vnd.github.raw']);
        return x.code === 0 ? x.stdout : null;
      };
      const problems: string[] = [];
      for (const f of r.stdout.split('\n').map((s) => s.trim()).filter(isTracePath)) {
        let trace: unknown = null;
        try { trace = JSON.parse((await raw(f)) ?? ''); } catch { /* @silent-fallback-ok: an unparseable trace counts as no review (the judge names it trace-unparseable) */ trace = null; }
        const art = trace && typeof trace === 'object' ? (trace as { artifactPath?: unknown }).artifactPath : undefined;
        const artifactText = typeof art === 'string' && art ? await raw(art) : null;
        let problem = independentReviewProblem({ trace, flaggedPaths, artifactText });
        if (problem === null) {
          // Bound to the head, as the verifier does: no flagged path may change after
          // the trace's last commit (compare <traceLast>...<head> lists what changed since).
          const last = await exec(['api', `repos/${opts.repo}/commits?sha=${pr.headRefOid}&path=${encodeURIComponent(f)}&per_page=1`, '--jq', '.[0].sha']);
          const traceLast = last.code === 0 ? last.stdout.trim() : '';
          if (!/^[0-9a-f]{40}$/.test(traceLast)) return { ok: false, unverifiable: true, problem: 'trace-commit-unreadable' };
          const cmp = await exec(['api', `repos/${opts.repo}/compare/${traceLast}...${pr.headRefOid}`, '--paginate', '--jq', '.files[]?.filename']);
          if (cmp.code !== 0) return { ok: false, unverifiable: true, problem: 'review-binding-unreadable' };
          const since = new Set(cmp.stdout.split('\n').map((x) => x.trim()).filter(Boolean));
          // GitHub's compare lists at most 300 files; a list that long may hide a flagged path.
          if (since.size >= 300) return { ok: false, unverifiable: true, problem: 'review-binding-truncated' };
          const stale = flaggedPaths.filter((x) => since.has(x));
          problem = stale.length ? `flagged-changed-after-trace:${stale.slice(0, 3).join(',')}` : null;
        }
        if (problem === null) return { ok: true, unverifiable: false };
        problems.push(`${f}: ${problem}`);
      }
      return { ok: false, unverifiable: false, problem: problems[0] ?? 'no-trace-in-pr' };
    },
    refetchPr: async (pr: number) => {
      // Widened (mergerunner-auto-arm-handoff Blocker 4): also returns
      // mergeCommitOid (informational for the merged-at-unexpected-head audit)
      // and autoMergeRequest (present ⇔ armed; expectedHeadOid = the PR's final
      // head GitHub will merge — the head-pin comparison operand). Used by the
      // act-time pre-arm gate AND the armed-episode reconciliation read.
      // gh's field is `mergeCommit` ({ oid }); the returned shape keeps `mergeCommitOid`
      // so consumers are unchanged. The field list is pinned to GH_PR_JSON_FIELDS.
      const r = await exec(['pr', 'view', String(pr), '--repo', opts.repo, '--json', REFETCH_PR_JSON_FIELDS.join(',')]);
      if (r.code !== 0) {
        // An unknown-field exit is OUR drift, not a vanished PR — say so loudly
        // (once per field) before failing toward not-merging.
        reportUnknownGhJsonField(r.stderr, 'refetchPr', opts.logger, opts.reportDegradation);
        // Only GitHub's own not-found answer means the PR is gone (null → skipped:vanished, never retried).
        // Any other failed exit (network, rate limit, auth, our own field drift) is a failed READ: it throws,
        // so a current-main hand-off names it handoff-read-failed and retries it instead of dropping a green
        // change (B38: #4602 on 11 Dec 2026 was skipped as vanished while it existed).
        if (GH_PR_NOT_FOUND.test(String(r.stderr ?? ''))) return null;
        throw new Error(`refetchPr: gh pr view failed: ${sanitizeGhFailure(r)}`);
      }
      try {
        const j = JSON.parse(r.stdout);
        const amr = j.autoMergeRequest && typeof j.autoMergeRequest === 'object'
          ? { enabledAt: j.autoMergeRequest.enabledAt ?? null, expectedHeadOid: j.autoMergeRequest.expectedHeadOid ?? null }
          : null;
        const mergeOid = j.mergeCommit && typeof j.mergeCommit === 'object' ? j.mergeCommit.oid : null;
        return {
          title: String(j.title ?? ''),
          labels: Array.isArray(j.labels) ? j.labels.map((l: { name?: string }) => l.name ?? '') : [],
          isDraft: !!j.isDraft,
          headRefOid: String(j.headRefOid ?? ''),
          baseRefOid: typeof j.baseRefOid === 'string' ? j.baseRefOid : undefined,
          baseRefName: typeof j.baseRefName === 'string' ? j.baseRefName : undefined,
          state: String(j.state ?? 'UNKNOWN'),
          mergeCommitOid: mergeOid != null ? String(mergeOid) : null,
          autoMergeRequest: amr,
        };
      } catch (error) {
        // Unparseable output is a failed read, not an absent PR (see the exit check above).
        throw new Error(`refetchPr: unparseable gh pr view output: ${String((error as Error)?.message).slice(0, 200)}`);
      }
    },
    disarmArmedEpisodes: async (pr: number) => {
      // gh pr merge <pr> --disable-auto. Confirmed-disabled ⇔ the command
      // succeeds AND an independent re-read shows autoMergeRequest absent.
      const r = await exec(['pr', 'merge', String(pr), '--repo', opts.repo, '--disable-auto']);
      if (r.code !== 0) {
        // An "already disabled / not armed" stderr is a confirmed not-armed state.
        if (/not.*auto.?merge|auto.?merge.*not|no auto-?merge/i.test(r.stderr)) return true;
        return false;
      }
      try {
        const v = await exec(['pr', 'view', String(pr), '--repo', opts.repo, '--json', 'autoMergeRequest']);
        if (v.code !== 0) return false;
        const j = JSON.parse(v.stdout);
        return !j.autoMergeRequest;
      } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — could not confirm disable → honest FAILED, never claim success */ return false; }
    },
    resolveGhLogin: async () => {
      const r = await exec(['api', 'user', '--jq', '.login']);
      if (r.code !== 0) return null;
      const login = r.stdout.trim();
      return login || null;
    },
    holdEligible: async (pr: number) => {
      const r = await exec(['pr', 'view', String(pr), '--repo', opts.repo, '--json', 'state,headRefName,author,isCrossRepository']);
      if (r.code !== 0) return { ok: false, status: 404, detail: 'PR not found' };
      try {
        const j = JSON.parse(r.stdout);
        if (j.state !== 'OPEN') return { ok: false, status: 409, detail: `PR is ${j.state}` };
        // merge-line-author-eligibility: a hold covers every PR the watcher can merge
        // (namespace OR same-repo author), using the SAME ownership read.
        const own = agentOwnership({
          headRefName: String(j.headRefName ?? ''),
          ...(typeof j.author?.login === 'string' ? { authorLogin: j.author.login } : {}),
          ...(typeof j.isCrossRepository === 'boolean' ? { isCrossRepository: j.isCrossRepository } : {}),
        }, opts.agentNamespace, opts.expectedGhLogin);
        if (!own.owned) return { ok: false, status: 403, detail: `PR is not this agent's own (${own.reason})` };
        return { ok: true };
      } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ return { ok: false, status: 502, detail: 'unparseable gh response' }; }
    },
    applyHoldMarker: async (pr: number, reason: string) => {
      // Read the current title, prefix [HOLD: …] (idempotent if already held).
      const view = await exec(['pr', 'view', String(pr), '--repo', opts.repo, '--json', 'title']);
      if (view.code !== 0) return holdMarkerFailure('read-title', view);
      let title = '';
      try { title = String(JSON.parse(view.stdout).title ?? ''); } catch { /* @silent-fallback-ok: green-pr-automerge fail-safe — skip/refuse, never over-merge; safe-merge is the act-time authority */ return { applied: false as const, step: 'parse-title' as const, detail: `unreadable gh output (${view.stdout.length} bytes)` }; }
      if (title.trim().toLowerCase().startsWith('[hold')) return true; // already held: this call added nothing
      const safeReason = reason.replace(/[\]\n\r]/g, ' ').slice(0, 80);
      const marker = `[HOLD: ${safeReason || 'held'}] `;
      const newTitle = `${marker}${title}`.slice(0, 256);
      // REST, not `gh pr edit`: `gh pr edit` also queries organization and team
      // fields, which need the read:org scope this agent's token does not carry,
      // so every hold failed with 502 (5 Dec 2026, #4288). The REST pull-request
      // update needs only the repo scope. `-f` sends the title as a literal string.
      const edit = await exec(['api', '-X', 'PATCH', `repos/${opts.repo}/pulls/${pr}`, '-f', `title=${newTitle}`]);
      // The exact prefix this call added, so the hold that added it can remove exactly that.
      return edit.code === 0 ? marker : holdMarkerFailure('edit-title', edit);
    },
    removeHoldMarker: async (pr: number, marker: string) => {
      // Remove exactly the prefix a hold added; a title that no longer starts with it (a person
      // edited or removed it, or put their own marker first) is left as it is.
      const view = await exec(['pr', 'view', String(pr), '--repo', opts.repo, '--json', 'title']);
      if (view.code !== 0) return 'failed';
      let title = '';
      try { title = String(JSON.parse(view.stdout).title ?? ''); } catch { /* @silent-fallback-ok: unreadable title — report failed, never guess an edit */ return 'failed'; }
      const stripped = stripHoldMarker(title, marker);
      if (stripped === null) return 'absent';
      const edit = await exec(['api', '-X', 'PATCH', `repos/${opts.repo}/pulls/${pr}`, '-f', `title=${stripped}`]);
      return edit.code === 0 ? 'removed' : 'failed';
    },
    runner,
    latches,
    // Fleet rollback signal: a merge at an unarmed head sets the same absorbing
    // rollback stop the /green-pr-automerge/rollback route sets (operator-class;
    // the operator's PIN re-enables).
    // The store logs a failed disk write instead of throwing; a stop that would vanish on
    // restart must not read as saved, so it throws here and the watcher fails closed.
    haltMerging: (reason: string) => {
      const latchId = latches.set('rollback', reason);
      if (!latches.lastWriteSaved()) throw new Error(`rollback stop ${latchId} was not saved to disk`);
      return latchId;
    },
    postAttentionAggregate: opts.postAttentionAggregate,
    audit,
    loadState,
    saveState,
    now,
  };
}

/**
 * gh's error for a failed hold step, safe to return to the caller. No text from gh's output is ever
 * returned: the detail is written here, from the exit code, a recognized HTTP status number and a
 * fixed GraphQL category. gh's output is only read to pick among those labels. Independent reviews
 * of #4405 (7 Dec 2026) showed that filtering gh's text never fully converges, so none is kept.
 */
export function sanitizeGhFailure(r: { stdout?: string; stderr?: string; code: number }): string {
  const raw = (r.stderr && r.stderr.trim()) ? r.stderr : (r.stdout ?? '');
  if (!raw.trim()) return `exit ${r.code}, no output`;
  for (const line of raw.split(/\r?\n/)) {
    const http = /^\s*HTTP ([1-5]\d\d): /.exec(line) ?? /^\s*gh: .* \(HTTP ([1-5]\d\d)\)\s*$/.exec(line);
    if (http) {
      const code = Number(http[1]);
      const label = HTTP_LABELS[code] ?? (code >= 500 ? 'GitHub server error' : undefined);
      return `exit ${r.code}: HTTP ${code}${label ? ` (${label})` : ''}`;
    }
    if (/^\s*GraphQL: /.test(line)) {
      const cat = GRAPHQL_CATEGORIES.find(([re]) => re.test(line));
      return `exit ${r.code}: GraphQL error (${cat ? cat[1] : 'other'})`;
    }
  }
  return `exit ${r.code} (gh output not shown)`;
}

/** Locally written labels for the HTTP statuses gh reports on a pull-request edit. */
const HTTP_LABELS: Record<number, string> = {
  400: 'bad request', 401: 'bad credentials', 403: 'forbidden', 404: 'not found',
  409: 'conflict', 410: 'gone', 422: 'validation failed', 429: 'rate limited',
};

/** Locally written categories for GraphQL errors, chosen by a fixed phrase in gh's message. */
const GRAPHQL_CATEGORIES: Array<[RegExp, string]> = [
  [/not mergeable/i, 'not mergeable'],
  [/could not resolve/i, 'not found'],
  [/resource not accessible|must have .*permission|not authorized/i, 'not permitted'],
  [/rate limit/i, 'rate limited'],
  [/was submitted too quickly|abuse/i, 'secondary rate limit'],
];

function holdMarkerFailure(step: 'read-title' | 'edit-title', r: { stdout?: string; stderr?: string; code: number }) {
  return { applied: false as const, step, detail: sanitizeGhFailure(r) };
}

/**
 * The title with exactly `marker` (a `[HOLD: …] ` prefix a hold added) taken off the front, or
 * null when the title does not start with it: then the marker is gone already or is not ours. Pure.
 */
export function stripHoldMarker(title: string, marker: string): string | null {
  if (!marker || !title.startsWith(marker)) return null;
  const rest = title.slice(marker.length);
  return rest.trim() ? rest : null; // never write an empty title
}

export function mapPr(row: Record<string, unknown>): PrSummary {
  const labels = Array.isArray(row.labels) ? (row.labels as Array<{ name?: string }>).map((l) => l.name ?? '') : [];
  const rollup = row.statusCheckRollup;
  return {
    number: Number(row.number),
    title: String(row.title ?? ''),
    labels,
    isDraft: !!row.isDraft,
    headRefName: String(row.headRefName ?? ''),
    headRefOid: String(row.headRefOid ?? ''),
    // local-verify: the base branch the record key needs (absent → no record matches).
    ...(typeof row.baseRefName === 'string' && row.baseRefName ? { baseRefName: row.baseRefName } : {}),
    // local-verify: the review precheck + the "ready" time for verify ordering.
    ...(typeof row.reviewDecision === 'string' ? { reviewDecision: row.reviewDecision } : {}),
    ...(typeof row.createdAt === 'string' && row.createdAt ? { createdAt: row.createdAt } : {}),
    ...(typeof row.updatedAt === 'string' && row.updatedAt ? { updatedAt: row.updatedAt } : {}),
    mergeable: String(row.mergeable ?? 'UNKNOWN'),
    statusRollup: deriveRollup(rollup),
    // mergerunner-auto-arm-handoff Blocker 4: GitHub-side armed state, derived
    // from the autoMergeRequest field of the widened pr-list projection.
    autoMergeArmed: !!row.autoMergeRequest,
    // red-pr-watchdog: the latest-run-per-check FAILING checks (no new gh call —
    // derived from the same rollup the list projection already fetched).
    failingChecks: failingChecksFromRollup(rollup),
    // merge-line-author-eligibility: absent fields stay absent (only the namespace rule admits then).
    ...(row.author && typeof (row.author as { login?: unknown }).login === 'string'
      ? { authorLogin: (row.author as { login: string }).login } : {}),
    ...(typeof row.isCrossRepository === 'boolean' ? { isCrossRepository: row.isCrossRepository } : {}),
  };
}

/**
 * Derive a single SUCCESS|PENDING|FAILURE|NO_CHECKS from the statusCheckRollup array.
 *
 * red-pr-watchdog correctness fix: dedup to the LATEST run per check name BEFORE
 * collapsing. Previously a stale FAILED run superseded by a passing rerun still
 * short-circuited to 'FAILURE' (the 2026-07-08 bug). latestRunPerCheck keeps only
 * the newest run of each check, so a green rerun correctly reads SUCCESS.
 */
export function deriveRollup(rollup: unknown): string | null {
  if (!Array.isArray(rollup)) return typeof rollup === 'string' ? rollup : null;
  let sawPending = false;
  // A head where no GitHub Actions workflow produced a check (nothing at all,
  // or only commit statuses such as Vercel) has had NO checks run. It must not
  // read SUCCESS: "no checks" and "all checks green" look alike at a glance
  // (PR #2302, 2026-10-22: pull_request never fired, only Vercel reported).
  const sawWorkflowCheck = (rollup as Array<Record<string, unknown>>).some(
    (r) => !!r && typeof r === 'object' && typeof r.workflowName === 'string' && r.workflowName.trim() !== '');
  for (const c of latestRunPerCheck(rollup)) {
    // A check whose latest run has not COMPLETED (an in-progress rerun) is pending.
    if (c.status && c.status !== 'COMPLETED') { sawPending = true; continue; }
    if (FAILING_CONCLUSIONS.has(c.conclusion)) return 'FAILURE';
    if (c.conclusion === 'PENDING' || c.conclusion === 'EXPECTED' || c.conclusion === 'IN_PROGRESS' || c.conclusion === 'QUEUED') sawPending = true;
  }
  if (sawPending) return 'PENDING';
  return sawWorkflowCheck ? 'SUCCESS' : NO_CHECKS_ROLLUP;
}
