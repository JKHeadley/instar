# Side-Effects Review — a peer's failed run of a pull request says why it failed

**Version / slug:** `peer-pr-failure-detail`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** capability — ladder: not applicable: no config flag, a red PR answer from a peer also carries its masked failure lines
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: information only, undone by a revert.

When a peer machine runs a pull request's tests and they fail, the coordinator imports only the record. The reasons and each failed file's first error stay in the peer's own log, so reading why means going to that machine.

**On the peer:** a red pull request run also puts `run` (reasons and failures) in its signed answer. The new pure function maskedPeerPrRun masks every text field (private key blocks and recognized credentials) before it is cut and before it leaves the machine. At most 50 reasons and 30 failures are kept. A file name that masking would change is dropped whole. parsePeerMainRun then checks and bounds the result as it does for a run of main. Green, error and cancelled answers are unchanged.

**On the coordinator:** importing such an answer writes one `run-detail` audit line with source `peer-import`, the peer's machine id and the attempt id.

**In the report script** local-verify-import-related-review.mjs: it counts each run once, by its first line. The coordinator's short line has no refusal counts, so it could have hidden the peer's full line. The script now skips it.

**Evidence:** An earlier carrier with the same source change, 4ebc0865 on main fb7fa48e, passed its focused screen on 19 December. This one is the same change on a newer main, with the report script added. By hand here: six checks of the masking and the limits, and the report script's tests.

**Not run yet on this carrier:** the test files in the real test runner.

## Decision-point inventory

None. No gate, verdict, record, journal or flaky history reads the new detail.

## 1. Over-block

None: nothing is refused that was accepted before.

## 2. Under-block

A stacked start's answer goes to the provisional store and writes no line. An older peer sends no detail, so its red run still writes nothing on the coordinator. The limits bound the entries kept, not the work on a malformed list.

## 3. Level-of-abstraction fit

It reuses the field, the bounds, the parser and the masking helpers that exist. No new wire field.

## 4. Signal vs authority compliance

Signal only. The coordinator writes a log line.

## 5. Interactions

- **The signature** already covers `run` in every answer, so the detail is signed and checked like that of a main run.
- **Size:** a few kilobytes at most; the peer keeps only its last few answers.
- **The one reader of these lines**, the report script above, skips the new one.

## 6. External surfaces

One new kind of line in a local log file. An unrecognized secret format in a failure message is not masked; the peer's own log already holds the same text.

## 7. Multi-machine posture (Cross-Machine Coherence)

Mixed versions are safe both ways. An older coordinator already accepts and checks `run` on any finished answer and ignores it for a pull request. A newer coordinator with an older peer writes nothing new. The detail appears once both machines have the change.

## Self-action

unbounded-self-action: none; one bounded log line per imported red answer.

## 8. Rollback cost

Revert the commit. Only the extra log lines stay behind.

## Seen before

- **Searched:** PeerMainRun in peer.ts, the run-detail lines of LocalVerifyService.ts and everything that reads them
- **Found:** the same detail already travels for a failed check of main, in the signed answer's `run` field; the peer already writes the full line to its own log. An earlier carrier of this change, of 2026-12-19, was never issued
- **Differs:** a failed run of a pull request now carries the detail too, masked first

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
