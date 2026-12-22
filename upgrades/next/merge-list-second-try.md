<!-- bump: patch -->

## What Changed

The merge watcher reads the list of open pull requests in small pages. When one page could not be read, the whole list was given up, together with the pages already read. The watcher now asks for a failed page once more. Two failures in a row, or an answer it cannot trust, still give the list up.

## What to Tell Your User

On an unsteady internet connection, a change that had passed all its tests could wait ten minutes or more before it was put live, because one small request failed. I now simply ask again.

## Summary of New Capabilities

One failed request no longer stops the merge watcher's whole pass.
