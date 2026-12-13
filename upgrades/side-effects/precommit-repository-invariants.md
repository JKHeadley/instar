# Side-Effects Review — Pre-commit repository invariants

**Version / slug:** precommit-repository-invariants
**Date:** 2026-12-10
**Author:** Echo
**Second-pass reviewer:** `/root/independent_review`

**Change class:** safeguard — prevents a repository state that can break later releases from passing the local commit check

## Summary of the change

One command runs the existing repository-invariants checker before linting in the pre-commit hook. The hook already uses `set -e`, so a nonzero result stops the commit.

## Harm prevented

The checker catches a damaged README, fixture files at the repository root, and malformed release notes that could block every later release. Running it before commit catches these problems before they reach main.

## Costs and limits

A commit is delayed when the checker finds one of those conditions. That is the intended stop. The checker and its rules are unchanged, and this command adds no writes, network calls, or machine actions.

## Rollback

Remove the single checker command from `.husky/pre-commit`.

## Second-pass review

**Reviewer:** `/root/independent_review`

CONCUR at tree `b7d724f9a2cfe736af093d6a789046634306cec3`. The checker catches malformed release-note fragments before a local commit, reducing the chance that a later fleet release is blocked; CI remains the committed-tree backstop. The checker adds no writes, network calls, credential access, machine actions, or messages to people.
