# A stopped conversation keeps its link, and the old lease check goes

## What Changed

An old, unused check that could have removed the link of a stopped conversation is gone.

## What to Tell Your User

Nothing to do, with one exception: an installation that had switched the old lease check on for real, while the check by owner is off or only watching, loses that restriction, although its settings still load. It should have the check by owner (ownershipGatedSpawn) switched on.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the removed report answers 404, the neighbouring one still answers, and one stopped conversation of our own test agent is brought back once with one session. The test runs every handler that the server really runs before a session ends, with a real adapter and the real restart: the conversation comes back once, a second try finds nothing to restart. With the link removed by hand the same conversation is not found. The owner opens a session without holding the lease, another machine does not. A settings file that still holds the removed switch loads as before, and the server starts with such settings: the removed report answers 404, its neighbour 200. The same was tried by hand on the old and the new code.
