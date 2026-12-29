# Keep the server responsive when opening Projects

## What Changed

Read the journal once when building the list. Each project still uses its own entries to calculate its milestones.

## What to Tell Your User

Opening Projects should leave other conversations more responsive. You do not need to change any settings. The page still refreshes on its usual schedule, and opening a single project still checks its latest progress.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Compare pauses attributed to both project list routes for two days before and after installation. Check the longest build and the total time other requests waited. On 28 December opening the projects list could pause other requests for about a second. The server read the same progress journal again for each project that showed a measurement. An isolated first comparison still took about 114 milliseconds per build after the change. A second comparison using the same data for both versions took about 61 milliseconds after warmup. A first read or a busy machine can still exceed the target of 100 milliseconds.
