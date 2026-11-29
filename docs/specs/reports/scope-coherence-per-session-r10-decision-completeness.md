# R10 — Decision-completeness review: scope-coherence-per-session

Reviewed the round-10 spec against origin/main 8a913a6197 in this worktree. Read-only; no tests run.

**Verdict: CLEAN** (one PRECISION note, left behind)

Counts: `frontloaded-decisions: 4`, `cheap-tags: 0`, `contested-then-cleared: 2` (retention and size limits from R7; the new 7-day peer and 48-hour unparseable windows), `contested-rejected: 0`, `open-user-decisions: 0`

## Round-9 finding

| R9 | Status |
|----|--------|
| 1(a) Where `machineId` comes from, and what happens without it | **Resolved.** One shared resolver reads `.instar/machine/identity.json`, falling back to `local/` when there is none. The source checks out: `MachineIdentity.ts` writes a plaintext `identity.json` under `<stateDir>/machine/`, and `PostUpdateMigrator` (around line 4222) reads `machineId` from it the same way. The "locked-encrypted" case in the code is the separate Threadline `IdentityManager` identity (around line 5781), not this file, so hooks and server can't disagree. A single-machine agent that was never paired works under `local/`, and a test covers it. |
| 1(b) Peer-stamped files in the hooks; whether `.checkpoint.json` carries the stamp | **Resolved by construction.** Ownership is the directory, so a moved session has no file in the new machine's directory and starts from zero. There are no 409s or mismatch cases, a session's two files share one directory, and peer directories are never written. |

## New limits contested

- **7 days for a peer directory.** Basis: well past any sync interval. Counterexample searched for: a live peer session wrongly removed. That would need a session file unchanged for 7 days that is still live, and such a session would at worst start from zero. No false nudge, and nothing in the non-cheap list. Cleared.
- **48 hours for an unparseable file.** Basis: writers always rename a complete file into place, so an unreadable file is debris. Cleared.
- **Exclusive temporary files** (`wx`, pid plus random). This is a correctness fix, not a limit.

## Findings

1. **PRECISION: mixed-version behaviour of `GET /scope-coherence?scope=pool` (Multi-machine posture, "The remote read").** During a rolling update, a peer still on the old version ignores `scope` and answers with the old single shared record: no `version: 2`, and no `sessions` array. The spec says an unreachable peer shows as unknown, but not how an old-shape answer is shown. Recommend one sentence: a peer answer without `version: 2` is shown as unknown (not yet updated), never merged as a session. Add the case to the `?scope=pool` test.

No buried decisions, conditional branches needing a human answer, approval ceremonies or unrouted cross-boundary work remain. An agent can build this spec in one autonomous run.
