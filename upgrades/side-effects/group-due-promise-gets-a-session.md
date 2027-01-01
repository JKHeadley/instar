- **Harm:** an agent had promised something for a certain day. When the day came near, the reminder looked for a running session in that conversation. There was none, so it did nothing, and the day could pass in silence. This was seen on 31 December 2026.
- **Smallest change:** a day before the promised time, the existing reminder pass starts one session in that conversation, without a message to the person, and gives it the promise. At most three such starts happen in 24 hours. Where a start is not allowed or does not work, and where the time passes and nobody is there, the Chief of Staff's conversation gets one internal letter.
- **Left out on purpose:** The reminder to a running session and the notice to the person about a late promise keep their times and words. Work orders are left out. Only conversations in Telegram are covered, because the existing start that is used here knows only those. A promise without a day is never picked up by this.

# Side-Effects Review — Group: a promise that is nearly due gets a session again

**Version / slug:** `group-due-promise-gets-a-session`

**Change class:** correction — corrects: observed: on 31 December 2026 open promises with a day stood in conversations where no session was running, and the reminder for due promises reached none of them because it only goes to a running session — surface: the reminder pass for promises that are nearly due

## Summary of the change

CheckInReminderReconciler.ts gets one step that goes through the promises that are nearly due. lateNoticeCore.ts reads the due time and writes the text for the session. CommitmentTracker.ts keeps the starts, the letters and a close by hand with the promise. routes.ts connects the step with the existing start, the list of sessions and the letters.

## Composition

The single member is upgrades/side-effects/due-promise-gets-a-session.md, with its plain record upgrades/side-effects/due-promise-gets-a-session.eli16.md and its release fragment upgrades/next/due-promise-gets-a-session.md.

## Decision-point inventory

Is the promise due within a day? Does a session run? Did a person stop, close or pause the conversation? Is a start allowed now? All of it is read from records. Whether the work is still wanted is judged by the session.

## 1. Over-block

The limit of three starts can hold back a fourth promise on a busy day. It goes into the one letter at once, a day ahead, so the Chief of Staff's conversation can decide to start it.

## 2. Under-block

A promise that needs more than a day of work is picked up too late by this alone; its day has to be set with that in mind. Conversations in the app and in Slack are not covered, because the start that is used here knows only Telegram; connecting the other two is the next piece of this work and has been ordered. When their session ends, their promises are handed on by the change before this one. An agent without a Chief of Staff's conversation gets the start but no letter. If the server stops hard just after it has noted a start, that start can be lost; when the time passes, the letter still comes.

## 3. Level-of-abstraction fit

Simplest sound route: The step sits in the pass that already reminds about these promises, and it uses the start that work orders already use. So there is one place that looks at the day of a promise, and one way to start a session.

## Framework generality

The server starts the session in the program that the conversation uses anyway, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

The server uses the right to start a session that it already has for work orders, with the same checks. It gives no right to send a message to a person and lifts no stop, and the text for the session says so. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The code decides from facts: the time, a running session, a stop, a pause, the limits. Whether the promise is still wanted is a question of meaning, and it is left to the session that is started.

## 5. Interactions

It builds on the change that hands promises on when a session ends, and both keep their own marks. A session that runs gets its ordinary reminder as before. A stop that was saved earlier holds here too. The check for limits was moved so that orders and promises share it, and its lines are the same.

## 6. External surfaces

No page changes. The session gets the words of the promise, which was made in the same conversation. The letter to the Chief of Staff's conversation holds only the number, the conversation, the time and the reason, and never the words.

## 7. Multi-machine posture

Only the computer that keeps the promise acts. It first reads the sessions of all computers. If the computer that serves the conversation does not answer, or if nobody knows which one serves it and any computer is silent, no session is started. In the last look before the time, a letter says that the conversation could not be found. The start itself also asks for the right to the conversation first. If another computer holds it, nothing is started and the letter says that it did not work. The number of three starts counts on each computer by itself.

## 8. Rollback cost

Revert the commit, or set the reminders for promises back to practice, which also turns this off. The three new fields in the records are then ignored and need no repair.

## Conclusion

A promise with a day now finds a session in time, or the Chief of Staff's conversation learns why not. After the installation, within two days, the session that wrote these papers looks at the first promise that comes due in a conversation without a session: one start the day before, no message to the person, and no second start. That look is recorded as a promise with a day.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each promise leads to at most one start for one day, and all of them together to at most three in 24 hours on each computer. The start is noted before it happens, in the record, so a restart of the server does not reset it. A session that was started and ended again is not started a second time for that day. Seven days after the time nothing more happens. New promises with new days can lead to new starts, but never to more than three a day, and every start belongs to a promise that somebody made.

## Evidence pointers

tests/unit/check-in-reminder-reconciler.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts. After the installation, within two days, the session that wrote these papers looks at the first promise that comes due in a conversation without a session: one start the day before, no message to the person, and no second start. That look is recorded as a promise with a day.

## Seen before

- **Searched:** the reminders for due and late promises, the way a session is started for a work order, the records of stopped and paused conversations, the limits on sessions, and the list of sessions on all computers.
- **Found:** the notice for a late promise already starts a conversation again, but only after the time has passed and only for one kind of date. Using it a day early would have told the session that the person had been informed, which would be false.
- **Used again:** the pass that runs every few minutes, the silent start that work orders use, its checks for pauses and limits, and the record of the promise for every mark.
- **Not a repeat:** eighteen cases fail without the change and pass with it. The change before this one hands promises on when a session ends. This one catches what is still open when the day comes near.

## Constitution check

One completed run on 31 December 2026 at 21:48 Pacific, 113 standards, nine possible points, all answered. None of them asks for another change of the code here. Three led to clearer words in this record, and one led to an order for the next piece of work.

- **Is one day ahead too short for a large promise (Judgment Within Floors)?** It can be. The day is the last net under a promise and not its plan. Whoever promises something large names an earlier day for the next step, and that day counts first. The record now says this.
- **Why at most three starts in 24 hours (Judgment Within Floors)?** Kept, for a harm that was seen: in practice mode an older reminder for promises wanted to start sessions again and again for the same few promises, many times more starts than promises. The fourth promise is not refused in silence. The letter names it at once, a day ahead, and the Chief of Staff's conversation judges whether to start it.
- **Why only one start for a promise and a day (Judgment Within Floors)?** For the same reason. If the session ends again without keeping the promise, the change before this one hands the promise on after a day, and when the time passes a letter goes out. So a failed attempt is seen, only not tried again by itself.
- **Does the follow-up end after seven days (Close the Loop)?** Only this step ends. The promise stays open and in the regular review of promises, and the letter about it has gone out before.
- **What about the app and Slack (Channel Parity)?** A true gap. The start that is used here knows only Telegram. Connecting the app and Slack is ordered as the next piece of work, and until then the handing on at the end of a session covers those conversations.
- **Can a session start on the wrong computer (Ownership-Gated Side Effects)?** No. This was checked in the code: the start asks for the right to the conversation directly before it begins, and it refuses if another computer holds it. The record now says so.
- **Does the letter tell the Chief of Staff's conversation too much (An Instar Agent Always Serves a Team)?** It holds the number, the conversation's number, the time and the reason, and no words and no name. Whoever wants to know more must be allowed to open the record.
- **Can a start that was noted but never happened be lost?** Yes, if the server stops hard in that moment. When the time passes, the promise is looked at again and the letter goes. An agent without a Chief of Staff's conversation has what it had before, and the start.
- **Is a daily limit a proof that it settles (No Unbounded Self-Action)?** Not by itself, and the declaration now says it better: the starts are bound to promises that somebody made, one for each promise and day.

## Second-pass review

**Reviewer:** echo-small-failures-big-delays, a session that did not write the change, on 31 December 2026.

**Verdict:** PASS on the code, also as it stands on the change that hands promises on when a session ends.

1. The reviewer read every version and the places where the two changes meet.
2. Earlier versions were sent back. In one, a close by hand was never lifted again, also not when the person wrote once more, and it held back the notice about a late promise too. Now the mark carries its time, counts only for this step, and ends when the person writes or a new session starts.
3. An agent without a Chief of Staff's conversation gets no letter, no error and no needless question to other computers.
4. Three limits belong into the record, and they stand there: a close on another computer than the one that keeps the promise is not known there; after the letter about a promise and its day no second one follows; and a promise that was handed on and is still open starts its old conversation as well.
5. A second session, echo-nothing-falls-through, which wrote these papers and not the code, read the meaning. It asked that a start does not count as a kept promise: when the time has passed, the promise is still open and no session runs, the letter goes. This is in and has its own case. It read the final source again for this record.
6. The reviewers ran no tests. The test runs, the type check and the code rules are listed apart.
