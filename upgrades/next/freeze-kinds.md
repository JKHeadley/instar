# The note about a standstill also says what kind of waiting it was

## What Changed

When the server stands still for a second or more, it writes one line that says what ran and how long the main thread computed. If it computed for only a part of the time, the line could not say why. It now also gives two counts of the system for that stretch: how often the process was interrupted, and how often memory had to be read back from the disk. Many interruptions point to a processor that others were using. Few of both point to a wait for a lock, a disk or another program.

## What to Tell Your User

When I stand still for a moment, I can now better tell whether the computer was too busy or whether I was waiting for something.

## Summary of New Capabilities

The freeze line in the log and the entries under `eventLoop.recentFreezes` hold two more counts: `process interrupted` and `memory read back`.

## Evidence

Tried on a busy computer: 1.3 seconds of computing, of which the thread got 1.1, were interrupted 1,514 times; 1.3 seconds of pure waiting, 3 times. Reading the counts takes about half a microsecond, ten times a second. Both counts cover the whole process with its other threads, and up to a tenth of a second before the standstill, so they are a hint and no proof. Where the system does not count, the line leaves them out.
