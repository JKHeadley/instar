# What Changed

A green change tested against the current main branch will no longer be blocked because GitHub's PR page still shows an older base. Before handing it to merge, the service checks the live main branch. If the branch moved or cannot be read, it falls back to a full test run.

## What to Tell Your User

Changes checked against the current main branch can proceed without a duplicate full test run, even when the pull request page still shows an older base. If the live branch has moved or cannot be checked, the full test run still happens.

## Summary of New Capabilities

Proof-bearing merge handoffs use the authenticated live main reference for base matching and refuse when that reference is unreadable or no longer matches the tested base.

## Evidence

Focused tests cover stale pull request base metadata, live-main movement and read failure, and a health change during the last pre-merge reads. The complete screen is pending.
