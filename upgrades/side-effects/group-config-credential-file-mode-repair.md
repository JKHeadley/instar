# Side-Effects Review — Group: config.json stays owner-only

**Version / slug:** `group-config-credential-file-mode-repair`

**Change class:** correction — corrects: observed: feedback item feedback-869d149f-9d8a-44f0-b87c-d9d1a97935f8 (config.json, which carries credentials, could be readable by other users of the machine: it was created 0664 under umask 0002, and a LiveConfig rewrite replaced an owner-only file with a 0644 one), first fixed in PR #3503 and re-cut on main 7ebf6d92 — surface: the mode of an agent's config.json

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| config.json is written owner-only by set(), init and non-interactive setup (first runs and reruns over an existing file), and loses group/other access when loaded, keeping the owner's bits | config-credential-file-mode-repair.md | A chmod failure never fails the read; Windows unchanged; the Claude credential stays where it is (no secret migration in this group) |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 7ebf6d92 (release v1.3.2237). The member's code and tests are those of PR #3503 (head b3a766df), applied by path, minus its SecretMigrator line and that line's test case (see the member record); the PR's generic release note is replaced and its records are rewritten in the current template.
- **Scope:** src/config/LiveConfig.ts, src/commands/init.ts, src/commands/setup.ts, tests/unit/config-credential-file-mode.test.ts, tests/unit/NonInteractiveSetup.test.ts (one stale umask-only case removed), and the member's release note, record and plain overview.
- **Reviewers:** member: Small Failures (non-author), CONCUR b4f3449b on r1 2745dd1f and CONCUR b837e7a5 on r2 c6522d0c; this composition: Jobs and Projects, independent non-author, HOLD 9da67276 on r1 (setup rerun over an open file; 0444 widened to 0600), both fixed in r2, CONCUR ddda32c2 on r2 c6522d0c.

## Self-action
unbounded-self-action: none; none added: one chmod per load, only when the mode is open.

## Signal vs authority
Not a decision gate: a file-mode repair.

## Multi-machine posture
Machine-local by design: a file mode on each machine's own disk.

## Rollback cost
Revert the commit. Narrowed files keep the mode they were narrowed to (0600, or 0400 for one that was read-only).

## Seen before

- **Searched:** the member record: config.json mode handling in merged changes and open PRs
- **Found:** PR #3503 (26 Nov 2026), this fix, never landed; main's dashboard-PIN write and setup's Telegram-token chmod are narrower
- **Differs:** main's ordinary rewrite, load and init writes

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, reviewer of this one-member group on 7ebf6d92; HOLD 9da67276 on r1 (a setup rerun kept an open file's mode; the load repair widened 0444 to 0600), fixed in r2; CONCUR ddda32c2 on r2 c6522d0c, static review and isolated probes. The member's code review: Small Failures, non-author, CONCUR b4f3449b on r1 2745dd1f and CONCUR b837e7a5 on r2 c6522d0c (r3 changes records only).
