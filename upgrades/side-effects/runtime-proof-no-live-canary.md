# Side-Effects Review — Runtime End-to-End Proof states that no recurring delivery canary runs

**Version / slug:** `runtime-proof-no-live-canary`
**Date:** `2026-12-12`
**Author:** `echo`
**Second-pass reviewer:** `two independent readers that wrote none of it, see below`
**Change class:** `Change class: no-behaviour-change — six lines of two standards-registry articles, the review record bound to their text, and the release note, plain note and side-effects file; no code path, switch or setting changes`

Tier 1. Registry text and review records. No test, build or suite was run by the author.

## Summary of the change

Two Building articles in `docs/STANDARDS-REGISTRY.md` said a signed delivery probe ran between every pair of machines every 30 minutes on the originating fleet. A check on 28 and 29 November 2026 found it scheduled on one machine only, where it runs only while that machine leads; its last recorded state was 35 failures in a row. Six lines are corrected to say what is true: on that fleet no recurring end-to-end probe runs, so the rule holds for no outcome yet. The existing countdown stays, and the first outcome to be covered is named.

The wording was approved by the owner on 30 November on an earlier pull request that never reached the test line and now conflicts with main. This carries it onto current main. Five lines are unchanged from the approved text. The sixth, the Rule line, differs in four places, each listed word for word in the family review report: the countdown date is main's `2027-04-19` (the approved text carried `2026-12-21`, which main has since moved); two phrases that gave the last run as 28 November and said the job did not run on 29 November now give the time on file, 2026-11-29 02:06 UTC; and one sentence beginning "Rechecked 2026-12-12" gives what the same files say today. The owner reviews that line afresh.

**The 2.0 books (One Constitution, Two Books Aligned).** No matching change is needed there: the second book states the rule only and makes no claim that a probe is running.

## Decision-point inventory

- `docs/STANDARDS-REGISTRY.md` — modify — six lines in two articles. Nothing else in the registry.
- `docs/specs/reports/runtime-proof-no-live-canary-building-review-2026-12-12.md` and `docs/audits/runtime-proof-no-live-canary-building-2026-12-12.json` — add — the family review and its evidence record.
- `docs/standards-registry-area-audits.json` — modify — the Building entry points at the new record; its floor is unchanged at 34/40.

No runtime decision point is added or changed. No file under `src/` or `tests/` is touched.

## 1. Over-block

No block/allow surface is added or changed.

## 2. Under-block

The change admits a gap that already existed: nothing recurring proves on that fleet that a message arrives. Saying so removes no protection. The countdown that requires the gap to be closed or re-examined stays, dated 19 April 2027.

## 3. Level-of-abstraction fit

The false claim was in the registry and is corrected in the registry. Whether the 35 failures were real delivery drift or a broken script is a separate finding with its own owner and is not answered here.

## 4. Signal vs authority compliance

No block/allow surface. Nothing in this change holds blocking authority.

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is added. The judgment made is whether each corrected sentence is true of the machines and the source today; what was reread and what was not is listed in the review report.

## 5. Interactions

- The direction guard in `standards-coverage --check` refuses the changed articles until the owner's approving review on the pull request. That is expected.
- A push after the owner approves dismisses the approval, so the reviewed commit must be the final one.
- Two other registry changes are in preparation (two Substrate articles; one Interaction article). Neither touches Building, so neither disturbs this family record; this change touches no generated block and no test count.
- The earlier pull request for these lines is superseded by this one and is to be closed once this is open.

## 6. External surfaces

None at run time. The registry ships in the package as a copied asset, so agents that read it see the corrected text. `docs/STANDARDS-REGISTRY.md` is on the protected list in `.github/CODEOWNERS`, so this change needs the code owner's approving review before it can merge.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable. No dashboard file, approval page or form is touched.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen is touched.

- Screenshots: no visible change — the change corrects registry text and refreshes one review record, and nothing a person sees moves.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not applicable in substance: text shipped with the release, the same on every machine. The text describes one machine's schedule as of stated dates; it changes no schedule.

## 8. Rollback cost

Revert the commit. No stored state, no migration. A revert is itself a registry edit, needs the owner's approving review, and would restore a claim known to be false.

## Conclusion

Safe to land as a registry change once the owner approves the pull request. Open points, stated not hidden: the fifth machine's schedule was not reread; "0 alert delivery attempts" and the fleet's recovery-probe setting are stated as of 29 November and were not reread; the cause of the 35 failures is not settled here.

## Second-pass review (if required)

**Reviewer:** two independent readers who wrote none of this change. Concur.

The wording had independent reads in November on the earlier pull request; those covered the text of that day. A first independent reader read the whole staged change and concurred with one required fix: the Rule line gave two different last-run times. Two phrases of that line were corrected to the time in the machine's own state file. A second independent reader read the difference: only that one registry line changed, it now agrees with itself, all four differences from the approved text are listed word for word in the review report (undoing them gives the approved line exactly), the recorded hashes hold, and nothing private was added. It asked for this section to be filled, which is done here. Neither reader checked the owner's approval; the Rule line is new wording and needs the owner's approving review on the pull request.

## Evidence pointers

The registry checks were run on the final tree; their results are in the release note and the family review report.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable. This change corrects a statement in the registry and fixes no shipped code defect.
