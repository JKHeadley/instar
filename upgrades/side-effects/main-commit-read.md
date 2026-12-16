# Retry a temporary failure when reading a new main commit

**Change class:** correction — corrects: observed: release 1.3.2222 started a full check after the first commit lookup returned no usable metadata — surface: local verification of a new main head

## Decision-point inventory

The service supplies a freshness check only to the initial main lookup. The command adapter allows one more read after a recognized transport or gateway error. A retry has at most two seconds within the original thirty seconds.

## 1. Over-block

An unknown diagnostic, missing environment, malformed result or exhausted budget leaves the ordinary verification path in charge. A different command format may miss an opportunity to recover.

## 2. Under-block

A recovered response still needs the existing release proof or equal-tree proof. Parent coverage must survive the wait. The release health decision still checks authoritative main.

## 3. Level-of-abstraction fit

The command adapter recognizes read failures. The coordinator alone knows whether the observation is current. Neither the tree comparison nor the merge checks gain retries.

## 4. Signal vs authority compliance

A temporary error permits one read. It grants no verification credit and cannot cancel a run.

## 5. Interactions

A moved head, stopped service, changed generation or lost lease invalidates the observation. The normal independent baseline remains due on its original schedule.

## 6. External surfaces

The existing journal gains the observed commit identifier, category, attempt and elapsed milliseconds. The diagnostic excludes command output, request addresses and exception text.

## 7. Multi-machine posture

Lease ownership, holder and epoch must still match. No peer receives new authority.

## 8. Rollback cost

Revert the change. There is no state migration.

## Seen before

- **Searched:** Main verification journal, release commit objects and the command adapter.
- **Found:** On 2026-12-16 the release at 64311b97 had no usable commit information at the decision. Both saved file layouts passed offline classification. The original command error is unknown.
- **Differs:** Only a recognized temporary failure can trigger another lookup. The release rules stay in place.

## Self-action

An unresolved current observation takes the normal verification path. A stale observation cannot act.

## Second-pass review

**Second-pass reviewer:** Small Failures (non-author) concurred after independent static review of code tree 1004de07.

The retry is immediate. An unfamiliar command diagnostic falls back to a full check. The tests cover a changed lease or head, but do not directly remove a queued parent during the lookup.

## Unverified

The tests need an ordinary scheduled screen. The saved evidence cannot establish whether this particular failure would have recovered.
