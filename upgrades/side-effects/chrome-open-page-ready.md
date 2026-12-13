# Side-Effects Review — relogin browser open() waits for the page

**Version / slug:** `chrome-open-page-ready`
**Date:** `2026-12-08`
**Author:** `Echo (Small Failures, helper chromeready)`
**Second-pass reviewer:** Echo (session 'echo', non-author), CONCUR (c3a207cc)

## Summary of the change

`ChromeCdpReloginBrowser.open()` slept a fixed 500 ms after starting the navigation (`openTcp` and `openPipe`) and returned. On a loaded machine the page was not ready, so the relogin driver snapshotted or acted on an unloaded page, and tests that open a page and read it at once were flaky. `navigateTo()` in the same file already polled `document.readyState` until the operation deadline.

Fix: one private helper, `waitForMainPageReady(notBlank)`, holds the existing navigateTo poll (MAIN page, `interactive` or `complete`, 100 ms steps, `operationTimeoutMs` deadline, `browser-navigation-timeout` on expiry). `navigateTo()` calls it unchanged; both open paths call it instead of the fixed sleep. When open() was asked for a page other than `about:blank`, the helper also requires `location.href !== 'about:blank'`, because a new tab's initial blank document reports `complete` before the real page commits.

## Decision-point inventory

- `open()` success: was "500 ms passed"; now "the main page is interactive and has left about:blank", bounded by `operationTimeoutMs`.
- `navigateTo()`: unchanged behaviour (same expression, same deadline, same error).

## 1. Over-block

A page that takes longer than `operationTimeoutMs` (default 10 s, max 30 s) to reach `interactive` now makes open() throw `browser-navigation-timeout` where it used to return. The driver's `finally` closes the browser and the attempt is classed `transient` and retried. Before, such a page was acted on while unloaded, which is worse. A target URL that legitimately ends on `about:blank` would time out; the only caller that opens `about:blank` (`PasskeyColdProof`) passes `about:blank` itself, which skips the blank check.

## 2. Under-block

`interactive` is accepted, as navigateTo already did: the DOM is parsed but subresources may still load. The driver's own snapshot/supervision loop handles pages that render late. A client-side redirect after `interactive` is not waited for; the driver re-snapshots each step.

## 3. Level-of-abstraction fit

Right layer: the browser wrapper owns "the page is ready", and this reuses the rule the same class already applies to navigateTo instead of adding a second one.

## 4. Signal vs authority compliance

No new authority. It changes a timing guess into an observed readiness fact.

## 4b. Judgment-point check

None. Deterministic poll with an existing deadline.

## 5. Interactions

- `AnthropicReloginBrowserDriver` already wraps open() in its bounded call and closes the browser in `finally`, so a new open() failure leaves no Chrome behind.
- Integration tests that open `data:` URLs and read at once become deterministic (a `data:` href is not `about:blank`).
- `PlainChromeReloginBrowser` is a separate class and is untouched.

## 6. External surfaces

No new reason token: `browser-navigation-timeout` already existed. No config, routes or migrations.

## 7. Multi-machine posture

Machine-local; no shared state.

## 8. Rollback cost

Revert the commit; no state.

## Conclusion

Smallest fix for the class (fixed sleep before acting on a page). Ship.

## Screen

On the M5, chrome-cdp-relogin-browser (the new wait, real Chrome) passed 8/8. The pipe/passkey files were RED at an unchanged navigate, and the plain-main Mac mini baseline mbrmain was RED the same way (Turns 6df2bbef), so the real proof is the group's Local Verify full run.

## Class-Closure Declaration

The class is "a fixed sleep before acting on a page, instead of waiting for the page to be ready". Known members in this file: the 500 ms sleeps at the end of `openTcp()` and `openPipe()`. Both now call the same bounded readiness wait that `navigateTo()` already used, moved into one helper (`waitForMainPageReady`), so the open and navigate paths share one rule. `PlainChromeReloginBrowser` is a separate class and is not changed here.

## Second-pass review

**Reviewer:** Echo (session 'echo', a non-author peer session answering the coordinator's request to Scaling the Test Line, not the author's subagent). CONCUR, message c3a207cc, harm-only, one round: "The wait is bounded by operationTimeoutMs (clamped to 1–30 seconds), and the CDP evaluate call also has a timeout; it throws browser-navigation-timeout rather than waiting forever. It evaluates only on mainSessionId, the same target used by navigateTo... The change adds no credential reads, writes, or logging."
