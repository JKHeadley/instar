# Security review, round 12: scope-coherence-per-session

**Verdict: CLEAN.** 0 DESIGN, 0 PRECISION.

Grounded against this worktree (origin/main):

- `src/core/MachineIdentity.ts`: `machines/registry.json` at lines 28/38/192; `isRegistryEntryActive()` at line 150 requires `status === 'active'` and no `revokedAt`; revocation is sticky (lines 553-563).
- `src/core/SafeFsExecutor.ts`: realpath canonicalisation, `safeUnlinkSync`, `safeRmdir`.
- `src/core/FileClassifier.ts:222`.

## Round-11 findings

1. Retirement must fail closed: **resolved.** Removal needs a registry that loaded without error, this machine's own active entry, and the peer's entry present but inactive. A missing, empty, unreadable or partial registry, or an absent entry, removes nothing. Revocation is sticky in `MachineIdentity`, so "inactive" can't flicker back to active by accident.
2. Retirement removal following symlinks: **resolved.** The directory is checked with `lstat` and skipped if it's a symlink. Only shaped names are removed with `safeUnlinkSync`, and the directory is removed with `safeRmdir` only once empty. Skips are counted with their reasons.
3. Stale Frontloaded Decision text and the reserved `local` id: **resolved.**

## Also checked this round

- **503 on an unreadable identity.** `record` and `reset` write nothing and say why. The session-start curl ignores the result, so a 503 is harmless there. The summary's `resolver` field exposes only an enumerated outcome, with no paths or ids.
- **A forged revocation.** A misbehaving peer of the same agent could revoke a machine in the synced registry. The effect here is limited to deleting that machine's shaped scope files, which delays a nudge. The registry itself belongs to another subsystem's threat model.
- **Age-sweeping `local/` from any identified machine.** It deletes shaped names only and checks with `lstat`. Repeated deletes are idempotent.
- Still clean from earlier rounds:
  - hashed session keys with one id contract;
  - exclusive `wx` temporary files plus rename;
  - the `resetAt` fence;
  - paths capped at 512 characters, basenames in the prompt at 100, files at 4 KB;
  - no machine-wide reset;
  - collector skips headless sessions;
  - every route bearer-gated under the operator-only prefix;
  - session-start reset authenticated and built with `json.dumps`;
  - `proxied-on-read` with a validated pool read;
  - no closed list widened.

Editorial note, not a finding: in Tests, "A symlink in the directory is skipped" appears twice in the resolver bullet.
