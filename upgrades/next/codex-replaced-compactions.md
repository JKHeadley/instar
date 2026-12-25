# Account for replaced Codex compactions

## What Changed

Expose the difference between detected and judged totals as superseded for engines that carry recovery data on the next prompt. Keep the detection, recovery, timing and health decisions unchanged.

## What to Tell Your User

The new count explains that gap. A reader can now see how many earlier checks were replaced without reading individual conversation records. The count cannot prove that recovery succeeded or failed. The monitor still waits for the same evidence and takes exactly the same actions. Older servers may omit this field. Readers should treat a missing count as unknown until those servers update.

## Summary of New Capabilities

The Codex recovery summary now includes the superseded count.

## Evidence

On December 24 the Studio reported 28 Codex compactions, zero confirmed and five pending. The summary omitted the reason for the other 23. The regression reads one pending compaction and then two replacements before any prompt. It checks zero and two replacements while the pending count stays at one.
