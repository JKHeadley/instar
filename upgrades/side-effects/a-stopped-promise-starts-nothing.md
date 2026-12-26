# A promise made before a stop does not start the conversation again: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the pass that reminds of an overdue promised update asked no record of stops, so a promise made before a stop could start the stopped conversation again when it came due. — surface: the reminder of a promised update in a Telegram conversation.

Tier 1. Runtime file: src/monitoring/CheckInReminderReconciler.ts, src/commands/server.ts, src/server/AgentServer.ts, src/server/routes.ts. Test file: tests/unit/promised-update-capture.test.ts, tests/integration/promised-update-routes.test.ts, tests/e2e/saved-stop-after-restart.test.ts.

- **Harm removed.** When a session tells a person it will report back by a certain time and does not, a pass sends a line that the update is late and hands the promise back to the session, starting one if none runs. That pass did not ask whether the person had stopped the conversation in the meantime. So a stopped conversation could begin again when an old promise came due. Read on 26 December 2026 in the code, not seen in use.
- **Smallest change.** Before the pass takes up a promised update, it asks the saved record of stops with the rule that already exists for waking a conversation. If the person stopped after the promise was made and has not written there since, the promise waits: open, unchanged, nothing sent, nothing started. The sentence handed to the session also says not to resume what the person stopped.
- **Left out on purpose.** Promises made after the stop, promises in other conversations, ordinary reminders and notices for agreed deadlines work as before. App and Slack conversations keep their present behaviour. No setting, no new stored form, no timer and no extra message.
- **Over-block and under-block.** It covers promised updates in Telegram conversations. The person's next message counts once it is more than a minute later than the stop, the same rule as for waking a conversation.
- **Failure.** If the record of stops cannot be read, the promise is held and asked again at every pass. This is reported once. Nothing is sent and nothing is started in the meantime.
- **Does the server wait?** Nobody waits for the check itself. It is one read of a small file, and only when a promised update is due. After the person writes again, the promise is normally taken up within a few minutes.
- **Layer and authority.** It lets the pass do less: after a stop it holds an older promise instead of taking it up. It gives no part of the program a new power. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer asks its own record of stops for the promises it looks after itself. A stop given on another computer is not known here; that is as before.
- **External surfaces.** Nothing on a page changes. A stopped conversation stays quiet when an old promise comes due. The promise is still listed as open, with its date.
- **Rollback.** Revert the commit. No stored form changed; promises that were held are taken up at the next pass.

## Seen before

- **Searched:** every way in which a stopped conversation can start again, and here every step of the pass for late promises.
- **Found:** the pass asks nothing about stops. The record of stops is saved, and one rule already says when a stop is lifted by a new message.
- **Changed:** the pass uses that rule at three points: when it chooses, right before it sends, and before it hands the promise back.

## Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **Several computers:** each computer asks its own record of stops, for the promises it looks after itself, as before this change. A shared record of stops would be a change of its own, and the paper names the limit.
- **App and Slack:** promised updates are captured from Telegram conversations only, so today the pass has no such promise from the app or from Slack to hold. The paper names the limit for the day that changes: the record of messages used here cannot see when a person writes there again, and holding without a way to lift it would lose the promise.
- **Any later message lifts the hold:** what the message means is judged by the session, not by this check. The check only lets the promise through again, as the waking of a conversation already does; the session then sees the person's message together with the promise and is told not to resume what the person stopped, but to say so briefly.

## Framework generality

Whoever stops a conversation has also stopped what it promised, until they write there again.
