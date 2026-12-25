# A message to a one-shot run is refused at once: side effects

**Change class:** correction — corrects: observed: on 2026-12-24 within 24 hours 19 messages between sessions were recorded as delivered to five runs that never read their window, typed a second time and reported as unread ten minutes later — surface: the answer of POST /messages/send and the delivery record of a message

Tier 1. Runtime files: src/messaging/MessageRouter.ts, src/messaging/MessageDelivery.ts, src/messaging/messageDeliveryTmuxOps.ts and src/messaging/types.ts. Test files: tests/unit/refused-before-typing-cmt2792.test.ts and tests/integration/messages-reach-renamed-sessions-routes.test.ts.

- **Harm removed.** A one-shot run works through one task and never reads what is typed into its window. The server typed messages from other sessions into it all the same and recorded them as delivered, typed a second copy after five minutes, and told the sender after ten that the message was not read. On 24 December 2026, within 24 hours, 19 messages to five such runs went that way.
- **Smallest change.** Before typing, the server asks whether the receiver is a one-shot run. If so it types nothing and tells the sender at once. The message stays in the inbox, where such a run can fetch it.
- **Left out on purpose.** Marking a fetched message as read, because the inbox does not know who asks; and messages from other agents, where a refusal starts a second run of the same conversation.
- **Over-block.** A message to a one-shot run is refused that was typed before. Nobody read it there. It stays in the inbox.
- **Under-block.** A run whose record does not say how it was started is treated as an ordinary session, as before.
- **Two answers.** The sender gets the refusal as the answer to its request and also the short notice, as with a wrong address today.
- **Orders.** An order in a refused message is not recorded as given. The sender knows that it did not arrive.
- **A delivery layer of another kind.** One without the new question types as before.
- **Layer and authority.** It refuses only what cannot be read. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that holds the receiving run decides, because only it knows how the run was started. A message from another machine passes the same check there, and the sender gets the refusal the way it gets a wrong address today.
- **External surfaces.** POST /messages/send can answer with the new reason one-shot-run, with the status it already uses for a message that was not delivered.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the delivery of messages between sessions, of the check whether a message was read, and open changes that touch them.
- **Found:** #4574 and #4695 of December taught the server to look in the receiver's transcript, to send once more and then to tell the sender. #3426 made messages reach sessions at all. None of them looks at how the receiver was started. The routes for a person's messages already pass over one-shot runs.
- **Differs:** this change uses the same mark of a run for messages between sessions.

## Constitution check

One run, completed, one possible finding.

- **Rule 26, verify the state and not its symbol.** Answered, no change of the code. The mark is not a guess about the run: the launcher writes it when it starts a run with a task and without a window that is read, and nothing changes it later. The second reader counted on the live server: 25 running sessions, 2 with the mark, and these are the two that did not read. The screen of a window cannot answer the question better. A run without the mark gets its message typed as before, because to refuse a session that does read would lose a message that arrives today.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli runs: it asks how a run was started, not which program runs in it.
