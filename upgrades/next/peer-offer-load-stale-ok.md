<!-- bump: patch -->

## What Changed

Test machines stop losing verify offers for two small reasons. A machine whose load reading is a little past one minute old (a late heartbeat) is no longer treated as "load unknown" when that same reading, taken up to two minutes ago, said it had room and was not short of memory, refusing work or already busy with heavy work; the offer goes ahead. This applies only to verify offers; session placement still treats a machine with no fresh reading as unknown. And the request that hands a run to a peer now waits 45 seconds for its answer instead of 10, so a peer that accepts the run but answers slowly is no longer recorded as not answering.

## What to Tell Your User

If you run more than one test machine, fewer verify offers are skipped or wrongly recorded as unanswered. You don't need to do anything.

## Summary of New Capabilities

Verify offers to peers admit on a stale-but-admitting load reading (up to two minutes, honouring the reading's own refusals), and the peer run hand-over has its own 45-second bound.
