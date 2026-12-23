# A program that has already ended no longer counts as work

## What Changed

Instar does not restart, move or close a conversation while a program is working under it. It also counted programs that had already ended but were still listed by the system, because the program that started them never collected them. Such an entry stays for as long as that program runs, so the conversation looked busy all that time. These entries are no longer counted, on Linux and on macOS. Running programs are judged as before.

## What to Tell Your User

If a conversation looked busy although nothing was running in it, I can now restart it or move it to another account in the normal way.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22 a Codex conversation on a Windows computer that had never started was refused its automatic restart as busy. The only unknown entry under it was a PowerShell process that had already ended, listed since three seconds after Codex started, almost five hours before. The installed check, given the same process tree, says busy with that entry and idle without it. With this change it says idle. The change has not yet run on that computer.
