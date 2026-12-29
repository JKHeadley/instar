# A first fetch of shared documents no longer stops the server or loses text

## What Changed

A computer that joins stays reachable while it fetches the documents, and no text gets lost on the way.

## What to Tell Your User

Nothing to do.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The regular record of server standstills shows whether a first fetch still causes one. With invented documents: the server does other work while a page is written and while waiting entries are taken in. A fetch that ends in the middle goes on after a new start and misses no text. An entry without text is found and asked for again, later if the source is away. If the source lacks the text itself, the question is repeated after a growing pause; until then the page says that the text is not available yet, and the documents behind it arrive. A document that is really empty still says so. A text stays while any held or waiting entry needs it. A page that is fetched and one that is sent at the same time both arrive whole. A refused entry that arrives in the middle of a restore takes no text away that the backup brings.
