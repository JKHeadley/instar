# Round 11: adversarial review of scope-coherence-per-session

**Verdict: SERIOUS ISSUES** (one design finding, a small fix)

Grounded against origin/main source in this checkout.

## Round-10 findings

| Round 10 | Status |
|---|---|
| P1, machine id in a path | Resolved. The id must match `^[A-Za-z0-9_-]{1,64}$`; a missing file means `local/`, and an unreadable file or a bad id means the hooks skip. Real ids (`m_` plus 32 hex) pass. |
| P2, peer deletes by age | Resolved. No machine deletes another's files by age. The retirement rule that replaced it is R11-1. |
| P3, unreadable-file scope | Resolved: the rule is dropped. |
| New: `lstat`, symlink skip, name-shaped deletes, UTF-8 byte contract, legacy headerless send | Sound. |

## New findings

**R11-1 (DESIGN): retirement is inferred from an absence, and the registry reads as empty when it fails (Multi-machine posture).**
- A peer directory is removed "when that machine id is no longer in the pool's machine registry".
- `MachineIdentityManager.loadRegistry()` (`src/core/MachineIdentity.ts:497`) returns `{ machines: {} }` when `registry.json` is missing.
- The file's own comment at `ensureSelfRegistered` names "a registry wiped by sync corruption or a manual cleanup" as a real case.
- A wiped, not-yet-synced or freshly re-paired registry therefore makes every peer look retired. The sweep deletes every peer directory, and on a synced install those deletes reach the live peers.
- That is an absence-of-evidence trigger for a destructive action, the thing round 8 closed off.
- Revocation in this codebase is sticky and positive. A revoked machine stays in the registry with `status: 'revoked'` or `revokedAt` (`isRegistryEntryActive`, lines 150 and 553–563). Under the "absent" rule, a revoked machine's directory is never removed at all.
- Resolution: remove a peer directory only on positive evidence. That means its registry entry is present and not active by `isRegistryEntryActive`, read from a registry that loaded without error and contains this machine's own active entry. Never act on absence, an empty registry or a load error. Add tests:
  - a missing or corrupt registry removes nothing;
  - a revoked entry's directory is removed;
  - an active-but-offline entry is kept.

**P1 (PRECISION): two machines can both sweep `local/`.** "A machine with an identity treats a leftover `local/` as its own." On a synced install, every paired machine then treats the same `local/` as its own and sweeps it. The impact is nil once no machine is writing there, but say which machine cleans it up: any one is fine, since the deletes are idempotent. Or say that every machine may.
