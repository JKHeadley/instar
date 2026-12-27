- **Harm:** on 2026-12-27 a Codex session that was started without a text refused its first message. Codex writes its transcript with its first turn only, and with the delivery reader switched on a message is accepted only if that transcript exists or the text was handed over at the start. A silent start hands over none, so the session could never take a message.
- **Smallest change:** a new Codex session that starts without a text gets a mark on its record. The first text that arrives at the ready prompt takes the way that a start text already takes, and the mark goes. A person who writes in the chat before that prompt gets the session started again with the text, which the chat side already does after two minutes. No setting, no new file, no timer.
- **Left out on purpose:** a message from another session that comes while Codex still starts is refused with nothing typed, as today, and its sender is told. The wording of the 404 answer stays.

# Side-Effects Review — Group: a Codex session started without a text accepts its first message

**Version / slug:** `group-silent-start`

**Change class:** correction — corrects: observed: on 2026-12-27 a Codex session that was started without a text refused its first message, and would have refused every later one — surface: the first message to such a session is typed and answered

## Composition

The single member is upgrades/side-effects/silent-start.md, with its plain record upgrades/side-effects/silent-start.eli16.md and its release fragment upgrades/next/silent-start.md.

## Summary of the change

Codex writes its transcript with the first turn only, and the delivery reader wanted that transcript before it let a message in. A session started without a text now takes its first message the way a start text goes in. Tier 1.

## Decision-point inventory

`may the first text of a silently started session be typed` — invariant; basis: irreversible-consequence; evidence: a text typed into a dialog presses its keys and cannot be taken back, so the reader must be on, the mark present, no conversation id known, and one fresh capture must show the ready prompt.
`what happens when the typing breaks off` — invariant; basis: irreversible-consequence; evidence: a text typed twice makes the agent act twice, so the record is removed with the answer "no".

## What happens in both cases

Before: the first message to a silently started Codex session was refused for good. After: it is typed once at the ready prompt. A session with a start text, a resumed session, another engine and a machine with the reader off behave as before.

## 1. Over-block

A first message from another session is refused while the window does not show the ready prompt, also when it is only covered for a moment. Nothing is typed then. A person's message in the chat starts the session again in that case.

## 2. Under-block

A session that was started silently before this change carries no mark and still refuses. The restart that exists for such sessions heals it. Messages that another machine kept for a conversation do not use the early restart. A session in whose window somebody typed by hand carries the mark until Codex reports its conversation; a chat message in those seconds starts it again and that first turn is lost.

## 3. Level-of-abstraction fit

The session manager starts the session and types into it. It already knows the way for a start text, and this change uses that way.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

The text is recorded before it is typed and the record goes once it is submitted, so a server that stops in between does not lose it. A second message waits behind the first, by the rule that is there today. If the typing breaks off, the sender hears "no" and the record is removed, so a restart does not type the text a second time.

## 6. External surfaces

The session record can carry `startedWithoutText: true` until the first text is typed.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; a message that was refused is now typed

## 7. Multi-machine posture

Machine-local by design: the record belongs to the machine whose window is typed into. A conversation that moves starts a new session there.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-27, on the whole text: 4 findings, none changes what is built.

- The Operator Channel Is Sacred: this was right, and the change now covers it. A person who writes in the chat while Codex still starts read an error during the first two minutes. Now the session is started again at once with that message as its start text. A message between sessions is still refused at that moment with nothing typed, and its sender is told.

- Judgment Within Floors: one capture decides for this attempt only. A window that is covered for a moment costs one more attempt of the sender, and each attempt takes a fresh capture. Typing into a window that is not at its prompt can press a key in a dialog, so the unsure case refuses.
- Verify the State, Not Its Symbol: the ready prompt only allows the typing. Whether Codex took the message is read from its transcript, as for a start text, and an unread message is shown as such.
- Live-User-Channel Proof Before Done: right, and open until the installation. The very session in which the fault was seen is kept waiting on the test machine; after the installation its kind of start gets one real first message, and the answer is read back.

## Conclusion

A Codex session that was started without a text can be written to.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change types one text that a sender has just handed over, once. It starts and repeats nothing. No registered class names this fault.

## Evidence pointers

tests/unit/codex-silent-start-first-message.test.ts and tests/unit/interactive-session-pin.test.ts.

## Seen before

- **Searched:** the typing path, the record of start texts, the silent start of new conversations, and the open pull requests.
- **Found:** a start text already has a way in without a transcript.
- **Differs:** a session started without a text had no way in at all.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). The reader read the whole code once and sent it back for two fields missing in the kept record, the session and the given conversation. Then the reader read the difference: both fields are there, and the restart case hands the text on in the same conversation. The reader also checked that the chat side asks its question before anything is typed, and that a session started again carries no mark, so this happens once and not in a circle.
