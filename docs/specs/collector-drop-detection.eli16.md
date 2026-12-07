# Telemetry collector: catch drops and gaps, and compare the right days — Plain-English Overview

> The one-line version: the daily download collector now notices when downloads fall sharply or npm leaves a hole in its numbers, and its "spike" and "week ago" comparisons now use the actual previous day and the actual week before, not whatever the last run happened to record.

## The problem in one breath

The collector script that records instar's npm downloads each day could only shout about spikes. On 2026-10-18 the weekly total fell 57% (6,624 to 2,852) with three days of zeros in the middle of npm's data, and it recorded nothing at all; a person had to notice by hand. Separately, its spike check compared today against the previous *run*, so when a run was missed it compared days that were several days apart and still called it "previous 24 hours". On 2026-11-02 that sent a "+118% spike" alert for a day that was really 14% lower than the day before it. Its "a week ago" number was seven rows back in the log, which after a missed run is not a week.

## What already exists

- **The collector** (scripts/collect-metrics.py) runs once a day on one machine, fetches npm and GitHub numbers, appends a line to a local history file, and can send a Telegram alert.
- **The spike and stale checks** already existed. The stale check notices when npm has not published new data since the last run.

## What this adds

The collector now reports four kinds of change, each as a small structured note with a `kind` field (drop, gap, spike, stale), so a reader or another tool can act on it without parsing sentences. A weekly drop below 60% of the previous run's week is reported, as is a run of two or more zero-download days that has real traffic on both sides. Zeros at the very start or end of the window are npm's normal reporting lag and stay silent.

- The spike check now compares the newest day with the calendar day before it, both taken from today's own daily numbers, and prints both dates. If either day is missing it does not compare at all rather than substituting another day.
- The "week ago" trend is now the snapshot whose newest day is exactly seven days earlier, or empty when there is none.
- The printed summary now shows these notes, and it no longer crashes when npm returns nothing.
- The alert helper looks for the portal under ~/Projects first instead of ~/Documents.

## The safeguards

**Prevents false alarms from lag.** Leading and trailing zeros are never treated as a gap, and a day with no number is never treated as a zero.

**Prevents comparing the wrong days.** Both the spike and the week trend refuse to substitute a different day or snapshot; they report nothing instead.

**Nothing is blocked.** These are signals only: the collector records notes and may send an alert. It holds no authority over any agent action.

## What ships when

One change, in one PR: the script and its tests. Nothing else in instar reads these fields, so there is no migration.
