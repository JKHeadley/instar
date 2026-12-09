# Health check and server-start stall fixes (car 3), in plain words

Echo's server has one main thread. Two things kept it busy for no good reason.

The health check, which hooks and monitors call every few seconds, ran a database query over the last day of model calls on every single call. Now it keeps that answer for 15 seconds, so a new failure can show up to 15 seconds later.

Each server start also froze the thread while it built the project map (up to 17 seconds), read the maturation ladder twice (3 seconds wasted), read the whole server log just to keep its last megabyte (up to 5 seconds), waited 2 seconds on a worktree listing that always timed out, and pruned old metrics before listening. Now the map and worktree listing run in the background, the ladder is read once, only the log's tail is read, and the prune waits one minute.

Nothing new is switched on and undoing the commit restores the old behaviour.
