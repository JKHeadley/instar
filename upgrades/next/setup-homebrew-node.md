# Setup finds Node without starting Homebrew

## What Changed

Check the Node link under the configured Homebrew prefix and the three standard installation directories.

## What to Tell Your User

Agent setup can find Node without starting Homebrew. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One observed lookup took three seconds and downloaded 4.6 MB. A full run triggered five downloads. The next full run after installation will be checked for those requests. Looking for Node could cause Homebrew to download its package index even when it had never installed Node.
