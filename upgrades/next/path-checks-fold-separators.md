# Path checks fold separators in one more place

## What Changed

A check in the file routes now gives the same answer for the same path, whichever separator the operating system writes. On macOS and Linux every answer is the same as before.

## What to Tell Your User

You need do nothing. On Windows the file checks of your agent now follow the same rules as on a Mac.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: Claude Builder Four, by 9 January at 18:00 Pacific, has the installed function read once on a real Windows computer with invented names. It is written in the list of looks of that session. Two new cases fail without the change, each on its comparison. One goes through every entry of the list with the path rules of Windows, for reading and for writing, and holds that an ordinary file is still allowed. The other asks a running server on three routes. The cases that existed are unchanged. The tests use the path rules of Windows on a Mac; no test ran on a Windows computer.
