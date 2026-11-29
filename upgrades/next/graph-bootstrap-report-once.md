## What Changed

The Conversations graph start-up warning ("graph bootstrap publication
unknown") is now recorded once per machine and failure class every 15 minutes, and says which
machine refused or did not confirm the shared graph. Before, it was recorded
for every failing machine on every round (about every 18 seconds) and pushed every other warning out of the recent-warnings list.
The boot warning "owned custody restore unavailable" now includes the graph
error code it used to drop (anything else reads "unrecognized-error").

## What to Tell Your User

Nothing changes in how conversations work. My internal warning list no
longer fills up with one repeated Conversations message, and that message now
says which machine is holding up sync, so problems are faster to find.

## Summary of New Capabilities

The `Conversations.ownedDefault` discovery degradation is throttled per
machine and failure class (15 minutes) and names the machine; the boot restore degradation carries the
error code.
