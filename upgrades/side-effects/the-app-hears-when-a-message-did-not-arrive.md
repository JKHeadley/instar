# The app hears when a message did not arrive: side effects

**Change class:** correction — corrects: observed: when a message from the app could not be typed into its session, or the session could not start, the app was still told that it had been delivered, as a test on main shows — surface: a message sent from the Instar app

Tier 1. Runtime file: src/server/mobilePairingRoutes.ts, src/server/routes.ts, src/commands/server.ts, src/core/SessionManager.ts, src/core/AppConversationService.ts, src/core/MobileChatRequests.ts, src/messaging/answerButtons.ts, src/messaging/TelegramAdapter.ts. Test file: tests/integration/mobile-operator-chat.test.ts, tests/integration/mobile-native-signed-records.test.ts, tests/e2e/mobile-chat-serving-audit-alive.test.ts, tests/unit/messages-wait-for-menus.test.ts, tests/unit/session-manager-pending-inject-wiring.test.ts, tests/unit/app-pool-bringback-queue.test.ts.

- **Harm removed.** The server looked neither at the result of the typing nor at the result of the start. A person saw “delivered” for a message that the agent never got, and waited for an answer that could not come. A test shows it on main of 29 December 2026; no live case is counted.
- **Smallest change.** The outcome that a tap on an answer button already reports is now asked for app messages too, and the answer of the server says it. No new setting, no new page.
- **Left out on purpose.** The way of a message from Telegram does not change. The app’s own keeping of a text and its files, and a button to send again, belong to the numbered change S2258, whose app part is due on 3 January 2027.
- **Over-block and under-block.** Over-block and under-block: when the app hears that a message did not arrive.
- **Failure.** If the way breaks in the middle, the outcome is unclear and says so. If the result cannot be recorded, a degradation is reported and the person still gets the answer.
- **Does the server wait?** A send waits for its outcome, usually a moment, at most 20 seconds by the clock of the server. The way over the network and the work before that clock starts are outside of it; the app itself gives up after 30 seconds, so ten are left for them. After that the app hears that the message is on its way. No model is asked.
- **Layer and authority.** It gives no new authority. It reports what happened to a message and sends nothing again. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that runs the conversation decides and records the outcome. For a message handed to another computer the receipt of that computer counts.
- **External surfaces.** The answer the app gets for a message, the state of that message in the history, and the line about it in the design of the app chat.
- **Rollback.** Reverting the commit brings the old answer back. Recorded outcomes stay in the history and are read as before.
- LIVE: on with the installation

## Seen before

- **Did not arrive:** when nothing was typed or the session cannot start, the app hears “This message did not reach the agent. Send it again if you still want it.” Nothing is sent a second time by itself.
- **Kept for later:** when the message is in line, the app hears “Your message is saved. It will arrive as soon as the agent can take it.” When the line is done with it, the history shows how it ended, also when it could not be handed over after all; then it says so in words.
- **Still starting:** when a session needs long to start, the app hears after 20 seconds “Your message is on its way. It will arrive when the agent is ready.” The hand-over runs to its end, and the history carries the result.
- **Unclear stays unclear:** when it was typed without proof that it was taken, the app hears that it may or may not have reached the agent. It is never sent again by itself.
- **Delivered means delivered:** the message was seen to be submitted. Behind an open menu, each message follows its own ticket, so an older one is not credited with a newer one.
- **A stop is not held back.** It takes its own way as before.
- **An older app** gets the same kinds of answers it knows today, with a reason in words.
- **Limit:** a message that is handed to another computer of the agent reads as delivered when that computer has received it.
- **Limit:** without the app’s own store, a slow start answers “in progress”, and a message in line reads as unclear.
- **Limit:** a first message that waits in the ledger of a Codex session behind an older one counts as handed over, as today.
- **Limit:** where a session was replaced in the meantime, or waits for free capacity, the app hears “may or may not”.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 29 December 2026, against 113 standards. The run named five points. Two were right and are repaired in the text, three are answered here.

- **A receipt is not the arrival.** Both places are named openly as limits: a message for another computer counts when that computer has received it, and a first message in the ledger of a Codex session counts as handed over. Both are so today; neither is made worse, and everywhere else the message was seen to be submitted.
- **Why 20 seconds.** The app ends its request after 30 seconds. The answer must be there before, also over a slow connection. A start that needs longer runs to its end, and its result stands in the history, so nothing is lost by the limit.
- **"It will arrive" is a promise with a condition.** Right. The text now says that the history also tells the person when a waiting message could not be handed over after all.
- **A look at the real app.** The real routes and the real server start are run in the cases. The look with an invented message in the installed app is entered as an owed look after the installation.
- **What comes later.** Right. The later part now stands with its number and its day: S2258, app part, 3 January 2027.

## Framework generality

A person writes to the agent in the Instar app, in a conversation that also lives in Telegram. The server types the message into the session of that conversation.
