# Cleanup runs again, notes survive the export, and one test is steadier

**Change class:** correction — corrects: observed: since 2026-12-21 all 5 automatic cleanups on one machine were dry runs although cleanup is switched on; and on 2026-12-24 at 06:08 the built-in memory export deleted every line below the generated part of an agent's MEMORY.md — surface: the free space of a machine that stays short of space, the disk notice, and the memory file an agent reads at session start; tests: one test repeats the recovery pass until a held reply is sent

These three changes share no file and are tested together. When a computer's disk gets full, the server clears caches that the tools make again by themselves. One rule stopped this after three cleanups that freed little, so the cleaning stopped exactly on the machine that stayed full. That rule is gone. The server cleans when it is due, not more often than every six hours, and never while npm or Xcode is working.

The second change concerns the agent's memory file. A program writes most of it fresh every six hours. It threw away whatever others had added at the end, such as a lesson from the day's work. Now everything below the program's own last line is copied into the new file. Short automatic pointers to notes that have their own file are still removed.

The third changes only a test. It asked once whether a held reply had been sent and sometimes asked too early on a busy machine. Now it asks again for up to half a minute.

## Automatic cleanup runs again on a machine that stays full

When a computer's disk gets full, the Instar server clears some of it by itself. It only touches caches: copies of downloaded packages and build files that the tools make again when they need them.

There was a rule that stopped this. If three cleanups in a row freed less than one percent of the disk, the server decided that cleaning did not help. From then on it only wrote down what it could clear, and it cleared nothing until the disk had plenty of space again. On a big disk one percent is about ten gigabytes, and a cache of four never reaches that. So the cleaning stopped exactly on the machine that stayed full.

A later repair allowed one extra attempt for each shortage. On 21 December that attempt came while npm was busy, so it cleared nothing, and it counted all the same.

Both rules are gone now. The server cleans again whenever it is due: not more often than every six hours, and never while npm or Xcode is working. The notice still says when cleaning is not enough, so that a person or an agent looks for space elsewhere.

To undo the change, revert it; nothing is stored differently.

## Notes added to the memory file survive the next export

An Instar agent has a memory file that it reads when it starts. Most of that file is written by a program: every six hours it takes what is stored in the agent's memory database and writes the file fresh.

Other parts of the agent also write into this file. After a day's work a job may add a line such as "check the lease before a restart" at the end. The program did not know that. It threw the old file away and wrote its own, and the line was gone.

Now the program looks at the old file first. The part it made itself ends with a fixed line, "Auto-generated from SemanticMemory". Everything below that line was written by somebody else, so it is copied into the new file. A file without that line was written by hand, and all of it is kept.

One kind of line is still removed: short automatic pointers to notes that each have a file of their own. Up to 480 of them arrive in a day, and the file would grow without end.

A line typed into the middle of the generated part is still replaced. New lines belong at the end. To undo the change, revert it; nothing is stored differently.

## The held reply test allows a second pass

Sometimes a reply to a person cannot be sent at once. The program keeps it and tries again later, also after a restart. It looks through the kept replies again and again. If one look skips a reply, the next look finds it.

One of our tests plays this through: a reply is held, the server restarts, and the reply must then arrive once, with the right formatting. After the restart the test asked for exactly one look and expected that this one had sent the reply.

On a busy machine that single look sometimes skipped the reply. The test was red, on 18 and on 19 December, and the whole file had to run again. The second run was green both times.

The program does not promise that the first look is enough. It promises that it keeps looking. So the test now repeats the look until the reply is sent, for at most half a minute. A smaller test of the same part has worked this way since November.

Everything else is checked as before: the reply arrives exactly once, with the right text, and a further look sends nothing more. Nothing in the product changes.
