# An update nobody asked for waits ten minutes before it goes out: side effects

**Change class:** capability — ladder: not applicable: one setting in minutes switches it, 0 is off, and the approved design puts it live for every agent with the installation

Tier 1. Runtime file: src/messaging/telegram-origin/OriginRest.ts, src/messaging/telegram-origin/OriginStoreBackend.ts, src/messaging/telegram-origin/OriginStore.ts, src/messaging/telegram-origin/OriginStore.worker.ts, src/messaging/telegram-origin/OriginForwardToHolder.ts, src/messaging/telegram-origin/OriginOperationOutcome.ts, src/messaging/telegram-origin/SessionDeliveryNotice.ts, src/messaging/telegram-origin/TelegramOriginBoot.ts, src/messaging/telegram-origin/TelegramOriginRuntime.ts, src/messaging/telegram-origin/TelegramOriginService.ts, src/messaging/telegram-origin/types.ts, src/server/telegramOriginRoutes.ts, src/server/routes.ts, src/commands/server.ts, src/core/PostUpdateMigrator.ts, src/scaffold/templates.ts, src/templates/scripts/telegram-reply.sh. Test file: tests/unit/telegram-origin/unasked-rest.test.ts, tests/unit/PostUpdateMigrator-waitingUpdate.test.ts, tests/integration/telegram-unasked-update-rests.test.ts, tests/integration/telegram-unasked-update-other-machine.test.ts, tests/e2e/telegram-unasked-update-alive.test.ts.

- **Harm removed.** An update went out the moment it was written. When something changed minutes later, a second message corrected the first, and the person read both.
- **Smallest change.** The update is an ordinary held message of the store that already exists, with a planned time. The two passes that already send held messages send it. No new store and no new timer.
- **Left out on purpose.** Messages of the server, of jobs and of scripts, and Slack, go out as before. No model decides whether a message was asked for: seven facts do.
- **Over-block and under-block.** Over-block: a message somebody waits for could rest ten minutes when the message of the person did not reach the machine that now serves Telegram. This is possible only just after the serving has moved. Under-block: a fact that cannot be read sends the message at once. On a machine that does not serve Telegram and does not carry the messages of the person from the other machines, nothing rests.
- **Failure.** If the rest cannot be saved, the message goes out at once; on a machine that does not serve, it takes the ordinary way of a held message. A stop of the server between accepting and resting sends it early. If the machine that wrote it is lost for good within the ten minutes, the message is lost with it, as every held message today.
- **Does the server wait?** No. The session has its answer at once. The tick that already runs every five seconds looks at resting messages, and only after one has started to rest.
- **Layer and authority.** Replacing, withdrawing and taking a message for sending each check and change the same row in one step of the store, so only one of them wins. The check of the text runs once: before the rest on the machine that sends, or at the time of sending on the other machine. See docs/signal-vs-authority.md.
- **When the author has ended.** A message that another machine sends is checked at its time. If the check then has only a hint and the session has ended, the message is sent once with the hint acknowledged and the reason "author ended". A refusal is never passed over.
- **Multi-machine posture.** The message rests on the machine that wrote it. If the serving has moved when its time comes, one step of the store replaces it by a message for the machine that serves now.
- **External surfaces.** Telegram: later, and fewer. The answer of the reply script to a session, one new route to withdraw, one line in the instructions of every agent.
- **Rollback.** Set the minutes to 0, and waiting messages go out at their time. Or revert the commit: the older version finds the same rows with the same reason and time and sends them. If the serving has moved meanwhile, it hands them back after 30 minutes.
- LIVE: on with the installation, ten minutes.

## Seen before

- **Searched:** the message store, the forward of a reply to the machine that serves Telegram, the hold when a machine does not serve, the hand-back of a reply after a hint, and the delivery notices to a session.
- **Found:** a held message with a next time in two places, one for each pass, and a replacement of a held message in one step.
- **Reused:** all of it. New are the planned time, the seven facts, and withdrawing.
- **Honest limit:** the lines in the server start that read the conversation log and the open requests are only type-checked. That the version before this change sends a waiting message was read in its code, not run.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: every one of them answers with the same reply script and has the same line in its instructions.
