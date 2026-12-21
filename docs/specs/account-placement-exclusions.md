---
title: "Automatic account choice honours the operator's placement exclusions"
slug: "account-placement-exclusions"
author: "echo (token-pacing)"
eli16-overview: "account-placement-exclusions.eli16.md"
status: "draft"
parent-principle: "Structure beats Willpower"
approved: true
approved-by: "Echo (Token Pacing), the author's own spec, after one non-author review by Ladder Operations: two HOLDs (a loose expiry parse could lift an exclusion; the parse diagnostic could carry record text), both fixed, then PASS on the corrected diff; re-approved after carrying it onto the main that has the keep-last-account change, with a second non-author PASS on that difference; unit, integration and type checks pass on the result"
review-convergence: "2026-12-20T11:39:15.802Z"
review-iterations: 6
review-completed-at: "2026-12-20T11:39:15.802Z"
review-report: "docs/specs/reports/account-placement-exclusions-convergence.md"
related-work-review-sha256: eab92f593d54ab1154bec86dd668fdc436a7249322fd810b6b85da37039445aa
cross-model-review: "codex-cli:gpt-6.3-astra (degraded: spawn-cap-saturated)"
cross-model-review-reason: "The script path degraded in rounds 1 and 2 for both families it found (host concurrent-spawn cap saturated, reported as timeout); gemini-cli not signed in. codex exec (gpt-6.3-astra) ran directly on the full spec and diff in rounds 2 to 6."
single-run-completable: true
frontloaded-decisions: 7
cheap-to-change-tags: 0
contested-then-cleared: 8
---

# Automatic account choice honours the operator's placement exclusions

## Problem statement

Several agents keep an operator's record of subscription accounts they must not place sessions on, for example an account that also carries a person's own use. The record lives at `<stateDir>/state/account-placement-exclusions.json`:

```json
{ "entries": [ { "accountId": "…", "scope": "<agent>-session-placement",
                 "source": { "by": "…", "messageId": "…", "quote": "…" },
                 "expires": "2026-12-21T23:38:04Z" } ] }
```

Today only an agent-side pacing guard reads it. Nothing in instar does: not new-session placement, not the reactive or proactive swaps, not the usage-wall rescue (including its Codex resolver), and not the default-slot repoint. So the guard moves a session off an excluded account, and the next spawn, respawn or swap can put a session straight back on it. A live case: a session swapped off one account was recreated by a topic respawn about an hour later and landed back on its earlier account, because the respawn asks the pool picker again and carries no memory of the swap.

This change was written against origin/main d162d95bde and carried onto main 6773530254, which includes #4872 (a recreated session keeps its last account).

## Proposed design

**One reader, one gate.** A new module `src/core/accountPlacementExclusions.ts`:

- `readPlacementExclusions(stateDir, nowMs)` returns `{ state: 'absent' | 'ok' | 'unreadable', excluded, malformed, unsourced, badExpiry, error? }`.
- `createPlacementExclusionGate(stateDir, { now?, onState?, accounts? })` returns `(accountId) => boolean` ("true = never choose automatically") plus `current()`. It reads and parses the file on every call, so an operator edit or an expiry takes effect on the next choice without a restart. Cost: one synchronous read and parse of a sub-kilobyte file per gate call, plus one pool listing when the twin rule is active; a choice calls the gate at least once per candidate (the Antigravity closures call it up to twice), which stays sub-millisecond at the pool sizes in use; a choice may see two versions of the record if it is edited mid-choice, and each candidate is still judged against a valid version. The gate itself never throws: an internal error answers "excluded". `onState` hears each change of state, counts or excluded set once; the server turns that into one log line and, for an unreadable record, one degradation report. The server calls the gate once at boot so the state is logged at start, not at the first choice.
- `server.ts` builds the gate every server-side chooser shares. The feedback-triage account selector is built in `AgentServer.ts` and `buildFeedbackTriage.ts`, outside that scope, and each of those builds its own gate over the same file with the same rules.

**What the record is.** The record is written by agent tooling and claims an operator origin through its `source` fields. Instar checks that those fields are present and well formed; it does not verify them against a real message. That is acceptable because honouring an entry removes an account from automatic choice and never grants a placement, a permission or a route. One consequence goes further than narrowing: where the default-slot repoint is live, a listed default login triggers a repoint below the pressure threshold. That exchange is one the repoint was already authorized to make under pressure, its target is still chosen by the repoint's own rule, and its worst case is the default slot serving a different unlisted account; so an unverified but sourced entry is trusted to trigger it.

**Honouring rules.**

- Scope: `session-placement` or a name ending in `-session-placement`. Other scopes belong to other tools and are skipped, so product code names no agent.
- `accountId` must be a non-empty string; a non-object entry or a blank id is counted as malformed and ignored.
- `source.by`, `source.messageId` and `source.quote` must all be non-empty. A placement entry without them is counted as unsourced and not honoured: the source is the entry's whole claim to authority, and the record's own checker refuses such entries.
- `expires`: null is standing, a past time is lifted. An expiry that does not parse is honoured as standing and counted as `badExpiry`: a typo in a date must not reopen the account it was meant to protect.
- Login twins: an account the record lists also excludes every pool row with the same provider and email (two slots holding one login under different ids). The same email on another provider is a different subscription and is not a twin. If the pool list cannot be read for the twin check, the gate answers "excluded" for that call.

**File states.**

- Absent (ENOENT): no exclusions. Agents that never wrote a record are unaffected, and removing the file clears the gate's memory.
- Unreadable (any other read error, JSON that still fails after one immediate re-read, or no `entries` array): the gate keeps answering from the last good record this process read, with expiries still evaluated against the current time. A write caught half-way or a syntax slip therefore changes nothing. Only when the process has never had a good read does the gate answer "excluded" for every account: running sessions are not moved and new sessions start on the machine's default login, the same outcome as "no pool account qualifies" today. That last case accepts a held move or a default-login start, which recovers on the next good read; it avoids a broken file silently allowing placement on the very accounts it lists, which spends quota that cannot be returned. The degradation report says which of the two postures is in force.

**Wiring.** `server.ts` builds one gate from `config.stateDir`, right after the subscription pool is created, and passes it to every automatic chooser:

| Chooser | File | How the gate applies |
|---|---|---|
| `selectAccount` (shared picker) | `QuotaAwareScheduler.ts` | `placementExcluded` option: filtered out of the plain pool, and passed as `filter` to the window-aware ranking. |
| Pool-aware quota throttle | `QuotaAwareScheduler.ts` `poolHeadroom`, wired in `server.ts` | Same option, so "placeable" stays exactly "`selectAccount` returns an account": an excluded account's room never admits work that placement then cannot place. When the record lists every account with room, the throttle refuses non-critical work with a reason that names the exclusion record, and admits critical work, which then starts on the default login (the reachability floor outranks the exclusion for critical work). One exception: while the record has never read cleanly, the throttle ignores the gate, so a broken record does not halt every spawn and job; placement holds automatic choice and new sessions start on the default login, with the degradation report raised. |
| New placement, reactive swap | `QuotaAwareScheduler.ts` | The scheduler's selection options always carry the gate (wrapped so a throw counts as excluded). |
| Proactive swap, execute time | `QuotaAwareScheduler.ts`, `ProactiveSwapMonitor.ts` | An excluded target is refused with `target-placement-excluded`, never re-selected; the monitor books it as a revalidation refusal, not an execution failure (no back-off, no failure alert). |
| Manual balance | `ManualQuotaBalance.ts`, `QuotaAwareScheduler.ts` | Manual balance picks its target from forecasts; the caller never names an account. Excluded accounts are removed from its candidates, its pre-kill recheck refuses a target listed since selection, and the scheduler refuses an excluded manual target. That refusal is a definite pre-kill refusal: the saved intent is cleared, the next balance is not blocked, and the swap ledger records it as a refusal, not a failure. |
| Restore after a failed resume | `QuotaAwareScheduler.ts` | Going back to the account the session was already running on is not a new choice: the source's eligibility is checked without the gate, so a session is not abandoned or left down because its own account is listed or the record is unreadable. A fresh target, when one is needed, is still gated. |
| Claude spawn resolver | `UsageWallRescue.spawnAccount` | Excluded accounts dropped from both the old pick and the window-aware filter. When the default login's account is known and listed, the resolver steers away from it whenever any other account qualifies, also with `pinSessionsToPool: false`, with `autoSwapOnRateLimit: false` (that switch turns off moves, not this steer) and when only one other account is usable. If nothing else qualifies, the start falls to the default login and a warning names it (at most once per 10 minutes per login, because room probes call this resolver too). |
| Codex spawn resolver | `UsageWallRescue.codexSpawnAccount`, `routineCodexPlacement` | Excluded accounts dropped from the pick and from the routine-preferred list. |
| Standby notice wording | `UsageWallRescue` | Its "being moved" check uses the same gate, so it never promises a move to an excluded account. |
| Pinned spawn resolver | `server.ts` (`pinSessionsToPool: true`) | Gate passed to `selectAccount` and to the window-aware filter. |
| Proactive monitor, legacy, braked and dry-run shadow paths | `ProactiveSwapMonitor.ts` | Legacy alternate check carries the gate; the braked engine and the dry-run shadow engine receive the account list without excluded accounts (the source stays so its reading counts), so no would-swap row names a listed account. |
| Default-slot repoint | `ProactiveSwapMonitor.ts` | Excluded accounts are never targets, and a default login the record lists is repointed even below the pressure threshold, because untagged sessions start there. The repoint itself only acts where it already acts today: both its switches on (development agents), `dryRun` off (the shipped default is dry run, which only logs), and an untagged session running. |
| Antigravity placement | `antigravityWiring.ts`, `QuotaAwareScheduler.placeAntigravityOrFallback` | Antigravity accounts are pool rows; excluded rows are removed in both placement closures, from the other-framework list and from fallback readiness, matching the already-gated Antigravity swap. When every Antigravity row is listed, Antigravity is refused with a `placement-excluded` reason and the fallback framework is used, rather than the planner reading an empty pool and launching on the default work home. The scheduler's own Antigravity chooser filters its candidates too. |
| Internal-call account picks | `server.ts` (`pickInternalCallAccount`, the sibling-account resolver, `InternalCallLoginResolver`) | Excluded accounts are not picked for internal Codex calls, are not offered as failure siblings (siblings are ranked in full and filtered before the usual one is kept, so a listed top sibling does not hide the next), and are not picked as the Claude login for internal calls (a configured named login stays an explicit pick). |
| Feedback triage account | `FeedbackTriageAccountSelector.ts` (built in `AgentServer.ts`, `buildFeedbackTriage.ts`) | Excluded accounts are not candidates in the selecting modes. In the `off` and `observe` modes (the default is `off`) triage runs on the ambient login, which is the default-login case of Known gap 1. |
| Credential rebalancer | `CredentialRebalancerPolicy.ts`, wired in `server.ts` | Except for the one eviction case below, a listed account is never moved into another slot by an exchange, in either direction: not as the default-slot rescue tenant, not as a wall-rescue donor, not as a rescued walling tenant, not as a drain, not as a drain destination's tenant. A default slot whose live tenant is listed and which is "dead" only by quarantine is not evicted; a listed default tenant that is signed out or disabled is still evicted, since it cannot spend quota and the default slot must keep working. |
| Silence referee | `neverSilentWiring.ts`, wired in `server.ts` | The account the never-silent referee borrows for its one judgement call is never a listed account, and its swap-versus-engine-move choice and fallback engine skip listed accounts too. The count of signed-in accounts per engine it hands the judge as evidence is unfiltered. |
| Usage-limit room check | `server.ts` (`UsageLimitWatch.anotherAccountHasRoom`) | A listed account's room does not count, so the "usage has run out" notice is not suppressed by room the rescue may not use. |

On an agent with a messaging adapter (the pool choosers are built only then, as before this change), topic respawns, headless and interactive spawns and jobs reach one of the two spawn resolvers through `poolAccountForSpawn` or `codexHeadlessPlacement`, so respawns read the record too. Two lanes skip the resolvers and stay unfiltered by design: an `accountPin` lane (a re-login or a named-account request; an explicit pick) and the always-available token lane.

**Not filtered, on purpose.** An explicit pick is not overridden: the repair target (`targetAccountId`), an `accountPin`, a configured named internal-call login, and an explicit config home passed by a caller. The Codex device-limit referee picks an account for one check call through its own options and is unchanged, and so are the Antigravity boot, upgrade and retry canaries, which reserve an account for one short verification run rather than for work. Instar does not move a session that is already running on a listed account; moving off stays the pacing guard's job.

**Accepted as is.** (a) An account id is trusted to name the login in its config home, as every chooser already trusts it; a credential exchange that leaves another login in a slot is the credential layer's concern, not this gate's. (b) An operator edit landing in the seconds between an execute-time check and the kill can still let that one move through; the next choice honours the edit. (c) A restore that reports a different account than its source is pre-existing behaviour of the restore path and unchanged here. (d) The pool-aware throttle does not pass the configured `swapSoftThresholdPct` (it uses the default soft threshold), while the pinned resolver does; with a non-default threshold the two can disagree at the margin. That mismatch predates this change and is left as is; with exclusions it can admit work that then starts on the default login. (e) Each gate instance keeps its own last good read: the server's gate and the two feedback-triage gates can differ during an unreadable stretch if they last read the record at different times. (f) Feedback triage and readiness may reuse an account they already chose for up to their existing 60-second reuse window after an edit; the next selection reads the gate. (g) Antigravity fallback readiness is cached for 60 seconds by its existing helper, so a record edit can take up to a minute to change which fallback framework counts as ready; the Antigravity placement itself reads the gate on every call.

**Visible where accounts are listed.** `GET /subscription-pool` gives every account a `placementExcluded` field from the same gate, so an agent sees which accounts automatic choice skips without reading the file. It is `null` (unknown) on an agent without a messaging adapter, where the scheduler that holds the route's handle is not built. No dashboard change renders it yet.

Signal, not authority: the gate only reads the record. It adds one read-only field to an existing route, no write path and no new permission.

## Related work

```related-work-json
{
  "observedAt": "2026-12-20T10:19:25Z",
  "paths": [
    "src/core/QuotaAwareScheduler.ts",
    "src/core/UsageWallRescue.ts",
    "src/core/ProactiveSwapMonitor.ts",
    "src/core/ManualQuotaBalance.ts",
    "src/commands/antigravityWiring.ts",
    "src/feedback-factory/triage/FeedbackTriageAccountSelector.ts",
    "src/core/CredentialRebalancerPolicy.ts",
    "src/commands/server.ts"
  ],
  "keywords": [
    "placement exclusion",
    "exclusion record",
    "account placement",
    "spawnAccount",
    "codexSpawnAccount",
    "selectAccount"
  ],
  "semanticScope": "Every automatic choice of a subscription account for a session (spawn, respawn, reactive and proactive swap, wall rescue, default-slot repoint) skipping accounts the operator's record excludes.",
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the authoring agent (35 projects) searched for placement, exclusion, token pacing, subscription pool and account choice; two matched.",
      "locator": "evidence:authoring-agent/projects-2026-12-20T10:19Z",
      "matchCount": 2,
      "matches": [
        { "ref": "token-pacing", "decision": "extend", "reason": "The pacing project owns the operator's exclusion record and its guard; this change makes instar's own choosers honour the same record." },
        { "ref": "machine-stewardship", "decision": "set-aside", "reason": "Machine load and disk balance, not account choice." }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs at d162d95bde listed by name for placement, exclusion, quota-pacing, wall-rescue, account-choice, subscription and swap.",
      "locator": "repo:docs/specs",
      "matchCount": 4,
      "matches": [
        { "ref": "docs/specs/quota-pacing-account-choice.md", "decision": "extend", "reason": "Window-aware ranking stays the ranking; the gate is passed to it as its existing filter." },
        { "ref": "docs/specs/claude-reset-first-placement.eli16.md", "decision": "reuse", "reason": "Weekly-reset-first ordering is unchanged; excluded accounts are removed before ordering." },
        { "ref": "docs/specs/codex-spawn-wall-placement.eli16.md", "decision": "extend", "reason": "The Codex spawn resolver keeps its walled and fresh-reading rules and also skips excluded accounts." },
        { "ref": "docs/specs/proactive-default-account-swap.md", "decision": "extend", "reason": "The default-slot repoint keeps its rule and skips excluded targets." }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Open pull requests searched for placement exclusion, exclusion record, account placement, spawnAccount, codexSpawnAccount and selectAccount; four touch account placement or moves.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 4,
      "matches": [
        { "ref": "https://github.com/JKHeadley/instar/pull/4017", "decision": "set-aside", "reason": "Placement history log retention; no change to which account is chosen." },
        { "ref": "https://github.com/JKHeadley/instar/pull/3877", "decision": "set-aside", "reason": "Explicit account pin for Codex session refresh; an explicit pin is deliberately not filtered by this change." },
        { "ref": "https://github.com/JKHeadley/instar/pull/4394", "decision": "set-aside", "reason": "Resume proof before an account move; orthogonal to target eligibility." },
        { "ref": "https://github.com/JKHeadley/instar/pull/4118", "decision": "set-aside", "reason": "Conversation preservation on a proactive swap; orthogonal to target eligibility." }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "Closed pull requests since 2026-11-20 searched for placement, UsageWallRescue, spawn account and proactive swap.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Aclosed",
      "matchCount": 4,
      "matches": [
        { "ref": "https://github.com/JKHeadley/instar/pull/4139", "decision": "reuse", "reason": "Claude accounts fill in weekly reset order; kept, applied after exclusion." },
        { "ref": "https://github.com/JKHeadley/instar/pull/3408", "decision": "extend", "reason": "Window-aware account choice; the gate rides its existing filter option." },
        { "ref": "https://github.com/JKHeadley/instar/pull/4596", "decision": "reuse", "reason": "Fable window counted on a wall; unchanged." },
        { "ref": "https://github.com/JKHeadley/instar/pull/4050", "decision": "reuse", "reason": "Framework match at spawn and exact-target swap repair; unchanged, repair targets stay unfiltered." }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives on the authoring agent (3239 items) searched for placement, exclusion, token pacing, subscription pool and account choice.",
      "locator": "evidence:authoring-agent/initiatives-2026-12-20T10:19Z",
      "matchCount": 2,
      "matches": [
        { "ref": "feedback: Codex account placement favors the account whose quota resets latest, against token pacing intent", "decision": "set-aside", "reason": "Ordering among eligible accounts; this change only removes excluded accounts from eligibility." },
        { "ref": "subscription-auth-graduate", "decision": "set-aside", "reason": "Graduation of the pool capability; no account-eligibility rule." }
      ]
    }
  }
}
```

Smallest useful result: no automatic chooser places a session on an account the operator's record lists. Simpler routes considered: (a) filtering `subscriptionPool.list()` once for every chooser fails because the pool size also decides whether tagging happens at all (fewer than two usable accounts returns the default login, which may be the excluded account) and because a session's own source account must stay visible; (b) leaving it to the agent-side guard fails because the guard only moves sessions after the fact, so each spawn, respawn or swap can re-place a session on the excluded account and cost a move. If this step is held, the guard keeps working as today; nothing else depends on this change.

Existing code paths this change touches or relies on: `selectAccount`, `poolHeadroom` and `QuotaAwareScheduler` (`src/core/QuotaAwareScheduler.ts`), `rankAccounts` and its `filter` (`src/core/windowAwareChoice.ts`), `decideWindowAwarePlacement` (`src/core/windowAwarePlacement.ts`), `UsageWallRescue` (`src/core/UsageWallRescue.ts`), `selectRoutineCodexAccount` (`src/core/routineCodexPlacement.ts`), `ManualQuotaBalance` (`src/core/ManualQuotaBalance.ts`, wired in `src/server/routes.ts`), `ProactiveSwapMonitor` and `SwapAntiThrashEngine` (`src/core/ProactiveSwapMonitor.ts`, `src/core/SwapAntiThrash.ts`), the Antigravity placement wiring (`src/commands/antigravityWiring.ts`), and the resolver wiring in `src/commands/server.ts`. Parent standard: the agent's operator-instruction handling (Attributed Statements; Signal vs Authority). Change class: capability.

## Decision points touched

| Decision | Classification | Rationale |
|---|---|---|
| Whether an account may be chosen automatically, given an honoured record entry | invariant | basis: external-constraint; evidence: the record states whose quota must not be used, claimed from the operator with a named source; the code adds no judgment and can only narrow choice. Explicit picks (repair target, accountPin, explicit config home) stay unfiltered. |
| An unreadable record: last good read, else every account excluded | invariant | basis: irreversible-consequence; evidence: a session placed on a listed account spends quota that cannot be returned, while a held move or a default-login start recovers on the next good read; keeping the last good read removes the torn-write case from that trade. |
| Unsourced and malformed entries are not honoured; an unparseable expiry is honoured as standing | invariant | basis: enumerable-domain; evidence: the entry shape is closed; the source is the entry's authority, so without it there is no instruction, while a broken expiry still carries a sourced instruction and failing open on it would reopen the account; each kind is counted in the log line. |
| A proactive target that is excluded at execute time is refused, not re-selected | invariant | basis: external-constraint; evidence: the anti-thrash design forbids re-selecting at execute time (the checked target is the executed target); refusing keeps that rule and the record. |
| A failed resume returns to its own account without consulting the gate | invariant | basis: irreversible-consequence; evidence: the alternative is a fresh start that discards the conversation or no restart at all; returning a session to where it already was is not a new placement. |
| Login twins are matched by provider plus email; an unreadable pool list fails closed | invariant | basis: enumerable-domain; evidence: one subscription login is one provider and one email (the identity key manual balance already uses); the same email on another provider is a different subscription. |
| When a readable record lists every account with room, the throttle refuses non-critical work and admits critical work | invariant | basis: irreversible-consequence; evidence: admitting non-critical work would start it on the default login or a walled account, the first spending a listed account's quota; critical work is admitted because the agent's reachability floor never refuses it over account choice; the refusal reason names the record so the cause is visible. |
| While the record has never read cleanly, the throttle ignores the gate | invariant | basis: external-constraint; evidence: the documented posture for that state is "no automatic choice, new sessions start on the default login"; letting the throttle read the all-excluded answer would instead halt every spawn and job, a different and unannounced outcome. |
| When a start reaches placement and no other account qualifies, it still starts on the default login, with a warning | invariant | basis: external-constraint; evidence: placement never refuses a start that the throttle admitted (the existing "no account qualifies" outcome is the default login); the record narrows automatic choice and the warning makes the remaining case visible. |
| The "falls to an excluded default login" warning repeats at most once per 10 minutes per login (`DEFAULT_EXCLUDED_WARN_INTERVAL_MS`) | invariant | basis: external-constraint; evidence: room probes call the spawn resolver repeatedly, so an unbounded warning would flood the log; ten minutes keeps a persisting condition visible several times an hour, and the graduation criterion reads it with the same window. This is the change's only fixed limit; no other rate, count, size or threshold is added. |

## Multi-machine posture

- **Exclusion gate and record: machine-local, with a tracked follow-up <!-- tracked: CMT-5505 -->.** Account ids are the same on every machine of an agent, and each machine's choosers read the record in that machine's own state folder. This change does not replicate the record: the tooling that writes it writes it on each machine it runs on. On a machine without the file nothing is excluded there. A replicated home exists (`SubscriptionAccountMetaReplicatedStore`, behind `multiMachine.accountFollowMe`); moving the exclusion onto it is the follow-up named in Known gaps, owned by the token-pacing project <!-- tracked: CMT-5505 -->.
- **Log line and degradation report:** machine-local by nature; they carry no state.

## Known gaps

1. **Default-login start when nothing else qualifies.** This covers starts that reach placement; separately, when only listed accounts have room the pool-aware throttle refuses non-critical starts before placement runs (its existing "no placeable account" refusal, now naming the record), while critical starts are admitted and land on the default login. The Claude spawn resolver in `UsageWallRescue` steers off a listed default login whenever any other account qualifies, and warns when it cannot. Starts still land on the default login, which may be listed, in these cases: no other account qualifies; the default login's account is not yet known at boot, or changed since the resolver last refreshed it (the cached default account is refreshed on its own cadence, not on every credential change); the pinned resolver in `server.ts` returns no pick (it does not know the default account and does not warn); and the Codex resolver, pinning on or off, never steers off a listed default Codex login (it cannot tell which account the default Codex login is), so a null Codex pick lands there silently; the routine Codex path refuses instead. The default-slot repoint closes this only where it is live (see the wiring table). Owner: token-pacing project.
2. **The pool-wide view (`?scope=pool`) does not carry the flag.** The local `GET /subscription-pool` marks each account; the cross-machine fan-out shows each machine's own rows without it. Owner: token-pacing project.
3. **Two older account movers are outside the gate.** (a) An agent without a messaging adapter builds no spawn resolvers, scheduler or wall rescue (this predates the change), so its new sessions start on the default login whether or not it is listed; the choosers wired outside that block (throttle, internal-call picks, Antigravity placement, rebalancer, silence referee) still read the gate. (b) The legacy automatic quota migration (`SessionMigrator` through `AccountSwitcher`) identifies accounts by email rather than pool id and is not gated; it can switch the machine's login to a listed account. Gating it needs a provider-and-email mapping and care not to trigger its no-target branch; it is the next change <!-- tracked: CMT-5505 -->. Owner: token-pacing project.
4. **A respawn keeps its last account only under the proactive swap's line.** #4872, merged while this change was in review, lets a recreated session keep its previous account when the normal pick is at that line. The gate applies there too: a listed previous account is never kept, on either spawn resolver. In every other case a recreated session asks the picker again and skips listed accounts. Owner: token-pacing project.
5. **Record replication across machines.** See Multi-machine posture.
6. **Sessions already on a listed account are not moved by instar.** Exclusion applies to new choices; moving off remains the pacing guard's job.

The commitment that carries gaps 3 (b) and 5 (frozen excerpt from the authoring agent's registry, 2026-12-20):

> **CMT-5505** — "Gate the legacy account switcher (SessionMigrator through AccountSwitcher) on the account exclusion record, and move the record to a replicated store so every machine reads one copy, both with tests."

## Maturation plan

- **dark-window:** none. The feature is dark on every agent without a record: with no record every chooser behaves as today.
- **test-agent-live:** unit and integration tests drive the main choosers with a record in a temporary state folder; the remaining wiring is covered by source checks only (listed under Testing), and the dev-agent-live step is the first live run.
- **dev-agent-live:** the authoring agent's machines from release; read the `[placement-exclusions]` log line at boot and confirm the next spawn and swap avoid the listed account.
- **graduation criterion:** over 24 hours on development agents with a record listing at least one account: at least 20 tagged session starts or swaps occurred (so the check is not passed by absence), none of them on a listed account; on agents using the `UsageWallRescue` Claude resolver, every start on a listed default login falls within 10 minutes of a `falls to the default login` warning for that login, at a time when no other account had room (the pinned and Codex resolvers do not warn; see Known gap 1); the silent case is measured too: untagged session starts while the machine's default login resolved to a listed account are counted from the session records and the default-account resolution, and reported with the evaluation (that count is the size of Known gap 1, not a pass condition); and the pacing guard logs no move off a listed account caused by a new placement. The evidence is the swap ledger, the placement log and the server log, compared against the record's contents at each time.
- **fleet:** the next release after the graduation criterion is met on development agents; rollback is a revert of the wiring hunks (the server, the Antigravity wiring, the manual-balance route, and the two feedback-triage constructions in `AgentServer.ts` and `buildFeedbackTriage.ts`), or removing the record.
- **ladder:** not applicable: no feature flag (behaviour follows the presence of the operator record, on placement that already runs everywhere)

## Frontloaded Decisions

1. An unreadable record keeps the last good read; with none, it blocks automatic choice of every pool account (never falls back to ignoring the record).
2. Explicit picks are not filtered: repair target, accountPin, explicit config home.
3. Scope match is `session-placement` or a `-session-placement` suffix, so product code names no agent.
4. Malformed entries are counted and ignored; unsourced entries are counted and not honoured; an unparseable expiry is honoured as standing.
5. The record is read on every choice; the only memory is the last good read for the unreadable case.
6. A failed resume returns to its own account without consulting the gate.
7. Login twins are matched by provider plus email.

## Open questions

*(none)*

## Testing

`tests/unit/account-placement-exclusions.test.ts` covers:

- The reader: absent, honoured, standing, expired, malformed counted, unparseable expiry honoured, unsourced, other scopes skipped, unreadable with no good read, unreadable after a good read (last good kept, removing the file clears it), login twins (same provider only; a throwing pool list fails closed), an edit taking effect, no stateDir.
- Each chooser, that a listed account is never chosen while an eligible one still is: `selectAccount` (plain and window-aware); the throttle agreeing with `selectAccount`; `QuotaAwareScheduler` (new placement, reactive swap, no alternate, unreadable record moves nothing, proactive refusal, manual target refusal, failed-resume restore to its own account when that account is listed or the record unreadable); `UsageWallRescue` (spawn resolver, pinning-off default, a listed default with exactly one other usable account, the steer with `autoSwapOnRateLimit: false`, Codex resolver); `ProactiveSwapMonitor` (legacy, braked with a real anti-thrash engine, default-slot repoint target and trigger).
- `tests/integration/account-placement-exclusions-routes.test.ts`: a real pool, a real scheduler carrying a gate built as the server builds it, and the record in a temp state folder, driven over HTTP: no record marks nothing; a listed account and its login twin are marked and an edit shows on the next read; a record that never read cleanly marks every account.
- The credential rebalancer policy: a live listed default tenant is not evicted while a signed-out one is, a listed account is skipped as a wall-rescue donor, a listed walling tenant is not rescued, a listed account is not drained and a listed tenant is not a drain destination.
- The throttle reports `excludedOnly` when the record is the only reason nothing is placeable; `QuotaTracker` then refuses non-critical work naming the record and admits critical work.
- Production wiring by source checks: one gate in `server.ts`, passed to the silence referee, the scheduler, wall rescue, proactive monitor, pinned resolver, throttle (with its never-good bypass), internal Codex and Claude call pickers and Antigravity wiring (filters and the all-listed refusal); the manual-balance route and `ManualQuotaBalance` filter; the feedback-triage selector built with a gate in both places. Source checks cannot prove behaviour; the Antigravity closures, the throttle bypass, the manual-balance recheck and the triage filter have no behavioural test yet.

Removing the braked-path filter makes its test fail. Neighbouring suites run unchanged: usage-wall-rescue, usage-wall-rescue-model-window, codex-spawn-wall-placement, quota-aware-scheduler, proactive-swap-monitor, proactive-swap-production-wiring, swap-continuity-wiring.

Not yet covered: a server-boot test that reads a real record end to end. No live run has been made; the dev-agent-live step above is that run.
