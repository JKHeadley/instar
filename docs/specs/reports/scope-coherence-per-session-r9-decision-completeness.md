# R9 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-9 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: SERIOUS ISSUES — one DESIGN finding, small** (the new `machineId` stamp leaves two behaviours to the builder)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits, unchanged since R7), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-8 finding

| R8 | Status |
|----|--------|
| 1 "Unified" posture factually wrong | **Resolved.** The posture is declared `proxied-on-read` for operational state. The only reader is the session's own machine's hooks, the summary is per machine by design (`scope: "machine"`), and this is Frontloaded Decision 4. No owner decision is needed, and the closed `machine-local` list isn't touched. |

## Findings

1. **DESIGN: the `machineId` stamp leaves two decisions open (Multi-machine posture; §7; Tests).**
   - **(a) Where the hooks get `machineId`, and what happens when there is none.** The hooks are standalone scripts. The machine id exists at `<stateDir>/machine/identity.json` (`machineId`; read the same way by `PostUpdateMigrator` around line 4222). Existing code treats it as possibly absent: "pre-multi-machine agent … nothing safe to stamp". The spec doesn't name the source. It also doesn't say what a hook, the sweep or the routes do with a file that has no stamp. If an unstamped file counted as "another machine's", a single-machine agent's files would never be swept, and its session-start reset would get 409. Fix: name `identity.json` as the source. Then frontload "no identity means stamp `local`, and a missing or `local` stamp counts as this machine's", and add a test.
   - **(b) What the collector and checkpoint hooks do with a peer-stamped file.** §7 gives the routes 409 and the sweep a skip, but the hooks aren't covered. On an install that syncs `.instar/state/`, a session that moved machines finds its file stamped by the old machine. The hook could skip it, in which case the session goes silently uncounted on the new machine, and its session-start reset also 409s. Or it could restart the count under its own stamp, which is what the spec's "starts from zero there" implies. Fix: frontload "a hook treats a peer-stamped file as absent and restarts it under this machine's stamp". Say whether `reset` follows the same rule or keeps 409. Also say whether the `.checkpoint.json` file carries the stamp too: §6 removes sessions "as a unit", but only the collector file is said to carry `machineId`. Add a hook-level test.

No other buried decisions, approval ceremonies or unrouted cross-boundary work remain. Once (a) and (b) are written in, I would expect this lens to come back CLEAN.
