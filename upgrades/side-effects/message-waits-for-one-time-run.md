# A message for a one-time run waits until the run has ended: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, read in the shipped code and shown with its installed methods and simulated terminal operations, a message from another agent was typed into a one-time run that never reads its window, and was reported as delivered. — surface: messages from other agents to a running conversation.

Tier 1. Runtime file: src/threadline/heldForRun.ts, src/threadline/ThreadlineRouter.ts, src/threadline/InboundIdLedger.ts, src/threadline/ThreadlineReapRecovery.ts, src/threadline/TopicLinkageHandler.ts, src/messaging/SpawnRequestManager.ts, src/core/SessionManager.ts, src/commands/server.ts. Test file: tests/unit/threadline/held-for-one-shot-run.test.ts, tests/unit/threadline/heldForRun.test.ts, tests/unit/TopicLinkageHandler.test.ts, tests/unit/session-inject-observed.test.ts, tests/unit/a2a-inbound-id-ledger.test.ts, tests/integration/threadline/one-shot-run-holds-messages.test.ts, tests/e2e/threadline/one-shot-run-hold-alive.test.ts.

- **Harm removed.** When another agent writes to a conversation, its text is typed into the session that runs this conversation. Some sessions are one-time runs: they get their task at the start and never read what is typed later. The message was lost for that run and still counted as delivered. A message that a session had only put into its own queue was called delivered as well.
- **Smallest change.** Before anything is typed, the router asks whether the session is a one-time run. If so, the message is kept until the run has ended, and then the conversation is started once with everything that waited. A queued message is called queued. Because one reader of the shared message store changes, its entry in the migration list goes from revision 8 to 9, with the matching comment line in the 13 files that name it.
- **Left out on purpose.** Sessions that read their window get their messages as before. After a one-time run has been started with the messages, a repeat of the same message by its sender is handled as it is today. A run that never ends keeps its messages for 24 hours; then, at the next look, one fault report is written, and the messages stay readable in the inbox.
- **Over-block and under-block.** A message to a one-time run now waits until that run has ended, which can take hours for a long task. Before, it was not read at all.
- **Failure.** If the waiting message cannot be written to its file, it is not accepted, and the sender may try again. If the file cannot be read after a restart, it is kept aside and stays there until a person removes it, a fault report is written, and the messages stay readable in the inbox. If a start is refused for the moment, the messages wait for the next look, 30 seconds later.
- **Does the server wait?** Yes, on purpose: the message waits for the end of the run. Nothing else waits; the answer to the sender comes at once and says that the message is queued.
- **Layer and authority.** No authority changes. Each message keeps its sender, its trust and its frame for untrusted text. Texts of different senders or different trust are never put into one start. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The messages wait on the machine where the run works, because only that machine sees its end. Nothing is sent to another machine.
- **External surfaces.** None for people in normal use; one fault report after 24 hours in vain. The answer to a message between agents can now say held or queued, where it used to say delivered.
- **Rollback.** Reverting types into one-time runs again. Messages that wait in the file at that moment are not started by the older version; they stay readable in the inbox.
- LIVE: on with the installation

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

## Framework generality

The question is asked about how a session was started, not about which framework it runs. It holds for every framework that has one-time runs.
