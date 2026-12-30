# The question before a letter is typed no longer stops the server

## What Changed

The server no longer stands still while it checks a session before typing a letter into it. Pages and messages wait less when many letters are on their way.

## What to Tell Your User

Your pages wait a little less when many letters pass between sessions. How and when a letter is delivered stays the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The server's own record of blocking calls, 28 December 2026, 08:14 to 15:59: 10.5 milliseconds for one call to tmux on the way of a letter. The question is one of three such calls for each letter, so about a third of that time goes away; the share is taken from the code and not measured singly. In a private tmux the same question took 1.3 milliseconds of the server's time when asked this way.
