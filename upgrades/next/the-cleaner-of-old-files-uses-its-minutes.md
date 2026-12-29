# The cleaner of old files uses the minutes it is allowed

## What Changed

On a busy machine, keys in old files are masked sooner.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

GET /credential-scrub already shows how much is checked and how much is left. No new number is collected. Two new cases with invented files and a clock that the test sets. The first pass reads one minute’s worth, a pass directly behind it nothing more, and a pass eight minutes later more than one minute’s worth. When the clock is set back, the next pass reads one minute’s worth; before, it stood still until the clock had caught up. The slowness was also made to happen: the old and the new program ran side by side over the same invented files on a machine that counted as full. After eight minutes the old one read 21 MB in its pass, the new one 65 MB.
