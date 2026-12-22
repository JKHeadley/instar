# Reusing a complete check of a change after release

<!-- bump: patch -->

## What Changed

The coordinator can match a release to the verified change that came before it. It can also remember when it last ran its own check and how many results it has reused.

## What to Tell Your User

A change can start testing sooner when the previous check already covered the files on the main branch. The coordinator still checks a change again if it finds a repeated failure or cannot confirm what passed.

## Summary of New Capabilities

The coordinator keeps the original time and count across restarts. It checks the release and its parent before using a result. A completed check can make room for the next change on the local computer.

## Evidence

The service tests cover a release appearing between polls and a restart with a saved result. The budget tests check the limit of five results, expiry at 24 hours and interrupted writes.
