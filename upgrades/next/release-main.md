<!-- bump: patch -->

## What Changed

A release that updates only the package version and upgrade notes can inherit a healthy result from its direct parent. The verifier checks every affected file even when the release contains hundreds of notes.

## What to Tell Your User

Publishing a version while your change is being tested can now leave the test running. The verifier checks the proposed merge again before using the result.

## Summary of New Capabilities

The verifier can recognize a release across a running check without resetting the independent testing deadline.

## Evidence

Tests cover the release file list, unrelated edits, a changed merge preview, the running attempt shown by the server and a subsequent code change.
