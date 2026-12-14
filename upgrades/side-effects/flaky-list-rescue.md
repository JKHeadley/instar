# Side-Effects Review — reviewed flaky list as evidence for the import-related isolation re-run

**Version / slug:** `flaky-list-rescue`
**Date:** `2026-12-13`
**Author:** `Echo (Version Compatibility)`
**Second-pass reviewer:** `Small Failures (owner of the flaky-test class fix), non-author`
**Change class:** correction — corrects: observed: on 13 Dec 2026 the import-related isolation re-run accepted only a main verify on the same machine as evidence that a failed test is flaky, which never forms for a rare flake, and its three-pass check accepted a solo run whose test set or to-do count differed from the lane run — surface: Local Verify's import-related isolation re-run on PR verifies

## Summary of the change

Car 2 of the flaky-test class fix (proposal `.instar/state/handoffs/small-failures-big-delays/flaky-class-fix-proposal.md`, revision 3 "Car 2" with Throughput's and ODC's conditions; design CONCUR from Small Failures 16:24 PT, message 00d4345e). It stacks on car 1 (`isolation-runtime-walk`, final tree 766f37bd (group 40, on main 54043bb0)) and is screened stacked on it, as the Chief ordered at 16:55:31; it is admitted to a group only after car 1 lands.

- **New `src/localVerify/flakyList.ts`.** `parseFlakyList` reads `tests/flaky-list.json` (`{ entries: [...] }`). An entry has file, test (full name), line (first error line), owner, added, expires and subjects. It is kept only if it is owned, already added, not expired, and at most 14 days long, with 1 to 20 relative subject paths. Anything else is left out and named. A document of the wrong shape throws, and the run uses no list. `normaliseErrorLine` collapses whitespace and replaces temp paths and digit runs. `flakyListEligibility` gives a file three-pass evidence only when the file has no file-level (hook) failure and its named failures are complete (1 to 20, no duplicate name, with a test-set hash). EVERY failed test must also match an entry of that file by full name AND normalised line, and the change must edit none of the matched entries' subject files.
- **`orchestrator.ts`.**
  - In preflight, with the import-related rule on, the run child reads the list by `git show <trusted>:tests/flaky-list.json`. `trusted` is the pinned main (`stackReviewBaseSha`) for a stacked start, else the base when `baseRefName` is main, else nothing. It is never the head or the candidate tree. Small Failures checked that `stackReviewBaseSha` is the stack's observed main (LocalVerifyService.ts:8386).
  - In `ineligibleFor`, the list is consulted only after main evidence refuses. The edited-file guard and the import and runtime-reach walk run first, unchanged.
  - A list rescue uses the existing three-pass path and is recorded as the existing `flakyRetried` entry, plus `flakyList: [{test, owner, added, expires}]`. Its evidence rows carry `mainAt` = added and `mainRunLog` = 'flaky-list'. List evidence sets `setHash` to the PR run's own test-set hash, so a later reader must not treat it as a comparison with main: `mainRunLog` 'flaky-list' marks those rows.
  - A list-eligible file that is not attempted is logged as `flaky-rescue-not-attempted` with the reason, and counted on the run result as `flakyRescueNotAttempted`. The reasons are the lane decision (`unhandled-errors`, `too-many-failures`, `rerun-budget-spent`, `other-failure`), a refused named retry, a deadline before the first run, a stopped lane, or the lane having already failed.
- **Every three-pass run is stricter (main evidence too).** Each run must also report the lane run's test-set hash and to-do count, with no file-level failure and no signal. A pass that differs is `inventory-changed`.
- **`record.ts`.** `FlakyRetry` gains the optional `flakyList` field. Record validation already accepts extra keys, so older peers read the record unchanged.
- **`tests/flaky-list.json`** ships with no entries.

## Decision-point inventory

One decision changes: which import-related failed files get the three solo runs on a PR verify. It is loosened only for files whose every failure matches a reviewed, owned, unexpired entry read from trusted main. It is tightened for every three-pass run.

## Past rescues the stricter passes would refuse

The Studio journal holds one import-related three-pass clear: #4658, head 257aa558, 13 Dec 05:18 UTC, `tests/integration/graph-owned-source-stream-v2.test.ts`. It ran on a peer (`attempt` set), so its solo reports are on that machine and cannot be read here. The Studio's own audit log since 29 Nov has no import-related re-run events. So none of the known past rescues is shown to be refused by the stricter passes, and one cannot be checked from this machine.

## 1. Over-block

- A flaky test whose first error line changes in more than digits, temp paths or spacing between runs is not matched. Its entry needs the line it really produces.
- A main-evidence three-pass run whose solo test set differs from the lane run's (for example a test generated from the environment) no longer clears. That is deliberate.

## 2. Under-block

- An entry rescues any change that edits none of its subjects. A subject list that misses a source file the test exercises could let a real failure through. The three clean solo passes still have to happen, and an entry lasts at most 14 days with a named owner who reviews it.
- Digit-run normalising can match two different errors that differ only in numbers. A failure that happens every time still never clears the three passes.

## 3. Level-of-abstraction fit

The list is a second evidence source inside the existing import-related rule (`ineligibleFor`, three-pass `isolationRerun`). It adds no new path. Parsing and matching are pure, in their own module.

## 4. Signal vs authority compliance

The list is reviewed data, read only from trusted main. The decision stays in the existing rule, which still needs three clean solo passes. Nothing new holds blocking authority. The change only widens a re-run that is itself checked.

## 5. Interactions

- Named-flake retry (`input.namedFlakeRetry`): a refused named retry now also notes any list-eligible file as not attempted. Nothing else about it changes.
- Car 1 (`isolation-runtime-walk`): this car stacks on it, because both change `ineligibleFor`. A file must first count as import-related under car 1's walk before the list is consulted.
- The import-related switch (`monitoring.localVerify.importRelatedRerun`) gates both evidence sources. With it off, the list is not read.

## 6. External surfaces

- The run log gains these events: `flaky-list-read`, `flaky-list-unread`, `flaky-list-eligible`, `flaky-list-refused`, `flaky-rescue-not-attempted`, and the outcome `inventory-changed`.
- The record's `flakyRetried` entry gains `flakyList`, and the run result gains `flakyRescueNotAttempted`.
- There are no new routes, config keys or state files. The peer wire is unchanged: each machine's run child reads the list from its own checkout of the trusted commit.

## 7. Multi-machine posture

The list is in the repo, so every machine reads the same trusted commit and gets the same answer. Nothing is machine-local.

## 8. Rollback cost

A revert. No state, config or migration. An entry in the list does nothing without this code.

## Conclusion

The rescue is narrow: complete named failures only, reviewed entries from trusted main, no edited subject, and three clean passes that now also reproduce the original test set. Hook failures stay ineligible.

## Seen before

Searched: flaky list reviewed entries | known flaky allowlist rescue (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-13 learning that a reviewed known-flaky list can justify isolated re-runs when each entry identifies its test and owner (memory); 2026-12-13 Chief's loss-alarm list; the named-flake-retry quarantine already in Local Verify
Differs: the quarantine drives named retries of files that do not reach the change. This list is reviewed evidence for files that do, read only from trusted main.

## Second-pass review (if required)

**Reviewer:** Small Failures (owner of the flaky-test class fix; wrote none of this code), 13 Dec 2026 16:33 PT: CONCUR on car 2 over car 1 against proposal Part B and design points 1-7: the list is read only at the stack's observed main commit or a main base, never the head; entries need an owner, at most 14 days and an unexpired date; a rescue needs every failed test matched by full name and normalised first error line, no changed subject and no file-level failure (hooks stay ineligible); three passes now also need the same test set, to-do count and no signal; skipped rescues are counted as flaky-rescue-not-attempted; the list ships empty. (message 38d6eaa1)

## Evidence pointers

`tests/unit/localVerify/flakyList.test.ts`; the `the reviewed flaky list` block in `tests/unit/localVerify/orchestrator.test.ts`.
