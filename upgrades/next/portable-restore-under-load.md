<!-- bump: patch -->

## What Changed

When an approved job transfer between a person's machines fails part way, the receiving machine now always puts their files back, or holds the job back with a warning. Before, if the file helper was stopped on a busy machine just after writing a file, the transfer did not know the file had changed. It reported the rollback as complete and left the file changed with no warning. Now each file is read before it is written. A failed write counts as possibly done, and its file is put back only if it holds the new bytes. Putting a file back is retried up to three times, for about 10 seconds in total, with a check each time that nobody else has changed it.

## What to Tell Your User

If a job you sent from another of your machines fails to install, your files on this machine stay as they were, or I hold the job back and tell you why. A failed transfer will not quietly leave one of your files changed.

## Summary of New Capabilities

None. This makes an existing rollback complete under load.
