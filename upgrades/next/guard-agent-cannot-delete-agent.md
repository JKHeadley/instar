<!-- bump: patch -->
## What Changed
The dangerous-command guard's always-refused tier now also refuses the command that deletes an agent and everything it remembers, whether it is called as `instar`, through `npx`, or through the built `cli.js`. That command asks a yes-or-no question at the terminal, but a skip flag removes the question, so before this change an agent session could delete an agent, including itself, with no person involved and no way back. Deleting an agent stays possible for a person typing at their own terminal, where the guard does not run. All three copies of the guard (the setup template, the copy written by init, and the copy every existing agent receives on update) carry the same two patterns.

## What to Tell Your User
I can no longer delete an agent, or myself, on my own. If you ever want an agent removed, you do that yourself at the computer, and its yes-or-no question stays in front of you. You do not need to do anything now.

## Summary of New Capabilities
No new capability. One more command joins the existing always-refused tier.

## Evidence
Code reading of main at 9652a7e0: the confirmation is skipped when the skip flag is set (src/commands/nuke.ts:1076, src/cli.ts:2552 and :2574), and the guard's always-refused tier did not name the command (src/templates/hooks/dangerous-command-guard.sh:32-44). No server route calls the delete function. The guard parity unit test now pins the patterns in all three copies and runs the setup template against three forms of the command.
