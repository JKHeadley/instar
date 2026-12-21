# Side-Effects Review — Connect attempt window

**Version / slug:** `connect-attempt-window`

**Change class:** correction — corrects: observed: on a machine without IPv6, healthy connections that needed more than 250 ms ended as network errors, so usage readings and calls between machines failed on a slow line — surface: requests from every Instar process wait up to 2 seconds for an address before they give up on it

## Summary of the change

`src/core/connectAttemptWindow.ts` raises Node's process-wide wait for one address from 250 ms to 2,000 ms. `src/cli.ts` calls it once before any command runs. Tier 1.

## Decision-point inventory

No decision point is added or changed.

## 1. Over-block

Nothing is blocked.

## 2. Under-block

Processes that do not start through the CLI (the listener process and installed scripts) keep Node's default.

## 3. Level-of-abstraction fit

One process-wide value instead of a setting at each request.

## 4. Signal and authority

No authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call. One fixed value, measured.

## 5. Interactions

The Telegram door passes its own value and is unchanged. A value set with Node's own option is kept. When a first address stays silent, a caller with a limit of 2 s or less (four are known: 2.0 s, 1.8 s, 1.5 s and 0.75 s) fails where it used to reach the second address.

## 6. External surfaces

None. A host whose first address is silent answers about 1.75 s later than before.

## 7. Multi-machine posture

Machine-local by design: each process sets its own value. Affected are machines where a host's last address cannot be used, such as a Mac that is given IPv6 addresses without an IPv6 route. Of three Macs tested, one was.

## 8. Rollback cost

Revert the commit. No flag, migration or state.

## Conclusion

A small correction of the cause of failed requests on slow lines.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats and no action is added; one value is set at start.

## Evidence pointers

tests/unit/connect-attempt-window.test.ts.
