# The main copy is checked in full by the clock only

## What Changed

With the switch for shared checks on, one case still ordered a full check of the main copy at once: when the record of the last clean check was missing, for example after a test file needed a second try twice in a day. That case now waits for the clock as well, whose check brings the record back. A check that was waiting only because a change landed while the main copy was in doubt is left to the clock too, as soon as the main copy is clean again. The clock runs up to four hours instead of two and a half. Three cases still get their check at once: a machine that has never checked the main copy itself, a main copy in doubt, and a restart that finds the last checked main copy but can no longer prove that check.

## What to Tell Your User

Nothing changes in how you use me. My test machine spends less time testing the same thing twice.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the switch went on, on 23 December 2026 at 21:44 PT, three full checks started past the clock in one night, each right after a false alarm had ended: 54, 46 and 30 minutes. Of 16 failed checks of the main copy between 10 and 24 December, none was a real fault.
