# Timer stall fixes (car 4), in plain words

Echo's server has one main thread, and three background checks kept stopping it. Every 10 minutes a check listed all git worktrees and waited for git to finish, which took up to almost 8 seconds on a machine with about 480 worktrees. The CI checker asked GitHub for recent runs and waited the same way, up to 15 seconds if GitHub hung. Every 30 seconds the job checker looked up 5,000 runs one by one even though nearly all were already settled.

Now the first two ask and carry on serving while they wait, using the same safety checks as before, and the third skips runs it has already settled. What each check decides is unchanged. Undoing the commit restores the old behaviour.
