# Placement history survives a restart side effects

**Change class:** correction — corrects: observed: account placement records still waiting in memory were lost on an orderly restart, because the server never stopped the placement history log, and an empty flush could leave later records waiting — surface: each placement record is written at once in the background, and an orderly shutdown writes what is left before the server ends

Tier 1. Two runtime files: src/monitoring/AccountChoiceShadowLog.ts and one shutdown step in src/commands/server.ts. No spec, route, setting or migration.

- **Over-block.** None. The log only observes. A failure in it never changes a placement.
- **Under-block.** A crash can still lose the last records. The next start marks a possible loss, as before. After any failed write in a run, the clean marker is not written, so a loss that was already reported can be reported again.
- **Layer and authority.** The stop runs after the HTTP server and before the databases close, beside the other writers. It grants no authority. See docs/signal-vs-authority.md.
- **Interactions.** Shutdown waits for this log. The existing shutdown deadline still bounds a stalled disk. Writes stay in order and one at a time.
- **External surfaces.** None. The file format and the 30-day limit are the same.
- **Multi-machine posture.** Machine-local: each machine keeps the history of its own placements.
- **Rollback.** Revert the commit. The older version reads the same file.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `AccountChoiceShadowLog`, `accountChoiceShadow` and its clean marker.
- **Found:** 2026-11-22, #3408 (added the placement history), 2026-11-27, #4017 (the first version of this fix, open and never tested to the end) and 2026-12-20, #4872 (a recreated session keeps its account; it does not change how the history is written).
- **Differs:** this is #4017 on current main with two corrections from its review: the stop waits for a follow-up write, and it waits for the start-up reset of the clean marker. #4017 can be closed when this lands.
