# Round 10 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (170 lines).

**Verdict: MINOR ISSUES (precision only; no design findings)**

## Round-9 findings
- R9-1 (`proxied-on-read` with no remote read): **resolved.** `GET /scope-coherence?scope=pool` merges peers through the existing pool-read pattern, and an unreachable peer is unknown, never zero. This now matches the registry's definition (STANDARDS-REGISTRY.md ~528).
- R9-P1 (machineId source): **resolved.** There is one resolver, which reads `.instar/machine/identity.json`. That matches how PostUpdateMigrator reads it (lines 4222, 19343), and it falls back to `local/`.
- R9-P2 (identity rotation leftovers): **resolved.** Ownership is the directory, and peer directories, including a rotated id's old one and a superseded `local/`, are swept after 7 days by mtime.
- R9-P3 (orphan checkpoints from peers): **resolved.** Both files share the owner's directory, and orphan cleanup runs only in this machine's directory.

## Precision (none blocks)
- P1: the resolver should fall back to `local` only when `identity.json` is **absent**. When the file is present but unreadable, the hook should skip, not write under `local/`, or one session's count splits across two directories. IdentityStore writes atomically (IdentityStore.ts:202–206), so this is rare, but the rule costs one line.
- P2: in a mixed-version pool, an older peer answers `GET /scope-coherence` with the v1 shared record. The pool merge should treat any response without `version: 2` and `scope: "machine"` as unknown for that peer, not as its sessions.
- P3: when used as a directory name, the id should be charset-jailed the way `jailMachineIdForKey` does in WriteDomainRegistry.ts, so a malformed identity file can't produce a path outside `scope-coherence/`.

My lens is otherwise clean:
- Migration reaches existing agents through always-overwritten hooks plus an idempotent rename step.
- The session-start reset is authenticated and limited to `startup` and `clear`.
- Codex going quiet is stated and tested.
- The sweep's limits, timer and own-directory scope are bounded, and it sends no operator or feedback notices.
- Rollback is a revert plus a harmless leftover directory.
- Every state that can't be read (a failed write, a missing id, a peer that doesn't answer) resolves to allow, skip or unknown.
