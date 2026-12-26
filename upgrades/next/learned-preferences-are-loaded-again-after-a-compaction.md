# Learned preferences are loaded again after a compaction

<!-- bump: patch -->

## What Changed

The compaction script fetches the learned preferences with the same piece of script as the start script, and the step that shortens the recovery text keeps that block, up to about 1,200 characters. The call gives up after one second when no connection is made. Agents receive both scripts with the update.

## What to Tell Your User

What you have corrected in me stays in front of me in long conversations too.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a real recovery text the old shortening dropped the block even when it was printed; the new one keeps it, and the standing packet stays whole. New case in `tests/unit/recovery-output-fit.test.ts`; `/preferences/session-context` left the list of exceptions in `tests/unit/session-context-compaction-parity.test.ts`.
