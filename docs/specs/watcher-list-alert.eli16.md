# Why a single broken pull request can pause automatic selection

The watcher checks the whole list before choosing a pull request to merge. If one row is missing its labels, for example, the watcher cannot tell if someone put that change on hold. It skips the pass.

The first failed read now goes to the existing Attention hub. It identifies the page and pull request when available. The watcher updates the same item if the location changes and clears it when the entire list is readable again. Reading a single change during a direct handoff cannot clear the alert.

## Related work

The complete listing and the three-request limit came from the watcher paging change in #4665. These rules stay in place.

## What happens if the alert cannot be delivered

The watcher records the delivery problem in its local log. It can try to report the problem again during its next regular check. A delivery error never gives it permission to act on an incomplete list. A slow notification cannot delay a later successful check.

## What appears in Attention

The alert names the repository and describes the kind of failure. If GitHub could not be reached at all, the watcher has no pull request number to show. It leaves the detailed command output on the machine that ran the check.
