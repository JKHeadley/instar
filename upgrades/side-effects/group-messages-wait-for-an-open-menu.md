- **Harm:** when a session shows a menu, a message typed into it is lost, and the Enter behind it chooses a row that nobody chose.
- **Smallest change:** right before a message is typed, the pane is looked at. If a menu is open, the message waits in a list and goes in when the menu is gone. What a person types passes, because it may be the answer. Two nudges for silent sessions press no Enter on a menu.
- **Left out on purpose:** the first look at running sessions, one day after the installation. CMT-11934 stays open until then.

# Side-Effects Review — Group: a message waits while a menu is open in its session, and a person can still answer it

**Version / slug:** `group-messages-wait-for-an-open-menu`

**Change class:** correction — corrects: observed: a message for a session was typed into an open menu, so its words were lost and its Enter chose a row, found on 28 December while the log of the helper for stuck messages was read — surface: running sessions and the messages sent to them.

## Summary of the change

holdForOpenMenu() in SessionManager is asked right before typing, in rawInject and in the writer for letters, and again for a message that waited behind another one. It answers free, held or refused. MenuHeldMessages keeps the held ones with the identity of their pane, looks every two seconds, and types one message per look through rawInject. sendInput has a parameter fromPerson; the dashboard, the phone, the input route, answers to a prompt and a pasted sign-in code set it. A bare Enter, a reserved wake and the commands /compact and /clear are refused instead of held. The delayed Enter after a paste and the drain of the Codex rows look for a menu too. pressEnterUnlessMenu() serves both nudges. The border of the input box is now read only from the first column, so a line drawn in a draft no longer hides the box.

## Composition

The single member is upgrades/side-effects/messages-wait-for-an-open-menu.md, with its plain record upgrades/side-effects/messages-wait-for-an-open-menu.eli16.md and its release fragment upgrades/next/messages-wait-for-an-open-menu.md.

## Decision-point inventory

The writers lose the right to type into an open menu. A person keeps it. No other check changes.

## 1. Over-block

If a normal screen is taken for a menu, its messages wait. The note after three minutes shows that. No such screen is known.

## 2. Under-block

A menu that opens in the few milliseconds between the look and the first key can still get the text. A question without a marked row and without a footer is not recognised.

## 3. Level-of-abstraction fit

Simplest sound route: the last method before the keys, which every writer passes.

## Framework generality

The look works for claude-code and codex-cli. For gemini-cli nothing was tried; a menu that marks its row in the same way is recognised, and every other screen is handled as before.

## 4. Signal and authority

No new authority. Automatic writers may no longer type into an open menu; a person still may. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The helper for stuck messages sends a text that was pasted and got no Enter once the menu is gone. A person can answer while messages wait, because the list stands beside the queue of the pane.

## 6. External surfaces

Running sessions, and messages to them from the chat, from other sessions and from helpers.

## 7. Multi-machine posture

Each machine keeps the list for its own sessions, because the screen it waits for is on that machine. Nothing is shared.

## 8. Rollback cost

Revert the commit. Messages that wait at that moment stand in state/menu-held-messages.json and are not typed any more; the list is usually empty.

## Conclusion

A message meets no open menu that is recognised. It waits, it keeps its order, and it survives a restart. A person can answer at any time. On the code before this change, twelve new or changed cases fail: messages of every kind land in the menu, a late Enter follows, both nudges press Enter on it, and the input of a person cannot be told from any other.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The list empties itself when the menu is gone or the session has ended. A menu that nobody answers is noted once.

## Evidence pointers

tests/unit/messages-wait-for-menus.test.ts (new), and cases in StuckInputSentinel-open-menu, sentinelWiring, WebSocketManager, ActiveWorkSilenceSentinel-resting, message-delivery-codex-submit, telegram-message-injection and the end-to-end test of the terminal on the phone. On the code before this change, twelve new or changed cases fail: messages of every kind land in the menu, a late Enter follows, both nudges press Enter on it, and the input of a person cannot be told from any other.

## Seen before

- **Searched:** every place that types text or presses Enter in a running session.
- **Found:** all text goes through one method, except letters of other sessions to Claude Code, which have a writer of their own. Both ask the same question now.
- **Differs:** the first message of a new session has its own check for this and keeps it. The delivery rows of Codex stay in their own table and are not typed while a menu is open.
- **Same line of work:** the function that recognises an open menu came with the change before this one.

## Constitution check

The check was completed on this record on 28 December 2026, against 113 standards. The run named nine points.

- **The screen alone decides that a message waits.** Kept. Holding a message is not a refusal: it stays whole and goes in later. The other side was seen to lose the message and to choose an answer. The note after three minutes shows a wrong hold.
- **A flag says that a text comes from a person.** Right to ask. The flag is set in the code only where a person is known already: the terminal of the dashboard and of the phone, the answer to a prompt, and the input route, all behind the login of the agent. No message can carry it, and it opens nothing except the way past this one look.
- **One message every two seconds is slow.** Kept. Only messages that met a menu go this way, and there are few. The pause gives the program time to take one text before the next look.
- **The look goes on without an end.** It runs only while a message waits, and ends when the menu is gone or the session has ended. It reads one screen. Without it a message would have to be thrown away.
- **Held messages can wait long, or stay behind after a revert.** Both stand in the paper. A message whose session has ended is reported and not dropped in silence. After a revert the file stays and can be read.
- **The list lies on one machine.** Right for this list: it belongs to a pane, and a pane exists on one machine. When a conversation moves, its session here ends, and what waited is reported.
- **Menus of Gemini with other marks are not covered.** Said in the paper. Nothing was tried there, and an unknown screen is handled as before.
- **One note cannot show whether the change helps.** Accepted. The list itself shows what waits, the note names the session, and the log of the helper for stuck messages shows if text still lands in a menu.
- **The proof stands on tests.** They run the real writer and a real terminal server for the phone. The first look at running sessions follows on the day after the installation; CMT-11934 stays open until then.

**Simplest route.** One look in the one method all writers pass, and one small list. Letting the sender try again would need a change in every sender, and most of them do not wait for an answer.

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** PASS on the code

- The first reading agreed with the build: the list beside the queue of the pane, a person passes, the order is kept, a message is written down before its sender hears "accepted".
- It found two ways to lose a waiting message: a look to which tmux gave no answer, and a pane that refused the text before anything was typed. Both keep the message now, and a case shows it.
- The next reading found that a pane which keeps refusing was never repaired, because each new message was accepted into the list. Now the sender hears the refusal again, which starts the repair.
- Accepted: after a crash right behind the typing a message can arrive twice, and a message for a session that was replaced is reported and not typed.
- After that only the fake tmux of one test file was repaired, three lines; the reader compared both versions and the pass holds.
- The large run found three older test files that expected the old behaviour (what counts as a key, one source line, a terminal without a screen). Only they changed; the case of an open dialog now also asks that no key is pressed.
