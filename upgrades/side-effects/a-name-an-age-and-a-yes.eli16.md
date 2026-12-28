# A failed tap has a name, a wait has an age, and only agreed reports are read

**Change class:** correction — corrects: observed: the duplicate check hid a second failed tap, an opened project left out a recorded delay, and the sorting of reports gave a model words without asking the senders — surface: Telegram answer buttons, the Work page and the sorting of feedback reports

These three small changes share no file and are tested together.

When a tapped answer does not arrive, a message says so. After a second failed try the same message came again, and the check for repeated messages could hide it, so the person thought the retry had worked. The message now quotes the button and gives the time of the tap.

An opened project on the Work page showed the next milestone and the latest update, but not that it had been waiting for days. Now it says how long the oldest wait has lasted, and why if a reason is recorded. If the wait cannot be read, the page says so.

A program sorts problem reports with the help of an AI model. It took the words of every report, and nobody had asked the senders. Now it takes words only from the store of texts whose senders agreed. If somebody takes the permission back, the next run leaves that text out. It reads at most 50 reports a day.

To undo all three, revert the change.

## Identify which tapped answer failed

Suppose you tap a button to answer a question. The pop-up says your answer is on its way. A few seconds later a message says delivery failed. You try again. If the second attempt also fails, the two messages used to look identical. The check that keeps repeated messages out of your conversation could hide the second one. You had no way to tell whether the retry worked.

The message now quotes the button and gives the time you tapped it, down to the second. You can match the notice to the attempt even when several questions are open. When the buttons are still in the recent record of the question, the message offers another tap or a written reply. Otherwise it asks you to write your answer.

The time is the time of your tap, even if delivery takes several minutes. It uses the agent’s time zone when available. If that setting is missing or invalid, it uses the time on the computer running the agent.
Two failed taps with the same button label in the same conversation and the same second can still produce one notice.
If delivery fails after the five-minute uncertainty message, there is no second notice for that tap.
The local conversation history shows the escaped forms of &, < and > in these notices. Telegram displays the original characters.

To undo the change, revert it.

## See how long a project has been waiting

Imagine you open a project after a weekend away. You see the next milestone and the latest update. Neither tells you how long the project has been waiting. When the project already has a recorded delay, the Work page now shows its age as you open the project.

For a short wait you see hours and minutes. After a full day you see days and whole hours. If more than one wait is open, the page identifies the oldest. When there is a recorded explanation, such as waiting for background work to finish, the page includes it. When the cause is unknown, you see just the age.

If the check fails, the page says it could not check the wait. If you paused the project, your pause message stays in place. The age is a snapshot. Close and reopen the project to refresh it. The change adds no reminder and does not start any work.

To undo the change, revert it.

## The sorting of reports reads only what their senders agreed to

When people report a problem, a program sorts the reports with the help of an AI model. It read every report that had arrived, and nobody had asked the senders whether an AI may read their words.

There is a separate store for texts whose senders agreed. A sender sees the exact text first and then decides. The sorting now takes its words from that store and from nowhere else. A report without permission is not read, and it does not appear as a similar case beside another one either. If somebody takes the permission back, the next run leaves that text out.

Two smaller leaks are closed as well. The number of a group was made from the heading of its first report, so the model saw a few words of it. It now sees a neutral name. And the sorting kept a copy of what the model had read. It keeps none any more.

The sorting reads at most 50 reports a day. A second look at the same report does not count towards that number.

For example, think of a doctor who shares a patient's letter with a colleague only after the patient has signed. Without the signature the letter stays in the folder, and the colleague does not hear what the envelope says either.

To undo the change, revert it.
