# Which repository operations a session may perform

Change class: correction — corrects: observed: on 26 December 2026 a reading of the command guard showed that it let a session run some direct changes to the repository that cannot be taken back or that only another program may make — surface: command guard, commands to the code host

A guard looks at every command of an agent session before it runs. It refuses a few commands whose effect cannot be taken back, such as wiping a disk.

Some commands to the code host are of the same kind. A published release that is deleted is gone, and so is a repository. The protection of a branch decides what may be merged into it. A check result says that tests have passed, so it has to come from the program that ran them and not from somebody who types it.

The guard now refuses these four kinds when a session writes them out plainly. It says why, and what to do instead: leave it, or run the program that reports the result.

Everything next to them goes on as before. A session may read releases, tags, rules and results. It may delete a branch it no longer needs. It may write a note or a comment that mentions such a command, because the guard looks only at commands that really run.

This is a floor and not a wall. A script that a command only starts is not opened, as before. The rules on the code host itself stay the second protection.
