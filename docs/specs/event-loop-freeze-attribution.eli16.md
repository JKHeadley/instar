# Naming what froze the server, in plain words

Echo's server does all its work on one main thread. If one task holds that thread for a second or more, everything else waits: messages, health checks, the lease that says which machine is in charge. The server already counted how often that happened (on the lead machine, 10 to 15 percent of five-second windows on 12 Dec), but not which task did it, and attaching a profiler to a running server is not allowed.

Now the server times its own repeating tasks and its request handlers with a stopwatch: a clock read before and after each one. For each five-second window it remembers only the longest one. If the window turns out to have held a freeze of a second or more, it writes one line naming that task and how long it ran, and keeps the last 50 on its health page. If no named task explains the freeze, the line says so, which tells us to look at the work that is not yet named.

Nothing the server does is changed; it only watches. The log is limited to 60 lines an hour. Undoing the commit removes it with nothing to clean up.
