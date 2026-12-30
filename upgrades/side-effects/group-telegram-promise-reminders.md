- **Harm:** A Telegram reminder could quote an earlier promise and start the timer again, even after the answer arrived.
- **Smallest change:** Telegram reminders no longer restart their own timer. A clear answer from the session ends the reminder.
- **Left out on purpose:** A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise.

# Side-Effects Review — Group: stop repeated reminders after an answer

**Version / slug:** `group-telegram-promise-reminders`

**Change class:** correction — corrects: observed: A Telegram reminder could quote an earlier promise and start the timer again, even after the answer arrived. — surface: Telegram uses the same rule for messages sent directly and through another computer.

## Summary of the change

Telegram reminders no longer restart their own timer. A clear answer from the session ends the reminder.

## Composition

The single member is upgrades/side-effects/telegram-promise-reminders.md, with its plain record upgrades/side-effects/telegram-promise-reminders.eli16.md and its release fragment upgrades/next/telegram-promise-reminders.md.

## Decision-point inventory

- Telegram reminders no longer restart their own timer. A clear answer from the session ends the reminder.
- A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise.

## 1. Over-block

After checking for a new promise or an acknowledgment, the app treats a reply longer than 200 characters as an answer. Most unclear short replies keep the timer, but a progress report that reads like a result can clear it early.

## 2. Under-block

A short completed answer that looks like an update can leave a reminder pending.

## 3. Level-of-abstraction fit

Simplest sound route: Checking the origin where the message is sent keeps both trackers consistent without adding a second timer.

## Framework generality

Only a session reply can start or clear the timer. Both trackers ignore automated notices and leave the timer running for acknowledgments.

## 4. Signal and authority

A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A short completed answer that looks like an update can leave a reminder pending.

## 6. External surfaces

Telegram uses the same rule for messages sent directly and through another computer.

## 7. Multi-machine posture

Only a session reply can start or clear the timer. Both trackers ignore automated notices and leave the timer running for acknowledgments.

## 8. Rollback cost

Revert the change and restart the agent to restore the previous reminder rules.

## Conclusion

A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise. The tests cover start notices, reminders quoting a promise, progress reports, answers and cancellations. After installation, check for repeated reminders after answered questions.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise.

## Evidence pointers

tests/unit/promise-tracking.test.ts. The tests cover start notices, reminders quoting a promise, progress reports, answers and cancellations. After installation, check for repeated reminders after answered questions.

## Seen before

A Telegram reminder could quote an earlier promise and start the timer again, even after the answer arrived.

## Constitution check

On 29 December 2026 at 14:33 Pacific, one completed run checked 113 standards and raised two questions.

Rule 10. Length alone cannot tell whether someone has answered a question. A long progress report can still end a reminder too early. A short answer can leave one open. The change excludes automated notices and acknowledgments before testing a reply. It affects the reminder only. The agent continues its work.

Rule 57. The existing threshold is more than 200 characters. No measurement justifies this exact number. The change narrows where the rule applies and leaves the number unchanged. A finished answer may contain words such as “still” or “soon”, so treating those words as progress in every long answer could bring back reminders after a result.

## Second-pass review

**Reviewer:** Claude Builder One

**Verdict:** PASS on the code

The code review covered both trackers and the distinction between interim replies and finished answers. Project Alignment confirmed the change. The edited test file passed all 75 cases on GitHub Linux in hrow:owntimer6LG (b279).
