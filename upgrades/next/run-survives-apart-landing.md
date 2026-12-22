<!-- bump: patch -->

## What Changed

A full test run used to be stopped, or its finished pass thrown away, whenever another change reached main during the run. It is now kept when the two changes share no file and neither touches files that all tests depend on. At most one such combination may be on main before a complete run has tested it.

## What to Tell Your User

When two unrelated changes meet, I no longer test the second one all over again. Changes go live sooner, and the next full test covers both together.

## Summary of New Capabilities

A passed test run counts even if an unrelated change went live while it ran.
