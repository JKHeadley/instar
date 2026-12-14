# A failed GitHub read no longer looks like a missing pull request (ELI16)

## What this is about

When a change passes its tests, the merge watcher hands it to GitHub to merge. Just before it does, it reads the pull request again to check it is still open and still the same. If that read says the pull request no longer exists, the watcher skips it for good. There is nothing left to merge.

## What went wrong

The read treated any failure as "the pull request no longer exists": a dropped network connection, a rate limit, a sign-in problem, or a reply it could not parse. On 11 Dec one change that had passed was skipped this way, while the pull request was still there. It sat unmerged until someone noticed. This is rare: once in 172 hand-offs on record. But each time, a finished change stops moving with no alarm.

## What changes

1. Only GitHub's own answer for a missing pull request, "Could not resolve to a PullRequest with the number of N.", counts as missing.
2. Any other failure counts as a failed read. The watcher already knows what to do with a failed read on this path: it names it, and it is in tonight's one-retry list, so the change is tried again instead of being dropped.
3. A reply that cannot be parsed is a failed read too.

## What does not change

Nothing is ever merged on a failed read. The other places that use this read already handle a failure the same way they handled "missing", so they behave as before.

## If it is wrong

Reverting this one change restores the old behaviour exactly. There is no stored data, setting or migration to undo.
