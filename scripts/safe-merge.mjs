#!/usr/bin/env node
/**
 * safe-merge — merge a PR ONLY after every check (incl. the e2e job) is green.
 *
 * Governed by: One Constitution, Two Books Aligned (it refuses a rule-book change with no declared counterpart).
 *
 * Why: we merge with `gh pr merge --admin` to jump the hot-branch queue, but
 * `--admin` BYPASSES branch-protection's required-checks enforcement — which is
 * how PR #381 merged while the `E2E Tests` job was red and turned main red for
 * everyone. This wrapper re-imposes the requirement that `--admin` removes.
 *
 * Hardened per docs/specs/green-pr-automerge-enforcement.md §3.1:
 *  - strict argv (unknown flags REJECTED), `--capabilities` contract probe
 *  - `--repo <owner/name>` parameter (default: the historical constant)
 *  - JSON checks parsing (no human-output regex; `pending` matched on the
 *    bucket field, never on check NAMES)
 *  - required-contexts cross-check: union of classic branch protection +
 *    rulesets + a CODE-PINNED floor with PRODUCER binding (app slug +
 *    workflow file path) — a lookalike job reporting the right name from a
 *    tampered workflow does not satisfy the floor. Any fetch/parse failure is
 *    a refusal (`refused:contexts-unverifiable`), never a silent degrade.
 *  - refuses when unsatisfied required-review protection exists
 *  - head pinning: merges with `--match-head-commit <sha>` (provided by the
 *    caller or pinned at verification time) — a push in the window refuses
 *  - honest exits: classified result line on stdout; null spawn status or
 *    signal kill is an error, never success
 *  - `--delete-branch` pass-through; `--deadline-ms` so the caller's timeout
 *    and the internal wait can never invert (B24)
 *
 * Usage:  node scripts/safe-merge.mjs <PR#> [--auto|--admin] [--squash|--merge|--rebase]
 *           [--repo <owner/name>] [--delete-branch] [--deadline-ms <n>]
 *
 *   --auto  PREFERRED. Defers while CI is pending, then synchronously merges
 *           the verified head once the full code-pinned CI floor is green.
 *           It never arms GitHub's weaker native auto-merge policy.
 *   --admin Legacy synchronous path: polls for green, re-imposes the required
 *           contexts that --admin would bypass, then merges. Use only when the
 *           repo has auto-merge disabled.
 *           [--match-head-commit <sha>] [--extra-floor <ctx,ctx>]
 *           [--attempt-token <hex>]  (caller identity only; ignored by the merge)
 *         node scripts/safe-merge.mjs --capabilities
 *
 * Exit codes: 0 merged (independently confirmed) · 1 refused · 2 usage/error
 *             3 already-merged · 4 closed-without-merge
 * The final stdout line is always `safe-merge-result: {...}` with a
 * machine-parseable classification.
 */

import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkPrDescriptionEli16 } from './eli16-pr-description-check.mjs';
import { evaluateDecisionAuditPresence } from './decision-audit-presence-check.mjs';
import { checkReleaseFragment } from './check-release-fragment.mjs';
import { latestPerName, runTimeMs } from './latest-run-per-check.mjs';
import { MERGE_FLOOR_MODES, selectMergeFloor, isMergeEligible, extractRulesetReviewPolicy, reviewPrecheckPasses, parseCodeowners, codeOwnedFiles, codeOwnerApprovedAtHead } from './local-verify-floor.mjs';
import { isTracePath } from './lib/instar-dev-trace.mjs';
import { pairingRefusal, readPr } from './check-constitution-pairing.mjs';
import { changeClassRefusal, CHANGE_CLASS_REPOS, ghCli, makeClient as changeClassClient } from './lib/change-class-github.mjs';
import { buildMergeBody, isGroupPromotion, parseGroupMembers } from './lib/change-class.mjs';
import { resolveReviewerLogins, confirmedRequested } from './pr-reviewer-request.mjs';

export { extractRulesetReviewPolicy };

export const CONTRACT_VERSION = 2;
export const DEFAULT_REPO = 'JKHeadley/instar';
export const DEFAULT_DEADLINE_MS = 20 * 60 * 1000;

/** The three test kinds of main-tests.yml, each run in three parts (`<kind> (shard K/3)`), every file once. */
const testParts = (kind) => [1, 2, 3].map(shard => ({ context: `${kind} (shard ${shard}/3)`, workflowPath: '.github/workflows/main-tests.yml', appSlug: 'github-actions' }));
const ciJob = (context) => ({ context, workflowPath: '.github/workflows/ci.yml', appSlug: 'github-actions' });

/**
 * Code-pinned required-contexts floor (spec §3.1). Each entry is
 * PRODUCER-bound: the check run satisfying it must come from the pinned app
 * slug AND the pinned workflow file path. Config/CLI extension may EXTEND
 * this list, never shrink it. Grounded against .github/workflows/ on
 * 2026-06-12: ci.yml job display names; decision-audit-gate.yml job id
 * `decision-audit`; eli16-pr-gate.yml job id `eli16`.
 * (The matrix-expanded unit shards are pinned separately in
 * CLASSIC_PROTECTION_CONTEXTS_PINNED and joined into ACTIONS_FLOOR_CONTEXTS,
 * the floor safe-merge actually enforces.)
 */
export const REQUIRED_CONTEXTS_FLOOR = [
  ciJob('Type Check'),
  ...testParts('Integration Tests'),
  ...testParts('E2E Tests'),
  ciJob('Build'),
  { context: 'decision-audit', workflowPath: '.github/workflows/decision-audit-gate.yml', appSlug: 'github-actions' },
  { context: 'eli16', workflowPath: '.github/workflows/eli16-pr-gate.yml', appSlug: 'github-actions' },
];

/**
 * The commit-status context that `local-verify` posts
 * (docs/specs/local-verify-merge-authority.md §3). It is a COMMIT STATUS, not
 * a check run: wherever it is required it is read through the combined-status
 * API (`GET /commits/{sha}/status`) and is green iff that entry is `success`.
 * It is never searched among check runs, and it is never part of the Actions
 * floor below (the server's mirror posts it FROM that floor, so including it
 * would make the mirror wait on itself).
 */
export const LOCAL_VERIFY_CONTEXT = 'instar/local-verify';

/**
 * The jobs that `main`'s CLASSIC branch protection required on 2026-10-21,
 * pinned in code with their producer. The names follow ci.yml and main-tests.yml: each
 * test kind runs in three parts on one Node version (tests/unit/safe-merge-hardening
 * compares them with the workflow file).
 * Pinned because the unit shards have only ever been required through classic
 * protection: a reader that cannot see protection (or a fork merge decided by
 * the mirror) would otherwise merge without unit tests.
 */
export const CLASSIC_PROTECTION_CONTEXTS_PINNED = [
  ciJob('Type Check'),
  ...testParts('Integration Tests'),
  ...testParts('E2E Tests'),
  ciJob('Build'),
  ...testParts('Unit Tests'),
];

/**
 * The ONE shared Actions-floor constant: `REQUIRED_CONTEXTS_FLOOR` extended
 * with the pinned classic-protection contexts, deduplicated by context name,
 * EXCLUDING `instar/local-verify`. Used by safe-merge's own Actions floor and
 * (later) by the server-side local-verify mirror, both through
 * `evaluateRequiredContexts` — there is no second implementation.
 */
export const ACTIONS_FLOOR_CONTEXTS = Object.freeze(
  [...REQUIRED_CONTEXTS_FLOOR, ...CLASSIC_PROTECTION_CONTEXTS_PINNED]
    .filter((pin, i, all) => pin.context !== LOCAL_VERIFY_CONTEXT &&
      all.findIndex(p => p.context === pin.context) === i)
    .map(pin => Object.freeze({ ...pin })));

const ALLOWED_FLAGS = new Set([
  '--admin', '--auto', '--squash', '--merge', '--rebase', '--delete-branch', '--capabilities', '--check-only',
]);
const ALLOWED_VALUE_FLAGS = new Set([
  '--repo', '--deadline-ms', '--match-head-commit', '--extra-floor', '--request-review-from',
  '--attempt-token', '--expected-base-sha',
]);

/** Strict argv parser — unknown flags are REJECTED (spec §3.1: a stale or
 * confused caller must fail loudly, not have its intent silently ignored). */
export function parseArgs(argv) {
  const out = {
    pr: null, repo: DEFAULT_REPO, method: '--merge', admin: false, auto: false,
    deleteBranch: false, deadlineMs: DEFAULT_DEADLINE_MS,
    matchHeadCommit: null, extraFloor: [], capabilities: false, checkOnly: false,
    // Logins to request review from when the base branch requires a non-pusher
    // approval (2026-08-22). Empty ⇒ default to the repo owner at act time.
    requestReviewFrom: [],
    // The MergeRunner's per-attempt token, carried on argv so a surviving
    // orphan's identity can be confirmed with `ps -o args=` on macOS as well
    // as Linux. Identity only — it changes nothing about the merge.
    attemptToken: null,
    expectedBaseSha: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (/^\d+$/.test(a)) {
      if (out.pr !== null) throw new UsageError(`duplicate PR number: ${a}`);
      out.pr = a;
      continue;
    }
    if (ALLOWED_VALUE_FLAGS.has(a)) {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new UsageError(`${a} requires a value`);
      if (a === '--repo') {
        if (!/^[\w.-]+\/[\w.-]+$/.test(v)) throw new UsageError(`--repo must be owner/name, got: ${v}`);
        out.repo = v;
      } else if (a === '--deadline-ms') {
        const n = Number(v);
        if (!Number.isFinite(n) || n <= 0) throw new UsageError(`--deadline-ms must be a positive number, got: ${v}`);
        out.deadlineMs = n;
      } else if (a === '--match-head-commit') {
        if (!/^[0-9a-f]{7,40}$/i.test(v)) throw new UsageError(`--match-head-commit must be a commit SHA, got: ${v}`);
        out.matchHeadCommit = v;
      } else if (a === '--extra-floor') {
        out.extraFloor = v.split(',').map(s => s.trim()).filter(Boolean);
      } else if (a === '--request-review-from') {
        const logins = v.split(',').map(s => s.trim()).filter(Boolean);
        for (const l of logins) {
          if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(l)) throw new UsageError(`--request-review-from must be GitHub logins, got: ${l}`);
        }
        out.requestReviewFrom = logins;
      } else if (a === '--attempt-token') {
        if (!/^[0-9a-f]{8,64}$/i.test(v)) throw new UsageError(`--attempt-token must be hex, got: ${v}`);
        out.attemptToken = v;
      } else if (a === '--expected-base-sha') {
        if (!/^[0-9a-f]{40}$/i.test(v)) throw new UsageError(`--expected-base-sha must be a full commit SHA, got: ${v}`);
        out.expectedBaseSha = v;
      }
      continue;
    }
    if (ALLOWED_FLAGS.has(a)) {
      if (a === '--admin') out.admin = true;
      else if (a === '--auto') out.auto = true;
      else if (a === '--delete-branch') out.deleteBranch = true;
      else if (a === '--capabilities') out.capabilities = true;
      else if (a === '--check-only') out.checkOnly = true;
      else out.method = a; // --squash | --merge | --rebase
      continue;
    }
    throw new UsageError(`unknown flag: ${a} (strict argv — see --capabilities for the contract)`);
  }
  if (!out.capabilities && out.pr === null) throw new UsageError('a PR number is required');
  // These are distinct merge floors, so the caller must choose one.
  if (out.auto && out.admin) throw new UsageError('--auto and --admin are mutually exclusive merge strategies');
  return out;
}

/** Exact act-time guard for the stacked-tree handoff; null means the proof is still current. */
export function stackedBaseRefusal(current, expectedBaseSha, pinnedHead, actualMainSha) {
  if (!current || typeof current !== 'object') return 'stacked-base-unreadable';
  if (typeof actualMainSha !== 'string' || !/^[0-9a-f]{40}$/i.test(actualMainSha)) return 'stacked-base-unreadable';
  const held = current.isDraft === true || String(current.title ?? '').trim().toLowerCase().startsWith('[hold')
    || (Array.isArray(current.labels) && current.labels.some((x) => ['hold', 'do-not-merge'].includes(String(x?.name ?? '').toLowerCase())));
  if (actualMainSha !== expectedBaseSha
    || current.state !== 'OPEN' || current.baseRefName !== 'main'
    || current.headRefOid !== pinnedHead || held) return 'stacked-base-moved';
  return null;
}

/**
 * The one rule for a suspect or red main, mirrored from src/localVerify/statusProjection.ts
 * (admittedOnUnhealthyMain): tested on exactly the live main, or the server proved that only
 * certified releases landed since. Any unreadable part refuses.
 */
export function admittedOnUnhealthyMain(health, record) {
  if (!record || !SHA40_RE.test(String(health?.mainHead ?? ''))) return false;
  return record.baseSha === health.mainHead || (Array.isArray(health.releaseAdmitted) && health.releaseAdmitted
    .some(a => a?.pr === record.pr && a.headSha === record.headSha && a.baseSha === record.baseSha));
}

/**
 * A pinned handoff requires a fresh local-health read immediately before merge. `record` is the
 * verify record admitted above; without one, only a healthy main passes.
 */
export function stackedMainHealthRefusal(health, record = null, expectedBaseSha = null) {
  if (health?.state === 'healthy') return null;
  return MAIN_HEALTH_STATES.has(health?.state) && health.mainHead === expectedBaseSha && admittedOnUnhealthyMain(health, record)
    ? null : 'refused:main-red';
}

/** Reads PR and live main first (together), then health last; a non-null reason refuses. */
async function stackedGuardCheck({ readCurrentPr, readLiveMain, readMainHealth, expectedBaseSha, pinnedHead, record }) {
  let current;
  let actualMainSha;
  try {
    [current, actualMainSha] = await Promise.all([readCurrentPr(), readLiveMain()]);
  } catch { /* @silent-fallback-ok: unreadable PR or live main proof refuses the merge */
    return { reason: 'stacked-base-unreadable', current: null, actualMainSha: null };
  }
  const baseReason = stackedBaseRefusal(current, expectedBaseSha, pinnedHead, actualMainSha);
  if (baseReason) return { reason: baseReason, current, actualMainSha };
  let health;
  try { health = await readMainHealth(); }
  catch { /* @silent-fallback-ok: unreadable final main health refuses the merge */ health = null; }
  const healthReason = stackedMainHealthRefusal(health, record, expectedBaseSha);
  if (healthReason) return { reason: 'main-red', current, actualMainSha, health };
  return { reason: null, current, actualMainSha, health };
}

/**
 * Merges only if the stacked proof holds. With `prepare` (dependent writes), the
 * proof is checked before any write and again, fresh, immediately before merge;
 * a throwing `prepare` refuses with reason 'stack-protection'. `hasDependents` (a read only) lets a
 * change nothing depends on skip `prepare` and the check before it: nothing is written then, and the
 * fresh check still runs. If that read fails, the full way is taken.
 */
export async function runStackedMergeWithGuard({ readCurrentPr, readLiveMain, readMainHealth, expectedBaseSha, pinnedHead, merge, prepare, hasDependents, record = null }) {
  const reads = { readCurrentPr, readLiveMain, readMainHealth, expectedBaseSha, pinnedHead, record };
  let prepared;
  let writes = Boolean(prepare);
  if (prepare && hasDependents) {
    try { writes = await hasDependents(); }
    catch { /* @silent-fallback-ok: unread dependents take the full way, which refuses by itself */ }
    if (!writes) prepared = [];
  }
  if (writes) {
    const eligible = await stackedGuardCheck(reads);
    if (eligible.reason) return eligible;
    try { prepared = await prepare(); }
    catch (error) { /* @silent-fallback-ok: an unconfirmed dependent move refuses the merge */
      return { reason: 'stack-protection', detail: String(error?.message ?? error).slice(0, 300), current: eligible.current, actualMainSha: eligible.actualMainSha };
    }
  }
  const fresh = await stackedGuardCheck(reads);
  if (fresh.reason) return { ...fresh, prepared };
  return { ...fresh, prepared, mergeResult: await merge(prepared) };
}

export class UsageError extends Error {}

export function capabilities() {
  return {
    contract: CONTRACT_VERSION,
    features: [
      'strict-argv', 'repo-param', 'json-checks', 'head-pinning',
      'required-contexts-cross-check', 'producer-binding', 'floor',
      'reviews-required-refusal', 'classified-exits', 'delete-branch', 'deadline-ms',
      'ci-floor-sync-merge', 'pending-check-deferral',
      'approval-required-refusal', 'request-review-from', 'local-floor', 'attempt-token',
      'non-main-base-refusal', 'change-class', 'expected-base-sha',
    ],
    // docs/specs/fix-classification.md: GreenPrAutoMerger probes this key and logs when the
    // local install lacks the check; a rollback is confirmed by its absence.
    changeClass: { contract: 1, outcomes: ['refused:change-class-policy', 'refused:change-class-transient', 'deferred:rate-limited'] },
    floorModes: [...MERGE_FLOOR_MODES],
    exitCodes: { merged: 0, refused: 1, usageOrError: 2, alreadyMerged: 3, closed: 4 },
  };
}

/**
 * `gh pr checks --json` rows collapsed to the LATEST run per workflow + check name — the
 * rule GitHub applies to a required context, shared with the green-PR watcher
 * (scripts/latest-run-per-check.mjs). gh still lists a failed run that a newer
 * rerun on the same head superseded; judging the old row refused PR 2289
 * (2026-10-22) while GitHub showed the context green. A queued rerun (no start
 * time yet) is the latest run, so it keeps the settle loop waiting.
 */
export function latestCheckRows(rows) {
  return latestPerName(rows, {
    name: (r) => String(r.name ?? ''),
    workflow: (r) => String(r.workflow ?? ''),
    // GitHub treats the most recently COMPLETED run as the latest (a run that started
    // first but finished last wins — PR 2296, 2026-10-22); open runs win via `open`.
    order: (r) => runTimeMs(r.completedAt) || runTimeMs(r.startedAt),
    open: (r) => String(r.bucket ?? '').toLowerCase() === 'pending',
  });
}

/** Classify `gh pr checks --json` rows (latest run per check name). `pending`
 * is matched ONLY on the bucket field — a check NAMED "block-pending-migrations"
 * never loops the wait (the round-1 foundation bug). */
export function classifyChecks(rows) {
  const pending = [];
  const failed = [];
  let sawE2e = false;
  let e2ePassed = false;
  for (const row of latestCheckRows(rows)) {
    const name = String(row.name ?? '');
    const bucket = String(row.bucket ?? '').toLowerCase();
    if (!name) continue;
    if (bucket === 'pending') { pending.push(name); continue; }
    const ok = bucket === 'pass' || bucket === 'skipping';
    if (/e2e/i.test(name)) {
      sawE2e = true;
      if (bucket === 'pass') e2ePassed = true;
    }
    if (!ok) failed.push(`${name}: ${bucket}`);
  }
  // Zero rows ("no checks reported" right after a push, before GitHub registers any
  // run) is NOT settled: an empty set must never read as green. The caller keeps
  // waiting within its deadline and then refuses checks-timeout.
  const noChecks = latestCheckRows(rows).filter(r => String(r?.name ?? '')).length === 0;
  return { pending, failed, sawE2e, e2ePassed, noChecks, settled: !noChecks && pending.length === 0 };
}

/**
 * Required-contexts cross-check (spec §3.1).
 *
 * The verification set is the UNION of:
 *   - classic branch protection `required_status_checks.contexts`
 *   - branch-ruleset required_status_checks entries
 *   - the code-pinned floor (+ any caller extension)
 * The floor stays enforced even when protection's own list omits it — a
 * confused protection edit (or config write) cannot delete the guarantee.
 *
 * Every context in the set must have a genuinely-successful check run on the
 * verified head (skipped/neutral on a REQUIRED context = refusal). Floor
 * entries additionally require a PRODUCER match: the satisfying run's app
 * slug and workflow file path must equal the pins — name-matching alone is
 * explicitly insufficient.
 *
 * @param {object} args
 * @param {string[]} args.protectionContexts  contexts from classic protection
 * @param {string[]} args.rulesetContexts     contexts from branch rulesets
 * @param {Array<{context: string, workflowPath?: string, appSlug?: string}>} args.floor
 * @param {string[]} args.extraFloor          name-only extension (config/CLI)
 * @param {Array<{name: string, conclusion: string, appSlug: string|null, workflowPath: string|null}>} args.checkRuns
 * @param {Array<{context: string, state: string}>} [args.commitStatuses]
 *   entries of the combined-status API for the head. Consulted ONLY for
 *   `instar/local-verify`, which is a commit status and is never looked for
 *   among check runs (green iff its entry is `success`).
 */
export function evaluateRequiredContexts({ protectionContexts, rulesetContexts, floor, extraFloor, checkRuns, commitStatuses = [] }) {
  const problems = [];
  const successByName = new Map();
  for (const run of checkRuns) {
    if (String(run.conclusion ?? '').toLowerCase() === 'success') {
      const list = successByName.get(run.name) ?? [];
      list.push(run);
      successByName.set(run.name, list);
    }
  }
  const union = new Set([
    ...protectionContexts,
    ...rulesetContexts,
    ...floor.map(f => f.context),
    ...extraFloor,
  ]);
  for (const ctx of union) {
    if (ctx === LOCAL_VERIFY_CONTEXT) {
      const entry = (commitStatuses ?? []).find(st => st?.context === LOCAL_VERIFY_CONTEXT);
      const state = String(entry?.state ?? '').toLowerCase();
      if (state !== 'success') {
        problems.push(`required status "${ctx}" is ${entry ? `"${state || 'unknown'}"` : 'absent'} on the head (want "success")`);
      }
      continue;
    }
    if (!successByName.has(ctx)) {
      problems.push(`required context "${ctx}" has no genuinely-successful run`);
    }
  }
  for (const pin of floor) {
    if (pin.context === LOCAL_VERIFY_CONTEXT) continue; // a commit status, decided above
    const runs = successByName.get(pin.context) ?? [];
    if (runs.length === 0) continue; // already reported above
    const producerOk = runs.some(r =>
      (!pin.appSlug || r.appSlug === pin.appSlug) &&
      (!pin.workflowPath || r.workflowPath === pin.workflowPath));
    if (!producerOk) {
      problems.push(
        `floor context "${pin.context}" succeeded but from the WRONG producer ` +
        `(want app=${pin.appSlug} workflow=${pin.workflowPath}; ` +
        `got ${runs.map(r => `app=${r.appSlug} workflow=${r.workflowPath}`).join(' | ')})`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/** Classify the merge outcome from gh's stderr/exit (spec §3.1 honest exits). */
export function classifyMergeFailure(stderrText, status, signal) {
  const text = String(stderrText ?? '');
  if (/already merged/i.test(text)) return 'already-merged';
  if (/(pull request .* is closed|state.*closed|not open)/i.test(text)) return 'closed';
  if (signal) return `error:signal-${signal}`;
  if (status === null) return 'error:null-status';
  return 'error:merge-command-failed';
}

/**
 * Ruleset review policy on the base branch (2026-08-22).
 *
 * `fetchProtectionContexts` reads CLASSIC branch protection only. A repo RULESET
 * can ALSO demand reviews — `pull_request` rule with `required_approving_review_count`
 * and/or `require_last_push_approval` ("approval of the most recent reviewable push
 * by someone other than the pusher"). This wrapper never read that, so on
 * 2026-08-22 it declared PR #1963 green-and-mergeable, ran `gh pr merge`, and
 * GitHub refused with "New changes require approval from someone other than the
 * last pusher" — leaving the operator staring at a PR with NO reviewer requested
 * and a "waiting for someone to request your review" dead end instead of an
 * Approve button. Reading the ruleset BEFORE merging is what lets us request the
 * review up front and hand the operator a link that ends in one click.
 *
 * Pure: takes the parsed `/repos/{repo}/rules/branches/{branch}` array.
 */

/**
 * GitHub's refusal text when a non-pusher approval is required (ruleset
 * `require_last_push_approval`, or classic last-push-approval). Matched on the
 * MERGE failure path as belt-and-braces for a ruleset that changes between the
 * pre-check and the merge, or one the pre-check could not read.
 */
export function isNonPusherApprovalRequired(stderrText) {
  const text = String(stderrText ?? '');
  return /approval from someone other than the last pusher/i.test(text)
    || /(Repository rule violations|review).*(approv|last pusher)/i.test(text);
}

/** The one link the operator needs: the PR's Files tab, where "Review changes → Approve" lives. */
export function reviewUrlFor(repo, pr) {
  return `https://github.com/${repo}/pull/${pr}/files`;
}

/**
 * The auto-merge-disabled discriminator (mergerunner-auto-arm-handoff §
 * "auto-merge-unavailable — terminal-non-ladder"). `classifyMergeFailure`
 * collapses BOTH "auto-merge is OFF on the repo" (a PERMANENT condition) and a
 * generic transient gh failure into `error:merge-command-failed`. The
 * orchestrator must be able to tell those apart so it does not burn three
 * pointless ladder attempts on a repo setting that will never flip on its own.
 * On the --auto refusal path ONLY, we match gh's stderr against the
 * auto-merge-disabled signature; on a match the result slug becomes the DISTINCT
 * `refused:auto-arm-unavailable` (the orchestrator keys terminal-non-ladder on
 * exactly this slug). A generic gh error keeps `refused:auto-arm-error:*`.
 */
export function isAutoMergeUnavailable(stderrText) {
  const text = String(stderrText ?? '');
  return /auto.?merge.*(not\s*(allowed|enabled))|allow\s*auto-?merge/i.test(text);
}

// ---------------------------------------------------------------------------
// The `local` floor (docs/specs/local-verify-merge-authority.md §3)
// ---------------------------------------------------------------------------

/** The merge-time body checks safe-merge runs itself under the `local` floor. */
export const LOCAL_FLOOR_BODY_CHECKS = Object.freeze(['eli16', 'decision-audit', 'release-fragment']);
const SHA40_RE = /^[0-9a-f]{40}$/;
const MAIN_HEALTH_STATES = new Set(['healthy', 'main-suspect', 'main-red']);

/** Refusal for anything the local floor cannot measure. Never an Actions fallback. */
export const UNMEASURABLE = 'refused:verify-record-unmeasurable';

/**
 * The §3 predicate, pure. Every input was read by the caller from the server
 * index (never a file on disk) or re-read from GitHub just now.
 *
 * @param {object} a
 * @param {string} a.repo                      the repo being merged
 * @param {number} a.pr
 * @param {{headRefOid: string, baseRefName: string}} a.livePr  fresh GitHub re-read
 * @param {object|null} a.record               the server index record (null = absent)
 * @param {{state: string, mainHead: string|null}|null} a.mainHealth
 * @param {Array<{name: string, ok: boolean, detail?: string}>} a.bodyChecks
 * @returns {{ok: true} | {ok: false, result: string, problems: string[]}}
 */
export function evaluateLocalPredicate(a) {
  const refuse = (result, ...problems) => ({ ok: false, result, problems });
  const r = a.record;
  if (!r || typeof r !== 'object') return refuse(UNMEASURABLE, 'no local-verify record in the server index for this (pr, head, base)');
  const mismatch = [];
  if (r.repo !== a.repo) mismatch.push(`repo ${r.repo} ≠ ${a.repo}`);
  if (r.pr !== Number(a.pr)) mismatch.push(`pr ${r.pr} ≠ ${a.pr}`);
  if (!SHA40_RE.test(String(a.livePr?.headRefOid ?? '')) || r.headSha !== a.livePr.headRefOid) mismatch.push(`head ${r.headSha} ≠ live ${a.livePr?.headRefOid}`);
  if (r.baseRefName !== a.livePr?.baseRefName) mismatch.push(`base ${r.baseRefName} ≠ live ${a.livePr?.baseRefName}`);
  if (mismatch.length) return refuse('refused:verify-record-mismatch', ...mismatch);
  if (r.outcome !== 'success') return refuse('refused:verify-failed', `record outcome is ${r.outcome}`);
  const gating = Array.isArray(r.lanes) ? r.lanes.filter(l => l && l.gating === true) : [];
  if (gating.length === 0) return refuse('refused:verify-lanes', 'the record has no gating lane');
  const badLanes = gating.filter(l => !(l.failed === 0 && l.tests > 0 && l.files > 0));
  if (badLanes.length) {
    return refuse('refused:verify-lanes', ...badLanes.map(l => `lane ${l.name}: failed=${l.failed} tests=${l.tests} files=${l.files}`));
  }
  const mh = a.mainHealth;
  if (!mh || !MAIN_HEALTH_STATES.has(mh.state)) return refuse(UNMEASURABLE, 'main health unreadable');
  if (mh.state !== 'healthy') {
    if (!admittedOnUnhealthyMain(mh, r)) {
      return refuse('refused:main-red', `main is ${mh.state}; only a record verified against the current main head (${mh.mainHead ?? 'unknown'}), or with only certified releases since, is admitted, this one was verified against ${r.baseSha}`);
    }
  }
  const failedChecks = (a.bodyChecks ?? []).filter(c => !c.ok);
  if (!Array.isArray(a.bodyChecks) || a.bodyChecks.length === 0) return refuse(UNMEASURABLE, 'merge-time body checks did not run');
  if (failedChecks.length) return refuse('refused:body-checks', ...failedChecks.map(c => `${c.name}: ${c.detail ?? 'failed'}`));
  const FLAG_KEYS = ['harnessChanging', 'protectedPath', 'skipsAdded', 'testsRemoved'];
  // A flag that is not a boolean is unmeasurable, never "unflagged".
  const notBool = FLAG_KEYS.filter(k => typeof r[k] !== 'boolean');
  if (notBool.length) return refuse(UNMEASURABLE, `record flag(s) not boolean: ${notBool.join(', ')}`);
  const flags = FLAG_KEYS.filter(k => r[k] === true);
  // A flagged record needs an independent second-pass review of exactly this head,
  // which the verifier found in the head's tree and recorded. Operator approval is
  // NOT a substitute: the operator approves constitution changes only, and GitHub
  // enforces those through CODEOWNERS (directive 2026-10-22; spec "Harness-changing PRs").
  if (flags.length && !hasIndependentReview(r)) {
    return refuse('refused:needs-independent-review',
      `the record is ${flags.join('+')}; head ${r.headSha} needs an instar-dev trace in the PR whose second pass concurred and whose coveredFiles include every flagged path (the verifier found none)`);
  }
  return { ok: true };
}

/**
 * The outcome of `POST /local-verify` for the verify-pending detail: the
 * service's own status (queued / already-queued / in-flight / recorded) or
 * refusal code (untrusted-head / queue-full / …). null when the answer is
 * unreadable (a transport-level failure the caller treats as unmeasurable).
 */
export function verifyRequestOutcome(post) {
  const b = post?.body;
  if (!post || !b || typeof b !== 'object') return null;
  if (b.ok === true && typeof b.status === 'string') {
    // The main-red hold (CMT-1033): the PR is queued but will not start while `main` fails a
    // check it does not fix; say which check, and which PR is already fixing it.
    const h = b.hold;
    if (h && typeof h === 'object' && typeof h.detail === 'string') return `${b.status} (held: ${h.detail.slice(0, 400)})`;
    return b.status;
  }
  if (b.ok === false && typeof b.code === 'string') return b.code;
  return null;
}

/** The verifier recorded a concurring independent review (an instar-dev trace path). */
export function hasIndependentReview(record) {
  const ir = record?.independentReview;
  return !!ir && typeof ir === 'object' && ir.concurred === true && isTracePath(ir.trace);
}

const FILE_STATUS_TO_NAME_STATUS = { added: 'A', removed: 'D', modified: 'M', renamed: 'R', copied: 'C', changed: 'M', unchanged: 'M' };

/**
 * The merge-time body checks, run from THIS (trusted) copy of the checkers over
 * GitHub-read inputs: eli16 (PR body), decision-audit (changed files + the
 * records at the head), release-fragment (changed files).
 */
export function runLocalBodyChecks({ title, body, authorLogin, authorType, files, decisionRecords }) {
  const out = [];
  const e = checkPrDescriptionEli16({ body, title, authorType });
  out.push({ name: 'eli16', ok: e.ok, detail: e.ok ? undefined : e.reason });
  const changes = (files ?? []).map(f => ({ status: FILE_STATUS_TO_NAME_STATUS[f.status] ?? 'M', file: f.filename }));
  const d = evaluateDecisionAuditPresence({ changes, records: decisionRecords ?? [], title, authorType });
  out.push({ name: 'decision-audit', ok: d.ok, detail: d.ok ? undefined : `uncovered: ${(d.uncoveredFiles ?? d.inScopeFiles ?? []).slice(0, 5).join(', ')}` });
  const rf = checkReleaseFragment({ files: (files ?? []).map(f => ({ path: f.filename, status: f.status })), authorLogin, authorType, title });
  out.push({ name: 'release-fragment', ok: rf.ok, detail: rf.ok ? undefined : rf.reason });
  return out;
}

/** Decision-record files (added or modified at the head) the decision-audit check reads. */
export function decisionRecordPaths(files) {
  return (files ?? []).filter(f => f.status !== 'removed' && /^\.instar\/instar-dev-decisions\/.+\.json$/.test(f.filename)).map(f => f.filename);
}

/**
 * Read the agent's server endpoint and floor config from its config file only
 * (never the environment, so a session cannot point safe-merge at a stand-in
 * server). A vault-backed token (`{"secret": true}`) is resolved lazily by the
 * caller, only when the local floor actually needs the server.
 */
export function parseAgentServerConfig(text) {
  const cfg = JSON.parse(text);
  const gp = cfg?.monitoring?.greenPrAutoMerge ?? {};
  const lv = cfg?.monitoring?.localVerify ?? {};
  const raw = cfg?.authToken;
  const port = Number(cfg?.port);
  return {
    port: Number.isInteger(port) && port > 0 && port < 65536 ? port : null,
    tokenSource: typeof raw === 'string' && raw ? 'inline' : (raw && typeof raw === 'object' && raw.secret === true ? 'vault' : null),
    inlineToken: typeof raw === 'string' && raw ? raw : null,
    floor: gp.floor === 'local' ? 'local' : 'actions',
    repo: typeof gp.repo === 'string' && gp.repo ? gp.repo : DEFAULT_REPO,
    expectedGhLogin: typeof gp.expectedGhLogin === 'string' ? gp.expectedGhLogin : '',
    operatorGhLogin: typeof lv.operatorGhLogin === 'string' && lv.operatorGhLogin.trim() ? lv.operatorGhLogin.trim() : 'JKHeadley',
  };
}

/**
 * Floor selection for one safe-merge run (synchronous path only; `--auto`
 * keeps today's behaviour). Returns `{floor:'actions'}`, `{floor:'local',
 * status}` (the server's /local-verify/status body), or a refusal. Never
 * returns 'actions' because something was unreadable once the config floor is
 * `local` for an eligible PR of the configured repo.
 *
 * @param {object} a
 * @param {string} a.repo
 * @param {object} a.view        the `gh pr view` read (author, isCrossRepository)
 * @param {ReturnType<typeof parseAgentServerConfig>|null} a.agent  null = no config file
 * @param {string|undefined} a.override  INSTAR_MERGE_FLOOR
 * @param {(p: string) => Promise<{status: number, body: any}>} a.serverGet
 */
export async function selectSafeMergeFloor({ repo, view, agent, override, serverGet }) {
  if (override === 'actions') return { floor: 'actions', reason: 'override' };
  if (!agent) return { floor: 'actions', reason: 'no-agent-config' };
  const eligible = isMergeEligible(view, agent);
  const configured = selectMergeFloor({ effectiveFloor: agent.floor, configRepo: agent.repo, repo, eligible });
  if (configured !== 'local') return { floor: 'actions', reason: agent.floor !== 'local' ? 'config-actions' : (eligible ? 'other-repo' : 'ineligible') };
  let st;
  try { st = await serverGet('/local-verify/status'); } catch (e) {
    return { floor: 'local', refusal: { result: UNMEASURABLE, problems: [`server unreachable: ${String(e?.message ?? e).slice(0, 200)}`] } };
  }
  if (!st || st.status !== 200 || !st.body || typeof st.body !== 'object') {
    return { floor: 'local', refusal: { result: UNMEASURABLE, problems: [`GET /local-verify/status answered ${st?.status ?? 'nothing'}`] } };
  }
  const effective = st.body?.floor?.effective;
  if (effective === 'actions') return { floor: 'actions', reason: `server-effective-actions:${st.body?.floor?.reason ?? ''}` };
  if (effective !== 'local') return { floor: 'local', refusal: { result: UNMEASURABLE, problems: ['server floor unreadable'] } };
  return { floor: 'local', status: st.body };
}

/**
 * Does `--auto` take the Actions-floor path? Only when the caller asked for
 * `--auto` AND the selected floor is `actions`. Under the `local` floor the
 * Actions matrix is not the gate (ci.yml skips the heavy jobs on pull requests
 * since 2026-11-21), so `--auto` falls through to the local path. Pure.
 */
export function autoTakesActionsFloor(args, sel) {
  return Boolean(args?.auto) && sel?.floor !== 'local';
}

/**
 * Read the agent's config and server once and select the floor for this merge.
 * An unreadable config without the `actions` override is the local floor with
 * an unmeasurable refusal (never a silent fall-back to Actions).
 */
export async function resolveFloorSelection({ repo, view }) {
  const home = resolveAgentHome(path.dirname(fileURLToPath(import.meta.url)));
  let agent = null;
  let configError = null;
  try { agent = loadAgentConfig(home); } catch (e) { configError = e; }
  const override = process.env.INSTAR_MERGE_FLOOR === 'actions' ? 'actions' : undefined;
  let token = agent?.inlineToken ?? null;
  let tokenTried = false;
  const serverGet = async (p) => {
    if (!token && !tokenTried && agent?.tokenSource === 'vault') { tokenTried = true; token = resolveVaultToken(home); }
    return makeServerGet({ port: agent?.port ?? null, token })(p);
  };
  const serverPost = async (p, body) => {
    if (!token && !tokenTried && agent?.tokenSource === 'vault') { tokenTried = true; token = resolveVaultToken(home); }
    return makeServerPost({ port: agent?.port ?? null, token })(p, body);
  };
  const sel = configError && !override
    ? { floor: 'local', refusal: { result: UNMEASURABLE, problems: [`agent config unreadable: ${String(configError.message).slice(0, 200)}`] } }
    : await selectSafeMergeFloor({ repo, view, agent, override, serverGet });
  return { sel, agent, serverGet, serverPost };
}

/**
 * The §3 predicate's inputs, gathered fresh (server index + GitHub), then
 * judged by `evaluateLocalPredicate`. Any read failure is unmeasurable.
 *
 * @param {object} a
 * @param {string} a.repo
 * @param {number|string} a.pr
 * @param {string} a.pinnedHead           the head safe-merge pinned (must still be the head)
 * @param {object} a.status               /local-verify/status body
 * @param {ReturnType<typeof parseAgentServerConfig>} a.agent
 * @param {(p: string) => Promise<{status: number, body: any}>} a.serverGet
 * @param {(args: string[]) => any} a.ghJson
 * @param {(args: string[]) => string|null} a.ghText  raw text, null on failure
 * @param {(p: string, body: object) => Promise<{status: number, body: any}>} [a.serverPost]  enqueues a verify when there is no record
 */
export async function checkLocalFloor({ repo, pr, pinnedHead, status, agent, serverGet, serverPost, ghJson: readJson, ghText, onAdmitted }) {
  const refuse = (result, ...problems) => ({ ok: false, result, problems });
  let live;
  try { live = readJson(floorViewArgs(repo, pr)); } catch (e) {
    return refuse(UNMEASURABLE, `PR re-read failed: ${String(e?.message ?? e).slice(0, 200)}`);
  }
  if (!SHA40_RE.test(String(live?.headRefOid ?? '')) || typeof live?.baseRefName !== 'string') return refuse(UNMEASURABLE, 'PR re-read returned no valid head/base');
  if (live.headRefOid !== pinnedHead) return refuse('refused:head-moved', `head moved to ${live.headRefOid}`);
  const q = `?pr=${encodeURIComponent(String(pr))}&head=${live.headRefOid}&base=${encodeURIComponent(live.baseRefName)}`;
  let rec;
  try { rec = await serverGet(`/local-verify/record${q}`); } catch (e) {
    return refuse(UNMEASURABLE, `record read failed: ${String(e?.message ?? e).slice(0, 200)}`);
  }
  if (!rec || (rec.status !== 200 && rec.status !== 404)) return refuse(UNMEASURABLE, `GET /local-verify/record answered ${rec?.status ?? 'nothing'}`);
  const record = rec.status === 200 ? (rec.body?.record ?? null) : null;
  if (!record) {
    // No record: ask the server to verify this PR (§2 "Other eligible PRs are
    // verified on request") and answer verify-pending with the POST's outcome.
    // Only a POST that cannot be made or read stays unmeasurable.
    if (typeof serverPost !== 'function') return refuse(UNMEASURABLE, 'no local-verify record in the server index for this (pr, head, base)');
    let post;
    try { post = await serverPost('/local-verify', { pr: Number(pr) }); } catch (e) {
      return refuse(UNMEASURABLE, `no record, and the verify request failed: ${String(e?.message ?? e).slice(0, 200)}`);
    }
    const outcome = verifyRequestOutcome(post);
    if (!outcome) return refuse(UNMEASURABLE, `no record, and the verify request answered ${post?.status ?? 'nothing'}`);
    return refuse('refused:verify-pending', `no local-verify record yet for head ${live.headRefOid}; verify request: ${outcome}`);
  }
  let files;
  try {
    const pages = readJson(filesArgs(repo, pr));
    files = (Array.isArray(pages) ? pages : [pages]).flat().map(f => ({ filename: String(f?.filename ?? ''), status: String(f?.status ?? '') }));
  } catch (e) {
    return refuse(UNMEASURABLE, `changed-file read failed: ${String(e?.message ?? e).slice(0, 200)}`);
  }
  const decisionRecords = decisionRecordPaths(files).map(p => {
    const t = ghText(rawFileArgs(repo, p, live.headRefOid));
    try { return JSON.parse(t ?? ''); } catch { return {}; } // same as the CI check: an unreadable record covers nothing
  });
  const authorType = live.author?.is_bot === true ? 'Bot' : 'User';
  const bodyChecks = runLocalBodyChecks({ title: live.title, body: live.body, authorLogin: live.author?.login ?? '', authorType, files, decisionRecords });
  const verdict = evaluateLocalPredicate({
    repo, pr: Number(pr), livePr: { headRefOid: live.headRefOid, baseRefName: live.baseRefName }, record,
    mainHealth: status?.mainHealth ?? null, bodyChecks,
  });
  if (verdict.ok) onAdmitted?.(record);
  return verdict;
}

// ---------------------------------------------------------------------------
// gh invocation layer (sync is fine — this is a standalone CLI, not server code)
// ---------------------------------------------------------------------------

/**
 * Output cap for one gh call. Node's default (1 MiB) is smaller than GitHub's answer for a
 * large PR (the files list of a 150-file PR with patches; a long review history), and
 * spawnSync then fails with ENOBUFS: the precheck could not read its own answer and the
 * merge was refused `contexts-unverifiable` three times running (PR 2900 on 2026-11-08,
 * PR 3053 on 2026-11-15, each green and authorized). 64 MiB is far above any real answer
 * and still bounded.
 */
export const GH_MAX_BUFFER_BYTES = 64 * 1024 * 1024;

/**
 * Answers to the independent opening questions of ONE hand-off, asked at the same time by
 * `askTogether`. Emptied before the final guard and the merge, which always ask anew.
 */
const heldAnswers = new Map();
const heldAnswer = (args) => heldAnswers.get(JSON.stringify(args));

/** One gh call that does not block the others. Never throws; `status` is null when gh did not finish. */
function ghAsync(args, timeout = 0) {
  return new Promise((resolve) => {
    execFile('gh', args, { encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES, timeout }, (error, stdout, stderr) => {
      resolve({ status: error ? (typeof error.code === 'number' ? error.code : null) : 0, stdout, stderr });
    });
  });
}

/** `ghJson` without blocking; never a held answer. */
async function ghJsonAsync(args) {
  const r = await ghAsync(args);
  if (r.status !== 0) throw new Error(`gh ${args.slice(0, 3).join(' ')} exited ${r.status}: ${(r.stderr || '').slice(0, 400)}`);
  return JSON.parse(r.stdout);
}

const prPath = (repo, pr) => `repos/${repo}/pulls/${pr}`;
const filesArgs = (repo, pr) => ['api', `${prPath(repo, pr)}/files?per_page=100`, '--paginate', '--slurp'];
const floorViewArgs = (repo, pr) => ['pr', 'view', String(pr), '--repo', repo, '--json', 'headRefOid,baseRefName,state,title,body,author'];
const rawFileArgs = (repo, file, ref) => ['api', `repos/${repo}/contents/${file}?ref=${encodeURIComponent(ref)}`, '-H', 'Accept: application/vnd.github.raw'];
const CODEOWNERS_PATH = '.github/CODEOWNERS';

/**
 * Asks what the checks below need at the same time instead of one after the other. It decides
 * nothing: every check still runs in its order and judges the same answer. A failed or slow question
 * is not held, so its check asks it itself, with its own retries. The one failure held is the 404 of
 * classic branch protection, a definite answer for a login that may not read it.
 */
async function askTogether({ repo, pr, view }) {
  const base = view.baseRefName || 'main';
  const protection = `repos/${repo}/branches/${base}/protection`;
  const ask = async (args) => {
    const r = await ghAsync(args, 15_000);
    if (r.status !== 0 && !(args[1] === protection && r.status !== null && /HTTP 404/.test(r.stderr || ''))) return null;
    heldAnswers.set(JSON.stringify(args), r);
    return r.stdout;
  };
  const askThen = async (args, next) => {
    const text = await ask(args);
    try { if (text) await Promise.all(next(JSON.parse(text)).map(ask)); }
    catch { /* @silent-fallback-ok: the check asks for itself and judges */ }
  };
  const group = isGroupPromotion({ headRef: view.headRefName, baseRef: base });
  await Promise.all([
    askThen(['api', prPath(repo, pr)], (d) => (group ? parseGroupMembers(d.body ?? '', { self: Number(pr) }).members.map((n) => ['api', prPath(repo, n)]) : [])),
    askThen(filesArgs(repo, pr), (pages) => decisionRecordPaths(pages.flat()).slice(0, 5).map((f) => rawFileArgs(repo, f, view.headRefOid))),
    askThen(['api', `repos/${repo}/rules/branches/${base}`], (rules) => (extractRulesetReviewPolicy(rules).codeOwnerReviewRequired ? [rawFileArgs(repo, CODEOWNERS_PATH, base)] : [])),
    ...[
      floorViewArgs(repo, pr),
      ['api', 'user'],
      ['api', `${prPath(repo, pr)}/commits?per_page=100`],
      ['api', `repos/${repo}/branches/${base}`],
      ['api', protection],
    ].map(ask),
  ]);
}

/** The constitution check's read of a PR, from the held answers when both parts are there. */
function readPrHeld(repo, number) {
  const pull = heldAnswer(['api', prPath(repo, number)]);
  const files = heldAnswer(filesArgs(repo, number));
  return pull && files
    ? readPr(repo, number, { ghFn: () => pull.stdout, ghPagesFn: () => JSON.parse(files.stdout).flat() })
    : readPr(repo, number);
}

function gh(args, { allowFail = false } = {}) {
  const r = heldAnswer(args) ?? spawnSync('gh', args, { encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES });
  if (r.error) throw new Error(`gh spawn failed: ${r.error.message}`);
  if (r.status !== 0 && !allowFail) {
    throw new Error(`gh ${args.slice(0, 3).join(' ')} exited ${r.status}: ${(r.stderr || '').slice(0, 400)}`);
  }
  return r;
}

function ghJson(args) {
  const r = gh(args);
  try {
    return JSON.parse(r.stdout);
  } catch {
    throw new Error(`gh ${args.slice(0, 3).join(' ')} returned unparseable JSON`);
  }
}

const VERCEL_FORK_DESCRIPTION = 'Authorization required to deploy.';
const VERCEL_FORK_TARGET_PREFIX = 'https://vercel.com/git/authorize?';

/**
 * Vercel refuses to build a preview for a fork's commit until a team member grants it, and reports that
 * as a failed status. Nothing was built or tested, so it says nothing about the change, and every fork
 * PR (all feedback executor PRs) would otherwise be refused forever. Drop that one row only when the PR
 * is a verified fork and every Vercel status on the head is exactly that refusal; anything else about
 * a Vercel row, such as a real build failure, still refuses.
 */
export function dropForkVercelAuthorizationRefusal(rows, { isCrossRepository, statuses }) {
  if (isCrossRepository !== true) return rows;
  const vercel = (statuses ?? []).filter((st) => st?.context === 'Vercel');
  const onlyRefusal = vercel.length > 0 && vercel.every((st) => st.state === 'failure'
    && st.description === VERCEL_FORK_DESCRIPTION
    && typeof st.target_url === 'string' && st.target_url.startsWith(VERCEL_FORK_TARGET_PREFIX));
  if (!onlyRefusal) return rows;
  // A commit status has no workflow. A GitHub Actions job that happens to be named Vercel does, and stays red.
  return rows.filter((row) => !(String(row?.name ?? '') === 'Vercel' && !row?.workflow && String(row?.bucket ?? '').toLowerCase() === 'fail'));
}

function fetchHeadStatusDetails(repo, headSha) {
  return ghJson(['api', `repos/${repo}/commits/${headSha}/status?per_page=100`])?.statuses ?? [];
}

function checksWithoutForkVercelRefusal(rows, view, repo, headSha) {
  if (view?.isCrossRepository !== true || !rows.some((row) => String(row?.name ?? '') === 'Vercel')) return rows;
  const kept = dropForkVercelAuthorizationRefusal(rows, { isCrossRepository: true, statuses: fetchHeadStatusDetails(repo, headSha) });
  if (kept.length !== rows.length) console.error('safe-merge: ignoring Vercel "Authorization required to deploy" on this fork PR; nothing was built.');
  return kept;
}

function fetchChecksRows(pr, repo) {
  // gh pr checks exits non-zero when checks are failing/pending; capture either way.
  // The run times are what lets classifyChecks keep only the latest run per name.
  const r = gh(['pr', 'checks', pr, '--repo', repo, '--json', 'name,state,bucket,startedAt,completedAt,workflow'], { allowFail: true });
  return parseChecksRows(r.stdout, r.stderr);
}

/** gh's answer for a head GitHub has not registered any check run on yet (e.g. right after a push). */
const NO_CHECKS_REPORTED_RE = /no checks reported/i;
export class NoChecksReportedError extends Error {}

/**
 * Parse `gh pr checks --json` output. An empty stdout whose stderr says "no checks
 * reported" (seen right after a push, PRs 2296/2314) is ZERO rows — not settled,
 * so the caller keeps waiting. Any other unparseable, non-array or empty answer
 * throws (retried, then contexts-unverifiable).
 */
export function parseChecksRows(stdout, stderr = '') {
  const err = String(stderr || '').trim().slice(0, 200);
  const errNote = err ? ` (stderr: ${err})` : '';
  if (!String(stdout || '').trim() && NO_CHECKS_REPORTED_RE.test(String(stderr || ''))) return [];
  let rows;
  try {
    rows = JSON.parse(stdout);
  } catch {
    throw new Error(`gh pr checks returned unparseable JSON: ${String(stdout || '').slice(0, 200)}${errNote}`);
  }
  if (!Array.isArray(rows)) throw new Error(`gh pr checks returned a non-array: ${String(stdout || '').slice(0, 200)}${errNote}`);
  if (rows.length === 0) throw new NoChecksReportedError(`gh pr checks returned no checks${errNote}`);
  return rows;
}

/** Backoff (ms) between the extra reads of an empty/unparseable checks response. */
export const CHECKS_READ_RETRY_BACKOFF_MS = [5_000, 10_000];

/**
 * Read the checks, retrying a transient empty/unparseable response (seen once
 * from gh) a couple of times with a short backoff. Throws the last error when
 * every read failed, or once the merge deadline has passed (no retry after it)
 * — the caller refuses `contexts-unverifiable`.
 */
export function readChecksWithRetry(read, sleepFn, backoffMs = CHECKS_READ_RETRY_BACKOFF_MS, deadline = Infinity, now = Date.now) {
  let lastErr;
  for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
    if (attempt > 0) {
      if (now() > deadline) break; // past the merge deadline: refuse now, never wait longer
      sleepFn(backoffMs[attempt - 1]);
    }
    try {
      return read();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

/**
 * The opening PR read with the checks read's backoff, kept strictly inside the deadline: a wait
 * starts only when it ENDS before the deadline, and the clock is read again after it (a sleep can
 * overrun), so no read starts at or after the deadline. Throws the last error when every read
 * failed (the caller refuses error:pr-unreadable).
 */
export function readOpeningWithRetry(read, sleepFn, backoffMs = CHECKS_READ_RETRY_BACKOFF_MS, deadline = Infinity, now = Date.now) {
  let lastErr;
  for (let attempt = 0; attempt <= backoffMs.length; attempt++) {
    if (attempt > 0) {
      const wait = backoffMs[attempt - 1];
      if (now() + wait >= deadline) break; // the wait would reach the deadline: refuse now
      sleepFn(wait);
      if (now() >= deadline) break; // the sleep overran into the deadline: no read after it
    }
    try {
      return read();
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr;
}

/** The rule-book check could not read GitHub. Not a refusal: nothing about the PR needs changing. */
export const COUNTERPART_UNREADABLE = 'error:counterpart-unreadable';

/**
 * True when a Rule 119 refusal only says that GitHub could not be read just then. A definite answer
 * (a 4xx other than 408, 425 and 429, such as a named counterpart that does not exist) stays a refusal.
 * It goes by the code gh printed; an error without a visible code counts as a failed read.
 */
export function isFailedPairingRead(refusal) {
  return (refusal?.state === 'unread' || refusal?.state === 'unknown')
    && !/\bHTTP 4(?!08|25|29)\d\d\b/.test(String(refusal.detail));
}

/**
 * The Rule 119 check with the opening read's backoff: no wait and no repeated read starts at or after
 * the deadline (a read already running may cross it). A read that keeps failing comes back under its
 * own name and its own message: on 20 Dec #4840 passed its full run, one timed-out read was reported as
 * a missing counterpart line, and its next look was set 15 minutes later for a line nobody owed.
 */
export function pairingWithRetry(check, sleepFn, backoffMs = CHECKS_READ_RETRY_BACKOFF_MS, deadline = Infinity, now = Date.now) {
  let last = null;
  try {
    return readOpeningWithRetry(() => {
      last = check();
      if (isFailedPairingRead(last)) throw new Error(String(last.detail));
      return last;
    }, sleepFn, backoffMs, deadline, now);
  } catch (e) {
    if (!isFailedPairingRead(last)) throw e;
    return {
      result: COUNTERPART_UNREADABLE, state: last.state, detail: last.detail,
      message: `safe-merge: could not read GitHub for the constitution counterpart check: ${last.detail}. Not merged. Retry; nothing about the PR needs changing.`,
    };
  }
}

/**
 * Pure read of branch-protection data. `branchData` is `GET /branches/<b>`
 * (readable by a non-admin); `protectionData` is `GET /branches/<b>/protection`
 * when it was readable (an admin token), else null. Required contexts come
 * from `protection.required_status_checks` (`contexts` and/or
 * `checks[].context`), unioned with the admin view when present.
 * `reviewsRequired` is the classic required-reviews setting and is true only
 * when the admin view was readable and shows it; otherwise review
 * requirements come from the ruleset policy (`fetchRulesetReviewPolicy`).
 */
export function extractBranchProtection(branchData, protectionData) {
  const contexts = new Set();
  const addChecks = rsc => {
    for (const c of rsc?.contexts ?? []) if (typeof c === 'string' && c) contexts.add(c);
    for (const c of rsc?.checks ?? []) if (typeof c?.context === 'string' && c.context) contexts.add(c.context);
  };
  addChecks(branchData?.protection?.required_status_checks);
  if (protectionData) addChecks(protectionData.required_status_checks);
  return {
    contexts: [...contexts],
    reviewsRequired: protectionData ? protectionData.required_pull_request_reviews != null : false,
  };
}

/**
 * Classic branch protection, read the way a NON-admin can see it. A 404 from
 * `/protection` is what a non-admin always gets, so it no longer means "no
 * protection" (that misread hid `main`'s 12 required Actions contexts); the
 * contexts come from `GET /branches/<b>`, whose failure is unverifiable.
 * `run` is injectable for tests.
 */
export function fetchProtectionContexts(repo, branch, run = gh) {
  const b = run(['api', `repos/${repo}/branches/${branch}`], { allowFail: true });
  if (b.status !== 0) {
    throw new Error(`branch protection unverifiable: ${(b.stderr || '').slice(0, 300)}`);
  }
  let branchData;
  try { branchData = JSON.parse(b.stdout); } catch {
    throw new Error('branch protection unverifiable: GET /branches returned unparseable JSON');
  }
  let protectionData = null;
  const p = run(['api', `repos/${repo}/branches/${branch}/protection`], { allowFail: true });
  if (p.status === 0) {
    try { protectionData = JSON.parse(p.stdout); } catch {
      throw new Error('branch protection unverifiable: GET /protection returned unparseable JSON');
    }
  } else if (!/HTTP 40[34]/.test(p.stderr || '') && !/Branch not protected/i.test(p.stderr || '')) {
    // 404/403 = not readable by this login (or genuinely unprotected): the
    // classic review flag is then false and /branches is authoritative for
    // contexts. Anything else is unverifiable.
    throw new Error(`branch protection unverifiable: ${(p.stderr || '').slice(0, 300)}`);
  }
  return extractBranchProtection(branchData, protectionData);
}

/** Combined-status entries for the head (where `instar/local-verify` lives). */
function fetchCommitStatuses(repo, headSha) {
  const resp = ghJson(['api', `repos/${repo}/commits/${headSha}/status?per_page=100`]);
  return (resp?.statuses ?? []).map(st => ({ context: st?.context ?? '', state: st?.state ?? '' }));
}

function fetchRulesetContexts(repo, branch) {
  const r = gh(['api', `repos/${repo}/rules/branches/${branch}`], { allowFail: true });
  if (r.status !== 0) {
    if (/HTTP 404/.test(r.stderr || '')) return [];
    throw new Error(`branch rulesets unverifiable: ${(r.stderr || '').slice(0, 300)}`);
  }
  const rules = JSON.parse(r.stdout);
  const contexts = [];
  for (const rule of Array.isArray(rules) ? rules : []) {
    if (rule?.type === 'required_status_checks') {
      for (const c of rule?.parameters?.required_status_checks ?? []) {
        if (c?.context) contexts.push(c.context);
      }
    }
  }
  return contexts;
}

function fetchRulesetReviewPolicy(repo, branch) {
  const r = gh(['api', `repos/${repo}/rules/branches/${branch}`], { allowFail: true });
  if (r.status !== 0) {
    if (/HTTP 404/.test(r.stderr || '')) return { reviewsRequired: false, lastPushApprovalRequired: false };
    throw new Error(`branch rulesets unverifiable: ${(r.stderr || '').slice(0, 300)}`);
  }
  return extractRulesetReviewPolicy(JSON.parse(r.stdout));
}

/** Who to ask for the approval: --request-review-from, else the repo owner. Never the PR author (GitHub rejects it). */
function resolveReviewers(repo, args, view) {
  let logins = Array.isArray(args.requestReviewFrom) && args.requestReviewFrom.length > 0 ? [...args.requestReviewFrom] : [];
  if (logins.length === 0) {
    try {
      const owner = ghJson(['repo', 'view', repo, '--json', 'owner'])?.owner?.login;
      if (owner) logins = [owner];
    } catch { /* fall through — no default reviewer resolvable */ }
  }
  return resolveReviewerLogins({ explicit: logins, author: view?.author?.login });
}

/** Request review from `logins` on the PR. Idempotent at GitHub (re-requesting is a no-op). Never throws. */
function requestReviewers(repo, pr, logins) {
  if (!logins.length) return { requested: [], error: 'no-reviewer-resolvable' };
  const args = ['api', '-X', 'POST', `repos/${repo}/pulls/${pr}/requested_reviewers`];
  for (const l of logins) args.push('-f', `reviewers[]=${l}`);
  const r = gh(args, { allowFail: true });
  if (r.status !== 0) return { requested: [], error: (r.stderr || '').slice(0, 200) };
  return { requested: confirmedRequested(r.stdout, logins), error: null };
}

/**
 * Refuse-with-a-link: the base branch needs a human approval that `--admin`
 * cannot (and must not) bypass. Request the review so the operator's next
 * step is ONE click, emit the distinct `refused:approval-required` slug with
 * the direct Files-tab URL, and exit 1. This is the 2026-08-22 process fix:
 * the operator should never have to ask the agent to request a review.
 */
function refuseApprovalRequired({ repo, pr, view, args, policy, via }) {
  const reviewers = resolveReviewers(repo, args, view);
  const rq = requestReviewers(repo, pr, reviewers);
  const reviewUrl = reviewUrlFor(repo, pr);
  result({
    result: 'refused:approval-required',
    pr: Number(pr),
    reviewUrl,
    reviewersRequested: rq.requested,
    ...(rq.error ? { requestError: rq.error } : {}),
    reviewDecision: view?.reviewDecision ?? null,
    policy,
    via,
  });
  console.error(`safe-merge: REFUSING — the base branch requires an approval from someone other than the pusher (${via}). ` +
    (rq.requested.length ? `Review requested from ${rq.requested.join(', ')}. ` : `Could not request a reviewer (${rq.error}). `) +
    `Approve here: ${reviewUrl}`);
  process.exit(1);
}

function fetchCheckRunsWithProducers(repo, headSha) {
  const runsResp = ghJson(['api', `repos/${repo}/commits/${headSha}/check-runs?per_page=100`, '--paginate', '--slurp']);
  const pages = Array.isArray(runsResp) ? runsResp : [runsResp];
  const checkRunsRaw = pages.flatMap(p => p?.check_runs ?? []);
  const wfResp = ghJson(['api', `repos/${repo}/actions/runs?head_sha=${headSha}&per_page=100`, '--paginate', '--slurp']);
  const wfPages = Array.isArray(wfResp) ? wfResp : [wfResp];
  const workflowRuns = wfPages.flatMap(p => p?.workflow_runs ?? []);
  const pathBySuite = new Map();
  for (const wr of workflowRuns) {
    if (wr?.check_suite_id != null && wr?.path) pathBySuite.set(wr.check_suite_id, wr.path);
  }
  return checkRunsRaw.map(cr => ({
    name: cr?.name ?? '',
    conclusion: cr?.conclusion ?? '',
    appSlug: cr?.app?.slug ?? null,
    workflowPath: pathBySuite.get(cr?.check_suite?.id) ?? null,
  }));
}

/**
 * True when no GitHub Actions check run exists on the head. "No checks ran"
 * is NOT green: it looks like "all green" at a glance, and with no required
 * checks GitHub's native auto-merge would merge it at once (PR #2302,
 * 2026-10-22: pull_request never fired; only Vercel reported).
 */
export function noActionsChecksRan(checkRuns) {
  return !(checkRuns ?? []).some(cr => cr?.appSlug === 'github-actions');
}

/**
 * The one base a PR may merge into (ACT-053, 2026-11-02). ci.yml runs the
 * suite only for PRs into main and the required checks are scoped to main, so
 * a PR into a feature branch (a stacked PR) runs no suite on GitHub yet shows
 * mergeStateStatus CLEAN — and `--auto` would let GitHub merge it at once
 * (PR #2202 merged branch-to-branch on 2026-10-19). Stacks still work: review
 * them in place, then merge the bottom PR into main; the next PR is retargeted
 * to main and verified there. Running the full suite on every stacked push
 * would double CI load on an allowance already saturated (see ci.yml).
 */
export const MERGE_BASE = 'main';

/** Pure: null when the base is mergeable, else the refusal for it. */
export function nonMainBaseRefusal(baseRefName) {
  const base = typeof baseRefName === 'string' ? baseRefName : '';
  if (base === MERGE_BASE) return null;
  return {
    result: 'refused:non-main-base',
    base: base || null,
    message: `safe-merge: REFUSING — this PR's base is ${base ? `"${base}"` : 'unreadable'}, not ${MERGE_BASE}. ` +
      `Nothing runs the test suite on GitHub for a PR into a feature branch, so a green badge there means nothing. ` +
      `Merge the PR below it into ${MERGE_BASE} first, then retarget this PR to ${MERGE_BASE} (gh pr edit <PR#> --base ${MERGE_BASE}). ` +
      `Retargeting alone starts no CI run: push a commit (e.g. rebase onto ${MERGE_BASE}) or close and reopen the PR, then retry once CI is green.`,
  };
}

function refuseNoChecksRan(pr, head) {
  result({ result: 'refused:no-checks-ran', pr: Number(pr), head });
  console.error(`safe-merge: REFUSING — NO GitHub Actions checks ran on head ${String(head).slice(0, 12)}. This is NOT green. CI never started (a conflict with main can suppress pull_request); rebase or trigger the workflow, then retry.`);
  process.exit(1);
}

/** Raw text of a gh call; null on failure. */
function ghText(args) {
  const r = gh(args, { allowFail: true });
  return r.status === 0 ? r.stdout : null;
}

/**
 * The agent home that owns THIS copy of safe-merge, derived from the script's
 * own location, never from the environment:
 *  - an installed copy (`<home>/.instar/shadow-install/node_modules/instar/scripts/`,
 *    the one the green-PR watcher runs) resolves to `<home>` from the path itself,
 *    when `<home>/.instar/config.json` exists (else the git rule below).
 *    Before this, it resolved only by accident — through the git repo the agent
 *    home happens to be — and to `…/node_modules/instar` on an agent home that
 *    is not a git checkout;
 *  - a source checkout resolves to the parent of the git common dir (a worktree
 *    under `<home>/.worktrees/` resolves to `<home>`).
 */
export function installedAgentHome(scriptDir) {
  const parts = path.resolve(scriptDir).split(path.sep);
  for (let i = parts.length - 1; i >= 1; i--) {
    if (parts[i] === 'shadow-install' && parts[i - 1] === '.instar' && i >= 2) {
      const home = parts.slice(0, i - 1).join(path.sep) || path.sep;
      // Only an agent home carries .instar/config.json; a user-level
      // ~/.instar/shadow-install must not resolve to ~ (falls through to git).
      return fs.existsSync(path.join(home, '.instar', 'config.json')) ? home : null;
    }
  }
  return null;
}

export function resolveAgentHome(scriptDir, run = spawnSync) {
  const installed = installedAgentHome(scriptDir);
  if (installed) return installed;
  // Every GIT_* variable is dropped: an inherited GIT_DIR or GIT_COMMON_DIR would
  // make git answer for another repository, and so point this at another agent's
  // config file, server and token (second-pass finding).
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = run('git', ['-C', scriptDir, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf-8', env });
  const common = r?.status === 0 ? String(r.stdout ?? '').trim() : '';
  if (common && path.basename(common) === '.git') return path.dirname(common);
  return path.dirname(scriptDir);
}

/** null when the agent has no config file (plain install); throws when it is unreadable. */
function loadAgentConfig(home) {
  const file = path.join(home, '.instar', 'config.json');
  if (!fs.existsSync(file)) return null;
  return parseAgentServerConfig(fs.readFileSync(file, 'utf-8'));
}

/** The vault-backed token, through the agent's own secret-get script (captured through its private pipe). */
function resolveVaultToken(home) {
  const script = path.join(home, '.instar', 'scripts', 'secret-get.mjs');
  if (!fs.existsSync(script)) return null;
  const r = spawnSync(process.execPath, [script, 'authToken', '--pipe-fd3'], { stdio: ['ignore', 'pipe', 'pipe', 'pipe'], cwd: home, encoding: 'utf-8', timeout: 15_000 });
  return r.status === 0 ? r.output?.[3] || r.stdout || null : null;
}

/**
 * GET against the agent's own server (loopback, port + token from the config
 * file). Resolves `{status, body}`; rejects on a transport failure.
 */
export function makeServerPost({ port, token, timeoutMs = 15_000, fetchImpl = fetch }) {
  return async (p, body) => {
    if (!port || !token) throw new Error('agent server port/token not configured');
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`http://127.0.0.1:${port}${p}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctl.signal,
      });
      let out = null;
      try { out = await res.json(); } catch { out = null; }
      return { status: res.status, body: out };
    } finally {
      clearTimeout(t);
    }
  };
}

export function makeServerGet({ port, token, timeoutMs = 15_000, fetchImpl = fetch }) {
  return async (p) => {
    if (!port || !token) throw new Error('agent server port/token not configured');
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`http://127.0.0.1:${port}${p}`, { headers: { Authorization: `Bearer ${token}`, Connection: 'close' }, signal: ctl.signal });
      let body = null;
      try { body = await res.json(); } catch { body = null; }
      return { status: res.status, body };
    } catch (error) {
      if (ctl.signal.aborted) throw new Error('loopback GET timed out');
      const code = error?.cause?.code;
      if (['ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT', 'UND_ERR_SOCKET'].includes(code)) {
        throw new Error(`loopback GET transport error (${code})`);
      }
      throw error;
    } finally {
      clearTimeout(t);
    }
  };
}

function result(obj) {
  console.log(`safe-merge-result: ${JSON.stringify(obj)}`);
}

function sleep(ms) {
  spawnSync(process.platform === 'win32' ? 'timeout' : 'sleep', [String(Math.ceil(ms / 1000))]);
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

/**
 * The review prechecks both floors run (classic required reviews, when the
 * admin view is readable; the ruleset review policy with the request-and-link
 * refusal). Exits on refusal; returns the protection read for the caller.
 * Throws on an unverifiable read (the caller maps it to contexts-unverifiable).
 */
function reviewPrecheck({ repo, pr, view, args }) {
  const protection = fetchProtectionContexts(repo, view.baseRefName || 'main');
  if (!reviewPrecheckPasses({ classicReviewsRequired: protection.reviewsRequired, reviewDecision: view.reviewDecision })) {
    result({ result: 'refused:reviews-required', reviewDecision: view.reviewDecision ?? null });
    console.error('safe-merge: REFUSING — required-review protection exists and is unsatisfied. --admin would bypass it un-re-imposed.');
    process.exit(1);
  }
  // RULESET review policy (classic protection above is not the only source).
  // Read it BEFORE attempting the merge so a required non-pusher approval is
  // answered by REQUESTING the review + handing back the link — not by a
  // failed `gh pr merge` and a reviewer-less PR (2026-08-22, PR #1963).
  const reviewPolicy = fetchRulesetReviewPolicy(repo, view.baseRefName || 'main');
  if (!reviewPrecheckPasses({ policy: reviewPolicy, reviewDecision: view.reviewDecision })) {
    refuseApprovalRequired({ repo, pr, view, args, policy: reviewPolicy, via: 'ruleset-precheck' });
  }
  // require_code_owner_review: a PR touching a CODEOWNERS-owned path (the constitution)
  // waits for the code owner — never try a merge GitHub will refuse.
  if (reviewPolicy.codeOwnerReviewRequired === true && view.reviewDecision !== 'APPROVED') {
    const { rules, files } = fetchCodeOwnership(repo, pr, view.baseRefName || 'main');
    const owned = codeOwnedFiles(files, rules);
    if (codeOwnerReviewPending({ policy: reviewPolicy, ownedFiles: owned, reviewDecision: view.reviewDecision })
      && !codeOwnerApprovedAtHead({ reviewDecision: view.reviewDecision, files, rules, reviews: view.reviewDecision ? [] : fetchReviews(repo, pr), headSha: args.matchHeadCommit ?? view.headRefOid })) {
      refuseApprovalRequired({ repo, pr, view, args, policy: { ...reviewPolicy, codeOwnedFiles: owned.slice(0, 10) }, via: 'code-owner-review' });
    }
  }
  return protection;
}

/** Pure: the code-owner review GitHub requires is still outstanding for these owned files. */
export function codeOwnerReviewPending({ policy, ownedFiles, reviewDecision }) {
  return !reviewPrecheckPasses({ policy, reviewDecision, codeOwnedTouched: (ownedFiles ?? []).length > 0 });
}

/** The base branch's CODEOWNERS rules and the PR's changed files. Throws when unreadable. */
function fetchCodeOwnership(repo, pr, base) {
  const co = gh(rawFileArgs(repo, CODEOWNERS_PATH, base), { allowFail: true });
  let rules;
  if (co.status === 0) rules = parseCodeowners(co.stdout);
  else if (/HTTP 404/.test(co.stderr || '')) rules = [];
  if (!rules) throw new Error(`CODEOWNERS unverifiable: ${(co.stderr || '').slice(0, 200)}`);
  const pages = ghJson(filesArgs(repo, pr));
  const files = (Array.isArray(pages) ? pages : [pages]).flat().map(f => String(f?.filename ?? '')).filter(Boolean);
  return { rules, files };
}

/** The PR's reviews, in the shape approvedAtHead reads. Throws when unreadable. */
function fetchReviews(repo, pr) {
  const pages = ghJson(['api', `repos/${repo}/pulls/${pr}/reviews?per_page=100`, '--paginate', '--slurp']);
  return (Array.isArray(pages) ? pages : [pages]).flat().map(r => ({ login: String(r?.user?.login ?? ''), state: String(r?.state ?? ''), commitId: String(r?.commit_id ?? ''), submittedAt: r?.submitted_at }));
}

/** Retarget open dependents before branch cleanup can delete their base. `listOnly` writes nothing. */
export function stackedBranchProtection({ repo, pr, pinnedHead, api = ghJson, listOnly = false }) {
  const parent = api(['api', `repos/${repo}/pulls/${pr}`]);
  const head = parent?.head;
  if (parent?.state !== 'open' || parent.draft === true || head?.sha !== pinnedHead || !head?.ref
      || !head.repo?.full_name || parent.base?.ref !== 'main'
      || parent.base.repo?.full_name?.toLowerCase() !== repo.toLowerCase()) {
    throw new Error('parent head, base or draft state changed before checking dependent pull requests');
  }
  const headRepo = head.repo.full_name;
  const list = () => {
    const pages = api(['api',
      `repos/${headRepo}/pulls?state=open&base=${encodeURIComponent(head.ref)}&per_page=100`,
      '--paginate', '--slurp',
    ]);
    if (!Array.isArray(pages) || pages.length === 0 || pages.some((page) => !Array.isArray(page))) {
      throw new Error('unreadable dependent pull request list');
    }
    const dependents = pages.flat();
    if (dependents.some((child) => !Number.isSafeInteger(child?.number) || child.number < 1
      || child.state !== 'open' || child.base?.ref !== head.ref || typeof child.head?.sha !== 'string')) {
      throw new Error('invalid dependent pull request list');
    }
    return dependents;
  };
  const dependents = list();
  if (listOnly || dependents.length === 0) return dependents.map((child) => child.number);
  if (headRepo.toLowerCase() !== repo.toLowerCase()) {
    throw new Error('dependent pull requests in a fork cannot be retargeted across repositories');
  }
  const moved = [];
  for (const child of dependents) {
    const target = `repos/${repo}/pulls/${child.number}`;
    const current = api(['api', target]);
    if (current?.state !== 'open' || current.base?.ref !== head.ref || current.head?.sha !== child.head.sha) {
      throw new Error(`dependent PR #${child.number} changed while preparing to retarget it`);
    }
    const updated = api(['api', '--method', 'PATCH', target, '-f', 'base=main']);
    if (updated?.state !== 'open' || updated.base?.ref !== 'main'
        || updated.head?.sha !== child.head.sha || updated.draft !== current.draft) {
      throw new Error(`could not confirm base change for PR #${child.number}`);
    }
    moved.push(child.number);
    try {
      api(['api', '--method', 'POST', `repos/${repo}/issues/${child.number}/comments`, '-f',
        `body=Safe merge changed this pull request's base to main before merging parent #${pr}, so it stays open if the parent branch is deleted. The head and draft status stayed the same.`]);
    } catch {
      // GitHub already recorded the confirmed base change on the child's timeline.
      console.warn(`safe-merge: retargeted PR #${child.number}, but could not confirm its explanatory comment.`);
    }
  }
  if (list().length > 0) throw new Error('open pull requests still depend on the parent branch');
  return moved;
}

/** The head-pinned merge plus the independent confirmation (B10). Always exits. */
async function mergeAndConfirm({ repo, pr, view, args, pinnedHead, admin }) {
  heldAnswers.clear(); // From here on every question goes to GitHub again.
  console.log(`safe-merge: merging PR #${pr} (${args.method}${admin ? ' --admin' : ''}, head ${pinnedHead.slice(0, 12)})...`);
  const mergeArgs = ['pr', 'merge', pr, '--repo', repo, args.method, '--match-head-commit', pinnedHead];
  // fix-classification §2: the second read, immediately before the merge. It must still pass with the
  // same class line and challenge state as the first read; §6: the merge body comes from it.
  if (args.changeClassRecheck) {
    const first = args.changeClassFirstRecord;
    const again = args.changeClassRecheck();
    const same = again?.pass && first && again.record.line === first.line
      && JSON.stringify(again.record.challenge ?? null) === JSON.stringify(first.challenge ?? null)
      && again.record.head === pinnedHead;
    if (!same) {
      const reason = again && !again.pass ? again.reason : 'the class line, the challenge state or the head changed since the first read';
      result({ result: again && !again.pass ? again.result : 'refused:change-class-policy', pr: Number(pr), reason, read: 'second' });
      console.error(`safe-merge: REFUSING — change class changed before the merge (second read): ${reason}`);
      process.exit(1);
    }
    args.changeClassBody = buildMergeBody(again.record);
  }
  // fix-classification §6: the decision record is the merge commit's last trailer block.
  if (args.changeClassBody) mergeArgs.push('--body', args.changeClassBody);
  if (admin) mergeArgs.push('--admin');
  // Retarget open dependents to main before branch cleanup can delete their base
  // (a deleted base closes the child PR). Runs after the refusing reads above;
  // on the stacked path, only after the stacked proof holds, and re-checked after.
  const protect = () => {
    const moved = stackedBranchProtection({ repo, pr, pinnedHead });
    if (moved.length) console.log(`safe-merge: retargeted ${moved.length} dependent PR(s) to main.`);
    return moved;
  };
  const refuseStackProtection = (detail) => {
    result({ result: 'refused:stack-protection', pr: Number(pr), detail: String(detail).slice(0, 300) });
    console.error('safe-merge: REFUSING — could not confirm that dependent pull requests moved off the parent branch.');
    process.exit(2);
  };
  const runMerge = (moved) => {
    const finalArgs = args.deleteBranch && moved.length === 0 ? [...mergeArgs, '--delete-branch'] : mergeArgs;
    return spawnSync('gh', finalArgs, { encoding: 'utf-8', maxBuffer: GH_MAX_BUFFER_BYTES });
  };
  // GitHub has no atomic expected-base pin. The landed-tree comparison remains
  // authoritative for a main movement inside the remaining network window.
  let m;
  if (args.expectedBaseSha) {
    const guarded = await runStackedMergeWithGuard({
      expectedBaseSha: args.expectedBaseSha,
      pinnedHead,
      readCurrentPr: () => ghJsonAsync(['pr', 'view', pr, '--repo', repo, '--json', 'state,baseRefName,baseRefOid,headRefOid,isDraft,title,labels']),
      readLiveMain: async () => {
        const mainRef = await ghJsonAsync(['api', `repos/${repo}/git/ref/heads/main`]);
        return typeof mainRef?.object?.sha === 'string' && /^[0-9a-f]{40}$/i.test(mainRef.object.sha) ? mainRef.object.sha : null;
      },
      record: args.admittedRecord ?? null,
      readMainHealth: () => args.stackedMainHealthRead?.(),
      hasDependents: () => stackedBranchProtection({ repo, pr, pinnedHead, listOnly: true }).length > 0,
      prepare: protect,
      merge: runMerge,
    });
    if (guarded.reason === 'stack-protection') refuseStackProtection(guarded.detail);
    if (guarded.reason) {
      const mainRed = guarded.reason === 'main-red';
      const resultName = mainRed ? 'refused:main-red' : guarded.reason === 'stacked-base-unreadable' ? 'refused:stacked-base-unreadable' : 'refused:stacked-base-moved';
      result({ result: resultName, pr: Number(pr), expectedBaseSha: args.expectedBaseSha,
        actualMainSha: guarded.actualMainSha ?? null, prBaseRefOid: guarded.current?.baseRefOid ?? null,
        actualMainHealth: guarded.health?.state ?? (mainRed ? 'unreadable' : undefined),
        head: guarded.current?.headRefOid ?? null, state: guarded.current?.state ?? null, reason: guarded.reason });
      console.error(mainRed
        ? 'safe-merge: REFUSING — main health is not freshly confirmed healthy after the PR and live-main reads.'
        : 'safe-merge: REFUSING — the stacked PR, live main, head, state or hold changed before merge.');
      process.exit(1);
    }
    m = guarded.mergeResult;
  } else {
    let moved;
    try { moved = protect(); } catch (error) { refuseStackProtection(error?.message ?? error); }
    m = runMerge(moved);
  }
  process.stdout.write(m.stdout ?? '');
  process.stderr.write(m.stderr ?? '');

  if (m.status !== 0 || m.signal) {
    // Belt-and-braces: a ruleset that changed between the pre-check and the
    // merge (or one the pre-check could not read) still gets the request-and-link
    // treatment, never a bare merge-command-failed.
    if (isNonPusherApprovalRequired(m.stderr)) {
      refuseApprovalRequired({ repo, pr, view, args, policy: null, via: 'merge-refusal' });
    }
    const cls = classifyMergeFailure(m.stderr, m.status, m.signal);
    result({ result: cls === 'already-merged' || cls === 'closed' ? cls : `refused-or-${cls}`, raw: cls });
    if (cls === 'already-merged') process.exit(3);
    if (cls === 'closed') process.exit(4);
    console.error(`safe-merge: merge command did not succeed (${cls}).`);
    process.exit(2);
  }

  // --- Independent confirmation (B10: never trust the exit code alone) ------
  try {
    const after = ghJson(['pr', 'view', pr, '--repo', repo, '--json', 'state,mergedAt']);
    if (after.state === 'MERGED' || after.mergedAt) {
      result({ result: 'merged', pr: Number(pr), head: pinnedHead });
      process.exit(0);
    }
    result({ result: 'error:merge-unconfirmed', state: after.state });
    console.error('safe-merge: gh reported success but the PR is not MERGED on re-read. NOT claiming success.');
    process.exit(2);
  } catch (e) {
    result({ result: 'error:confirm-unreadable', detail: String(e.message).slice(0, 300) });
    console.error('safe-merge: could not independently confirm the merge. NOT claiming success.');
    process.exit(2);
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(`safe-merge: ${e.message}`);
      console.error('usage: node scripts/safe-merge.mjs <PR#> [--auto|--admin] [--squash|--merge|--rebase] [--repo <owner/name>] [--delete-branch] [--deadline-ms <n>] [--match-head-commit <sha>] [--extra-floor <ctx,ctx>]');
      result({ result: 'error:usage', detail: e.message });
      process.exit(2);
    }
    throw e;
  }

  if (args.capabilities) {
    console.log(JSON.stringify(capabilities()));
    process.exit(0);
  }

  const { pr, repo } = args;
  const deadline = Date.now() + args.deadlineMs;

  // --- PR state + head pin -------------------------------------------------
  let view;
  try {
    // The opening read gets the checks read's short backoff (5 s, then 10 s), strictly inside the
    // deadline (readOpeningWithRetry): a slow path to GitHub (14 Dec, 4-6 s TLS handshakes for ten
    // minutes) failed single reads while the next one passed. Nothing is merged before this read succeeds.
    view = readOpeningWithRetry(() => ghJson(['pr', 'view', pr, '--repo', repo, '--json', 'state,mergedAt,headRefOid,headRefName,baseRefName,reviewDecision,isDraft,author,isCrossRepository']),
      sleep, CHECKS_READ_RETRY_BACKOFF_MS, deadline);
  } catch (e) {
    result({ result: 'error:pr-unreadable', detail: String(e.message).slice(0, 300) });
    process.exit(2);
  }
  if (view.state === 'MERGED' || view.mergedAt) {
    result({ result: 'already-merged', pr: Number(pr) });
    process.exit(3);
  }
  if (view.state === 'CLOSED') {
    result({ result: 'closed', pr: Number(pr) });
    process.exit(4);
  }
  if (view.isDraft) {
    result({ result: 'refused:draft', pr: Number(pr) });
    process.exit(1);
  }
  // Before every floor and before --auto: a feature-branch base is never a
  // landing, and GitHub requires nothing of it (ACT-053).
  const baseRefusal = nonMainBaseRefusal(view.baseRefName);
  if (baseRefusal) {
    result({ result: baseRefusal.result, pr: Number(pr), base: baseRefusal.base });
    console.error(baseRefusal.message);
    process.exit(1);
  }
  // The merge line's hand-off only: each second here is one the next change waits.
  if (args.expectedBaseSha) await askTogether({ repo, pr, view });
  // Rule 119: a change to the constitution names its counterpart in the other
  // book. Existence only; the review holds whether the pair means the same.
  const pairing = pairingWithRetry(() => pairingRefusal(repo, Number(pr), readPrHeld), sleep, CHECKS_READ_RETRY_BACKOFF_MS, deadline);
  if (pairing) {
    result({ result: pairing.result, pr: Number(pr), state: pairing.state, detail: pairing.detail });
    console.error(pairing.message);
    process.exit(pairing.result === COUNTERPART_UNREADABLE ? 2 : 1);
  }
  const pinnedHead = args.matchHeadCommit ?? view.headRefOid;
  if (args.matchHeadCommit && view.headRefOid && args.matchHeadCommit !== view.headRefOid) {
    result({ result: 'refused:head-moved', pr: Number(pr), expected: args.matchHeadCommit, actual: view.headRefOid });
    console.error('safe-merge: REFUSING — the PR head moved past the verified commit.');
    process.exit(1);
  }

  // --- Floor selection (local-verify-merge-authority §3), read once ----------
  // Under the `local` floor the §3 predicate (a Local Verify record in the
  // server index) is the merge gate and the Actions matrix is not: since
  // 2026-11-21 ci.yml skips the heavy jobs on pull requests, so a caller that
  // asked for `--auto` (the feedback executor does) would otherwise wait on
  // checks that never run. So `--auto` takes the Actions path only when the
  // selected floor is `actions`; under `local` it falls through to the local
  // path below, exactly like the synchronous call.
  const floorSel = await resolveFloorSelection({ repo, view });

  // --- Change class (docs/specs/fix-classification.md §2) -------------------
  // After the floor is read (a read only) and before any merge path, so it binds every floor.
  if (CHANGE_CLASS_REPOS.includes(String(repo).toLowerCase())) {
    const exitWith = (code, obj, msg) => { result(obj); console.error(msg); process.exit(code); };
    if (args.method === '--rebase') {
      exitWith(1, { result: 'refused:change-class-policy', pr: Number(pr), reason: 'rebase merges carry no merge commit for the decision record' },
        'safe-merge: REFUSING — change class: --rebase leaves no merge commit to carry the decision record; use --squash or --merge.');
    }
    let set;
    if (floorSel.sel?.floor === 'local' && typeof floorSel.serverGet === 'function') {
      try {
        const rec = await floorSel.serverGet(`/local-verify/record?pr=${encodeURIComponent(String(pr))}&head=${pinnedHead}&base=${encodeURIComponent(view.baseRefName || 'main')}`);
        const r = rec?.status === 200 ? rec.body?.record : null;
        if (r?.switchedOff && typeof r.switchedOff === 'object') set = { ...r.switchedOff, base: r.baseSha };
      } catch { /* @silent-fallback-ok: a missing record counts as unmeasurable (§4) */ }
    }
    const readLadderEntries = () => {
      const t = ghText(['api', `repos/${repo}/contents/src/data/feature-ladders.json?ref=${pinnedHead}`, '-H', 'Accept: application/vnd.github.raw']);
      try { const e = JSON.parse(t ?? '').entries; return Array.isArray(e) ? e : null; } catch { return null; }
    };
    let agentLogin = null;
    try { agentLogin = ghJson(['api', 'user']).login ?? null; } catch { /* @silent-fallback-ok: the operator login still applies */ }
    const ccClient = changeClassClient((a) => heldAnswer(a)?.stdout ?? ghCli(a));
    // The reads outside the check (the PR view, the pairing read, `api user`, the ladder read and
    // `rate_limit`) are counted as 5 (§2 counts every request).
    const requests = () => ccClient.requests + 5;
    const runCheck = (client) => changeClassRefusal({
      repo, pr: Number(pr), set, readLadderEntries, client,
      allowedLogins: [repo.split('/')[0], agentLogin].filter(Boolean),
      // A group promotion (verify/group-YYYYMMDD-NN onto main) is warn-only and never refused.
      headRef: view.headRefName, baseRef: view.baseRefName,
      headAuthor: view.author?.login, isCrossRepository: view.isCrossRepository,
    });
    const verdict = runCheck(ccClient);
    // §2 second read: re-run uncached immediately before `gh pr merge`, so a challenge, a class-line
    // edit or a newly challenged sibling in the floor's wait is seen; the merge body comes from it.
    // A group has no class line to hold steady between reads, so it takes no second read.
    if (verdict?.pass && !verdict.group) args.changeClassRecheck = () => runCheck(changeClassClient());
    if (verdict?.group) {
      for (const m of verdict.changeClass.members) console.error(`safe-merge: group member #${m.pr} change class: ${m.verdict === 'ok' ? m.declared : `owed (${m.reason})`}`);
    }
    if (verdict && !verdict.pass) {
      const extra = {};
      if (verdict.kind === 'rate-limited') {
        // GitHub's reset time for the exhausted allowance (the rate_limit endpoint does not count).
        try {
          const res = ghJson(['api', 'rate_limit']).resources ?? {};
          const resets = Object.values(res).filter((r) => r && r.remaining === 0 && Number.isFinite(r.reset)).map((r) => r.reset);
          if (resets.length) extra.resetAt = new Date(Math.max(...resets) * 1000).toISOString();
        } catch { /* @silent-fallback-ok: without a reset time the merger waits its fixed interval */ }
      }
      exitWith(1, { result: verdict.result, pr: Number(pr), reason: verdict.reason, requests: requests(), ...extra }, verdict.message);
    }
    if (verdict?.pass && verdict.record.head && verdict.record.head !== pinnedHead) {
      exitWith(1, { result: 'refused:head-moved', pr: Number(pr), expected: pinnedHead, actual: verdict.record.head }, 'safe-merge: REFUSING — the PR head moved during the change-class read.');
    }
    if (verdict?.advisory) console.error(`safe-merge: change class (advisory until the advisory end): ${verdict.advisory}`);
    for (const a of verdict?.advisories ?? []) console.error(`safe-merge: change class advisory: ${a}`);
    if (verdict?.pass) { args.changeClassBody = buildMergeBody(verdict.record); args.changeClassFirstRecord = verdict.record; }
    if (args.checkOnly) {
      result({ result: verdict?.pass ? 'change-class:pass' : 'change-class:not-applicable', pr: Number(pr), record: verdict?.record ?? null, requests: requests(), ...(verdict?.group ? { changeClass: verdict.changeClass } : {}) });
      process.exit(0);
    }
  } else if (args.checkOnly) {
    result({ result: 'change-class:not-applicable', pr: Number(pr) });
    process.exit(0);
  }

  // --- CI-floor merge path (--auto): defer until green, then merge now ------
  // GitHub enforces only the contexts configured in branch rules. On this repo
  // that can be just instar/local-verify, so --auto would merge while the CI
  // matrix is still queued. Check the full code-pinned Actions floor before
  // merging. A pending check is a deferral: the caller retries on its next tick.
  if (autoTakesActionsFloor(args, floorSel.sel)) {
    // Zero Actions checks is never green. A queued run may not yet appear,
    // so classify pending first and refuse only once the rows have settled.
    let headRuns;
    try {
      headRuns = fetchCheckRunsWithProducers(repo, pinnedHead);
    } catch (e) {
      result({ result: 'refused:contexts-unverifiable', detail: String(e.message).slice(0, 300) });
      console.error(`safe-merge: REFUSING — could not read the head's check runs: ${e.message}`);
      process.exit(1);
    }
    let checksState;
    let evaluation;
    try {
      checksState = classifyChecks(checksWithoutForkVercelRefusal(fetchChecksRows(pr, repo), view, repo, pinnedHead));
      if (!checksState.settled) {
        result({ result: 'deferred:checks-pending', pr: Number(pr), pending: checksState.pending.slice(0, 20), noChecks: checksState.noChecks });
        console.error('safe-merge: CI checks are still pending; merge deferred.');
        process.exit(1);
      }
      if (checksState.failed.length > 0) {
        result({ result: 'refused:red-checks', failed: checksState.failed.slice(0, 20) });
        console.error('safe-merge: REFUSING — a check is red; merge not attempted.');
        process.exit(1);
      }
      // An external check can pass before Actions registers any rows. Treat
      // absent Actions/E2E as pending; the executor's three-hour deadline
      // makes a missing workflow a bounded, eventual refusal.
      if (noActionsChecksRan(headRuns) || !checksState.sawE2e) {
        result({ result: 'deferred:checks-pending', pr: Number(pr), pending: ['Actions or E2E not registered'] });
        console.error('safe-merge: Actions or E2E has not registered; merge deferred.');
        process.exit(1);
      }
      if (!checksState.e2ePassed) {
        result({ result: 'refused:e2e-missing-or-red' });
        console.error('safe-merge: REFUSING — E2E did not pass; merge not attempted.');
        process.exit(1);
      }
      const rulesetContexts = fetchRulesetContexts(repo, view.baseRefName || 'main');
      const commitStatuses = rulesetContexts.includes(LOCAL_VERIFY_CONTEXT) ? fetchCommitStatuses(repo, pinnedHead) : [];
      evaluation = evaluateRequiredContexts({
        protectionContexts: [], rulesetContexts, floor: ACTIONS_FLOOR_CONTEXTS,
        extraFloor: args.extraFloor, checkRuns: headRuns, commitStatuses,
      });
    } catch (e) {
      if (e instanceof NoChecksReportedError) {
        result({ result: 'deferred:checks-pending', pr: Number(pr), noChecks: true });
        console.error('safe-merge: no CI checks have registered; merge deferred.');
        process.exit(1);
      }
      result({ result: 'refused:contexts-unverifiable', detail: String(e.message).slice(0, 300) });
      console.error(`safe-merge: REFUSING — could not verify the CI floor: ${e.message}`);
      process.exit(1);
    }
    if (!evaluation.ok) {
      const wrongProducer = evaluation.problems.some(problem => problem.includes('WRONG producer'));
      result({ result: wrongProducer ? 'refused:contexts' : 'deferred:checks-pending', problems: evaluation.problems.slice(0, 20) });
      console.error(`safe-merge: ${wrongProducer ? 'REFUSING' : 'deferring'} — code-pinned CI floor is not green; merge not attempted.`);
      process.exit(1);
    }
    // Never leave a future merge armed: GitHub's required contexts can be
    // weaker than the floor just checked, and a rerun could turn red later.
    await mergeAndConfirm({ repo, pr, view, args, pinnedHead, admin: false });
  }

  // --- Local floor (local-verify-merge-authority §3) -------------------------
  // The `local` floor replaces the three Actions waits and the contexts floor
  // with the §3 predicate; it never falls back to the Actions floor on its own.
  // Reached by the synchronous call, and by `--auto` when the floor is `local`.
  {
    const { sel, agent, serverGet, serverPost } = floorSel;
    if (sel.floor === 'local') {
      const refuseLocal = (r) => {
        result({ result: r.result, pr: Number(pr), floor: 'local', problems: (r.problems ?? []).slice(0, 20) });
        console.error(`safe-merge: REFUSING (local floor) — ${r.result}:\n  ${(r.problems ?? []).join('\n  ')}`);
        process.exit(1);
      };
      if (sel.refusal) refuseLocal(sel.refusal);
      try {
        reviewPrecheck({ repo, pr, view, args });
      } catch (e) {
        result({ result: 'refused:contexts-unverifiable', detail: String(e.message).slice(0, 300) });
        console.error(`safe-merge: REFUSING — review precheck failed: ${e.message}`);
        process.exit(1);
      }
      const verdict = await checkLocalFloor({ repo, pr, pinnedHead, status: sel.status, agent, serverGet, serverPost, ghJson, ghText,
        onAdmitted: (record) => { args.admittedRecord = record; } });
      if (!verdict.ok) refuseLocal(verdict);
      console.log('safe-merge: local-verify record admitted (local floor).');
      if (args.expectedBaseSha) {
        args.stackedMainHealthRead = async () => {
          const current = await serverGet('/local-verify/status');
          return current?.status === 200 ? current.body?.mainHealth ?? null : null;
        };
      }
      await mergeAndConfirm({ repo, pr, view, args, pinnedHead, admin: false });
    }
  }

  // --- Wait for checks to settle (bucket-based, never name-based) ----------
  console.log(`safe-merge: waiting for PR #${pr} checks to finish (deadline ${Math.round(args.deadlineMs / 1000)}s)...`);
  let checksState;
  for (;;) {
    let rows;
    try {
      rows = readChecksWithRetry(() => fetchChecksRows(pr, repo), sleep, CHECKS_READ_RETRY_BACKOFF_MS, deadline);
    } catch (e) {
      result({ result: 'refused:contexts-unverifiable', detail: String(e.message).slice(0, 300) });
      console.error(`safe-merge: REFUSING — ${e.message}`);
      process.exit(1);
    }
    checksState = classifyChecks(checksWithoutForkVercelRefusal(rows, view, repo, pinnedHead));
    if (checksState.settled) break;
    if (Date.now() > deadline) {
      result({ result: 'refused:checks-timeout', pending: checksState.pending.slice(0, 10), ...(checksState.noChecks ? { noChecksReported: true } : {}) });
      console.error('safe-merge: timed out waiting for checks. NOT merging.');
      process.exit(1);
    }
    sleep(15_000);
  }

  if (checksState.failed.length > 0) {
    result({ result: 'refused:red-checks', failed: checksState.failed.slice(0, 20) });
    console.error(`safe-merge: REFUSING — ${checksState.failed.length} check(s) not green:\n  ${checksState.failed.join('\n  ')}`);
    process.exit(1);
  }
  if (!checksState.sawE2e || !checksState.e2ePassed) {
    // Say which: nothing ran at all, or the e2e check specifically is missing/red.
    let headRuns = null;
    try { headRuns = fetchCheckRunsWithProducers(repo, pinnedHead); } catch { /* @silent-fallback-ok: refusing either way; this only picks the message */ }
    if (headRuns && noActionsChecksRan(headRuns)) refuseNoChecksRan(pr, pinnedHead);
    result({ result: 'refused:e2e-missing-or-red' });
    console.error('safe-merge: REFUSING — the e2e check is missing or did not pass. The e2e job is the one --admin bypasses; do not merge without it.');
    process.exit(1);
  }

  // --- Required-contexts cross-check with producer-bound floor --------------
  let evaluation;
  try {
    const protection = reviewPrecheck({ repo, pr, view, args });
    const rulesetContexts = fetchRulesetContexts(repo, view.baseRefName || 'main');
    const checkRuns = fetchCheckRunsWithProducers(repo, pinnedHead);
    // instar/local-verify is a commit status: read it from the combined-status
    // API only when something requires it (never among check runs).
    const needsStatuses = [...protection.contexts, ...rulesetContexts, ...args.extraFloor]
      .includes(LOCAL_VERIFY_CONTEXT);
    const commitStatuses = needsStatuses ? fetchCommitStatuses(repo, pinnedHead) : [];
    evaluation = evaluateRequiredContexts({
      protectionContexts: protection.contexts,
      rulesetContexts,
      floor: ACTIONS_FLOOR_CONTEXTS,
      extraFloor: args.extraFloor,
      checkRuns,
      commitStatuses,
    });
  } catch (e) {
    result({ result: 'refused:contexts-unverifiable', detail: String(e.message).slice(0, 300) });
    console.error(`safe-merge: REFUSING — required-contexts verification failed: ${e.message}`);
    process.exit(1);
  }
  if (!evaluation.ok) {
    result({ result: 'refused:contexts', problems: evaluation.problems.slice(0, 20) });
    console.error(`safe-merge: REFUSING — required-contexts cross-check failed:\n  ${evaluation.problems.join('\n  ')}`);
    process.exit(1);
  }

  // --- Merge (head-pinned) ---------------------------------------------------
  console.log('safe-merge: all checks green (e2e + producer-bound floor confirmed).');
  await mergeAndConfirm({ repo, pr, view, args, pinnedHead, admin: args.admin });
}

const isCliEntry = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (isCliEntry) {
  main().catch(e => {
    console.error(`safe-merge: unexpected error: ${e?.stack || e}`);
    result({ result: 'error:unexpected', detail: String(e?.message ?? e).slice(0, 300) });
    process.exit(2);
  });
}
