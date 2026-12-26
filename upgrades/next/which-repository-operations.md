<!-- bump: patch -->
# The command guard says which repository operations a session may perform

## What Changed

The command guard now refuses selected direct changes to repository settings, published releases, tags and check results. It refuses a session that deletes a release, a version tag or the repository, changes the protection of a branch, or sets a check result by hand. Reading all of these, deleting an ordinary branch, and notes or comments that mention such a command pass as before.

## What to Tell Your User

Nothing to do. I no longer delete a published release or a repository from a chat, and I do not set a test result by hand. If you want one of these done, tell me: it is then done by a reviewed program and not by a command typed in between.

## Summary of New Capabilities

None. This is a correction.

## Evidence

18 written-out commands that must be refused and 21 that must pass, each judged by both copies of the hook. Nothing is sent anywhere.
