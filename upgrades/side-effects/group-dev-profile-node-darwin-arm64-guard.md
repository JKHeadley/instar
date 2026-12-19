# Side-Effects Review — Group: the profiling command asks for --force on Apple Silicon

**Version / slug:** `group-dev-profile-node-darwin-arm64-guard`

**Change class:** correction — corrects: observed: feedback item feedback-4a1fdfc2-f88d-43fe-895e-ecb61db4855a (instar dev:profile-node, the documented way to CPU-profile a live agent server, reportedly killed the server with SIGILL on SME2-capable Apple Silicon while the embedding model ran: the V8 sampler signal landed in onnxruntime SME2 kernels), first fixed in PR #3432 and re-cut on main 7ebf6d92 — surface: instar dev:profile-node on Apple Silicon

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| instar dev:profile-node refuses when its own Node is darwin-arm64, unless --force is given, before touching the target; an x64 Node under Rosetta is not checked | dev-profile-node-darwin-arm64-guard.md | Other platforms unchanged; --force restores the old behavior for that run; nothing is persisted |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 7ebf6d92 (release v1.3.2237). The member's code and test are those of PR #3432 (head 9c3e495d), applied by path; the PR's old decision record is not carried, its generic release note is replaced, and its side-effects record is rewritten in the current template.
- **Scope:** src/cli.ts, src/commands/devProfileNode.ts, tests/unit/devProfileNode.test.ts, and the member's release note, record and plain overview.
- **Reviewers:** member: Small Failures (non-author), CONCUR ac5c635a on r1 6191d36e; this composition: Jobs and Projects, independent non-author, HOLD dec7f823 on r1 (coverage wording, fixed in r2), CONCUR 2c2a8feb on r2 ffad69c9.

## Self-action
unbounded-self-action: none; none added: one host check at a command's start.

## Signal vs authority
A refusal with an explicit override on an exact host fact.

## Multi-machine posture
Machine-local by design: it reads the host it runs on.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the member record: the profiling command's history and open pull requests
- **Found:** PR #3432 (18 Nov 2026), this fix, never landed; the profiling command itself came from #730 (June 2026)
- **Differs:** nothing on main guards the profiler

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, reviewer of this one-member group on 7ebf6d92; HOLD dec7f823 on r1 for the coverage claim (an x64 Node under Rosetta is not checked; fixed in r2), CONCUR 2c2a8feb on r2 ffad69c9, static review only. The member's code review: Small Failures, non-author, CONCUR ac5c635a on r1 6191d36e (src and test unchanged since).
