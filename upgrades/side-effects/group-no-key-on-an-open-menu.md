- **Harm:** the first row of an open menu looks like a message that was never sent. The helper pressed Enter on it, and so gave an answer that nobody had given, also to questions about a removal.
- **Smallest change:** the helper looks for an open menu when it finds text, and again right before every key. On a menu, or on a screen that cannot be read, it presses nothing.
- **Left out on purpose:** two nudges for sessions that stopped answering, and the typing of a new message, get the same look in the next change. A draft that itself holds a drawn line and a quoted menu row stays unsent. All three are recorded as CMT-11934, due on 29 December.

# Side-Effects Review — Group: the helper for stuck messages presses no key while a menu is open

**Version / slug:** `group-no-key-on-an-open-menu`

**Change class:** correction — corrects: observed: the helper that sends a message left in the input line also pressed Enter on open questions of the program, seen on 28 December in its own log — surface: running sessions and the log of that helper.

## Summary of the change

openMenu.ts answers two questions for a pane: menuForbidsEnter and keyRefusal (menu-open, pane-unreadable or null). It uses detectPersistingMenu and adds rows without numbers when a dialog footer or a dialog of the account owner stands there; the input box is recognised first. fireStuckInputRecovery reads the pane right before its key and returns a refusal, and the last rung reads it again before the second Enter. evaluateSession takes a menu row for no text at all. A refusal of these two kinds uses up no attempt and writes no event. isKnownRoutineMenu lets two menus pass: the whole focused row must match, and the title at most three lines above or the other row at most three lines below must be the known one.

## Composition

The single member is upgrades/side-effects/no-key-on-an-open-menu.md, with its plain record upgrades/side-effects/no-key-on-an-open-menu.eli16.md and its release fragment upgrades/next/no-key-on-an-open-menu.md.

## Decision-point inventory

The helper loses the right to press a key on a menu. It keeps it for two known menus that wait or go on. No other check changes.

## 1. Over-block

A draft of ours that holds a drawn line and below it a quoted menu row counts as a menu and stays unsent. That is rare, and it is part of CMT-11934.

## 2. Under-block

The words of the two known menus were read in Claude Code 2.1.358; the resume menu itself could not be brought up for a look, so a line of explanation between its rows is allowed. A later version with other words gets no key, and such a session waits. The question Claude Code asks before a command it cannot read closes by itself: tried with 2.1.358 in two sessions where nobody pressed a key, it ended after two minutes with a no, nothing ran and the session went on. A menu that opens in the few milliseconds between the look and the key can still get it. A question without a marked row and without a footer is not recognised.

## 3. Level-of-abstraction fit

Simplest sound route: the one method through which both callers press the keys of the ladder, right before the key.

## Framework generality

Menus of claude-code and codex-cli are recognised by the same function. For gemini-cli nothing was tried; a menu that marks its row in the same way is recognised, and any other screen is handled as before.

## 4. Signal and authority

The helper loses authority: it may no longer press a key on a menu, except on two menus known word for word. It blocks nothing else. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The part that answers known questions on purpose works as before and is not touched. The check after sending a message uses the same method and treats a refusal like a pane that is busy.

## 6. External surfaces

Running sessions, and the log of the helper, which no longer has rows of a menu.

## 7. Multi-machine posture

Each machine looks at the screens of its own sessions. Nothing is stored or shared.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

The helper still sends messages that were left behind. It presses no key on a menu it recognises, except on two menus known word for word. On the code before this change, five new cases see a key on an open question about a removal, on a question about an installation, on a screen that cannot be read, and a second key on a question that opened after the first.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A question about a command ends by itself with a no. Two menus that do not end get their answer. Every other one stands in the log of the part that watches menus.

## Evidence pointers

tests/unit/StuckInputSentinel-open-menu.test.ts (new) and two cases in tests/unit/session-inject-async-submit.test.ts. Two neighbour tests that only name SessionManager, route-command-framework-resolution and session-manager-stage-b-framework-scope, are green in the run of this change and run again in the joined run. On the code before this change, five new cases see a key on an open question about a removal, on a question about an installation, on a screen that cannot be read, and a second key on a question that opened after the first.

## Seen before

- **Searched:** every place that presses Enter in a running session.
- **Found:** the helper and the check after sending a message use the same ladder of keys, so one look in that ladder covers both. Two nudges elsewhere are still blind.
- **Differs:** the part that answers known questions on purpose keeps doing so. It chooses its answer and does not press blindly.
- **Same line of work:** the reader of menus of that part is used here too. It does not see rows without numbers, so a small function adds those.

## Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named five points.

- **The look for a menu decides alone, and it can take a draft for a menu.** Right for one rare draft. The look can only withhold a key; it cannot press one. A wrong no leaves a message unsent for a while, a wrong yes can remove files. The look has to happen in the milliseconds before a key, so no model is asked. The rare draft is part of CMT-11934.
- **Rows are answered by their words.** Right, and changed after the run. Only two menus are answered now. The whole row must match, and so must the title above it or the other row below it. A question about a permission with the same row gets no key, and neither does a row with new words. Both menus only wait or go on.
- **A held key writes no event.** The log of this helper lists faults of sending, and a held key is none. The method itself returns the reason, menu open or screen not readable, so the two are not mixed up there. The part that watches menus already writes an open menu that nobody answers to its own log.
- **Work is left for later without a record.** It is recorded now as CMT-11934, with a date, and named in the paper.
- **The conclusion promised too much.** Right. It now names the two menus and speaks only of menus that are recognised; the short moment between look and key stands under "Under-block".

**Simplest route.** Both callers press through one method, so one look there covers them. The reader of menus existed already and is used as it is. The other way, to switch the helper off, would leave real messages unsent.

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- The first reading found no fault: every rung looks right before its key, the second Enter looks again, an unreadable screen gets no key, and no text of a menu goes into the log.
- The reader tried the function on 24 screens of its own, among them questions about an installation, a change of the model and running work, and menus without a footer. All were recognised, and ordinary drafts were still sent.
- The reader asked for an answer to menus that do not end by themselves. After a remark of echo-identity-and-security-levels it is given only to two menus, compared word for word, and an offer that can be declined is no longer answered. That difference was read again.
- Accepted limit: a draft that holds a drawn line and below it a quoted menu row stays unsent. It is part of the next change.
