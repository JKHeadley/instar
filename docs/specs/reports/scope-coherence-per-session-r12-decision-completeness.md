# R12 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-12 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: CLEAN** (one PRECISION naming note, left behind)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 1` (retention and size limits, as in R7), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-11 findings

| R11 | Status |
|----|--------|
| 1 Retirement test and what happens when it can't be applied | **Resolved, more conservatively than proposed.** Retired requires all of: a clean registry load, this machine's own active entry, and the peer's entry present and failing `isRegistryEntryActive()`. Anything else removes nothing, including an absent entry, and both tests are added. Grounded: `MachineIdentityManager.registryPath` is `.instar/machines/registry.json` (`MachineIdentity.ts` around lines 175 and 191), and `loadRegistry()` returning an empty registry for a missing file now falls on the "remove nothing" side. The accepted cost of a reimaged, unrevoked leftover (at most about 4 MB, never touched) is stated, not left open. |
| 2 Routes when the identity is unreadable | **Resolved.** `record` and `reset` answer 503 with a reason and write nothing, and `GET /scope-coherence` reports `resolver` (`ok` / `local` / `identity-unreadable` / `id-invalid`), so a silently disabled counter is visible. |

## Round-12 additions, checked

- **The pairing transition.** Once an identity exists, nothing reads `local/` for counts: sessions start fresh under the new id, as a moved session does, and the machine age-sweeps the leftover `local/` as its own within 48 hours. Tested ("pairing between a counted edit and a Stop"). Cleared.
- **The temporary-file name format.** `<target file name>.tmp-<pid>-<random>` for both file kinds, and the sweep's name patterns include both `.json.tmp-*` and `.checkpoint.json.tmp-*`. Tested by interrupting each writer before its rename. Cleared.
- **The literal `local` refused as a machine id.** It closes the collision between a real id and the fallback directory. Cleared.

## Findings

1. **PRECISION: method name.** The retirement removal says "removed with `safeRmdir` only once empty". The method is `SafeFsExecutor.safeRmdirSync` (`SafeFsExecutor.ts:607`). Separately, the Tests resolver bullet repeats "A symlink in the directory is skipped" twice. Both are wording only.

No buried decisions, conditional branches needing a human answer, approval ceremonies or unrouted cross-boundary work remain. An agent can build this spec in one autonomous run.
