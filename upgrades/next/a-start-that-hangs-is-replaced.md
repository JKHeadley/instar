# A server that hangs in its start is replaced after five minutes

## What Changed

A server that hangs in its start is replaced after five minutes, and an end signal ends it.

## What to Tell Your User

If the server gets stuck while starting, it is replaced after about five minutes instead of thirty.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: that the lifeline of each machine has been started anew, so that the watching part is in use, and that no healthy start was replaced. The tests let an invented start answer at once with the same step: after five minutes it is replaced, inside and outside the time allowed for a start, once per episode. A start that moves on, answers late or misses an answer is left alone. One case asks the real start page of the server through the real probe. One case sends the end signal to the lock during the start and after the orderly shutdown has taken over. In a trial outside the tests, an invented program that ignores the end signal was gone one second after its terminal session was ended, which is how the supervisor replaces a server.
