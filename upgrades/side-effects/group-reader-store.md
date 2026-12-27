- **Harm:** on 2026-12-27 the reader that delivers messages to Codex conversations was switched on. Every look first read a table full of finished records of three weeks, so most looks ran out of time before they had read anything. Messages waited, their senders were answered "delivered", and switching the reader off three minutes later closed them untyped.
- **Smallest change:** three parts of one path. The server calls the clean-up of finished records that the store already has and nobody called: before the first look and once an hour. When the reader is switched off, a message of the last 15 minutes stays in line and is typed after the start; before, it was closed. The answer to a sender says "queued" for a message that was taken into the line; it changes to "read" when the existing check finds the message in the conversation, some minutes after the typing. No new store, no setting, no change to a certified file.
- **Left out on purpose:** the internal state of a waiting message stays "delivered", because no part of the server may type it a second time; only the answer changes. A closed message is marked as failed with the reason, as before, and a person gets one line; no letter goes to an agent that sent it. That letter is a tracked piece of work of its own.

# Side-Effects Review — Group: a message that waits for a Codex conversation is not lost and not called delivered

**Version / slug:** `group-reader-store`

**Change class:** correction — corrects: observed: on 2026-12-27 messages were answered as delivered although they were never typed, and switching the reader of a Codex conversation off closed them; most of its looks had run out of time — surface: a message to a Codex conversation arrives, and its sender hears that it waits as long as it waits

## Composition

The single member is upgrades/side-effects/reader-store.md, with its plain record upgrades/side-effects/reader-store.eli16.md and its release fragment upgrades/next/reader-store.md.

## Summary of the change

The delivery reader read finished records of three weeks at every look and ran out of time; switching it off closed messages that had only waited minutes, and their senders had been told "delivered". The store is cleaned up now, recent messages are typed after a switch-off, and a waiting message is called queued. Tier 1.

## Decision-point inventory

`which finished records go` — invariant; basis: enumerable-domain; evidence: the store's own list of finished states, its 24 hours and its 20 records for a conversation, all unchanged.
`which waiting message is still typed after a switch-off` — invariant; basis: external-constraint; evidence: the 15 minutes that already decide this for a restart, now one constant for both.
`what a sender is told` — invariant; basis: enumerable-domain; evidence: the message was typed or it was not.

## What happens to a waiting message when the reader is switched off

Before: it was closed and its sender had been answered "delivered". After: a message of the last 15 minutes is typed after the start, once, in its order. An older one, or one whose conversation has ended, is closed: marked as failed with the reason, and a person gets one line.

## 1. Over-block

A message typed after a switch-off can be up to 15 minutes old. That is the same limit that already holds for a restart.

## 2. Under-block

If the server stops exactly while it types a waiting message after a switch-off, the message is not typed again; it is reported at the next start as one whose end is not proven. A message older than 15 minutes is closed as before: marked as failed with the reason, and a person gets one line.

## 3. Level-of-abstraction fit

The clean-up belongs to the store and is called where the store is opened and looked at. The answer to the sender is changed where the answer is made, so automatic senders inside the server, which would send again on "queued", see what they saw before.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

The clean-up never touches a message that is not finished; it keeps the last 20 finished records of a conversation for 24 hours. Each pass is one transaction, so a server that ends in between goes on at the next start. The messages are typed one after the other, the oldest first, and each leaves the line before it is typed, so none is typed twice. An order between sessions can no longer be closed by a letter that still waits: it answers that the letter waits, as it does for every queued letter. An order that is given by such a letter counts as told, so no second message about it follows.

## 6. External surfaces

An agent that sends a message to a busy Codex conversation reads "queued" where it read "delivered". `GET /messages/<id>` says the same.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; waiting messages arrive, and their senders read "queued"

## 7. Multi-machine posture

Each machine has its own line of waiting messages and cleans its own store. A letter to another machine is answered as before; that machine answers "queued" for a letter that waits there.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Framework generality

The waiting line belongs to codex-cli sessions alone: their input is written into a store first and typed by a reader. The clean-up and the rule for switching that reader off therefore concern codex-cli only. claude-code and gemini-cli sessions get their messages typed directly, as before. The answer "queued" depends on whether a message was put into the line, not on the name of the engine, so an engine that gets such a line later is covered as well.

## Constitution check

One completed run on these records, five possible violations, all answered here. The words of the records were corrected after the last one; no code changed.

- **Purpose Rule 4** (the records say that senders are told, and also that this is still missing). Right, and corrected. A closed message is marked as failed with the reason, and a person gets one line. An agent that sent it reads the reason when it asks; no letter goes to it.
- **No Deferrals** (that letter is left to a later change). It is a tracked piece of work with its own date. This change makes the case rarer: until now every waiting message was closed at a switch-off, from now on only those older than 15 minutes.
- **Judgment Within Floors** (a message of 16 minutes is closed). It is closed today as well, and so is one of a single minute. The 15 minutes are the existing limit for a restart; nothing new is thrown away.
- **Judgment Within Floors** (20 finished records, 24 hours). Both numbers have stood in the store since it was made; only the call was missing. What happened to a message stands in the message itself and in the close log, and both stay.
- **A Refusal Stays a Refusal** (senders inside the server still read "delivered"). On purpose. They would send again on "queued", and a busy conversation would get the message twice. The waiting message is in a store on disk that survives a restart.

## Conclusion

A message that only waits is no longer called delivered.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds one repetition, a clean-up with fixed limits: at most 200 passes at a start, then one pass an hour; only while a pass still removed something does the next look, 15 seconds later, make another. Each pass removes a limited number of finished records on this machine. After an error it waits for the next hour. No registered class names this fault.

## Evidence pointers

tests/unit/codex-delivery-records-cleanup.test.ts, tests/unit/codex-reader-switch-off.test.ts, tests/unit/queued-not-typed-label-cmt2795.test.ts, tests/integration/orders-routes.test.ts and tests/e2e/messages-send-cross-machine-alive.test.ts.

## Seen before

- **Searched:** the delivery store, its reader, the rule for a restart and for a switch-off, the retry parts, and the open pull requests.
- **Found:** a clean-up in the store that nothing called; the rule of November and December that a waiting message of the last 15 minutes is typed after a restart; the change of 25 December that closes waiting messages at a switch-off, made for messages that had lain there for three weeks.
- **Differs:** the switch-off now follows the same 15 minutes as the restart, and the clean-up is called.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-27). The first version came back for one line: a message that carries an order and only waits would have counted as not told, so a second message about the same order would have followed it into the same line. The second version was read against the first: only that line and its test case differ. The reader also checked that a message is typed at most once when the server stops in the middle, that the clean-up removes only finished records and ends, and that no part of the server sends a waiting message again.
