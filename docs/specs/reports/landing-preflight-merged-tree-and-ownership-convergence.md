# Convergence Report — The landing report judges main-only rules on the trial merge and says who can land the PR

## Review model

One review round with one non-author reviewer, under Justin's standing rule (one review round, one non-author; only a named real harm holds work). The reviewer was Scaling the Test Line, named by Operations (990924a3). No cross-model pass was run; this report does not claim one.

## ELI10 Overview

Sometimes a change passes all its own checks, then fails the big test run, because main gained a rule after the change's branch was made. The landing report already builds the same merged version the big run tests. Now it also checks two of those rules on it, the fixed-wait limit for tests and the certified-code fingerprint, so the failure shows up before a 40-plus-minute run is booked. It also says, as advice only, who can land the change once it passes, so nobody books a run expecting an automatic landing that will not come.

## Original vs Converged

The spec was written after the code, to describe combined-r4 exactly; the design changed during code review, not spec review:

- The ownership row first inferred the owner's commits from history. Review removed that: the row reads no commit history, and Operations checks commits itself under its standing rule.
- The automatic-merge read first trusted any truthy value. Review required a plain object with a named enabler or time, read for this PR number at the tested head; anything else is unknown.
- The fixed-wait check first counted the ratchet test's own sample waits, and could not handle a baseline without its test, tab characters in paths, or links. Review fixed each case and added tests.
- The change was first classed as a correction of #3536. Review found #3536 is the failure it guards against, not a change it corrects; the class is now capability with the ladder not applicable.

## Iteration Summary

| Iteration | Reviewer | Findings | Outcome |
| --- | --- | ---: | --- |
| Code r0-r4 (merged-tree, ownership, combined) | Scaling | holds on each item above | CONCUR on r1 (f9dc16fc), r4 ownership (df040b2d), combined-r4 (82422577) |
| Screen derivation | Scaling | 0 | CONCUR 3ab43f1a; final tree 83/83, type check clean |
| Spec r0, r1, r2 | Scaling | factual wording only: 5 items in r0 (37258c36), 2 stale sentences in r1 (c2c44d8d), none in r2 | CONCUR 5085716a |

## Proportion

Tier 2 by the classifier (size 2, risk floor 2, Operations 990924a3). Six repository scripts and three tests; no deployed behaviour.

## Left behind

- The report judges the base it reads at that moment; a later main move can still fail the full run.
- Only two main-only rules are judged. Others found later can be added to the same merged-tree reader.
- No full landing-path run has used the new rows yet; they were run read-only against real PRs (#3536 old head refused on fixed waits; #3861 and #4310 refused on Stage-B; #4733, #4750 and #4481 passed).
