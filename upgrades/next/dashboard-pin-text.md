# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

When the dashboard was missing a PIN, the automatic repair copied the new number into its report and correction history. The report now says what the repair did without showing the number. The instructions for composing an update announcement also leave out the PIN.

## What to Tell Your User

Your dashboard sign-in works as before. If I replace a missing PIN, the health report tells you that I did so and keeps the number private.

## Summary of New Capabilities

This corrects existing messages. There is no new setting.

## Evidence

The tests use temporary settings. They check the update prompt, the response to a repair, the report on disk and the history after a second check. The dashboard link stays in the prompt and the second check finds the same PIN in settings.
