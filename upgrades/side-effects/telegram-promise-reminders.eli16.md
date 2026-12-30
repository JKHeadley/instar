# Stop repeated reminders after an answer

A Telegram reminder could quote an earlier promise and start the timer again, even after the answer arrived. Telegram reminders no longer restart their own timer. A clear answer from the session ends the reminder. A progress update such as “Almost done, two more minutes” keeps the promise open. The session can still make a new promise.

Suppose the session promises to check a result in ten minutes. If it says it is still checking, the original promise stays open. When the result arrives, a short answer such as “Yes, the door is still open.” can finish the wait. A reminder that quotes the first message cannot start a fresh ten minutes on its own.

After checking for a new promise or an acknowledgment, the app treats a reply longer than 200 characters as an answer. Most unclear short replies keep the timer, but a progress report that reads like a result can clear it early. A short completed answer that looks like an update can leave a reminder pending.

To undo the change, revert it.
