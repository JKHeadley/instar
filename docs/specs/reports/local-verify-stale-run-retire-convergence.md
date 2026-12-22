# Convergence Report — A run survives a landing in other files (December 21 section)

This report covers the section of December 21. The first version of the specification, of December 12, was reviewed by One Decision Card without a report file; its release exception of December 15 landed with pull request 4737.

## ⚠ Cross-model review: NOT RUN

No model of another family read this text. One reviewer who did not write it, the session that scales the test line, reviewed the code and the text. The full set of parallel reviewers was not used either: the standing rule for the test line is one review by a non-author.

## ELI10 Overview

A finished test run used to be thrown away whenever another change went live during it. Now it counts if the two changes touched none of the same files and nothing that all tests depend on. Such a pairing was never tested as a pair, so only one may be live at a time until a complete test has passed over it.

## Original vs Converged

The first draft cleared the open pairing too easily: a newer main was enough, even one that did not hold the change. It is now cleared only by the newest complete pass on a main that holds that change's own landing commit. The first draft also counted a renamed file under its new name only, and forgot an open pairing when the saved file was damaged. Both now fall back to the old, strict rule.

One group of files left the shared list: the test line's own source, because the installed copy carries out a run. Workflows were to leave it too; the reviewer refused that.

## Iteration Summary

| Round | Reviewed | Design findings | Result |
|---|---|---|---|
| 1 | First draft of the code | 5 | Hold |
| 2 | Second draft | 1 | One fix asked for |
| 3 | Third draft | 0 | Pass |
| 4 | Shorter list of shared files | 1 | Hold on the workflows only |
| 5 | Joined version, workflows shared | 0 | Pass |
| 6 | This specification's text with its related work | 0 | Pass, 2026-12-22T07:29:06Z |

Standards-Conformance Gate, on the change's side-effects record, not on the specification's text: the first run is unavailable (the model call failed or timed out). The second ran (8 flags). The approval of the text was given before that second run. The flags and what was done:

| Flag | Answer |
|---|---|
| Verify the State, Not Its Symbol; Zero-Failure: an untested pairing may stand on main | Accepted risk, stated in the text and named in the approval. Bounded to one. |
| Judgment Within Floors: why exactly one | The count behind it is in the text. It is raised only on a larger count. |
| Judgment Within Floors: the limit of 12 commits | An existing limit, not changed here. |
| Multi-machine: a new lease holder does not know an open survivor | True. Now stated as a limit in the record. |
| No Manual Work: a damaged file or a closed change leaves the rule off | True. The safe side; listed under Left behind. |
| Simplest route and team posture not stated | Both statements added to the record. |

The record was not run again after these additions.

## Proportion

Tier 2. One new file of under 50 lines, and three existing places that ask it. Rounds 1 to 5 were on code, all in one evening.

## Left behind

- A change that was let through and then closed without landing keeps the rule switched off. This is the safe side, and the log names the reason.
- After a move of the lease to another machine, one more pairing could be let through before a complete pass has run.
- A damaged saved file keeps the rule off until someone repairs it.
- Tests that build a workflow's path indirectly were searched for by text only. Workflows stay shared, so nothing rests on it.
- Two changes in separate files can still break each other, and the next full run can miss it. The bound of one limits how many such pairings are live.

## Full Findings Catalog

### Round 1
- **Design.** The saved entry held the main before the landing, so an unrelated newer main could clear it. Resolved: cleared only with the actual landing commit, as GitHub records it.
- **Design.** A move by releases alone passed through the new rule. Resolved: at least one ordinary landing is required; releases alone stay with their own proof.
- **Design.** Renames and partial lists were not caught. Resolved: a new reader gives both names and refuses a list with one malformed entry.
- **Design.** An unreadable saved file read as empty. Resolved: no survivor is let through.
- **Design.** Two hand-offs at the same time could both be saved. Resolved: the saved value is compared again before the write.

### Round 2
- **Design.** An entry without a status, or with an unknown one, could hide an old name. Resolved: the whole list is refused.
- **Precision.** The text said that the next run finds a fault. Resolved: it tests the pairing but can miss a fault.

### Round 4
- **Design.** One test reads two workflows together as a single command list, so two landings in separate workflows can break it. Resolved: everything under `.github` stays shared.

## Convergence verdict

Converged at round 6 by one non-author reviewer. The last round found nothing that changes what is built. Approval of the text is recorded in the specification's header.
