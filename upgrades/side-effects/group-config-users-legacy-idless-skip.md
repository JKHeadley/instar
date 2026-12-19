# Side-Effects Review — Group: an old-style user entry no longer stops the server from starting

**Version / slug:** `group-config-users-legacy-idless-skip`

**Change class:** correction — corrects: observed: feedback item feedback-3a32ab39-f1a4-4f9e-a0fa-777eb1ce60a3 (an agent updated to 1.3.1720 crash-looped at boot: a legacy config.users entry with no id made the initialUsers merge throw "UserProfile.id must be a non-empty string" from the UserManager constructor, though users.json held the full record), first fixed in PR #3405 and re-cut on main 7ebf6d92 — surface: server startup with a legacy config.users entry

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Skip a config.users entry with no id at startup, with one warning; nothing merged from it | config-users-legacy-idless-skip.md | Other configured entries keep their existing validation and error handling; users.json is never written for a skipped entry |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 7ebf6d92 (release v1.3.2237). The member's code and test are those of PR #3405 (head 7230d71a), applied by path; the PR's old decision record is not carried (the hooked commit writes its own), and its release note is rewritten.
- **Scope:** src/users/UserManager.ts, tests/unit/user-manager-legacy-idless-config-user.test.ts, and the member's release note, record and plain overview.
- **Reviewers:** member: Small Failures (non-author), CONCUR 0e14aecb on r1 a6b5f598; this composition: Jobs and Projects, independent non-author, HOLD 6b7d6ce2 on r1 (wording only, fixed in r2), CONCUR 7d183ff9 on r2 08046248.

## Self-action
unbounded-self-action: none; none added: one check in an existing loop over the configured users.

## Signal vs authority
No authority added.

## Multi-machine posture
Machine-local by design: each machine reads its own config at startup.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the member record: user-loading history and open pull requests
- **Found:** PR #3405 (18 Nov 2026), this fix, never landed; the fixture-identity guard on the same loop is on main
- **Differs:** this covers a real legacy entry with no id

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, reviewer of this one-member group on 7ebf6d92; HOLD 6b7d6ce2 on r1 for one factual wording correction (fixed in r2), CONCUR 7d183ff9 on r2 08046248. The member's code review: Small Failures, non-author, CONCUR 0e14aecb on r1 a6b5f598 (code and test unchanged in r2).
