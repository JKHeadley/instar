# Security review, round 10: scope-coherence-per-session

**Verdict: MINOR ISSUES.** 0 DESIGN, 3 PRECISION. The security lens has nothing left that sends the spec back.

Grounded against this worktree (origin/main):

- `src/core/SafeFsExecutor.ts`: canonicalises the target with `realpathSync`, refuses only the instar source tree, and allows the `.instar/` runtime-state carve-out. It has no symlink refusal for ordinary deletes.
- `src/core/MachineIdentity.ts`: `machine/identity.json`; `hasIdentity()`.
- `src/core/FileClassifier.ts:222`: `.instar/machine/identity.json` is excluded from sync.
- `docs/STANDARDS-REGISTRY.md:528`.

## Round-9 findings

1. `machineId` source and missing-id case: **resolved.** One resolver reads `identity.json` for both hooks and server, and `local/` is the fallback.
2. Files from a rotated or departed identity never swept: **resolved.** Peer directories are swept after 7 days by mtime, and that includes a stale `local/`.
3. A 409 revealing a peer's session: **resolved.** Ownership comes from the directory, so there's no 409.
- The posture label I handed off: **resolved.** `GET /scope-coherence?scope=pool` is a real, named remote read, so `proxied-on-read` now fits the article.

## New findings (all PRECISION)

1. **The id is used as a path component without validation (Multi-machine posture, §1).** `<machine>` comes from `identity.json` and becomes a directory name. Fix: accept it only if it matches the machine-id charset (no `/`, `..` or NUL), and otherwise use `local/`. `identity.json` is local and not synced, so this is defence in depth.
2. **The peer-directory sweep follows symlinks.** On an install that git-syncs `.instar/state/`, a peer can deliver a symlinked "directory" or file under `scope-coherence/`, and git carries symlinks. `SafeFsExecutor` resolves through `realpath` and allows anything outside the instar source tree. So the 7-day and unparseable-file sweeps could unlink old files outside the state tree. Fix: `lstat` every directory and file, skip symlinks, and remove only names matching `<32hex>.json`, `<32hex>.checkpoint.json` or `<32hex>.json.tmp-*`. Likelihood is low, since it needs a compromised or misbehaving peer of the same agent. The fix is a few lines.
3. **Pool read input (§posture).** Treat each peer's summary as untrusted input. Accept only the documented shape (`key` as 32 hex characters, numeric depth, ISO `lastActivity`), keep the 200-entry cap per peer, and drop anything else. Separately, two unpaired machines that share a synced state directory would both use `local/`. That's unusual, because a synced install implies pairing, but it's worth a sentence.

## Checked and clean

- Hashed session keys with one id contract give no path escape through session ids.
- Exclusive `wx` temporary files plus rename mean no shared temp file and no torn file.
- The `resetAt` fence works.
- Paths are capped at 512 characters, basenames in the prompt at 100, and files at 4 KB.
- A reset never creates files. There is no machine-wide reset.
- The collector skips headless sessions.
- Sweep errors stay in the log and a counter.
- Every route is bearer-gated under the operator-only prefix.
- The session-start reset is authenticated and built with `json.dumps`.
- No closed list is widened.
