# Side-Effects Review — Group: after arming, only a verified lifeline request can cause a restart

**Version / slug:** `group-lifeline-restart-signal-verified-only`

**Change class:** correction — corrects: observed: feedback item feedback-51b64aa0-17f5-4851-8679-030adf2d2264 (a caller holding only the Bearer token, without the lifeline secret, could make the server write a real lifeline-restart signal once a day after the guard had armed), first fixed in PR #3466 and re-cut on main 7ebf6d92 — surface: the lifeline restart signal on the internal Telegram routes

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| After the guard arms, an unverified request on the internal Telegram routes writes no lifeline restart signal, directly or through the 426 handler's budget | lifeline-restart-signal-verified-only.md | Unarmed 12 h budget, boot nudge and verified 426 writes unchanged; spec and self-action registry say the same |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 7ebf6d92 (release v1.3.2237). The member's code and tests are those of PR #3466 (head 5c6630af), applied by path; the spec's budget lines and the self-action registry comment are updated to match; the generic release note is replaced and the records are written in the current template.
- **Scope:** src/server/LifelineIngressGuard.ts, src/testing/selfActionRegistry.ts, docs/specs/telegram-internal-route-lifeline-secret.md, tests/unit/lifeline-ingress-guard.test.ts, tests/integration/telegram-internal-routes-lifeline-secret.test.ts, tests/e2e/telegram-internal-routes-lifeline-secret-lifecycle.test.ts, and the member's release note, record and plain overview.
- **Reviewers:** member: Small Failures (non-author), CONCUR 53ceca1a on r1 f139ac01; this composition: Jobs and Projects, independent non-author, HOLD bae3a1ad on r1 (spec item 14, maturation line and rationale still promised the daily restart), CONCUR 55434a38 on r2 7f997ac5.

## Self-action
unbounded-self-action: none; narrowed: the lifeline-ingress-restart-signal controller loses its armed write path; its unarmed 12 h floor is unchanged.

## Signal vs authority
Narrows an action on another process on an exact persisted fact.

## Multi-machine posture
Machine-local by design: guard state, secret and lifeline are per machine.

## Rollback cost
Revert the commit. No state changes.

## Seen before

- **Searched:** the member record: the guard's history and open pull requests
- **Found:** PR #3466 (18 Nov 2026), this fix, never landed
- **Differs:** main still writes one signal per 24 h after arming

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, reviewer of this one-member group on 7ebf6d92; HOLD bae3a1ad on r1 (spec item 14, the maturation line and the rationale; fixed in r2), CONCUR 55434a38 on r2 7f997ac5, static composition review; the guard's own comments that equate arming with proof are left unchanged, since the code is unchanged and the spec now covers both ways of arming. The member's code review: Small Failures, non-author, CONCUR 53ceca1a on r1 f139ac01 (src and tests unchanged since).
