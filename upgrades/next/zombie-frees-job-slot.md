# A finished job gives its place back even when its process was not collected

## What Changed

A scheduled job takes one of a few places. When its terminal is dead but reports neither an exit status nor a signal, the server asks whether the process still exists. A process that has ended but was not collected by its parent (a zombie) still answers that question, so the place stayed taken without a limit. The server now also asks for the process state and counts a zombie as ended. Everything else is judged as before.

## What to Tell Your User

Scheduled jobs no longer stop starting because an old, finished job still holds its place.

## Summary of New Capabilities

None. The existing check knows one more state.

## Evidence

One report from a Linux machine (WSL2) on 1.3.2359, 22 December 2026: 12 job sessions in six episodes, each with a dead terminal and a process in state Zs. The report does not say which exit status the terminal gave, so it is likely, not proven, that this was its cause. Shown on 25 December: signal 0 reaches a real zombie without an error. The new test makes a real zombie and is red without the change. Not yet observed on a running machine.
