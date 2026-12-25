# Why the guard for failing jobs is removed

An agent runs many small jobs on a schedule. A guard was meant to switch a job off when it kept crashing, so that it would not waste computer time.

On the computer where it was really switched on, it never did that. It expected the list of jobs in a different form. Each time it found a job to switch off, it stopped with an error instead. All 37 of its recorded attempts on December 23 and 24 ended that way. Its hourly check also made the server stand still for about a second. The list of safety checks still showed it as on.

Making it read the list correctly would have been worse. It counts three failures within a day, even if hundreds of good runs lie between them. In two weeks that would have switched off 10 of 104 jobs, and 9 of those 10 recovered without any help. One of them had more than four thousand good runs.

So the guard goes, and nothing new takes its place. The scheduler already raises an alert when a job fails two or three times in a row. A job that keeps failing stays on until a person or an agent looks at the alert.

There is nothing to decide or to set. If the old setting is still in a settings file, it has no effect.
