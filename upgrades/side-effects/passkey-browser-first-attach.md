# Side-Effects Review — Passkey Browser Startup

**Version / slug:** `passkey-browser-first-attach`
**Date:** 2026-12-20
**Author:** Echo
**Change class:** correction — corrects: observed: Chrome sometimes times out during initial attachment before the passkey test navigates — surface: the test file allows one fresh browser only after the exact initial timeout and confirmed exit
**Second-pass reviewer:** Ladder Operations

## Summary of the change

Chrome sometimes misses its first 30-second handshake before the test has opened a page. The test now closes that browser, confirms exit and tries once with a fresh profile. The allowance is shared across all cases in the file. Another timeout, a different error or an unsuccessful exit fails the test.

Test-only correction under docs/specs/agent-held-google-passkey.md sections 3.5 and 8. All eleven real browser cases remain.

## Decision-point inventory

Only open() can spend the file allowance. Target.setAutoAttach is awaited before navigation. Nested session errors are caught inside onAttached. Cleanup checks both child termination and absence of a debugging port file. The second open has no retry handler.

## 1. Over-block

Uncertain exit, any different error and a repeat timeout still fail. A slow machine can still miss both deadlines.

## 2. Under-block

One transient failure could otherwise pass unseen. An immediate warning and per-file count expose it. The test does not repeat credential operations or assertions.

## 3. Level-of-abstraction fit

This belongs to the local browser fixture. The production browser, shared lane and verifier keep their behavior.

## 4. Signal vs authority compliance

In keeping with docs/signal-vs-authority.md the receipt is diagnostic only. Its presence or absence cannot award a pass.

## 5. Interactions

The test keeps the browser lock. Extra body time covers a 30-second open, up to 37 seconds closing and margin. Teardown allows four profile removals at 30 seconds each and two closes at 37 seconds each plus margin. A cleanup error still fails.

## 6. External surfaces

Only the test console and a small timestamped row beside the local test lock see counts and elapsed open milliseconds. Diagnostic output falls back to console if the file is unavailable. No product API, user sign-in, secret or new setting is involved.

## 7. Multi-machine posture (Cross-Machine Coherence)

The budget is local to each file invocation. No machine reads another machine's counts or changes its admission decisions.

## Self-action

unbounded-self-action: none. One shared retry per file. No recursive call or background task.

## Rollback cost

Revert this change. Existing test receipts have no operational effect.

## Seen before

- **Searched:** History of the passkey browser fixture, browser lane and Chrome launch code.
- **Found:** On 2026-12-19 at 22:44 and 23:37 Pacific, Chrome timed out on Target.setAutoAttach before navigation. On 2026-12-20 the same timeout appeared during the full check and one isolated repeat. #4468 serialized test Chrome launches. The fixture warms the first browser and the pipe has a 30-second launch ceiling. The Studio still recorded the initial attach timeout in two different cases on 85bb8270.
- **Differs:** The new allowance covers a failed real launch after warm-up and cannot repeat a security assertion.

## Second-pass review

**Reviewer:** Ladder Operations. Requested on 20 December 2026. The pull request description carries the result.
