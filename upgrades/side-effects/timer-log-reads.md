# Side-Effects Review — timer paths stop reading the whole Telegram message log

## Summary of the change
`TelegramAdapter.getLogPath()` (new) returns the log path without reading it; `AgentServer`'s intent-catch-up wiring uses it instead of `getLogStats().logPath`. `TelegramAdapter.searchLog` reads backwards in 1 MB chunks (the `getTopicHistoryBefore` reader), stopping when the page is full or after the chunk where it first meets an entry older than `since`.

## Decision-point inventory
None added or changed. This is a read path.

## 1. Over-block
None.

## 2. Under-block
`searchLog` with `since` now assumes the log is in time order beyond one 1 MB chunk. An entry more than a chunk out of order behind an older one would be missed. The log is appended in arrival order, so the worst case is a digest missing a message, which is none of the five harms.

## 3. Level-of-abstraction fit
Reuses the existing backwards reader in the same class. No new module.

## 4. Signal vs authority compliance
Not applicable: no gate.

## 5. Interactions
The other `searchLog` callers (the `/telegram/search` route, ResumeValidator) get the same results faster. `getLogStats()` is unchanged for its routes. The message log file is never written, moved or rotated.

## 6. External surfaces
None.

## 7. Rollback cost
Revert the one commit.

## Second-pass review
**Reviewer:** Increasing Throughput (CONCUR at 3fe84202, 18:20, message 1c6f8cb8). A harm-only static pass found no named real harm. It noted an out-of-order timestamp across the stopping boundary as a case to document; it is documented in section 2 above, and nothing holds on it.
