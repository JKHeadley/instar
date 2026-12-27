# An agent whose letter ended undelivered is told, also when it slept

## What Changed

Before: a letter closed at a restart ended in silence, and so did every notice for a sender that was not running. After: the sender reads one notice with the subject, the receiver and the reason. A sender that runs is told at once, as before.

## What to Tell Your User

When a message from one of my sessions to another is never delivered, the session that wrote it now hears of it and can act.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-27 a restart of the server closed letters between sessions that had never been typed. The server marked them as failed, but none of the senders was told; they were found by hand and asked for again. A notice for a sender that is not running at that moment was thrown away as well. One new case each in tests/unit/messages-reach-renamed-sessions.test.ts (a sleeping sender is told when it runs again, not in the minute it starts, and never after eight hours) and in tests/unit/earlier-session-closeout-cmt2795.test.ts (the sender of a closed letter is told once), and the wiring of the server in tests/e2e/codex-never-started-alive-cmt2795.test.ts. On the code before this change exactly the 3 new cases fail, on what they check; the 47 others of the three changed test files pass. With the change, joined with main of 2026-12-27, all 50 pass, the ratchets 130 of 130, and altogether 127 test files with 1960 of 1963. The 3 others need a speech program that the test machine lacks, so they were skipped there. Types of the whole program are green, and all 58 lint steps passed. The cases use the real notifier with a stand-in for the terminal and the clock. The first real closed letter follows after the installation.
