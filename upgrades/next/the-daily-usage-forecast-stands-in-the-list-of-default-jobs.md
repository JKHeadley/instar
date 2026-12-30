# The daily usage forecast stands in the list of default jobs

## What Changed

The list of default jobs in the docs now has the daily usage forecast: when it runs, that it calls no model, and what it records. The page on more than one Codex account names it too.

## What to Tell Your User

The docs now also name the daily usage forecast, on the page of built-in jobs and on the page about more than one account. Nothing I do changes, and you do not need to do anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured on 29 December 2026 on the base of this change: without the line the docs check ends with an error and names "job 84% < 85%"; with the line it passes with 85 %, and with the sentence on the second page it stands at 86 %. It takes about one second. The docs check was run twice on an extracted copy of the base, without and with the change: red at 84 %, green at 86 %. The owner of the job read the sentence against the job itself and confirmed the time, that it is a script, and what it records. No new test is written, because the docs check already catches a missing line.
