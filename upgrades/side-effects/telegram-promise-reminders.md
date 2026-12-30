# Stop repeated reminders after an answer: side effects

**Change class:** correction — corrects: observed: A Telegram reminder could quote an earlier promise and start the timer again, even after the answer arrived. — surface: Telegram uses the same rule for messages sent directly and through another computer.

Tier 1. Runtime file: The Telegram adapter identifies session replies. The shared tracker accepts a promise the adapter has identified. The promise tracking tests exercise both trackers.. Test file: tests/unit/promise-tracking.test.ts.

- **Harm removed.** A Telegram reminder could quote an earlier promise and start the timer again, even after the answer arrived.
- **Smallest change.** Telegram reminders no longer restart their own timer. A clear answer from the session ends the reminder.
- **Left out on purpose.** A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise.
- **Over-block and under-block.** After checking for a new promise or an acknowledgment, the app treats a reply longer than 200 characters as an answer. Most unclear short replies keep the timer, but a progress report that reads like a result can clear it early.
- **Failure.** A short completed answer that looks like an update can leave a reminder pending.
- **Does the server wait?** The message handler uses the existing timer and adds no network request or delay.
- **Layer and authority.** A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only a session reply can start or clear the timer. Both trackers ignore automated notices and leave the timer running for acknowledgments.
- **External surfaces.** Telegram uses the same rule for messages sent directly and through another computer.
- **Rollback.** Revert the change and restart the agent to restore the previous reminder rules.
- LIVE: available after installation

## Seen before

A Telegram reminder could quote an earlier promise and start the timer again, even after the answer arrived.

## Constitution check

On 29 December 2026 at 14:33 Pacific, one completed run checked 113 standards and raised two questions.

Rule 10. Length alone cannot tell whether someone has answered a question. A long progress report can still end a reminder too early. A short answer can leave one open. The change excludes automated notices and acknowledgments before testing a reply. It affects the reminder only. The agent continues its work.

Rule 57. The existing threshold is more than 200 characters. No measurement justifies this exact number. The change narrows where the rule applies and leaves the number unchanged. A finished answer may contain words such as “still” or “soon”, so treating those words as progress in every long answer could bring back reminders after a result.

## Framework generality

Only a session reply can start or clear the timer. Both trackers ignore automated notices and leave the timer running for acknowledgments.
