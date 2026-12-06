<!-- bump: patch -->

## What Changed

The safety guard for risky commands used to tell the agent to ask you whether to go ahead and to run the command once you said yes. Nothing listened for that yes, so the command was blocked again. The guard still blocks exactly the same commands. Its message now tells the agent that a yes cannot lift the block, that it must not get the same effect another way (including by switching the guard off), and that it should take a route that destroys nothing or tell you plainly what is blocked and why. The safety note every agent reads, and the copy a brand-new agent starts with, say the same.

The instructions for the runaway-process stopper used to send you to a dashboard screen that does not exist. They now say there is no such screen yet, and the agent checks whether the stopper is armed instead of guessing. Agents that are already installed get both corrections on this update.

## What to Tell Your User

Some messages used to ask you a question your answer could not act on, or point you at a page that does not exist. Two of those are fixed: when a risky command is blocked, I now tell you plainly what was blocked and why instead of asking you to approve something your yes could not unlock. A real way to approve one blocked action, with a proper identity check, is coming with the shared decision card.

## Summary of New Capabilities

No new capability. Wording and instruction corrections, with migrations for existing agents.

## Evidence

Unit tests in tests/unit/one-decision-card-migrator-wording.test.ts run all three copies of the guard (as a fresh agent installs it, as an update writes it, and the reference template): each still blocks a level-1 git command and a level-1 SQL command, none prints the old ask, and each forbids equivalents. They also cover the safety-note migration (including an agent with no CLAUDE.md, CRLF line endings and a quoted copy left alone) and the stopper-instruction migration (replaced once, idempotent, an edited neighbouring sentence, the passkey section untouched).
