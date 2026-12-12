# Standards family review: Runtime End-to-End Proof says no recurring delivery canary runs (2026-12-12)

## Scope and authority

Six lines of `docs/STANDARDS-REGISTRY.md` in the Building family change, in two articles: the named subsection on silent delivery loss that was merged into *Verify the State, Not Its Symbol*, and *Runtime End-to-End Proof — the canary standard*. They said a signed delivery probe ran between every pair of machines every 30 minutes on the originating fleet and called the rule enforced. That was not true when it was checked on 28 and 29 November 2026 and is not true today.

The corrected wording was prepared on 28 to 30 November and the owner approved it on that pull request on 30 November. It never reached the test line and now conflicts with main. This change carries the same six lines onto main `21fa181907`, with four differences from the approved text, all in the one Rule line. Every changed word is listed here:

1. The sub-obligation countdown date is main's `2027-04-19`, not the `2026-12-21` in the approved text. Main moved that date on 12 December; carrying the old one would put the countdown back to 21 December.
2. "and it did not run on 2026-11-29, when another machine led" now reads "and it has not run since 2026-11-29 02:06 UTC (28 November Pacific), while another machine led". The state file gives the last run as 2026-11-29 02:06 UTC, so the approved words were wrong about that day in UTC.
3. "Its last recorded state there (2026-11-28 05:04 UTC): 35 failures, last error "DELIVERY DRIFT: 1 finding(s)", 0 alert delivery attempts." now reads "Its last recorded state there (that run): a failure, 35 failures in a row, last error "DELIVERY DRIFT: 1 finding(s)"; 0 alert delivery attempts as read on 2026-11-29." The earlier time is replaced by the time on file; the count of alert attempts is not in the state file today, so it is dated to the day it was read.
4. One sentence is added: "Rechecked 2026-12-12: it is scheduled on the Mac Mini and on none of the three other machines read (the schedule file is absent on each; a fourth was not read), and the state file is unchanged: no run in the 13 days since."

The other five lines are the approved lines without a changed character. Differences 2 and 3 were made after a second reader found that the approved sentences and the added sentence gave two different last-run times in one line; the times now agree with the file. The approval that lets this merge is the owner's approving review on the new pull request, on its exact final commit. Nothing here claims it has been given.

## What was rechecked on 12 December, and how

Read-only, named files only.

- The canary's schedule file is present on the Mac Mini (enabled, every 30 minutes) and absent on three of the other four machines. The fifth machine was not read.
- The Mini's state file for that job gives its last run as 2026-11-29 02:06 UTC: a failure, the same "DELIVERY DRIFT: 1 finding(s)" error, 35 failures in a row. Its next run was due 24 minutes later and has not happened; it has not run in the 13 days since. The approved text gave the last recorded state as 2026-11-28 05:04 UTC and said the job did not run on 2026-11-29; the count and the error are the same, but the time on file is later, so those two phrases are corrected to it.
- `src/core/RopeRecoveryProber.ts` line 209 on this main is still the condition that opens a probe episode only for a link already marked dead, and `src/commands/server.ts` still defaults the recovery probe to dry-run unless set otherwise.
- Not rechecked: "0 alert delivery attempts" (it is not in the state file), and the fleet's own setting for the recovery probe. Both remain stated as of 29 November in the text.

## Findings against the family

1. **The change removes a false enforcement claim and adds none.** The old lines called a structure live that does not run. The new lines say that on the originating fleet the rule holds for no outcome yet, keep the existing countdown (`STD-SUBCOUNTDOWN-runtime-probe-generalization`), and name the first outcome that will be covered. This is what *Verify the State, Not Its Symbol* asks of a status line: it must match the state, not a label of it.
2. **No collision with *Testing Integrity*,** into which the canary standard is merged: that article's duties are unchanged, and the corrected line says the missing canary makes the testing duty more urgent, not optional.
3. **The countdown is unchanged in tracker and unchanged from main in date.** The countdown check counts the same 4 article and 39 sub-obligation countdowns as on main.
4. **The Building reference floor is unchanged at 34 of 40;** no reference is added or removed.
5. **Stated, not fixed here:** whether the 35 failures were real delivery drift or a broken script was assigned to another project on 29 November and is not answered by this change.

No finding is left open that concerns the design of either article. Three findings were resolved by changing the text and are the three counted in the record: the countdown date that main had moved, the last-run time that the file contradicts, and the two last-run times in one line that the second reader found.

## Built-in constitution check

Run twice on the two edited articles before hand-over (2026-12-12, 11:56 PT), and twice again on the exact final text (12:20 PT; all four runs completed and judged all of the text). The first pair raised, both times, that the 12 December recheck sentence said "still scheduled only on the Mac Mini" although one machine was not read. That sentence is new in this change, so it was reworded to what was read: scheduled on the Mac Mini and on none of the three other machines read; a fourth was not read. The rewording touches no word the owner approved on the earlier pull request. What the four runs raised, with the answer:

- *One Constitution, Two Books Aligned* (both final runs, and one of the first pair): the change names no 2.0 counterpart. It changes no obligation; it corrects the enforcement record of two ratified 1.x articles, so there is nothing to carry into 2.0.
- *Attributed Statements Trace to Their Source* (both final runs): the two articles credit the operator's rulings by date and topic without his words. That is the ratified text of the articles, which this change does not touch.
- *Verify the State, Not Its Symbol* (both final runs, on different sentences): one machine was not read on 12 December, and the sentence now says so; and an existing sentence says the canary would have caught a past failure, which is ratified text this change does not touch.
- *Remove What Demands Attention. Do Not Supply More Attention.* (both runs of the first pair, neither of the final pair): the canary's schedule facts are stated in both articles. Each article must stand on its own for a reader who opens only it; not restructured in this change.

## Checks run on the final tree

Run by the reviewer on the uncommitted tree; no test suite or build was run: `generate-standards-hierarchy --check` clean (53 relations); `lint-registry-insertion-placement` clean (110 articles); `lint-registry-tree-parentage` clean; `lint-documented-only-countdown` clean (6 and 39, soonest 22 March 2027); `lint-standard-code-backreference` and `lint-no-direct-standards-registry-path` clean; `standards-coverage --json` reads 110 articles, no false claim, no dangling reference, and only the Building record needed re-recording.

## Limits of this review

The first reviewer did not write the five unchanged lines but did write the four differences in the Rule line and this report. A second reader who wrote none of it read the tree before the corrections in differences 2 and 3 and asked for them; the same kind of reader checks the corrected line before the change goes to the test line. The earlier pull request's trace files are not carried over, and its plain-language note now sits under `upgrades/eli16/`. The review reads the six lines against their family; it is not a new audit of all 47 Building articles.
