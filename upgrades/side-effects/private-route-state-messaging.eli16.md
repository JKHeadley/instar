# Private State for Messaging and Pairing Tests

**Change class:** capability — ladder: not applicable: no config flag, only the messaging and pairing test fixtures and their isolation checks change

## What this is

The messaging and pairing tests now keep their files in a private folder so another test account cannot block them.

## What changes

This change replaces 9 shared state paths in 8 test files. Each test creates one unique state directory under its own temporary folder. The application and its route context share that same directory for the test. The relay test starts and closes its server for each test so it can give each one separate state.

## Why it matters

A folder left by another account can cause a healthy change to fail verification. Each test can now finish without writing to that folder.

## How to undo it

Revert this test change to restore the earlier fixture paths. No release setting or stored user data changes.

## Seen before

- **Searched:** Earlier side-effects records for verification temporary folders and shared state paths.
- **Found:** 2026-12-18 (local-verify-run-named-temp-folders, #4779).
- **Differs:** The earlier cleanup handles folders made by the runner. These fixtures formerly wrote directly into the shared system temporary directory.

## What to decide

Check that each converted suite passes and that cleanup leaves other tests' files alone.
