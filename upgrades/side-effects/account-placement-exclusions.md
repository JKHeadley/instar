# Account placement exclusions side effects

**Change class:** capability — ladder: not applicable: no feature flag, behaviour follows the presence of the operator record on placement that already runs everywhere

Tier 2. Spec: docs/specs/account-placement-exclusions.md (converged, approved). One new module, src/core/accountPlacementExclusions.ts, reads the record; the existing choosers call it.

- **Over-block.** A listed account is skipped by every automatic choice until its entry ends. An expiry that cannot be parsed counts as standing. When only listed accounts have room, non-critical work is refused with a reason naming the record. With no good read since the process started, no pool account is chosen automatically and new sessions start on the default login.
- **Under-block.** A start can still land on a listed default login when nothing else qualifies, and the Codex resolver never steers off a listed default Codex login. The legacy SessionMigrator and AccountSwitcher path is not gated. Explicit picks are not filtered.
- **Layer and authority.** One reader feeds the existing eligibility filters. The record only narrows choice; it grants no placement, permission or route. See docs/signal-vs-authority.md.
- **Interactions.** With #4872, a recreated session's previous account is kept only if the gate allows it, on both spawn resolvers. A failed resume returns to its own account without consulting the gate, so a conversation is not lost.
- **External surfaces.** GET /subscription-pool gains a read-only placementExcluded field per account. One log line reports the state at boot and on each change. An unreadable record raises a degradation report.
- **Multi-machine posture.** Machine-local: each machine reads the record in its own state folder. No replication.
- **Rollback.** Remove the record, or revert the commit. No flag, migration or stored state.

## Seen before

- **Searched:** main's history and source for placement exclusions, the exclusion record, `spawnAccount`, `codexSpawnAccount`, `selectAccount` and the proactive swap's target choice.
- **Found:** #3408 (2026-11-22, window-aware account choice), #3729 (2026-11-23, manual balance against unused allowance), #4139 (2026-11-29, weekly reset order), #4611 (2026-12-12, Fable-aware swap pick) and #4872 (2026-12-20, a recreated session keeps its last account); each changes the order or timing of a choice among eligible accounts, and none reads the operator's record.
- **Differs:** the first time Instar's own choosers read the record, which until now only an agent-side pacing guard did.
