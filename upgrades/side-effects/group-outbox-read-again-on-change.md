# Side-Effects Review — Group: a saved web message is not reported gone when it only changed

**Version / slug:** `group-outbox-read-again-on-change`

**Change class:** correction — corrects: observed: reading one saved message in the web chat answers that it is gone when it was only updated during the read — surface: the read answers gone only when that saved message is gone, and reads again when it was updated

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| dashboard/console/chat-outbox.js and its browser test | outbox-read-again-on-change.md | through Turns; receipt named in the description |

## Decision points
- **Base:** main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; no new controller, loop or timer.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a server change; saved messages live in one browser.

## 6b. Operator-surface quality

The change is inside the saved-message store. The panel that shows saved messages keeps its layout, wording, buttons and styles.

1. **Primary action:** unchanged. Each saved message still shows its text first, with Resume or Use text beside it. Resume now also works when the message was updated at that moment.
2. **Raw internals:** none added. The error codes in this change stay in the code; the panel shows its own sentences.
3. **Destructive actions:** Remove saved copy stays last in the row and still asks for confirmation. It no longer reports success while the message is still saved.
4. **Plain language and phone width:** no text, markup or style changes, so there is nothing new to measure at phone width. No new phone-width check was made.

## 6c. Delight the user

The same panel, sentences and buttons, in the same places. Only what a tap does at one rare moment is corrected. If a removal cannot be confirmed, the panel's existing sentence for that says so. The web console is the only surface touched.

- Screenshots: no visible change — the fix only decides when a stored message is read again; no markup, style or text in the page is edited

## Rollback cost
Revert the commit. No stored data changes.

## Seen before

- **Searched:** the history of chat-outbox.js, every caller of its `get`, and our full-run journal since 1 December (499 finished runs)
- **Found:** 2026-11-26, #3722, which added the file; no run whose final result names the browser test
- **Differs:** no earlier change touched how one saved message is read

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-20; the answer is recorded in the pull request's description.
