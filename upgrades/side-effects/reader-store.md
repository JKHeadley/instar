# A message that waits for a Codex conversation is not lost and not called delivered: side effects

**Change class:** correction — corrects: observed: on 2026-12-27 messages were answered as delivered although they were never typed, and switching the reader of a Codex conversation off closed them; most of its looks had run out of time — surface: a message to a Codex conversation arrives, and its sender hears that it waits as long as it waits

Tier 1. Runtime files: src/core/SessionManager.ts, src/messaging/earlierSessionCloseout.ts, src/messaging/MessageDelivery.ts, src/messaging/MessageRouter.ts, src/messaging/DeliveryRetryManager.ts, src/messaging/types.ts, src/server/routes.ts and src/commands/server.ts. Test file: tests/unit/codex-delivery-records-cleanup.test.ts, tests/unit/codex-reader-switch-off.test.ts, tests/unit/queued-not-typed-label-cmt2795.test.ts, tests/integration/orders-routes.test.ts and tests/e2e/messages-send-cross-machine-alive.test.ts.

- **Harm removed.** On 2026-12-27 the reader that delivers messages to Codex conversations was switched on. Every look first read a table full of finished records of three weeks, so most looks ran out of time before they had read anything. Messages waited, their senders were answered "delivered", and switching the reader off three minutes later closed them untyped.
- **Smallest change.** Three parts of one path. The server calls the clean-up of finished records that the store already has and nobody called: before the first look and once an hour. When the reader is switched off, a message of the last 15 minutes stays in line and is typed after the start; before, it was closed. The answer to a sender says "queued" for a message that was taken into the line; it changes to "read" when the existing check finds the message in the conversation, some minutes after the typing. No new store, no setting, no change to a certified file.
- **Left out on purpose.** The internal state of a waiting message stays "delivered", because no part of the server may type it a second time; only the answer changes. A closed message is marked as failed with the reason, as before, and a person gets one line; no letter goes to an agent that sent it. That letter is a tracked piece of work of its own.
- **In both cases.** Before: it was closed and its sender had been answered "delivered". After: a message of the last 15 minutes is typed after the start, once, in its order. An older one, or one whose conversation has ended, is closed: marked as failed with the reason, and a person gets one line.
- **Over-block.** A message typed after a switch-off can be up to 15 minutes old. That is the same limit that already holds for a restart.
- **Under-block.** If the server stops exactly while it types a waiting message after a switch-off, the message is not typed again; it is reported at the next start as one whose end is not proven. A message older than 15 minutes is closed as before: marked as failed with the reason, and a person gets one line.
- **Layer and authority.** The clean-up belongs to the store and is called where the store is opened and looked at. The answer to the sender is changed where the answer is made, so automatic senders inside the server, which would send again on "queued", see what they saw before. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The clean-up never touches a message that is not finished; it keeps the last 20 finished records of a conversation for 24 hours. Each pass is one transaction, so a server that ends in between goes on at the next start. The messages are typed one after the other, the oldest first, and each leaves the line before it is typed, so none is typed twice. An order between sessions can no longer be closed by a letter that still waits: it answers that the letter waits, as it does for every queued letter. An order that is given by such a letter counts as told, so no second message about it follows.
- **Multi-machine posture.** Each machine has its own line of waiting messages and cleans its own store. A letter to another machine is answered as before; that machine answers "queued" for a letter that waits there.
- **External surfaces.** An agent that sends a message to a busy Codex conversation reads "queued" where it read "delivered". `GET /messages/<id>` says the same.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One completed run on these records, five possible violations, all answered here. The words of the records were corrected after the last one; no code changed.

- **Purpose Rule 4** (the records say that senders are told, and also that this is still missing). Right, and corrected. A closed message is marked as failed with the reason, and a person gets one line. An agent that sent it reads the reason when it asks; no letter goes to it.
- **No Deferrals** (that letter is left to a later change). It is a tracked piece of work with its own date. This change makes the case rarer: until now every waiting message was closed at a switch-off, from now on only those older than 15 minutes.
- **Judgment Within Floors** (a message of 16 minutes is closed). It is closed today as well, and so is one of a single minute. The 15 minutes are the existing limit for a restart; nothing new is thrown away.
- **Judgment Within Floors** (20 finished records, 24 hours). Both numbers have stood in the store since it was made; only the call was missing. What happened to a message stands in the message itself and in the close log, and both stay.
- **A Refusal Stays a Refusal** (senders inside the server still read "delivered"). On purpose. They would send again on "queued", and a busy conversation would get the message twice. The waiting message is in a store on disk that survives a restart.

## Seen before

- **Searched:** the delivery store, its reader, the rule for a restart and for a switch-off, the retry parts, and the open pull requests.
- **Found:** a clean-up in the store that nothing called; the rule of November and December that a waiting message of the last 15 minutes is typed after a restart; the change of 25 December that closes waiting messages at a switch-off, made for messages that had lain there for three weeks.
- **Differs:** the switch-off now follows the same 15 minutes as the restart, and the clean-up is called.
