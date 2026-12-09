<!-- bump: patch -->
## What Changed
The dangerous-command guard's always-blocked tier (commands such as wiping the root or home folder, formatting a disk, writing raw to a disk, a fork bomb, or the database commands that exist to bypass data-loss checks) now gives the agent a plain refusal: "This command is always refused. There is no approval for it, and no one is asked to run it. Stop and say plainly what you were trying to do." Before this change all three copies of the guard (the setup template, the copy written by init, and the copy every existing agent receives on update) told the agent that "the user must execute it directly", which led agents to hand their person a destructive command to run by hand. Only the refusal text changed. The list of blocked commands, the exit code and every other tier of the guard are unchanged, and no server call, card or setting was added.

## What to Tell Your User
If I ever reach for a command that could wipe a disk or destroy a database, I now simply stop and tell you what I was trying to do. I will no longer suggest that you run such a command yourself. You do not need to do anything.

## Summary of New Capabilities
No new capability. The existing always-blocked tier now refuses plainly instead of handing the person a manual task.

## Evidence
Code reading of main at 9652a7e0: the setup template said "If you genuinely need to run this, the user must execute it directly." (src/templates/hooks/dangerous-command-guard.sh:50), and the update copy and the init copy said "Always blocked regardless of safety level. User must execute directly." (src/core/PostUpdateMigrator.ts:22557, src/commands/init.ts:4535). The guard parity unit test now pins that all three copies carry the same plain refusal and that none of them says "must execute". Built-in hooks are overwritten on every update, so existing agents receive the new text without a separate migration.
