---
title: Group-aware change class — a verified group of changes is judged per member and never refused
slug: group-aware-change-class
author: echo
eli16-overview: docs/specs/group-aware-change-class.eli16.md
tier: 1
commitment: CMT-2783
amends-behaviour-of: docs/specs/fix-classification.md
---

# Group-aware change class

**Owner:** the Small Failures, Big Delays project (Echo). **Commitment:** CMT-2783.
**Ruling:** Chief of Staff, 4 December 2026 22:28, item 5. Its basis is the owner's messages 154378 and 154380: bypass process hoops on the merge path, and "we do NOT need all of this over the top security".

## Problem

Since the evening of 4 December the test line verifies changes in groups. Up to ten pull requests are composed onto one branch named `verify/group-YYYYMMDD-NN`, the verifier runs the full suite once on that exact head, and the group lands on main as one pull request with a merge commit. Each member pull request is then closed as merged through the group.

The change-class judge (`changeClassRefusal()` in `scripts/lib/change-class-github.mjs`, specified in `docs/specs/fix-classification.md`) was built for one change per pull request. It expects exactly one `Change class:` line in the pull request description and refuses a pull request with more than 50 of its own commits or more than 20 inherited pull requests. A group pull request has no single class line of its own and carries every member's commits, so the judge refused every group. Pull request #4269 was fully green and still blocked. With groups as the test line's main path, this one check stopped all verified work from landing.

## Decision

For a pull request whose head ref matches `^verify/group-\d{8}-\d{2,3}(-[a-z0-9]+)*$` (the live line adds suffixes such as `-r4` and `-staged`), whose base is `main`, whose head branch is in this repository (not a fork), and whose author is one of the logins safe-merge already trusts (the repository owner or the agent's own GitHub login):

1. The judge does not refuse. It reads each member pull request named in the group description (list lines `- #N` or `* #N`, or one `Members: #N, #M` line; at most 25 members), parses that member's own declaration with the existing parser, and records each member as `ok` (with its class) or `owed` (with the reason: no valid line, an unreadable member, or a GitHub rate limit).
2. The own-commit cap (50) and the inherited-pull-request cap (20) do not apply to the group.
3. safe-merge writes one `Member #N change class: <class or owed>` line per member into the merge commit body, before the existing trailer block, so the trailers stay last.
4. A group takes no second read, because it has no class line to hold steady between reads.
5. The verifier's mirror gets the same result through `safe-merge --check-only`, so the `instar/local-verify` status no longer shows a group as refused.

The group is recognised from the branch names safe-merge already has, before any GitHub read, so a failed read cannot turn a group into a refusal.

## What is unchanged

- Every ordinary pull request is judged exactly as before: one required line, the switched-off set guard, the challenge label, both reads, both caps. A group-shaped head onto any base other than `main` is ordinary.
- `LIMITS` is unchanged.
- An ordinary merge body is byte-identical (tested).
- Every other safe-merge check runs on a group as on any pull request: the head pin, the required contexts and producer-bound floor, and on the local floor the `instar/local-verify` status on the exact pinned head.

## Interim until this lands

Until this is merged and installed, the Throughput session posts the group status under the Chief of Staff's bounded route (the ruling's conditions a to e).

## Rollback

Revert the commit and ship a patch. No state, configuration or migration is involved. Merge commits already written keep their `Member #N` lines; they are plain text and nothing reads them back. After a revert, groups are refused again and the interim route above applies.

## Decision points touched

| Decision point | Classification | Notes |
|---|---|---|
| Is this pull request a group promotion? | invariant; basis: enumerable-domain; evidence: an exact anchored pattern on the head ref plus base equal to `main`, both read by safe-merge from GitHub | relaxes a merge-time refusal for one exactly-matched branch shape only |
| Is a group member's declaration valid? | invariant; basis: enumerable-domain; evidence: the existing `parseDeclaration` over the member's own description | recorded as `ok` or `owed`; never refuses |
| May the group merge with members owed? | invariant; basis: operator ruling (Chief of Staff 4 Dec 22:28 item 5, owner messages 154378/154380); evidence: the owed members are named in the merge commit and reported by the owning project | warn-only by ruling |

**Why a borrowed branch name is not a bypass.** The name alone grants nothing. A group is recognised only when the head branch is in this repository and the pull request was opened by the repository owner or the agent's own login, the same logins safe-merge already trusts for challenge decisions. A fork, or any other author, that names a branch `verify/group-…` is judged as an ordinary pull request, with every change-class refusal. (An earlier draft argued that the required verify status alone stopped a borrowed name; the second-pass review showed safe-merge itself requests a verify for any pull request without a record, so the author and same-repository checks were added.)
