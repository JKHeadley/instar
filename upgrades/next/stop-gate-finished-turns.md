# A finished turn is not stopped for two unrelated words

<!-- bump: patch -->

## What Changed

The stop gate stops an agent once when its last message promises to act and the turn then ends. It looked for a promise such as "I'll" and for a word such as "now" anywhere in the message, so it also stopped turns that were finished. Now both must stand in the same sentence, and that sentence must be one of the last two.

## What to Tell Your User

You get fewer empty messages from me in which I only say that I am stopping.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In one session the guard stopped 44 turns in 23 hours, on 23 and 24 December. The changed rule, run over the same 44 messages, stops none of them. New cases in `tests/unit/stop-gate-stated-continuation.test.ts` show finished turns that pass and promises that are still stopped.
