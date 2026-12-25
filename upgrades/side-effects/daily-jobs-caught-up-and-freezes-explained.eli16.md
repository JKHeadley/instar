# Daily jobs are caught up, and freezes are explained

**Change class:** correction — corrects: observed: three reports of 22 and 23 December describe daily jobs that lost their run to a server restart at the scheduled time and waited a whole day; and on 2026-12-24 in 115 of 129 server freezes the step named in the log filled less than half of the freeze — surface: job scheduler, catch-up after a start, and the log line about a server freeze

These two changes share no file and are tested together. An agent has scheduled jobs, for example a report every morning at 09:30. If the server restarted just then, nobody started the report, and it came a day later. After a start the server now also looks whether a scheduled time has passed and the next one is more than an hour away. Such a job runs right away. Jobs that run every few minutes are left as they were, and a job that ran at its time is not run twice.

The other change concerns the diary of the server. When its work stands still for more than a second, it writes one line. Until now that line named only the longest single step it had seen, which often explained less than half of the time. Now it adds up all steps by name and shows the three largest sums and the processor time.

## A daily job runs after a restart at its time

An agent has scheduled jobs, for example a report every morning at 09:30. The server that runs them restarts now and then, mostly for an update. That takes a minute or two.

If the restart falls on 09:30, nobody starts the report. After the start the server looks for jobs it has missed. But it only counted a job as missed when more than one and a half times its usual gap had passed since the last run. For a daily job that means 36 hours. At 09:32 only 24 hours had passed, so the server said nothing was missed, and the report came a day later. A weekly job came a week later.

Now there is a second way to count as missed: a scheduled time has really passed since the last run, and the next one is more than an hour away. Such a job runs right after the start. This holds for daily and weekly jobs, and also for one that runs every two, four or six hours.

Jobs that run every few minutes or every half hour are left as they were: their next time comes soon by itself. Otherwise every restart would start many of them at the same moment. A job that did run at its time is not run twice, because no scheduled time has passed since then.

## The freeze line says what the whole freeze was made of

The server of an agent does its work on one main road. If something blocks the road, everything behind it waits: messages, pages, checks. When the road is blocked for more than a second, the server writes one line in its diary.

Until now that line named only the single longest car seen during the jam. If a huge truck blocked the road, that was the answer. But on 24 December the road was blocked 129 times in four hours, and in 115 of them the car named was tiny. The longest jam took 26.5 seconds and the line blamed a car that needed less than a twentieth of a second. Somebody reading that starts to repair the wrong thing, and it really happened: the page for the conversation list was blamed for 35 seconds and had caused a third of one.

Now the line also describes the whole jam. It says how long the server was really working during it, because a server that waits for somebody else needs a different repair than a server with too much to do. And it adds up the cars by kind: not only "one bus, 40 milliseconds" but "97 buses, 9.8 seconds together". The programs the server starts and waits for are counted as a kind of their own.

How does it know? Ten times a second a tiny clock ticks. If a tick comes more than a second late, the road was blocked, and what was counted since the last tick is what was on it. The clock costs about a millionth of a second each time.

What it does not do: it repairs no jam. It tells us which repair is worth building. Memory cleaning is often reported only a moment after a jam ends, so it may be missing from the sums; it can still be named as the longest single step, as before.
