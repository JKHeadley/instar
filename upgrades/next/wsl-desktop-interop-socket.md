<!-- bump: patch -->

## What Changed

On a Windows PC running the agent inside WSL, the Windows remote desktop companion now installs when the agent server runs as a systemd user service. A systemd user service starts without the WSL_INTEROP setting that lets a WSL program start a Windows program, so the installer's first Windows call (cmd.exe, to find the Windows user folder) failed in about 9 ms, the server turned remote desktop off for that run, and other machines checking the desktop got "could not check". The server and the installer now find the live WSL interop socket under /run/WSL (the newest one whose owning process is still running) and set WSL_INTEROP to it before any Windows call. At WSL boot the socket can appear a few seconds after the service starts, so the server waits for it, once a second, for at most 20 seconds before running the installer. If no socket appears, the failure is now named "wsl-interop-unavailable" instead of the generic "installer-process-failed", and any other failed cmd.exe call is named "windows-command-failed".

## What to Tell Your User

If the agent runs on a Windows PC through WSL, remote desktop to that PC now comes up after a restart or reboot without anyone opening a WSL window first.

## Summary of New Capabilities

None. A fix to the existing Windows desktop companion install at server start.

## Evidence

Verified on the Mama PC (WSL) on 2026-11-29 at 14:16 and 14:18 PT by the machine stewardship session: inside the Echo systemd user service WSL_INTEROP was unset, and `cmd.exe /c echo %LOCALAPPDATA%` exited 1 in about 9 ms; the boot diagnostic read phase=preflight, code=installer-process-failed, and the Studio's peer desktop check got HTTP 503. In the same kind of temporary systemd unit with WSL_INTEROP set to the newest PID-shaped socket under /run/WSL, cmd.exe succeeded in 41 ms. New unit tests use real unix sockets in a temp directory: an existing socket is kept, the newest live socket is chosen, a socket whose process is gone is ignored, regular files and non-PID names are ignored, a missing or unreadable directory reports unavailable without throwing, a socket that appears after a delay is picked up with one wait log line, and the wait gives up after 20 tries. The classifier tests cover both new codes and that no path leaks into the result.
