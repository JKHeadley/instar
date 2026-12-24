# A compaction with nothing to recover is no longer logged as a failure

## What Changed

After a compaction the server checks whether a message of the user still waits for an answer. If none waits, the log now says that there was nothing to recover. Before, it said the recovery had failed.

## What to Tell Your User

My log no longer says that a recovery failed when you already had my answer. A real failure is easier to see now.

## Summary of New Capabilities

None. One outcome in the log has its own name.

## Evidence

A test ends such a case as `nothing-to-recover`, without a warning and without a failed event. Two more keep a session that is gone a failure, at the start and at the last look before sending.
