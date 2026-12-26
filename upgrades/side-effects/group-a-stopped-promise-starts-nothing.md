- **Harm:** When a session tells a person it will report back by a certain time and does not, a pass sends a line that the update is late and hands the promise back to the session, starting one if none runs. That pass did not ask whether the person had stopped the conversation in the meantime. So a stopped conversation could begin again when an old promise came due. Read on 26 December 2026 in the code, not seen in use.
- **Smallest change:** Before the pass takes up a promised update, it asks the saved record of stops with the rule that already exists for waking a conversation. If the person stopped after the promise was made and has not written there since, the promise waits: open, unchanged, nothing sent, nothing started. The sentence handed to the session also says not to resume what the person stopped.
- **Left out on purpose:** Promises made after the stop, promises in other conversations, ordinary reminders and notices for agreed deadlines work as before. App and Slack conversations keep their present behaviour. No setting, no new stored form, no timer and no extra message.

# Side-Effects Review — Group: a promise made before a stop does not start the conversation again

**Version / slug:** `group-a-stopped-promise-starts-nothing`

**Change class:** correction — corrects: observed: on 26 December 2026, in the code, the pass that reminds of an overdue promised update asked no record of stops, so a promise made before a stop could start the stopped conversation again when it came due. — surface: the reminder of a promised update in a Telegram conversation.

## Summary of the change

CheckInReminderReconciler gets promiseStopHolds(topicId, createdAt) and asks it for promised updates when it chooses, before it sends and before it hands back. server.ts answers with savedStopHolds from the saved stops and the last message of the person, and passes it through AgentServer to the route. The handback text names a stop by the person.

## Composition

The single member is upgrades/side-effects/a-stopped-promise-starts-nothing.md, with its plain record upgrades/side-effects/a-stopped-promise-starts-nothing.eli16.md and its release fragment upgrades/next/a-stopped-promise-starts-nothing.md.

## Decision-point inventory

The time the promise was made is compared, not the time it is due; otherwise every due date after a stop would pass. The saved record is asked and not the memory of the running server, because that memory would hold the promise back even after the person had written again.

## 1. Over-block

A promise stays open for as long as the person does not write in the stopped conversation. Its date can then lie in the past on the page that lists open promises. The report of the pass does not count held promises separately.

## 2. Under-block

App and Slack conversations are not covered, because the record of messages used here cannot see when the person writes there again. A stop that arrives after the late line has begun to go out cannot call that line back.

## 3. Level-of-abstraction fit

Simplest sound route: The question stands in the one pass that takes up late promises, and uses the record the stop already writes and the rule the waking of a conversation already follows.

## Framework generality

Whoever stops a conversation has also stopped what it promised, until they write there again.

## 4. Signal and authority

It lets the pass do less: after a stop it holds an older promise instead of taking it up. It gives no part of the program a new power. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It builds on the change that lets a stop count after a restart, which is already in the base. Two waiting changes for stops work at neighbouring lines in server.ts; they are landed one after the other.

## 6. External surfaces

Nothing on a page changes. A stopped conversation stays quiet when an old promise comes due. The promise is still listed as open, with its date.

## 7. Multi-machine posture

Each computer asks its own record of stops for the promises it looks after itself. A stop given on another computer is not known here; that is as before.

## 8. Rollback cost

Revert the commit. No stored form changed; promises that were held are taken up at the next pass.

## Conclusion

In the tests a promise made before a stop starts nothing and stays open until the person writes again, and every other promise is taken up as before. No live case is counted: the fault was read in the code. After the installation it is tried once on a separate test agent with an invented promise and a stop.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no timer is added. The existing pass asks again each time.

## Evidence pointers

tests/unit/promised-update-capture.test.ts, tests/integration/promised-update-routes.test.ts, tests/e2e/saved-stop-after-restart.test.ts. No live case is counted: the fault was read in the code. After the installation it is tried once on a separate test agent with an invented promise and a stop.

## Seen before

- **Searched:** every way in which a stopped conversation can start again, and here every step of the pass for late promises.
- **Found:** the pass asks nothing about stops. The record of stops is saved, and one rule already says when a stop is lifted by a new message.
- **Changed:** the pass uses that rule at three points: when it chooses, right before it sends, and before it hands the promise back.

## Constitution check

One completed run, 113 standards, three possible points, answered here; the code stays.

- **Several computers:** each computer asks its own record of stops, for the promises it looks after itself, as before this change. A shared record of stops would be a change of its own, and the paper names the limit.
- **App and Slack:** promised updates are captured from Telegram conversations only, so today the pass has no such promise from the app or from Slack to hold. The paper names the limit for the day that changes: the record of messages used here cannot see when a person writes there again, and holding without a way to lift it would lose the promise.
- **Any later message lifts the hold:** what the message means is judged by the session, not by this check. The check only lets the promise through again, as the waking of a conversation already does; the session then sees the person's message together with the promise and is told not to resume what the person stopped, but to say so briefly.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code. Jev read the meaning independently.

**Verdict:** PASS on the code, on 26 December 2026, by reading the change, the rule it uses and both ways through which the check reaches the pass. The proof is the run named in this record, not this reading.

1. The same rule decides as for waking a conversation. No second rule was written.
2. The question is asked three times: when the pass chooses, right before it sends, and before the promise is handed back. A stop during the sending starts no session, and the line is not repeated.
3. A record that cannot be read holds the promise. For a reminder that is the right side; it is reported once.
4. Conversations of the app and of Slack keep their present behaviour.
5. After this reading one phrase was added to the sentence handed to the session, on the word of the second reader: do not resume what the person stopped.
6. Limit named: a held promise is not counted separately in the report of the pass.
