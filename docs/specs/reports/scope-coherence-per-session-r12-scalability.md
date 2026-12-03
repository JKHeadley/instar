# Round 12: scalability review of scope-coherence-per-session

**Verdict: CLEAN** (0 DESIGN, 0 PRECISION)

Source rechecked: `src/core/MachineIdentity.ts:150` (`isRegistryEntryActive`: active only when `status === 'active'` and there is no `revokedAt`) and `:553-563` and `:827` (revocation marks the entry and is sticky; nothing deletes it).

## Round-11 findings

- **R11-1 (DESIGN, revoked machines never counted as retired): resolved.** Retired now means the peer's entry is present and `isRegistryEntryActive()` is false, which matches how the registry really behaves. A revoked machine's directory is removed: matching files with `safeUnlinkSync`, then the directory with `safeRmdir` once it's empty. The reimaged, never-revoked case is accepted explicitly and bounded at about 4 MB per stale id. The stated reason holds: age can't tell a retired machine from an offline one, and wrongly deleting a long-offline machine's files costs more than a few MB of disk. Growth is now limited to machines that are replaced without being revoked, which is rare. I accept that as a stated trade-off, not a defect.
- **R11-2 (PRECISION, an unreadable registry could delete live directories): resolved.** Deletion now needs a registry that loaded without error and contains this machine's own active entry. A missing, empty, partial or unreadable registry removes nothing, an absent entry removes nothing, and each skip is counted with its reason. A failure now leaves files behind; it can't delete live ones.

## Changes since round 11, checked

- **Reading the registry fresh on every sweep:** that's one read of a small file per hour. It's negligible.
- **The resolver outcome on `GET /scope-coherence`, and 503 from the routes when the identity is unreadable:** this answers the earlier fail-silent concern for the per-machine layout. A machine whose counter is off is now visible.
- **A leftover `local/` age-swept after pairing:** this keeps that directory under the 48-hour rule, so it can't build up.

## Findings

None in the scalability lens. The hot path is one small identity read and at most one 4 KB write per changing tool call, and none for other reads. Disk is held near 4 MB per active machine, plus a bounded leftover per never-revoked replaced machine. The sweep lists and stats asynchronously, deletes in batches with yields, runs one at a time, and reports its skips. No request path waits on a scan.
