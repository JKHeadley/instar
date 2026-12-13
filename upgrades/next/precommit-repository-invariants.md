<!-- bump: patch -->

## What Changed

The commit hook now checks repository safety rules before linting.

## What to Tell Your User

Commits now stop early if a repository safety check finds a damaged README, stray test fixture files, or a release note that would block publishing. This prevents those problems from reaching the main branch and interrupting future releases.

## Summary of New Capabilities

The existing repository-invariants checker runs as part of the pre-commit hook. A failed check stops the commit.

## Evidence

The checker exits successfully on this tree, and the hook uses `set -e` so a failed check stops later commands.
