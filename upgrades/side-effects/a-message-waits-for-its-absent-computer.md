# A message for a conversation whose computer is away is kept until a computer can answer it: side effects

**Change class:** correction — corrects: observed: between 25 November and 1 December 2026 five messages for conversations whose computer was away were dropped by the waiting queue and answered hours later or only by a later report (matched by time, so probable); shown again in tests on main on 30 December 2026 — surface: a message of a person for a conversation whose computer is away, on an agent with several computers

Tier 1. Runtime file: src/core/QueueDrainLoop.ts, src/core/PendingInboundStore.ts, src/core/stillWaitingNotice.ts, src/messaging/TelegramAdapter.ts, src/messaging/telegram-origin/OriginDeterministicSend.ts, src/monitoring/neverSilent/NeverSilentStore.ts, src/commands/server.ts. Test file: tests/unit/queue-drain-loop.test.ts, tests/unit/still-waiting-notice.test.ts, tests/e2e/message-waits-for-absent-machine.test.ts.

- **Harm removed.** While the computer of a conversation is away, a message for it was tried ten times in about 26 minutes and then dropped with a loss report. A restart, a nap or a change of the leading computer dropped it even sooner.
- **Smallest change.** While that computer is away, waiting costs a message none of its time and none of its tries. The queue, the store and the takeover by another computer are the ones that exist.
- **Left out on purpose.** No takeover of its own: an existing engine does that. Messages of the app keep their own rules, because the phone holds them itself. Slack messages are kept too, but no sentence is written there in this first version. No setting changes.
- **Over-block and under-block.** Over-block: nothing is blocked that went out before. A message can wait for a very long time when its computer never comes back and no other one takes the conversation over; the person is told. Under-block: a computer that is there but cannot take the message keeps the old limits, and the message is then dropped with a report as before.
- **Failure.** If the owner of the conversation cannot be read, the old limits hold, which end in a loss report. If the sentence cannot be sent, it is not tried again until the next morning. If a computer took the message, its answer was lost, and it then stays away for more than 30 days, the message can be given in twice.
- **Does the server wait?** No. Nobody waits longer than before: a conversation whose computer is there takes the same way as today. One look at the waiting messages is added to the tick that already runs.
- **Layer and authority.** Whether a computer is away is read from the same list that decides where a message goes. The state of a waiting message changes only in the store, and only while it is still waiting. Only a plain tap of the person cancels; a tap with words behind it is left to the session. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that receives the messages keeps them. If another computer leads in between, the message keeps waiting and comes with a line that says it may have been answered already. The absent computer is recognised by the same list of computers that decides where a message goes.
- **External surfaces.** Telegram: one sentence with one button after 90 minutes, and at most one reminder. The session: one line in front of a message that waited.
- **Rollback.** Revert the commit. The four added columns stay in the store unused. Messages that still wait are then treated by the old limits.
- LIVE: on with the installation

## Seen before

- **Searched:** the waiting queue and its limits, the forced try after ten tries, the engine that releases a conversation from an absent computer, the watch for unanswered messages, the repair that lets an unanswered message follow its conversation, and the stop command.
- **Found:** the forced try never moves a conversation whose record is active, so it fails for every absent computer. The takeover already exists in another part and gives the conversation back later.
- **Reused:** the queue, its store, the takeover, the answer buttons and the sending way for notices of this kind. New are four columns, one line for the session and one sentence for the person.
- **Honest limit:** which of the causes acted in each of the five old cases is not proven.

## Constitution check

The check was run on this record on 30 December 2026, against 113 standards. The run named eight points; all are answered here.

- **Verify the state, not its symbol: a cancelled message was reported as lost. Changed.** This was right. A message the person had cancelled, and which could not be delivered in the end, produced a loss report. It no longer does when the time or the tries run out, with a case that fails without the repair. Rarer ends, such as a long sleep of the leading computer or a long pause, still report it.
- **Judgment within floors: 90 minutes, two hours, one reminder.** These times only decide when a person is told; they never stop a message from being handed over. A person who writes something urgent already reads an existing line within minutes that the computer cannot be reached. The later sentence is for a long absence, and a reminder more often than once a day would be noise.
- **Judgment within floors: two conversations in 30 seconds.** That limit belongs to the engine that takes conversations over. This change neither sets nor alters it.
- **Accepted intake must drain: a message can wait without an end.** This is the purpose: before, it was dropped after about 26 minutes. The amount is bounded: at most 50 waiting messages for one conversation. Beyond that the oldest is dropped with a report, as before. The person is told that it waits and can end it with one tap.
- **No unbounded loops: tries during the absence.** A try during the absence comes at the slowest pace the queue already has, and each is one look at whether the computer is there. The number of waiting messages is bounded. Stopping the tries would mean dropping the message, which is the fault this change repairs.
- **Channel parity: no sentence in Slack.** Right, this is a gap. Slack messages are kept and answered in the same way; the sentence and its button are missing there. It stands under what is left out on purpose.
- **Least revelation: a group reads the sentence.** The sentence goes only to the conversation in which the message was written, and quotes the beginning of a message that everybody there can already read. It reveals nothing new. That it says "your" to everybody in a group stands under the known limits.
- **The operator channel is sacred: a stop with an unknown outcome clears what waits.** What is unknown is whether the running work could be ended, not whether the person asked for the stop: they typed it. Only messages written before the stop are cleared, and the person reads that they were dropped.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: the queue hands the message over before any framework is started, and the line for the session is plain text.
