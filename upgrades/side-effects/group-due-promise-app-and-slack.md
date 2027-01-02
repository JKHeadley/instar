- **Harm:** an agent had promised something in the app. The step that starts a session a day before a promise is due only knew conversations in Telegram. So a promise made in the app or in Slack had nobody to work on it when its day came near, and no letter said so. This was seen on 1 January 2027.
- **Smallest change:** the same step now also knows conversations in the app and in Slack. It starts one session there in silence, with the same limits and the same checks as in Telegram. Where a conversation may not be started or named, the Chief of Staff's conversation gets one line with the number of the promise and its time, and nothing else.
- **Left out on purpose:** The start in Telegram, the limit of three starts in 24 hours, the reminder to a running session and every notice to a person keep their times and words. A promise without a day, and one that belongs to no conversation, are still not picked up. WhatsApp and iMessage are not covered.

# Side-Effects Review — Group: a promise from the app or Slack that is nearly due gets a session again

**Version / slug:** `group-due-promise-app-and-slack`

**Change class:** correction — corrects: observed: on 1 January 2027 an open promise with a day came from a conversation in the app, and the start for promises that are nearly due could not reach it because it only knew Telegram — surface: the reminder pass for promises that are nearly due

## Summary of the change

orderBridge.ts opens the one silent start to the app and Slack. server.ts gives it what it has to know about such a conversation and lets a Slack message wait for a running start. appInboundDispatch.ts starts an app session with an internal text only. CheckInReminderReconciler.ts and lateNoticeCore.ts find the conversation of a promise and write the line without a name. wakeForMessage.ts and ScopeVerifier.ts refuse a damaged record. ownershipFollowsLiveWork.ts asks for the right under the name that messages use. routes.ts marks a close by hand for the app and Slack too.

## Composition

The single member is upgrades/side-effects/due-promise-app-and-slack.md, with its plain record upgrades/side-effects/due-promise-app-and-slack.eli16.md and its release fragment upgrades/next/due-promise-app-and-slack.md.

## Decision-point inventory

Is the promise due within a day? Is its conversation proven, visible and the owner's? Does a session run? Did a person stop, close or pause it? Is a start allowed now? All of it is read from records. Whether the work is still wanted is judged by the session.

## 1. Over-block

A promise whose origin is not proven, or that a person other than the owner asked for, gets no session. It is named with its number and time in the internal letter, so somebody can look at it.

## 2. Under-block

A promise that needs more than a day of work is picked up too late by this alone, so an earlier day for its next step has to be named. Promises to other members of a team are not started by this; they get the line with number and time. A stop that arrives in the seconds while a session is starting is recorded, but it does not end that session; the repair for all silent starts is ordered as the next piece of work. A message from the person in the same Slack thread can wait up to thirty seconds while the silent start runs. The first pass after the installation can bring several lines at once, because it also looks at promises whose time passed up to seven days ago. WhatsApp and iMessage are not covered. An agent without a Chief of Staff's conversation gets the start but no letter.

## 3. Level-of-abstraction fit

Simplest sound route: The step sits in the pass that already reminds about these promises. The app and Slack are connected with the one start that Telegram uses, so there are not three ways with three sets of rules.

## Framework generality

The server starts the session in the program that the conversation uses anyway, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

The server uses the starts that the app and Slack already have. It gives no right to send a message to a person and lifts no stop. Only a later message of the person in the same conversation lifts one, and the text for the session says that nothing is to be written there because of it. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The code decides from facts: the time, where the promise was made, whether that is proven, a running session, a stop, a pause, the limits. Whether the promise is still wanted is a question of meaning, and it is left to the session that is started.

## 5. Interactions

It builds on the start for Telegram and keeps its marks and its limit, which all conversations share. Work orders use the same start, so an overdue order from the app or Slack can now start its conversation as well. The ordinary reminders and notices to a person leave these promises out, so nobody is written to twice. Without Telegram, only this internal step runs.

## 6. External surfaces

No page changes. The session gets the words of the promise, which was made in the same conversation. The letter to the Chief of Staff's conversation holds the number, the conversation, the time and the reason. For a conversation that is hidden, gone, not proven or somebody else's it holds only the number and the time.

## 7. Multi-machine posture

Only the computer that keeps the promise acts. For the app, this computer has to serve the conversation. For Slack, it has to be connected, and a conversation that was only copied from another computer is not started. The right to the conversation is asked for first under the name that its messages use. If another computer holds it, or nobody can say, nothing is started and the letter says so. The number of three starts counts on each computer by itself.

## 8. Rollback cost

Revert the commit, or set the reminders for promises back to practice, which also turns off the starts for promises. No record changes its form, so nothing has to be repaired.

## Conclusion

A promise with a day is treated the same, whether it was made in Telegram, in the app or in Slack. After the installation, the session that wrote these papers looks at the first promise from the app or Slack that comes due without a session: one start the day before, no message to the person, and no second start. If none comes due within a week, it says so. That look is recorded as a promise with a day.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each promise leads to at most one start for one day, and all of them together to at most three in 24 hours on each computer. The start is noted before it happens, in the record, so a restart of the server does not reset it. A session that was started and ended again is not started a second time for that day. Seven days after the time nothing more happens. New promises with new days can lead to new starts, but never to more than three a day, and every start belongs to a promise that somebody made.

## Evidence pointers

tests/unit/ScopeVerifier.test.ts, tests/unit/app-dispatch-engine.test.ts, tests/unit/check-in-reminder-reconciler.test.ts, tests/unit/orders-pass.test.ts, tests/unit/orders-wiring.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts, tests/e2e/ownership-follows-live-work-lifecycle.test.ts, tests/e2e/saved-stop-after-restart.test.ts, tests/e2e/slack-short-answer-keeps-its-question.test.ts, tests/unit/reaper-open-work-revival-agent-text.test.ts. After the installation, the session that wrote these papers looks at the first promise from the app or Slack that comes due without a session: one start the day before, no message to the person, and no second start. If none comes due within a week, it says so. That look is recorded as a promise with a day.

## Seen before

- **Searched:** the silent start for Telegram, the way the app and Slack start a session for a message, the records of stopped, hidden and paused conversations, and the records of who a promise was made to.
- **Found:** the app already had a start without a message, used when a conversation changes its engine. Slack had one for a session that is renewed. Neither was connected with promises or with work orders.
- **Used again:** both of these starts, the checks and limits of the step for Telegram, the one internal letter, and the marks on the promise.
- **Not a repeat:** twenty-one cases fail without the change and pass with it. The change before this one brought the start for Telegram and named the app and Slack as its next piece.

## Constitution check

One completed run on 1 January 2027 at 08:25 Pacific, 113 standards, ten possible points, all answered. None of them changes the code here. One led to an order for the next piece of work, and two led to clearer words in this record.

- **Does an exact stop lose its effect while a session is starting (Structure Decides Alone Only on an Exact Match)?** For some seconds, yes. The stop is recorded and prevents every further start, but the session that was just being started goes on. It writes nothing to the person by itself. The same has been true for every silent start in Telegram. The repair belongs to all of them at one place: look at the stop once more right after the start and end the session. It is ordered as the next piece of work.
- **Why at most three starts in 24 hours (Judgment Within Floors)?** Kept as it is in Telegram, for a harm that was seen: an older reminder for promises wanted to start sessions again and again for the same few promises. A fourth promise is not refused in silence. The letter names it a day ahead, and the Chief of Staff's conversation can start it.
- **Why only one start for a promise and a day (Judgment Within Floors)?** For the same reason. If that session ends without keeping the promise, a letter goes out when the time has passed.
- **Is one day ahead too short for a large promise (Judgment Within Floors)?** It can be. This step is the last net under a promise and not its plan. Whoever promises something large names an earlier day for the next step, and that day counts first. The record now says this.
- **Is a promise given up after seven days (Close the Loop)?** No. Only this step ends. The promise stays open and in the regular review of promises.
- **Does any later message lift a stop (A Directive Holds Until Superseded or Done)?** Yes, in the same conversation, and this is the rule that saved stops already follow. The person is talking with the agent there again, so the conversation is running anyway. The session that is started is told to check first whether the promise is still wanted.
- **Does the line about a hidden conversation tell too much (Least revelation)?** It holds the number of the promise and its time. It names no conversation, no person and no words. Whoever wants to know more must be allowed to open the record. Without this line the promise would pass its day and nobody would know.
- **Are promises to other members of a team refused (An Instar Agent Always Serves a Team)?** They are not started by this step yet, and they were not before. They are not passed over either: each one gets the line, so that somebody reads the case. No such promise was open when this was written. The record now says it openly as a limit.
- **What about WhatsApp and iMessage (Channel Parity)?** A gap that remains. Neither has a silent start that could be connected here. It is named in the order for the next piece of work.
- **What does an agent without a Chief of Staff's conversation get (The Agent Carries the Loop)?** The start, and no letter. The promise stays open and in the regular review of promises, as before.

## Second-pass review

**Reviewer:** echo-small-failures-big-delays, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS on the code. The lines of the program are the same on the change that this one stands on.

1. The reviewer read the second and the third version, and the places where a message and a silent start meet in Slack.
2. The second version was sent back. A silent start in Slack that took longer than thirty seconds could have taken the place of the session that a message had started in the meantime. Now the late session is ended if the other one serves the conversation, and three cases cover it.
3. The real check of a conversation, as the server uses it, now runs in the cases: hidden, somebody else's, not reachable, held by another computer, and one that may start.
4. If a start in the app or Slack fails, one line in the log gives the kind of error, without names and without words.
5. Two limits belong into the record, and they stand there: the first pass after the installation can bring several lines, and a stop in the seconds of a start does not end that session.
6. A second session, echo-nothing-falls-through, which wrote these papers and not the code, read the meaning. It asked that no promise leaves the list in silence: where no start is allowed and the conversation may not be named, one line with the number and the time goes out. This is in and has its own cases. It read the final source again for this record.
7. After this reading two older test files were adapted to the new lines, one line in the first and two checks in the second. The source is the same. The reader of the package is asked to look at both.
8. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.
