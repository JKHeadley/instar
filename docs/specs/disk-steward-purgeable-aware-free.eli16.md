# Disk Steward: count space macOS frees by itself (plain-English overview)

## What this change is
Every Mac keeps some disk space in a "purgeable" state. Local Time Machine snapshots and system caches sit on the disk, but macOS deletes them the moment something needs the room. The usual free-space number (the one `df` and Node's statfs give) does not count that space. So a Mac can look nearly full when it is not.

That happened on the M5 on 6 December. The plain number said 48 GB free, just under the 5% floor. The Disk Steward marked the machine critical, and the app refused photo and file uploads. At the same moment macOS itself said about 200 GB was available for important use.

This change lets the Disk Steward and the app upload floor ask macOS for that "available for important use" number instead.

## What already exists
- The Disk Steward reads free space and turns it into a level (ok, low, critical).
- The app media store refuses uploads below a floor (5% of the disk or 2 GiB, whichever is more).
- Both read plain statfs today.

## What is new
- One small reader, `readFreeSpace()`, used by both.
- On macOS it asks the system for the important-usage figure in the background, at most one question at a time per disk, and keeps the answer for ten minutes. No caller ever waits for it.
- If there is no good answer (not a Mac, the first call, a failed or slow question, a stale answer, or a number larger than the disk), it uses the plain figure, exactly as before.
- The status page shows both numbers and says which one it used.

## Safeguards in plain terms
- Anything that decides whether a big test run may start still uses the plain number. A run must never fail halfway because macOS had not freed the space yet. That rule stays until there is proof macOS frees space fast enough.
- Other operating systems are unchanged.
- Nothing is deleted or moved by this change. It only changes which number is read.

## What the reader needs to decide
Nothing. This is a small, reversible correction: reverting the commit restores the old reading exactly.
