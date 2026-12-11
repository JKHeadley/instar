# Side-Effects Review — Fixed waits in 52 test files become condition waits or marked scenario waits

**Version / slug:** `fixed-wait-group-1`
**Date:** `2026-12-11`
**Author:** `echo` (patches drafted by four helper sessions from one brief; every diff read by the author)
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: test files that slept a fixed time instead of waiting for the condition, and lost races on a loaded machine — surface: 52 files under tests/ plus tests/unit/test-fixed-wait-ratchet.baseline.json`

This is a Tier 1 test-only change and is reversible. The author has not run it, because the coordinator owns the test slots.

## Summary of the change

In each file a fixed sleep of 50 ms or more that waited for something to happen is replaced with `await waitFor(() => <the condition the next assertion checks>, <ms>)` from tests/helpers/setup.ts; the timeout is at least the old wait. A sleep that is the scenario (observing that nothing happens over a period, a deliberately slow stub, a real timeout) stays and gains `// fixed-wait-ok: <reason>` on the same line. Some polling loops with their own deadline become one waitFor. The ratchet baseline is regenerated on the result.

## Decision-point inventory

- No production decision point changes.

## 1. Over-block

None. Nothing new is refused.

## 2. Under-block

Two risks were checked when reading the diffs and remain for the screen to show: a waitFor on an exact count (`=== 2`) can time out if a further event arrives first, which fails loudly rather than passing; and where a sleep before an "exactly N" check becomes a wait for N, a late extra event has less time to arrive before the check. Negative checks ("nothing happens") kept their sleeps with the marker.

## 3. Level-of-abstraction fit

Test files only, using the shared waitFor and the ratchet's own marker.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: this change adds no signal and no authority.

## 4b. Judgment-point check

None added.

## 5. Interactions

The ratchet baseline is shared: a later car that adds a fixed wait to one of these files now meets a lower count.

## 6. External surfaces

None.

## 7. Multi-machine posture

None; test files only.

## 8. Rollback cost

Revert the commit; the baseline returns with it.

## Conclusion

52 files wait for conditions rather than fixed times; 215 counted fixed waits leave the ratchet count.

## Screen

Screened on the Mini by echo-studio-turns: run-555 on union 2b110987edad2123259e45c8d6cc05ce306b1532 (cars 41 + 42 on 3965f5b9), 176 files: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0. The changed test files also ran 10 times each in two waves of 5 (union 914fba74; identical files): integration and e2e 10/10, unit 10/10 apart from MacDesktopHostCapture, which fails identically on plain main in that bare repeat harness and passed under the kit in run-555.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 1ea9770c-dedf-49f7-9e28-8da2a2722a5e, harm-only, one round: "CONCUR on exact tree 67050c35321cef2621d3bd452a81c5a796fbdc9e. I reviewed the full 52-test-file diff, including the replacement waits and retained fixed observation windows. The RelayE2E synchronous-disconnect issue is gone with that file dropped; I found no remaining concrete test weakening."
