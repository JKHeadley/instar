# A failed load of the search model is tried again

## What Changed

If the small model for the search by meaning cannot be loaded once, the next search tries again. If it keeps failing, the server tries at most once a minute, and only when the model is needed.

## What to Tell Your User

If the search by meaning once failed because the model could not be loaded, it now comes back without a restart. Until then you can search by words, as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the main branch exactly 3 of the 34 cases in the two test files fail: the next search does not load again, the loads of a lasting fault cannot be counted because there is only one, and the index never tries a second time. One of the three ends in the old error itself: the second call returns the first failure instead of loading again. The other two fail on their assertion. With the change all 34 pass. The cases count the loads. One failure, then a success at the next search. Three failures over single searches and batches: no fourth load before the minute is over, and one right after it. Two searches at the same time share one attempt and get the same error, also when the provider is closed meanwhile. The index of conversations tries again only when its own growing wait is over.
