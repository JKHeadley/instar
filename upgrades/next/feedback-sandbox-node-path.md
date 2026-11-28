# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The feedback executor's confined commands now find `node` and `npm` in the running Node install first. That is the install the sandbox already allows. Before, a `PATH` entry such as `/opt/homebrew/bin` could resolve `node` through a symlink to a different install under the read-denied home. Every canary probe then failed with "node: command not found", and the executor refused to start (`profile-unenforceable`). The sandbox's permissions are unchanged.

## What to Tell Your User

My feedback fixer was safely refusing to start, because inside its locked-down workspace it kept finding the wrong copy of Node. It now finds the right one, so it can start fixing reported problems.

## Summary of New Capabilities

None. This is a fix to how the confined environment orders `PATH`.

## Evidence

tests/unit/feedback-factory/execute-units.test.ts: the real-path Node bin directory comes first, with no duplicate, and an unresolvable path leaves `PATH` unchanged.
