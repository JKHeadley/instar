# A recorded model call names the program version that made it

## What Changed

New records of model calls carry the version of Instar that made them. An existing database gets one optional column.

## What to Tell Your User

When you ask why a model answered as it did, your agent can look up which program version asked, and with it which built-in instructions were used. Nothing to do.

## Summary of New Capabilities

None that you can tap. No page or program reads the column yet; it can be looked up by hand.

## Evidence

Nothing was counted. That the version was missing was read in the code and in the shape of the table. The first case sends an ordinary call through the provider and then records an error and an event: both model rows carry the version of the package, the event carries none. The second opens a database of the old shape that has a reader open: the column is added once, a second opening changes nothing, the old record keeps an empty version, and the old reader goes on.
