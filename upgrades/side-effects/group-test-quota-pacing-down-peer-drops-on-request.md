# Side-Effects Review — Group: the quota-pacing down peer drops the connection after the request arrives

**Version / slug:** `group-test-quota-pacing-down-peer-drops-on-request`

**Change class:** capability — ladder: not applicable: no config flag, the quota-pacing pool fan-out test drops its down peer's connection after the request arrives so Node 20 sees the close

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/integration/quota-pacing-routes.test.ts: one case; the stand-in for an offline machine closes on the first request bytes instead of on accept | test-quota-pacing-down-peer-drops-on-request.md | the one changed test file through Turns; receipt named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** servers in tests/ that end a connection on accept
- **Found:** this case, and one unit test that needs only the connect event
- **Differs:** #4825 kept the port held; this changes when the holder drops the connection

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

Ladder Operations passed the code and the test selection of this change on 2026-12-20 (27581b1f, dd9a9f3b) and reproduced a clean result on newer main. This record was added after that review; no reviewed file changed.
