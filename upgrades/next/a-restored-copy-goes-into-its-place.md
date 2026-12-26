# A restored copy of an agent is put into its place

## What Changed

If a backup from GitHub holds only the inside of an agent's folder, the setup wizard can now restore it. Before, it stopped there.

## What to Tell Your User

After such a restore, look at the instructions of the agent: what was added to them by hand is not in that kind of backup, only on the old machine.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Made-up copies in empty folders only, with the ignore list that a real backup uses. No real backup was opened. Ten cases, eight new and two changed. Nine fail without the change: the copy arrives with its history; the name comes out right; an agent that is already there is not touched, and the copy stays where it was; the setup then adds what is missing, keeps every file, and Git is not offered the settings or the keys; and what was there stays as it is. The tenth holds before and after: a project without an agent gets no instructions of its own.
