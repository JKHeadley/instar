# Side-Effects Review — POST /sessions/spawn can name the subscription account

**Version / slug:** `spawn-named-account`
**Date:** `2026-12-13`
**Author:** `Echo (Token Pacing)`
**Second-pass reviewer:** `independent non-author read (see below); Identity (Chief 0018851d): CONCUR on 799c80ae, 13 Dec 18:34 PT (eb3e8117), after HOLDs 5d03a8f7 and f0d776bd were fixed`

## Summary of the change

Tier 1 (a revert fully undoes it). `POST /sessions/spawn` takes an optional `accountId`. A new module, `src/server/sessionSpawnAccountPin.ts`, resolves it against the subscription pool into the existing `SessionManager.spawnSession` `accountPin` option (spec skill-driven-signin-repair), and refuses plainly when the account cannot be used. `src/server/routes.ts` gets the call, one guard that keeps a named-account spawn on this machine, and the pin passed through. Two new test files and one awareness entry.

**Change class:** correction — corrects: observed: two ladder helpers stopped at once on 13 Dec 2026 (15:37 and 16:56 PT) because /sessions/spawn placed them on adriana at 71-72% of its week — surface: a caller could not name the subscription account a spawned session runs on

Before: the route took no account, so the headroom resolver chose. Callers that knew which account they needed (the ladder launcher, which must keep helpers under 68% of a week) could only spawn, read where the session landed, and kill it. Two helpers were stopped that way today before doing any work. Now the caller names the account; an unusable one is refused before anything starts.

## Decision-point inventory

- `resolveSessionSpawnAccountPin` (new): accountId absent → no pin (unchanged path). Present → must be a well-formed id (400), not combined with `targetMachineId` (409), pool wired (503), a pool account (404), claude-code or codex-cli (409), the spawn's framework when one is fixed (409), `status: active` and not `identityDrifted` (409), with a login home (409).
- Route: the account must be of the spawn's EFFECTIVE framework (`effectiveSpawnFramework`: the request's or topic's framework, else the agent default), the same framework the model allowlist and the ultracode guard were checked against. So a Codex account named on a Claude-default agent without `"framework":"codex-cli"` is refused rather than launched with a Claude model id or ultracode.
- Route: a resolved pin keeps the agent-session placement block's per-name lock and bound-name answer (a name with an unresolved or peer placement stays read-only), and skips only the remote placement decision and forward, because the pin names a login home on THIS machine and the forwarded body would not carry it. With `placement:"auto"` the spawn is logged locally with reason `account-pinned`.
- Route → `spawnSession`: `framework` is the account's framework and `accountPin` carries `{accountId, configHome}`; SessionManager's own checks (framework must match the resolved headless framework; absolute config home; credential-location gate for the current slot) still run.

## 1. Over-block

Only requests that name an account can be refused, and only when the account cannot take the session. A request without `accountId` follows exactly today's path; the pool is not even read.

## 2. Under-block

The resolver does not look at quota: a caller can name an account that is near its weekly wall. That is the caller's choice (it named the account on purpose); quota-driven auto-swap still applies to the session afterwards, as for any pinned session. It also does not check that this machine's login for the account is fresh beyond `status` and `identityDrifted`; the pool status is the same signal every other placement uses.

## 3. Level-of-abstraction fit

The route parses and refuses; the pin itself is the existing SessionManager option that the sign-in repair already uses. Wiring sits in its own small module, not in the large routes file (Chief's standing rule).

## 4. Signal vs authority compliance

The pool status is a signal; the route turns it into a refusal only for an explicit request, and never chooses a different account on the caller's behalf. No authority is widened: the route already requires the bearer token, and the same caller can already move any session to any account through `POST /subscription-pool/swap`.

## 4b. Judgment-point check

No competing signals: an explicit account either is usable or the request is refused with the reason.

## 5. Interactions

- Agent-session placement (load-based forwarding): skipped for a pinned spawn; unchanged otherwise.
- Name lock: a pinned spawn takes the same per-name lock and bound-name answer as any spawn, so a name already placed on a peer answers 409 exists-on-peer and nothing starts here (Identity's review, 13 Dec 17:07; regression in tests/integration/agent-session-placement-routes.test.ts).
- `targetMachineId` remote graph spawn: refused when combined with `accountId`.
- Topic profile: when a topic pins a framework, a mismatching account is refused rather than silently changing the topic's framework.
- Auto-swap: a pinned session is tagged with its `subscriptionAccountId`, so quota-driven swaps can still move it, as for every pool-pinned session.
- Codex: `spawnSession`'s Codex lease checks run only for a leased placement (`validUntil`), which this pin does not carry; the pin path is the one the sign-in repair already uses for Codex.

## 6. External surfaces

One new optional request field and five refusal codes on `POST /sessions/spawn`. One awareness entry (`src/data/awareness/spawn-named-account.md`) so agents know the field exists.

## 7. Multi-machine posture

Machine-local by design: account ids are pool-wide, but the login home is this machine's. A peer spawn is made on the peer with its own pool.

## 8. Rollback cost

Revert the change; callers that send `accountId` fall back to today's behaviour (the field is ignored), so the launcher's own landing-account check still stops a helper placed over the line.

## Seen before

Searched: sessions/spawn accountId | accountPin | spawn takes no account | 68% stop (src, tests, specs, side-effects records, open and closed PRs, Token Pacing launcher, 2026-12-13)
Found: 2026-12-13 15:37 PT and 16:56 PT, Token Pacing runq.log: two ladder helpers placed on adriana (71%, 72%) and stopped at once; 2026-12-13, Token Pacing ladder-launch.sh header note "The spawn route takes no account"; 2026-12-13, Chief ruling on the account-field fix (after Mon 00:18 with Identity's read, sooner after a second 68% stop) and Compass ledger row B37; SessionManager accountPin option (spec skill-driven-signin-repair) already on main 2026-12-13, used only by the sign-in repair helper.
Differs: no earlier change exposed `accountPin` on the spawn route; no open or closed PR matches.

## Test and awareness inventory (Chief's standing rule)

- Ported: tests/integration/agent-session-placement-routes.test.ts gains a pool stub in its context and two cases (bound name refuses a pinned spawn; pinned auto spawn stays local); its existing cases are unchanged.
- Carried: every existing /sessions/spawn test (sessions-spawn-topic-profile, sessions-spawn-claims-ownership, agent-session-placement-routes, resource-aware-placement-routes, codex-spawn-wall-placement, model-tier-swap-route, project-app-sandbox-routes, conversation-graph-delegation-getter-routes) unchanged; none sends `accountId`, so each takes the unchanged path.
- Added: tests/unit/session-spawn-account-pin.test.ts (both sides of every refusal boundary); tests/integration/sessions-spawn-account-pin.test.ts (full HTTP route: pin reaches spawnSession with the account's framework; no pin without accountId; needs-sign-in, framework mismatch (explicit and effective), unknown account and no pool are refused with nothing spawned; a codex pin with framework codex-cli is pinned).
- Owed: none. Awareness: added `src/data/awareness/spawn-named-account.md`.

## Conclusion

Small, additive, refusal-first. Safe to screen in a group (no shared default or list edited).

## Second-pass review

Independent non-author read-only subagent, 13 Dec 17:02 PT: VERDICT CONCUR. It traced the pin through both SessionManager launch paths (headless: pin ahead of the resolver, CODEX_HOME / CLAUDE_CONFIG_DIR through resolvePinnedSpawnHome; interactive reroute: pin ahead of the resolver; session tagged with its account in both), found the types compile, nothing widened beyond the swap route, the awareness entry within the format and the capability-name budget, and no existing test (22 files hit /sessions/spawn) at risk. Two edge gaps (a Codex pin with no framework passing a Claude model id or ultracode) were closed before hand-over by checking the pin against the effective framework, with two route tests added; the name-lock bypass is recorded under Interactions. Identity (Chief 0018851d) HELD it at 17:07 on one finding: the first version skipped the placement block entirely, so a pinned spawn bypassed the name lock and bound-name answer and could duplicate a peer placement. Fixed as Identity asked: both checks kept, only remote dispatch suppressed for a pin, with two regressions (a bound name refuses a pinned spawn; a pinned auto spawn on a busy machine stays local on its account).

## Evidence pointers

- Token Pacing runq.log 13 Dec: 15:37:15 echo-tp-ledger-incident-close placed on adriana (71%), stopped; 16:56:14 echo-fb-sc-peer-reasons placed on adriana (72%), stopped (pid 34465, exit 143).

## Screen fix (13 Dec 18:1x PT)

Laptop screen 1058 failed only on the framework-name ratchet (2.0 Rule 30): four new whole-value framework-id literals in `src/server/sessionSpawnAccountPin.ts`. They now use `CLAUDE_CODE_FRAMEWORK` / `CODEX_CLI_FRAMEWORK` from `src/core/frameworkFacts.ts`; the type is `typeof` those constants. Behavior is unchanged (same values, same checks); the ratchet reads clean (1093). Mechanical, so it carries the existing review.

## Identity HOLD f0d776bd (13 Dec 18:32 PT) and fix

Identity found that a request marked `X-Instar-Placed` (a forwarded spawn) that also carried `accountId` still skipped `acquireNameLock` and `boundAnswer` and reached a local spawn. A pin names a login home on the machine that was asked, so it can never be forwarded. Fix: right after the pin resolves, a forwarded request carrying a pin is refused with 409 `account-pin-not-forwardable`, before any dispatch or spawn. This machine's own forwards never send `accountId`, so no real forward changes. Regression in `tests/integration/agent-session-placement-routes.test.ts`: a forwarded pinned spawn for a peer-bound name answers 409 and starts nothing, locally or on the peer. Reviewer: Identity (Chief 0018851d) CONCURRED on tree 799c80ae at 18:34 PT (eb3e8117); this record line is the only change after it.

## Rebase onto group 41 (13 Dec 19:3x PT)

Small Failures (9ac512f6) found the screened tree 581922cb conflicts with main b62c6467 and with group 41 (ede921b8) in `src/server/routes.ts`. It is rebased onto ede921b8. Two conflicts: (1) imports: group 41's signed-placement imports and this change's `resolveSessionSpawnAccountPin` import are both kept; (2) the spawn route's placement block: group 41's new signed-placement version is kept unchanged and wrapped in this change's `if (accountPin) { local, account-pinned } else { ... }`, the same shape Identity concurred on. Group 41's signed receiver admits a placed helper through its own loopback POST /sessions/spawn with `X-Instar-Placed: 1`, so the forwarded-pin refusal (409 `account-pin-not-forwardable`) covers that path too; the bodies it sends carry no `accountId`. No other change.
Reviewer of the resolution: Identity CONCURRED on tree 258516e2 at 19:26 PT (0f1ac3c1): replayed the patch on ede921b8 and reproduced the tree; forwarded pins refuse before dispatch, ordinary pins keep the name lock and bound-name check, and both remote transports stay inside the unpinned branch with group 41's signed logic intact. This line is the only change after that read.
