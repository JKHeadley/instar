# Every project says where it stands (ELI16)

The Work door lists every project the Chief of Staff tracks, with a short state next to each one: "Moving", "Waiting on you", "Done", and so on. About a third of the projects said "Not known yet", and the owner could not tell whether those were stuck, finished or fine.

Those projects were not really unknown. The tracker checked each of them every day and read their conversation and run records without trouble. What it could not do was tick off their done lists, because the items are written in plain words that no automatic check can test. So its judge never reached a verdict, and the page showed that gap as "Not known yet".

Now the page settles those projects from what the checks did read:

- **Moving**: something happened within the last day.
- **Quiet since …**: nothing new has happened since that time, for more than a day, and it is under two days (or two check rounds for a slower project).
- **Stalled since …**: nothing has happened for longer than that while the done list still has open items and the project's own session has not worked within the last day.
- **Couldn't check: …** with the reason: only when the checks really could not read the project. That covers no check yet, the newest check could not read anything, or no check has landed for that long.

The time is that of the last message in the project's own conversation, or, where that is not known (another machine may be serving the conversation), the last moment anything was seen happening (run changes or real progress). A project whose own session worked within the last day also reads "Moving", even when nobody wrote in the conversation or the last recorded evidence is older than that; a letter that only arrived is no work, and a work time in the future does not clear a stall. Moving says that work is happening, not that something is finished. A stall that a check itself judged stays Stalled. It is in the owner's time zone: a time today, "yesterday", or a date.

**"Moving" needs evidence too (since 26 December 2026).** A project was called "Moving" for weeks without a word in its conversation. There were two reasons. A project linked to a repository, but to no branch of its own, was given everybody's merges there as its own progress; now only merges from a branch linked to the project count, or a pull request its done list names. And when a check found nothing new, it repeated the last verdict; now the page then goes by when something last happened: "Moving" for a day, then "Quiet since …", and later "Stalled since …". Projects that wait for a reason, or that agents are measuring, keep their own words.

When automatic restarts stop because a project hit the no-progress limit or the weekly restart limit, paused and finished states still come first, and any open decision for the owner reads "Waiting on you". Otherwise, if verified work happened within the last day and the latest check could be read, the row leads with "Last work · yesterday" or today's local time and sorts with working projects while keeping the restart explanation behind the tap. Recent work is what the records show, at most a day old; after one day without work, the sentence about the restart limit is the headline again.

This only changes the words and the state name on the page. The Chief of Staff's own checks, verdicts, restarts and messages are unchanged. Older phone apps that do not know the new "quiet" state still show the words, because the server always sends them.
