<!-- bump: patch -->
<!-- internal-only -->

## What Changed

The merge watcher re-reads a pull request just before it merges a passing change. That read used to treat any failure (network, rate limit, sign-in, an unreadable reply) as "this pull request no longer exists", so the passing change was skipped and never retried. Now only GitHub's own not-found answer means the pull request is gone. Every other failure is a failed read, which the hand-off names and retries once.

## What to Tell Your User

Nothing to tell: this is part of how instar's own development merges its changes.

## Summary of New Capabilities

None.
