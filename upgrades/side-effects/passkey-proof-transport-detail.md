# Side-Effects Review — A Passkey Proof's Browser Failure Names Its Code and Stage

**Version / slug:** passkey-proof-transport-detail
**Date:** 2026-12-20
**Author:** Echo, Small Failures (on the Chief of Staff, f6f20976)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** capability — ladder: not applicable: no config flag, a passkey proof's transport failure also records the browser driver's fixed error code and the stage reached, never the raw error text

## Summary of the change

src/core/PasskeyColdProof.ts:
- On a transport failure, reason stays exactly as it was, transport:<error class> ('transport:Error' or 'transport:error').
- The result gains two fields, present only on a transport failure:
  - transportDetail: the error's message when it is EXACTLY one of ChromeCdpReloginBrowser's fixed codes: twenty fixed texts, chrome-target-list|create-<3 digits>, or cdp-timeout:<method> for the 22 CDP methods the driver sends (an exact list, so Target.setAutoAttach stays identifiable). Any other cdp-timeout: text becomes the fixed 'cdp-timeout:other-method', because the driver also rejects with CDP's own free text and a method-shaped text proves nothing about its origin. Everything else, a non-string message, and a message whose read throws, become 'unlisted'.
  - transportStage: one of open-browser, blank-page, clear-data, sign-in-page, first-read, add-credential, drive, assertion-read.
- The log line becomes "transport error — unknown (<reason>; <detail> at <stage>)".
- The raw error message is never recorded. A CDP error's own text (message.error.message) and wrapped errors can hold a URL, an account or a key; they become 'unlisted' or 'cdp-timeout:other-method'.
- Only the message is filtered. reason's class name (err.name) is read as before and is not changed by this change.
- The teardown error strings and the POST /passkeys/prove response are unchanged. The response does not carry the new fields.

tests/unit/passkey-cold-proof-transport-detail.test.ts adds sixteen cases:
- five driver codes, one at each early stage, with the exact log line;
- two secret-bearing texts (a URL with an account and token, a key in a wrapped error), each recorded only as 'unlisted', with neither the result nor the log holding the secret, the account or any URL;
- four cdp-timeout texts (Operations' probe 'cdp-timeout:Target.secretSECRET', a method with a query, a method the driver never sends, a known method followed by a URL holding the key), each only 'cdp-timeout:other-method' in the result and the log;
- an Error whose message is not a string, and one whose message read throws, both 'unlisted' with the secret nowhere;
- a thrown non-Error;
- a browser that fails to open;
- a proof without a transport failure carries neither field;
- whole-text matching, with Target.setAutoAttach kept as the valid method control.

## Why

#4872's full run failed on tests/integration/passkey-cold-proof-fixture.test.ts with "transport:Error ... steps=0". The proof kept only the error's class name, so which browser step failed was unknown, and a second read could only call the cause open. The fixture test prints the proof's log on a miss, so the next such failure names the code and the stage.

## Decision-point inventory

None. The outcome mapping (a transport failure is 'unknown') is unchanged.

## 1. Over-block

None.

## 2. Under-block

An error outside the allowlist is still unnamed ('unlisted'), by design.

## 3. Level-of-abstraction fit

The proof's own error handling.

## 4. Signal vs authority compliance

Report only. No decision reads the new fields.

## 5. Interactions

The existing transport case in tests/unit/passkey-cold-proof.test.ts ('boom-addCredential' never in the result) still holds: that text is unlisted.

## 6. External surfaces

None. The route's response and audit entry are unchanged.

## 7. Multi-machine posture (Cross-Machine Coherence)

No state or setting.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the Studio run records for passkey test failures, and the proof's transport handling
- **Found:** 2026-12-20 16:33 UTC passkey-browser-fixture.test.ts failed with cdp-timeout:Target.setAutoAttach, a test that surfaces the driver's text itself; 2026-12-20 23:32 UTC #4872's cold-proof case failed as transport:Error with the code lost
- **Differs:** keeps the stable reason and adds only the driver's fixed code and the stage

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Constraints set before the build (4b563653): keep the stable transport reason, record only bounded allowlisted text and the stage, no raw error passthrough, and a test that secret-bearing errors stay out of logs and responses. The answer is recorded in the pull request's description.
