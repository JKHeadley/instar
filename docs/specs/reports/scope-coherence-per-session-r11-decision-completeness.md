# R11 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-11 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: SERIOUS ISSUES — one DESIGN finding, small** (the new retirement rule leaves its predicate and fail direction to the builder)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits; the 7-day peer age is gone), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-10 finding

| R10 | Status |
|----|--------|
| 1 Old-version peer answers in `?scope=pool` | **Resolved.** Only the documented shape is accepted. Anything else shows as "unknown (older version)", and a test covers it. |

## Round-11 changes, checked

- **The id pattern** `^[A-Za-z0-9_-]{1,64}$`: real ids are `"m_" + 32 random hex` (`MachineIdentity.ts:81–84`), which match. A corrupt id makes the hooks skip. Cleared.
- **The UTF-8 byte contract** with shared non-ASCII tests across Python and JavaScript. Cleared.
- **The legacy hook with no token** sends without a header: harmless where auth is on, works where auth is off. Cleared.
- **The unreadable-file rule is dropped.** The age sweep goes by name shape and modification time, not by parsing, so an unreadable file in this machine's directory is still removed after 48 hours. Cleared.

## Findings

1. **DESIGN: "confirmed retirement" has no stated predicate or fail direction (Multi-machine posture, second bullet).**
   - **The deletion trigger.** The spec removes a peer directory "when that machine id is no longer in the pool's machine registry".
   - **What the code does.** `MachineIdentityManager.loadRegistry()` returns an **empty** registry when `registry.json` doesn't exist (`MachineIdentity.ts` around line 498), and throws on a corrupt file. The registry also keeps removed machines as entries with `revokedAt` or a non-active `status`, and `isRegistryEntryActive()` (around line 150) exists precisely because "in the registry" and "active" differ.
   - **The gap.** As written, the builder has to choose whether a revoked-but-present entry counts as retired. They also have to choose what a missing, empty or unreadable registry means. The literal reading deletes every peer directory whenever the registry file is momentarily absent. Only counts are lost, so the harm is a delayed nudge, but the choice is still left to the builder mid-run.
   - **Resolution: frontload it.**
     - **Retired:** the registry loads without error, contains this machine's own active entry, and the peer id is either absent or fails `isRegistryEntryActive()`.
     - **Anything else** (a missing, empty or corrupt registry, or no own entry) removes nothing.
     - **Tests:** add a missing-registry case and a revoked-entry case.

2. **PRECISION: the server's behaviour when the identity file is unreadable.** For the hooks the spec says "skip writing". It doesn't say what `record` and `reset` do when the server's shared resolver hits an unreadable `identity.json` or an id that fails the pattern. Recommend that they refuse (503, with a reason) and write nothing, matching the hooks.

No other buried decisions, approval ceremonies or unrouted cross-boundary work remain.
