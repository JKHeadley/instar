# Side-Effects Review — Presence-proxy dead-session cases move to their own file

**Version / slug:** `presence-proxy-liveness-split`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: observed: presence-proxy took 73 to 80 s in all 22 Studio full runs on 11 Dec, about 32 s of it three dead-session cases waiting out a fixed 5 s liveness re-check one after another — surface: tests/e2e/presence-proxy.test.ts (tests only)`

This is a Tier 1 change: tests only, reversible by a revert.

## Summary of the change

The three dead-session cases (leaves dead-session recovery, recovers from a transient isSessionAlive false negative, does not announce a stopped or finished session) move from tests/e2e/presence-proxy.test.ts to the new tests/e2e/presence-proxy-session-liveness.test.ts, under the same describe nesting so test names are unchanged. The helpers and per-test setup they use are copied byte for byte.

## Decision-point inventory

- None.

## 1. Over-block

None.

## 2. Under-block

None: every case appears once; no assertion or observation window changes.

## 3. Level-of-abstraction fit

The time is a fixed 5 s re-check in src/monitoring/PresenceProxy.ts that ignores the test timer multiplier; making it scale is a src change for a later car. This tests-only car only moves the cases that wait on it.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: tests only.

## 4b. Judgment-point check

None added.

## 5. Interactions

The fixed-wait ratchet: the moved cases hold no counted fixed wait, so the new file needs no baseline entry, and the original file's count does not rise. The copied helpers now exist in two files.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine.

## 8. Rollback cost

Revert the commit.

## Conclusion

The same cases in two files the test line can run in parallel.

## Screen

run-588 (Mini, 11 Dec evening): GREEN-FOCUSED, tsc 0, lint 0; presence-proxy-session-liveness 41.7 s (Turns 1ec2309f).

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message f5dd1c08-5adc-4975-82b5-40d56803863f, harm-only, one round: "CONCUR on exact tree 1a1dfd8d2350ed3636af694f3206f3fc8891bca2. The three dead-session cases are moved without changing their bodies, helper logic, suite nesting, or waits. ..."
