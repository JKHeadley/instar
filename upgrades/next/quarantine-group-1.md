<!-- internal-only -->
<!-- bump: patch -->

## What Changed

The agent worktree reclaim child unit test turns off Git's automatic background maintenance in the throwaway repositories it creates. A background maintenance run started by the fixture's first commit could still be writing inside the repository's object folder while each test copied the fixture, and the copy then failed with a missing-file error. The test checks exactly what it checked before.

Change class: correction — corrects: the reclaim child test failed at random when Git's background maintenance raced the per-test fixture copy — surface: the test's own throwaway Git repositories only

## What to Tell Your User

Nothing changes for you. One of the checks that runs before changes are merged stopped failing at random, so fewer full test runs are wasted.

## Evidence

Local Verify runs 47fd422f7c00eb165e3c483414a4e382.log (2026-12-01), 00d5cbdcadaa6716ddf16da5467c5d57.log (2026-12-04) and bb4003fe6626f4a3ba6cbfc5cc337eae.log (2026-12-08) each failed in the first test's setup with ENOENT on the copied fixture's .git/objects folder at the fs.cpSync call, and each passed when re-run alone. The same setting already guards tests/unit/handoff-manager.test.ts and tests/integration/instar-worktree-create.test.ts for the same reason.
