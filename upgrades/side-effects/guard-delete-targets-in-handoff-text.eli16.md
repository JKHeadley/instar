# The safety guard stops mistaking one exact cleanup for deleting the whole disk (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 the dangerous-command guard refused an exact delete of one cache folder under the home folder (3.19 GB, on a disk below its admission line) as a whole-disk delete, because awk ran in a later, separate command on the same line — surface: the shipped dangerous-command guard (template, init and the always-overwrite migrator, through the shared anchor check)

The agent has a safety guard that refuses commands which could wipe a whole disk. When a command line also used a program that runs other code, the guard used a crude check that treated deleting any folder as deleting the whole disk. A planned cleanup of one 3 GB cache folder was refused because a later, separate step on the same line used such a program.

Now one exact case is allowed: a delete written first on the line that names one specific folder deep inside, with no wildcards, variables or shortcuts. The check ignores capital letters, because the Mac's disk does: "/users/name" is still a whole home folder and stays refused. Everything else is refused exactly as before, including anything run through another program, remotely or with administrator rights. A message that only quotes the dangerous command, on a line that also runs a program reading it, also stays refused; such messages are sent from a file instead.

## Seen before

- **Searched:** how the guard handles command lines that also run other programs.
- **Found:** (searched 2026-12-16) it kept a crude whole-line check there, which matched any folder path.
- **Differs:** one exact, standalone deep-folder delete is now let through, judged the same in any letter case.
