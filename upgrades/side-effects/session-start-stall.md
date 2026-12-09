# Side effects: session-start stall fixes (stall car 1)

Text supplied by Machine Stewardship (message 39dead60); committed at Tier 1 on the Chief's decision 9722d585.

## Summary
Four targeted runtime changes reduce event-loop stalls; existing results and formats stay the same.

## Over-block
Patch 17 can defer a digest from cross-session queries if a writer preserves an old directory mtime outside the save path; ordinary saves explicitly invalidate the index.

## Under-block
The first index build after a restart can still scan the active folders once; patch 08 snapshots can be up to two seconds old.

## Fit
The fixes belong in the existing memory index, worktree check, process sampler and document audience resolver.

## Signal and authority
Adds no new blocking authority; the link-index failure path remains conservative (keep checkout).

## Data and state
The digest index is a rebuildable cache; this car does not delete records.

## Rollback
Revert this commit; the existing code path returns and the digest cache can be discarded.

## Second-pass review
One non-author harm review by Machine Stewardship (91abd352): concur, no real harm found. Follow-ups: the cache timing and first-rebuild limits above.
