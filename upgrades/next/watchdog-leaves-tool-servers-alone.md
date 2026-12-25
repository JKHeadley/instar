# The watchdog leaves tool servers alone

## What Changed

The session watchdog took some tool servers and the Swift language server for stuck commands and interrupted them. It now leaves them alone.

## What to Tell Your User

Your agent no longer loses some of its tools in the middle of a session.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Five reports (4cf8f86c, 32bb87ec, aab41aa8, 9b981f48 and ea74570d), received between 18 and 24 December 2026. New cases cover the four file endings and the language server. A test file with a similar name and an ordinary hung command are still judged.
