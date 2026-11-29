# Round 11 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (173 lines).

**Verdict: MINOR ISSUES** (one small P20 gap in the new retirement rule, plus precision)

## Round-10 findings
- R10-P1 (unreadable identity falling back to `local/`): **resolved.** `local/` applies only when the file is missing; an unreadable file or a failed pattern means skip.
- R10-P2 (old-version peers): **resolved.** A strict v2 shape check, otherwise "unknown (older version)".
- R10-P3 (id as a path): **resolved.** `^[A-Za-z0-9_-]{1,64}$`, plus `lstat`, skipping symlinks, and deleting only exact name shapes.

## New findings
1. **DESIGN (small) — P20: "absent from the registry" is treated as proof of retirement, with no unmeasurable case.** Peer directories are now removed when "that machine id is no longer in the pool's machine registry". Contesting both directions, against the source:
   - **Symbol present, state absent.** If the registry file is missing, unreadable, empty or not yet synced (a fresh clone, a parse error, a pull that is mid-way), every peer reads as "not in registry" and gets deleted. The spec gives no result for an unmeasurable registry. Fix: an unreadable or empty registry means *skip all peer removal* for that sweep.
   - **State present, symbol absent.** `MachineIdentity` keeps revoked machines in the registry with `status: 'revoked'` / `revokedAt` (MachineIdentity.ts 560, 656). They are never deleted, so a revoked or departed machine's directory is never removed. Fix: retirement = absent **or** revoked.
   - The harm either way is bounded: a delayed nudge, or a few MB of leftovers. That's why this is small, but the standard requires both cases to be named.

## Precision
- P1: the id contract now counts UTF-8 bytes (item 2), but the Tests key-rule bullet still says "a 1,024-character id … a 1,025-character id". Make it bytes, using the shared non-ASCII boundary set.
- P2: name which registry the sweep reads (`.instar/machines/registry.json` via `MachineIdentityManager`). Say that it reads it per sweep rather than caching it, so a machine that is re-added the same hour isn't swept.

The rest of my lens is clean:
- Migration reaches existing agents through always-overwritten hooks and an idempotent rename.
- The reset is authenticated, and a headerless reset still works on installs with authentication off.
- Codex going quiet is stated.
- The sweep is limited to this machine's directory, with brakes, and sends no notices.
- The pool read marks peers it can't read as unknown.
- Rollback is a revert plus a harmless leftover directory.
