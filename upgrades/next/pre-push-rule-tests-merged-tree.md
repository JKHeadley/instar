<!-- bump: patch -->

## What Changed

The check that runs the repository's rule tests before each push now tests the change the way the full test run will: combined with the newest main, using main's list of rule tests as well as the branch's own. A branch that no longer combines cleanly with main is stopped before the push, with "rebase first". If the check cannot reach an answer (no usable list, or the test runner stopped without a result), the push now stops and says why, instead of going ahead. `INSTAR_PRE_PUSH_RULES_SKIP=1` still skips this step on purpose.

## What to Tell Your User

Nothing to do. Changes that would fail the shared test line for a rule reason are now caught on the author's machine in seconds, instead of about 20 minutes into a full test run.

## Summary of New Capabilities

- Pre-push rule tests run on the change merged with the newest main, with main's rule list, and refuse a branch that no longer merges.
- The pre-push rule check no longer lets a push through when it could not reach a result.

## Evidence

From 3 to 5 December 2026, 25 full test runs failed a listed rule even though this check existed. In 20 the branch predated the rule's place on the list; in 4 of the other 5 the branch was 1 to 88 commits behind main; and the check let every push without a result go through. A new test drives the real runner in a throwaway repository: a branch cut before a rule's enrollment runs it on the merged tree, a failure is named, a run with no result and a missing list are both refused, a conflicting branch is refused before anything runs, and the skip switch still works.
