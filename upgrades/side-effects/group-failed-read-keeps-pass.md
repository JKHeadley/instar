# Side-Effects Review — A failed read keeps the finished pass

**Version / slug:** `group-failed-read-keeps-pass`

**Change class:** correction — corrects: observed: on 21 and 22 December 2026 three finished test runs were declared out of date because GitHub could not be read at the moment of the merge hand-off; two of them reached main 10 and 19 minutes late — surface: what cannot be read at the merge hand-off keeps the finished run for the existing read retry, and the log says it was unreadable

## Three questions

1. **Harm removed, and how often:** three finished passes were declared out of date by a failed read on 21 and 22 December (#4917, #4958, #4947), two of them within 35 minutes. #4917 reached main 10 minutes late and #4958 19 minutes late.
2. **Smallest change:** "could not be read" becomes its own answer in two existing functions, and that answer takes the existing road for an unreadable main. No new timer, setting, file or state. No setting does this today.
3. **Left out on purpose:** the same distinction while a run is still going (no case), the question whether an earlier survivor has been tested (its reader does not tell a failed read from "not merged"; no case), and a new retry reason of its own.

## What changes

`landingsLeaveRunAlone` and `survivesLandings` answer null when a commit or a file list could not be read; the log line then says `unreadable` instead of `not-apart`. `prepareMainBaseHandoff` answers `unreadableMain: 'landing-read'` for that, and when the last answer of the release check was one that may still change (the release or the pull request was not readable or not ready). The caller is unchanged: it keeps the pass, releases the queue and arms the existing read retry.

`changedPaths` answers an empty list, not null, for a list as long as GitHub cuts it. Reading it again changes nothing, and an empty list is never apart.

## 1. Over-block

A release that is truly not one of ours looks the same as one whose contents could not be read. Such a pass is now offered up to three more times within ten minutes and then left to the regular round, instead of being tested again at once. Not seen in the record: all seven changes refused in this way since 20 December had an ordinary certified release above their base, and all of them reached main.

## 2. Under-block

Nothing new may land. Every retry asks all questions again from a fresh read of main.

## 3. Level-of-abstraction fit

The decision stays in the one function that decides about a moved main.

## 4. Signal vs authority compliance

The merge gate, holds and the health of main decide as before.

## 4b. Judgment-point check

A fixed rule: a failed read proves nothing about main. It is rule 2 of the existing read-retry specification, now followed for the other reads of the same step.

## 5. Interactions

The three attempts per tested version are shared with the other read failures. The log event keeps its name `merge-handoff-main-base-unreadable`, with the new stage `landing-read`. During a run, null is treated as false was: the run stops as before.

## 6. External surfaces

None. Two words are new in the log of the test line.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

Finished work goes live sooner on a bad line.

## Self-action
unbounded-self-action: no new loop or timer; the existing retry is bounded at three attempts and ten minutes.

## Simplest robust route
simplestRobustRoute: this is it. A longer wait inside the hand-off would hold the queue meanwhile.

## 7. Multi-machine posture
machine-local BY DESIGN: only the machine that holds the lease hands changes over.

## Team posture
No person's content is stored or shown, and who may act on the test line does not change.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the read-retry specification, the survive rule, and pull requests about failed reads at the hand-off
- **Found:** the retry for an unreadable main (13 December) and the repeated release check (20 December)
- **Differs:** both leave a pass that still meets a failed read to be tested again; this keeps it

## Second-pass review

**Reviewer:** Operations (non-author). Asked for on 2026-12-22; the answer is recorded in the pull request's description.
