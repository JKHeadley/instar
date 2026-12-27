# An automatic cleanup that stopped is named in the disk report

## What Changed

The disk report says when an automatic cleanup that is switched on has done nothing for over two days, and whose it is.

## What to Tell Your User

If an automatic cleanup stops working, the disk report now says so in one line, with the name of the agent. As long as all is well you see nothing new. Ask your agent about the disk to hear the state of every cleanup on the machine.

## Summary of New Capabilities

None. This is a correction.

## Evidence

No measurement was needed: whether a cleanup said from outside that it was alive is a yes or no, and the source says no. A healthy disk where nothing had to be cleaned for days counts as alive. Runs that fail, never end or die in the middle do not, and after two days the cleaner is named. A cleaner that is off is never named. A living cache cleaner does not hide a dead cleaner of work copies. A link and a time in the future are not believed. When the time cannot be written, that stands in the log and the next look tries again.
