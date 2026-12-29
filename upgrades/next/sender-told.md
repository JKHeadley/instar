# The sender of a letter that was given up is told, also when the server restarts in between

## What Changed

A letter was given up while its sender slept. The server restarts. When the sender runs, it gets the notice once. At the next start nothing more is said about this letter.

## What to Tell Your User

When a message between agents cannot be delivered, the sending agent now hears of it even if the server restarts in between.

## Summary of New Capabilities

None. This is a correction.

## Evidence

When a letter between agents cannot be delivered, its sender is told. If the sender does not run at that moment, or several letters fail within a minute, the notice waits, and a mark on the letter says so, for the case that the server restarts first. A letter that is given up lies in another folder, and there the mark was never written. After a restart nobody knew of the waiting notice, and the sender never heard of the loss. One case gives up two letters, one with a waiting notice and one without a mark, starts the server parts anew on the same folder twice, and finds exactly one notice, for the right letter. It then lists a letter that has no mark yet, as after a stop in between, and its sender is told too. A second check holds the two lines in the server. On the release this change is built on, its two test files and two checks over the whole code pass, 57 cases on Linux. On the release before it, with the same lines, no case failed in 182 test files on Linux and 16 on a Mac, one of which only runs there. Without the change exactly two cases fail, the one that restarts the server parts and the one that holds the two lines. Types of the whole program are green. The session of the sender is a stand-in in this case.
