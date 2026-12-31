- **Harm:** The machine that receives the messages looked for a session only on itself. After a stop for a conversation on another machine, the work there went on. The person read that no session is active, or that the result could not be verified.
- **Smallest change:** One signed command to the machine that runs the conversation. That machine checks sender, person, chat, conversation, age of the message and start of the session, ends the session as a local stop does, and answers. The first machine writes what the answer says.
- **Left out on purpose:** Pause stays as it is. In Slack, a stop still works only on the machine that receives it. If the session runs on another machine, the person reads that no session is active, and the work goes on. Nobody has reported this yet. A stop in the signed app already goes to the machine that owns the conversation. No message text travels. No new switch. Known and left as it is: a second stop within 15 minutes for a conversation on the same machine still loses its answer to the filter for repeated messages; the stop itself is carried out. This is older than the change.

# Side-Effects Review — Group: a stop reaches a conversation that runs on another machine

**Version / slug:** `group-stop-reaches-another-machine`

**Change class:** correction — corrects: observed: read in the code on 28 December 2026 and shown on 29 December 2026 in a trial with two servers: after a stop for a conversation that runs on another machine the session there goes on; not reported from use — surface: the stop of a person in Telegram, on an agent with several machines

## Summary of the change

ConversationStopElsewhere sends one signed command, conversation-stop, from the machine that receives the messages to the machine that runs the conversation, and follows it until there is a result. The other machine checks it, keeps a claim on disk and ends the session as a local stop does. The wiring connects both sides to the server; the stop store keeps the claim that a restart needs.

## Composition

The single member is upgrades/side-effects/stop-reaches-another-machine.md, with its plain record upgrades/side-effects/stop-reaches-another-machine.eli16.md and its release fragment upgrades/next/stop-reaches-another-machine.md.

## Decision-point inventory

Who may stop? The other machine checks that the command comes from the machine that receives the messages, that the person is the verified owner, and that chat and conversation are its own. What is ended? Only the session of this conversation, and only one that started before the message. When? Within two minutes of the message; afterwards only the result is asked for. What does the person read? Never that something stopped without the word of the other machine.

## 1. Over-block

A stop that arrives on the other machine more than two minutes after the message ends nothing; the person is told to send it again.

## 2. Under-block

Where the server fetches the messages itself, a stop in the moments after its start is answered as before. A stop in Slack still works only on the machine that receives it.

## 3. Level-of-abstraction fit

Simplest sound route: Beside the local stop, with the same claim and the same ending; the way between the machines is the signed command that is already there.

## Framework generality

The same for claude-code, codex-cli, gemini-cli or another framework: the session is ended by its terminal.

## 4. Signal and authority

Fixed checks on both machines, and the claim on disk before anything is ended. The command is of the class that a machine below the minimum version may not send. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The local stop is unchanged. The lifeline hands a stop on as before and has its answer at once. A message that may mean a stop first presses Escape on the other machine and is then delivered. The filter for repeated messages and the rule for quiet notices know the answer to such a stop.

## 6. External surfaces

The answer to a stop in Telegram, and at most one later message with the result. Quiet mode allows the reply, but the topic limit can still cause it to be recorded without delivery. Other notices stay quiet. The filter for repeated messages holds the same words back for 15 minutes; the answer to a stop on another machine counts once for each stop message, everything else is compared as before. An answer that was only recorded and not delivered does not count as told.

## 7. Multi-machine posture

This is the change: one machine receives, one machine ends, both keep the same key, and only the first one writes to the person.

## 8. Rollback cost

Revert the commit. Saved claims stay readable; a stop that still waits for an answer is then reported as not verified when its message is delivered again.

## Conclusion

The server tries to stop the work on the other updated machine and reports the outcome when delivery is possible. To be looked at after the installation, reading only: whether every stop for a conversation on another machine has a recorded result, and how many of them the other machine confirmed.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The tries end after two minutes, about twelve of them. Afterwards only the result is asked for, with a wait that doubles up to ten minutes, for about six hours.

## Evidence pointers

tests/unit/emergency-stop-user-message.test.ts, tests/unit/telegram-origin/content-dedup.test.ts, tests/integration/telegram-forward-sentinel-intercept.test.ts, tests/e2e/telegram-maybe-stop.test.ts. To be looked at after the installation, reading only: whether every stop for a conversation on another machine has a recorded result, and how many of them the other machine confirmed.

## Seen before

- **Searched:** the code for commands between machines that end a session, the steps the Chief of Staff uses to end paused work, and the design paper on stops.
- **Found:** closing a session from the dashboard and the actions of the Chief of Staff reach other machines, but neither carries the proof of a person's message, and neither ends the commands of the session.
- **Reused:** the claim of a stop with its key, the two-minute rule, the rule about newer sessions, the ending of commands, and the signed commands between machines.
- **Honest limit:** the command, its checks and both ways a message comes in run in tests with two sets of saved files. The functions that connect the server run in tests with two real message adapters. On 29 December 2026 a trial ran on two real servers, before and after the change, both on one computer with throwaway sessions. A stand-in for Telegram caught the replies, so nothing went through Telegram itself. Before: the work on the second server went on after the stop, and the reply said that the result could not be verified (not "No active session to stop.", which was read in the code). After: it ended, the reply caught by the stand-in was "Session terminated.", and the same message delivered again did nothing. With the second server away the stand-in caught the reply that the stop is not confirmed; when that server came back within the two minutes, the work ended and the stand-in caught the message that says so. For the trial alone, two lines let the servers use addresses on the same computer, which the product refuses. The trial did not show two separate computers, nor an older version on the second one. After it, one line changed how the answer gets its stamp; the stamp itself is the same.

## Constitution check

One completed run on 28 December 2026 at 18:04 Pacific, 113 standards, six possible points. Two made the record more exact, four are answered.

- **Is two minutes too strict when the same session still runs (Judgment Within Floors)?** A stop ends work and cannot be taken back, and after a gap the person may have asked for something new in the same session. They are told that nothing was stopped and can send it again.
- **Is a try every ten seconds an unbounded loop (No Unbounded Loops)?** No. It ends after two minutes, about twelve tries. Afterwards only the result is asked for, with a wait that doubles up to ten minutes.
- **Is six hours too short for the result (Judgment Within Floors)?** A result from the day before helps nobody, and the question must end some time. This does not depend on the person having read the notice: if that one notice did not get through and no result comes within about six hours, they hear nothing about this stop. The failed notice stands in the server log.
- **Does any new message take the stop back (Intelligence Infers)?** It does not judge the message. It only prevents that a late try ends what the person has just asked for. The result is still asked for.
- **Is "No active session to stop." untrue right after a start (Verify the State, Not Its Symbol)?** Only where the server fetches the messages itself, and only in those moments. The record now says so.
- **Do Slack and the app do the same (Channel Parity)?** The app does already. Slack does not. The record now says so. The work on stops has looked at it and takes it up with the first real case.

## Second-pass review

**Reviewer:** Identity and Security Levels, a session that did not write the change, read the code, the tests, the trial logs and the papers on 28 and 29 December 2026.

**Verdict:** PASS on the code, and PASS on the package, on 29 December 2026 for head 4335e3c28ec3f5f1ec6e89ffa3258ca69d3cfe09.

1. First reading: four points in the command and its checks. All were repaired. Checked.
2. The first trial with two servers showed that the answer to a second stop was held back as a repeat. The repair let through more than it should: a fixed notice to an anonymous administrator would have counted once per message too. Now only the answer to a stop on another machine does. Checked for four combinations of category and source, at reserving, completing and releasing.
3. A notice that was only recorded counted as told. It no longer does. Checked with quiet, missing and valid receipts.
4. The paper said that a failed notice is tried again. It is sent once; the stop goes on being tried. Corrected.
5. After that a code rule asked that the stamp of the answer comes whole from the stamper of its module. The stamper takes the number of the message now, and only for the category of this answer. Checked across 41 registered producers: calls without a number are unchanged, and no other category keeps one.

The reader did not run the test suites or the trial.
