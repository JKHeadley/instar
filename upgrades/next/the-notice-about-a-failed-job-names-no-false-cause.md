# The notice about a failed job names no false cause

## What Changed

When a scheduled script failed again and again, the message about it could name a wrong cause, most often that an account needed to be signed in again. The message now names a cause only if it is known.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Measured with a real script on 25 December 2026: a script ended by the timer reports that it was stopped and never contains the words the server looked for. Real scripts are run and fail in five ways: with the word AUTH in the script, with a true sign-in error in the output, by the timer, with misleading words in the output, and with too much output. Each time the message names the right cause or none. One older case faked a time-out by printing the words; it now ends a real script the way the timer does, and a new case shows that printed words alone are a failure.
