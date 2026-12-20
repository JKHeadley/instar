# Side-Effects Review — two long simulated waits poll less often

**Version / slug:** `semaphore-test-fewer-simulated-polls`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: two cases of the host semaphore test poll real files about 840 times to pass 70 simulated minutes, which took 32 of the file's 51 seconds — surface: the poll interval those two cases give the semaphore
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one test file, undone by a revert.

Two cases use a pretend clock to wait 50 and 20 minutes. The clock is free, but every poll reads and writes real files. At one poll per five seconds that was most of the file's time.

They now poll every 30 and every 20 seconds. The first case did about 600 polls for a simulated wait of 50 minutes and does about 100. The second did about 240 for 20 minutes and does about 60.

**Evidence:** On the Studio, 2026-12-20, this file took 50.6 s: 26.8 s in the first case and 5.7 s in the second. In the last 14 full runs that list it, it took 31 to 115 s.

**Not run yet:** the test file with this change, so its new time is not known.

## Decision-point inventory

None in the product.

## 1. Over-block

None.

## 2. Under-block

Every assertion stays. The first case still tells the tuned 50 minutes from the default 45: its poll is 30 seconds and the two are five minutes apart. The second still needs its slot within 21 minutes, and one poll is at most 21 seconds. The default interval keeps its own checks: the jitter case and the polling cases use it.

## 3. Level-of-abstraction fit

The poll interval is an option the semaphore already has.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

A waiting suite renews its ticket at each poll, and a ticket lives 60 seconds. Both intervals stay below that, as in real use. The coordinator's claim lives 120 seconds and is renewed at each poll of the second case.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a verifier change. Every machine that runs the tests gets it from the checkout.

## Self-action

unbounded-self-action: none; none added: test only.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of host-test-runner-semaphore.test.ts
- **Found:** 2026-10-23, #2310, and 2026-10-28, #2449, added these two cases with the default five-second poll; 2026-12-17, commit 4fbc2577fd, changed the process ids of its fixtures
- **Differs:** no earlier change looked at how many polls a simulated wait needs

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
