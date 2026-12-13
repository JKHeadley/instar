---
title: "Local Verify: stacked start for one dependent pull request"
slug: "local-verify-stacked-start"
author: "echo"
parent-principle: "Structure beats Willpower"
parent-spec: "docs/specs/local-verify-stacked-tree-handoff.md"
eli16-overview: "docs/specs/local-verify-stacked-start.eli16.md"
tier: 2
supervision: tier0
---
# Local Verify: stacked start for one dependent pull request

Status: draft. Not yet run through `/spec-converge` and not approved. The side-effects review is `upgrades/side-effects/local-verify-stacked-start.md`.

## Purpose

A pull request D that is built on pull request B has to wait until B merges and then take a full run of its own. This spec lets D be tested while B is still being tested, and lets D's green count only when it is proven to be a test of the exact files that will merge.

## Request

`POST /local-verify` accepts `{ "pr": D, "stackOnPr": B }`. Exactly one base. A POST without `stackOnPr` behaves as before. No setting is added.

## Acceptance

Admission:
- B is running here or reserved by a peer now, at B's current head. B and D both target `main`.
- B's head contains live `refs/heads/main` (never the PR row's `baseRefOid`), and D's head contains B's head. An unknown ancestry answer admits with an audit line; a known "no" refuses.
- No chains: B is not itself stacked and nothing stacks on D. One base per dependent. D is not already queued or running as an ordinary verify.
- The pins (B, B's head, D's head, live main) are durable before D's queue entry exists.

Run:
- D runs on B's pinned head. The pins and live main are read again at the actual start, here or on a peer; any change or unreadable read ends the stack.
- The union B plus D brings to main is what the flags and the independent-review search are judged on.

Result:
- A stacked result never enters the ordinary completion path. Only an exact green is held, in its own durable file: no journal line, no index entry, no execution-cache entry, no status, no merge offer.
- A red, an error, a crash or a wrong base is discarded and never published as D's verdict.

Promotion (the only way a held green becomes a record):
- B merged, its merge commit is live main and its head is the pinned head.
- Live main's tree equals the tree B's own exact green was verified on.
- GitHub's prospective merge of D's pinned head has live main as first parent and its tree equals D's tested tree.
- Main, the lease and main health did not move during the reads; a peer's signed evidence is checked again under current trust.

Fallback:
- Any failed check, changed pin, discarded result or refused promotion ends the stack and D is owed an ordinary verify.
- The owed verify is durable and retried until it is accepted or the PR can no longer be verified (closed, untrusted head, operator hold, merge conflict). D always ends stacked or queued.
- A repeated `stackOnPr` for a dependent whose head was pushed since is answered for the new head only.

Restart:
- A held green stays held and is proved again; it is never indexed first. Owed ordinary verifies are asked for again.

Read surface and awareness:
- `GET /local-verify` lists `stacked.open` and `stacked.fallbackOwed`.
- Agents learn the request from `src/data/awareness/local-verify-stacked-start.md`.

## Bounds

At most 10 open stacks and 50 owed fallbacks. A held green waits at most 6 hours for its base. A fallback retry waits 30 seconds, doubling to 10 minutes.

## Rollback

Revert the code. The two stack files are ignored by older code; held greens and owed rows are lost and those pull requests are verified on their next ordinary request. Drain open stacks first if one is reserved for a peer.
