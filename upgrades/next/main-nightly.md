<!-- bump: patch -->
## What Changed

With `monitoring.localVerify.mainCheckByClock` on, the coordinator checks main itself once a day, due from 02:00 local time, instead of about every four hours. In this mode an unchecked main counts as doubtful after 30 hours instead of 6.

## What to Tell Your User

If you use Local Verify with shared checks of main, your computer now repeats the full test of main once a day at night instead of about six times a day. Turning the switch off brings the shorter times back at once.

## Summary of New Capabilities

No new setting. The existing switch now means one check a day at night.

## Evidence

Counted in the log of the test line of one coordinator: from 11 to 26 December 2026 about 225 full checks of main, 197 green, 13 stopped by an error, 15 red, all 15 judged unsteady tests. On 25 and 26 December about six a day, about 205 minutes together. The check of 26 December, 08:51 Pacific time, ran with 0 percent of the processor free. Before 11 December there were two real faults, on 5 and 9 December; each was red twice on the same code.
