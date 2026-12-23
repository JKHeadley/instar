# Side-Effects Review — Group: first message of a restarted Codex conversation

**Version / slug:** `group-codex-first-message-enter`

**Change class:** correction — corrects: observed: 17 first messages of Codex conversations were pasted and never submitted on one server on 2026-12-22 — surface: a restarted Codex conversation receives its first message

## Summary of the change

Before the Enter of a first message, the check for the message in the input box also accepts the beginning of the message directly after the last prompt glyph, when that line is above the last eight. What the last eight lines show is judged as before. Tier 1, one check in one runtime file.

## Composition

The single member is upgrades/side-effects/codex-first-message-enter.md, with its plain record upgrades/side-effects/codex-first-message-enter.eli16.md and its release fragment upgrades/next/codex-first-message-enter.md.

## Decision-point inventory

- `firstMessageDelayedEnterCheck` — modify — invariant: Enter is pressed only when no dialog is recognised and the input box shows the message.

## 1. Over-block

Less than before. A message whose first line is no longer on the screen stays held.

## 2. Under-block

A dialog with no footer, no numbered rows and no prompt glyph, opened below a long message, now gets the Enter. For a short message that was already so.

## 3. Level-of-abstraction fit

The one check that already decided this still decides it. Simplest sound route: one more piece of evidence is accepted. A larger window would also accept an old empty prompt or another text further up; the message's own beginning does not.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Codex gets a second Enter after 300 milliseconds, behind the same check, as before. Messages held before this change are not sent again.

## 6. External surfaces

No route, setting or message changes.

## 7. Multi-machine posture

Machine-local by design: each server types only into sessions on its own machine.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A check that refused every restart message in Codex now recognises it. The dialogs it recognised before are still refused. Shown by unit tests only; not yet run on a live server.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, attempt or schedule is added; the same single submit is allowed or held.

## Evidence pointers

tests/unit/inject-refuses-menu-pane.test.ts.

## Seen before

- **Searched:** the history of src/core/claudeReadinessProbe.ts and of the first-message check, their tests, and the change records.
- **Found:** #4728 added the check, so that Enter never answers a dialog; #4972 restarts a Codex conversation that never got an id.
- **Differs:** the tests of #4728 used a two-line message, so the limit of eight lines was never reached. #4972 restarts such a conversation, but the restart met the same check.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

Static review, three findings, all corrected and covered by tests. First: a larger window also accepted an old empty prompt or another long text further up. Second: inside the last eight lines the added evidence bypassed the menu refusal when an option read like the message. Third: above those lines, a menu with its last option selected still passed; the message must now follow the prompt glyph directly.
