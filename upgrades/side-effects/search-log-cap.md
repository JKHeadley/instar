# Side-Effects Record — labelled text-search cap and estimated log line count

## Summary of the change
`TelegramAdapter.searchLogWithCoverage` (new) is `searchLog` plus coverage. A text query stops after the newest 16 MB and reports `complete: false`. `searchLog` returns its entries, unchanged for existing callers. `GET /telegram/search` returns the coverage and a plain note when incomplete. `getLogStats` estimates the line count from the newest 1 MB, labelled `totalMessagesEstimated`; it is exact under 1 MB.

## Decision-point inventory
None. These are read paths.

## 1. Over-block
None.

## 2. Under-block
The harm to check, as the Chief named it, is a search that silently returns less. A text search past 16 MB returns fewer results than before, but never silently: the route says `complete: false` with a note. Direct `searchLog` callers that pass a text query: none in the codebase (ResumeValidator and the sentinel use topic or `since`, which have no cap). The line count is now an estimate, labelled; nothing decides on it.

## 3. Level-of-abstraction fit
Same reader as the first change, in the same class.

## 4. Signal vs authority compliance
Not applicable.

## 5. Interactions
ResumeValidator's topic read is uncapped, as before. The Telegram status row shows the estimated count. The message log is never written, moved or rotated.

## 6. External surfaces
`GET /telegram/search` gains `complete`, `searchedBytes`, `totalBytes` and, when incomplete, `note`. `GET /telegram/log-stats` gains `totalMessagesEstimated`. Both are additive.

## 7. Rollback cost
Revert the one commit.

## Second-pass review
**Reviewer:** Increasing Throughput (CONCUR at 55520c57, 19:31, message 3f84a020). It checked the named harm: a text search that reaches the cap returns `complete: false` and a note with the searched and total bytes, so the older region is disclosed, not presented as no match. No real-harm finding.
