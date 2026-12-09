<!-- bump: patch -->

## What Changed

Some unit tests check every file under src/ by listing the folder, rather than by importing the code they check. The focused test screens pick tests by following imports from the changed files, so they never picked these tests. On 7 Dec 2026 a change passed two focused screens on the Mac Mini and then failed the full run in the pipe-error guard test, which lists every source file. A new list, tests/whole-src-scan-tests.json, names the 95 unit tests that list src/, and every focused screen runs all of them whenever a change touches src/. A new unit test fails when a unit test lists src/ but is missing from the list, or when a listed file no longer exists, so the list cannot fall behind.

## What to Tell Your User

Nothing to do. This only changes which tests the development line runs before a full run, so fewer changes fail late for a reason a quick check could have shown.

## Summary of New Capabilities

- None for agents; a development-line test list and its completeness test.

## Evidence

PR #3824 was green on two Mac Mini focused screens and red on the full run on the M5 in tests/unit/pipeErrorGuard.test.ts. That test lists every file under src/ and imports only the guard module, so an import-based screen could not select it for a change elsewhere in src/. The new completeness test checks its own detection rule on both sides: a listing of the repository src folder counts, while an import, a single-file read, or a test's own temporary src folder does not.
