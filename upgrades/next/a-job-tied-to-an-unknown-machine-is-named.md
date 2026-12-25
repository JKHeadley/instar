# A job tied to an unknown machine is named

## What Changed

A job tied to a machine name that no machine has was skipped in silence and ran nowhere. The start of the server now names such names and the machines that exist.

## What to Tell Your User

Nothing to do. If one of your jobs is tied to a wrong name, your agent now sees it in its log and can correct it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report, three jobs, two days. How many other agents have such jobs is not known; the warning will show it. Tests cover an unknown name, a mere nickname, a known name without a warning, and that the server hands over the saved list before the jobs start.
