# WSL desktop companion: find the interop socket before calling Windows — plain overview

## What this is

Some agents run on a Windows PC inside WSL, the Linux environment built into Windows. To let other machines see and control that PC's desktop, the agent server installs a small Windows helper (the desktop companion) every time it starts. To do that, it has to start Windows programs such as cmd.exe and powershell.exe from inside Linux.

WSL only lets a Linux program start a Windows program when a setting called WSL_INTEROP points at a special connection file (a socket) that WSL creates under /run/WSL. A normal WSL terminal window has that setting. A background service started by systemd does not. On the Mama PC, the agent server runs as exactly that kind of background service, so its very first Windows call failed in a few milliseconds, the server switched remote desktop off, and the Studio's check of that desktop answered "could not check".

## What changes

- A small new helper looks in /run/WSL for sockets named like "1234_interop", keeps only those whose process (1234) is still running, picks the newest, and sets WSL_INTEROP to it. If the setting already points at a working socket it is left alone. It never throws and reads at most 64 directory entries.
- The server calls it right before installing the companion. Right after a reboot the socket may not exist yet, so the server checks again once a second for up to 20 seconds, logging one line while it waits. Because the server sets it for itself, every later Windows call it makes also works.
- The installer calls the same helper before its first Windows call, so it also works when run on its own.
- If there is still no socket, the failure gets a clear name, "wsl-interop-unavailable", instead of the vague "installer-process-failed". A failed cmd.exe call for any other reason is named "windows-command-failed". Only these fixed names leave the machine, never paths.

## Safeguards

Nothing here blocks or allows anything new; it only repairs a missing setting and names failures better. Remote desktop stays opt-in exactly as before. Rolling back is a plain revert.
