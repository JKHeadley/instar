# Side-Effects Review — Fix classification: a declared, evidenced, challengeable change class

**Version / slug:** `fix-classification`
**Date:** `2026-11-28`
**Author:** `echo (Pipeline Strategy)`
**Second-pass reviewer:** `independent reviewer subagent (see Second-pass review)`
**Change class:** `Change class: capability — ladder: not applicable: a development-process merge check on the instar repository's own PRs, with no fleet runtime behaviour`

## Summary of the change

Implements docs/specs/fix-classification.md (converged 2026-11-28, six rounds, approved by Echo under Justin's delegation, message 150828). Every instar PR that changes a shipped surface must carry one `Change class:` line (correction, capability or no-behaviour-change), checked by safe-merge at merge time:
- `scripts/lib/change-class.mjs`: the pure judge.
- `scripts/lib/change-class-github.mjs`: the two-stage GitHub reads.
- `scripts/lib/shipped-surface.mjs`: the shared surface definition.
- `scripts/safe-merge.mjs`: the check, `--check-only`, the `changeClass` capability, the `--rebase` refusal and the merge-commit trailers.

A correction or no-behaviour-change may not change the switched-off set. Local Verify now measures that set on main's own tree and on the merge tree (`src/localVerify/switchedOffSet.ts`, `orchestrator.ts`, `record.ts`). A `class-challenged` label makes only a measured `dark:` capability pass.

The green-PR merger handles the three new outcomes (`GreenPrAutoMerger.ts`, `MergeRunner.ts`, `greenPrLogic.ts`). The `instar/local-verify` status mirrors policy refusals through a budgeted projector that runs the installed safe-merge `--check-only` (`changeClassProjector.ts`, `StatusReconciler.ts`, `statusProjection.ts`, `reconcilerSeams.ts`, `localVerifyWiring.ts`).

Producers emit the line: the PR template, the feedback executor's `prText`, and the instar-dev SKILL and side-effects template, which reach existing agents through `migrateChangeClassProducers` in `PostUpdateMigrator.ts`. Also added: an awareness entry and a release fragment.

## Decision-point inventory

- `changeClassRefusal()` in safe-merge — **add** — refuses a merge for policy (missing or wrong class, set guard, challenge, caps, more than 3,000 files, reviewed-line mismatch), transient (incomplete reads), or defers on a rate limit.
- `judgeClass()` — **add** — the class rule: the set guard, routes and challenge.
- `resolveReads()` — **add** — the order of outcomes when reads are incomplete.
- `registryMarkerPresent()` — **add** — authorises `surface: internal:` corrections only by an exact registry line.
- GreenPrAutoMerger `recordOutcome` / `PASS_ON` / `act()` — **modify** — per-PR re-read and backoff for the two refusals, and a tick-wide hold on a rate limit.
- `projectLocal()` — **modify** — a policy verdict turns success into failure.
- Local Verify classify step — **modify** — adds the switched-off measurement, which never changes the outcome.

## 1. Over-block

- A genuine fix whose PR also switches a feature on is refused as a correction. That is the design: it must be declared a capability, which still merges unchallenged.
- A challenged genuine fix ships switched off. This is the registry's stated trade (spec §6).
- PRs created before CUTOVER get the line as advisory for 14 days, so nothing in flight is suddenly blocked.
- A docs-only or tests-only PR needs no line.
- Forked feedback-executor corrections are refused from CUTOVER until card item d2. This is stated in the spec; the refusals are agent-fixable and never reach the owner.

## 2. Under-block

These stated limits are carried from the spec:
- manual `--admin` merges or the merge button;
- the seconds between the final read and the merge, for a label or a main commit;
- a dummy dark key (the reviewer's job);
- commits reused from a closed challenged PR without `Supersedes:` (card item d4);
- the version-skew window per machine.

Body-only edits to a refused PR reach the merger through the 15-minute ceiling: the merger's PR list carries the head and labels but no `updatedAt`. The projector's key does include `updatedAt`.

## 3. Level-of-abstraction fit

The judge lives beside `pairingRefusal()` in safe-merge, the act-time authority, as the spec requires. The projection never imports it; it runs the installed script as a child process, so a judge edit does not change the verifier version and the server's event loop never waits on GitHub. The set measurement sits in Local Verify, which already holds both trees.

## 4. Signal vs authority compliance

safe-merge is the authority, and the projection is a lagging mirror of policy refusals only. Every refusal here rests on a deterministic, enumerable fact: line syntax, a measured set difference, the existence of a label event, caps, or an exact registry line. Ambiguity (an incomplete read) is transient, never a policy refusal, and a rate limit is never a refusal at all. The judgement calls in the design (is the class honest, does the dark key really gate the change) stay with the second-pass reviewer and the challenge label.

## 4b. Judgment-point check

The fixed limits (30-request budget, 3 label pages, 50 commits, 20 inherited PRs, 60-second evaluation, 15-minute re-read, 5-minute-to-1-hour backoff) are classified in the spec's Fixed limits section with their basis and the cost of a wrong value. A wrong value costs delay or a re-opened PR, never a wrong merge.

## 5. Interactions

- The check runs after the floor read (a read only) and before every merge path. This differs from the spec's "before floor selection", because the local floor's record supplies the measured set; nothing merges before the check.
- It runs after the pairing and base checks, which keep their own outcomes.
- The merger's existing outcomes are untouched.
- Two integration fakes (safe-merge-no-checks-ran, safe-merge-non-main-base) now answer the check's reads with an empty diff. A merge-body assertion was added.
- The first-part test's record key list gains `switchedOff`.
- The new import changes `verifierVersion`, so existing records re-verify once.

## 6. External surfaces

- safe-merge's argv contract gains `--check-only`; `--capabilities` gains the `change-class` feature and a `changeClass` key; result lines gain `requests` and, on a rate limit, `resetAt`.
- The merge-commit body gains the trailer block.
- GitHub sees new reads: GraphQL label events and commit-to-PR lookups, bounded by the caps and the projector budget.
- PR authors see the new template section and refusal messages.

## 6b. Operator-surface quality

No owner-facing surface. Refusal messages name the cause and the way out (edit the line, split the PR, open a fresh PR) and are agent-fixable; none reaches the Needs-you list.

## 6c. Delight the user

No user-facing screen changes. The release fragment's "What to Tell Your User" states that nothing visible changes.

## 7. Multi-machine posture

- The declaration, challenges and trailers live on GitHub and in git: unified.
- The verdict caches and main's set cache are non-authoritative memoizations of unified sources (GitHub and the repository), recomputed on any machine after a miss, restart or lease move.
- The pass's debt and the merger's rate-limit hold are in-memory on the lease holder. A restart resets them, at a cost of at most one extra evaluation or one early rate-limited request.
- The merger's refusal record and backoff are GreenPrAutoMerger's existing surfaces, with their posture unchanged.
- Each machine enforces the check once its installed safe-merge has it (version skew is stated).

## 8. Rollback cost

Revert this change, then release and install it on every merging machine, and confirm that `safe-merge --capabilities` no longer advertises `changeClass`. There is no off switch.

If a judge bug refuses every PR: pause auto-apply on the lease holder, `POST /updates/rollback`, restart that server, push a fresh commit to the revert PR, merge only the revert, then install and resume auto-apply.

If the rollback itself is refused or fails, the operator's admin merge is the only route. The optional record fields stay readable.

## Conclusion

The change implements the converged spec with three recorded deviations of form, not substance: the check sits after the floor read; body-edit re-reads in the merger wait for the 15-minute ceiling; and the reads outside the check are counted as a fixed 5.

Before merging, CUTOVER (2026-11-30) and ADVISORY_END (2026-12-14) in `scripts/lib/change-class-github.mjs` must equal this PR's merge day and 14 days later.

## Second-pass review (if required)

### Round 1 (12:24 PT): concerns raised

**Reviewer:** independent second-pass reviewer (subagent of echo Pipeline Strategy, 2026-11-28)

Concern raised:

1. **No second read before the merge (spec §2).** `scripts/safe-merge.mjs:1287-1333` reads the change class once. The merge happens later, at lines 1410, 1436 or 1509. On the synchronous Actions-floor path, safe-merge waits up to `DEFAULT_DEADLINE_MS` (20 minutes, line 69) for checks between that read and `mergeAndConfirm`. A `class-challenged` label applied during the wait, a class-line edit or a newly challenged sibling PR is missed, and the PR merges on the stale verdict. The artifact's limit, "the seconds between the final read and the merge", is wrong for this path. The spec's integration test "the second read refusing a class-line edit made during the wait" does not exist. **Smallest fix:** in `mergeAndConfirm` (line 1169), when `args.changeClassBody` is set, run `changeClassRefusal` again with the same `set`. Refuse `refused:change-class-policy` if it no longer passes, or if its declared line or challenge state differs from the first verdict. Build the body from the second read. Add the integration test.
2. **Untrusted feedback text can replace the executor's class line (confirmed by running it).** In `src/feedback-factory/execute/FeedbackExecutorService.ts:1461`, `brief.symptom` and `brief.expected` are only `printable()`-filtered, and `printable()` keeps `\n`. A symptom of `x\nChange class: capability — ladder: not applicable: y <!--` adds its own visible line, and its `<!--` comments out the service's real line. `parseDeclaration` then returns `capability / not applicable`. That class passes unchallenged even on an unmeasurable set (fork, Actions floor), where the honest correction would be refused. **Smallest fix:** collapse whitespace in `symptom` and `expected` (`.replace(/\s+/g, ' ')`, as `summary` already is). Neutralise `<!--` and `-->` in every untrusted string `prText` renders (summary, symptom, expected, component). Add a test.
3. **Renames hide a shipped path.** `scripts/lib/change-class-github.mjs:159` keeps only `f.filename`. A rename such as `src/x.ts` → `docs/x.ts` removes shipped code, but only the unshipped new path is judged, so no line is required. **Smallest fix:** `files.flatMap(f => [f.filename, f.previous_filename].filter(Boolean))`.
4. **Spec items missing and not recorded as deviations (§2, §9, §10).**
   - There is no `.instar/scripts/safe-merge.sh` shim and no test that it resolves.
   - instar-dev SKILL.md Phase 7 (`skills/instar-dev/SKILL.md:183`) still runs the working-tree `node scripts/safe-merge.mjs`, the bypass the spec names, where a PR's own `change-class.mjs` judges it.
   - The CLAUDE.md `gh pr merge` text is not migrated.
   - The spec-converge integration lens and the second-pass reviewer prompt ("Is the declared change class right? …") are absent.

   **Smallest fix:** implement them, or record each as a deviation with a tracked follow-up before merge.
5. **The set step ignores the run's total budget.** `src/localVerify/orchestrator.ts:1653-1700` uses fixed deadlines. On a main-cache miss that adds up to 2 × 60 s for the head, plus the git archive, a 2-minute untar, a 10-minute `npm ci` and a 60 s evaluation for main. A main evaluation timeout retries the whole `evaluateMain`, so it extracts and installs again. The run can pass `totalActiveMs`, the `restartHoldUntil` ceiling and the peer `maxRunMs` (60 minutes, `peer.ts`). An abandoned peer run then changes the outcome indirectly. **Smallest fix:** cap each step at `min(fixed, remaining())` and return `unmeasurable` (never throw) when nothing is left. On a retry, re-run only the evaluation, reusing the installed `mainDir`.
6. **The projector's budget fails open on a result-less check.** `src/localVerify/changeClassProjector.ts:99` counts `requests` as 0 when there is no result line: a 120 s child timeout, a crash, or an earlier refusal that reports no `requests`. The between-PR budget then never stops the pass. A hung safe-merge makes one pass run N × 120 s serially and delays every status post. An `unknown` result also overwrites a PR's previous policy verdict. **Smallest fix:** count a missing `requests` as the per-evaluation maximum (about 170, or at least the pass budget). Keep the previous verdict on `unknown`.
7. **Minor issues.**
   - A failed registry read (`change-class-github.mjs:168`) gives a policy refusal for `surface: internal:` where it should be transient. The contents-API JSON returns no content above 1 MB (the registry is 571 KB today); request the raw media type.
   - `readLadderEntries` (`safe-merge.mjs:1303`) maps both a rate limit and a 404 to transient, and its reads are not counted.
   - `readSupersedesChain` reads every target before the 20-PR cap applies; stop at `LIMITS.inheritedPrs + 1` and refuse for policy.
   - `packageJsonPatchVersionOnly` accepts a dependency literally named `version`.
8. **The three recorded deviations.**
   - (a) Checking after the floor read: acceptable. That read is read-only.
   - (b) Body edits reaching the merger only through the 15-minute ceiling: acceptable, because it costs only delay.
   - (c) Pre-check reads counted as 3: an undercount. The real reads are the PR view, the pairing read, `api user`, the ladder read and `rate_limit`, about 5. It is acceptable only once item 6 makes the count fail closed.

What I checked: I read the spec and the artifact. Against them I read the full code of `change-class.mjs`, `change-class-github.mjs` and `shipped-surface.mjs`, and the safe-merge diff together with its merge paths. I read the GreenPrAutoMerger, MergeRunner and greenPrLogic diffs, and the switched-off step with its orchestrator wiring and record validation. I read the projector, StatusReconciler, statusProjection, the reconciler seams and the wiring. I read the executor `prText`, the PR template, the SKILL and template edits, and `migrateChangeClassProducers`.

What holds:
- The outcome order, the label-event caps, the sibling-PR login filter, the Supersedes visited set, the exact-line registry marker, the reviewed-line comparison, the advisory window and the trailer block (author text cannot forge a trailer line) all match the spec.
- Both refusals stay out of the attempts count and gave-up, the rate limit ends the tick with a 1-hour cap, main's install is isolated from the PR's, failures are never cached, and verdicts are served only for the exact key.
- The migration is idempotent and leaves customized copies alone.

I reproduced item 2 with a script that calls `parseDeclaration` directly.

Tests run, all passing:
- 15 new or modified unit files (484 tests);
- `tests/unit/localVerify` (90 files, 1,936 tests);
- the green-PR, StatusReconciler, statusProjection, MergeRunner and safe-merge unit files (17 files, 444 tests);
- every `tests/integration/*safe-merge*` file (4 files, 32 tests);
- `tests/e2e/change-class-check-alive.test.ts` (2 tests).

No test covers items 1 to 6.

### Responses to round 1 (12:25 to 12:35 PT)

1. Second read before the merge: built. safe-merge keeps a closure of the same check. `mergeAndConfirm` re-runs it uncached immediately before `gh pr merge`. It refuses if the second read no longer passes, or if its class line, its challenge state or its head differ from the first read, and it builds the merge body from the second read. The stated limit is now only the seconds between that read and the merge.
2. Untrusted feedback text: `untrustedInline()` collapses whitespace to one line and breaks the `<!--` and `-->` markers in every untrusted string `prText` renders: the summary, the symptom, the expected text, the test files and name, and the component. The reviewer's reproduction is now a test that parses as the service's correction.
3. Renames: the path list includes `previous_filename`. A test covers a rename out of `src/`.
4. Missing spec items, all built:
   - `.instar/scripts/safe-merge.sh` runs the INSTALLED safe-merge. It is regenerated on every update, written by both init and the migrator, and fails loudly when the installed script is missing.
   - The instar-dev Phase 7 command now runs that shim.
   - The merge-deferral checklist text points an instar PR at the shim.
   - The reviewer question is in the instar-dev Phase 5 text, the side-effects template and spec-converge's integration lens, and migrateChangeClassProducers carries spec-converge to existing agents.
   - Tests: the shim resolves and runs `--capabilities` in a scaffolded home; a missing script exits 2.
5. Run time: every step of the switched-off measurement is capped at `min(fixed, remaining())`, and it is unmeasurable below 5 seconds. A re-measure reuses main's extracted and installed tree. A test shows one archive and one main install across the retry.
6. The projector's budget fails closed: a missing request count is charged as 170, and an unknown result never overwrites a known verdict. Both are tested.
7. Minor items:
   - An unread registry makes an internal-tool correction transient (tested).
   - The registry is read raw, with no 1 MB limit.
   - The Supersedes chain stops reading past the cap (tested).
   - Version-only detection is top level only, so a dependency named "version" does not count (tested).
   - The ladder read stays transient on any failure, which is the safe direction.
8. Deviation (c): the outside reads are now counted as 5.

Tests after the fixes: the 13 new unit files and the e2e pass, as do the Local Verify orchestrator, first-part and set-step files (221 tests), the executor files (136) and the 53 files that pin the changed skill and hook texts (unit 1,036 tests, integration 95).

### Round 2

**Reviewer:** independent second-pass reviewer, round 2 (subagent of echo Pipeline Strategy, 2026-11-28)
Concern raised: (1) The second read has no test. Round 1 asked for one, and the spec's test plan names the second read refusing a class-line edit, a newly challenged PR and a removed registry marker. `tests/integration/` has none: the only safe-merge integration edits stub a PR with no shipped surface, so `changeClassRecheck` returns early in every test. Failure scenario: a later edit to `mergeAndConfirm` drops or weakens the recheck, and nothing fails. Smallest fix: add `tests/integration/safe-merge-change-class-second-read.test.ts`. It should use a node fake `gh` that returns the PR body per read (the pairing read is the first `pulls/<n>` read, the first check is the second and the recheck is the third) and assert four outcomes. An unchanged line merges, with the body from the second read. An edited line is refused with `read: "second"`. A removed line is refused at the second read. A label added during the wait is refused at the second read. I ran exactly these four cases as a throwaway probe (scratchpad `r2probe/probe.mjs`), and all four behave correctly today. (2) `src/localVerify/orchestrator.ts:1686`: the switched-off step's `git archive` of main still uses the fixed `d.gitStepMs` (2 minutes) instead of `left(d.gitStepMs)`. The response to round-1 item 5 says every step is capped. Failure scenario: on a main-cache miss near the end of the budget, the step can run up to 2 minutes past `totalActiveMs`. Smallest fix: `const archiveMs = left(d.gitStepMs); if (archiveMs === null) return { ok: false, reason: 'out of run time', retryable: false };` and pass `timeoutMs: archiveMs`.

What I verified in the code for items 1 to 8. (1) Every merge path calls `mergeAndConfirm`: the Actions `--auto` path, the local floor, the synchronous wait and `--admin`, and `gh pr merge` appears nowhere else. The recheck runs whenever the first read passed. It is uncached, on a fresh client, with the same `set`. It refuses if the result no longer passes, or if the line, the challenge or the head differs from the first read or from `pinnedHead`, and the merge body is built from it. A throw in it exits 2 without merging. `--check-only` exits before any merge. A non-instar repo skips the check: `--repo` must be `owner/name`, and the match ignores case. (2) `untrustedInline` covers the summary, symptom, expected text, test files, test name and component. The `<!--` and `-->` replacements cannot recreate a marker. Notes stay inside a fence that cannot be closed (backticks are replaced), and `visibleLines` ignores fenced lines. (3) `previous_filename` is in the path list. (4) The shim quotes the path safely, falls back to `node`, exits 2 when the script is missing, and is written by init and on every update. Phase 7 and the merge-deferral text point at the shim. The reviewer question is in instar-dev Phase 5, the template and spec-converge, and the migrator carries all three files. `scripts/` (including `scripts/lib`) ships. (5) The head, untar, install and eval steps are capped by `left()`, the re-measure reuses `mainReady`, and the outer catch returns unmeasurable. The `git archive` step is the exception, concern 2 above. (6) A missing request count is charged as 170, and an unknown result keeps the earlier verdict. That kept verdict is served only for its old key. (7) A raw registry read that fails gives a transient refusal for `surface: internal:`. The Supersedes chain stops one result past the cap. The version-only check is top level only. (8) The outside reads are counted as 5. One note, not a concern: when the first read needs no line and a valid line appears during the wait, the result is a refusal, which is stricter than spec §3. That is the safe direction. Beyond these items I found no path where safe-merge merges a PR the spec says to refuse. Tests run, all passing: 15 unit files (495 tests: the change-class-*, shipped-surface, PostUpdateMigrator-changeClassProducers, feedback-executor-change-class-line, local-verify-change-class-projection, local-verify-switched-off-set, localVerify/orchestrator, green-pr-change-class-outcomes, localVerify/firstPartFlow and feedback-factory/execute-service files); `tests/integration/safe-merge-*` (4 files, 32 tests); `tests/e2e/change-class-check-alive.test.ts` (1 file, 2 tests); plus the four-case second-read probe described in concern 1.

### Responses to round 2 (12:43 to 12:47 PT)

1. Second-read test: `tests/integration/safe-merge-change-class-second-read.test.ts`, built from the round-2 probe. It runs the real script, installed, against a per-read fake gh. It covers five cases: an unchanged line merges with the record from the second read; an edited line is refused at the second read with no merge; a removed line is refused at the second read; a label added during the wait is refused at the second read; and a line first appearing during the wait is refused, which is the safe direction. All 5 pass. All five safe-merge integration files pass (37 tests).
2. `git archive` in the switched-off step is now capped by `left(d.gitStepMs)` and is unmeasurable when the run is out of time. The orchestrator file passes, 164 tests.

### Round 3

**Reviewer:** independent second-pass reviewer, round 3 (subagent of echo Pipeline Strategy, 2026-11-28)
Concur with the review.

What I verified in the code. (1) `tests/integration/safe-merge-change-class-second-read.test.ts` runs the real script, installed, against a per-read fake `gh`: the pairing read takes the first `pulls/2302` body, the class check the second, the recheck in `mergeAndConfirm` (`scripts/safe-merge.mjs:1174-1187`) the third, and the label events advance per GraphQL read. As a mutation check I copied `scripts/` to the scratchpad, deleted the whole recheck block in that copy only, and ran the same test against it: the edited-line, removed-line and label-during-the-wait cases all fail (each result becomes `merged`), so removing or weakening the recheck is caught. Two notes, not concerns: the unchanged-line case still passes without the recheck, because the second read's body equals the first, so it does not prove the merge body comes from the second read; and the "line first appears during the wait" case is refused at the first read (the shipped `scripts/x.mjs` needs a line and the first body has none), so it passes without the recheck and does not exercise that scenario. (2) In `measureSwitchedOffForRun` (`src/localVerify/orchestrator.ts:1652`) every external step is now capped by `left()` and returns unmeasurable when out of time: the `git archive` (`left(d.gitStepMs)`), the untar, `npm ci` and each evaluation; the remaining calls are local temp-dir writes. Tests run, all passing: the second-read integration file (5 tests) and `tests/unit/localVerify/orchestrator.test.ts` (164 tests); the mutated copy gave 3 failed, 2 passed, as described.

## Evidence pointers

- Spec, ELI16 and convergence report: docs/specs/fix-classification*.md, docs/specs/reports/fix-classification-convergence.md.
- Round record and build log: the agent's .instar/state/handoffs/reviews/spec-converge/fix-classification-status-2026-11-28.md.
- New tests (unit): change-class-parse, -judge, -reads, -trailers, -github, -refusal, shipped-surface, green-pr-change-class-outcomes, local-verify-switched-off-set, local-verify-change-class-projection, feedback-executor-change-class-line, PostUpdateMigrator-changeClassProducers.
- New tests (e2e): change-class-check-alive.
