# A slow test now says why it was slow (ELI16)

## What this is about

One test copies a large file between two pretend machines, using a small helper program about 18 times. All those runs share one 5-minute limit. On our busiest test machine the test has failed three times, and each failure cost a full test run.

## What went wrong

When it failed, nothing said whether one helper run got stuck or all of them were a bit slow. Without that, nobody could tell how to fix the limit, and an earlier guess would have made it fail more often.

## What changes

The test now times every helper run and prints those times and the total, whether it passes or fails. It also stops after 32 helper runs, so a future change that makes it run the helper far more often fails with a clear reason. The limits themselves are unchanged.

## What a person sees

Nothing. This is a test file.

## If it is wrong

Reverting this one change restores the old test exactly.
