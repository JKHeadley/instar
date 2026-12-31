# A test of the command guard reads its long text from a file

## What Changed

One test of the command guard gives its long text to the program from a file and no longer through a pipe. The texts, the expected labels, the check of the end code and the time limit are unchanged.

## What to Tell Your User

Nothing changes for you. A test that sometimes failed without a reason now avoids the cause we measured.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on a Mac: with the long text through a pipe 7 of 4,995 starts never ended; with the same text from a file none of 4,419, and with a short text through a pipe none of 1,603. There is no failing run before the change, by plan: the old test fails only by chance, so a single run proves nothing. The measurement of many starts stands in its place. The changed file then passed twice on a Mac, and the repaired case a third time in a larger run there.
