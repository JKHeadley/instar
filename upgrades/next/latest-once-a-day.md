<!-- bump: patch -->
## What Changed

The public mark `latest` at npm moves at most once a day, through its own hand-started workflow, `promote-latest.yml`. It takes one exact version that is already published, checks that it is newer than the present `latest`, not withdrawn, signed, and built by our release workflow, uses up the day with a git tag, and only then moves the mark. The workflow cannot publish anything.

## What to Tell Your User

Updates that install themselves now come at most once a day instead of after every single change, and only in a version that has already run for hours on our own computers.

## Summary of New Capabilities

Agents that update by themselves get one tried version a day.

## Evidence

- The change: 134 of 134 cases pass in 9 files, joined with main (our Linux machine, result latestday3G).
- The one file that needs a Mac: 54 of 54 cases pass (result latestday3Gr).
- Damaged on purpose (every check switched off): 12 of 16 cases fail (our Mac, result latestday3R).
- The signature check on a real published version, 1.3.2972: 340 packages verified, exit 0.
