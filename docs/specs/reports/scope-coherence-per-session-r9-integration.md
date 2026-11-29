# Round 9 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (167 lines).

**Verdict: MINOR ISSUES** (one small design gap in the posture, plus precision)

## Round-8 findings
- R8-1 (relabelled posture / cross-machine eviction): **eviction resolved, posture partly.**
  - The `machineId` stamp, the own-machine-only sweep, record and reset, and the 409 close the cross-machine deletion and the cap pollution.
  - The posture is now named `proxied-on-read`, but no remote read is named; see finding 1.
- R8-P1 (`sessionStart` definition): **resolved.** A reset nulls it, and the guard compares `resetAt`.
- R8-P2 (in-memory counter): **resolved.** It is noted.

## New findings
1. **DESIGN (small) — `proxied-on-read` without a proxied read.**
   - `docs/STANDARDS-REGISTRY.md` (~528) defines `proxied-on-read` as "a named remote read".
   - The spec says only the writing machine ever reads, and the summary is per machine "by design" (`scope: "machine"`). With no remote read at all, that is machine-local in substance, which the round-8 finding was about.
   - The fix is one route option, already the house pattern: `GET /scope-coherence?scope=pool` merges each peer's machine summary, the same way other pool reads fan out (for example `readReaperPoolPeers` in routes.ts ~7087, and the `?scope=pool` reads listed in the Registry First table). The response marks unreachable peers as unknown, never as zero.
   - The hooks keep reading locally, which is correct, because the reader is always on the writer's machine.

## Precision
- P1: **where `machineId` comes from is unspecified.** The generated hooks are standalone scripts. The spec should name the source: `.instar/machine/identity.json` (MachineIdentity.ts:29), written at init (init.ts:620/999/1275). It should also say what happens with no identity file, as on older or unpaired installs (for example the literal `local`, as `sessionBuildContextKeyFor` does in WriteDomainRegistry.ts), so that "own machine" still matches.
- P2: **machine identity can rotate** (Machine Identity Recovery, `GET /identity-changes`). After a rotation every existing file looks like a peer's. The sweep then skips them forever, which is an unbounded leftover, and live sessions get 409 on reset. Fix: the sweep also removes peer-stamped files idle well past any sync interval (for example 7 days by mtime). A live peer session's synced file would have a fresh mtime.
- P3: only the collector file carries `machineId`. The orphan-checkpoint cleanup can't tell a peer's orphan from its own on a synced install. That is harmless (that session's count is already gone), but say so, or stamp the checkpoint file too.

Everything else in my lens holds: the migration through always-overwritten hooks, auth on the reset, Codex going quiet as stated, the sweep's limits and timer, no operator notices, rollback, and the least-harmful results when state can't be read.
