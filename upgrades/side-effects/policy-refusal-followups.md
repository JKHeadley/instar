# Side-Effects Review — policy-refusal follow-ups (CMT-3136, CMT-3137)

**Version / slug:** `policy-refusal-followups`
**Date:** `2026-12-09`
**Author:** `echo (echo-gap-fixes-go-live)`
**Second-pass reviewer:** `echo-bugs-codex-sessions-refuse-agent-me (peer session), 9 Dec 2026 03:26 PT, CONCUR at 23424ade`
**Change class:** `correction — corrects: reviewed lows on the merged pairing-policy car #4462 (readers c9eef280 and 02483676): the refused release was recorded from the pending version rather than from the install result, the refusal reason dropped out of the status after the next check, and the restriction was read on every apply — surface: AutoUpdater.applyPendingUpdate, UpdateChecker's policy-refusal result, policyRefusalBrake`

## Summary of the change
Four small corrections to the auto-updater's handling of a release this machine's pairing policy refuses:
1. The install result now names the release it refused (`refusedVersion`). The auto-updater records and announces that release. Before, it used its pending release, which is wrong when the registry moved between the check and the install, so the refused release could be downloaded again on the next cycle.
2. On a later cycle that skips the refused release, the status's `lastError` again says why, since each check clears it.
3. The restriction is read only when the pending release is the refused one (`policyRefusalSkip` takes a function), so an ordinary update never reads the policy state.
4. `getLastInstallRefusal()` had no caller outside one test and is removed; the self-action ratchet entry now says it counts notices, and the single install is proven on the real class.
The policy skip runs before the install, and so before the custody check inside it, so a skipped release never produces a custody notice either.
Harm prevented: the person being told the same refusal again, and the same refused release being downloaded and rebuilt.

## Decision-point inventory
None new. The existing skip keeps the same rule: same release, and host still restricted.

## 1. Over-block
No issue identified. An unrestricted host, or a different release, still installs.

## 2. Under-block
If the install result carries no `refusedVersion` (an older checker), the pending release is recorded, which is the behaviour before this change.

## 3. Level-of-abstraction fit
The checker knows which release it refused, so it reports it; the updater keeps owning the record.

## 4. Signal vs authority compliance
No new authority.

## 5. Interactions
The custody branch is unchanged and still returns before the policy branch. A successful update still clears the record in memory and in state (tested).

## 6. External surfaces
The notice names the release actually refused. No route or wire format changes; `refusedVersion` is an added optional field.

## 7. Multi-machine posture
Machine-local by design: each machine's pairing policy and update state are its own.

## 8. Rollback cost
One revert.

## Class-Closure Declaration
- **Class:** unbounded-self-action
- **Closure:** guard — the refused release is skipped and announced once (src/core/policyRefusalBrake.ts, persisted in state/auto-updater.json); tests/unit/self-action-convergence.test.ts runs the auto-updater-policy-refusal model and tests/unit/AutoUpdater-policy-refusal.test.ts proves one install and one notice on the real class.

## Second-pass review
**Reviewer:** echo-bugs-codex-sessions-refuse-agent-me (a peer session, not a subagent of the author), harm-only. CONCUR at code tree 23424ade (03:26 PT, message 23dd5656). Checked: refusedVersion falls back to the queued release when absent or not a non-empty string; the skip-branch lastError sends nothing; hostRestrictedNow() stays fail-closed and is read only when the queued release equals the refused one; no caller of getLastInstallRefusal remains in src, tests or scripts; the ratchet model's behaviour is unchanged. Noted, not a harm: under registry drift the worst case is one extra download of a release that is refused again with no notice.
