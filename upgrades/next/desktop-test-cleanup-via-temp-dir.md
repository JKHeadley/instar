<!-- bump: patch -->
## What Changed
Tests only, no product change. `tests/unit/MacDesktopHostIdentity.test.ts` and `tests/unit/desktop-displays.test.ts` write stand-in helper binaries into `dist/native` (the only folder `MacDesktopHost` trusts). Their cleanup deleted those files in place, which `SafeFsExecutor` refuses inside an instar source tree unless the path is under a Local Verify clone, so both files failed in a plain checkout or an ordinary worktree. Cleanup now moves only the files each test created into a fresh `os.tmpdir()` folder and removes that folder, the pattern already used by `tests/unit/desktop-locked-proof-fixes.test.ts`.

## What to Tell Your User
Nothing for you to do. Two tests that failed for no real reason outside the test line now pass everywhere.

## Summary of New Capabilities
None.

## Evidence
`src/core/SafeFsExecutor.ts` applies the `localVerifyScopeOk` carve-out only inside a named verify root and otherwise calls `assertNotInstarSourceTree`; the old cleanup built that carve-out only for paths containing `/.worktrees/.verify/`.
