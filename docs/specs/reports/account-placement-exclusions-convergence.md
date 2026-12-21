# Convergence Report — Automatic account choice honours the operator's placement exclusions

**Spec:** [docs/specs/account-placement-exclusions.md](../account-placement-exclusions.md)
**Slug:** `account-placement-exclusions`
**Converged at:** 2026-12-20 (round cap reached)
**Iterations:** 6
**Final round:** the internal reviewers returned zero design findings in rounds 4, 5 and 6. The outside-family pass (codex, run directly) returned design findings in every round; round 6's three were resolved in the spec (two are older structure, one is a legacy mover recorded as the next change). See the verdict.

related-work-review-sha256: a5e27d884477eb5a6bfca0d08d58bc6813c2878b09d3779ce73008f156c0ff8f

## ⚠ Cross-model review: script path DEGRADED in every round; direct codex passes ran in rounds 2 to 6

The skill's `cross-model-review.mjs` returned `degraded: timeout` for both families it found (codex-cli gpt-6.3-astra and the Anthropic clean door) in rounds 1 and 2, about 8 seconds in. A debug run showed the cause: `LlmCapacityUnavailableError ... host concurrent-spawn cap saturated`, not a slow model. Gemini is not signed in on this machine; grok is not enabled. Because a direct `codex exec` worked, rounds 2 to 6 also ran codex (gpt-6.3-astra, read-only sandbox) directly on the full spec plus the complete diff. Those direct passes produced real outside-family findings, listed below, but they did not go through the script's prompt, so the frontmatter records the script outcome with this reason.

## ELI10 Overview

An agent can run its work on several subscription accounts. Sometimes the operator says "keep new work off this account", for example because a person also uses it. That instruction lives in a small record file. Until now only a separate pacing helper read it, so instar's own account choosers could keep putting new sessions straight back on the account.

This change adds one small reader for the record and makes every automatic account chooser in instar ask it: new sessions and respawns, moves when a session hits its limit or before it does, manual balance, the default-login repoint, Antigravity placement, internal call logins, feedback triage, the credential slot balancer, the silence referee, and the check that decides whether there is room to start work. Explicit picks (a repair to a named account, a pin) are not overridden. A broken record keeps the last good version; with none, no pool account is chosen automatically.

The trade-off: a few cases still start a session on the machine's default login, which may be a listed account (no other account qualifies, the Codex chooser cannot tell which account its default login is, agents without a messaging adapter, and an older email-based migration mover). They are written down with an owner.

## Original vs Converged

- Originally a broken record excluded every account and sent every new session to the default login, often the very account being protected. Now the gate keeps the last good record; only a record that never read cleanly excludes everything, and then the room check does not halt all work.
- Originally a date typo in `expires` reopened the account. Now an unreadable expiry counts as standing.
- Originally four choosers were missed (the room check, manual balance, Antigravity placement, the restore after a failed resume). Rounds 2 to 4 found more: internal Claude and Codex call logins, feedback triage, the credential slot balancer (both exchange directions and default eviction), the silence referee, the usage-limit room check, the scheduler's own Antigravity chooser and the dry-run shadow engine. All read the gate now.
- Originally a failed resume onto a new account could abandon the conversation when its own account was listed. Now going back to its own account ignores the gate.
- Originally a listed default login was steered away from only with pinning off. Now the Claude resolver steers off it whenever another account qualifies, also with one other usable account and with automatic moves switched off, and warns (once per 10 minutes per login) when it cannot.
- The room check now names the record when it is the only reason nothing is placeable; it refuses non-critical work and admits critical work, which starts on the default login.
- Login twins (another slot with the same provider and email) are excluded too; the same email on another provider is not a twin.
- `GET /subscription-pool` marks each account with `placementExcluded` (null where the scheduler is not built).
- An awareness entry tells agents about the record.

## Experience fit

- Source: a live case where a session moved off one account was recreated about an hour later on that same account, and the operator's standing instruction to keep new work off listed accounts. Goal: no automatic chooser places work on a listed account.
- Ordinary journey: the record lists account X; a new session, a respawn and a limit move all land on other accounts; the pool list shows X as excluded; the boot log names X. Contrasting cases: only X has room (non-critical work waits with a reason naming the record, critical work starts on the default login); the record is mid-rewrite (last good version used); the record never read (no automatic choice, degradation report).
- Evidence limits: unit and integration tests in temp folders plus source checks; no live run yet.
- Trust/approval portion: the record is agent-written and claims operator origin; instar checks its fields are well formed but does not verify them, which is acceptable because an entry narrows automatic choice (and, where the default-slot repoint is live, triggers a repoint it was already allowed to make).
- Disposition: fits the goal for every chooser reached by placement; the listed default-login cases are recorded as Known gaps.

## Iteration Summary

| Iteration | Reviewers who flagged design issues | Design findings | Precision findings | Spec sections changed |
|-----------|-------------------------------------|-----------------|---------------------|-----------------------|
| 1 | security (5), scalability (2), decision-completeness (2), integration (4), lessons-aware (5), adversarial (7) | 25 | 25 | Proposed design (rewritten), Decision points, Multi-machine, Known gaps, Maturation, Testing |
| 2 | security+adversarial (2), integration+scalability (3), decision-completeness+lessons-aware (4), codex direct (9) | 18 | 21 | Wiring table, twin rule, throttle posture, Known gap 1, Accepted as is |
| 3 | combined internal (1), codex direct (4) | 5 | 8 | Throttle row and decision, rebalancer row, usage-limit row, cost wording, rollback |
| 4 | combined internal (0), codex direct (4) | 4 | 8 | Rebalancer both directions, silence referee, sibling truncation, fixed-limits |
| 5 | combined internal (0), codex direct (2) | 2 | 4 | Default eviction, accepted reuse window, maturation wording |
| 6 | combined internal (0), codex direct (3) | 3 | 4 | Known gap 1 and new gap 3, repoint trust boundary, critical work admitted |

- Standards-Conformance Gate: round 1 ran (13 flags), round 2 ran (12 flags), round 3 ran (11 flags), not run in rounds 4 and 5, run on the round-6 spec (18 flags). Each run: checked true, 111 standards, full text judged, not degraded.
- Internal reviewers: round 1 ran the six lenses as six parallel Claude subagents; round 2 as three subagents with two lenses each; rounds 3 to 6 as one subagent covering all six lenses (to keep machine load down). Session model Opus 5.5.
- External: script path degraded in rounds 1 and 2 (codex-cli and clean door: host concurrent-spawn cap saturated, reported as timeout); gemini-cli not signed in. Direct codex exec (gpt-6.3-astra) ran in rounds 2 to 6.

## Full Findings Catalog

Round 1 (design, all resolved): throttle ungated (resolved: gated, then the never-read bypass and `excludedOnly`); failed-resume restore abandoning or downing sessions (gate dropped for the session's own account); manual balance ungated (filtered, refused, recheck before kill); Antigravity placement ungated (filtered); unreadable record funnelling to the default login (last good read, one re-read); bad expiry ignored (honoured as standing); default-login fallback undecided (steer, repoint trigger, warning, decision row); Codex resolver default (recorded in Known gap 1); internal and sibling pickers ungated (filtered); twin slots (provider plus email); multi-machine record (machine-local, follow-up owned by the token-pacing project); awareness entry (added); integration tier (added); proactive refusal booked as failure (revalidation refusal); spec claims on manual balance and Antigravity being exempt (corrected).

Round 2 (design, all resolved): twin rule across providers; repoint is dark on most agents (wording); never-read record halting all spawns at the throttle (bypass); `autoSwapOnRateLimit:false` skipping the steer (steer kept); Claude internal-call login ungated; feedback triage ungated; Antigravity planner reading an all-listed pool as "use the default home" (refusal); scheduler Antigravity chooser ungated; stale-race and credential-identity drift (accepted as is, with reasons); manual refusal leaving a stuck intent (definite refusal); twin list throw failing open (fails closed); throttle cost and route false-negative (null when unknown).

Round 3 (design, all resolved): throttle halting when only listed accounts have room (explicit decision, reason names the record); credential rebalancer ungated (filtered); feedback triage ambient mode (default-login case); Antigravity canaries (unfiltered on purpose, one verification run); fallback readiness 60-second cache (accepted).

Round 4 (design, all resolved): a syntax error in the sibling filter (fixed); rebalancer moving a listed walling tenant or drain destination (filtered both directions); silence referee ungated (filtered; judge evidence unfiltered); throttle soft-threshold mismatch (pre-existing, accepted).

Round 5 (design, all resolved): default eviction exchanging a live listed tenant (skipped when only quarantined); feedback reuse window (accepted).

Round 6 (design, resolved in the spec): legacy automatic quota migration through `AccountSwitcher` is ungated (Known gap 3b, next change); agents without a messaging adapter build no spawn resolvers (Known gap 3a, pre-existing); a cached default login can be stale after a credential change (Known gap 1). Precision: the repoint trust boundary is now stated.

Standards-Conformance Gate flags, weighed (repeated across runs):
- Attributed Statements, Know Your Principal, Signal vs Authority: the record's source is checked for form, not verified; cleared because an entry narrows automatic choice and the one actuation it triggers (a live repoint) is one already authorized.
- Judgment Within Floors (expiry, re-read, warning interval, reuse windows, graduation numbers): each boundary has its basis in the spec; the warning interval is declared in the decision table as the change's only fixed limit.
- Always Reachable: resolved in round 6 by admitting critical work when only listed accounts have room.
- Multi-Machine Entity, Cross-Store Coherence: machine-local record and per-instance last good read, with the replication follow-up named.
- Verify the State, Observability: the graduation criterion now requires positive evidence and counts the silent default-login starts.
- Maturation Path, A Dark Feature Guards Nothing: the feature is dark without a record; the repoint's dark default is stated, not relied on.
- No Deferrals: the follow-ups have an owner but no tracked commitment yet; the coordinator registers them (see Left behind).
- Recall by Meaning: related work used keyword search plus reading of matched items; noted.

## Proportion

Tier 2. Source: about +466/−44 lines across 13 source files (one new module of 207 lines), plus a new unit test file, a new integration test file, one changed line in an existing test, and an awareness entry. Six rounds used against a cap of 6.

## Left behind

- Known gaps in the spec: default-login starts (no other account, unknown or stale default, pinned and Codex resolvers silent); the pool-wide view lacks the flag; agents without a messaging adapter; the legacy email-based migration mover; respawn does not keep its last account; record replication; sessions already on a listed account are not moved.
- Accepted as is: account id trusted to name the login in its slot; a seconds-wide race between an execute-time check and the kill; restore reporting a different account (pre-existing); throttle soft-threshold mismatch (pre-existing); per-instance last good read; feedback 60-second reuse window; Antigravity fallback readiness 60-second cache.
- Tracked commitments for the token-pacing follow-ups (gap 3b first) are not yet registered.
- No behavioural test for the Antigravity closures, the throttle never-read bypass inside the server, the manual-balance recheck or the triage filter (source checks only); no server-boot test; no live run.
- The operator's standing rule of one review round with one non-author reviewer was not applied here; the coordinator asked for the full skill loop.

## Convergence Verdict

Six rounds ran, the cap. The internal reviewers converged (zero design findings) in rounds 4, 5 and 6. The direct codex pass kept finding further automatic choosers through round 5, each fixed with a test or a source check; in round 6 it found three more, all resolved in the spec rather than in code: two describe older structure this change does not alter, and one (the legacy email-based migration mover) is the next change and is recorded as Known gap 3b with an owner. The script-path external review degraded in every round for a recorded host-capacity reason. This report does not add an approval; approval is a separate step.
