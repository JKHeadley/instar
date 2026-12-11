# Side-effects review — the agent's launchd job runs as ProcessType Interactive

**Date:** 2026-12-11
**Author:** Echo, Echo Bugs

**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: the Studio server answered health in 8 to 34 s or not at all from 10:56 PT 11 Dec while a main verify ran as an Interactive launchd job and the agent job had no ProcessType; the lifeline restarted it twice with no cure — surface: macOS launchd plist for the agent (setup template and PostUpdateMigrator)

## Summary

installMacOSLaunchAgent's template gains ProcessType Interactive. PostUpdateMigrator gains migrateLaunchdProcessType: on darwin it reads ~/Library/LaunchAgents/ai.instar.<project>.plist, and when that plist names no ProcessType it inserts the key at the top-level dict, keeps a .bak copy, and writes through the same recovery autostart update as migrateLaunchdProcessCeiling. It never reloads launchd. Two pure helpers (readLaunchdProcessType, addLaunchdInteractiveProcessType) do the reading and the add-only insert.

## 1. Over-block

None. Nothing is gated or refused.

## 2. Under-block

None.

## 3. Other readers and the harm check (the run must not starve in turn)

The 10 Nov measurement (localVerify/launchdSpawn.ts): on the 16-core Studio the four efficiency cores were fully busy while the twelve performance cores sat near 30 percent; a fixed loop took 12.6 s from a session and 1.2 s from an Interactive job. With this change the agent server and the processes it starts (the tmux server when the agent starts it, and the sessions in it) share the performance cores with verify lanes instead of being confined to the four efficiency cores. The server is one node process, about one core at most. Sessions mostly wait on the network. In the measurement the performance cores were about 70 percent idle, so the run keeps most of them. The cost to watch after install is run duration on the lead; if it grows, the lever is the run's worker count, not taking the lead off the fast cores. The efficiency cores still take background work.

Limits stated plainly:
- Launchd reads ProcessType only when it loads the job. An update writes the key but the running job keeps its class until the next login, reboot or job reload. Reloading here would restart the running agent in the middle of an update, so it is not done (same rule as the process ceiling migration).
- tmux runs one shared server per user socket. Sessions and the server session take the class of whichever launchd job started that tmux server. On the Studio today it was started 6 Dec by another agent's job, so the effect there depends on every agent having the key, which this migration gives them, and on the next boot.

## 4. External surfaces and data

Only the user's own LaunchAgents plist. No secret is read or written. The .bak copy holds the same content as the plist it replaces.

## 5. Rollback

Revert the commit. On a machine already migrated, delete the two ProcessType lines from the plist (or restore the .bak) and the job returns to the default class at its next load.

## Class-Closure Declaration

Not applicable to unbounded-self-action: no restart, retry, spawn or notify path is added. The migration runs once per update and is add-only and idempotent.

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 ~11:41 PT: CONCUR. Checked: the insert lands only at the top-level dict and leaves any other shape untouched; add-only and idempotent, never clobbers an operator value; the recovery autostart update and its ownership digest hold, including when the ceiling migration runs first in the same update; no test reaches the host launchd or the real LaunchAgents folder (HOME and os.homedir redirected, VITEST refuses loads, and launchctl is mocked); no test snapshots the plist; the harm check and limits are stated honestly. One non-blocking note, applied: Apple documents no ProcessType as Standard, so the efficiency-core claim is worded as the 10 Nov measurement.
