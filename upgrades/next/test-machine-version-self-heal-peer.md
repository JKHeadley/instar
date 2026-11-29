# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Test machines heal themselves back into the verify line. Every machine that is not the lead now runs the peer half of the Line Steward: once a minute it compares its own verifier fingerprint with the lead's signed block and re-reads its fence records. When the only difference is the instar version, or a fence's declared condition now holds, it closes admission (no new verify starts, the same pause a pending update uses), waits for the running work to drain, reserves the attempt on the lead's record, installs the lead's exact version, lifts the fence inside the committed restart and re-checks itself after boot. A repair that leaves the machine unequal re-fences and reports; a restart that never committed rolls the install back. Two attempts per episode, then retries at 60 minutes, 4 hours and daily; the lead's flapping, unstable-lead and permanent-failure breakers stop it until acknowledged. Node, policy and protected-list differences stay alarm-only.

A steward restart keeps every restart hold and the cascade dampener but ignores the restart window and the same-version cooldown; the flag survives a deferred restart. `GET /local-verify/peer-status` gains a `steward` field: the pending repair, the last wait reason and this machine's attempt log.

Ships with the lead half behind the same development-agent gate (`monitoring.localVerify.selfHeal.enabled`).

## Evidence

Unit: `tests/unit/line-steward-peer.test.ts` (24), `tests/unit/AutoUpdater-steward-restart.test.ts` (5), one new case in `tests/unit/localVerify/LocalVerifyService.test.ts`. Integration: two new cases in `tests/integration/line-steward-routes.test.ts`. E2E: one new two-machine case in `tests/e2e/line-steward-lifecycle.test.ts` (reservation on the lead before the install, lift inside the committed restart, repaired after the restart, row closed with no alarm).

## What to Tell Your User

A test machine that fell behind the lead's version now catches up by itself at its next quiet moment, and a maintenance fence with a declared end lifts itself. You hear about it only if two repairs fail.

## Summary of New Capabilities

`GET /local-verify/peer-status` → `steward` shows a pending repair and why this machine last waited; the lead's `GET /local-verify/skew?scope=pool` shows every reservation and outcome.
