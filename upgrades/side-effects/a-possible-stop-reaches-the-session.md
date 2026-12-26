# A message that may be a stop is not left waiting when nobody could judge it: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 a request to stop got no answer from either model and was delivered like any other message behind the running work; the backup had answered once in 52 requests since 13 December. — surface: such a message now interrupts the running step and says that it may be a stop.

Tier 1. Runtime file: src/core/maybeStop.ts, src/core/emergencyStopJudge.ts, src/core/MessageSentinel.ts, src/messaging/TelegramAdapter.ts, src/commands/server.ts, src/server/routes.ts. Test file: tests/e2e/telegram-maybe-stop.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/integration/operator-channel-sacred-wiring.test.ts, tests/unit/emergency-stop-judge-routing.test.ts, tests/unit/emergency-stop-user-message.test.ts.

- **Harm removed.** When the owner writes a request to stop in their own words, a first model judges it and a second one is the backup. On 25 December 2026 such a request got no answer from either. It was delivered like any other message and lay behind the running work. The backup had answered once in 52 requests since 13 December.
- **Smallest change.** If the first model was asked and gave no answer, and the backup does not say stop, the message is delivered at once: a session that is working is interrupted once, and one line stands before the text.
- **Left out on purpose.** Messages from the app are not touched, only Telegram. No second question to the first model. An exact stop word and a yes from either model stop the work as before. If the check is switched off, has no key, finds the message too long or cannot open its store, the message is delivered as today.
- **Over-block and under-block.** An ordinary message can interrupt a step when neither model answers. The agent then answers it and is told to go on with its work.
- **Failure.** If the look at the session or the key press fails, the message is still delivered, with the line and without the interruption.
- **Does the server wait?** No. It ends a wait: the message no longer lies behind the running step.
- **Layer and authority.** The server may now send one Escape to a working session for a message of the verified owner that no model could judge. Who counts as the owner and which session it reaches is not changed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer judges the messages that arrive at it. If the session runs on another computer, the message goes there as today, with the line before the text and without the interruption.
- **External surfaces.** No page changes. The agent sees one line before the message; the message itself stays as it was written in the history.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** both ways a Telegram message takes into the server, the judge and its backup, the record that prevents a second delivery, and how a key press reaches a session.
- **Found:** a missing answer was treated like a no on both ways.
- **Changed:** the missing answer now has a name of its own. A check that was never asked is told apart from one that did not answer.

## Constitution check

One completed run, 113 standards, four possible points, answered here; the code stays, the conclusion is worded more carefully.

- **Signal and authority:** a missing answer ends nothing. It interrupts one step so that the agent itself reads the message and decides, and the line tells it to go on if it is no stop. A no of the backup alone does not settle it, because the backup was built as a second voice and not as the judge. A stop read minutes too late costs more than one interrupted step.
- **Judgment within floors:** one key press is the limit on purpose. A second one could reach the moment in which the agent already reads the message and break that off. If the press fails, the message is still delivered with its line. How often that happens is seen in the first week.
- **Several computers:** right as a limit, and it is named. The message reaches the other computer with the line before it, as every message does today; the key press stays with the computer that runs the session. Reaching across is not part of this change, and it makes nothing worse there.
- **Verify the state:** right. The conclusion said that the message is read at once. The tests show what is sent to the session and in which order, not what an agent does with it. The conclusion now says that, and that it is looked at in real use.

## Framework generality

Nobody knows whether the message is a stop, so the program does not end anything by guess. It makes sure that the one who can read it reads it now.
