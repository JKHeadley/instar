<!-- bump: patch -->
## What Changed
Only one answer at a time works on a session's account-owner screen. Before, two waits watching the same starting session could both try to answer it at once.

## Why
A reproduction on 14 Dec showed two waits answering one screen together. The second one read the screens the first was moving through, gave up, and raised a false alarm saying no Enter was sent.

## What Stays the Same
A single wait answers the screen exactly as before. A second wait that finds an answer already running leaves the screen alone and looks again on its next check.

## What to Tell Your User
Nothing changes for them; a false warning about a session stuck at its account screen no longer appears.

## Summary of New Capabilities
The account-owner screen answer is held per session, not per wait.

## Evidence
Unit tests in tests/unit/session-manager-account-owner-dialog.test.ts: two waits started together on one session give exactly one answer and no alarm, and the second wait then sends nothing; the hold is released when an answer ends, even on a throw, and a hold on another session does not block this one.
