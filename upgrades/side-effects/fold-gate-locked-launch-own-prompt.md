# Side-Effects Review — The fold-call isolation gate's locked-launch negative needs that launch's own request

**Version / slug:** `fold-gate-locked-launch-own-prompt`

**Change class:** correction — corrects: observed: the gate's locked-down plugins launch counted as isolated when no marker appeared, even if the launch never reached its first API call, and the claudeMd launch accepted any new request, including one not its own (found 13 Dec 2026 02:10 PT in the rung-5 fold-call read) — surface: tests/integration/foldCallIsolationGateHarness.ts only, no shipped file

## What changes

The real-CLI isolation gate proves that a pool home's inputs do not reach the fold's locked-down launch. Its negative ("no marker", "no canary in a captured body") is only meaningful if the locked launch got as far as the point where the input would fire. Before, the plugins negative had no such check at all, and the claudeMd check counted any request arriving after the launch began.

Now each launch's prompt carries its own nonce, and for the two inputs whose launches point at the local capture endpoint (plugins, claudeMd) the test requires a captured request carrying that locked launch's own nonce. A launch that died at startup, or a stray request from an earlier launch, now fails the test instead of passing it.

Screen 917 (Mini, 13 Dec 2026, timing lines) shows both locked launches already send their prompt to the capture endpoint (plugins: six /v1/messages requests with the prompt; claudeMd: six), so the new requirement holds on today's CLI.

Not changed: the hooks and apiKeyHelper locked launches are not pointed at the capture endpoint (their positive controls depend on it not being so), so their negatives keep the same limit as before. Recorded, not fixed here.

## Decision-point inventory
- One added assertion per capture-pointed input; it can only fail a run that before would have passed without proof.

## 1. Over-block
A CLI version that stops calling the API from a locked launch would now fail this gate. That is intended: the gate could not prove isolation then.

## 2. Under-block
Narrower than before for plugins and claudeMd; unchanged for hooks and apiKeyHelper (see above).

## 3. Level-of-abstraction fit
The shared gate harness, where the negatives are judged.

## 4. Signal vs authority compliance
No change; a test.

## 5. Interactions
The three fold-call-isolation-gate files import this harness. No run time change: no launch is stopped earlier or later.

## 6. External surfaces
None. The launches still talk only to the local capture endpoint, with a placeholder key.

## 7. Multi-machine posture
Runs only where a claude binary is installed; skipped otherwise, as before.

## 8. Rollback cost
Revert one test helper.

## Evidence

Narrow type check of the harness and its three test files with the project's options, 13 Dec 2026 12:21 PT: the same one older error before and after (a TS2352 cast on the exit code, line 116 before and 120 after), no new error. Screen 917 timing lines as above.

## Seen before

Searched: fold-call isolation gate vacuous negative | locked launch no request (records and the rung-5 fold-call read, 2026-12-13)
Found: 2026-12-13, rung5-read-fold-call (02:10 PT): "a locked plugin timeout with no marker, or a locked CLAUDE.md launch after an unrelated hit, can pass. Fix: assert a per-launch matching prompt request."
Differs: this is that fix.

## Second-pass review

**Reviewer:** Increasing Throughput, an independent session that wrote none of this change, 13 Dec 2026 12:22 PT (19e144b2): CONCUR from source: the capture server appends bodies on request end; the locked nonce and the post-reset slice prevent a late positive-control body from satisfying the plugins or claudeMd check; the marker and full negative checks remain. No local run.
