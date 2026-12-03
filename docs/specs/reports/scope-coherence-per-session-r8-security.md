# Security review, round 8: scope-coherence-per-session

**Verdict: MINOR ISSUES.** 1 DESIGN (posture label, borderline; the cross-machine reviewer owns the final semantic call), 1 PRECISION. Nothing in the security mechanics is open.

Grounded against this worktree (origin/main):

- `docs/STANDARDS-REGISTRY.md:528`: the posture definitions.
- `src/core/FileClassifier.ts` 150-170: it excludes named `.instar/state/` paths only, not the whole tree.
- `src/commands/init.ts:982`: it gitignores `.instar/state/` only when `.gitignore` doesn't already mention `.instar/`.
- `src/core/SafeFsExecutor.ts`.
- The generated hooks in `PostUpdateMigrator.ts`.

## Round-7 findings

1. Widening the closed machine-local taxonomy (DESIGN): **resolved as a security concern.** No justification value is added, and no `DirectWriteFileEntry`, registry entry or FileClassifier exclusion is introduced, so no escape hatch opens. What replaces it is a new labelling problem, finding 1 below.
2. Stale 200 bound, approximate counter (PRECISION): **resolved.** §6 now calls 1,000 a sweep target, not a ceiling, and says the count misses files the hooks create.

## New findings

1. **DESIGN (posture label): "unified by construction" doesn't match the constitution's meaning of unified (Multi-machine posture).**
   - `STANDARDS-REGISTRY.md:528` defines `unified` as state that "rides the One Memory / stateSync machinery".
   - These files ride nothing. The spec itself says they sync only "if an install syncs `.instar/state/`", and `init.ts:982` usually gitignores that directory.
   - Disjoint keys with one writer each prevent write conflicts. They don't make the state unified: a session that moves machines restarts at zero, which is machine-local behaviour.
   - The article says the posture is "asserted, never assumed". Calling it unified avoids the closed list rather than meeting it, which is the same substitution of a label for the substance as round 7, one level up.
   - Resolution: state the real posture. For example, it's per-session operational state read only on the machine running the session, a lost count delays a nudge, and the posture goes to the operator as a one-line `operator-ratified-exception` with a checkable ref. Or get the cross-machine reviewer to rule that per-session, single-reader scratch needs no posture. Don't claim unified.
2. **PRECISION: "written only by the machine that runs that session" overlooks deletion (§6, posture).** On an install that does git-sync `.instar/state/`, every machine's sweep ages all files by its local mtime and deletes them, and git-sync carries the deletions across. One machine therefore removes another machine's live sessions' files. That's bounded and only delays a nudge, but the single-writer claim should cover deletes, or the sweep should skip sessions whose files it didn't write.

## Checked and clean

- Hashed keys and the one id contract give no path escape.
- Paths are capped at 512 characters, basenames in the prompt at 100, and files at 4 KB.
- A reset rewrites existing files and never creates any. There is no machine-wide reset.
- The collector skips headless sessions, using the same check as the checkpoint.
- Sweep errors stay in the log and a counter, so no feedback is spammed.
- `fs.promises` listing plus deletion batches that yield to the event loop.
- Every route is bearer-gated under the operator-only prefix.
- The authenticated session-start reset is built with `json.dumps`.
