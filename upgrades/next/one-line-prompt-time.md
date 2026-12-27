# Show the current time on one line with each prompt

## What Changed

The current time now appears on one line with each prompt. The reminder to use the latest reading stays at session start.

## What to Tell Your User

Agents see the same date, seconds, offset and time zone. You do not need to change your settings.

## Summary of New Capabilities

None. Only the presentation of existing information changes.

## Evidence

For a sample timestamp with a three-letter zone, the prompt clock fell from 175 to 77 characters, excluding trailing newlines. The test runs the generated hook with an ordinary prompt and checks that both markers and the complete timestamp share one line. For a sample timestamp with a three-letter zone, the prompt clock fell from 175 to 77 characters, excluding trailing newlines.
