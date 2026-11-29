# Round 11: scalability review of scope-coherence-per-session

**Verdict: MINOR ISSUES** (1 DESIGN, 1 PRECISION)

Source read: `src/core/MachineIdentity.ts:144-151` (`isRegistryEntryActive`), `:553-563` (sticky revocation), `:824-845` (`revokeMachine`, `removeLocalIdentity`).

## Round-10 findings

- **R10-1 (the parse check bringing back file reads): resolved.** The sweep only lists files and checks their age. Entries are checked with `lstat` and filtered by name pattern.
- **R10-2 (empty peer directories never removed): resolved, but only for a machine that actually leaves the registry.** A retired machine's directory is now removed as a whole. Finding 1 shows that removal condition is close to never met in practice.

## Findings

1. **DESIGN: "no longer in the pool's machine registry" almost never happens, so retired machines' directories pile up again (Multi-machine posture).** The registry doesn't delete retired machines; it marks them. `revokeMachine` stamps `status: 'revoked'` / `revokedAt` on the entry, and revocation is deliberately sticky, refusing to re-register a revoked machine (`MachineIdentity.ts:553-563`). `instar leave` (`removeLocalIdentity`) removes only the local identity files, not the registry entry. As specified, a revoked machine's directory is never removed. A machine reimaged with a new `machineId`, whose old id is never revoked, also stays "registered but disconnected" forever. Because round 11 dropped the age sweep for peer directories, the R9-1 growth comes back for exactly the cases it was meant to cover: up to about 4 MB per departed id, listed by every sweep, for good. The spec is wrong about how the registry behaves. **Fix:** treat a peer as retired when its entry is absent **or** `isRegistryEntryActive(entry)` is false (revoked). For a registered but long-silent id, either accept the leftover explicitly (bounded per id) or add a long backstop, such as 30 days unchanged.

2. **PRECISION: "retired" is decided from a missing entry, so an unreadable registry could delete live directories (Multi-machine posture, fail-open).** If the registry fails to load, or loads empty (a partial sync, a parse error, a fresh standby), every peer id looks "not in the registry", and one sweep removes every peer directory. The harm is limited: lost counts mean later nudges, and both files go together. But it is an outage nobody would see. **Fix:** remove peer directories only when the registry loaded, parsed and contains this machine's own active entry. Otherwise skip peer removal for that sweep and count the skip.

Everything else stays bounded. The hot path is unchanged. This machine's directory is held at the 1,000-session target. The sweep is async, batched and one at a time.
