# Side-Effects Review — A finished peer result is taken in on a slow line

**Version / slug:** `group-finished-result-slow-read`

**Change class:** correction — corrects: observed: on 2026-12-21 finished passing results from the M5 waited 26 minutes in all to be taken in, #4917 14.7 and #4938 7.7 of them, because the coordinator stopped listening after 6 seconds to a read that may take 30 — surface: for a finished result only, the coordinator waits up to 30 seconds for the answer whether the change is still open

## Three questions

1. **Harm removed, and how often:** a finished, passing result is not taken in because the answer to one question is thrown away after 6 seconds, and the machine that made it stands idle: eight results since 20 December, 26.2 minutes on 21 December.
2. **Smallest change:** one limit, for this one read, set to the read's own 30 seconds, plus one line that ends the pass if the service stopped meanwhile, because the longer wait makes that likelier.
3. **Left out on purpose:** the other 6-second reads; a stepwise longer limit; freeing the machine for new work before its result is taken in.

## What changes

`pollPeers` asks `isPrOpen` before it imports a finished ordinary result. `onePeerRead` raced that read against 6 seconds although the read's own limit is 30. One new constant, `PEER_LIMITS.completionOpenMs` (30 seconds), is used for this one read. All other callers keep 6 seconds.

## Decision points
- **Over-accept:** none. Only `true` imports. The checks after the wait are unchanged: same attempt, still queued, same request revision, same peer; then lease, record and signature.
- **Late answers:** an answer after the limit is dropped, as before.
- **Stop during the wait:** a longer wait makes a shutdown in the middle likelier, and only the closed-change branch checked for it. The pass now ends at once when the service has stopped or is restoring; the saved queue keeps the reservation and the next start asks again.
- **What waits:** the one poll pass, up to 24 seconds longer. The verifier's 30-second timer does not wait for a pass: a later tick skips the running poll and does the rest of its work. Other peers are polled at the same time in the same pass. Trial receipts, read at the end of a pass, can come up to 24 seconds later.
- **Why the full limit from the first try:** the result is finished, so a short first try saves nothing and costs one more half minute.

## Self-action
unbounded-self-action: none added; the same single read per pass, never two at once for one attempt.

## Signal vs authority
No authority added or removed.

## Multi-machine posture
machine-local BY DESIGN: only the landing lease holder polls. Installed on the Studio and the M5 together.

## Rollback cost
Revert the commit; no stored state.

## Seen before

- **Searched:** the retained verify log for this read's misses, the earlier six-second count of 21 December and Scaling's note for a longer limit after two misses
- **Found:** 50 misses in the retained log; eight finished results waited, seven of them on 21 December for 26.2 minutes
- **Differs:** a longer limit only after two misses would still cost a minute each time; nothing else covers this read

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-21; the answer is recorded in the pull request's description.
