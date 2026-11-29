# Security review, round 6: scope-coherence-per-session

**Verdict: MINOR ISSUES.** 0 DESIGN, 3 PRECISION findings. Nothing in this round sends the spec back.

Grounded against this worktree (origin/main): `src/core/SafeFsExecutor.ts` (`safeUnlink` at 570; no file-rename API), `src/core/WriteDomainRegistry.ts` (rule I9 and `ConvergenceStory`), `tests/fixtures/write-surface-inventory.json` (lines 242-243 list both POST routes), `src/monitoring/DegradationReporter.ts`, `scripts/lint-no-direct-destructive.js` (doesn't flag `renameSync`), and the generated hooks in `PostUpdateMigrator.ts`.

## Round-5 findings

1. 2 KB bound not enforced, basenames reaching the prompt: **resolved.** Stored paths are capped at 512, basenames in the reason at 100, the serialized file at 4 KB, and `agentActivity` is dropped. The route-supplied `toolName` reaches storage only as the fixed strings Edit, Write and Bash.
2. No SafeFsExecutor file rename: **resolved.** The migration uses `fs.renameSync`, which the lint allows, and removal uses `safeUnlink`.
3. Sweep trusting a timestamp inside the file, unbounded work: **resolved for the sweep.** It ages files by mtime, runs async in batches of 50, and reports errors. Finding 1 below covers what's left on file creation.
4. Standby path: **resolved.** The deliberate bypass and its reason are stated in §7 and the multi-machine posture. Finding 2 below covers what's left.

Also checked: removing the bulk reset narrows the reset surface, and the single id contract (at most 1,024 characters, hashed) leaves no path escape.

## New findings (all PRECISION)

1. **Only the record route refuses new files past 200 (§6, §7).** A reset for a never-seen id writes both files, and `GET /check` writes the checkpoint file. So an authenticated caller can still create files at request rate until the next hourly sweep. Fix: apply the same refusal to every route path that creates a file.
2. **The machine-local classification needs its convergence story (Multi-machine posture).** Under `WriteDomainRegistry` rule I9, a `machine-local` entry with no `ConvergenceStory` is refused and downgraded to `cluster-shared`. That would put back the standby refusal the spec says it skips. The spec gives a "basis", not the story. Fix: name it, for example `{ logical: 'ephemeral-rebuildable', onSharedGitSyncedPath: false }`.
3. **The sweep treats the two files of a session as unrelated (§1, §6).** "The oldest beyond 200" by file can remove `<key>.checkpoint.json` and keep `<key>.json`. That clears the 30-minute cooldown and the dismissal count, so a nudge can fire sooner than it should. That contradicts "never a false one". Fix: age, count and evict by key, both files together, and count the 200 target in sessions. Also say that the GET summary and the 200 count skip `.checkpoint.json` and `.tmp-*` files.

## Checked and clean

- Hashed keys prevent traversal.
- The temp-file-plus-rename write can't produce a torn file.
- Each session's prompt text shows only its own capped basenames.
- The unscoped GET leaves out paths.
- Every route stays behind the bearer, under the operator-only CapabilityIndex prefix.
- The session-start reset is authenticated and its body is built with `json.dumps`.
