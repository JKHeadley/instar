# A Known Chrome Hiccup No Longer Costs a Whole Test Run

**Change class:** correction — corrects: observed: on 18 Dec 2026 the reviewed flaky list on main had 0 entries, so a change's run could rescue a recorded unsteady test only with main evidence for the exact test name (#4759's run at 02:39 UTC was refused noMainEvidenceForTest and cost a full run) — surface: Local Verify reviewed flaky list (tests/flaky-list.json)

## What this is

Some tests start a real Chrome. On a busy machine Chrome sometimes takes too long to start, and the test fails for that reason alone. We keep a reviewed list of failures like this, so the test machine can rerun the file on its own three times instead of failing the whole run. That list has been empty.

## What changes

The list now names the seven Chrome tests, and only for the one error "Chrome took too long to start". Any other error still fails the run, and so does any change to the Chrome code itself.

## Why it matters

A failed full run costs about 17 to 45 minutes. Three short solo reruns cost seconds.

## How to undo it

Remove the entries, or let them run out on 1 January.

## Seen before

- **Searched:** Earlier reviews of the unsteady-test list.
- **Found:** 2026-12-13 (flaky-list-rescue).
- **Differs:** That built the list. This fills it.

## What to decide

No action is needed from the owner.
