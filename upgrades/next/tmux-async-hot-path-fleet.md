<!-- bump: patch -->

## What Changed

The server's regular check of its tmux sessions no longer freezes the server while it waits for tmux. This was live on development agents only and is now on for every agent. In that check each tmux call is limited to 9 seconds, and an unclear or slow answer keeps the session instead of ending it. A missing `monitoring.tmuxResilience.asyncHotPath.enabled` now counts as on; nothing is written to your config. An explicit `false` turns it off for one agent after a restart, and updates no longer remove a saved `false`.

The "restart sessions" command ends a session only when tmux clearly says it is gone, with the switch on or off; before, one slow answer could have ended a live session. Sessions it cannot check are left running. The reply says how many, and counts a session as cleaned up only when ending it worked.

The guard that runs after a detected wake, the in-flight marker and the slow-tmux notice stay on development agents only. On the maturation ladder, the harm line for this feature now counts "session dead" verdicts graded wrong (at most 0) instead of failed tmux calls, because a failed call keeps the session.

## What to Tell Your User

I should stay reachable when the program that runs my sessions gets slow. Before, one slow answer from it could freeze me for several seconds and make the dashboard show me as disconnected. In my regular check, a slow answer no longer makes me treat a working session as finished.

## Summary of New Capabilities

Non-blocking tmux session checks are on for every agent by default. Way back for one agent: `monitoring.tmuxResilience.asyncHotPath.enabled: false`, then a restart.

## Evidence

One development agent on one fast Mac, 24 November to 22 December 2026: 7,032 "session dead" verdicts were compared with each session's own model calls, and none was found wrong. 303 could not be decided, and of 125 Codex verdicts 123 had no usable record. That is "none found wrong", not "proven right". For Codex it rests on the code: in the liveness check the new path calls a session dead only where the old one would too. No slow or small machine was measured, and no claim is made about false wake detections.
