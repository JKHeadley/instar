# Run repository safety checks before a commit

## What can go wrong

A commit can leave a damaged README, fixture files at the repository root, or a release note that blocks every later release. The existing repository-invariants script checks for those conditions, but the pre-commit hook did not run it.

## What changes

The pre-commit hook runs `scripts/check-repo-invariants.mjs` before linting. The hook already uses `set -e`, so a failed check stops the commit.

## What stays the same

The checker, its rules, and all later hook steps are unchanged. This adds one early check; it does not change the repository or release data.

## How to undo it

Remove the one command from `.husky/pre-commit`.
