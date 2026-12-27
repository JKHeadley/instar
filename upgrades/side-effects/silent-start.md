# A Codex session started without a text accepts its first message: side effects

**Change class:** correction — corrects: observed: on 2026-12-27 a Codex session that was started without a text refused its first message, and would have refused every later one — surface: the first message to such a session is typed and answered

Tier 1. Runtime files: src/core/SessionManager.ts and src/core/types.ts. Test file: tests/unit/codex-silent-start-first-message.test.ts and tests/unit/interactive-session-pin.test.ts.

- **Harm removed.** On 2026-12-27 a Codex session that was started without a text refused its first message. Codex writes its transcript with its first turn only, and with the delivery reader switched on a message is accepted only if that transcript exists or the text was handed over at the start. A silent start hands over none, so the session could never take a message.
- **Smallest change.** A new Codex session that starts without a text gets a mark on its record. The first text that arrives at the ready prompt takes the way that a start text already takes, and the mark goes. A person who writes in the chat before that prompt gets the session started again with the text, which the chat side already does after two minutes. No setting, no new file, no timer.
- **Left out on purpose.** A message from another session that comes while Codex still starts is refused with nothing typed, as today, and its sender is told. The wording of the 404 answer stays.
- **In both cases.** Before: the first message to a silently started Codex session was refused for good. After: it is typed once at the ready prompt. A session with a start text, a resumed session, another engine and a machine with the reader off behave as before.
- **Over-block.** A first message from another session is refused while the window does not show the ready prompt, also when it is only covered for a moment. Nothing is typed then. A person's message in the chat starts the session again in that case.
- **Under-block.** A session that was started silently before this change carries no mark and still refuses. The restart that exists for such sessions heals it. Messages that another machine kept for a conversation do not use the early restart. A session in whose window somebody typed by hand carries the mark until Codex reports its conversation; a chat message in those seconds starts it again and that first turn is lost.
- **Layer and authority.** The session manager starts the session and types into it. It already knows the way for a start text, and this change uses that way. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The text is recorded before it is typed and the record goes once it is submitted, so a server that stops in between does not lose it. A second message waits behind the first, by the rule that is there today. If the typing breaks off, the sender hears "no" and the record is removed, so a restart does not type the text a second time.
- **Multi-machine posture.** Machine-local by design: the record belongs to the machine whose window is typed into. A conversation that moves starts a new session there.
- **External surfaces.** The session record can carry `startedWithoutText: true` until the first text is typed.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2026-12-27, on the whole text: 4 findings, none changes what is built.

- The Operator Channel Is Sacred: this was right, and the change now covers it. A person who writes in the chat while Codex still starts read an error during the first two minutes. Now the session is started again at once with that message as its start text. A message between sessions is still refused at that moment with nothing typed, and its sender is told.

- Judgment Within Floors: one capture decides for this attempt only. A window that is covered for a moment costs one more attempt of the sender, and each attempt takes a fresh capture. Typing into a window that is not at its prompt can press a key in a dialog, so the unsure case refuses.
- Verify the State, Not Its Symbol: the ready prompt only allows the typing. Whether Codex took the message is read from its transcript, as for a start text, and an unread message is shown as such.
- Live-User-Channel Proof Before Done: right, and open until the installation. The very session in which the fault was seen is kept waiting on the test machine; after the installation its kind of start gets one real first message, and the answer is read back.

## Seen before

- **Searched:** the typing path, the record of start texts, the silent start of new conversations, and the open pull requests.
- **Found:** a start text already has a way in without a transcript.
- **Differs:** a session started without a text had no way in at all.
