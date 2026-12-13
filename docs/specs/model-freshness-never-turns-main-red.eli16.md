# The model list check no longer stops all merges on a date (red main repair), in plain words

A build check asks someone to re-review the list of AI models Instar uses every 45 days. When the 45 days ran out at midnight UTC on 10 December, the check failed every build, so nothing could merge for over an hour even though no code had changed. Now an overdue review shows as a loud warning instead of a failure, and the warning starts a week before the review is due. The check that a pinned model is on the approved list still fails the build.

Nothing is deleted and undoing the commit restores the old behaviour.
