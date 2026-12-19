# Side-Effects Review — Group: the snapshot-replay test waits for its first row

**Version / slug:** `group-usage-ledger-async-scan-first-replay-wait`

**Change class:** capability — ladder: not applicable: no config flag, the change only lets one unit test wait for the first replayed row instead of assuming the first scan tick reaches it

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/unit/UsageLedger.asyncScan.test.ts: one scan tick before the exact first-row check becomes a loop of at most 10 ticks while the target has no row; every assertion is unchanged | usage-ledger-async-scan-first-replay-wait.md | screened through Turns on main 3df50ee1 (focused route); the receipt is named in the description |

The member names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** cut on main 3df50ee1, the commit's only parent.
- **Before READY:** the focused route runs the change once, with no retry. The Chief's 20-run proof of the file under load is recorded separately (Turns). Product code is untouched.

## Self-action
unbounded-self-action: none; none added: test only, with a fixed 10-pass bound.

## Signal vs authority
No authority added: the first nonempty result must still be exactly one replay row at byte 0, and every later check stays exact.

## Multi-machine posture
Not a verifier change: a unit test file only. No paired install.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for usage-ledger reviews; tests/flaky-list.json for this file
- **Found:** 2026-11-13 (usage-ledger-async-scan, #3136) and 2026-11-27 (bounded transcript batches, #3999, which added this test)
- **Differs:** those built the async scan and the bounded replay; this one only stops the test from assuming the first tick reaches the target

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. PASS 79eb9cdb on asc1b 8522404f (the source and test hunk are unchanged in this commit).
