/**
 * Tier-1 tests for the hardened safe-merge.mjs (green-pr-automerge-enforcement §3.1).
 * Pure-function coverage of both sides of every decision boundary: strict argv,
 * JSON checks classification (the `pending`-matches-name bug), required-contexts
 * cross-check with PRODUCER binding (missing / skipped / renamed / app-scoped /
 * matrix-expanded / wrong-producer / floor-missing), reviews-required, and honest
 * merge-failure classification (null status / signal / already-merged / closed).
 */

import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { describe, it, expect } from 'vitest';
import {
  parseArgs,
  stackedBranchProtection,
  UsageError,
  capabilities,
  classifyChecks,
  dropForkVercelAuthorizationRefusal,
  codeOwnerReviewPending,
  evaluateRequiredContexts,
  classifyMergeFailure,
  isAutoMergeUnavailable,
  extractRulesetReviewPolicy,
  isNonPusherApprovalRequired,
  reviewUrlFor,
  CONTRACT_VERSION,
  DEFAULT_REPO,
  REQUIRED_CONTEXTS_FLOOR,
  CLASSIC_PROTECTION_CONTEXTS_PINNED,
  ACTIONS_FLOOR_CONTEXTS,
  LOCAL_VERIFY_CONTEXT,
  fetchProtectionContexts,
  extractBranchProtection,
  noActionsChecksRan,
} from '../../scripts/safe-merge.mjs';

describe('parseArgs — strict argv', () => {
  it('parses a typical watcher invocation', () => {
    const a = parseArgs(['1084', '--repo', 'JKHeadley/instar', '--squash', '--delete-branch', '--admin', '--match-head-commit', 'abc1234', '--deadline-ms', '90000']);
    expect(a.pr).toBe('1084');
    expect(a.repo).toBe('JKHeadley/instar');
    expect(a.method).toBe('--squash');
    expect(a.deleteBranch).toBe(true);
    expect(a.admin).toBe(true);
    expect(a.matchHeadCommit).toBe('abc1234');
    expect(a.deadlineMs).toBe(90000);
  });

  it('defaults repo/method/deadline when omitted', () => {
    const a = parseArgs(['42']);
    expect(a.repo).toBe(DEFAULT_REPO);
    expect(a.method).toBe('--merge');
    expect(a.admin).toBe(false);
    expect(a.deadlineMs).toBeGreaterThan(0);
  });

  it('REJECTS an unknown flag (the stale-caller drift the contract closes)', () => {
    expect(() => parseArgs(['42', '--force-yolo'])).toThrow(UsageError);
  });

  it('rejects a value flag without a value', () => {
    expect(() => parseArgs(['42', '--repo'])).toThrow(UsageError);
    expect(() => parseArgs(['42', '--repo', '--admin'])).toThrow(UsageError);
  });

  it('rejects a malformed repo / sha / deadline', () => {
    expect(() => parseArgs(['42', '--repo', 'not-a-repo'])).toThrow(UsageError);
    expect(() => parseArgs(['42', '--match-head-commit', 'zzz'])).toThrow(UsageError);
    expect(() => parseArgs(['42', '--deadline-ms', '-5'])).toThrow(UsageError);
  });

  it('requires a PR number unless --capabilities', () => {
    expect(() => parseArgs(['--squash'])).toThrow(UsageError);
    expect(parseArgs(['--capabilities']).capabilities).toBe(true);
  });

  it('rejects a duplicate PR number', () => {
    expect(() => parseArgs(['42', '43'])).toThrow(UsageError);
  });

  it('parses --extra-floor into a trimmed list', () => {
    const a = parseArgs(['42', '--extra-floor', 'Foo, Bar ,Baz']);
    expect(a.extraFloor).toEqual(['Foo', 'Bar', 'Baz']);
  });

  it('parses --auto (native auto-merge) and defaults it off', () => {
    expect(parseArgs(['42']).auto).toBe(false);
    const a = parseArgs(['1183', '--repo', 'JKHeadley/instar', '--squash', '--auto', '--delete-branch']);
    expect(a.auto).toBe(true);
    expect(a.admin).toBe(false);
    expect(a.method).toBe('--squash');
    expect(a.deleteBranch).toBe(true);
  });

  it('REJECTS --auto and --admin together (contradictory strategies)', () => {
    expect(() => parseArgs(['42', '--squash', '--auto', '--admin'])).toThrow(UsageError);
    expect(() => parseArgs(['42', '--squash', '--admin', '--auto'])).toThrow(UsageError);
  });
});

describe('parseArgs — --attempt-token (ACT-141: argv identity for orphan reap)', () => {
  it('accepts a hex token and records it without changing the merge', () => {
    const a = parseArgs(['5', '--squash', '--attempt-token', 'abcd1234abcd1234']);
    expect(a.attemptToken).toBe('abcd1234abcd1234');
    expect(a.method).toBe('--squash');
    expect(a.pr).toBe('5');
  });
  it('rejects a missing or non-hex value', () => {
    expect(() => parseArgs(['5', '--attempt-token'])).toThrow(/requires a value/);
    expect(() => parseArgs(['5', '--attempt-token', 'not-hex!'])).toThrow(/must be hex/);
  });
  it('advertises the attempt-token capability', () => {
    expect(capabilities().features).toContain('attempt-token');
  });
});

describe('capabilities — contract probe', () => {
  it('reports the contract version and feature set', () => {
    const c = capabilities();
    expect(c.contract).toBe(CONTRACT_VERSION);
    expect(c.features).toContain('head-pinning');
    expect(c.features).toContain('producer-binding');
    expect(c.features).toContain('ci-floor-sync-merge');
    expect(c.features).toContain('pending-check-deferral');
    expect(c.exitCodes.merged).toBe(0);
    expect(c.exitCodes.autoMergeArmed).toBeUndefined();
  });
});

describe('isAutoMergeUnavailable — the repo-disabled discriminator (mergerunner-auto-arm-handoff)', () => {
  it('matches the GitHub "auto-merge not allowed/enabled" signatures', () => {
    expect(isAutoMergeUnavailable('Auto-merge is not allowed for this repository')).toBe(true);
    expect(isAutoMergeUnavailable('auto-merge is not enabled on this repo')).toBe(true);
    expect(isAutoMergeUnavailable('Please enable "Allow auto-merge" in repository settings')).toBe(true);
    expect(isAutoMergeUnavailable('GraphQL: Allow auto-merge must be enabled')).toBe(true);
  });
  it('does NOT match a generic transient gh failure (which stays a normal backoff refusal)', () => {
    expect(isAutoMergeUnavailable('error connecting to api.github.com')).toBe(false);
    expect(isAutoMergeUnavailable('HTTP 502 Bad Gateway')).toBe(false);
    expect(isAutoMergeUnavailable('')).toBe(false);
    expect(isAutoMergeUnavailable(undefined)).toBe(false);
  });
});

describe('noActionsChecksRan — zero checks is not green (PR #2302)', () => {
  it('no check runs at all → nothing ran', () => {
    expect(noActionsChecksRan([])).toBe(true);
    expect(noActionsChecksRan(undefined)).toBe(true);
  });
  it('only a Vercel check run → nothing ran', () => {
    expect(noActionsChecksRan([{ name: 'Vercel Preview Comments', conclusion: 'success', appSlug: 'vercel', workflowPath: null }])).toBe(true);
  });
  it('one GitHub Actions check run → checks ran', () => {
    expect(noActionsChecksRan([
      { name: 'Vercel Preview Comments', conclusion: 'success', appSlug: 'vercel', workflowPath: null },
      { name: 'Type Check', conclusion: 'success', appSlug: 'github-actions', workflowPath: '.github/workflows/ci.yml' },
    ])).toBe(false);
  });
});

describe('dropForkVercelAuthorizationRefusal', () => {
  const refusal = { context: 'Vercel', state: 'failure', description: 'Authorization required to deploy.', target_url: 'https://vercel.com/git/authorize?team=x' };
  const rows = [{ name: 'Vercel', bucket: 'fail' }, { name: 'E2E', bucket: 'pass' }];
  const names = (r: Array<{ name: string }>) => r.map((x) => x.name);

  it('drops only the Vercel row, for a fork, when every Vercel status is exactly the authorization refusal', () => {
    expect(names(dropForkVercelAuthorizationRefusal(rows, { isCrossRepository: true, statuses: [refusal] }))).toEqual(['E2E']);
    expect(classifyChecks(dropForkVercelAuthorizationRefusal(rows, { isCrossRepository: true, statuses: [refusal] })).failed).toEqual([]);
  });

  it('keeps a red GitHub Actions job that is merely named Vercel', () => {
    const job = [{ name: 'Vercel', bucket: 'fail', workflow: 'ci.yml' }];
    expect(classifyChecks(dropForkVercelAuthorizationRefusal(job, { isCrossRepository: true, statuses: [refusal] })).failed).toEqual(['Vercel: fail']);
  });

  it('safe-merge calls the exception at both places it reads checks', () => {
    const script = fs.readFileSync(path.join(process.cwd(), 'scripts/safe-merge.mjs'), 'utf-8');
    expect(script.match(/classifyChecks\(checksWithoutForkVercelRefusal\(/g)).toHaveLength(2);
  });

  it.each([
    ['a same-repo PR', false, [refusal]],
    ['an unknown fork state', undefined, [refusal]],
    ['a real build failure', true, [{ ...refusal, description: 'Deployment has failed' }]],
    ['a link elsewhere', true, [{ ...refusal, target_url: 'https://example.com/git/authorize?x' }]],
    ['a status that is not failure', true, [{ ...refusal, state: 'error' }]],
    ['a second Vercel status that differs', true, [refusal, { ...refusal, description: 'Deployment has failed' }]],
    ['no Vercel status to confirm it', true, []],
  ])('keeps the red row for %s', (_name, isCrossRepository, statuses) => {
    const kept = dropForkVercelAuthorizationRefusal(rows, { isCrossRepository, statuses } as never);
    expect(classifyChecks(kept).failed).toEqual(['Vercel: fail']);
  });

  it('never drops another red check, even on a fork with the refusal present', () => {
    const red = [{ name: 'Vercel', bucket: 'fail' }, { name: 'Docs Coverage', bucket: 'fail' }];
    expect(classifyChecks(dropForkVercelAuthorizationRefusal(red, { isCrossRepository: true, statuses: [refusal] })).failed).toEqual(['Docs Coverage: fail']);
  });
});

describe('classifyChecks — JSON bucket parsing', () => {
  it('does NOT treat a check NAMED with "pending" as pending (the round-1 bug)', () => {
    const s = classifyChecks([
      { name: 'block-pending-migrations', bucket: 'pass' },
      { name: 'E2E Tests', bucket: 'pass' },
    ]);
    expect(s.settled).toBe(true);
    expect(s.pending).toEqual([]);
    expect(s.failed).toEqual([]);
  });

  it('flags a genuinely pending bucket as unsettled', () => {
    const s = classifyChecks([{ name: 'Build', bucket: 'pending' }]);
    expect(s.settled).toBe(false);
    expect(s.pending).toContain('Build');
  });

  it('collects failed checks and recognizes e2e pass', () => {
    const s = classifyChecks([
      { name: 'Type Check', bucket: 'fail' },
      { name: 'E2E Tests', bucket: 'pass' },
    ]);
    expect(s.failed.length).toBe(1);
    expect(s.sawE2e).toBe(true);
    expect(s.e2ePassed).toBe(true);
  });

  it('treats skipping as ok but a present-then-not-pass e2e as not-passed', () => {
    const s = classifyChecks([
      { name: 'Optional Lint', bucket: 'skipping' },
      { name: 'E2E Tests', bucket: 'skipping' },
    ]);
    expect(s.failed).toEqual([]);
    expect(s.sawE2e).toBe(true);
    expect(s.e2ePassed).toBe(false);
  });
});

describe('evaluateRequiredContexts — producer-bound floor', () => {
  const floor = [
    { context: 'E2E Tests', workflowPath: '.github/workflows/ci.yml', appSlug: 'github-actions' },
  ];
  const goodRun = { name: 'E2E Tests', conclusion: 'success', appSlug: 'github-actions', workflowPath: '.github/workflows/ci.yml' };

  it('passes when every required context has a producer-matched success', () => {
    const r = evaluateRequiredContexts({
      protectionContexts: [], rulesetContexts: [], floor, extraFloor: [],
      checkRuns: [goodRun],
    });
    expect(r.ok).toBe(true);
    expect(r.problems).toEqual([]);
  });

  it('refuses when a floor context is MISSING entirely', () => {
    const r = evaluateRequiredContexts({
      protectionContexts: [], rulesetContexts: [], floor, extraFloor: [],
      checkRuns: [{ name: 'Build', conclusion: 'success', appSlug: 'github-actions', workflowPath: '.github/workflows/ci.yml' }],
    });
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toMatch(/E2E Tests.*no genuinely-successful/);
  });

  it('refuses a SKIPPED required context (skipped on a required check = refusal)', () => {
    const r = evaluateRequiredContexts({
      protectionContexts: [], rulesetContexts: [], floor, extraFloor: [],
      checkRuns: [{ ...goodRun, conclusion: 'skipped' }],
    });
    expect(r.ok).toBe(false);
  });

  it('refuses a WRONG-PRODUCER lookalike (right name, tampered workflow path)', () => {
    const r = evaluateRequiredContexts({
      protectionContexts: [], rulesetContexts: [], floor, extraFloor: [],
      checkRuns: [{ name: 'E2E Tests', conclusion: 'success', appSlug: 'github-actions', workflowPath: '.github/workflows/evil.yml' }],
    });
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toMatch(/WRONG producer/);
  });

  it('refuses a WRONG-APP lookalike (right name + path, foreign app slug)', () => {
    const r = evaluateRequiredContexts({
      protectionContexts: [], rulesetContexts: [], floor, extraFloor: [],
      checkRuns: [{ name: 'E2E Tests', conclusion: 'success', appSlug: 'malicious-app', workflowPath: '.github/workflows/ci.yml' }],
    });
    expect(r.ok).toBe(false);
  });

  it('unions branch-protection contexts (matrix-expanded shards) into the requirement', () => {
    const shards = ['Unit Tests (node 20, shard 1/4)', 'Unit Tests (node 20, shard 2/4)'];
    const r = evaluateRequiredContexts({
      protectionContexts: shards, rulesetContexts: [], floor, extraFloor: [],
      checkRuns: [goodRun, { name: shards[0], conclusion: 'success', appSlug: 'github-actions', workflowPath: '.github/workflows/ci.yml' }],
    });
    expect(r.ok).toBe(false); // shard 2 missing
    expect(r.problems.join(' ')).toMatch(/shard 2\/4/);
  });

  it('honors a name-only extraFloor extension', () => {
    const r = evaluateRequiredContexts({
      protectionContexts: [], rulesetContexts: [], floor, extraFloor: ['Custom Gate'],
      checkRuns: [goodRun],
    });
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toMatch(/Custom Gate/);
  });

  it('accepts an app-scoped floor pin when appSlug matches and path pin is absent', () => {
    const appOnlyFloor = [{ context: 'E2E Tests', appSlug: 'github-actions' }];
    const r = evaluateRequiredContexts({
      protectionContexts: [], rulesetContexts: [], floor: appOnlyFloor, extraFloor: [],
      checkRuns: [{ name: 'E2E Tests', conclusion: 'success', appSlug: 'github-actions', workflowPath: null }],
    });
    expect(r.ok).toBe(true);
  });
});

describe('classifyMergeFailure — honest exits', () => {
  it('classifies an already-merged race', () => {
    expect(classifyMergeFailure('Pull request already merged', 1, null)).toBe('already-merged');
  });
  it('classifies a closed PR', () => {
    expect(classifyMergeFailure('pull request 42 is closed', 1, null)).toBe('closed');
  });
  it('classifies a signal kill as an error, never success', () => {
    expect(classifyMergeFailure('', null, 'SIGKILL')).toBe('error:signal-SIGKILL');
  });
  it('classifies a null spawn status as an error', () => {
    expect(classifyMergeFailure('', null, null)).toBe('error:null-status');
  });
  it('classifies a generic non-zero merge as a command failure', () => {
    expect(classifyMergeFailure('some other gh error', 1, null)).toBe('error:merge-command-failed');
  });
});

describe('REQUIRED_CONTEXTS_FLOOR — code-pinned minimum', () => {
  it('pins the gate contexts with producers (name-match alone is insufficient)', () => {
    const names = REQUIRED_CONTEXTS_FLOOR.map(f => f.context);
    expect(names).toContain('E2E Tests (shard 1/3)');
    expect(names).toContain('eli16');
    expect(names).toContain('decision-audit');
    for (const pin of REQUIRED_CONTEXTS_FLOOR) {
      expect(pin.workflowPath).toMatch(/^\.github\/workflows\//);
      expect(pin.appSlug).toBeTruthy();
    }
  });
});

describe('ruleset review policy — request the approval up front, never a reviewer-less dead end (2026-08-22)', () => {
  // Verbatim shape of GET /repos/JKHeadley/instar/rules/branches/main after the
  // 2026-08-22 17:03 PDT ruleset change: 0 required approvals but
  // require_last_push_approval:true. The wrapper read only classic protection,
  // declared PR #1963 mergeable, and GitHub refused the merge — leaving the
  // operator with "waiting for someone to request your review".
  const RULES = [
    { type: 'deletion', ruleset_id: 1 },
    { type: 'required_status_checks', ruleset_id: 1, parameters: { required_status_checks: [{ context: 'e2e' }] } },
    { type: 'pull_request', ruleset_id: 1, parameters: { required_approving_review_count: 0, require_last_push_approval: true, dismiss_stale_reviews_on_push: false } },
  ];

  it('detects require_last_push_approval even with zero required approvals', () => {
    expect(extractRulesetReviewPolicy(RULES)).toEqual({ reviewsRequired: false, lastPushApprovalRequired: true, codeOwnerReviewRequired: false });
  });

  it('detects a positive required_approving_review_count', () => {
    const rules = [{ type: 'pull_request', parameters: { required_approving_review_count: 1 } }];
    expect(extractRulesetReviewPolicy(rules)).toEqual({ reviewsRequired: true, lastPushApprovalRequired: false, codeOwnerReviewRequired: false });
  });

  it('honours require_code_owner_review: an owned (constitution) PR waits for APPROVED; a non-owned PR is unaffected', () => {
    const rules = [{ type: 'pull_request', parameters: { required_approving_review_count: 0, require_code_owner_review: true } }];
    const policy = extractRulesetReviewPolicy(rules);
    expect(policy).toEqual({ reviewsRequired: false, lastPushApprovalRequired: false, codeOwnerReviewRequired: true });
    expect(codeOwnerReviewPending({ policy, ownedFiles: ['docs/STANDARDS-REGISTRY.md'], reviewDecision: 'REVIEW_REQUIRED' })).toBe(true);
    expect(codeOwnerReviewPending({ policy, ownedFiles: ['docs/STANDARDS-REGISTRY.md'], reviewDecision: 'APPROVED' })).toBe(false);
    expect(codeOwnerReviewPending({ policy, ownedFiles: [], reviewDecision: 'REVIEW_REQUIRED' })).toBe(false);
    // Without the ruleset flag, owned files alone do not hold a merge.
    expect(codeOwnerReviewPending({ policy: { ...policy, codeOwnerReviewRequired: false }, ownedFiles: ['docs/STANDARDS-REGISTRY.md'], reviewDecision: 'REVIEW_REQUIRED' })).toBe(false);
  });

  it('reports no policy when there is no pull_request rule (the pre-change state) — no over-block', () => {
    expect(extractRulesetReviewPolicy(RULES.filter(r => r.type !== 'pull_request'))).toEqual({ reviewsRequired: false, lastPushApprovalRequired: false, codeOwnerReviewRequired: false });
    expect(extractRulesetReviewPolicy([])).toEqual({ reviewsRequired: false, lastPushApprovalRequired: false, codeOwnerReviewRequired: false });
    expect(extractRulesetReviewPolicy(null)).toEqual({ reviewsRequired: false, lastPushApprovalRequired: false, codeOwnerReviewRequired: false });
  });

  it("matches GitHub's verbatim non-pusher refusal on the merge path", () => {
    expect(isNonPusherApprovalRequired('GraphQL: Repository rule violations found\nNew changes require approval from someone other than the last pusher.\n (mergePullRequest)')).toBe(true);
  });

  it('does NOT match an unrelated merge failure (stays a normal merge-command-failed)', () => {
    expect(isNonPusherApprovalRequired('GraphQL: Pull request is not mergeable (mergePullRequest)')).toBe(false);
    expect(isNonPusherApprovalRequired('')).toBe(false);
  });

  it('the review link is the Files tab, where Review changes → Approve lives', () => {
    expect(reviewUrlFor('JKHeadley/instar', 1963)).toBe('https://github.com/JKHeadley/instar/pull/1963/files');
  });

  it('parseArgs accepts --request-review-from as a login list and rejects junk', () => {
    expect(parseArgs(['1963', '--squash', '--admin', '--request-review-from', 'JKHeadley,octocat']).requestReviewFrom).toEqual(['JKHeadley', 'octocat']);
    expect(parseArgs(['1963']).requestReviewFrom).toEqual([]);
    expect(() => parseArgs(['1963', '--request-review-from', 'not a login!'])).toThrow(UsageError);
  });

  it('advertises the new capabilities so the orchestrator can key on the slug', () => {
    const caps = capabilities();
    expect(caps.features).toContain('approval-required-refusal');
    expect(caps.features).toContain('request-review-from');
  });
});

describe('ACTIONS_FLOOR_CONTEXTS — one shared floor incl. the classic-protection contexts (local-verify-merge-authority §3)', () => {
  // The names as the workflows give them: a job renamed there but not in the floor could never be satisfied.
  const jobsOf = (file: string) => (yaml.load(fs.readFileSync(`.github/workflows/${file}`, 'utf8')) as {
    jobs: Record<string, { name: string; strategy?: { matrix?: { shard?: number[] } } }>;
  }).jobs;
  const PINS = [['ci.yml', 'lint'], ['main-tests.yml', 'integration'], ['main-tests.yml', 'e2e'], ['ci.yml', 'build'], ['main-tests.yml', 'unit']].flatMap(([file, id]) => {
    const job = jobsOf(file)[id];
    return (job.strategy?.matrix?.shard ?? [0]).map(shard => ({
      context: job.name.replace('${{ matrix.shard }}', String(shard)), workflowPath: `.github/workflows/${file}`, appSlug: 'github-actions',
    }));
  });
  const CLASSIC = PINS.map(p => p.context);

  it('pins exactly the test, type and build jobs, each bound to the workflow that has it + github-actions', () => {
    expect(CLASSIC_PROTECTION_CONTEXTS_PINNED).toEqual(PINS);
  });

  it('is REQUIRED_CONTEXTS_FLOOR plus those, deduplicated, without instar/local-verify', () => {
    const names = ACTIONS_FLOOR_CONTEXTS.map(p => p.context);
    for (const n of [...REQUIRED_CONTEXTS_FLOOR.map(f => f.context), ...CLASSIC]) expect(names).toContain(n);
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain(LOCAL_VERIFY_CONTEXT);
    expect(names.length).toBe(13); // 10 in the floor + 3 unit parts (the others are in the floor already)
  });

  it('refuses a merge whose unit shards never ran, even when protection lists nothing', () => {
    const runs = REQUIRED_CONTEXTS_FLOOR.map(f => ({ name: f.context, conclusion: 'success', appSlug: f.appSlug, workflowPath: f.workflowPath }));
    const r = evaluateRequiredContexts({ protectionContexts: [], rulesetContexts: [], floor: ACTIONS_FLOOR_CONTEXTS, extraFloor: [], checkRuns: runs });
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toMatch(/Unit Tests \(shard 3\/3\)/);
  });

  it('refuses a unit shard from the wrong producer', () => {
    const runs = ACTIONS_FLOOR_CONTEXTS.map(f => ({ name: f.context, conclusion: 'success', appSlug: f.appSlug,
      workflowPath: f.context.startsWith('Unit Tests (shard 1') ? '.github/workflows/evil.yml' : f.workflowPath }));
    const r = evaluateRequiredContexts({ protectionContexts: [], rulesetContexts: [], floor: ACTIONS_FLOOR_CONTEXTS, extraFloor: [], checkRuns: runs });
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toMatch(/WRONG producer/);
  });
});

describe('instar/local-verify is read from combined statuses, never check runs', () => {
  const allGreenRuns = ACTIONS_FLOOR_CONTEXTS.map(f => ({ name: f.context, conclusion: 'success', appSlug: f.appSlug, workflowPath: f.workflowPath }));
  const base = { protectionContexts: [], rulesetContexts: [LOCAL_VERIFY_CONTEXT], floor: ACTIONS_FLOOR_CONTEXTS, extraFloor: [], checkRuns: allGreenRuns };

  it('an Actions-floor merge succeeds when the required status is success (the mirror green)', () => {
    const r = evaluateRequiredContexts({ ...base, commitStatuses: [{ context: LOCAL_VERIFY_CONTEXT, state: 'success' }] });
    expect(r).toEqual({ ok: true, problems: [] });
  });

  it('refuses when the status is pending, failure, or absent', () => {
    for (const commitStatuses of [[{ context: LOCAL_VERIFY_CONTEXT, state: 'pending' }], [{ context: LOCAL_VERIFY_CONTEXT, state: 'failure' }], []]) {
      const r = evaluateRequiredContexts({ ...base, commitStatuses });
      expect(r.ok).toBe(false);
      expect(r.problems.join(' ')).toMatch(/instar\/local-verify/);
    }
  });

  it('a check RUN named instar/local-verify does not satisfy it', () => {
    const r = evaluateRequiredContexts({ ...base, checkRuns: [...allGreenRuns, { name: LOCAL_VERIFY_CONTEXT, conclusion: 'success', appSlug: 'github-actions', workflowPath: '.github/workflows/ci.yml' }] });
    expect(r.ok).toBe(false);
  });

  it('a success status for a different context does not satisfy it', () => {
    const r = evaluateRequiredContexts({ ...base, commitStatuses: [{ context: 'ci/other', state: 'success' }] });
    expect(r.ok).toBe(false);
  });

  it('when local-verify is not required, statuses are irrelevant (behaviour unchanged)', () => {
    const r = evaluateRequiredContexts({ ...base, rulesetContexts: [] });
    expect(r.ok).toBe(true);
  });
});

describe('fetchProtectionContexts — reads /branches/<b>; a /protection 404 no longer means "none"', () => {
  const BRANCH = {
    name: 'main', protected: true,
    protection: { required_status_checks: {
      enforcement_level: 'non_admins',
      contexts: ['Type Check', 'Build'],
      checks: [{ context: 'Type Check', app_id: 15368 }, { context: 'Unit Tests (node 20, shard 1/4)', app_id: 15368 }],
    } },
  };
  const fakeGh = (responses) => (args) => {
    const path = args[1];
    const hit = Object.entries(responses).find(([k]) => path.endsWith(k));
    if (!hit) throw new Error(`unexpected gh call ${path}`);
    return hit[1];
  };
  const ok = (data) => ({ status: 0, stdout: JSON.stringify(data), stderr: '' });
  const notFound = { status: 1, stdout: '', stderr: 'gh: Not Found (HTTP 404)' };

  it('non-admin: /protection 404 → contexts from /branches (contexts ∪ checks[].context), reviewsRequired false', () => {
    const r = fetchProtectionContexts('JKHeadley/instar', 'main', fakeGh({ '/branches/main': ok(BRANCH), '/protection': notFound }));
    expect(r.contexts.sort()).toEqual(['Build', 'Type Check', 'Unit Tests (node 20, shard 1/4)']);
    expect(r.reviewsRequired).toBe(false);
  });

  it('admin: a readable /protection supplies the classic reviews flag and its contexts are unioned', () => {
    const r = fetchProtectionContexts('JKHeadley/instar', 'main', fakeGh({
      '/branches/main': ok(BRANCH),
      '/protection': ok({ required_status_checks: { contexts: ['E2E Tests'] }, required_pull_request_reviews: { required_approving_review_count: 1 } }),
    }));
    expect(r.contexts).toContain('E2E Tests');
    expect(r.contexts).toContain('Build');
    expect(r.reviewsRequired).toBe(true);
  });

  it('an unprotected branch contributes nothing', () => {
    const r = fetchProtectionContexts('o/r', 'dev', fakeGh({ '/branches/dev': ok({ name: 'dev', protected: false }), '/protection': notFound }));
    expect(r).toEqual({ contexts: [], reviewsRequired: false });
  });

  it('a /branches failure is unverifiable (throws → refused:contexts-unverifiable), never "none"', () => {
    expect(() => fetchProtectionContexts('o/r', 'main', fakeGh({ '/branches/main': notFound, '/protection': notFound }))).toThrow(/unverifiable/);
  });

  it('a non-404 /protection failure is unverifiable', () => {
    expect(() => fetchProtectionContexts('o/r', 'main', fakeGh({ '/branches/main': ok(BRANCH), '/protection': { status: 1, stdout: '', stderr: 'HTTP 502' } }))).toThrow(/unverifiable/);
  });

  it('extractBranchProtection: review requirements come only from the ruleset when /protection is unreadable', () => {
    expect(extractBranchProtection(BRANCH, null).reviewsRequired).toBe(false);
    expect(extractRulesetReviewPolicy([{ type: 'pull_request', parameters: { required_approving_review_count: 0, require_last_push_approval: true } }]))
      .toEqual({ reviewsRequired: false, lastPushApprovalRequired: true, codeOwnerReviewRequired: false });
  });
});

describe('protection for stacked pull requests', () => {
  const repo = 'JKHeadley/instar';
  const pinnedHead = 'a'.repeat(40);
  const parent = {
    state: 'open', head: { ref: 'feature/parent', sha: pinnedHead, repo: { full_name: repo } },
    base: { ref: 'main', repo: { full_name: repo } },
  };
  const open = (number: number, draft: boolean) => ({
    number, state: 'open', draft, base: { ref: 'feature/parent' }, head: { sha: String(number) },
  });

  it('retargets ready and draft dependents across pages, preserves the heads and comments', () => {
    const children = new Map([open(2, false), open(3, true)].map(child => [child.number, child]));
    const comments: string[] = [];
    const api = (argv: string[]) => {
      if (argv[1]?.includes('?state=open&base=')) {
        expect(argv).toContain('--paginate');
        expect(argv[1]).toContain('base=feature%2Fparent');
        return [...children.values()].filter(child => child.base.ref === 'feature/parent').map(child => [child]).concat([[]]);
      }
      if (argv[1] === `repos/${repo}/pulls/1`) return parent;
      if (argv[2] === 'POST') { comments.push(argv[3]); return { id: 1 }; }
      if (argv[2] === 'PATCH') {
        const child = children.get(Number(argv[3].split('/').pop()))!;
        const moved = { ...child, base: { ref: 'main' } };
        children.set(child.number, moved);
        return moved;
      }
      return children.get(Number(argv[1].split('/').pop()));
    };
    expect(stackedBranchProtection({ repo, pr: 1, pinnedHead, api })).toEqual([2, 3]);
    expect(comments).toEqual([`repos/${repo}/issues/2/comments`, `repos/${repo}/issues/3/comments`]);
    expect(children.get(3)).toMatchObject({ draft: true, head: { sha: '3' }, base: { ref: 'main' } });
  });

  it('refuses an unconfirmed base change without posting a success comment', () => {
    const child = open(2, true);
    const api = (argv: string[]) => {
      expect(argv[2]).not.toBe('POST');
      if (argv[1].includes('?')) return [[child]];
      if (argv[1] === `repos/${repo}/pulls/1`) return parent;
      return child;
    };
    expect(() => stackedBranchProtection({ repo, pr: 1, pinnedHead, api })).toThrow('could not confirm base change for PR #2');
  });

  it('allows an unstacked parent and refuses unreadable state or a moved parent', () => {
    expect(stackedBranchProtection({ repo, pr: 1, pinnedHead, api: args => args[1].includes('?') ? [[]] : parent })).toEqual([]);
    expect(() => stackedBranchProtection({ repo, pr: 1, pinnedHead, api: args => args[1].includes('?') ? {} : parent }))
      .toThrow('unreadable dependent pull request list');
    expect(() => stackedBranchProtection({ repo, pr: 1, pinnedHead: 'b'.repeat(40), api: () => parent }))
      .toThrow('parent head, base or draft state changed');
  });
  it('refuses a fork parent with dependents and a dependent whose head moved, without retargeting', () => {
    const forkParent = { ...parent, head: { ...parent.head, repo: { full_name: 'someone/instar' } } };
    const noWrites = (argv: string[]) => { expect(argv).not.toContain('PATCH'); expect(argv).not.toContain('POST'); };
    expect(() => stackedBranchProtection({ repo, pr: 1, pinnedHead, api: (argv: string[]) => {
      noWrites(argv);
      return argv[1].includes('?') ? [[open(2, false)]] : forkParent;
    } })).toThrow('cannot be retargeted across repositories');
    expect(() => stackedBranchProtection({ repo, pr: 1, pinnedHead, api: (argv: string[]) => {
      noWrites(argv);
      if (argv[1].includes('?')) return [[open(2, false)]];
      if (argv[1] === `repos/${repo}/pulls/1`) return parent;
      return { ...open(2, false), head: { sha: 'moved' } };
    } })).toThrow('dependent PR #2 changed while preparing to retarget it');
  });
});
