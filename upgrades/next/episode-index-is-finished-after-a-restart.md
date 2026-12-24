# After a restart the reading of old episodes is finished in the background

## What Changed

After a restart the agent reads its old episodes in the background. It used to give up after two minutes, even while the reading went well. It now gives up only when no file has been read for two minutes.

## What to Tell Your User

On an agent with a long history, the first searches after a restart no longer make everything else wait for several seconds. In the first minutes after a restart your agent may remember fewer old episodes than usual, until the reading is done.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On one server with 20,308 episodes the reading was given up at both starts of 24 December 2026, and later searches stopped the server for 4.4 and 5.2 seconds. A new test lets the reading take 60 times its limit and checks that it is finished and that the next search reads no file.
