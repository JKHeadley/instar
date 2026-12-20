# Side-Effects Review — the attachment route closes the file before it answers

**Version / slug:** `attachment-answer-after-close`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: the attachment route answered before it closed the file and freed the device's place, so an immediate second request was refused as busy — surface: an answer from the exact attachment route leaves after the file is closed, and a refusal also after the place is free
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one route file and its tests, undone by a revert.

The route lets each device open one attachment at a time. It sent a refusal first, and only then closed the file and freed the place. It also sent the last bytes of a download before it closed the file. A device that asked again at once could get `attachment-open-busy`.

A refusal is now decided as before, but sent after the file is closed and the place is free. A download closes its file before the last bytes are written. The place itself stays taken until the response has finished, as the design asks.

**Evidence:** A whole run of main 2ff29bd5 on a rented Linux machine, 2026-12-20: mobile-native-conversations-gaps.test.ts got `attachment-open-busy` where it expected `attachment-open-retry`. The case took 0.19 s, so no time limit was involved.

**Not run yet:** the tests with this change.

## Decision-point inventory

None added or changed. Every check, its order and its answer stay the same; only the moment of sending a refusal moves.

## 1. Over-block

Less than before: a finished request no longer makes the next one busy.

## 2. Under-block

- **Limits:** one open per device and four per server still count every open file. The place is freed after the close, never before it.
- **The 120-second limit** still answers while a file open hangs, and the place then stays taken, as the design asks.
- **The access checks** run at the same points. A refusal is decided there and sent a moment later. If access is lost in that moment, a refusal is still a refusal.

## 3. Level-of-abstraction fit

The order is fixed in the one place that owns the file and the device's place. Asking each client to wait and repeat would leave the fault in.

## 4. Signal vs authority compliance

No authority change.

## 5. Interactions

- **A close that hangs** delays the refusal. The 120-second limit then answers `attachment-open-retry`, and the place stays taken until the close ends. A download that meets the limit there ends without its last bytes.
- **A close that fails** turns a refusal into `attachment-open-retry` and ends a download without its last bytes. Before, the answer had already left. The files are opened for reading only, so a failing close is not expected.
- Four tests cover these cases: one close, one answer at most, no late write, and the next open works.
- **On the real server**, the media end-to-end test opens a stored photo past its end while the close is held: no answer leaves before the close, and the next open works.
- **The list route** answers last in its own function, with no wait between the answer and freeing its place, so it needs no change.

## 6. External surfaces

The same answers and codes. `attachment-open-busy` appears less often.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design, as before: the route serves files on its own disk and counts its own open files.

## Self-action

unbounded-self-action: none; no new controller, loop or timer.

## 8. Rollback cost

Revert the commit. No setting or stored data changes.

## Seen before

- **Searched:** the history of mobileAttachmentContentRoute.ts and our full-run journal since 1 December (499 finished runs)
- **Found:** 2026-12-01, #3807, which added the route; no earlier change to this file and no run whose final result names this test file
- **Differs:** this is the first correction of the order in which the route closes, frees and answers

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
