# Checking saved links

<!-- bump: patch -->

## What Changed

The server does less work when verifying a saved link.

## What to Tell Your User

You can keep using the links in your existing notices. There is no new sign-in step or setting to change.

## Summary of New Capabilities

This correction keeps the same link format and the same owner actions.

## Evidence

The focused regression test checks repeated requests and a later refresh in a local fixture. All 44 tests in the file passed, including the checks for an existing saved link.
