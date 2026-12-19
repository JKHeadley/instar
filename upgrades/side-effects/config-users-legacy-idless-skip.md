# Side-Effects Review — Skip a legacy config.users entry with no id instead of crashing startup

**Version / slug:** `config-users-legacy-idless-skip`
**Date:** `2026-12-18`
**Author:** `echo (Gap Fixes builder session on the Studio); code and test first written by the feedback executor in PR #3405`
**Second-pass reviewer:** `Small Failures (non-author; CONCUR 0e14aecb on r1 a6b5f598; r2 changes wording in records only)`

**Change class:** correction — corrects: observed: feedback item feedback-3a32ab39-f1a4-4f9e-a0fa-777eb1ce60a3 (an agent updated to 1.3.1720 crash-looped at boot: a legacy config.users entry with no id made the initialUsers merge throw "UserProfile.id must be a non-empty string" from the UserManager constructor, though users.json held the full record), first fixed in PR #3405 and re-cut on main 7ebf6d92 — surface: server startup with a legacy config.users entry

## Summary of the change
1. **src/users/UserManager.ts.** In the constructor's initialUsers merge, an entry whose id is not a non-empty string is skipped before upsertUser, with one console.warn naming the entry (by name, or "(unnamed)") and saying how to fix config.json. Nothing from that entry is merged, so users.json is not written. Every other merge failure is unchanged: the existing catch still lets only TestIdentityRefusedError through and rethrows the rest.
2. **tests/unit/user-manager-legacy-idless-config-user.test.ts** (new). (a) A legacy entry { name, role, slackUserId } beside a persisted full profile: the constructor does not throw, the one persisted profile is unchanged byte for byte in users.json, and the warning names config.users, "id" and the entry. (b) Two valid-id entries that collide on a channel still throw "already registered to user alice", as before.
3. **upgrades/next/config-users-legacy-idless-skip.md.** The release note, rewritten in plain words. The executor's generic text, which claimed a review at an earlier head, is replaced.

## Decision-point inventory
- Skip an id-less initialUsers entry — invariant; basis: the entry cannot be merged at all (validateProfile refuses an empty id), so skipping it with a warning is the only outcome other than a crash. It decides nothing about a valid entry.

## 1. Over-block
None. The change only lets a startup through that crashed before.

## 2. Under-block
An entry with a valid id but missing channels or permissions still throws from validateProfile, as before; that is a separate report and is not changed here.

## 3. Level-of-abstraction fit
At the one place the merge happens. The config loader passes config.users through unchanged, and no earlier layer filters it on main.

## 4. Signal vs authority compliance
No authority added: the skip removes a crash and decides nothing about which users exist.

## 4b. Judgment-point check (Judgment Within Floors standard)
None.

## 5. Interactions
The silent-loss high-water marker that follows the merge counts only users that were actually merged, so a skipped entry is not counted. The TestIdentityRefusedError guard is unchanged and runs only for entries with an id.

## 6. External surfaces
One startup warning line per skipped entry. It names the entry's name from the operator's own config; no credential field is printed.

## 6b. Operator-surface quality (Operator-Surface Quality standard)
The warning says what was skipped, why, and the two ways to fix it.

## 7. Multi-machine posture (Cross-Machine Coherence)
Machine-local by design: each machine reads its own config.json at startup; nothing is replicated or stored.

## 8. Rollback cost
Revert: an agent with such an entry crashes at startup again until the entry is fixed by hand.

## Migration parity
None: no installed file changes.

## Seen before

- **Searched:** "config.users", "initialUsers", "UserProfile.id must be a non-empty string" and the history of src/users/UserManager.ts in merged changes and open PRs (18 Dec 2026).
- **Found:** PR #3405 (feedback executor, 18 Nov 2026), this fix, open and never landed; the fixture guard on the same loop (TestIdentityRefusedError) is on main.
- **Differs:** the fixture guard covers only test identities; this covers a real legacy entry with no id, which still crashes on main.

## Evidence
- main 7ebf6d92: UserManager.ts 383 sends every initialUsers entry to upsertUser; validateProfile (317) throws on an empty id; the catch (389-395) rethrows anything but TestIdentityRefusedError.
- The executor's record on #3405: the first test failed before the fix with a not.toThrow assertion and passed after; 54 existing UserManager tests passed in its sandbox.

## Checks
- Narrow type check on the two files: see the handoff.
- Tests not run on this cut: the Studio refuses vitest; the first run is the Mini screen.
