<!-- bump: patch -->
## What Changed

When an accepted change is taken back from a preferred peer that fell silent (`ordinary-peer-silent`), its run there is no longer cancelled. The coordinator asks for it once per poll interval. A finished result, green or red, passes the ordinary checks and counts, and a repeat on the coordinator ends. The audit log names it: `peer-attempt-resumed` and `peer-late-result-dropped`.

## What to Tell Your User

Nothing. This concerns only machines that test and land changes to Instar.

## Summary of New Capabilities

None; a test run on a machine that was silent for a while no longer has to be repeated when its result still arrives in time.

## Evidence

- The change: 93 of 93 cases pass in 1 files, 0 skipped.
- The change: 4,389 of 4,416 cases pass in 155 files, 27 skipped.
- The change: 4,889 of 4,889 cases pass in 148 files, 0 skipped.
- The change: 20,053 of 20,060 cases pass in 134 files, 7 skipped.
- The change: 390 of 393 cases pass in 12 files, 3 skipped.
- The change: 849 of 849 cases pass in 21 files, 0 skipped.
- The change: 600 of 604 cases pass in 15 files, 4 skipped.
- The change: 115 of 117 cases pass in 3 files, 2 skipped.
- The change: 215 of 219 cases pass in 3 files, 4 skipped.
- Damaged on purpose (the new cases on the old program): 82 of 92 cases pass, exactly 10 fail.
- Damaged on purpose (the case of a pair that forms at that moment, on the first form of this change): 92 of 93 cases pass, exactly 1 fail.
