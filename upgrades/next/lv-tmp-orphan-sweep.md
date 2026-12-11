<!-- bump: patch -->
## What Changed
Local Verify now cleans up after test runs that were cut short. Two things were wrong. The start-of-run cleanup of old run copies was refused on every machine where the agent's home folder is itself a git checkout, because the safety check that protects the instar source saw the verifier's own clone as part of that home; the one read it needed (listing the clone's run copies) is now allowed for the verifier's own clone only, exactly like the add, remove and prune steps it already used. And the temporary folders each test lane makes were never cleaned when a server restart cut the run: each such folder now carries a small owner note naming the agent's own verifier, and the same start-of-run cleanup removes a folder only when that note names this agent, it is more than four hours old, and no running program uses it. Folders of other agents on the same machine, and folders without a note, are left alone.

## What to Tell Your User
Test runs that were interrupted by a restart were leaving large temporary folders behind, which is part of why the Studio's disk filled up. Those leftovers are now cleaned up automatically at the start of the next test run, and the cleanup of old test copies works again on every machine. Each agent only cleans up its own leftovers, never another agent's. You do not need to do anything.

## Summary of New Capabilities
No new capability. The existing Local Verify start-of-run cleanup now works on agent homes that are git checkouts and also covers leftover lane temporary folders.

## Evidence
Studio, 2026-12-10: every run logged orphan-sweep-skipped with the source-tree refusal for the worktree list call; one cut run left five lane temp folders (0.6 GiB) and 13 folders (1.55 GiB) were removed by hand, with the disk at 95 %. Unit tests cover the list call passing the carve-out against a real instar-shaped home, the damaged-clone refusal, and the temp rule (own old folder removed; young, other names, non-directories, in-use, another agent's and unmarked folders kept) and the owner marker read against real files, including a symlinked marker; not run by the author.
