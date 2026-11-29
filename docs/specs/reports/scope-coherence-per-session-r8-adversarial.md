# Round 8: adversarial review of scope-coherence-per-session

**Verdict: MINOR ISSUES with one DESIGN finding** (small and bounded; it sends the spec back)

Grounded against origin/main source in this checkout, plus one live check on this machine.

## Round-7 findings

| Round 7 | Status |
|---|---|
| P1, the stale 200 sentence | Resolved. |
| P2, reset semantics | Resolved: a reset rewrites with zeroed fields and a fresh `sessionStart`, and never deletes. |
| P3, headless sessions using the budget | Addressed as written, but the skip doesn't fire in practice. See R8-2. |
| P4, the new justification as a loophole | Resolved by dropping the justification. That opened R8-1. |
| P5, the checkpoint late write | Resolved: it is accepted and stated. |

## New findings

**R8-1 (DESIGN): "disjoint keys can't conflict" isn't true once the sweep runs on a synced install (Multi-machine posture, item 6).**
- The posture now allows `.instar/state/` to ride git-sync on some installs, and adds no `FileClassifier` exclusion.
- But each machine's server sweeps the whole directory. On a synced install, machine A's sweep deletes machine B's session files, because they are "oldest beyond 1,000" counted across both machines, or 48 hours old by A's local modification time.
- So files get deleted by a machine other than the one running the session, and the deletes propagate through git-sync.
- If B rewrites the same file in the meantime, git-sync hits a modify/delete conflict. That is the recurring-conflict pattern the `FileClassifier` comment on per-machine stores was written to prevent (the round-2 S1 lesson).
- Git also stamps pulled files with the pull time, so a peer's files look fresh to A's 48-hour aging.
- The sentence "each file is written only by the machine that runs that session" is false for the sweep's deletes.
- Resolution (either is small):
  - (a) Each collector file records the `machineId` that wrote it, and the sweep deletes only its own machine's sessions (plus orphaned `.tmp-*` files). The retention cap then counts per machine. This keeps the unified posture honest.
  - (b) Restore the `FileClassifier` sync exclusion for `.instar/state/scope-coherence/`.
- Either way, test it: a file stamped with a peer's `machineId` survives a local sweep.

**R8-2 (PRECISION): the headless skip never fires for server-spawned sessions (item 1, and the unchanged item 11).**
- The rule is `INSTAR_SESSION_ID` set and `TERM_PROGRAM` unset. Every server session runs in tmux, and tmux sets `TERM_PROGRAM=tmux` in its panes.
- Measured: this process runs in a server-spawned tmux session and has `TERM_PROGRAM=tmux` and `INSTAR_SESSION_ID` both set. The only `TERM_PROGRAM` reference in `src/` is the checkpoint guard (`PostUpdateMigrator.ts:26288`).
- So the collector skip won't keep job sessions out of the budget. The 1,000 target still holds, because its 836 basis already counted every session.
- Also, the checkpoint can block job sessions today. That is pre-existing and out of scope, but the spec should stop claiming the job sessions are excluded, and route the existing guard's ineffectiveness to the checkpoint follow-up.

**R8-3 (PRECISION): the eviction race is described one-sided (item 6).** Deleting the collector file first is right. But a live session's write that races an eviction can also land between the two unlinks. It recreates a count while the old cooldown is then deleted, so a nudge can come early, once. That is rare and bounded to one turn, and "accepted" covers it, but the stated outcome should say "an early nudge at most once", not only "a count without a cooldown".
