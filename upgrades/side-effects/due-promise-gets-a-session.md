# A promise that is nearly due gets a session again: side effects

**Change class:** correction — corrects: observed: on 31 December 2026 open promises with a day stood in conversations where no session was running, and the reminder for due promises reached none of them because it only goes to a running session — surface: the reminder pass for promises that are nearly due

Tier 1. Runtime file: src/monitoring/CheckInReminderReconciler.ts, src/monitoring/CommitmentTracker.ts, src/monitoring/lateNoticeCore.ts, src/server/routes.ts. Test file: tests/unit/check-in-reminder-reconciler.test.ts, tests/integration/overdue-promise-follow-through-routes.test.ts, tests/e2e/overdue-promise-follow-through-alive.test.ts.

- **Harm removed.** An agent had promised something for a certain day. When the day came near, the reminder looked for a running session in that conversation. There was none, so it did nothing, and the day could pass in silence. This was seen on 31 December 2026.
- **Smallest change.** A day before the promised time, the existing reminder pass starts one session in that conversation, without a message to the person, and gives it the promise. At most three such starts happen in 24 hours. Where a start is not allowed or does not work, and where the time passes and nobody is there, the Chief of Staff's conversation gets one internal letter.
- **Left out on purpose.** The reminder to a running session and the notice to the person about a late promise keep their times and words. Work orders are left out. Only conversations in Telegram are covered, because the existing start that is used here knows only those. A promise without a day is never picked up by this.
- **Over-block and under-block.** Over: a session can be started for a promise that is no longer wanted. It is told to check that first and to do nothing if so. A promise that was already handed on and is still open a day before its time also starts the conversation it came from; the two can lead to two internal letters, and neither of them writes to the person. Under: when a conversation is closed by hand on another computer than the one that keeps the promise, that computer is not told, and it may start a session there. After one letter about a promise and its day no second one follows, even if something else fails later.
- **Failure.** Every doubt means no start: an unreadable list of sessions, a silent computer that matters, a pause, a full session limit or a used up allowance. The promise is looked at again in the next pass. A start is noted before it happens, so a failure cannot lead to a row of starts. A letter that is refused stays noted and is tried again in the next pass, as long as the promise is open and its day is not more than seven days past.
- **Does the server wait?** No request of a person waits for it. Closing a conversation answers first and then sets its marks.
- **Layer and authority.** The server uses the right to start a session that it already has for work orders, with the same checks. It gives no right to send a message to a person and lifts no stop, and the text for the session says so. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Only the computer that keeps the promise acts. It first reads the sessions of all computers. If the computer that serves the conversation does not answer, or if nobody knows which one serves it and any computer is silent, no session is started. In the last look before the time, a letter says that the conversation could not be found. The start itself also asks for the right to the conversation first. If another computer holds it, nothing is started and the letter says that it did not work. The number of three starts counts on each computer by itself.
- **External surfaces.** No page changes. The session gets the words of the promise, which was made in the same conversation. The letter to the Chief of Staff's conversation holds only the number, the conversation, the time and the reason, and never the words.
- **Rollback.** Revert the commit, or set the reminders for promises back to practice, which also turns this off. The three new fields in the records are then ignored and need no repair.
- LIVE: on with the installation where the reminders for promises are set to act. Where they only practise, as they do in a new installation, this part does nothing either. Seen in the settings of the agent that reported the fault: they act there.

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

## Framework generality

The server starts the session in the program that the conversation uses anyway, so it is the same for claude-code, codex-cli, gemini-cli and pi-cli.
