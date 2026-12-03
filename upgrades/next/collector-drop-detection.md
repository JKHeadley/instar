<!-- internal-only -->
<!-- bump: patch -->

## What Changed

The maintainers' download-telemetry script (scripts/collect-metrics.py, not shipped to agents) now reports weekly download drops and interior zero-day gaps in npm's data as structured change notes with a `kind`, prints those notes in its summary, survives an npm fetch that returns nothing, and compares the right days: the spike check uses the newest day and the calendar day before it, and the week-ago trend uses the snapshot ending exactly seven days earlier. Previously a 57% weekly fall went unrecorded and a missed run produced a false spike alert.

## Evidence

40 unit tests in scripts/tests/test_collect_metrics_changes.py, with fixtures copied from the real telemetry ledger for 2026-10-16..10-23 and the 2026-11-02 false spike. Mutation-checked: restoring the previous-run spike comparison fails three of the new tests. A live run into a scratch state directory wrote change_notes as objects with a kind.
