<!-- bump: patch -->

## What Changed

A change that passed its full test run is offered for landing again when the only problem was that a read failed. A short outage no longer uses up its merge attempts.

## What to Tell Your User

Now and then a change that had passed its tests sat waiting for several minutes, only because my server or the code host did not answer one question at that moment. I now ask again shortly after, up to three times, with every check repeated. If the reads keep failing, I still stop and tell you.

## Summary of New Capabilities

A landing refused only because a read failed is retried from the existing allowance of three, and the first four failed reads on a head are not counted as merge attempts.
