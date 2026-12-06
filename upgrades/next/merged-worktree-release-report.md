<!-- internal-only -->
# Offline report of which merged worktrees could be released

## What Changed

Added `scripts/report-merged-worktrees.mjs`, a report-only tool for maintainers. It reads a snapshot of one machine's checkouts and prints, for each one, whether it would qualify for release (merged and idle for at least 24 hours, with every safety check confirmed) or why it is held. An optional evaluation time must be a full UTC ISO timestamp. It does not remove, archive or change anything, and nothing in Instar runs it.

## Evidence

The spec `docs/specs/merged-worktree-release.md` defines the rules. `tests/unit/scripts/report-merged-worktrees.test.ts` replays five fixture snapshots (eligible, recent, stale, mismatched and missing evidence) through the command, checks that the snapshot file stays byte-identical and nothing else in its folder changes, and checks that an evaluation time not in full UTC ISO form is refused.

## What to Tell Your User

None — internal change (no user-facing surface).

## Summary of New Capabilities

None — internal change (no user-facing surface).
