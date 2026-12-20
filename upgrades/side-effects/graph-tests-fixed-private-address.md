# Side-Effects Review — a network change on the test machine no longer fails the graph tests

**Version / slug:** `graph-tests-fixed-private-address`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: 45 graph test cases failed in one full run because the laptop running them changed networks — surface: the graph test peers use one fixed private address that leads to the machine itself
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: test files only, undone by a revert.

The graph tests start two or more peers on one machine. The peer rules refuse loopback as a peer address, so the tests used the machine's own private address. When a laptop changed networks during a run, the tests failed in two ways: no address at set-up, or an address the fetch guard had not seen when the file started.

Every test peer now has one fixed private address, `10.255.255.254`. A small helper sends a connection for it to this machine itself. Only the socket's target changes, so the address rules, the endpoint resolver and the request still see a private address. The one child process that contacts a peer calls the helper too. The fetch guard admits the address only after the helper is installed. Every assertion stays.

**Evidence:** The full run of #4860 on 2026-12-20 lost 45 graph cases while the laptop running it rejoined Wi-Fi: 18 stopped with `actual-private-interface-required-for-real-resolver-test` and 27 with `graph-peer-unavailable-other`. Run alone with an address that changed after the file started, the old fetch guard gave that second label.

**Checked alone:** the helper with built-in fetch, an undici agent and `http.request`, on Node 22 and 24; the new guard code on a machine that reports no network: refused before the helper is installed, answered after it, other private addresses still refused.

**Not run yet:** the test files themselves.

## Decision-point inventory

None added or changed in the product. The test fetch guard admits one more address, only after the helper sends it to this machine.

## 1. Over-block

None.

## 2. Under-block

A connection to the fixed address cannot leave the machine once the helper is installed, and the guard refuses it before that. The tests no longer send over the machine's real network interface; what they check is the address rules, the resolver and the peer protocol.

## 3. Level-of-abstraction fit

One helper replaces the same address search in three places.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

The helper wraps one Node socket method in the test process and passes every other connection on unchanged. Repeated calls install it once.

## 6. External surfaces

None.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a test run has no state to share between machines.

## Self-action

unbounded-self-action: none.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the history of the two graph helpers and of the fetch guard, and every use of the machine's interface list under tests on main
- **Found:** 2026-12-09 the fetch guard refused the machine's own address and 175 integration tests failed; 2026-12-10 #4522 made the guard admit the addresses the machine has when a test file starts
- **Differs:** the earlier change still depended on the machine's address staying the same; this one does not use the machine's address

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
