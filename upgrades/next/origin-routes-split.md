<!-- bump: patch -->
## What Changed
Tests only. telegram-origin-routes spends about half its 71 seconds in one pacing case that waits out a real 30-second retry backoff, and the rest in 28 runtime opens that each wait a real 1.25-second quiet window. The shared app and browser harnesses move unchanged into tests/helpers/telegramOriginRoutesHarness.ts; the pacing case and the two held-recovery cases move unchanged to telegram-origin-held-recovery-http.test.ts, so the test line can run the halves in parallel parts. The fixed-wait ratchet entry for the moved wait moves with it; the total is unchanged.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Studio full runs after 14:32 PT on 11 Dec 2026: telegram-origin-routes 70 to 72 s. Every it, it.each and it.skip line appears once across the two files; no assertion or wait changes.
