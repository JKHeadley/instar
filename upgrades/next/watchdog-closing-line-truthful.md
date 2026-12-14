<!-- bump: patch -->

## What Changed

The fleet watchdog's last log line for each run no longer says "all healthy" when agents failed their check and were not reloaded. It now says, for example, "2 checked, 0 reloaded, 1 still failing". A reload counts only when the modern bootstrap command succeeded and launchd then lists the job; the legacy load command still runs as a fallback but never counts, because it reports success even when it does nothing; before, a refused reload was still logged as reloaded, most sites counted it as recovered, and two sites cleared the agent's failure count. A refused reload now logs "RELOAD-FAILED" and the agent stays failing. A pending restart request is kept when the restart did not happen. "Reloaded" means launchd registered the job anew, not that the agent was checked healthy afterwards. A dry run over an agent that is not loaded now reports it as still failing instead of "all healthy".

## What to Tell Your User

Nothing to do. If you or an agent reads the watchdog log, its last line for each run now says how many agents are still failing.

## Summary of New Capabilities

None; a fix to the watchdog's own counting and log line.

## Evidence

tests/unit/watchdog-closing-line.test.ts runs the real template's main loop over two agents in sixteen situations (all passing; probe failures with and without a fix; both reload commands refused; bootstrap refused but load accepted; crash-looping with no fix, a fix, and a refused reload; not loaded with an accepted reload, a refused one, a load that exits 0 but registers nothing, and a dry run; a stop and reload that silently do nothing for a bind failure, a crash loop and a stale restart signal; a stale restart signal that works) and calls the bind-failure handler on its own. On the old file twelve of the sixteen loop situations print a line that is not true ("all healthy" or "1 recovered" for a refused reload).
