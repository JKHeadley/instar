# An attachment that may not be readable says so

## What Changed

If a file sent by iMessage could not be made readable for your agent, your agent now knows it at once and can tell you.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One counted case, 24 December 2026, reported on 25 December. A new case with two variants in tests/unit/imessage-native-backend.test.ts: with a mirror folder, the attachment whose link fails carries the sentence and the next one does not; without a mirror folder no sentence appears. The first variant fails on the code of today, the second passes before and after.
