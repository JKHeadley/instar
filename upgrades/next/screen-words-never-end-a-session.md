# Words on the screen no longer end a session

## What Changed

A session is no longer ended because one of three standard phrases stands on its screen.

## What to Tell Your User

Your agent could lose a working session only because it read or wrote one of three ordinary phrases. That is over. You need to do nothing. If you wrote a list of your own, it stays and works as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On a real tmux, for a stand-in of each of the three programs: with the old list the session is ended by the phrases, with the empty list it goes on; a program that ended is noticed with an empty list while its pane is still open. The update empties exactly the old list, once, and leaves five changed lists and all other settings alone. All ways to set up an agent write an empty list. On a real terminal a session that shows the phrases goes on, a program that ended is noticed, and a list of your own still ends a session.
