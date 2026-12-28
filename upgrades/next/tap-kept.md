# A restart no longer forgets what the owner tapped while pairing

## What Changed

Before: after a restart the advance tap was gone, and an open question answered "expired". After: the pairing finishes by itself, and an open question comes once more: "I restarted, so the buttons of my earlier question no longer work. Here it is again."

## What to Tell Your User

If I restart while you are pairing me with another agent, I remember that you said it is one of yours. If I had asked you to finish, I ask once more, because the old buttons no longer work.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The owner can say in advance "It's one of my agents", so that the pairing finishes by itself. The server kept that tap only in memory. After a restart it was gone, and the owner was asked after all. The buttons of a "Finish" question that was already open died with the same restart: a tap answered "expired", and the question did not come again in Telegram. New versions are installed several times a day, so an owner in the middle of a pairing can meet this. New: tests/unit/threadline/pairing-tap-after-restart.test.ts (the kept tap, everything that must allow nothing, the repeated question, a decision during the minute of waiting, a second agent, an old button, a failed save, a failed send, and the file editor), one case through the real routes in tests/integration/pairing-invite-telegram-routes.test.ts, and one with two real agents and a real relay in tests/e2e/threadline/pairing-handshake-production-path.test.ts (tap, restart, accept, finished by itself). On the code before this change exactly the 9 new cases that need it fail, 243 of 252 pass. One of the nine stops before its own check: a tap on a repeated question cannot be tried where no question is repeated. With the change, joined with main of 2026-12-27, no case fails: 253 test files on one machine with 3965 of 3968, and the 12 files that need a Mac on a Mac. The 3 others need a speech program that the first machine lacks, so they were skipped there. The case named above passes there on its own check. Types of the whole program are green, and all 58 lint steps passed. The two agents of the full case run on one computer with a recorder in place of Telegram. No real pairing was used. The approved design document of the pairing by link is not changed here: its sentence that the tap is kept in memory only is out of date with this change, and the document needs its own approval.
