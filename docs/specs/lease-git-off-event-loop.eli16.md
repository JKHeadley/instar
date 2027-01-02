# Freeze diagnosis, newest-renewal merges and bounded session starts, explained simply

Each of Echo's machines runs one server program, and that program does everything on a single line of work: answering health checks, renewing the lease that says which machine is in charge, reading Telegram, running scheduled jobs. If any one task stops and waits, everything else waits behind it.

On 29 November the Studio stood still for 44 seconds, wrote "the computer was asleep" in its log, and was restarted. A program waiting on git, or on a busy computer, uses almost no processor, so the server's detector cannot tell "stuck waiting" from "asleep". Nothing recorded what the server was waiting on, so we still do not know what caused it.

The original plan was to move all of the lease's git work into the background. Seven rounds of review showed that this collides with other parts of the system that share the same files: the regular sync job, and the code that merges machine records. That bigger change now gets its own plan, built on a separate place in git just for the lease, with a draft due 4 December.

This smaller change, due Tuesday 1 December, does three things:

1. **Show which calls overlapped a pause.** By default, every server records how long it waited for the Git, tmux and other synchronous calls it measures. Its log names the busiest callers and counts short waits too. If those waits cover little of the pause, they cannot explain it all. Even a close match leaves room for other causes, such as the computer going to sleep during a call. The separate freeze report can help identify other work, such as database calls.
2. **When two copies of the same lease disagree, keep the newest.** The code that merges machine records sometimes kept an older renewal. Now it ranks records the same way on every machine and keeps each holder's latest renewal, even when the latest one deliberately runs out sooner.
3. **Starting a session can no longer freeze the server.** Four calls that start a session had no time limit. Now each start is identified by the id it already carries and waits at most 10 seconds. If time runs out, the server checks whether a session with its own tag exists. If it does, the start counts as a success. If not, the start is reported as unconfirmed, with its id in the log so any session that appears late can be traced, and the existing duplicate handling deals with it as it does today.

Reviewers also found a real safety bug in today's code: a machine deciding to take over could override a holder that had renewed a moment earlier. Fixing it safely turned out to touch the same shared parts as the bigger plan, so it gets its own small change, due 3 December, with everything the reviewers found as its starting point.

The server keeps this record in its own log. It sends no alert and makes the same decision about sleep and recovery as before. To stop recording these waits, set `monitoring.blockingDiagnosis` to `false` and restart the server. Updates keep your choice. The lease fix and session start limits work either way.

The bigger plan (moving the lease's git work into the background on its own separate place in git) is tracked as CMT-083, and the takeover fix as CMT-088.
