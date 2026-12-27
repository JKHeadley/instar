- **Harm:** When another agent writes to a conversation, its text is typed into the session that runs this conversation. Some sessions are one-time runs: they get their task at the start and never read what is typed later. The message was lost for that run and still counted as delivered. A message that a session had only put into its own queue was called delivered as well.
- **Smallest change:** Before anything is typed, the router asks whether the session is a one-time run. If so, the message is kept until the run has ended, and then the conversation is started once with everything that waited. A queued message is called queued. Because one reader of the shared message store changes, its entry in the migration list goes from revision 8 to 9, with the matching comment line in the 13 files that name it.
- **Left out on purpose:** Sessions that read their window get their messages as before. After a one-time run has been started with the messages, a repeat of the same message by its sender is handled as it is today. A run that never ends keeps its messages for 24 hours; then, at the next look, one fault report is written, and the messages stay readable in the inbox.

# Side-Effects Review — Group: a message for a one-time run waits until the run has ended

**Version / slug:** `group-message-waits-for-one-time-run`

**Change class:** correction — corrects: observed: on 26 December 2026, read in the shipped code and shown with its installed methods and simulated terminal operations, a message from another agent was typed into a one-time run that never reads its window, and was reported as delivered. — surface: messages from other agents to a running conversation.

## Summary of the change

Messages from other agents are read by the run that can read them.

## Composition

The single member is upgrades/side-effects/message-waits-for-one-time-run.md, with its plain record upgrades/side-effects/message-waits-for-one-time-run.eli16.md and its release fragment upgrades/next/message-waits-for-one-time-run.md.

## Decision-point inventory

Whether a session is a one-time run is read from its start record, written when it was started. The rule is the one the older message path already uses.

## 1. Over-block

A conversation takes at most 50 waiting messages or 200 KB of text, counted over the texts alone. The next one is answered as not accepted; it stays readable in the inbox.

## 2. Under-block

A repeat of the same message after the new start is handled as today; keeping it out across a restart is a separate change. A sender that repeats its message under a new number does not say which message it repeats, so both reach the run, the second marked as a resent copy; the texts are not compared. An ordinary start still refuses a message that arrives during it, as before; the sender may try again. If the server stops between the mark that a start begins and the end of that start, the messages can arrive twice. That is chosen on purpose: twice is better than never.

## 3. Level-of-abstraction fit

Simplest sound route: The question stands in the router, before any typing, so a failed typing can never lead to a second start beside a working run. In the way through a chat topic the same question stands where the session is chosen.

## Framework generality

The question is asked about how a session was started, not about which framework it runs. It holds for every framework that has one-time runs.

## 4. Signal and authority

No authority changes. Each message keeps its sender, its trust and its frame for untrusted text. Texts of different senders or different trust are never put into one start. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The recovery of stopped sessions starts nothing for a conversation that has waiting messages. The list of refused starts does not keep a second copy of them. An answer by the session that starts afterwards is not refused.

## 6. External surfaces

None for people in normal use; one fault report after 24 hours in vain. The answer to a message between agents can now say held or queued, where it used to say delivered.

## 7. Multi-machine posture

The messages wait on the machine where the run works, because only that machine sees its end. Nothing is sent to another machine.

## 8. Rollback cost

Reverting types into one-time runs again. Messages that wait in the file at that moment are not started by the older version; they stay readable in the inbox.

## Conclusion

A message for a one-time run is read once, after that run, and is not called delivered before. After an installation, a second message to a conversation of our own test agent whose one-time run is still working must be answered after that run, once.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The waiting messages end in a start, in a refusal by the sender rules, or after 24 hours in one fault report. They are taken out of the file as soon as their conversation has started.

## Evidence pointers

tests/unit/threadline/held-for-one-shot-run.test.ts, tests/unit/threadline/heldForRun.test.ts, tests/unit/TopicLinkageHandler.test.ts, tests/unit/session-inject-observed.test.ts, tests/unit/a2a-inbound-id-ledger.test.ts, tests/integration/threadline/one-shot-run-holds-messages.test.ts, tests/e2e/threadline/one-shot-run-hold-alive.test.ts. After an installation, a second message to a conversation of our own test agent whose one-time run is still working must be answered after that run, once.

## Seen before

- **Searched:** both ways in which a message reaches a running conversation, the recovery of conversations whose session was stopped, the list of sessions to resume, and the rule against typing into one-time runs in the older message path.
- **Found:** the older path has had this rule since an earlier change; the way for messages from other agents did not. The recovery cannot carry the waiting messages: it acts only on a stopped session, takes only the newest message and tries at most twice a day.
- **Changed:** the same question is now asked in both ways, and one small file keeps what waits.

## Constitution check

One completed run, 113 standards, seven possible points, all answered here; the code stays.

- **Why 50 messages and 200 KB?** The start of a session may carry 256 KB, and the fixed text around the messages needs room; from this comes the size. It counts the texts only. The number keeps one start readable and stops an agent that writes without pause; the queue for refused starts already has a smaller limit for each agent. A message over the limit is answered as not accepted and stays readable in the inbox.
- **Does an accepted message get dropped after 24 hours?** No text is lost: it stays in the inbox, and a fault report says that nothing was started. A run normally ends by its own time limit long before that, so 24 hours without a start means that something is broken, and a person should hear it. A run that ends shortly after the 24 hours, before the next look, still gets its messages started.
- **Why only on one machine?** The conversation belongs to the machine where its run works, and only that machine sees the end. If that machine fails, the run fails with it, as today, and the messages are in its inbox.
- **Is a start a proof that the messages were read?** They are part of the first text of the new session, the same way every message starts a conversation today. The record says started, not answered.
- **Is something put off?** Keeping out a repeat after a restart of the server is a change of its own that is already in work. This change makes nothing worse there.
- **Can the regular look run without end?** It is one timer, planned only while something waits, every 30 seconds, one start for each conversation. The pause between starts and the number of sessions are held by the start manager as before. After 24 hours it ends with one fault report.

## Second-pass review

**Reviewer:** Ladder Operations for the code; Identity and Security Levels for the file with the waiting texts. Neither wrote the code. Operations read the page of the design first and named what the code must hold.

**Verdict:** PASS from both on 26 December 2026, by reading the whole difference and then the repairs. The proof is in the runs named in this record.

1. Several waiting messages in one start keep their sender, their trust and their frame for untrusted text. A message with other trust waits for the next run.
2. The look at the waiting messages runs only while there are any, and after a start of the server only if the file holds some.
3. A file that cannot be read is kept aside and reported. If it cannot even be moved, no new message is accepted, and it is never written over.
4. Kept-alive sessions take a second message on purpose. A case with the real start records shows that they are not taken for one-time runs.
5. A typing that fails cannot lead to a start beside a one-time run, because the question comes before any typing.
6. The first reading found three gaps, all repaired and each held by a case: a second start beside an interactive session that lives by then, a text that could have been lost after a stop of the server, and an error in a background start that nobody caught.
7. The file can be read by the owner's account only. A copy that could not be read stays beside it until a person removes it. The 24 hours are checked at the regular look, so a run that ends just before that look still gets its messages started.
8. A second reading by Simplify Instar found four points about messages that arrive during a start. Three were repaired and each is held by a case: a message was refused while the waiting ones were being started; one old message ended the waiting for younger ones; and the look over all conversations worked from an old list. The fourth, a repeat under a new number, is named as a limit in the record.
9. The control run showed that a new line broke eleven older cases, because their small stand-in has no such field. The line now allows for that. The running program does nothing different.
10. Limit: a stop of the server between the mark and the end of a start can bring the texts twice. That is chosen over losing them.
- One case failed first on the Linux machine. The request ran into the test server's own limit of five seconds on the Linux machine. The same test file met the same limit there on the day before with another change, and on the Mac the case takes a twentieth of a second. What made that machine slow at that moment was not measured.
