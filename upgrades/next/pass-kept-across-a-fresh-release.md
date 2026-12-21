# A passed test run is kept when a release has just arrived

<!-- bump: patch -->

## What Changed

The merge hand-off keeps a passed run when only a release moved main. When GitHub could not answer yet about that release, the run was repeated. The hand-off now checks again for up to a minute, and logs the stage and reason of every refusal.

## What to Tell Your User

None. Changes may land a little sooner.

## Summary of New Capabilities

None.

## Evidence

The old and the new hand-off were run side by side with a fake clock. When the release could not be read, was not certified yet, or GitHub had not decided the merge, and the next answer was good, the old code asked for a new full run and the new code kept the pass after one 3 s wait. An ordinary commit, a conflict and a changed head went straight to a new run in both.
