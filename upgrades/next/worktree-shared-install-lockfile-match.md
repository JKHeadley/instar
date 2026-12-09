<!-- bump: patch -->

## What Changed

`instar worktree create` reuses the main checkout's installed packages to save time. It did that even when the new branch's package list (its lockfile) differed from the one those packages were installed from, so the branch ran with the wrong packages. That happened on 30 November, 1 December and 6 December. Now the packages are reused only when the two lockfiles are identical. Otherwise nothing is reused, and the existing install step installs the branch's own packages under the folder's pinned Node.

## What to Tell Your User

Nothing changes for you. Your agent's new work folders now always run with the packages their own branch lists.

## Summary of New Capabilities

None. A new work folder no longer borrows packages installed from a different lockfile.

## Evidence

Unit tests for the lockfile comparison (different, identical, one missing, both missing). An integration test creates a worktree whose branch lockfile differs from the source checkout's and checks that no packages are shared. Incident rows: Version Compatibility (topic 155011) work-folder list, 30 Nov, 1 Dec 08:04, 6 Dec 02:48.
