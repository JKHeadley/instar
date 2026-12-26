# The restart command says when nothing was restarted: side effects

**Change class:** correction — corrects: observed: read in the code on 2026-12-26 and shown by a test that fails on it: a refused /restart in Telegram was answered with "Session restarted." — surface: the answer to /restart in Telegram

Tier 1. Three runtime files: src/commands/server.ts, src/messaging/TelegramAdapter.ts, src/core/restartRefusalText.ts (new). Three new test files: tests/unit/restart-says-the-truth.test.ts, tests/unit/restartRefusalText.test.ts, tests/e2e/restart-refused-answer-lifecycle.test.ts.

- **Harm removed.** A person who writes /restart in Telegram is told "Session restarted." also when the restart was refused, for example because the session was restarted too often in a short time. The person then waits for a session that is as stuck as before. No live case is counted: the fault was found by reading the code, and a test that fails on the old code shows it.
- **Smallest change.** The server already knew that the restart was refused and wrote it only into its own log. It now hands one sentence back, and the two places in the Telegram part that answered "Session restarted." send that sentence instead. One small new file turns the known reasons into plain words. No setting removes the fault, and none is added.
- **Left out on purpose.** The restart command in Slack. It only ends the session, and the next message starts a new one, so it is another mechanism. Also left out: a restart that goes on although the old session could not be stopped; it was noticed by reading, is not seen in use, and is entered as a task of its own.
- **In both cases.** Before: a refused restart was answered with "Session restarted.". After: the answer says that the session was not restarted, and why, when the reason is a known one. A restart that went through is still answered with "Session restarted.".
- **Over-block.** None. Nothing is refused that was not refused before; only the answer changes.
- **Under-block.** A refusal whose reason has no sentence of its own is answered with "The session was not restarted." and no reason. A restart that goes on although the old session could not be stopped is still called a restart.
- **Layer and authority.** The refusal is decided where it was, in the one place that restarts sessions. Only its answer is carried to the person. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The line "Restarting ..." is still sent first, and a restart that fails with an error keeps its own answer. No other part of the server sets or calls this Telegram handler.
- **Multi-machine posture.** The same on every machine: the machine that runs the session answers. If the conversation is handled on another machine, the answer says so.
- **External surfaces.** The text of one answer in Telegram.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run on these records, completed, three possible violations.

- **No Deferrals.** Right: the restart that goes on although the old session could not be stopped had no task. It has one now, with a date, and is a change of its own because it lies in another part and needs its own test.
- **The Person Decides; the Agent Does the Rest.** The person is asked to try again instead of the agent repeating the restart later by itself. Not changed: the limit exists to end restart loops, and a restart that starts itself later would be a second mechanism and could end a session that has recovered in the meantime. This change only makes the answer true.
- **Claims Carry Their Evidence and Its Limits.** Right, and corrected: the text no longer calls the limit the most common reason, and it says that only titles were searched.

## Seen before

- **Searched:** the uses of the restart handler in the source and the tests, and the open pull requests with "restart" in the title.
- **Found:** a note in the code that this command was moved to the shared restart with its limit against restart loops. The refusal comes from there and was only logged.
- **Differs:** none of the pull requests found by that title search touches the answer to the person; other titles were not searched.
