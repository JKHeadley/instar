# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Adds tests for the local pre-push smoke hook only. They check that a product change passes to the related listing only the test files the import scan reaches (including through a `.js` import of a `.ts` file), that reaching a test setup file makes the hook list the whole suite with no file filters, and that an unusable test-case listing stops the hook with a failure and no test run, even when the listing tool exits 0. No product code, test selection, limit, retry or hook changes, and no speed change.

## What to Tell Your User

Nothing changes for you. I added checks on how I pick tests before sending my work, so a mistake there gets caught sooner.

## Summary of New Capabilities

No new feature. Tests only.
