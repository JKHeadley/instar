# Freeze diagnosis, safer lease claims and bounded session starts, explained simply

Each of Echo's machines runs one server program, and that program does everything on a single line of work: answering health checks, renewing the lease that says which machine is in charge, reading Telegram, running scheduled jobs. If any one task stops and waits, everything else waits behind it.

On 29 November the Studio stood still for 44 seconds, wrote "the computer was asleep" in its log, and was restarted. A program waiting on git, or on a busy computer, uses almost no processor, so the server's detector cannot tell "stuck waiting" from "asleep". Nothing recorded what the server was waiting on, so we still do not know what caused it.

The original plan was to move all of the lease's git work into the background. Seven rounds of review showed that this collides with other parts of the system that share the same files: the regular sync job, and the code that merges machine records. That bigger change now gets its own plan, built on a separate place in git just for the lease, with a draft due 4 December.

This smaller change, due Tuesday, does four things:

1. **Write down every wait, and name it in the log.** The server keeps a running total of how long it spent stuck waiting on git and tmux, and a named note for any wait longer than a second. When the detector sees a gap, it writes next to its usual verdict how much of the gap was spent waiting, and on what. Nothing about how the server behaves changes. The next freeze simply gets a name.
2. **A machine never takes over from a holder that just renewed.** Today, a machine deciding to take over checks only the lease's version number. If the holder renewed a moment earlier without changing that number, the takeover could still go through and take a live machine's lease. Now the takeover is refused when the shared copy shows a newer signed renewal of the same lease than the one the decision was based on. "Newer" is judged by a counter that only goes up with each renewal, not by the expiry time, which can move either way. The machine then simply looks again, and sees that the holder is alive. Planned handovers, where the holder has already agreed to step aside, are not affected.
3. **When two copies of the same lease disagree, keep the newest.** The code that merges machine records sometimes kept an older renewal. Now it ranks records the same way on every machine and keeps each holder's latest renewal, even when the latest one deliberately runs out sooner.
4. **Starting a session can no longer freeze the server.** Four calls that start a session had no time limit. Now each start carries a unique tag and waits at most 10 seconds. If time runs out, the server checks whether a session with its own tag exists. If it does, the start counts as a success; if not, it fails as it does today.

All four go to every machine at once, without a switch. Each one only adds log lines, refuses an unsafe takeover, keeps a longer renewal, or puts a limit on a wait that had none. Undoing it is an ordinary release revert, and nothing is left behind.
