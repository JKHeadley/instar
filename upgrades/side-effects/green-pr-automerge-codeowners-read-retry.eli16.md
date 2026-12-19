# One Failed GitHub Read No Longer Holds Up a Passing Change

**Change class:** correction — corrects: observed: on 18 Dec 2026 #4759 passed on current main at 21:31:54 PT and its hand-off answered code-owners-unverifiable at 21:32:07 because a single GitHub read of CODEOWNERS or the PR file list failed once, so the PR waited a watcher pass and the M5 run in flight was spent on a base about to move — surface: merge watcher code-owner check (greenPrAutomergeWiring codeOwnedPaths)

## What this is

Before a passing change is merged, the merge watcher asks GitHub two questions. Which files have a named owner who must approve them? Which files does this change touch? If either question goes unanswered, the watcher cannot tell, so it waits.

## What changes

When one of those two questions fails, the watcher now asks it once more before it gives up. If the second try also fails, it waits exactly as before. A plain "there is no owners file" answer is accepted at once and never asked again.

## Why it matters

On 18 December one unanswered question held a passing change for a whole watcher pass. Meanwhile the one test line spent a full run of about 17 minutes on a base that was about to change. A single retry would have saved that run.

## How to undo it

Revert the change. Nothing is stored, so nothing else needs undoing.

## Seen before

- **Searched:** Earlier reviews of the code-owner check and of retried GitHub reads.
- **Found:** 2026-11-06 (safe-merge-ruleset-code-owner-approval).
- **Differs:** That review fixed how the owner's approval is read. This one retries a read that failed.

## What to decide

No action is needed from the owner.
