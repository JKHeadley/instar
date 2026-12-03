# Security review, round 11: scope-coherence-per-session

**Verdict: MINOR ISSUES.** 0 DESIGN, 3 PRECISION. Nothing sends the spec back.

Grounded against this worktree (origin/main):

- `src/core/SafeFsExecutor.ts`: it canonicalises through `realpathSync`, and its guard allows the `.instar/` runtime-state carve-out.
- `src/core/MachineIdentity.ts`: `machine/registry.json`, `machine/identity.json`.
- `src/core/FileClassifier.ts:222`.

## Round-10 findings

1. Unchecked id as a path component: **resolved.** `^[A-Za-z0-9_-]{1,64}$`. An unreadable file or a bad id makes the hooks skip, and a missing file means `local/`.
2. Symlinks followed by the sweep: **resolved for the per-file sweep.** It uses `lstat`, skips symlinks, and deletes only shaped names. See finding 2 for the retirement path.
3. Peer pool answers: **resolved.** Only the documented shape is accepted, capped at 200, and a peer on an old version shows as unknown, never zero. The shared `local/` case is now stated.
- Removing peer directories only on confirmed retirement, never by age, also removes the round-9 risk of deleting a live peer's files.

## New findings (all PRECISION)

1. **The retirement check must fail closed (Multi-machine posture).** "No longer in the pool's machine registry" is read from a local file. If the registry is missing, unreadable, empty, or not yet synced on a fresh or just-restored machine, every peer directory looks retired and gets removed. Fix: remove a peer directory only when the registry read succeeded and is non-empty, and lists this machine itself. Never remove on a read error. Only directory names that pass the id pattern qualify, so `local/` and junk names are left alone.
2. **Retirement removal must use the same file-by-file rules (posture).** "Removes its directory with `SafeFsExecutor`" could be read as a recursive `safeRm`. That resolves through `realpath`, so a symlinked peer directory would delete its target's contents. Fix: `lstat` the directory and skip it if it's a symlink. Delete only the shaped names inside it, then `rmdir` it only if it's empty.
3. **Stale text and a reserved name.** Frontloaded Decision 4 still says sweeps touch "7-day-old peer files", which contradicts the retirement-only rule. Also, the id pattern accepts the literal `local`. Reserve it: an id of `local` fails the pattern. Real ids are `m_` plus 32 hex characters, so this costs nothing.

## Checked and clean

- Hashed session keys with one id contract.
- Exclusive `wx` temporary files plus rename.
- The `resetAt` fence works.
- Paths are capped at 512 characters, basenames in the prompt at 100, and files at 4 KB.
- A reset never creates files. There is no machine-wide reset.
- The collector skips headless sessions.
- Sweep errors stay in the log and a counter.
- Every route is bearer-gated under the operator-only prefix.
- The session-start reset is authenticated and built with `json.dumps`.
- The posture is `proxied-on-read`, with a named pool read.
- No closed list is widened.
