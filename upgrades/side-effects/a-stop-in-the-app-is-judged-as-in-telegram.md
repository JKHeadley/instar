# A stop written in the app is judged as in Telegram: side effects

**Change class:** correction — corrects: observed: a message from the app was asked about “stop” by an older check that did not know the messages before it — surface: messages a person writes in the app, and photos and files that arrive while the server restarts

Tier 1. Runtime file: src/commands/server.ts, src/core/AppConversationStore.ts, src/core/MessageSentinel.ts, src/core/appConversationPool.ts, src/core/emergencyStopJudge.ts, src/lifeline/TelegramLifeline.ts, src/server/forwardedInboundMedia.ts, src/server/mobileConversationRoutes.ts, src/server/mobileSlackRoutes.ts, src/server/routes.ts. Test file: tests/unit/emergency-stop-judge-routing.test.ts, tests/integration/app-conversations-pool.test.ts, tests/integration/mobile-native-conversations.test.ts, tests/integration/mobile-slack-from-app.test.ts, tests/integration/scope-accretion-routes.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/integration/trust-account-path-routes.test.ts, tests/e2e/lifeline-queue-notice-lifecycle.test.ts.

- **Harm removed.** A message from the app went to an older check that saw only the one message. It overlooked stops that only the messages before explain, and it took talk about stopping for a stop, both more often than the check Telegram uses. A photo or a file that arrived while the server restarted was never asked about at all.
- **Smallest change.** The four places that take a message from the app ask the check that Telegram uses already. The earlier messages come from the history of the same conversation in memory. Photos and files that wait during a restart carry the same proof of the sender as text. The history of a Telegram message says for text, photo and file in the same way whether the sender wrote the words.
- **Left out on purpose.** The question, the model, the limits and the time allowed stay as they are. So does who may stop, and what an exact stop word does. A message written in Slack itself is another change. An exact stop word under a photo sent in the app ends the session already today, and that stays too.
- **Over-block and under-block.** Over-block and under-block: when a message is taken for a stop and when it is not.
- **Failure.** No answer, a fault or too little time means: the message is delivered as before. A history that cannot be read means: the message is judged alone.
- **Does the server wait?** The time allowed for the check is unchanged. The earlier messages are in memory. If they are not at hand, the message is judged alone, and nobody waits for them.
- **Layer and authority.** It gives no new authority. A yes of the check only interrupts the running step. Who may stop, and what an exact word does, stay as they are. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A message that is passed on to the computer that runs the conversation is judged there. Its history holds the messages of that computer and those copied to it from the others, as the app shows them. No new exchange between computers.
- **External surfaces.** Messages a person writes in the app, also into a Telegram or Slack conversation, and Telegram photos and files that wait while the server restarts.
- **Rollback.** Reverting the commit brings the older check back for the app. Entries of the queue with the new proof are read by the older version as well.
- LIVE: on with the installation; the part for photos and files after the restart of the Telegram receiver

## Seen before

- **In the app:** a stop that only makes sense with the messages before it interrupts the running step. The message is still delivered.
- **Talk about stopping** is less often taken for a stop.
- **The check gives no answer:** the message is delivered as before.
- **An exact stop word** in the app ends the session at once, without a model, as before.
- **Pause:** only the exact words pause. A model never pauses anything.
- **Words an agent has added as its own stop words** no longer count as exact in the app. In Telegram that is so already. The model still judges them.
- **A photo or a file** is judged by the words the person wrote with it. Without words no model is asked.
- **An exact word under a photo** in Telegram stays a caption and ends no session.
- **Earlier messages:** at most three, only of the same conversation, and only what the writer may read. On another computer that cannot know this, protected messages are left out.
- **Limit:** the memory holds the last 128 messages of all app conversations together. After a restart it is empty, and a message is then judged alone.
- **Limit:** photos and files that already waited when the new version came are delivered as before, and nobody is asked about their words.
- **What the owner has to do:** nothing.

## Constitution check

One completed run on the record on 29 December 2026 at 16:18 Pacific, 113 standards, 3 possible points, all answered here:

- **Only the history of one computer (One Agent, Many Sessions):** the sentence was not exact and is corrected. The window also takes in the messages that are copied over from the other computers. A message is judged on the computer that runs the conversation, so one conversation is not judged by several. Protected messages are left out only where the computer cannot know whether the writer may read them. Showing them to the check would be the greater fault.
- **Three messages before, and a window that is empty after a restart (Never Silently Cut the Data a Decision Depends On):** right, and both are named as limits. The decision only interrupts a step, and the message itself is always delivered whole. An exact stop word needs no history. Without the change the check in the app saw no earlier message at all.
- **The numbers three and 128 (Judgment Within Floors):** three is the number the check already uses for Telegram, and its known cases were measured with it. This change does not touch it. 128 only bounds the memory. A conversation that has dropped out of it is judged by the message alone, as every app message is today. Nothing is refused because of these numbers.

## Framework generality

The check runs before a message reaches a session, so it is the same for claude-code, codex-cli, gemini-cli or another framework.
