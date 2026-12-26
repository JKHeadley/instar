# The start and the machine page tell the whole truth

**Change class:** correction — corrects: observed: where the check of the signing key failed, the start printed "Git commit signing configured" all the same, and the same failure was filed as a new report at every start; the sheet of a machine said "All 13 parts working." above a list that ended at the twelfth part, so Infrastructure was missing — surface: GitSyncManager.configureCommitSigning and the block "My parts here" on the Machines page

These two small changes share no file and are tested together.

If Instar cannot sign its commits on a machine, it now says so at the start and gives the reason. Before, it said that signing was set up even when the check had failed, and it filed the same report again at every start. Your commits and the exchange between your machines are not affected; they work without a signature, as before.

On the Machines page, the sheet of the machine you are connected to said "All 13 parts working." but listed only twelve. The list no longer stops there, so every part it counts is on it. A part that needs a look still comes first.

To undo both, revert the change.

## A signing problem is told truthfully, and once

Instar can sign the commits it makes, so that one machine can see that a commit really came from another. At every start it tries out whether that works with the key of this machine. On many machines it does not: the program that signs does not accept the format of the key. Instar then commits without a signature, which is allowed and breaks nothing.

Two things were wrong with how it talked about this. First, the start printed "Git commit signing configured" even when the check had just failed. That is like a smoke alarm that says "tested, all good" after it stayed silent in the test. Second, the same failure was filed as a new report at every single start, about 48 times since 20 November, so the reports said nothing new and hid others.

Now the check hands back what it found, and the start and the setup print exactly that. The reason is one of two plain sentences; raw error texts and paths are never shown. A small note beside the key remembers what was already told. As long as nothing changes, the problem stays visible in the health view but is not filed again. A new version of the tool, another key or another reason is told again, and so is a problem that comes back after signing had worked.

This change does not make signing work. That would need a second key or another format, and is a separate decision.

To undo the change, revert it.

## The sheet of a machine lists every part it counts

The dashboard has a page for your machines. If you tap the machine you are connected to, a sheet opens. One block on it shows the parts of the agent, such as jobs, messages and backups, and says how many of them work.

The list ended after twelve rows. That was enough while there were twelve parts. Now there are 13, so the sheet said "All 13 parts working." and listed twelve. It is like a class photo with the caption "all 13 children" and one child cut off at the edge: you count, and you wonder who is missing.

The limit is gone. The page lists every part the health check names. If a part needs a look, it still stands at the top, so it was never the one that was cut off.

The sheet can be scrolled, and it already was longer than the screen of a phone. One more row does not change how it is used.

To undo the change, revert it.
