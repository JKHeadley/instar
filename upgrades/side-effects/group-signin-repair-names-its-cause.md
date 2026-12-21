# Side-Effects Review — Group: sign-in repair names its cause

**Version / slug:** `group-signin-repair-names-its-cause`

**Change class:** correction — corrects: observed: a failed browser sign-in repair said only that the Apple Event failed, so a locked screen could not be told apart from a refused permission, and security notices about an exposure or a grant to revoke could expire like ordinary notices — surface: a failed browser repair names the macOS error and records whether the screen was locked or asleep, and such security notices stay open until someone handles them

## Summary of the change

A failed browser sign-in repair names the macOS error and records the state of the screen. Notices about an exposure, a grant to revoke or an authorization for someone else no longer expire. Tier 1.

## Composition

The single member is upgrades/side-effects/signin-repair-names-its-cause.md, with its plain record upgrades/side-effects/signin-repair-names-its-cause.eli16.md and its release fragment upgrades/next/signin-repair-names-its-cause.md.

## Decision-point inventory

- `classifyAttentionLifecycle` — modify — more titles count as security; routine token errors are removed first.
- `SubscriptionReloginOrchestrator` — add — one screen reading after a failed browser step; a signal only.
- `SubscriptionReloginStore.suggest` — modify — looks at the last change of state instead of the last record.

## 1. Over-block

Nothing is blocked. More notices stay open.

## 2. Under-block

A security notice in other words can still expire.

## 3. Level-of-abstraction fit

The notice rule stays in its one classifier. The screen state comes from the reader that already exists.

## 4. Signal and authority

The reading is a signal and changes no outcome. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model call or threshold is added.

## 5. Interactions

A cancel during the reading wins. The note is refused on a finished or newer record.

## 6. External surfaces

A longer error text after the same prefix, and one new record name. No route or setting changes.

## 7. Multi-machine posture

Machine-local.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

Small parts of #4022 that help at once. No real sign-in was run.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change adds no action that Instar triggers itself. One failed repair step takes one bounded reading and writes at most one record. The retry after a failed browser step existed before; this change only takes the reading first.

## Evidence pointers

tests/unit/AttentionLifecycle.test.ts, tests/unit/relogin-reopen-cancelled-incident.test.ts, tests/unit/subscription-relogin-screen-state.test.ts and tests/unit/chrome-js-failure.test.ts.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `apple-event-failed`, `candidate-readmitted-source-reopened`, `SECURITY_RE` and the lock state reader.
- **Found:** 2026-11-26, screen locks on two machines made browser repairs fail without a reason; 2026-11-27, #3980 (a cancelled sign-in incident is reopened while the account is signed out), which is on main; and the open pull request #4022 of 2026-11-28, which holds these parts in a much wider change and conflicts with main.
- **Differs:** this takes only the parts of #4022 that help at once. The passkey step and the authenticator at a phone prompt are left out. #4022 closes when this is published.

## Second-pass review

**Reviewer:** echo-no-security-stalls (No Security Stalls), the non-author reviewer

The reviewer named one fault: the recorded checksum of the changed script was not updated. That was fixed and the reviewer agreed. The reviewer also traced a cancel during the reading, ran the script's screen check against a running server and read a real macOS error. One remark was adopted afterwards: an ordinary "token revoked" error is not a security notice. The other remark, a service stop during the reading, is stated as a limit above.
