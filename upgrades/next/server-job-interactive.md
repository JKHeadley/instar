<!-- bump: patch -->
## What Changed

On macOS the agent's launchd job (ai.instar.<agent>) now carries ProcessType Interactive. Measured on a Mac Studio, a launchd job without a ProcessType ran at priority 20 on the efficiency cores, and so did everything it started (Apple documents the default as Standard; the measurement is what this change rests on). Local Verify runs have started as their own Interactive jobs on the performance cores since #3066, so on a machine that was both the lead and running a verify, the agent server waited behind its own run. On the Studio on 11 Dec health answers took 8 to 34 seconds and the lifeline restarted the server twice without curing it. The setup template now writes the key for new agents, and an update adds it to an existing agent's plist when the plist names no ProcessType. A plist that already names one is left alone. Launchd reads the key when it loads the job, so it takes effect at the next login or reboot, not at this update. On a Mac where several agents share one tmux server, sessions take the class of the job that started that tmux server.

## What to Tell Your User

On a Mac, your agent can now use the fast processor cores instead of only the slow ones. Before this, when the agent ran its own test checks on the same Mac, the checks got the fast cores and the agent itself could become very slow to answer. This takes effect after the Mac next restarts or you next sign in.

## Summary of New Capabilities

The macOS launchd job for an agent runs as ProcessType Interactive (new installs, and added on update to existing plists that name no ProcessType).

## Evidence

Studio, 11 Dec 2026 from 10:56 PT: health unanswered or 8 to 34 s; the server log shows the event loop held 10 to 21 s at a time by 51 to 150 short synchronous tmux and ps calls (about 100 ms each); one-minute load 110 to 125 on 16 cores; the lifeline force-restarted the server at 11:05 and about 11:23, after 30 failed checks each, and the new process stalled the same way. A main verify run (runVerifyMain, 6 vitest workers) was running as an Interactive launchd job. The agent job ai.instar.echo had no ProcessType. The 10 Nov measurement in localVerify/launchdSpawn.ts: a fixed CPU loop took 12.6 s from a session and 1.2 s from an Interactive launchd job. Unit tests cover the generated plist carrying the key, the migration adding it once and leaving an operator's value alone, and no launchd call from either path.
