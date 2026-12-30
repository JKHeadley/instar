# A notice to a deleted Telegram topic reaches a living one: side effects

**Change class:** correction — corrects: observed: between 20 November and 28 December 2026 messages sent to a deleted last-resort Telegram topic were refused 22 times and lost — surface: notices that use the Lifeline topic in Telegram

Tier 1. Runtime file: src/commands/server.ts, src/messaging/TelegramAdapter.ts, src/messaging/topicGone.ts, src/messaging/telegram-origin/TelegramOriginService.ts, src/messaging/telegram-origin/types.ts, src/lifeline/TelegramLifeline.ts, src/monitoring/sentinelConsolidatedSend.ts. Test file: tests/unit/TelegramAdapter.test.ts, tests/unit/telegram-origin/transport-deadlines.test.ts, tests/unit/sentinel-consolidated-send.test.ts, tests/unit/server-down-notification-rate-limit.test.ts.

- **Harm removed.** The Lifeline topic is the place an agent writes to when it has no better one. If somebody deletes that topic, Telegram refuses each message to it. Between 20 November and 28 December 2026 this was seen 22 times, and every one of these messages was lost. The check at the start did not notice it, because it sends only a "typing" signal, and that can pass where a real message is refused.
- **Smallest change.** When Telegram refuses a message because the Lifeline topic is gone, that same message goes once to a living topic: the one for alerts that the agent already has, and only without one to a new topic. Later messages go there directly.
- **Left out on purpose.** Not part of this change are messages with pictures or files, messages to any other deleted topic, and one number for all machines; these stay as they are, and so do every other refusal and every unclear outcome.
- **Over-block and under-block.** Over-block: none; nothing is held back. Under-block: a picture or a file sent to the deleted topic is still refused, until a text message has shown the new place.
- **Failure.** If no other topic is found and none can be made, the message is refused as before. The health view says so once, and the person is not written to about it.
- **Does the server wait?** No.
- **Layer and authority.** It can choose another topic of the same chat for a refused message and make one system topic. It cannot stop, change or repeat a message that may have arrived. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that sends makes the repair. Only the machine that serves may make a new topic, so two machines never make one together. Each machine keeps its own number, as before.
- **External surfaces.** The Lifeline topic and the alerts topic in Telegram.
- **Rollback.** Revert the commit. The saved number of the living topic stays and works with the older version; the list of old numbers is ignored by it.
- LIVE: on with the installation.

## Seen before

- **Searched:** every place that sends to the Lifeline topic, the send store, the program that keeps the agent alive, and open pull requests on the same files.
- **Found:** one kind of notice had a repair of its own. It read the words of the refusal, and with the send store switched on those words never arrive, so it could not start.
- **Reused:** the way Telegram refusals are sorted already, the one alerts topic, and the way a system topic is made.
- **Not a repeat:** eight cases fail without this change.
- **Honest limit:** shown with an invented Telegram. The topic is found missing with the first message, not at the start.

## Constitution check

One completed run on 28 December 2026 at 12:26 Pacific, 113 standards, four possible points. One led to a repair, three are answered.

- **Does a lasting fault keep making new topics (Capacity Safety, No Unbounded Self-Action)?** In one rare case it could have: a new topic that refused its first message as well would have been followed by another one with every notice. Repaired: until a message has arrived in the new topic, no further one is asked for. A case holds that.
- **What if the alerts topic is gone too (Judgment Within Floors)?** Then the message goes on to the newest Lifeline topic the agent already has, and only without one to a new topic. The record spoke of one further send; it now says what the code does. The only limit is that nothing is sent again after an answer that is not a clear refusal.
- **Every machine keeps its own number (Always a Multi-Machine Entity)?** Yes, as before this change. The number stands in the settings of each machine. A machine with an old number notices it with its first refused message and repairs it in the same way, so that message arrives too.
- **May the people in the other topic read the message (least revelation)?** Both are topics of the same Telegram group with the same members. The message goes to nobody who could not read it in the first one.

## Framework generality

The change lies in the Telegram program of the server. It is the same for claude-code, codex-cli, gemini-cli or another framework.
