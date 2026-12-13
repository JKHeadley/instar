# Side effects: security-4222-alone (carrier)

This change carries #4222 merged unchanged onto main, plus one test line. #4222 adds one line to src/config/ConfigDefaults.ts, which moves the one later `enabled: false` line (subscriptionPool.assistedRelogin) from 2269 to 2270; the hand-authored line map in tests/unit/lint-dev-agent-dark-gate.test.ts is updated to match. No product code changes beyond #4222 itself.

## Members

- #4222, Profile confirmations: a one-word Yes from the phone confirms a profile change; eligibility and placement are re-checked when it is applied, and the approval expires (profile-mobile-confirmation).

## What changes for users

Nothing beyond what #4222 already describes in its own side-effects file.

## 6b. Operator-surface quality

#4222 changes no dashboard page or form; its Telegram question is plain message text, reviewed for plain language at phone width.

## 6c. Delight the user

Screenshots: no visible change; #4222 changes message text and backend routing only.

## 6d. Approval surface

Agent proposes, operator approves: the profile confirmation is proposed by the agent and applied only on the owner's exact one-word Yes from the phone, re-checked at apply time, and it expires.

## Second-pass review

**Reviewer:** Throughput session (echo-increasing-throughput), not an author of #4222, one-round harm-only read on main 91668175: VERDICT: CONCUR (6b2ff85d, c77e727d). #4222's approval is an exact one-word reply, re-checks eligibility and placement at apply time, and expires.
**Reviewer (test line):** independent reviewer subagent (fresh context; compared every map key with the merged ConfigDefaults): all keys before 2236 unchanged and correct, 2270 is the assistedRelogin `enabled: false` line, no other `enabled: false` line after 2236: VERDICT: CONCUR.

## Class-Closure Declaration

No new class: this record adds no code; #4222 carries its own declarations.
