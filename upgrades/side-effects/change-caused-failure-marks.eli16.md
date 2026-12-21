# A Change That Failed Because of Its Own Code Is Not Tested Again

**Change class:** capability — ladder: dark: monitoring.localVerify.changeCausedMarks

## What this is

The test line runs every proposed change in full before it can land. When a change fails because of its own code, running that same version again only fails again and costs a test machine its time. Until now the line remembered such a failure only on the machine that ran it, and only until the next verifier update. On 20 December two changes each ran a full test again after an update and failed for the same reason.

## What changes

When a failure is judged to be the change's own, the line can leave one short note on the pull request on GitHub, written by the agent's own account. Every test machine reads those notes before it accepts, restores or starts a change, so that exact version is not run again anywhere. New code is a new version and is never blocked. The note names nobody and is only written on changes the agent itself opened. On anyone else's change nothing is written, and the version is held by hand as today. It ships switched off.

## How to undo it

Switch it off, or revert the change.

## Seen before

- **Searched:** the failure records and test logs for 19 and 20 December
- **Found:** two changes ran again after the 20 December update and failed for the same reason
- **Differs:** the failure is remembered on every machine and across updates

## What to decide

No action is needed from the owner.
