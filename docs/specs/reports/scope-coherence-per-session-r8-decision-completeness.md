# R8 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-8 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: SERIOUS ISSUES** (one DESIGN finding: the new posture claim; everything else is clean)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits, unchanged since R7), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-7 findings

| R7 | Status |
|----|--------|
| 1 Stale "200 sessions" sentence | **Resolved.** §6 Bounds now says 1,000 is a target held at each sweep, not a hard ceiling. |
| 2 Disk-steward citation | **Moot.** The machine-local registry entries are removed. |

## The round-8 changes, checked

- **The collector skips headless sessions.** The condition it mirrors, `INSTAR_SESSION_ID && !TERM_PROGRAM`, matches the checkpoint's existing skip (`getScopeCoherenceCheckpointHook`). Cleared.
- **Eviction order** (collector file first, then the checkpoint file) and the accepted race with an eviction: decided and stated. Cleared.
- **`sessionStart` as the first counted action.** This is a stated, deliberate change: today the collector sets it on the first tool call of any kind. Decided, with its effect explained. Cleared.
- **An overlapping route reset is accepted.** The guarantee is narrowed to session-start resets, plus a `sessionStart` re-read guard in the collector, with a test. Cleared.

## Findings

1. **DESIGN: the "unified by construction" posture is factually wrong for a default install, and it was chosen to avoid an owner decision (Multi-machine posture, Frontloaded Decision 4).**
   - **What the code shows.** Both init paths write `.instar/state/` into `.gitignore` (`src/commands/init.ts:602` and `:1250`). The per-session files are not written into any replicated store (`stateSync`, or replicated stores such as `LearningsReplicatedStore`). So on a default install the files exist on only one machine.
   - **What the constitution means by `unified`.** The posture article in `docs/STANDARDS-REGISTRY.md` (around line 528) defines `unified` as state that "rides the One Memory / stateSync machinery". Disjoint keys prevent write conflicts. They don't make the state reach another machine.
   - **The visible consequence.** `GET /scope-coherence` on machine B can't list machine A's sessions, and a session that moves starts from zero (the spec says so itself).
   - **Why this is a decision problem.** The spec relabels the state to stay away from the closed `machine-local` list. That is exactly the situation the article says a declared posture must not paper over.
   - **Resolution, answerable by the author with no owner decision needed.** The same article admits `proxied-on-read` for OPERATIONAL state. Its Rule's subject clause says machine-local operational records that only cost a diagnostic are not survivability violations, and a nudge counter is operational, not agent memory. Declare `proxied-on-read`. Name the read: either make `GET /scope-coherence` accept `?scope=pool` and merge peers' summaries, or state that the only consumer of a session's count is that session's own machine's hooks, and that the operator summary is per machine by design. Add that as a frontloaded decision.
   - **Fallback.** If the author believes neither fits, the taxonomy question belongs in `## Open questions`, and then the spec can't converge until the owner answers it.

No other buried decisions, unrouted cross-boundary work or approval ceremonies remain. The fixed limits are as cleared in R7.
