# The watchdog reads the process table once per round

## What Changed

Every 30 seconds the session watchdog looks for stuck commands in each running session. For every session it started three to six small programs to read the list of terminals and the list of processes, although all sessions need the same two lists. It now reads them once per round and uses them for all sessions, for at most five seconds. Before it interrupts anything it reads again, as before.

## What to Tell Your User

Nothing changes in how you use me. With many sessions open I have a little less to do in the background.

## Summary of New Capabilities

None. This is a correction of an existing check.

## Evidence

On 24 December 2026 one agent's server had 24 running sessions, which meant 72 to 144 program starts every 30 seconds from this check alone (calculated from the code). Between 06:08 and 13:04 PT the same server froze 331 times, 630 seconds in all. In a 56-second look at the running server, 17 percent of the time its main thread spent inside the operating system went into starting programs; in a shorter look 40 percent. How much of that came from this check was not measured.
