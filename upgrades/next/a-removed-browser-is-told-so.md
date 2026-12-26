# A removed browser is told that it was removed

## What Changed

The Conversations page of a removed browser always says that the browser was removed and offers the set-up card. Before, it could stay on "Conversations could not be loaded".

## What to Tell Your User

Nothing to do. A browser you removed now always says so on its Conversations page.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A hosted test run on main on 25 December 2026 ended on the error page. Holding the first read of the page back until the saved-message part had deleted the key gave the same page in a test and in a headless test browser; with the change both show the removed card.
