<!-- bump: patch -->
## What Changed
Tests only. Every case in the telegram-origin notice policy test boots the real origin runtime and waits for its first five-second config refresh, so the file's 16 cases took about 99 seconds one after another. The shared boot harness moves unchanged into tests/helpers/originNoticeBoot.ts, eight cases stay in telegram-origin-notice-policy.test.ts and eight move to telegram-origin-notice-suppression.test.ts, so the test line can run the halves in parallel parts. No case, timing or assertion changes.

## What to Tell Your User
Nothing changes for you. Full test runs can finish a little sooner.

## Summary of New Capabilities
None.

## Evidence
Ladder Compass table of the 30 slowest files across 22 Studio full runs on 11 Dec 2026: telegram-origin-notice-policy median 99 s (95 to 107 s). Every it and it.each line appears once across the two files.
