# Side-Effects Review — a saved web message is not reported gone when it only changed

**Version / slug:** `outbox-read-again-on-change`
**Date:** 2026-12-20
**Author:** Echo, Small Failures
**Change class:** correction — corrects: observed: reading one saved message in the web chat answers that it is gone when it was only updated during the read — surface: the read answers gone only when that saved message is gone, and reads again when it was updated
**Second-pass reviewer:** Ladder Operations (see below)

## Summary of the change

Tier 1: one function in one dashboard file and its test, undone by a revert.

`get` reads a saved message, decrypts it, and then checks that the row is still the same. If another writer updated the row in between, it answered null. Every caller takes null to mean that the message is gone:

- `resume` gives up, so a tap on Resume does nothing.
- `remove` reports success although the message is still saved.
- A send step stops.

`get` now reads again when the row changed. It answers null only when that saved message was removed, or replaced by a new one under the same request number. If the browser's identity changed, or if the message changes on 20 reads in a row, it raises an error and does not say gone.

**Evidence:** A whole run of main 2ff29bd5 on a rented Linux machine, 2026-12-20: web-chat-durable-outbox-alive.test.ts stopped waiting after less than two seconds. It took the message as sent while it was still saved and its send had just begun. That fits this fault; the exact order of events in that run is not proven.

**Not run yet:** the tests with this change.

## Decision-point inventory

None added or changed. The strict revision checks on every write, claim and delete stay as they are.

## 1. Over-block

Less than before: an updated message is no longer treated as gone.

## 2. Under-block

- **A removed message** still answers null.
- **A replacement** under the same request number is not handed to a caller that began reading the old one. The next separate read returns it, as before.
- **A sign-out during the read** now raises `outbox-session-ended`, the same error that a read started after the sign-out raises. Before, this one moment answered null. The same holds for an identity change, with `outbox-identity-mismatch`.

## 3. Level-of-abstraction fit

Five callers use `get`, and all read null as gone. The fault is in the answer, so it is fixed there.

## 4. Signal vs authority compliance

No authority change. A caller still needs the current revision to write, claim or delete.

## 5. Interactions

- **Endless reading:** each extra read needs a newer revision of the same message. After 20 reads it raises `outbox-entry-changed`. The same revision twice means that the caller's identity changed, and raises `outbox-identity-mismatch`. Both are existing error codes.
- **Callers** get a newer revision than before, never an older one.

## 6. External surfaces

The web console's saved messages. The wire format and the stored format do not change.

## 6b. Operator-surface quality

The change is inside the saved-message store. The panel that shows saved messages keeps its layout, wording, buttons and styles.

1. **Primary action:** unchanged. Each saved message still shows its text first, with Resume or Use text beside it. Resume now also works when the message was updated at that moment.
2. **Raw internals:** none added. The error codes in this change stay in the code; the panel shows its own sentences.
3. **Destructive actions:** Remove saved copy stays last in the row and still asks for confirmation. It no longer reports success while the message is still saved.
4. **Plain language and phone width:** no text, markup or style changes, so there is nothing new to measure at phone width. No new phone-width check was made.

## 6c. Delight the user

The same panel, sentences and buttons, in the same places. Only what a tap does at one rare moment is corrected. If a removal cannot be confirmed, the panel's existing sentence for that says so. The web console is the only surface touched.

- Screenshots: no visible change — the fix only decides when a stored message is read again; no markup, style or text in the page is edited

## 7. Multi-machine posture (Cross-Machine Coherence)

Not a server change. Saved messages live in one browser, as before.

## Self-action

unbounded-self-action: none; no new controller or timer. The new read loop turns again only for a newer revision, 20 times at most.

## 8. Rollback cost

Revert the commit. No stored data changes.

## Seen before

- **Searched:** the history of chat-outbox.js, every caller of its `get`, and our full-run journal since 1 December (499 finished runs)
- **Found:** 2026-11-26, #3722, which added the file; no run whose final result names the browser test
- **Differs:** no earlier change touched how one saved message is read

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
