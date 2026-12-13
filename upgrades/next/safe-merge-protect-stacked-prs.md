<!-- bump: patch -->

## What Changed

Safe merge checks for open dependent pull requests before merging a parent. It retargets confirmed dependents to main so they survive deletion of the parent's branch.

## What to Tell Your User

Pull requests built on top of another pull request can stay open when the parent merges.

## Summary of New Capabilities

The merge tool manages the dependent PR base change automatically. Existing checks still apply. If the merge tool cannot confirm that every dependent pull request moved, it refuses the parent merge with `refused:stack-protection` and merges nothing.

## Evidence

A live timeline recorded deletion of the old base followed by closure of a dependent PR. Focused tests cover ready and draft dependents, multiple pages, changed heads, unreadable results, unconfirmed retargets, fork dependents, a dependent whose head moved, a draft parent, and on the stacked path a stale base, unreadable or red main, and a main move during retargeting. Rebuilt on main 62c15b6d (13 December 2026); the tests were written, not run, in this rebuild.
