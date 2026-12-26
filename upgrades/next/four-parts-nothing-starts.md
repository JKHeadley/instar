# Four parts that nothing starts are removed

## What Changed

Four modules that were never started, FrameworkParitySentinel, NovelFailureReviewer, PrimaryAggregatorLease and SlackLifeline, are removed. The proposals page and the Slack connection work as before.

## What to Tell Your User

Nothing to do. Four internal parts that never ran are gone. Your agent works exactly as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A search of the whole program finds no file that loads any of the four; before this change only tests did. None of them ever ran in an agent, so a live test would show nothing.
