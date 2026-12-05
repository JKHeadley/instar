---
title: Fix classification — a declared, evidenced, challengeable claim that a change is a correction
slug: fix-classification
author: echo (Pipeline Strategy; owner of the 21 Dec countdown cliff, assigned by the Chief of Staff 2026-11-27)
status: converged (v13, core only, the smaller version; six review rounds on the core, the last confirmed by a verification read, 2026-11-28 10:54 PT). Justin chose the smaller version ("Go with the smaller version", topic 141385, message 150741) and delegated the rest ("proceed as you would recommend and don't ask me anymore", message 150828), relayed by the Chief of Staff (cf6c1c80). The sixth round and the no-seventh-round ruling are Echo Pipeline Strategy's, logged in fix-classification-status-2026-11-28.md. Build due 2026-12-11.
closes: the mechanism for STD-SUBCOUNTDOWN-fix-classification (registry, *User-Facing Fixes Ship Live*; due 2026-12-21; build by 2026-12-11). The countdown itself closes in the single registry PR for the 21 Dec cliff, merged after this.
tier: 2
parent-principle: "User-Facing Fixes Ship Live"
eli16-overview: docs/specs/fix-classification.eli16.md
review-convergence: "2026-11-28T18:54:41.234Z"
review-iterations: 6
review-completed-at: "2026-11-28T18:54:41.234Z"
review-report: "docs/specs/reports/fix-classification-convergence.md"
cross-model-review: "codex-cli:gpt-6.2-astra"
approved: true
approved-by: "echo (Pipeline Strategy), 2026-11-28 10:55 PT, after reading the convergence report; agent approval under Rule 82 (not a constitution or protected-list amendment) and Justin's delegation in topic 141385 message 150828. The registry text and the internal-tool marker ship in the separate registry PR, which the operator approves."
related-work-review-sha256: c79e7ee2735f6d57c9af77775dc639d69e5db9a4f99d5832d3151421d22fd90e
---

# Fix classification

## Problem statement

*User-Facing Fixes Ship Live* is "the ONE enumerated exception to *Maturation Path*'s ladder". A correction to a surface the user already sees ships live; a new capability rides the ladder. The registry names the hole: "nothing governs the classification this exception turns on … so any change can be labelled a fix and walk past the mandatory ladder." It owes "a classification with an owner and a challenge path". The article's rule for disputes begins "until it does": "a reviewer who doubts a 'fix' label should treat that doubt as sufficient reason to require the ladder — the exception is for changes nobody disputes." This spec makes that interim rule the permanent mechanism; the registry PR says so (see Rollout).

**Scope.** This is the core only, by the Chief of Staff's own decision of 2026-11-28 01:18 PT (agent message f93bd423, "Fix-classification: A, core only (my call)"), after six review rounds and a confirmation round on a larger design. The core does three things:
- it records a declared class on every PR, checked at merge time;
- it refuses a "fix" that changes the set of switched-off features;
- it gives reviewers a label challenge.

Four things are **known limits owned by the Maturation Path ladder review** (tracked as work card `wc_51ece9575ccd71d5`; see Stated limits):
- switching a feature on for everyone;
- fork PRs;
- repairing a main that cannot be evaluated;
- reusing the commits of a closed, challenged PR without a `Supersedes:` line (the smaller version, Justin's choice).

## What exists today (main 49dc5302, 2026-11-28)

- No classification is recorded. `tests/unit/feature-ladders-coverage.test.ts` checks only the keys in `maturationUniverse()` (the switched-off set), so a capability shipped without a flag is exempt today. That is the loophole.
- **What actually gates a merge** is `scripts/safe-merge.mjs`. Before choosing a floor it runs its own trusted checks: the constitution-counterpart `pairingRefusal()` (around line 1254), and on the local floor `LOCAL_FLOOR_BODY_CHECKS` (eli16, decision-audit, release-fragment; around line 405). The trusted callers (GreenPrAutoMerger, the feedback executor, MergeRunner) spawn the installed safe-merge through `installedSafeMerge.ts`. The main ruleset requires only `instar/local-verify`, and the agent's account cannot bypass it.
- Local Verify measures PRs from the agent's login and from the operator's login (`operatorGhLogin`). Forks and other logins fall to the Actions floor.
- One GitHub account (EchoOfDawn) authors, reviews and labels almost every PR. The CODEOWNERS header says it plainly: "no check the agent writes can restrain the agent."

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T08:12:07Z",
  "paths": [
    "src/localVerify/orchestrator.ts",
    "src/localVerify/switchedOffSet.ts",
    "tests/unit/localVerify/orchestrator.test.ts",
    "tests/unit/local-verify-switched-off-set.test.ts",
    "docs/specs/fix-classification.md"
  ],
  "keywords": [
    "trusted baseline",
    "Local Verify",
    "switched-off set",
    "fix classification",
    "verifier fingerprint"
  ],
  "semanticScope": "Repair the protected verifier’s switched-off feature list measurement for the pinned main commit before pull request commands begin.",
  "mergedLookbackHours": 96,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "The authenticated native project list returned 31 items. Pipeline Strategy is active. The Studio testing handoff also describes a separate peer-only admission project.",
      "locator": "evidence:cos-restore/chief-notes-20261203/4231-merge-gate-route-2352",
      "matchCount": 2,
      "matches": [
        {
          "ref": "evidence:projects/pipeline-strategy",
          "decision": "reuse",
          "reason": "Use Pipeline Strategy’s existing change-class policy and canonical verification process."
        },
        {
          "ref": "evidence:studio-stalls/repro-20261203/peer-only-admission-route-brief",
          "decision": "set-aside",
          "reason": "The parallel route adds peer-only admission and queue controls. The current repair supplies trusted baseline evidence inside the worker."
        }
      ],
      "limit": "The project list was checked by title and status without fetching every project’s individual records."
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "Searched tracked specifications at the pinned main revision 967c0f10 for switched-off-set measurement, merge authority, and verifier fingerprint rules.",
      "locator": "repo:docs/specs/fix-classification.md",
      "matchCount": 3,
      "matches": [
        {
          "ref": "repo:docs/specs/fix-classification.md",
          "decision": "extend",
          "reason": "Amend the existing switched-off set measurement procedure while preserving evidence and merge class rules."
        },
        {
          "ref": "repo:docs/specs/local-verify-merge-authority.md",
          "decision": "reuse",
          "reason": "Use the existing trusted orchestrator, canonical run, guarded Git, and worktree cleanup."
        },
        {
          "ref": "repo:docs/specs/test-machine-version-self-heal.md",
          "decision": "reuse",
          "reason": "Preserve the requirement that a coordinator and worker agree on verifier fingerprint and policy."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "GitHub’s targeted phrase search returned no direct baseline repair. A bounded Local Verify title search found two exact-path overlaps. The incident’s waiting repair, #4231, remains open.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4231",
          "decision": "set-aside",
          "reason": "The Studio write fix needs this measurement before it can merge. Keep it a separate correction and rerun it on the repaired verifier."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3739",
          "decision": "set-aside",
          "reason": "Shares orchestrator.ts but concerns retaining evidence after failed test lanes."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3929",
          "decision": "set-aside",
          "reason": "Shares orchestrator.ts but retries a specific test lane timeout. Trusted baseline evaluation and its retry are separate."
        }
      ],
      "limit": "The installed dev:claim-check could not start because a dependency is missing. Used GitHub’s bounded phrase/title searches and exact returned file paths. This is not a full repository-wide open-diff scan."
    },
    "recently-merged-prs": {
      "coverage": "partial",
      "evidence": "Checked GitHub for recently merged Local Verify and classification changes. Verified original classification PR #4070 and exact orchestrator overlap from #4161.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4070",
          "decision": "extend",
          "reason": "Implements the original classifier and measurement in the exact files this repair changes."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4161",
          "decision": "reuse",
          "reason": "Keep the existing limits and worker behavior. The overlap is in the orchestrator, while the new work concerns trusted setup."
        }
      ],
      "limit": "Searches were bounded by relevant titles and exact identified paths within the lookback window."
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Read the local registry, which registers this workspace as echo, and verified the topic 130715 binding for Increasing Throughput. The Chief’s incident handoff assigns the verifier repair and retains the existing Studio run.",
      "locator": "evidence:cos-restore/chief-notes-20261203/4231-merge-gate-route-2352",
      "matchCount": 1,
      "matches": [
        {
          "ref": "evidence:topic-project-bindings/130715",
          "decision": "reuse",
          "reason": "The existing Increasing Throughput project owns the incident and its bounded release sequence."
        }
      ]
    }
  }
}
```

## Proposed design

1. **The declaration is one line in the PR description:**
   - `Change class: correction — corrects: <ref> — surface: <the thing being fixed>`. The surface is normally what the user experiences, as the article says. A correction to an internal development tool may name it as `surface: internal: <tool>` (for example `internal: safe-merge`), but that form **widens the exception** beyond the article's words. It is therefore refused as a policy refusal ("declare it `capability — ladder: not applicable: <reason>`, or wait for the registry PR") until the registry PR authorises it: that PR, which the operator approves as a constitution change, states the widening in plain words and adds one marker line to the *User-Facing Fixes Ship Live* article, `Internal-tool corrections: authorised`. The judge reads `docs/STANDARDS-REGISTRY.md` from current main and accepts only an **exact whole line**, matching byte for byte, inside that article's own section (from its heading to the next heading of the same or higher level), outside code blocks (backtick or tilde fences, terminated or not, and indented code) and HTML comments (single- or multi-line). safe-merge's second read takes the marker and the shipped surface from **the same current-main commit**; if main moved since the first read, both are read again. A quotation in prose, a different spelling or the line in another article does not count, and the mechanism text in the registry PR refers to the marker without reproducing it. That file is CODEOWNERS-protected, so only an operator-approved PR can add the marker; a code edit cannot. If the operator declines that part, the marker is absent, the form stays refused and nothing else changes.
   - `Change class: capability — ladder: <route>` (routes in point 5)
   - `Change class: no-behaviour-change — <reason>`

   Exactly one `Change class:` line must appear in the rendered body, outside comments and code blocks; zero or two is a policy refusal. The line is drafted first as a `Change class:` field in the side-effects artifact, before the Phase 5 second pass, so the reviewer judges the actual line; the PR producer copies it. A mismatch between the artifact's line and the body's is a policy refusal when the artifact is in the PR, so the reviewed line is the merged line.

2. **Where it is enforced: in safe-merge, at merge time, before floor selection.**
   - A new trusted check, `changeClassRefusal()` in `scripts/lib/change-class.mjs`, sits beside `pairingRefusal()`. It applies only when the repository is the configured instar repository, compared case-insensitively.
   - It reads the live PR body and the label timeline through `gh api` twice: before floor selection, and again after the head is pinned, immediately before `gh pr merge --match-head-commit`. The second read covers the class line and the `class-challenged` events of this PR and of every inherited PR; a change in either between the two reads is a policy refusal (re-evaluated on the next attempt). Other label changes are ignored.
   - The trusted callers spawn the installed safe-merge, and safe-merge imports `change-class.mjs` relative to itself, so on those paths a PR cannot substitute its own judge. `change-class.mjs` is plain `.mjs` with standard-library imports only. The precedent is the existing `./lib/instar-dev-trace.mjs` import.
   - Two shipped instructions currently point agents at a bypass. Both are migrated to `.instar/scripts/safe-merge.sh`, a shim installed by the hook-script migration that runs the server's own installed safe-merge:
     - the CLAUDE.md text that suggests a plain `gh pr merge` (`PostUpdateMigrator.ts`, around line 23859);
     - instar-dev SKILL.md's Phase 7 command, which runs the working-tree copy (`.claude/` and `.agents/` copies).

     A test checks that the shim resolves in a scaffolded agent home.
   - **Refusals come in two kinds.** safe-merge reports them as distinct outcomes.
     - `refused:change-class-policy`: no line or two lines, a wrong class for the measured set, an `unmeasurable` set for a correction or no-behaviour-change, challenged, over the inheritance cap, a `Supersedes:` target that does not exist (404), or more than 3,000 changed files. The merger re-reads it every 15 minutes, as it does the counterpart refusal, and sooner when the PR's head, body or labels change, when its verify record changes, or when main's head changes. A cause outside the PR (a set that could not be measured, a broken main) therefore clears on its own once fixed.
     - `refused:change-class-transient`: an API failure or a partial read (a rate limit is never this; see the next item). It retries on the merger's normal tick with a backoff per PR that starts at 5 minutes and doubles to at most 1 hour; it never latches, so a cleared outage is picked up within the hour without an edit.
     - the rate-limit outcome: GitHub's rate-limit response, from REST (403 or 429 with rate-limit headers) or GraphQL (a `RATE_LIMITED` error or a secondary limit, even inside an HTTP 200; GraphQL has its own point budget). It is a fact about the account, not the PR, so it **ends the merger's tick** (it is not in `PASS_ON`), waits for the reset time GitHub reports, and does not count toward any PR's backoff.

     None of them consumes the merger's attempts or reaches its `gave-up` state. **The policy and transient refusals are added to GreenPrAutoMerger's `PASS_ON` set**, so a refused PR never ends the tick and the next-oldest PR gets its turn. Refusals are recorded by the merger's existing `recordOutcome()` on the deciding machine, as for every other refusal.
   - `projectLocal` and safe-merge share the judge. For PRs whose record would otherwise show success, the server computes a verdict and passes it into the pure projection through `localVerifyWiring.ts` (the projection does not import the judge, so a judge edit does not change the verifier version). It mirrors **policy** refusals only, so `instar/local-verify` is not green on a PR safe-merge will refuse for policy. A lag is acceptable, because safe-merge is the authority.
   - **Read budget.** The verdict is recomputed when the PR's head, its `updatedAt` (taken from the PR list the reconciler already fetches), its verify record or main's head changes, and otherwise every 15 minutes, at most once per pass per PR. Each reconcile pass has a budget of 30 GitHub requests for this purpose, counted per HTTP request (every page counts), registered like the reconciler's existing post cap. The budget is checked **between PRs, never inside one**: an evaluation that starts always finishes, so one pass can overrun by at most one evaluation, which is at most about 170 requests (see Caps). An overrun is **debited from the following passes** until repaid, so over any hour the projection averages at most 30 requests a pass (about 1,800 an hour on the 60-second pass), plus at most one evaluation outstanding. PRs are taken **least recently computed first**, so every PR is reached within a bounded number of passes, however large the ones ahead of it. A rate-limit response stops the pass's reads; an evaluation it interrupts keeps the PR's previous verdict and its place in the order, and is redone from the start on a later pass.

3. **When the line is required.** The line is required when the PR's diff against current main's merge tree touches a **shipped surface**, defined in one shared module, `scripts/lib/shipped-surface.mjs`, which the commit gate also uses. The surface is:
   - the paths in `package.json#files`, read from **current main and the merge tree** (the PR merged onto that main, the same pair the set guard uses), so a folder added to the list by the PR or by main in the meantime counts (`dist` plus `src/templates`, `src/data` and other `src/` subfolders, `skills/`, shipped `scripts/`, `playbook-scripts/`, `.claude/hooks`, shipped `.claude/skills/*`, `dashboard*`);
   - together with the commit gate's `inScope()`, which covers all of `src/`;
   - minus test files;
   - plus any change to `package.json` other than its `version` field (scripts such as `postinstall`, `bin`, `exports`, `files`, dependencies), and lockfile changes.

   A PR that touches no shipped surface needs no line. safe-merge has no clone of the PR, so it builds the answer from GitHub: the path list is the PR's file list, and `package.json#files` is read from both main's head and the PR head through the contents API (the union of their ordinary entries, ignoring `!` negations, a safe superset of the merge tree). The second read takes these again from current main; if the answer flips to "line required" and the line is missing, it is a policy refusal re-evaluated on the next attempt; any other change in the answer is not a refusal. The commit gate keeps its existing scope; it only reads `inScope()` from the shared module.

4. **The switched-off set.** Local Verify's `classify()` adds one step:
   - **The pair compared is current main against the merge tree**, the same two trees Local Verify already tests: main's head at the base Local Verify resolved (`baseSha`) and the run worktree, which is the PR merged onto that main. Comparing the PR's old merge base against the merge tree would count every switch main gained since the branch point as this PR's.
   - **Main's set is measured before any pull request command.** The verifier makes a guarded detached checkout of the pinned main commit while the bare clone has trusted configuration and empty hooks. It installs from main's own lockfile, evaluates the set with that install's own `vite-node`, and removes that checkout before the pull request install. Only the in-memory result is carried forward, so the comparison does not depend on a base worktree or disk cache accessible to prior pull request commands. The pull request's side is evaluated in the run worktree after the test lanes.
   - Each evaluation has a 60-second bound. The main install uses the existing Local Verify `npmCiMs` budget (10 minutes), capped by remaining run time.
   - The result is recorded as `switchedOff: { added: [...], left: [...], status: 'measured' | 'unmeasurable' }`, a new optional record field (`record.ts`, optional like `independentReview`). `left` covers keys switched on by default and keys deleted alike.
   - Any failure is `unmeasurable`. The verifier attempts one retry for an evaluation timeout or loader failure, during the same phase as the first attempt. A failed base measurement leaves the classification unmeasurable even when the pull request's test lanes pass.
   - The verify service already loads only records whose `verifierVersion` matches, so a record from an older verifier is re-verified rather than read. A record missing the field counts as `unmeasurable`.
   - On the Actions floor there is no record, so the set is `unmeasurable` there.
   - **Main moving between the measurement and the merge.** safe-merge reads the record's measured base and writes it into the `Change-Class-Base:` trailer. It does not re-measure when main has moved on: the commits main gained were merged through this same check, so the pair can differ only by a semantic interaction between this PR and a newer main inside `maturationUniverse()` itself. That residual race is stated in Stated limits, beside the label race. Local Verify's test results carry the same window today.

   **The rule:**
   - `correction` and `no-behaviour-change` are refused when the set changed in either direction (`added` or `left` non-empty), and refused when it is `unmeasurable`. That is the guard: a "fix" can neither add a hidden feature nor switch one on. A PR cannot make its own evaluation fail to dodge it, because failing refuses.
   - `capability` is not refused by the set guard. Point 5 governs it.

5. **A capability's routes.**
   - `dark: <key>`: refused unless the measured set gained `<key>` in this PR and a `feature-ladders.json` entry for `<key>` exists at the head with `disposition: ladder`. A PR adding several keys lists one `dark:` per key, separated by `;`. Whether the diff's runtime code mentions the key's leaf name is an advisory warning, never a refusal. Whether the changed behaviour really sits behind the key is the reviewer's question.
   - `entry: <id>`: names an existing ladder entry. Allowed only while unchallenged; the reviewer judges whether the entry governs the change.
   - `not applicable: <reason>` (the coverage test's spelling): allowed only while unchallenged; the reviewer judges the reason.
   - **Each declared route must pass its own check first.** A `dark: K` that the set did not gain is refused, whatever else the PR does. Only then is `left` considered.
   - A capability whose measured set has keys in `left` passes while **unchallenged**. Governing that graduation is the ladder review's job (a known limit). The merge commit's `Switched-Off-Left:` trailer is the durable record of it.
   - **A challenged PR is refused when `left` is non-empty or the set is `unmeasurable`.** A challenge never lets a feature be switched on or a switch deleted.

6. **The challenge.**
   - Applying the `class-challenged` label challenges the PR. GitHub allows that only to accounts with triage access or above, which excludes strangers on this public repository.
   - safe-merge reads **only label events** from each timeline (GraphQL `timelineItems(itemTypes: [LABELED_EVENT])`, 100 per page), not comments, so comments cannot inflate the cost; only accounts with triage access can create label events. At most 3 pages are read per PR. A `class-challenged` event found in the pages read settles that PR as challenged. A PR with more than 300 label events and no challenge in its first 3 pages is a **policy refusal** (re-reading cannot change it), whose message names the PR and the way out: close it and open a fresh PR, without `Supersedes:`. If a `labeled` event for `class-challenged` ever exists, the PR is challenged; removing the label does not clear it.
   - **A challenge follows the PR, its `Supersedes:` chain, and its commits shared with open PRs.**
     - **Open PRs sharing a commit:** safe-merge reads `GET /commits/{sha}/pulls` for this PR's own commits (between the merge base and the head). That endpoint reports PRs that actually contain the commit, never PRs that merely mention it, and for a commit not on main it returns open PRs. Only PRs opened by the agent's or the operator's login are followed; a stranger's PR that copies the commits is ignored, so it can neither pass a challenge on nor push the count over the cap. Stacked PRs sharing commits inherit, which errs in the safe direction.
     - **`Supersedes: #<n>`** lines are followed **transitively**, with a visited set (A superseded by B, B by C: C inherits A's challenge). Each target's own timeline is read, open or closed; its commits are not searched again.
     - **Fresh at merge time.** safe-merge's second read re-queries the commit-sharing PRs and every inherited timeline, uncached, so a sibling PR opened and challenged after the first read is seen. Only the projection caches.
     - **Not followed:** the commits of a **closed** challenged PR reused in a new PR without a `Supersedes:` line. That is a stated limit owned by the ladder review (below). A reused branch name alone does not inherit either.
   - **Caps.** Above 50 own commits, or above 20 PRs in the inherited set (agent and operator PRs plus `Supersedes:` targets), safe-merge returns a policy refusal asking for a split. One evaluation therefore makes at most 50 commit lookups (one page of 100 PRs each; a commit in more than 100 PRs is a policy refusal), at most 30 file-list pages, at most 3 label-event pages for each of at most 21 PRs (this one and 20 inherited), and a handful of PR, commit-list, contents and `Supersedes:` reads: about 170 requests at most. Every request is counted against the budget, whatever its size.
   - **Order of outcomes when a read is incomplete.** A rate-limit response always produces the rate-limit outcome before any other rule. Otherwise the inherited set is built first: the commit lookups, every `Supersedes:` target's existence (a 404 is a policy refusal) and the caps. If any of that is incomplete, the result is a transient refusal for every class and route. Only once the set, targets and caps are confirmed can the remaining gap, unread **label events** on known PRs, be `unknown`; `unknown` is a transient refusal, except when every declared route is a measured `dark:`, `left` is empty and the set is `measured`. That is exactly what a challenged PR may do, so the unknown state cannot be worth forcing.
   - Comments are discussion only; comment text can be edited or deleted. A reviewer, outside reviewer or peer agent who doubts the class asks the session, or Throughput, to apply the label.
   - **A challenged PR passes only as `capability` whose every route is a measured `dark:`, with `left` empty.** The cost, stated honestly: a genuine fix that is challenged ships switched off and climbs the ladder. That is the registry's trade. There is no signer, no override and no operator ask.
   - The refusal message gives the time the label was applied.
   - **The decision record is in the merge commit.** On the instar repository, safe-merge refuses `--rebase` (a rebase merge leaves no commit of its own to carry a record) and passes `--body` to the squash or merge commit. The body is the `Co-authored-by:` lines from the PR's commits, then a trailer block that safe-merge writes itself:
     - `Change-Class:` the declared line as read, on one line, with `[skip …]`-style tokens removed;
     - `Change-Class-Rule:` the rule applied and the verdict;
     - `Change-Class-Measurement:` `measured`, `unmeasurable` or `not-required` (no shipped surface);
     - `Change-Class-Head:` the head merged, and `Change-Class-Base:` the base measured, or `none` when nothing was measured;
     - `Change-Class-Challenge:` `none`, `labeled <time> on #<n>`, or `unknown`;
     - `Switched-Off-Added:` / `Switched-Off-Left:` the measured keys, `none` when measured and empty, `unmeasured` when not measured.

     No commit subject or message text is copied, so author text cannot pose as a trailer. A plain merge's own commits keep their messages, so the record is the **last** trailer block of the merge commit that safe-merge created. It lives in git, so it is on every machine and never expires. Whether the challenge path is used, and what graduated, is derived from these trailers and GitHub's label events. Refusals are in the merger's `recordOutcome()` on the deciding machine, which is the trace *A Refusal Stays a Refusal* asks for; nothing else is written.

7. **Evidence for a correction.** `corrects:` takes one of these forms:
   - `fb-…` (case-insensitive);
   - `topic:<id>#<msg>`, `app:<uuid>#<msg>`, `slack:<channel>#<ts>`;
   - `WC-…`, `CMT-…`, `initiative:<id>` (the feedback executor renders `initiative:feedback-<workid>`);
   - a GitHub issue, PR or CI-run URL in `JKHeadley/instar` or `JKHeadley/instar-2` (owner and name compared case-insensitively), normalised so the PR's own `/pull/<n>`, `/issues/<n>` and run URLs are refused;
   - `observed: <text>`.

   Only the form is checked. `surface:` must be non-empty. `observed:` and a reference reused across PRs raise advisory warnings.

8. **The owner** is the PR author as GitHub records it, plus a `Session:` line naming the authoring session. The line is self-reported, and records ownership only.

9. **Producers and migrations.**
   - The instar-dev SKILL.md PR step, `.github/PULL_REQUEST_TEMPLATE.md` (whose "Type of Change" list this replaces), and the feedback executor's `prText` all emit the line. The executor's line is rendered by the service, never by the sandboxed session, and uses the honest class (`correction` for a fix). Because its PRs come from a fork, those corrections are refused from `CUTOVER` until the ladder review decides fork measurement (card item d2). The refusals are agent-fixable, so they never reach the owner's Needs-you list. This is stated in the ELI16.
   - Installed copies are refreshed by PostUpdateMigrator content migrations, one unique marker per edited file, for `.claude/` and `.agents/`. The edited files are:
     - instar-dev SKILL.md's PR step, its Phase 5 reviewer text, its side-effects template and its Phase 7 command;
     - spec-converge SKILL.md's integration lens;
     - the CLAUDE.md merge text.

10. **Reviewers are prompted.** The instar-dev second-pass template and spec-converge's integration reviewer gain one line: "Is the declared change class right? If in doubt, ask for the `class-challenged` label."

## Decision points touched

| Decision point | Classification | Notes |
|---|---|---|
| Does the PR touch a shipped surface? | invariant; basis: enumerable-domain; evidence: `shipped-surface.mjs` over the diff path list against current main's merge tree is decidable | one shared definition |
| Is a well-formed `Change class:` line present when required? | invariant; basis: enumerable-domain; evidence: three fixed line shapes | read live, twice, at merge time |
| Is the `corrects:` reference of a known form? | invariant; basis: enumerable-domain; evidence: each form has a fixed shape; `observed:` admits any non-empty text | form only |
| Did the switched-off set change, or is it unmeasurable? | invariant; basis: enumerable-domain; evidence: a set comparison of two evaluations, each with its own locked dependencies; the Actions floor is unmeasurable by rule | either refuses correction and no-behaviour-change |
| Does a capability route hold? | invariant; basis: enumerable-domain; evidence: `dark:` is checked against the recorded `added` list and the ladder file; `entry:` and `not applicable:` are gated on "unchallenged" | the reviewer judges relevance; the key-name mention is advisory |
| Has the change ever been challenged? | invariant; basis: enumerable-domain; evidence: `labeled` events persist in the timelines of this PR, of open agent or operator PRs containing its commits, and of PRs named by `Supersedes:`; an unread label-event page on a confirmed set is `unknown`; any other incomplete read is transient | label only |
| Is this change really a correction? | judgment-candidate | Floor: a declared class with evidence plus the set guard. Arbiter: any reviewer, through the label. Conservative default on doubt: `dark:` capability. The fallback ladder ends at a deterministic rung (challenged means the dark route). No human ask. |

## Frontloaded Decisions

- **Enforcement point:** safe-merge's trusted merge-time checks, plus Local Verify's record for the set comparison. There is no `ci.yml` job and no branch-protection change, so no operator ask.
- **Effective date:** per machine. Wherever the installed safe-merge has `change-class.mjs`, the line is required. The only grandfather rule: a PR created before `CUTOVER` gets the line as advisory until `ADVISORY_END`, after which it is required. Both are fixed dates written in the implementing PR: `CUTOVER` is its expected merge day, and `ADVISORY_END` is 14 days later. Machines update on their own schedule, so a machine on an older install merges without the check until it updates; that is stated. GreenPrAutoMerger probes `safe-merge --capabilities` and logs when the local install lacks the check.
- **What a challenge requires:** the measured `dark:` route only.
- **Who may challenge:** accounts with triage or above, through the label.
- **The set guard:** both directions; a change or an unmeasurable set refuses correction and no-behaviour-change; capability is governed by its routes.
- **Graduations, fork PRs, a broken main, closed-PR commit reuse:** out of scope, as known limits owned by the ladder review (`wc_51ece9575ccd71d5`).
- **The `class-challenged` label:** created during the build; the agent has write access.
- **Internal-tool corrections:** refused until the registry PR, which the operator approves as a constitution change, adds the marker line. It is one named ask inside that PR; declining leaves them refused.
- **This spec's own class:** a capability, ladder not applicable (see Maturation plan).

## Multi-machine posture

- The projection's verdict cache, its least-recently-computed order and main's set cache (per main SHA) are **non-authoritative memoizations of unified sources** (GitHub and the git repository). They hold no authority and claim no posture of their own: a cache miss, a restart or a lease move to another machine recomputes them from those sources, with no different outcome. The pass's outstanding debit and the merger's wait-until-reset time are in-memory values on the lease holder; a restart or lease move resets them, which costs at most one extra evaluation or one early rate-limited request.

- **The declaration and the challenges** live on GitHub and are read live at merge time: unified.
- **The set comparison** is measured into the Local Verify record, which lives on the verifying machine and expires with it; safe-merge reads it on that machine at merge time (where the record is missing, the set is `unmeasurable`). The durable copy is the merge commit's trailers, which are in git: unified. On the Actions floor it is unmeasurable.
- **The shared modules** are in the repository.
- **Version skew:** each machine enforces the check once its installed package has it. This is stated as a limit.
- There is no notice and no generated URL. The merger's refusal record and per-PR backoff are GreenPrAutoMerger's existing surfaces; this spec adds two outcome slugs to them and leaves their posture unchanged. There is no per-machine switch.

## Verify the state, not its symbol

| Detector | Symbol read | State claimed | Independent corroboration | When unmeasurable |
|---|---|---|---|---|
| shipped surface | the PR's file list and `package.json#files` from main's head and the PR head, re-read from current main at the second read | the PR changes something agents or users run | the commit gate uses the same module | diff unreadable: transient refusal |
| class line | live PR body, read twice | the author declared a class | the side-effects artifact's line; the PR author and `Session:` line (self-reported) | body unreadable: transient refusal |
| switched-off set | verify record field, copied into the merge trailers | no dark feature added, switched on or deleted | `feature-ladders-coverage` evaluates the same set; main's side comes only from main's own install | `unmeasurable`: refuse correction and no-behaviour-change |
| challenge | `labeled` events across this PR's timeline, PRs sharing its commits, and `Supersedes:` PRs (paginated) | someone with triage access doubted the class | GitHub records the time | failed or partial label-event read on a confirmed inherited set is `unknown` (a rate limit is the rate-limit outcome): transient refusal unless every route is a measured `dark:` with `left` empty |

## Fixed limits

- **The repository list for URL evidence** (instar, instar-2). judgment-candidate; basis: the repositories this agent ships from; evidence: a reference elsewhere can be given as `observed:`, so no legitimate fix is refused.
- **The 60-second evaluation bound per tree; a separate install budget equal to Local Verify's own `npmCiMs` (10 minutes) for main's own install; one automatic re-measure.** judgment-candidate; basis: the evaluations measured about 2.5 seconds each, and the install budget is the verifier's existing one; evidence: running out means `unmeasurable` with one re-measure, which refuses only correction and no-behaviour-change, the safe direction.
- **The 5-minute transient retry floor.** judgment-candidate; basis: GitHub API blips clear in minutes; evidence: a wrong value costs only delay or a few extra reads.
- **The 50-commit and 20-PR inheritance caps.** judgment-candidate; basis: 100 recent closed PRs had at most 33 commits, median 2, and supersession chains are short; evidence: above either, a policy refusal asks for a split, the safe direction.
- **The transient backoff (5 minutes doubling to 1 hour) and the 30-read projection budget per pass, checked between PRs.** judgment-candidate; basis: a real API blip clears within a few ticks; 30 requests a pass, with any overrun of at most one evaluation (about 170 requests) debited from the following passes, holds the projection to about 1,800 requests an hour in the worst case, against the shared 5,000, and realistic use (PRs of 1 to 3 commits, one label-event page each) is far below; the rate-limit stop is the backstop; evidence: a wrong value costs delay, never a wrong merge, and nothing latches.
- **The 3-page (300 label events) cap per PR on label-event reads.** judgment-candidate; basis: only accounts with triage access create label events, and no PR here has come near 300; evidence: a challenge found within the cap settles the PR as challenged, and a PR over the cap with none found is a policy refusal naming the way out (a fresh PR), so a wrong value costs a re-opened PR, never a wrong merge.
- **The 3,000-file ceiling.** invariant; basis: GitHub's PR file list stops there, so above it the diff cannot be read whole; a policy refusal.
- **The 14-day advisory end.** judgment-candidate; basis: older open PRs need only a body edit; evidence: a wrong value costs a warning or an earlier requirement, reversible in the next release.
- **The 15-minute ceiling on policy re-reads, which otherwise happen only when the PR changes.** judgment-candidate; basis: the merger's existing counterpart re-read uses the same interval; evidence: a wrong value costs only delay.

## Maturation plan

- **test-agent-live:** not applicable: a merge-time check on the instar repository's own PRs, with no agent runtime.
- **dev-agent-live:** not applicable: as above; it runs inside safe-merge on whichever machine merges.
- **fleet:** not applicable: nothing is shipped to the fleet's runtime behaviour, only to the development pipeline.
- **graduation criterion:** not applicable: it is a dev-process gate, enforced per machine from the installed release, with fixed CUTOVER and ADVISORY_END dates.
- **dark-window:** not applicable: advisory for PRs created before CUTOVER until ADVISORY_END, then required.
- **ladder:** not applicable: a development-process merge check with no fleet runtime, reversible by removing changeClassRefusal() from safe-merge

## Tests

- **Unit, `change-class.mjs`:**
  - each line form, accepted and refused;
  - each evidence form, including the PR's own URLs refused and a lowercase `fb-` accepted;
  - shipped surface: `src/templates`, `.claude/hooks`, `playbook-scripts`, `tests`;
  - the set guard: `added`, `left` and `unmeasurable` each refusing correction and no-behaviour-change; capability passing;
  - a dependency-only PR where both sides load and one key changes, refused as a correction (each side uses its own lockfile);
  - `dark:` with two keys: both declared passes, either omitted fails; a key the set did not gain is refused; an entry created as `finished` is refused;
  - `entry:` and `not applicable:` refused when challenged;
  - a label added then removed, still challenged;
  - inheritance from a PR sharing a commit and from `Supersedes:`, and none from a recycled branch name alone;
  - more than 50 commits: a policy refusal;
  - a partial label-event read on a confirmed set: `unknown`, a transient refusal, except an all-dark measured route with `left` empty; a partial commit lookup or an unconfirmed `Supersedes:` target: transient for every route; a rate limit at any step: the rate-limit outcome;
  - policy versus transient outcome slugs, neither consuming attempts;
  - the version and advisory-end logic;
  - a PR in another repository, untouched;
  - a capability with `left` keys: passes while unchallenged; refused when challenged, even with a valid `dark:`;
  - main gaining a switch after the branch point: an unrelated correction still passes (the main-against-merge-tree pair);
  - a timeout followed by one re-measure that succeeds: the correction merges without a new commit;
  - `Supersedes:` chains of three PRs with fresh commits: the third inherits;
  - `dark: K` that the set did not gain, together with a `left` key: refused on the route;
  - a partial timeline with `dark: X` plus a `left` key: refused (transient); with `left` empty and the set measured: passes;
  - a challenged open PR sharing a commit: inherited; the same PR from a login other than the agent's or operator's: ignored, and not counted toward the cap;
  - a sibling PR opened and challenged after the first read: seen by the uncached second read, and the merge refused;
  - a challenged PR closed and its commits reused without `Supersedes:`: not inherited (the stated limit); with `Supersedes:`: inherited;
  - main's set: computed with main's own install before any PR commands; a failed baseline remains unmeasurable after the bounded retry;
  - the transient backoff doubling from 5 minutes to 1 hour and never latching; a `Supersedes:` 404 as a policy refusal;
  - a policy refusal for an unmeasurable set re-read after a new verify record, and after main's head changes, without a PR edit;
  - a rate-limit response: the rate-limit outcome ends the merger's tick, waits for the reset, and adds to no PR's backoff;
  - the trailers for a measured correction, an unmeasured capability on the Actions floor (`Change-Class-Measurement: unmeasurable`, `Change-Class-Base: none`, keys `unmeasured`) and a PR with no shipped surface (`not-required`); `--rebase` refused; a `[skip ci]` token in the class line removed; `Co-authored-by:` lines kept;
  - `package.json` changes: `version` alone needs no line; `postinstall`, `bin`, `exports` or a new `files` entry needs one; main adding a folder to `files` after the branch point makes the PR's file in that folder need a line;
  - `surface: internal:` refused without the registry marker line, accepted with the exact line in the article's section; refused when the marker appears only quoted in prose, inside a backtick or tilde fence (including an unterminated one), inside a single- or multi-line HTML comment, in another article or with different spelling; marker removed from main between the first and second read, with the PR head, body, labels and shipped scope unchanged: refused at the second read;
  - both outcome slugs in `PASS_ON`: a refused oldest PR does not end the merger's tick;
  - the projection budget: a 45-commit PR's evaluation finishes in one pass even past 30 reads; the PRs after it are reached on the next pass, least recently computed first; a PR fixed by a description edit turns green without a new commit; a rate limit stops the pass and the interrupted PR keeps its previous verdict and place; an overrun is debited from the next passes; a PR whose timeline has thousands of comments costs one label-event page; a challenge on the first label-event page settles the PR as challenged; three full pages with no challenge and a fourth outstanding is a policy refusal naming the way out; a GraphQL `RATE_LIMITED` error inside an HTTP 200 is the rate-limit outcome; recovery: with the check refusing every PR, a red revert PR becomes mergeable through the normal path after rollback, restart and a fresh commit, and nothing else merges while rolled back;
  - more than 20 inherited PRs: a policy refusal;
  - two `Change class:` lines, or one only inside a code block: refused;
  - the merge commit body carrying the trailers with the values read;
- **Unit:** `shipped-surface.mjs` covers the old `inScope()` and `package.json#files`.
- **Integration:**
  - `changeClassRefusal()` against recorded GitHub API responses: a multi-page timeline with labeled and unlabeled events, and a label deleted after use;
  - the second read refusing a class-line edit made during the wait;
  - `projectLocal` reflecting policy refusals only;
  - the feedback executor's `prText` emitting a valid line;
  - the classify() set step, including its timeout and a base with its own lockfile;
  - the migrated Phase 7 command, refusing a challenged correction;
  - the shim resolving in a scaffolded agent home.
- **Live proof, a completion condition**, on a throwaway draft PR in this repository:
  - a correction passes `safe-merge --check-only` (a new flag that runs every trusted check and merges nothing);
  - applying the label makes it refuse;
  - opening a second PR from the same commits while the first is open, which is refused as challenged;
  - a push then adds a new switched-off key that the change reads, plus its ladder entry; Local Verify re-runs, and `dark: <key>` passes the dry run;
  - a body edit is seen on the next attempt;
  - then the PR is closed.

## Rollout

- **This change:**
  - the shared modules;
  - `changeClassRefusal()`, the merge-commit trailers, `--check-only` (added to the accepted flags) and a `changeClass` key in `safe-merge --capabilities`, which GreenPrAutoMerger probes;
  - the record field and the `classify()` step;
  - `projectLocal`;
  - the outcome slugs in GreenPrAutoMerger;
  - the shim;
  - the producers, the migrations and the reviewer prompts;
  - the label.
- **Registry:** the UNENFORCED SUB-OBLIGATION sentence is replaced with this mechanism and its stated limits, in the single registry PR for the 21 Dec cliff. That PR says plainly three things:
  - the article's interim rule becomes the permanent mechanism;
  - what that costs: a challenged genuine fix ships switched off;
  - that it widens the exception to corrections of internal development tools (`surface: internal:`), as a separate commit adding the one marker line, named as a separate ask in the PR; declining that part means the commit is dropped and the form stays refused.

  It names the known limits and their owner. The PR is CODEOWNERS-protected, so the operator approves it as a constitution change.
- **Deploying** bumps the verifier version, so every green record is re-verified once.
- **Rollback:** revert the implementing PR, or remove `changeClassRefusal()` and the projection line in a hot-fix release, then release and install it on every merging machine and confirm that `safe-merge --capabilities` no longer advertises `changeClass`. There is no off switch, so nothing per machine can quietly disable the check. If a bug in the check refuses every PR, the revert itself would be refused. The agent's own way out, on the lease-holding machine where the merger and the status reconciler run: pause auto-apply there; roll back to the previous release (`POST /updates/rollback`); restart that server through the machine's normal restart path, so the in-process status projection is the old release too; confirm that `safe-merge --capabilities` no longer advertises `changeClass` and that the machine still holds the lease (if it still advertises it, the single saved rollback step did not reach a release without the check, and the refused-rollback limit below applies); push a new commit to the revert PR so the old release verifies a fresh head and posts its own required status; merge **only the revert** while rolled back; then install the revert's release and resume auto-apply. The revert's merge commit carries no `Change-Class-*` trailers, which keeps the escape visible. If the rollback itself is refused (no saved previous version, the owner's minimum-build fence or the lifecycle floor), fails and keeps the current install, or does not reach a release without the check, that is a stated limit, and the operator's admin merge of the revert is the only route. The record field stays readable because it is optional.

## Stated limits

- **Owned by the Maturation Path ladder review (`wc_51ece9575ccd71d5`), not by this check:**
  - **Switching a feature on for everyone, or deleting its switch,** under a `capability` declaration passes this check while unchallenged. It is recorded in the merge commit's `Switched-Off-Left:` trailer, but not checked against graduation evidence.
  - **Fork PRs, including the feedback executor's,** cannot be measured, so their corrections are refused. Only a capability declaration can merge them.
  - **Reusing the commits of a closed, challenged PR** in a new PR without a `Supersedes:` line does not inherit the challenge, because finding closed PRs by commit needs GitHub's search, which can be gamed and is rate-limited (removed in v11 by Justin's choice of the smaller version). The ladder review owns it (card item d4); a reviewer can still label the new PR.
  - **When main itself cannot be evaluated,** every correction is `unmeasurable` and refused until main is repaired. There is no agent repair flag. A repair declared `capability` can still merge.
- An undisputed mislabel ships live, as the registry intends.
- The executor's fork corrections are refused from `CUTOVER` until the ladder review decides fork measurement.
- This structures an honest process and makes mislabels visible and cheap to challenge. It does not bind an agent acting against it: one account plays author and challenger, and the agent can edit the check (`.github/**` and `scripts/**` are outside CODEOWNERS).
- The evaluation runs the head's own configuration code, so a head could fake its own result. That is equally true of the rest of Local Verify.
- A manual `--admin` merge (an operator's), the GitHub merge button, a plain `gh pr merge`, or a manual run of a working-tree safe-merge bypasses the check, as they bypass the counterpart check. While a refusal is transient, `instar/local-verify` stays green, so the merge button works in that window.
- A dummy dark key that does not really gate the change passes `dark:` unless the reviewer catches it.
- Content copied onto fresh commits (a rebase or cherry-pick) does not inherit an earlier challenge, unless the new PR says `Supersedes:`.
- A PR opened by a login other than the agent's or the operator's does not pass its challenge on through shared commits; a reviewer who doubts the change labels the PR being merged.
- A challenge applied, or a main commit landed, in the seconds between the final read and the merge is missed: `gh pr merge` pins the PR head, not the base.
- If main moves between the measurement and the merge, the merged tree can differ from the measured pair through a semantic interaction inside `maturationUniverse()`; the trailer records the base actually measured.
- Deleting a `Supersedes:` line before the merge sheds that inheritance (commit-sharing inheritance is unaffected); the edit is visible in the PR's history.
- During the version-skew window, a machine on an older install merges without the check.
- PRs in other repositories are not covered.

## Open questions

*(none)*
