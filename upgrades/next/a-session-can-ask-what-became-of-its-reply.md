# A session can ask what became of its reply after a broken connection

## What Changed

After a broken connection the program finds out what became of a Telegram reply, instead of the session sending it a second time.

## What to Tell Your User

You should no longer get the same Telegram answer twice when a connection broke while it was being sent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two of two trial rounds on a test agent on 27 December 2026 ended with a second copy, 68 and 108 seconds later. One case breaks the connection during a reply and shows that the script then prints the true answer after a single sending. The new cases fail without the change.
