# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The feedback consumer's claim order gains an age bound (CMT-2388). In each consumer run, one claim in four (positions 4, 8, ...) goes to the work that has waited longest in the queue, once it has waited at least 24 hours; the other claims keep the importance order from #4014 (high priority, then most-reported, then oldest). With nothing waiting a day, every claim is ranked as before. An approved batch (the operator's exact Promote set) never uses the aged claim, and the consumer-promotion preview shows the same interleaved order the consumer will claim.

## What to Tell Your User

When I fix problems reported by other agents, the most important ones still come first. But small problems no longer wait forever behind a stream of new urgent ones: once something has waited a day, it gets one of every four turns until it is done.

## Summary of New Capabilities

An age limit for feedback work: lower-priority problems that have waited a day are guaranteed a share of every run.

## Evidence

tests/unit/feedback-drain-store.test.ts adds five cases. With two normal items queued over a day ago and six fresh high items, a run claims high, high, high, oldest-normal, high, high, high, next-normal. Without the reserved slot the same items come last. Work queued under a day stays ranked. An approved batch ignores the slot. The preview equals the run's claim order. All five fail without the change, and all 19 unit files touching the drain modules pass (373 tests).
