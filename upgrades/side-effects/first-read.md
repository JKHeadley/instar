# The first message of a Codex conversation no longer holds up the next ones: side effects

**Change class:** correction — corrects: observed: in a trial on 2027-01-01 a message to a Codex conversation waited behind an earlier one that had been answered long before — surface: a message to a Codex conversation is handed over although the first one was followed quickly by a second

Tier 1. Runtime files: src/core/SessionManager.ts, src/core/preparedDeliveryOrder.ts. Test file: tests/unit/codex-person-before-letters.test.ts.

- **Harm removed.** Where the server reads in the transcript of Codex whether a message was taken in, the next message of the conversation could wait up to fifteen minutes behind one that was already answered. Seen in a trial with invented people: the first message was answered, the second too, and the third stayed waiting.
- **Smallest change.** The first message is tied to its transcript by the existing step; that step now also runs before a later message sets the place to read from. For the time after a restart the record of the message already holds when it was typed. No setting, no store, no timer.
- **Left out on purpose.** A letter of another agent still waits while the session has not read the message before it, as today. A first message that was typed but never read by Codex keeps its fifteen minutes. A message that is already stuck when this is installed is not healed: its time runs out, and then it counts as unknown, as today.
- **In both cases.** A person writes to an agent that runs on Codex. The agent answers, and the person writes again at once. Both are answered. Before, the third message could wait fifteen minutes, because the server had never looked at the place where the first answer stood. Now it is handed over as usual.
- **Over-block.** None. Nothing is refused that was taken before.
- **Under-block.** If Codex never writes the first message into its transcript, the message stays open until its time is over, as today.
- **Layer and authority.** In the session manager, where a message is tied to the transcript and where it is decided who may be typed for. The store and the reader of the transcript are not changed. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The transcript is read from its beginning once when the first message is tied late; messages that were already confirmed stay as they are. After a restart a message of a person is typed beside an unread one only when the input line is visibly empty and at least two seconds have passed since the typing, the same rule as without a restart.
- **Multi-machine posture.** Machine-local by design: machine-local-justification: hardware-bound-resource. The session, its transcript and its terminal are on one computer. A conversation that moved here keeps its own existing way.
- **External surfaces.** Nothing new is shown or sent.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run of the constitution check on 2027-01-01, on the whole text without the numbers of the test runs: 2 findings. None changed a line of the program.

- Judgment Within Floors, the two seconds: this pause is not new. The rule with the empty input line and the two seconds is in the program already; only where the time of the last typing comes from after a restart changes. Without the pause a text could be typed while the one before it is still being taken in.
- Judgment Within Floors, the fifteen minutes: this wait is not new either, and this change makes it rarer, because an answered first message no longer runs into it. A shorter wait for a letter would be a change of its own and is left out here.

## Seen before

- **Searched:** the store of messages, the reader of the transcript, the two places that tie a message to a transcript, and the open pull requests.
- **Found:** the position in the transcript is stored and survives a restart, so a restart alone loses nothing. The position is set by whichever message is tied first.
- **Reused:** the existing step that ties the first message, and the existing rule for typing beside an unread message.
