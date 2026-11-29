# Round 12: adversarial review of scope-coherence-per-session

**Verdict: MINOR ISSUES** (no design findings; two precision findings)

Grounded against origin/main source in this checkout.

## Round-11 findings

| Round 11 | Status |
|---|---|
| R11-1, retirement from absence | Resolved. Removal needs three things together: a registry that loaded cleanly, this machine's own active entry, and the peer's entry present and inactive by `isRegistryEntryActive()` (`MachineIdentity.ts:150`). A missing, empty, corrupt or partial registry removes nothing, and neither does an absent entry. That matches sticky revocation (lines 553–563). The registry is `.instar/machines/registry.json` (`machinesDir` at line 175), so a revocation reaches every machine that reads it. A reimaged, unrevoked leftover is accepted and bounded at about 4 MB. |
| P1, two machines sweeping `local/` | Resolved. `local/` is never removed by retirement; any machine age-sweeps it, idempotently. It is never read for counts once an identity exists. |
| New: per-file removal with `lstat`, one temp-name format, checkpoint temps covered by the filter, 503 plus a resolver outcome when the identity is unreadable | Sound. The resolver outcome on `GET /scope-coherence` makes a counter that is silently off visible, which is the right degradation. |

## New findings

**P1 (PRECISION): name `safeRmdir` without `recursive` (Multi-machine posture).** `SafeFsExecutor.safeRmdir` (`SafeFsExecutor.ts:594`) passes its options straight to `fsp.rmdir`. "Only once empty" holds only if the call never passes `recursive`. Say so, and add a test: a directory still holding one file that doesn't match the name filter survives retirement removal.

**P2 (PRECISION): un-revoking a machine races a peer's stale registry.**
- `MachineIdentity.ts:330` has a pairing-code repair for a revoked join under the same principal.
- If a machine is un-revoked under the same `machineId` and resumes writing, a peer whose synced registry still shows it revoked can delete files the live machine is writing. On a synced install that gives a modify/delete conflict, plus lost counts.
- That is rare and only affects nudge state. Either state that it is accepted, or require that the entry has been inactive for at least one sweep interval before removal.
