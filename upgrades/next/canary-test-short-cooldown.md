<!-- bump: patch -->
## What Changed
The two message-origin health canaries (the owned-contract canary and the native model canary) each wait 60 seconds after startup before their first automatic check. They now accept an optional shorter first wait, used only by tests. Production never sets it, so the 60-second wait is unchanged. The end-to-end canary test now uses a wait of a few seconds (scaled for machine load) and still proves that no check runs during the wait and that one runs after it.

## Why
The end-to-end canary test took about 125 seconds, most of it sitting out two real 60-second waits. That time came straight off the shared test line, which is the bottleneck of every full run. The real 60-second value is already proven exactly, with fake timers, by the canary scheduling unit test.

## What Stays the Same
Every production boot still waits 60 seconds before the first automatic check, and repeated boots still cannot speed up the checks. A value outside 1 to 60000 milliseconds is refused, so the option can only shorten a test's wait, never remove it or lengthen it. No test case or assertion was removed.

## What to Tell Your User
Nothing needs telling. This only makes one internal test faster; nothing changes for the user.

## Summary of New Capabilities
No new capability.

## Evidence
Change class: correction — corrects: an end-to-end test waiting out two real 60-second startup delays — surface: telegram-origin canary startup wait, test-only option
The scheduling unit test in `tests/unit/telegram-origin-canary-scheduling.test.ts` still checks the 60-second floor at 59,999 and 60,000 milliseconds against the production classes with no option set. The end-to-end test `tests/e2e/telegram-origin-detector-canary.test.ts` keeps all three cases and every assertion; the two canary cases pass the short wait. Tests authored, not run by the author.
