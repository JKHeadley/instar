# The temporary process count has been removed

## What Changed

The server no longer counts selected processes in memory or serves GET /resources/footprint. The old monitor settings have no effect. Development agents had the count on by default. Other agents could opt in.

## What to Tell Your User

If you used the process count, remove that request from your tools. Processor and memory readings remain available. No other action is needed.

## Summary of New Capabilities

None. This removes the temporary process count and adds nothing in its place.

## Evidence

The sampler kept a rolling list in memory. The server supplied a process reader but no recipient for an alarm. The checks cover fresh instructions, both shipped forms of the old text, an edited line, two updates, resource summaries and rate limits.
