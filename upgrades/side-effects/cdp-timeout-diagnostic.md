# Side-Effects Review — Browser timeouts say where and how long

**Version / slug:** `cdp-timeout-diagnostic`
**Date:** `2026-12-16`
**Author:** `echo (Small Failures builder session on the Studio)`
**Second-pass reviewer:** `Increasing Throughput (non-author; independent static review of revisions 0 and 1, CONCUR)`

**Change class:** correction — corrects: observed: the real-Chrome passkey fixture test failed seven times between 3 and 16 Dec 2026 (the last on #4737) with a bare `cdp-timeout:Target.setAutoAttach` that did not say which call timed out or how long it waited, so a slow Chrome could not be told from a late test process; each sighting passed when run again alone. — surface: the Chrome CDP command timeout message

## Summary of the change

ChromeCdpReloginBrowser.send() rejects a command that gets no answer within its limit with `cdp-timeout:<method>`. The message keeps that prefix and adds ` (to browser|session, limit N ms, elapsed M ms)`: whether the command carried a session id, the limit it was given, and the time from send to the timer firing, measured with `performance.now()`. The session id itself is not printed.

Only one Target.setAutoAttach call can reach a test: the first command after launch (no session, with the launch limit). The nested call for popups and frames runs from onAttached, which catches its errors. So the seven sightings were all the launch handshake, and the new fields say how long it really waited.

**The one way this could do harm, and why it does not:** code that compares the exact message text would stop matching. Nothing does: the only references to the text are two comments (src/core/ChromeCdpReloginBrowser.ts and tests/setup/browserLane.ts), and the prefix is unchanged for anything that reads it.

**Proportion:** Tier 1. 1 source line group (the timer callback and a comment), 1 new unit test file, 1 commit plus these records.

## Decision-point inventory

- send() timeout message — modify — adds destination, limit and elapsed; no decision changes.

## 1. Over-block
None.
## 2. Under-block
None.
## 3. Level-of-abstraction fit
The timer that decides the timeout is the one place that knows the limit and the start time.
## 4. Signal vs authority compliance
- [x] No — a message only.
## 4b. Judgment-point check (Judgment Within Floors standard)
No new judgment.
## 5. Interactions
Pending-request cleanup and every limit are unchanged.
## 6. External surfaces
None; the message may appear in logs and test failures.
## 6b. Operator-surface quality (Operator-Surface Quality standard)
No operator surface.
## 7. Multi-machine posture (Cross-Machine Coherence)
None.
## 8. Rollback cost
Low; revert restores the bare message.

## Migration parity
Existing machines receive it on their next instar update; no migration.

## Tests and thresholds
No limit or retry changes. tests/unit/chrome-cdp-timeout-diagnostic.test.ts drives send() against a transport that never answers: the browser form with an explicit 1200 ms limit distinct from the 1000 ms default, the session form, and a thread held 1600 ms with a bounded Atomics.wait reported as elapsed of at least 1550 ms. Focused screen: unit 76/76, integration 32 passed and 2 skipped (real Chrome), e2e 6/6, type check passed.

## Unverified, stated plainly
Elapsed near the limit says only that no reply was processed by the deadline; it does not prove a slow Chrome. Elapsed well above it says the timer was delivered late, without saying why.

## Revision 1
Increasing Throughput's notes: the code comment no longer claims a near-limit elapsed proves a slow Chrome; the browser-form test uses a limit distinct from the default; the late-timer test holds the thread with Atomics.wait instead of spinning.

## Seen before

- **Searched:** the local-verify run logs and journal for `cdp-timeout:Target.setAutoAttach` in tests/integration/passkey-browser-fixture.test.ts; ChromeCdpReloginBrowser.ts history, including the launch-handshake limit note at the first Target.setAutoAttach; tests/setup/browserLane.ts.
- **Found:** sightings on 2026-12-03, 2026-12-10, 2026-12-12 (two), 2026-12-15 and 2026-12-16 (two, the second on #4737). Earlier work gave the launch handshake its own longer limit, added a warm-up launch and the one-Chrome-at-a-time browser lane.
- **Differs:** those changes moved limits and scheduling; this changes no limit and adds the evidence (call site, limit, elapsed) the next sighting needs.

## Conclusion
A CDP timeout now carries the evidence needed to tell a slow browser from a late process, with no behaviour change.

## Second-pass review

Increasing Throughput, independent non-author reviewer, 16 Dec 2026: CONCUR on revision 1 over main a0e317f7. Static review.
