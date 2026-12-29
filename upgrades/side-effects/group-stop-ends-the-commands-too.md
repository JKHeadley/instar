- **Harm:** a stop closed the session, but not what the session had started. On 28 December 2026, on a test agent, the session was gone 1.3 seconds after the stop, and the counting command it had started was at 131. Half a minute later it was at 158. The person reads "Session terminated" and believes that a build, a copy or a deletion has halted, while it goes on.
- **Smallest change:** right before the session is ended, the server notes which programs stand below it, by number and start time. It ends those that are still there afterwards, politely first and hard after three seconds, and answers only then.
- **Left out on purpose:** every other end of a session stays as it is: a restart, a change of account, a hand-over and the clean-up of old sessions end no command. A stop that a model only suspects still interrupts and ends nothing by force. Closing a session on the dashboard stays as it is. In Slack and in the app a suspected stop gets no extra line, as it was.

# Side-Effects Review — Group: a stop also ends the commands the session had started

**Version / slug:** `group-stop-ends-the-commands-too`

**Change class:** correction — corrects: observed: on 28 December 2026 a command started by a Codex session ran on for half a minute and longer after the person had stopped the session and had read that it was terminated — surface: the stop of a person in Telegram, Slack and the app

## Summary of the change

A person stops a session on five ways: two in Telegram, one in Slack, one in the app, and Slack from the app. All five now say so to the one function that ends a session. It reads the list of programs, notes everything below the terminal of this session, ends the session as before and then works off the note. Number, start time and parent are read again right before each signal. The line in front of a message that may be a stop now also asks the agent to end the commands it had started.

## Composition

The single member is upgrades/side-effects/stop-ends-the-commands-too.md, with its plain record upgrades/side-effects/stop-ends-the-commands-too.eli16.md and its release fragment upgrades/next/stop-ends-the-commands-too.md.

## Decision-point inventory

One, by fixed rules: a program is ended only when it stood below this session at the stop and is still the same one. Any doubt means no signal.

## 1. Over-block

A program that the session started and that still hangs below it is ended, also when the agent meant it to run for longer. That is what the word stop says; whoever wants it to go on starts it detached.

## 2. Under-block

A program that cut itself loose before the watchdog had seen it, which can be up to 30 seconds after its start, goes on and is not named. A command that starts in the instant of the stop is named and not ended.

## 3. Level-of-abstraction fit

Simplest sound route: the one function that ends a session, asked by the ways a person can stop it.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: the programs are found below the terminal of the session, not by the name of an engine. Claude Code already ends its own commands when its terminal closes. Codex does not.

## 4. Signal and authority

A signal to a single program of the stopped session, and only after the stop of a person. It never signals by name, by pattern or to a group. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The watchdog may signal a stuck command at the same time; both check the program first, and a second signal to an ended one does nothing. A second stop finds no running session. A new session started within those seconds is not on the note.

## 6. External surfaces

The answer to a stop in Telegram and in Slack, and one line in the app conversation when something still runs.

## 7. Multi-machine posture

The machine that runs the session ends its commands. Nothing new is stored in common or sent between machines. In the app the machine that ended the session writes the line into the conversation.

## 8. Rollback cost

Revert the commit. A stop then ends the session alone, as before. No saved data has to be changed back.

## Conclusion

A stop reaches the commands that still hang below the session, and the answer names what the server has seen go on. What cut itself loose before the watchdog had seen it stays unnamed. One look at the list of programs before the session is ended (92 to 329 milliseconds in trials, 1.5 seconds at most for each of its two reads), and one every 200 milliseconds afterwards, for about four seconds at most. Without a stop nothing is read.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new stays open.

## Evidence pointers

tests/unit/stopped-commands.test.ts, tests/unit/emergency-stop-user-message.test.ts, tests/unit/app-conversation-service.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/e2e/slack-stop-one-conversation.test.ts, tests/e2e/telegram-maybe-stop.test.ts. One look at the list of programs before the session is ended (92 to 329 milliseconds in trials, 1.5 seconds at most for each of its two reads), and one every 200 milliseconds afterwards, for about four seconds at most. Without a stop nothing is read.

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

## Second-pass review

**Reviewer:** No Security Stalls, a session that wrote none of the code, the cases or this record, read it on 28 December 2026.

**Verdict:** PASS

1. The danger looked for was a signal to something that does not descend from this session. The reader found no way to one: the tree is read from the session's own pane before the session ends, and number, start and parent are checked again right before every signal.
2. The pane, tmux, our server and everything below them are refused. A list that cannot be read signals nothing. Nothing is kept over a restart.
3. Only a person's stop takes this way.
4. A program that cut itself loose goes on and is only named.
5. A session that did not write it also ran the shipped file against real Codex and Claude sessions on 28 December 2026. All commands still attached to the session ended within 2.6 seconds.
6. To measure, without holding the change: the answer to a stop that comes through the lifeline now waits for the commands, and the lifeline sends again after 10 seconds.

**Added by the author after this review:**

- The wait: in trials with real sessions the answer came after 1.6 to 2.6 seconds. In the test rows the slowest stop with real programs took 0.6 seconds. The whole way through the lifeline was not measured. By its own limits the wait is about seven seconds at most: two reads of the list at 1.5 seconds each and four seconds for the commands.
- Linux: the new test file also ran there on 28 December 2026, 11 of 11 cases green.
- After the first package one line changed. The limit for the output of the program list now stands at the call itself, as a test over the whole source asks; value and behaviour are the same. The rows from before this change count, because only the way the call is written differs. The reader read this difference: PASS.
