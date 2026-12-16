<!-- bump: patch -->

## What Changed

When a change fails on an already verified version of main and the verifier suspects a shared problem, it checks the failing files on main first. The journal now explains why the check started.

## What to Tell Your User

If those files pass on main, the next change can start sooner. The original failure stays visible. A repeated failure or an incomplete answer triggers the full check.

## Summary of New Capabilities

The coordinator can investigate suspected failures without granting a partial run any merge credit.

## Evidence

Queue and runner tests cover complete, failed, partial and interrupted checks. The route and lifecycle tests cover preserving the original failure and escalating to a full check.
