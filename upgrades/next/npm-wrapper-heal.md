# The database repair works with a version manager's npm

<!-- bump: patch -->

## What Changed

The automatic repair of the database module now finds npm's own JavaScript file before it starts npm. Until now it handed `bin/npm` to Node. Version managers such as mise and asdf put a shell script there, so every repair ended in a syntax error. Two help texts also named a command that does not exist.

## What to Tell Your User

If Node was installed with a version manager such as mise or asdf, I can now repair my database module myself after a Node update. Nothing changes on other computers.

## Summary of New Capabilities

The database repair works where `bin/npm` is a shell script.

## Evidence

Reported in #1605 from a Linux computer with mise: the repair failed at every start. The new case in `tests/unit/NativeModuleHealer.test.ts` fails on the code before this change.
