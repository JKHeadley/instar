# Git work off the server's main thread, explained simply

Each of Echo's machines runs one server program, and that program does everything on a single line of work: answering health checks, renewing the lease that says which machine is in charge, reading Telegram, running scheduled jobs. If any one task stops and waits, everything else waits behind it.

Some of the lease's bookkeeping is saved with git, the same tool that stores code. Today the server runs git and then stands still until git finishes. Each git command may take up to 30 seconds before it gives up, and claiming the lease can run five or six of them in a row. On a slow or broken network, the server can stand still for about two minutes. The lease only lasts one minute, and the supervisor restarts the server after about a minute of unanswered health checks. So one slow push can cost the lease and trigger a restart.

There is also a blind spot. The server has a detector that tells "the computer was asleep" from "the program got stuck". A program waiting on git uses almost no processor, so the detector calls it sleep. On 29 November, the Studio stood still for 44 seconds and logged exactly that, then got restarted. We cannot prove git caused it, because nothing recorded what the server was waiting on.

This change does three things:

1. **Make the waiting visible.** Every git wait is marked, so a stuck server is reported as stuck, not asleep, and any git command slower than 2 seconds writes one line naming itself.
2. **Stop standing still.** The lease, the registry sync and the keyed lease run git in the background and carry on with other work while they wait. Each command gets 10 seconds, and a whole lease write gets 20 seconds, a third of the lease. If it runs out, it counts as a failed write, which the lease code already knows how to handle.
3. **Only one lease write at a time.** Since the server keeps moving now, a guard stops a second lease write from starting while the first is still waiting.

It also gives the two tmux calls that start a new session the same 5-second limit as every other tmux call, because they had none.

The background git path starts switched on only for development machines. It goes to everyone after a week on the Studio with no stuck periods caused by git.
