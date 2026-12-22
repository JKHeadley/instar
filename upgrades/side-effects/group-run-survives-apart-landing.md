# Side-Effects Review — A run survives a landing in other files

**Version / slug:** `group-run-survives-apart-landing`

**Change class:** correction — corrects: observed: between 2026-12-19 and 2026-12-21 all 16 test runs on the second machine that met a landing on main were lost, 127 minutes of the test line, although 15 of them shared no file with the landing — surface: a run is kept, and its complete pass may land, when the landing shares no file and no shared ground with it, one such combination at a time

## Three questions

1. **Harm removed, and how often:** 16 of 16 runs on the second machine that met a landing were lost from 19 to 21 December, 127 minutes; 15 shared no file with the landing. By the record this rule keeps 6 of the 14 apart runs that were stopped while running (44.8 of 90.3 minutes) and one of the two passes refused at the end. With the verifier's own source on the shared list it would keep 4 (37.5 minutes).
2. **Smallest change:** one function that compares two file lists, asked in the three places that already let a release commit through, and one saved field for the bound of one.
3. **Left out on purpose:** a test run of the combined contents, a setting, any change to the harness list itself, any shorter treatment of scripts, workflows and test support files, and a bound above one.

## What changes

`landingLeavesRunAlone` (new file `src/localVerify/landingApart.ts`) answers for one landing. `LocalVerifyService` walks from the new main back to the tested base with it, during a run on either machine and at the merge hand-off. `serviceSeams.ts` gains one reader for the paths changed between two commits. `peerTrust.ts` gains the optional field `openSurvivors`.

`shortRun.ts` names the new test `landingApart.test.ts` on its list of tests that read repository folders, because it does; the first full run failed on that missing line.

## The verifier's own source is not shared ground
The child program, the lane rules and the extra reporter of a run come from the installed copy. The five vitest configurations and the setup files load nothing from `src/localVerify`; a new unit test fails if one of them ever does directly. Tests in the checkout load it as ordinary source. A landing there can break a test that the other change added or changed, as with any two changes in separate files; the bound of one covers it.

## Decision points
- **Apart:** no common file, no shared ground on either side, both lists complete. A renamed file counts under both names; one malformed entry, or one without a known status, refuses the whole list. Everything else stops the run as before.
- **Order at the hand-off:** the release proof and the stacked proof are asked first; both are exact. A move by releases alone never reaches this rule.
- **Bound:** one open survivor, saved before the hand-off. Cleared only when the newest complete pass, not a short and not a borrowed one, ran on a main that holds the survivor's landing commit. A second hand-off that saved a survivor meanwhile is noticed before the write.
- **How far a wrong survivor can travel:** the next full run tests the combination, because its main holds it, but it can miss a fault. Release commits and short-run changes (tests and documents) can land before that.
- **Unreadable trust file:** no survivor is let through, until the file is repaired by hand. All else in it reads as empty, as before.
- **A survivor closed without landing:** stays open in the file, so the rule stays off; every refusal in the log names its reason.

## Self-action
unbounded-self-action: the walk stops after the existing maximum of 12 commits; no timer and no loop is added.

## Signal vs authority
The merge hand-off accepts one more case. It is a fixed rule over file lists with a complete pass in hand. Main's health, holds, code owners and the merge gate decide as before.

## Multi-machine posture
machine-local BY DESIGN: only the machine that holds the lease hands changes over. The field stays when the holding is broken, because main does not change with it. Limit: when another machine takes the lease, it does not know an open survivor. It could let one more through before a complete pass has run, so for that time two pairings could be on main.

## Simplest robust route
simplestRobustRoute: this is it. Without the saved survivor nothing would hold the bound over a restart. Asking whether main itself is proven green, with nothing saved, was counted and would have allowed only about 3 of 50 cases.

## Team posture
No person's content is stored or shown. The saved field holds pull request numbers; who may see or act on the test line does not change.

## Rollback cost
Revert the commit. An older version ignores the extra field.

## Seen before

- **Searched:** pull requests of any state for kept runs after a moved main, and the specifications of the test line
- **Found:** the release exception in the specification of 12 December, which this extends; no earlier version of this rule
- **Differs:** the release exception proves the contents; this rule accepts one untested combination at a time

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
