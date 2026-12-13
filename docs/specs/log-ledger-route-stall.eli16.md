# Message log, ledger and route fixes (car 12), in plain words

When Echo opened a quiet Telegram topic for the first time, it read its whole 36 MB message log from the end to the very beginning looking for that topic's messages, freezing the server for up to a second or more. Now it stops once it has what exists.

Four smaller repeats also go: a placement check re-read all its files for every page every 15 seconds, every recorded claim rewrote a file that can reach 500 MB, an activity list re-read files for every topic on every call, and a guard on Echo read two files on every request before looking at whether the request was one it guards.

Undoing the commit restores the old behaviour.
