# A click that closes its own sign-in window counts as made

## What Changed

A click that closes its own sign-in popup counts as made; a form is submitted without its button only when there is no button.

## What to Tell Your User

When your agent signs an account in again and the small sign-in window closes itself on the last click, that no longer counts as a failed sign-in.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One failed test run on Linux in December 2026: the popup closed on the click, and the step after it ended with cdp-not-connected. The new cases fail without the change, one of them with the same words.
