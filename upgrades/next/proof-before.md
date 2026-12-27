<!-- bump: patch -->
# A part that was missing before a restart does not fail the check after it

## What Changed

After a restart the agent checks whether everything on its computer came back. A lifeline, a relay or a tunnel that was already missing before the restart no longer makes this check fail.

The result still names such a part and says that it was missing before too. A part that worked before the restart and is missing afterwards fails the check, as it always did.

## What to Tell Your User

If your computer has no tunnel or relay, the check after a restart can now pass. There is nothing to set up.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The log of one machine shows four restarts from 22 to 26 December 2026, each with the check "failed" for the same three parts, while server, sign-ins and the other agents were back. Seven new test cases hold the change: each of the three parts never there, there before and missing after, and with a record that does not say; a whole restart of a machine that never had them; and three parts that worked once, were down at the last reading and are still expected; and a server that starts again and cannot read relay and tunnel at first, for a machine that never had them and for one that did.
