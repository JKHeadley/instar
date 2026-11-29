# Security review, round 9: scope-coherence-per-session

**Verdict: MINOR ISSUES.** 0 DESIGN from the security lens, 3 PRECISION. One label question goes to the cross-machine reviewer instead of being re-raised here.

Grounded against this worktree (origin/main):

- `docs/STANDARDS-REGISTRY.md:528`: the posture definitions.
- `src/core/MachineIdentity.ts`: `machine/identity.json`; `hasIdentity()` can be false; `generateIdentity`.
- `src/commands/init.ts:982`.
- The generated hooks in `PostUpdateMigrator.ts`.

## Round-8 findings

1. "Unified" label (DESIGN, borderline): **substance resolved, label handed off.** "Unified" is gone. But `STANDARDS-REGISTRY.md:528` defines `proxied-on-read` as "a named remote read", and the spec names none: its only reader is co-located. The posture is accurate in substance: operational, never stranded, survives the loss of any peer. The label still needs a ruling. That is a cross-machine semantic call, and I'm not counting it as a security DESIGN finding. The cross-machine or lessons reviewer should rule. If they reject the label, the fallback is a one-line `operator-ratified-exception`.
2. Sweeps deleting other machines' files (PRECISION): **resolved.** Files carry a `machineId`. The sweep, record and reset act only on this machine's files, and a peer-stamped file gets 409.

## New findings (all PRECISION)

1. **The `machineId` source and the case where it's missing aren't specified (§7, posture).**
   - The hooks are standalone scripts. The spec must say they read the same `machine/identity.json` the server uses.
   - It must also say what happens when there's no identity, which is the normal state on an unpaired single machine (`hasIdentity()` false).
   - If the hook stamps nothing, or something different from what the server compares against, the session-start reset gets 409 on the machine's own files. That silently recreates today's dead reset.
   - Fix: one resolver in the shared module, so the hooks and the server can't disagree. An absent id is stored as `null`, and `null` matches `null`. A test covers the unpaired case.
2. **Files from a retired or rotated identity are never swept (§6).** Machine Identity Recovery can change a machine's id, and a machine can leave the pool. Its files then look peer-stamped to every sweeper forever. Fix: a peer-stamped file untouched for a long horizon (7 days), or whose id isn't in the machine registry, may be removed.
3. **A 409 shows that a session id exists on another machine.** The routes are behind the bearer and the operator-only prefix, so the exposure is negligible. Note it anyway, and return no peer `machineId` in the 409 body.

## Checked and clean

- Hashed keys and the one id contract give no path escape.
- Paths are capped at 512 characters, basenames in the prompt at 100, and files at 4 KB.
- A reset rewrites existing files and never creates any. There is no machine-wide reset.
- The collector skips headless sessions.
- Sweep errors stay in the log and a counter.
- Listing and deletion yield to the event loop.
- Every route is bearer-gated.
- The authenticated session-start reset is built with `json.dumps`.
- No closed list is widened, and no registry entries are added.
