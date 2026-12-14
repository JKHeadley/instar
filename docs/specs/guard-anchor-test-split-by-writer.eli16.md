# The slowest guard test file is split into three, one per guard writer

## What this is

instar ships a safety guard that refuses destructive shell commands, such as deleting the root folder or force-pushing over history. The guard is written to an agent's machine by three different code paths: the copy a new agent gets at setup, the copy every update installs, and the template file. A test file checks that all three copies refuse the dangerous commands and allow the harmless ones. It runs a few hundred real shell calls for each copy.

That one file is the slowest unit test file in the suite: between 251 and 310 seconds in six recent timing reports. The test runner gives each file to one worker, so this file alone keeps one worker busy for about five minutes, while the rest of the unit run spreads across the others. The unit run is the longest part of a full check on the test machine, and the full check is what every change waits for before it lands.

## What changes

The file becomes three files, one per writer. Each has its own temporary folder, so the three can run in different workers at the same time without touching each other's files. The tables of commands, the fixture that writes a guard, and the per-writer checks move into one shared helper, so no case is copied three times. The few checks that look at all three writers together, or at shared source code, run once, in the template file.

## What does not change

Every case is kept, and every real shell call is kept. Test names stay as they were, writer by writer. The guard itself, and all product code, are untouched.

## How we know it helps

The rule for this work is a measured gain, not a guessed one. The test machine runs one baseline and one matched run with the same parent commit, the same number of workers and the same other load, and compares the wall time and the sum of file times. If the elapsed time does not improve, or contention rises, the split is dropped rather than landed.

## Decision for the reader

Nothing to decide. It is a tests-only change, and it can be undone with one revert.
