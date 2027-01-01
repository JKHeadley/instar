# Listing the jobs of a workflow run needs no approval

Your agent can look at how the automated checks of a project went. One of these lookups lists the jobs that belong to a run: which ones finished, which ones failed. It changes nothing.

Until now your agent could be stopped at this lookup, because its technical name contains the word "run" and the safety check read that as starting something. The lookup now counts as what it is, a look.

For example, when a check fails, your agent can open the list of jobs and find the failed one without waiting for a yes. If it wants to start the check again, it still needs the usual approval.

Only this one lookup was added, by its exact name. A tool that only sounds similar, or one with the same name from another service, is still stopped and asks as before.

To undo the change, revert it.
