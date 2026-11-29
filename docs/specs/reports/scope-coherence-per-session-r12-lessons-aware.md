# Lessons-aware review, round 12: scope-coherence-per-session

Reviewer: lessons-aware (independent subagent, read-only). Spec: `docs/specs/scope-coherence-per-session.md` (round-12 revision). Source read at worktree HEAD `8a913a6197`.

Foundation checked this round:
- `src/core/MachineIdentity.ts`: the registry lives at `.instar/machines/registry.json` (`MACHINES_DIR` plus `REGISTRY_FILE`), and `isRegistryEntryActive()` treats an entry as active only if `status === 'active'` and it has no `revokedAt`.
- `machineId` stays fixed across key rotation (lines 327-352), so a rotation never makes a live machine's folder look like a peer's.
- `SafeFsExecutor` provides `safeUnlinkSync` and `safeRmdir`, the methods the spec names.

## Round-11 findings: status

| R11 | Title | Status |
|---|---|---|
| F1 | "Retirement" defined as absence from the registry | **Resolved.** Retirement now requires all of these, read fresh on each sweep: the registry loaded without error; it contains this machine's own active entry; and the peer's entry is present with `isRegistryEntryActive()` false. A missing, empty, unreadable or partial registry, or an absent entry, removes nothing. `local/` is never removed by this rule. Removal goes file by file through `lstat`, exact name shapes, `safeUnlinkSync`, then `safeRmdir` only once the folder is empty. A machine reimaged without being revoked leaves at most about 4 MB behind, and that is accepted on the record. Tests cover revoked, corrupt and absent. |
| F2 | An unreadable identity silently turns the counter off | **Resolved.** `GET /scope-coherence` reports `resolver: "ok" | "local" | "identity-unreadable" | "id-invalid"`, and `record` and `reset` answer 503 with the reason and write nothing. The state is now visible on read without a notification, and the hooks still skip, which is the safe direction. |

---

Lessons-aware review: no contradictions or missing engagements found. Spec respects all applicable principles + lessons.

Summary of the lens, for the record:
- **Fixed limits.** All are accepted with stated or measured bases. The pre-existing thresholds (20 actions, 30 minutes, 5 minutes, −10) are listed under Left behind.
- **P21 posture.** Proxied-on-read with a real `?scope=pool` read, and the per-machine behaviour stated plainly.
- **Codex.** It goes quiet, with a tracked commitment due for review on 6 Dec.
- **Signal vs. Authority.** The one-turn checkpoint block is pre-existing and routed to the Chief of Staff.
- **Experience fit.** Unchanged and not a trust surface.
- **P25.** The walls are cheap and the per-session benefit survives them.
- **P26.** The ELI16 stands on its own.

SUMMARY: 0 critical, 0 high, 0 medium, 0 low findings. Convergence-blocking: N.
