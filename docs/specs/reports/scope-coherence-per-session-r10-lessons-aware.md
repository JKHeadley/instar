# Lessons-aware review, round 10: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-10 revision). Source read at worktree HEAD `8a913a6197`.

Foundation checked this round:
- `src/core/MachineIdentity.ts`: `machineId` from `generateMachineId()`, plain JSON in `.instar/machine/identity.json`.
- `src/core/PostUpdateMigrator.ts:4222-4228`: the existing plain read of `machineId` from that file, matching the spec's claim.
- I also checked that the "locked-encrypted" identity mentioned at `PostUpdateMigrator.ts:5781` is the separate Threadline routing identity, not `machine/identity.json`. So it doesn't affect the resolver.

## Round-9 findings: status

| R9 | Title | Status |
|---|---|---|
| F1 | The `machineId` stamp had no source or missing-case rule | **Resolved.** One resolver in the shared module reads `machineId` from `.instar/machine/identity.json`, the same way `PostUpdateMigrator` already does. Ownership is the directory (`scope-coherence/<id>/`, or `local/` without an identity), so no stamp is compared and no 409 exists. A machine's own reset can't fail on ownership. Tests cover the no-identity case, two machines sharing one state directory, the peer-directory rule and debris. |
| F2 | "Proxied-on-read" named a missing proxy | **Resolved.** `GET /scope-coherence?scope=pool` is the named remote read, using the existing pool-read pattern, with an unreachable peer shown as unknown and never as zero. The label now matches a real mechanism. |

---

### F1: An old peer's summary has a different shape, and the pool merge doesn't say how it tells them apart

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P20 (unknown, not a misread); P24 (no fabricated view)
- **Source doc cited by the index:** P20 entry
- **Spec section that triggers the finding:** Posture, "The remote read": "`GET /scope-coherence?scope=pool` merges each peer machine's summary ... A peer that doesn't answer shows as unknown, never as zero."
- **What contradicts/ignores the lesson:**
  - During a rolling update, a peer still on main answers `GET /scope-coherence` with the legacy single shared record (`ScopeCoherenceTracker.getState()`, `routes.ts:11932`): no `version` and no `sessions` array.
  - The spec covers a peer that doesn't answer, but not one that answers in the old shape. Read naively, it would show as zero sessions.
- **Required resolution:** In "The remote read", state that a peer response without `version: 2` and a `sessions` array is shown as "unknown (older version)", not zero sessions. Add that case to the `?scope=pool` test.
- **If deferral acceptable, gate:** n/a.

### F2: The machine id becomes a directory name without a charset check

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P20 (validate where the evidence lives); L12 (path containment)
- **Source doc cited by the index:** `docs/specs/COMPREHENSIVE-DESTRUCTIVE-TOOL-CONTAINMENT-SPEC.md`
- **Spec section that triggers the finding:** item 1 and Posture, "`.instar/state/scope-coherence/<machine>/`, where `<machine>` is this machine's id from the shared resolver".
- **What contradicts/ignores the lesson:**
  - Session keys are hashed, so they can't leave the directory. The machine id is used as-is.
  - Real ids are `m_<hex>` (`generateMachineId`). But a hand-edited or corrupt `identity.json` could carry `../x`. Hooks would then write, and the sweep would then delete through `SafeFsExecutor`, outside `scope-coherence/`.
- **Required resolution:** In the shared resolver, accept the id only if it matches a strict pattern (`^[A-Za-z0-9_-]{1,64}$`) and otherwise use `local/`. Hooks and server would then still agree. Add a unit test with an invalid id.
- **If deferral acceptable, gate:** n/a.

### F3: One sentence still says only the owning machine sweeps, which contradicts the 7-day peer sweep

- **Severity:** low
- **Class:** PRECISION
- **Index reference:** P26 (Documents Stand on Their Own)
- **Source doc cited by the index:** P26 entry
- **Spec section that triggers the finding:** item 7: "Every file belongs to exactly one session and is written, and swept, only by the machine running it". Compare Posture: "The sweep removes a peer directory's files once unchanged for 7 days", and Frontloaded Decision 4.
- **What contradicts/ignores the lesson:** The two statements disagree about whether a machine ever deletes another machine's files.
- **Required resolution:** Change item 7 to "written only by the machine running it, and swept by it, or by any machine once its directory has been unchanged for 7 days (Multi-machine posture)".
- **If deferral acceptable, gate:** n/a.

---

## Fixed-limit contest

New this round:
- **Peer-directory sweep, 7 days by modification time.** Basis: well past any sync interval, and the safe direction, because removing a peer's file only delays that session's nudge. Accepted.
- **Unparseable-file removal, 48 h.** Basis: a writer always renames a complete file into place, so an unreadable file is debris. Accepted.

Every limit from round 9 is unchanged and accepted.

## Experience fit

Unchanged. Claude sessions get correct per-session nudges. The start-up reset now works on single-machine and paired installs alike, with no ownership refusal that could silence it. The 5-minute minimum age is measured from the first counted action, which the spec says plainly. Codex sessions go quiet, with a tracked follow-up due for review on 6 Dec. There is no approval or trust surface.

## Benefit and documents (P25, P26)

The walls are cheap and the per-session benefit survives them. The ELI16 is accurate and stands on its own. F3 is a small internal inconsistency in the body, not in the ELI16.

SUMMARY: 0 critical, 0 high, 0 medium, 3 low findings. Convergence-blocking: N (all PRECISION; nothing DESIGN-class remains from this lens).
