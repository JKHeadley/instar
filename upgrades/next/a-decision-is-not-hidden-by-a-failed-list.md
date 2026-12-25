# The Documents page shows a waiting decision even when the list fails

## What Changed

The Documents page now shows a decision that waits for you even when the list of documents could not be read, and says so when it could not check.

## What to Tell Your User

If the page says that it couldn't check whether a document waits for your decision, load the page again.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, made-up documents, nine situations. The documents fail, a decision waits: before only "Can't tell"; after the decision and the reason. The decisions fail: before no sign of it; after one line. Both fail: before one reason; after both. Switched off only on the second read: before "Can't tell"; after the page for switched off. Both arrive, both are empty, switched off, and somebody who may not decide: the same in both versions. Fifteen new cases on the page. Five fail without the change: the documents fail, the decisions fail, both fail, an answer without a list, and documents that turn out to be switched off only on the second read. Ten pass before and after: both arrive, both are really empty, somebody who may not decide, and seven more answers that say switched off or signed out, on the first or the second read.
