<!-- bump: patch -->
## What Changed
Conversations that move to another subscription account start again instead of quitting on their own. The latest Claude Code shows its "This session belongs to another account" screen with slightly different lettering, and the agent no longer took it for a ready prompt. It now recognises that screen in any lettering, and never types into it.

## Why
Since the Claude Code update on 14 Dec, every conversation resumed under a different account quit within seconds of starting, and the person saw it go quiet or restart.

## What Stays the Same
How the screen is answered does not change: the agent still chooses the same option it chose before the update. No conversation is copied anywhere it was not copied before.

## What to Tell Your User
Conversations that had been stopping right after a move between accounts now start normally once this update is installed.

## Summary of New Capabilities
The account-ownership screen is recognised whatever its lettering, and if its wording changes again the agent still waits instead of typing into it.

## Evidence
Unit tests in tests/unit/account-owner-dialog.test.ts, built on the screen captured from a session that died this way on 14 Dec: the screen is read and answered as before, it is never treated as ready, a screen with any other footer is still never treated as ready, and a screen scrolled up under a ready prompt or a sentence that only quotes the headline does not block a ready session.
