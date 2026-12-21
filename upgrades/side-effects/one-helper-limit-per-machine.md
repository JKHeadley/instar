# One helper limit per machine side effects

**Change class:** correction — corrects: observed: an agent with a smaller limit refused to start any AI helper while its neighbour's helpers filled the shared list, although the computer had room, and a damaged list was read as empty so every process could start its full number again — surface: all agents on one computer use the highest limit any live one has set, below a ceiling that follows from the memory, and a damaged list pauses new starts for up to five seconds while live processes write themselves in again

Tier 1. One runtime file changes: src/core/hostSpawnSemaphore.ts.

- **Over-block.** New starts wait up to five seconds after damage to the list or to the file with the limits. A computer with little memory gets a lower limit than configured: 8 GB gives 10.
- **Under-block.** An older version uses its own limit and does not see the pause; if it meets the damage first, it can still erase the list. After damage to the file with the limits, the limit of a neighbour without helpers is unknown until it uses the list again.
- **Layer and authority.** The rule stays in the one primitive that counts helpers. It raises an agent's limit only to a value another live agent on the same computer was configured with. See docs/signal-vs-authority.md.
- **Interactions.** The list keeps its format, so old and new versions read it alike. The limits are in a second small file beside it, under the same lock. A changed setting takes effect for every reference in the process. Restarting work is not triggered; a timer runs only while this process has helpers, and it only writes this process's own helpers back.
- **External surfaces.** `GET /spawn-limiter` shows the shared limit in `cap`. No route or setting changes.
- **Multi-machine posture.** Machine-local: the list, the limits and the memory belong to one computer.
- **Rollback.** Revert the commit. The second file is then ignored. No flag, migration or state repair.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `host-spawn-holders`, `resolveSpawnCap` and `spawn cap`.
- **Found:** 2026-11-28, an agent with a smaller limit was refused for 25 minutes; and 2026-11-29, the open pull requests #4125 and #4138, which fix this together with an operator ceiling, new settings and notices, and conflict with main.
- **Differs:** this takes only the shared limit and the damaged list from #4125. #4125 closes when this is published. #4138 stays open for the parts about replies.
