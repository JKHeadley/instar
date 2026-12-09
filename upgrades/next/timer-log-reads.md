<!-- bump: patch -->
## What Changed
Two background timers stopped reading the whole Telegram message log. The user-intent catch-up asked for the log's statistics every 30 seconds just to learn its path; it now gets the path without reading the file. The message search used by the session activity sentinel reads the log backwards in 1 MB chunks and stops once it has its page, or once it passes the time it was asked about. Results are unchanged.

## What to Tell Your User
Fewer server stalls on busy machines. The server no longer reads your whole message history every 30 seconds in the background, so it stays responsive while tests or updates run. Your message history is not changed.

## Summary of New Capabilities
None.

## Evidence
On 8 December, Token Pacing's read of the running lead-machine server named both timers as steady main-thread load on a 36 MB log. Unit tests: `tests/unit/TelegramAdapter-searchLogTail.test.ts`.
