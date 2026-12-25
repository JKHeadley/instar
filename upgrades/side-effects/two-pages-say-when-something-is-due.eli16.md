# Two pages say when something is due

**Change class:** correction — corrects: observed: on 25 December 2026, some closed promises on the promises page still said "due in" or "waiting on", so finished work looked open; on 25 December 2026, several enabled jobs on one installation ran at a fixed minute that the schedule page left out, so "25 * * * *" read "Every hour" — surface: the list of closed promises on the promises page and its details and the list, the details and the hint beside the schedule field on the Schedule page

These two small changes share no file and are tested together.

On the Promises page, some finished promises still said that they were due or waiting, and their details said that a next step was coming. They now say how they ended: Done, Dropped or Expired. The details keep what was asked, what was promised, when it was due and what came out of it. Open promises look exactly as before.

The Schedule page said "Every hour" or "Every 6 hours" even when a job runs at a fixed minute, so you could not tell when in the hour to expect it. It now says "Every hour at :25" or "Every 6 hours at :15". Jobs that run exactly on the hour read as before. Only the words change; no job runs at another time.

To undo both, revert the change.

## A closed promise no longer looks due

The Promises page lists what the agent has promised, and a section called "Closed this week" shows what is finished. A promise carries dates: when it is due, and when the agent wants to look at it again. These dates stay in the record when the promise is closed, which is right, because they are its history.

The page, however, read those dates without asking whether the promise was still open. So a finished promise could say "due in 9 h". It is like a library that keeps sending reminders for a book you have already returned. Others said that they were waiting on somebody. In the details nearly every closed promise ended with the sentence "The next step is mine", although no step was left.

Now there is one rule. A closed promise says how it ended: Done, Dropped or Expired. It names no upcoming date, nobody it waits for and no next step. The details still show what was asked, what was promised, when it was due and what came out of it. A promise that my own review closed can still be reopened with one button.

Open promises are not touched. They show their dates and what they wait for exactly as before. Nothing in the stored record changes; only the words on the page do.

To undo the change, revert it.

## The Schedule page names the minute of an hourly job

Instar runs jobs on a schedule. The schedule is written in a short code, for example "25 * * * *", which means: at minute 25 of every hour. The Schedule page turns that code into words, so that nobody has to read it.

For most schedules the words are complete: "Daily at 6 pm" or "Monday at 9:30 am". For jobs that run every hour or every few hours the page left the minute out. "25 * * * *" became "Every hour", and "15 */6 * * *" became "Every 6 hours". That is like a bus timetable that says "every hour" but not when in the hour the bus comes. On 25 December 2026 this was so for several enabled jobs on one installation.

Now the words name the minute: "Every hour at :25" and "Every 6 hours at :15". A job that runs exactly on the hour still reads "Every hour", because there is nothing to add. The same words appear in the list, in the details of a job, and beside the field where a schedule is edited, so a person sees at once what the code they type means.

Only words change. No job runs at another time than before.

To undo the change, revert it.
