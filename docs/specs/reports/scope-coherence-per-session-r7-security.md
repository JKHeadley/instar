# Security review, round 7: scope-coherence-per-session

**Verdict: SERIOUS ISSUES.** 1 DESIGN, 1 PRECISION. The DESIGN finding is a governance and trust-boundary problem, not a code exploit, but it sends the spec back.

Grounded against this worktree (origin/main):

- `src/core/WriteDomainRegistry.ts`: `DirectWriteFileEntry.justification: 'hardware-bound-resource'` at line 146; `MACHINE_LOCAL_DIRECT_WRITE_FILES`; `ConvergenceStory`; I9.
- `src/core/FileClassifier.ts`: the exclusion list, including `.instar/state/disk-steward/` at line 198.
- `docs/STANDARDS-REGISTRY.md` lines 528-531: the closed machine-local taxonomy.
- `.github/CODEOWNERS`: `docs/STANDARDS-REGISTRY.md` is code-owned.
- `scripts/lint-machine-local-justification.js`.

## Round-6 findings

1. Every route path creating files: **resolved.** Only `record` creates files, and it refuses past 1,000 sessions. A reset clears only files that exist. `GET /check` is read-only now.
2. Convergence story missing: **resolved.** `{ logical: 'per-machine-path', onSharedGitSyncedPath: true, fileLevel: 'git-sync-excluded' }` passes I9, and the FileClassifier exclusions are added, matching the disk-steward precedent.
3. Session's two files swept separately: **resolved.** Sessions are aged and removed as a unit, by the newer mtime of the two files.

## New findings

1. **DESIGN: the spec widens a constitutionally closed taxonomy on its own authority (Multi-machine posture, Tests "Registry").**
   - The spec adds the justification `ephemeral-session-scratch` to `MACHINE_LOCAL_DIRECT_WRITE_FILES`.
   - `STANDARDS-REGISTRY.md:528` jails every `machine-local` posture to a closed set: physical-credential-locality, hardware-bound-resource, operator-ratified-exception and migrating-to-unified. It states that "widening the set remains a constitution-bound operator decision, never an author's convenience."
   - The `DirectWriteFileEntry` type mirrors that set deliberately. Adding a value there is the escape hatch the article exists to close. Any later surface could then claim "only delays a nudge" to go machine-local without review.
   - The spec also carries no `machine-local-justification: <key>` marker, which `lint-machine-local-justification.js` and the `/spec-converge` cross-machine check require.
   - Resolution: do not widen the taxonomy in this change. Either (a) declare `operator-ratified-exception` with a real, checkable operator ref, obtained through the owner-approval path, or (b) take the taxonomy amendment to the operator as a separate constitution change, with this spec blocked on it. Then add the marker.
2. **PRECISION: stale bound (§6).** "More than 200 sessions active within 48 hours … unusual" contradicts the new 1,000 target and its own 836-transcript basis. Also, the in-memory creation counter doesn't see files the hooks create, so the 1,000 refusal is approximate between sweeps. That's acceptable, but it should say so.

## Checked and clean

- Hashed keys under one id contract give no path escape.
- Temp-file-plus-rename writes, with a `sessionStart` fence against late collector writes, are fine: the remaining time-of-check window is benign.
- Each session's prompt text is limited to its own capped basenames.
- No machine-wide reset exists any more.
- Every route stays behind the bearer, under the operator-only prefix.
- The authenticated session-start reset uses `json.dumps`.
- Sweep deletions go through `SafeFsExecutor` in yielding batches.
