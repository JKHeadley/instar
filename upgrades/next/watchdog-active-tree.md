<!-- bump: patch -->
## What Changed
The session watchdog no longer stops a long-running command that is visibly still working. Before it asks its judge whether a long command is stuck, and before its two-hour hard limit, it now checks the command's process tree. If the tree started a new process, or used CPU, since the watchdog's previous look (every 30 seconds), the command is treated as working and left alone. The protection lasts up to six hours from the command's own start, so a runaway that keeps busy forever is still stopped. Commands that are quiet and idle are judged exactly as before, and a hung command running under a busy one is still found.

## What to Tell Your User
Your agent's long background loops (watching tests, polling other machines) were being cut off at the two-hour mark even while they were plainly doing work, and restarting them could leave doubled copies running. The watchdog now looks at whether a command is actually doing anything before it stops it. You do not need to do anything.

## Summary of New Capabilities
No new capability. The existing stuck-command check now uses process activity as evidence of work.

## Evidence
On 12 Dec 2026 the watchdog stopped the test line's lane runner at 2 h 0 m 1 s (`bash q4.sh`: its shell idle in `wait` while its two lane loops started ssh and screen-watch children every minute; its pane showed nothing because the loops wrote to files). It stopped the same shape at 07:06, 07:09 and 07:26 PT. Unit tests cover both sides: a command past the two-hour limit whose tree started a process is not judged, the same command with an unchanged tree is, CPU growth spares and flat CPU does not, a command past six hours is judged even when active, and a hung child below an active parent is still judged.
