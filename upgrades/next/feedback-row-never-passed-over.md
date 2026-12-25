# A report that another program writes at the same moment is no longer passed over

## What Changed

Nothing visible changes. The cursor of the feedback file is now also right when a second program writes at the same moment, as one test does.

## What to Tell Your User

Nothing to do; nothing visible changes.

## Summary of New Capabilities

None. This is a correction.

## Evidence

An integration run on GitHub stopped on 25 December 2026 with "invalid complete JSONL record after persisted feedback cursor". A second agent reproduced both results on main by letting a second program write in the gap. The two new cases do the same; they fail on the old code and pass with this change.
