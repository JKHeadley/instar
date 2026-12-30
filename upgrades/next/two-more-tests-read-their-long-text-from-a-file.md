# Two more tests read their long text from a file

## What Changed

Two tests give their long texts to the program from a file and no longer through a pipe. The texts, the expected answers and the time limits are unchanged.

## What to Tell Your User

Nothing changes for you. Two tests avoid a way of handing over long texts that was seen to stop in another test.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on a Mac with the test of the command guard, whose text is just above 64 KB: through a pipe 7 of 4,995 starts never ended; with the same text from a file none of 4,419, and with a short text through a pipe none of 1,603. The two tests of this change were not measured themselves and have not been seen red. There is no failing run before the change, by plan: these two tests have not been seen to fail, and the stop comes only by chance. The measurement of many starts in the neighbouring test stands in its place. Both changed files then passed twice on a Mac and once on GitHub's Linux, and the fast tests that look at the whole repository passed once.
