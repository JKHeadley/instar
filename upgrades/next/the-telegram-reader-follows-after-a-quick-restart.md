# The Telegram reader also follows an update after a quick restart

## What Changed

The Telegram reader now also starts itself anew after an update when the server was back very quickly.

## What to Tell Your User

When Instar has been updated, the part that reads your Telegram messages follows by itself, also when the update went very fast. You notice nothing of it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation that follows the one that brings it: on two machines the reader runs the new version without a hand. The new case runs the real watcher of the server and the real check of the reader, with a server that is healthy at every look. On the code before, the reader never starts anew; with the change it does so once, ten minutes after the restart and not earlier. The cases that were there before still pass: never while a message is taken, waits or was just handed on, and anew when the server restarts.
