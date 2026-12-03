# Security review, round 13: scope-coherence-per-session

**Verdict: MINOR ISSUES.** 0 DESIGN, 1 PRECISION. Nothing sends the spec back.

Grounded against this worktree (origin/main):

- `src/core/SafeFsExecutor.ts`: `safeRmdir` / `safeRmdirSync` with `SafeRmDirOptions`.
- `src/core/MachineIdentity.ts`: sticky revocation at lines 553-563, so a rejoin under the same id needs an explicit un-revoke; `isRegistryEntryActive()` at line 150.

## Round-13 changes

- **`safeRmdirSync` without `recursive`:** sound. A directory holding anything outside the name filter survives, and a symlinked directory was already skipped by `lstat`.
- **A reset sets `lastActivity`:** fine. A reset still never creates a file, so this can't be used to make files.
- **Leftover `local/` swept by age only:** fine. It deletes shaped names only, checked with `lstat`, and repeated deletes do nothing more.
- **The rejoin race:** acceptable. Revocation is sticky in `MachineIdentity`, so the window needs a deliberate un-revoke, and the loss is nudge counts only.
- **The duplicate sentence:** removed.

## Finding (PRECISION)

1. **Group the pool merge by the authenticated responder, not by a self-reported field (§ The remote read).**
   - "Grouped by machine id" should take the id from the pool-read transport's verified peer identity: the machine the existing pool-read pattern addressed and authenticated.
   - If the id comes from a field in the peer's response body, a misbehaving peer could file its entries under another machine's group, or shadow it.
   - Fix: say the group key is the addressed or verified peer, and reject or ignore any body-supplied machine id that doesn't match.

## Still clean

- Hashed session keys with one id contract.
- The id pattern, with `local` reserved.
- Exclusive `wx` temporary files plus rename, and the `resetAt` fence.
- Paths capped at 512 characters, basenames in the prompt at 100, files at 4 KB.
- No machine-wide reset.
- The retirement check refuses to delete when in doubt, and removal goes file by file with `lstat`.
- A 503 when the identity is unreadable.
- Every route bearer-gated under the operator-only prefix.
- The session-start reset is authenticated and built with `json.dumps`.
- No closed list widened.
