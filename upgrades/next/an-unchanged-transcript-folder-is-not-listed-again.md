# An unchanged transcript folder is not listed again

## What Changed

To see whether a Codex session has read a message, the server looks for the transcript of the session. It listed the same folders again for every waiting message, and some hold thousands of files. The names of an unchanged folder are now kept.

## What to Tell Your User

On a machine with many Codex sessions your agent answers sooner while messages wait to be read.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 24 December 2026 on the real folders of one machine, old and new code in turn, 12 sessions with five questions each. A question took 33 and 40 thousandths of a second before and 1.9 and 1.1 thousandths after. All answers were the same. A second session measured the same evening, on its own: 11.8 thousandths for one look with the listing and 0.14 by the times of the folders, and 6.2, 7.3 and 8.0 seconds in which the server was held by it in three windows of five minutes. Two new tests check that an unchanged folder is listed once, that a copy added later is found at the next question, and that a folder which has just changed is listed again.
