# Private State for Health and Capability Tests

**Change class:** capability — ladder: not applicable: no config flag, only the health and capability test fixtures and their isolation checks change

## What this is

The health and capability tests now keep their files in a private folder so another test account cannot block them.

## What changes

This change replaces 4 shared state paths in 2 test files. Each test creates one unique state directory under its own temporary folder. The application and its route context share that same directory for the test. The helper checks the directory name, parent, owner, device and inode before removing it after server teardown.

## Why it matters

A folder left by another account can cause a healthy change to fail verification. Each test can now finish without writing to that folder.

## How to undo it

Revert this test change to restore the earlier fixture paths. No release setting or stored user data changes. Revert dependent conversions first if they have landed.

## Seen before

- **Searched:** Earlier side-effects records for verification temporary folders and shared state paths.
- **Found:** 2026-12-18 (local-verify-run-named-temp-folders, #4779).
- **Differs:** The earlier cleanup handles folders made by the runner. These fixtures formerly wrote directly into the shared system temporary directory.

## What to decide

Check that each converted suite passes and that cleanup leaves other tests' files alone.
