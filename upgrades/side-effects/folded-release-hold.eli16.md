# The wait that a release commit could slip past

Every change that lands on main is followed by a full check of main. It takes about 40 minutes on one of our computers. To save time, a finished clean check can serve as a baseline: the next landings are then counted without a full check of their own, if the exact same files already passed before.

Often a new change lands while the check is still running. For that case there is a short wait: the next check does not start until the program has decided whether the finished check can be the baseline.

The wait looked for the newest commit by its name. But each landing is soon followed by a small release commit, and the program lets that release share the landing's place in the queue. The queue then still names the landing, while the newest commit is the release. The names differ, so the wait was skipped. The next full check started within a second, and while it ran the finished one could no longer become the baseline.

This happened twice on 22 December, and seven more times since 19 December in the same pattern.

The wait now also recognises a landing whose release has joined it. Nothing else changes: the same proofs are needed, and if one fails, the full check runs as before.
