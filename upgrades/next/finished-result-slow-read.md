<!-- bump: patch -->

## What Changed

When another machine has finished testing a change, this machine first asks the code host whether the change is still open. It stopped listening after 6 seconds, so on a slow connection it never heard the answer and the finished result was not taken in. It now listens for as long as the question itself may take, 30 seconds.

## What to Tell Your User

On a slow internet connection, a change that had already passed its tests on my other machine could sit there for many minutes, and that machine stood idle. I now wait long enough to hear the answer.

## Summary of New Capabilities

A finished result from another test machine is taken in on a slow connection too.
