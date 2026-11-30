# Slow synchronous calls recorded — plain-English overview

## What this is about

Echo's server on three of our Macs keeps freezing for seconds at a time. The evidence says it freezes while waiting on a small helper program it started: a tmux command, a git command or similar. Echo runs those "synchronously", which means it stops everything else until the helper finishes, so if the helper is slow, the whole server stands still. We know that much, but not which helper or which part of Echo started it, and without that every fix is a guess.

## What changes

Every time Echo starts a helper program this way, it now notes the time before and after. If the helper took a quarter of a second or more, Echo writes one line to a small log file: the helper's name (just "tmux" or "git", nothing after it), how long it took, and which part of Echo's code started it. Grouping those lines by caller shows what keeps freezing the server, and that tells us exactly what to fix.

## Why this way

We tried two other ways tonight and dropped both. The usual profiler once crashed the server on these Macs. A different watcher was safe but slowed a busy server two to three times, which would make a freeze worse. This one costs almost nothing: about 39 billionths of a second per helper program, when starting the helper itself takes about 2 thousandths of a second. The measurements are in the review notes.

## Safeguards

It only notes times; it never changes what the helper does or returns. It writes at most 60 lines a minute and keeps the last 500. It records only the helper's short name, the time and the code location, never what was passed to it or what came back. The name is written only if it is on a fixed list of programs Echo really starts, such as "git" or "tmux"; anything else is written as "other", and a shell command line is always written as just "sh". The command line itself is never read, so nothing typed into it, such as a password given as TOKEN=..., can reach the log. It can be switched off in the settings.

## What a reader needs to decide

Nothing beyond the reviewer's approval the Chief of Staff asked for. Once it names the freezing caller on a machine, that caller gets fixed in its own change.
