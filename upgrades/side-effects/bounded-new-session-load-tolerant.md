# Side-effects review: bounded-new-session test bounds tolerate a loaded machine

**Version / slug:** `bounded-new-session-load-tolerant`
**Date:** `2026-12-05`
**Author:** `echo (Small Failures, Big Delays)`
**Tier:** `1`
**Second-pass reviewer:** `not required (test-only change, no decision point)`
**Change class:** `Change class: no-behaviour-change — tests`

## Summary of the change

`tests/unit/bounded-new-session.test.ts` only. `beforeEach` set `NEW_SESSION_TIMEOUT_MS = 400` and `NEW_SESSION_LOOKUP_TIMEOUT_MS = 300` for every case. On the loaded M5 screen (5 Dec 2026), starting the fake tmux shell took over 400 ms, so 'a normal create returns without a lookup' threw "tmux session creation unconfirmed", and the fake 'fail' fell into the timeout path whose lookup confirmed the attempt, so 'a non-timeout tmux error keeps today's path' did not throw (line 70). Both passed on the Mac Mini and the Studio.

Now the default bounds are 5 s; `hangCreate()` sets the 400 ms create bound only in the cases that use a hanging fake, and `hangLookup()` sets the 300 ms lookup bound only in the stalled-lookup case. The fakes hang for 30 s, so a short bound always fires first. The two elapsed checks become `< HANG_MS / 3` (10 s): without the SIGKILL they would wait out the 30 s hang, so they still prove the kill.

## Decision-point inventory

None. No product code changes; the product's bounds (10 s create, 5 s lookup) are unchanged.

## 1. Over-block

No issue identified.

## 2. Under-block

The elapsed checks are looser (10 s instead of 2.2 s). They still separate a killed client from one that waits out the 30 s hang, which is what they test.

## 3. Level-of-abstraction fit

Right layer: the timing assumption lived in the test fixture.

## 4. Signal vs authority compliance

Not applicable.

## 5. Interactions

None: the static bounds are reset in `beforeEach` and restored in `afterAll` as before.

## 6. External surfaces

None.

## 7. Multi-machine posture

Not applicable: test-only.

## 8. Rollback cost

Revert the commit.

## Evidence

M5 screen receipts (~/.instar/echo-group-screen-3snp61dw on the M5): the two failures above. Mac Mini focused run of this file on the committed head is the publication check.
