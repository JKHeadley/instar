# Round 12 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (175 lines).

**Verdict: CLEAN** (one precision note, no design findings)

## Round-11 findings
- R11-1 (P20 retirement with no unmeasurable case): **resolved.**
  - Retired now requires a clean registry load, this machine's own active entry, and the peer present but not active (`isRegistryEntryActive()`, MachineIdentity; used in commands/machine.ts:222).
  - Every can't-tell case (missing, empty, corrupt or partial registry, or an absent entry) removes nothing.
  - Grounded: `loadRegistry()` returns an empty registry for a missing file (MachineIdentity.ts:498–500) and throws `REGISTRY_CORRUPT` for a malformed one (503–505). The "own active entry" requirement correctly turns both into "remove nothing".
  - Revoked machines stay in the registry (sticky revocation, ~553–560), so they are now cleaned up.
- R11-P1 (characters vs bytes in the tests): **resolved.**
- R11-P2 (registry path, read fresh): **resolved.** `.instar/machines/registry.json` through `MachineIdentityManager`, read on every sweep.

## New in this round, checked
- Pairing transition: once an identity exists, `local/` is never read for counts. The leftover `local/` is age-swept as this machine's own within 48 hours, and a peer never removes it by retirement. This is consistent with the session-moves-machine rule, with no split counts and no misattribution.
- Temp-name format: `<key>.json.tmp-<pid>` and `<key>.checkpoint.json.tmp-*` match the sweep's exact-name allowlist (item 1 and Multi-machine posture), so no temp file escapes cleanup and nothing else is deleted.
- Resolver visibility: a 503 from the routes and the `resolver` field in the summary make a counter that has silently switched off observable, with no notice raised. That fits Standard B (no notice source) and P20 (unmeasurable reported as such).

## Precision
- P1: `SafeFsExecutor` has `safeRmdirSync` (SafeFsExecutor.ts:607), not `safeRmdir`. Name the real call.

Lens summary:
- Migration for existing agents: always-overwritten hooks plus an idempotent rename.
- Backward compatibility: the routes' only production callers are the session-start hooks, updated in the same change.
- Posture: proxied-on-read, with the named pool read.
- Self-heal: there is no notice source.
- Backup: the counts are throwaway.
- Rollback: a revert plus a harmless leftover directory.
- Observability: the resolver field and the sweep counters.
- Off switch: no config switch, as today; recorded in Left behind.
