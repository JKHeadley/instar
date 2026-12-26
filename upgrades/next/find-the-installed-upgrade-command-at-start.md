# The upgrade reminder finds the installed program when the session starts

## What Changed

The reminder now shows how to run the installed program directly when both required files are available. Existing agents receive the script on update.

## What to Tell Your User

You do not need to install anything or change your terminal settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 20 December 2026 described an acknowledgment that failed in a scheduled session because a command available in an ordinary terminal was missing there. Two cases use a simulated installation in a folder with spaces, a dollar sign and an apostrophe. They check the command after an update, the same script copied to another home and the original instruction when the installation is absent. One case has an empty program search path and the other has an ordinary one. Two cases are expected to fail without the change.
