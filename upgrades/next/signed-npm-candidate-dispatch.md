<!-- bump: patch -->

## What Changed

The official release workflow can publish one exact reviewed prerelease to the signed candidate tag while stable publication is paused. It verifies the published package’s provenance and digest, confirms the stable tags did not move, and smoke-tests the exact downloaded version.

## What to Tell Your User

Ordinary updates continue to use the stable release. An operator can rehearse a separately approved candidate using its exact version and digest.

## Summary of New Capabilities

A protected, revision-pinned candidate publishing route with independent verification of the npm registry artifact.
