# The designs say that a test run its machine no longer knows is no fault of the machine

## What Changed

Three design documents of the test line now say what the program does since #5688 when a machine no longer knows a test run: two such answers, an accepted cancellation and an empty place, and no failure is counted.

## What to Tell Your User

Nothing changes for you. Only the design documents of the test line were brought up to date.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The notes were compared line by line with the program on main on 30 December 2026: the two answers in a row, the cancellation, the empty place, the unchanged lead, and the order of the checks. Six documents change, with no program line. A session that did not write the notes read them against the program and passed them. The tests that read the design documents and the docs folder run on the change. No new test is written: no realistic fault of the program is touched, and the sum over the text of the design already shows when it changes without a renewed look at related work.
