<!-- bump: patch -->
## What Changed
Two Telegram log reads inside web requests stopped reading the whole message log. A text search (`GET /telegram/search?q=`) reads at most the newest 16 MB. Its response now carries `complete`, `searchedBytes` and `totalBytes`, plus a `note` when older messages were not searched. Log statistics estimate the message count from the newest 1 MB and mark it with `totalMessagesEstimated`. Topic and time-bounded reads are unchanged.

## What to Tell Your User
Fewer server stalls when someone searches messages. A text search now looks through recent history and says so plainly if it didn't reach older messages, instead of freezing the server while it reads everything. The message count on the status page is now an estimate on large histories.

## Summary of New Capabilities
None. The search response gains coverage fields.

## Evidence
On 8 December a capture of the stalled lead-machine server showed the main thread in an HTTP request reading a whole file (791 of 1,557 samples). Token Pacing's route table named text search and log stats on the 36 MB log. Tests: `tests/unit/TelegramAdapter-searchLogTail.test.ts` (second-car cases) and `tests/integration/telegram-reply-b26-waiting-ask.test.ts` (the route reports complete coverage).
