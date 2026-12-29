# A stop also ends the commands the session had started: side effects

**Change class:** correction — corrects: observed: on 28 December 2026 a command started by a Codex session ran on for half a minute and longer after the person had stopped the session and had read that it was terminated — surface: the stop of a person in Telegram, Slack and the app

Tier 1. Runtime file: src/core/stoppedCommands.ts, src/core/SessionManager.ts, src/monitoring/SessionWatchdog.ts, src/messaging/shared/emergencyStopUserMessage.ts, src/messaging/EmergencyStopOutcomeStore.ts, src/messaging/TelegramAdapter.ts, src/core/AppConversationService.ts, src/core/maybeStop.ts, src/server/AgentServer.ts, src/server/routes.ts, src/commands/server.ts. Test file: tests/unit/stopped-commands.test.ts, tests/unit/emergency-stop-user-message.test.ts, tests/unit/app-conversation-service.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/e2e/slack-stop-one-conversation.test.ts, tests/e2e/telegram-maybe-stop.test.ts.

- **Harm removed.** A stop closed the session, but not what the session had started. On 28 December 2026, on a test agent, the session was gone 1.3 seconds after the stop, and the counting command it had started was at 131. Half a minute later it was at 158. The person reads "Session terminated" and believes that a build, a copy or a deletion has halted, while it goes on.
- **Smallest change.** Right before the session is ended, the server notes which programs stand below it, by number and start time. It ends those that are still there afterwards, politely first and hard after three seconds, and answers only then.
- **Left out on purpose.** Every other end of a session stays as it is: a restart, a change of account, a hand-over and the clean-up of old sessions end no command. A stop that a model only suspects still interrupts and ends nothing by force. Closing a session on the dashboard stays as it is. In Slack and in the app a suspected stop gets no extra line, as it was.
- **Over-block and under-block.** Over-block: a command that should have outlived the stop, but was still attached to the session, is ended. Under-block: a program that cut itself loose is only named.
- **Failure.** If the list of programs cannot be read, the session is ended as before, nothing is signalled, and the answer says that the commands could not be checked. After a restart of the server in those seconds nothing is signalled either.
- **Does the server wait?** The end of the session does not wait. The answer to the person waits until the commands have ended: 1.6 to 2.6 seconds in trials with real sessions, about seven at most.
- **Layer and authority.** A signal to a single program of the stopped session, and only after the stop of a person. It never signals by name, by pattern or to a group. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that runs the session ends its commands. Nothing new is stored in common or sent between machines. In the app the machine that ended the session writes the line into the conversation.
- **External surfaces.** The answer to a stop in Telegram and in Slack, and one line in the app conversation when something still runs.
- **Rollback.** Revert the commit. A stop then ends the session alone, as before. No saved data has to be changed back.
- LIVE: on with the installation.

## Seen before

- **Searched:** the code for a function that ends a tree of programs, open and earlier pull requests, and the design papers about stops and about the clean-up of sessions.
- **Found:** the watchdog checks one program again before it signals it, but it compares the command text. The test line cleans up after its own runs. Nothing does it for a stop.
- **Reused:** the start time as proof that a number still means the same program, the saved answer of a stop, and the look of the watchdog at each session.
- **Not a repeat:** 27 cases fail without this change, and one new test file cannot load.
- **Honest limit:** the watchdog looks at each session every 30 seconds. A program that starts and cuts itself loose within that time, before the next look, is not noticed, goes on, and is not named. In a trial on 28 December 2026 this happened with a program that was started detached right before the stop.

## Constitution check

One completed run on 28 December 2026 at 14:08 Pacific, 113 standards, six possible points. One changed the record, five are answered.

- **Does the record promise more than was shown (Verify the State, Not Its Symbol)?** Yes, it did. The conclusion said that the answer is true, although a program that was started detached right before the stop was missed in a trial. The conclusion, the note for users and the plain page now name that limit of up to 30 seconds.
- **Is the hard signal after three seconds too early for a long clean-up (Judgment Within Floors)?** A command that needs longer to tidy up is cut off. The person said stop and waits for the answer, and the way through the lifeline sends again after 10 seconds, so the time has to be short. In the trials every command still attached had ended within 2.6 seconds.
- **Are the limits for reading the list too short on a busy machine (Judgment Within Floors)?** If a read does not come back in 1.5 seconds, nothing is signalled and the answer says that it could not be checked. No session is kept alive by that.
- **Does the look every 200 milliseconds run on when it fails (No Unbounded Loops)?** No. The first read that fails ends it at once. Without a failure it ends after about four seconds.
- **Must the agent remember to start lasting work detached (No Manual Work)?** Work that should outlive a session had to be started that way before as well, because a Claude session takes its own commands with it. A stop of a person is meant to end what the session does.
- **Is the wait of the answer still open (No Deferrals)?** No. It took 1.6 to 2.6 seconds in trials with real sessions. The whole way through the lifeline was not measured; the review below says so and names the upper limit.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: the programs are found below the terminal of the session, not by the name of an engine. Claude Code already ends its own commands when its terminal closes. Codex does not.
