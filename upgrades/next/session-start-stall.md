<!-- bump: patch -->

## What Changed

Session starts and work checks now reuse bounded local snapshots, and Needs-you avoids repeated peer lookups and duplicate log writes.

## What to Tell Your User

Echo should pause less when starting sessions or refreshing Needs-you on a machine with a large history. You do not need to do anything.
