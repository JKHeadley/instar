# Recheck a two-parent landing after its clean parent finishes

<!-- internal-only -->

## What Changed

When a local parent check finishes after main advances, the verifier can now apply its existing exact-tree merge-commit proof to the current two-parent landing. It still checks both parents, the merge association, the exact tested tree, lease and health. Required main checks still run.

## Evidence

The focused fixtures cover a qualified two-parent landing, an unconfirmed merge association and a different landing tree.
