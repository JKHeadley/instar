<!-- internal-only -->
# Offline report of which merged worktrees could be released

## What Changed

Added `scripts/report-merged-worktrees.mjs`, a report-only tool for maintainers. It reads a snapshot of one machine's checkouts and prints, for each one, whether it would qualify for release (merged and idle for at least 24 hours, with every safety check confirmed) or why it is held. It does not remove, archive or change anything, and nothing in Instar runs it.

## Evidence

The approved spec `docs/specs/merged-worktree-release.md` defines the rules. The script only reads the snapshot file and prints JSON.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).
