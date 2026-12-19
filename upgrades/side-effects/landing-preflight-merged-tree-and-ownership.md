# Side-Effects Review — the landing report checks two main-only rules on the trial merge and says who can land the PR

**Version / slug:** `landing-preflight-merged-tree-and-ownership`
**Date:** `2026-12-18`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Scaling the Test Line (non-author)`

**Change class:** capability — ladder: not applicable: repository-only preflight checks run on demand and add no deployed service behavior

## Summary of the change

A PR whose branch was cut before main gained a rule passes its own checks and then fails the full run, which tests the branch merged onto current main. #3536 did exactly that: its head added a 50 ms fixed wait, main's fixed-wait ratchet postdates its fork, and only the full run refused it. Stage-B certified code drift (#3861, #4310) is the same shape.

`scripts/landing-preflight.mjs` now judges two rules on the trial merge it already makes (`git merge-tree --write-tree`), before a full run is booked:

- `stage-b-certified`: if the merged tree changes code that the certified manifest covers without a matching record, the row refuses and names the files.
- `fixed-wait-ratchet`: if a merged test file holds more fixed waits than the baseline allows, the row refuses and names each file and count.

Only a proven mismatch refuses. A read that fails after a merged tree exists (a missing object, a link or submodule where a file is expected, a baseline without its test) is COULD NOT RUN with the reason. When no trial merge can be made in this copy, the row warns that the rule was not judged. A conflict asks for resolution first.

The counting and fingerprint code moved out of the ratchet test and the certification script into `scripts/lib/fixed-wait-count.mjs` and `scripts/lib/stage-b-closure.mjs`. Both now import it, so the report and the full run count the same way. `scripts/lib/merged-tree-checks.mjs` reads the merged tree through git (`ls-tree`, `cat-file --batch`) and never writes the working copy.

A third row, `landing-ownership`, is advice only. It names who can land the PR once its full run is green:
- the auto-merger, for a same-repository PR by the signed-in account;
- GitHub's automatic merge, when that setting is read for this PR number at the tested head;
- otherwise the repository owner. For the owner's own same-repository PR, the row says Operations may land it only after checking the commits itself.

The row reads no commit history, grants nothing, and is only ever OK, WARNING or NOT APPLICABLE. #4481 waited after a green run because nobody could see beforehand that the hand-off would not land it.

## Decision-point inventory

Two new refusals in an advisory pre-booking report: `stage-b-certified` and `fixed-wait-ratchet`. Both repeat a decision the full run already makes, earlier. The ownership row decides nothing.

## 1. Over-block

The two rules refuse only what the full run would refuse on the same merged tree. A read failure is COULD NOT RUN, never a refusal. The report is a pre-booking aid; nothing in the landing path requires it.

## 2. Under-block

The report judges the merge with the base it reads at that moment; if main moves before the full run, the run can still find a new failure. Only these two rules are judged here.

## 3. Level-of-abstraction fit

Each rule is judged by the same code the full run uses, now shared through `scripts/lib`.

## 4. Signal vs authority compliance

The report remains a signal for the person booking the test machine. The verifier still decides. The ownership row grants no authority to anyone.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

The ratchet test and the certification script import the moved code unchanged in behaviour: the certification script keeps its exported `relativeImportClosure` and `certifiedFingerprint` and its pinned source lines. Two extra GitHub reads per PR run: the signed-in login (`gh api user`) and one optional automatic-merge field. A failed login read makes the ownership row unknown. A failed, malformed or mismatched automatic-merge read leaves only automatic merge unknown; the route can still be known from the author, repository and login (for example the auto-merger for a same-repository PR by the signed-in account). Neither read changes any other row.

## 6. External surfaces

The landing report's printed rows only. No server route, config key or migration.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface; the report is read by agents booking test machines.

## 7. Multi-machine posture (Cross-Machine Coherence)

A repository script, run where the checkout is. Nothing is stored.

## 8. Rollback cost

Revert the commit. The ratchet test and certification script return to their inline code.

## Migration parity

None needed: repository scripts and tests only.

## Unverified, stated plainly

The live reads were checked read-only on real PRs: #4481 operator-or-operations, #4733 github-automatic, #4750 auto-merger. The merged-tree rows were run read-only on 35bcb73b and 339ebaaf against open PRs. #3536 (old head) refused on the fixed-wait rule. #3861 and #4310 refused on Stage-B. #4733, #4750 and #4481 passed. No full run of the landing path was made with the new rows.

## Seen before

- **Searched:** the landing-preflight and squash-audit records and the ratchet and Stage-B records.
- **Found:** 2026-12-13 (group commit d76369d0), the squash-audit preflight warned about audit inputs on the merged result; it judged no rule.
- **Differs:** this judges the two rules that failed full runs late, and names the landing route.

## Second-pass review

**Reviewer:** Scaling the Test Line (non-author), 18 Dec 2026. The merged-tree part was concurred after one hold (test tripping its own ratchet, a lone ratchet test, tab paths, links). The ownership part was concurred after holds (commit inference removed; a text PR number; an array taken as a request), with Operations adopting the no-commit design. The combination was concurred on the integration delta, then on a spec wording fix and the restored executable mode.
