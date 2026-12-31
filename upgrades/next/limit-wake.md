# A session stopped by its usage limit goes on when the limit is over

## What Changed

A session is halfway through a long task when its usage limit is reached. The limit ends in the night. The session gets the line "The usage limit is over, please go on." and goes on. It gets that line once for this limit.

## What to Tell Your User

If a usage limit stops your agent in the middle of its work in an Antigravity session, it now goes on by itself when the limit is over.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A session that hits its usage limit in the middle of its work stops and waits. When the limit is over, nobody tells it. It stands still until somebody writes to it. Seen: one session stood still for hours after its limit had ended. Eleven cases with the real session manager and real log files with invented contents: the line comes once; it comes after a restart too; an old limit read again does not count as new; a limit that comes back at once does not bring a line every minute; a line that was not taken is tried again; nothing while paused, while the pause cannot be read, while a menu is open, while the account is still at its limit, or when the session has worked since; several sessions one after the other. Without the change exactly 8 of the 11 new cases fail; the three that must hold already today pass: worked since, still at the limit, never at a limit. With the change all 11 pass. On the release this change is built on, 145 test files ran on Linux: 2357 cases, none failed; 3 of them were left out by the test itself, all about voice notes, which this change does not touch. Types of the whole program are green. Seen with the real program: typed text wakes an Antigravity session after its usage limit is over (28 December 2026; its own log shows the turn). Not yet seen: that our program sends the line at the right moment. The first real case after the installation is read and recorded.
