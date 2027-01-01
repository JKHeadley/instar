# An iMessage written while the session is starting is answered too

## What Changed

A person asks to have the ferns watered. The session starts. Ten seconds later they write that the lemon tree needs water too. The session starts with the first message and then reads the second one.

## What to Tell Your User

If you send two iMessages in a row, the second one is answered too, even while the agent is still starting.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The first iMessage of a person starts a session, and that takes a while. What the same person wrote in that time was skipped with one line in the log and never came again. The person saw both messages as sent and got an answer to the first only. No real case is known; the test shows it every time. Eight cases with the real message reader, adapter and routing on an invented message database: written before the start, during it, several in order, the same one seen twice, a start that fails, one that cannot be typed, two people at once, and one after the start. On the release this change is built on, 130 test files ran on Linux: 2072 cases, none failed; 3 of them were left out by the test itself, all about voice notes, which this change does not touch. Twelve of these files need a Mac to run in full; they ran there too, 437 cases, none failed. The new test file and the four other iMessage files, 76 cases, also passed joined with the main line of that evening. Without the change, with nothing but the function made reachable for the test, exactly 6 of the 8 new cases fail; the two that must hold already today pass. Types of the whole program are green. The session is a stand-in, and the people and messages are invented. No real iMessage was sent, and the whole way with a real one is not yet tried.
