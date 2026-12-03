---
title: "The server's own Claude calls — prompt transport, environment, and a pool-managed login"
slug: "internal-call-pool-login"
author: "echo (Subscription Management)"
status: "draft (decisions folded 3 Dec; under /spec-converge)"
parent-principle: "No Silent Degradation to Brittle Fallback"
eli16-overview: "docs/specs/internal-call-pool-login.eli16.md"
collaborators: "Engine (alert path, PR #4154), Identity (environment names, login order, isolation), Machine Stewardship (overrides to retire), Layered Summaries (FoldAudit proof)"
origin: "Chief of Staff decision f613b48d (2026-11-29), option A made a real Instar fix; CMT-2088"
---

# The server's own Claude calls

Code read on main 586714b5f (29 Nov), 71a3820434 (2 Dec) and eea5933c45 (3 Dec). Nothing built.
Real-CLI checks: §7. Identity's decisions (6fbd4044, 8990d553) are folded in; §2.2 keeps the
weighed alternatives as a record.

## Problem statement

The server makes its own Claude calls (gates, classifiers, watchdogs, summarizers, FoldAudit).
Most run `claude -p` with the server's environment, so they use whatever login the server process
inherited, usually the default `~/.claude`. Nothing manages that login: the subscription poller
and unattended relogin cover pool homes only.

Measured 2026-11-29:
- **M5:** default `~/.claude` read `loggedIn false`; PromptGate ran 1194 calls with 1101 errors in
  seven days. All nine M5 pool homes worked at the same time.
- **Laptop:** default was an unmanaged login on one account; working, heading for the same lapse.
- **Pool-only agents:** every plain call fails "Not logged in" (Layered Summaries Finding B:
  FoldAudit cannot run).
- Separately, the prompt travels in argv, so it shows in the process list and in thrown error text,
  and a prompt starting with "-" fails outright (§7).

**Stopgap today:** Machine Stewardship gives the server process alone a `CLAUDE_CONFIG_DIR`
pointing at a pool home (M5, Laptop, Mama). It sits outside Instar's config, a new machine doesn't
get it, and it doesn't follow the pool when that account fills up or signs out.

## Parent standards

- **No Silent Degradation to Brittle Fallback** (parent): today an internal call silently rides an
  unmanaged login and fails as "Not logged in" with no owner. After this, the login is the managed
  pool's, a failure marks that account for repair, and the readback says which login is in use.
- **Structure > Willpower:** the stopgap is a per-machine hand edit someone must remember; this
  moves it into the resolver, with a lint that fails CI on a new launch that skips it (§2.3).
- **Subscription-by-default** (`selectIntelligenceProvider`'s rule, and Justin's message 152316):
  no path here spends a metered key (§2.2).
- **Verify the State, Not Its Symbol:** §4 retires the stopgap on per-component readback plus real
  call outcomes, not on one pick.

Three PRs. A does not wait for B or C.

## Proposed design

### 1A. Prompt transport and failure text (PR A)

Both launch paths: `ClaudeCliIntelligenceProvider.evaluate` (non-hardened) and anthropic-headless
`oneShotCompletion`.
- Keep `-p`; drop the prompt from argv; write it on stdin behind `guardChildStdin`. Tools, MCP,
  working folder and turn limit unchanged (Identity 51332853).
- The thrown error never carries the command line (today `evaluate` throws "Command failed:
  <command line>" and callers copy it). Fixing it where it is thrown covers every consumer (§7).
- stderr is kept (the rate-limit classifier needs it), but prompt text echoed in it is cut before
  throwing. The echo is confirmed (§7).
- **No new size cap.** Moving to stdin removes the OS argv limit; PR A adds no byte ceiling of its
  own. Prompt size stays bounded by each caller's existing input budget and the model's context
  limit, and an oversize prompt fails with the CLI's own error, scrubbed as above.
- PR #4154 merged 30 Nov (e3cfea31); PR A is based on main after it.
- Tests, both classes: prompt absent from argv; Identity bb62ce85's fabricated sign-in label and
  expected-email sentinel absent from argv and the thrown error, including timeout, non-zero exit,
  stderr echo and abort; prompts starting "/" and "-"; a prompt over the OS argv limit succeeds; a
  child that exits before reading. Fake-claude tests that read argv are updated, not deleted.
- Status: a draft patch exists (untested, uncompiled); its bytes were handed to Layered Summaries
  on 2 Dec, held on a local branch with push controls kept.

### 1B. Environment (PR B) — names decided by Identity (8990d553, relayed by the Chief 6b64664f, 3 Dec 11:47)

- One **positive allowlist** for the child environment, shared by the hardened and plain paths. It
  drops the blanket `ANTHROPIC_` prefix, which changes the hardened path too.
- **Never inherited** (removed even if present in the server's environment): `ANTHROPIC_API_KEY`,
  `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK`,
  `CLAUDE_CODE_USE_VERTEX`, and ambient AWS/GCP credential and provider settings. My expansion of
  "ambient AWS/GCP" into names is `AWS_*`, `GOOGLE_APPLICATION_CREDENTIALS`, `CLOUDSDK_*`,
  `GCLOUD_*`, `ANTHROPIC_VERTEX_*`, `ANTHROPIC_BEDROCK_*`; Identity confirms it at code review.
  Because the list is a positive allowlist, any name not on it is dropped anyway; the never-inherited
  list is the test oracle, one unit test per name.
- **Injected only:** the values the resolver selected (§2.2): the chosen account's
  `CLAUDE_CONFIG_DIR`, or the configured subscription oauth-token via the existing
  `applyClaudeChildAuth` (it already passes only an oauth-token, never an API key).
- **Proxy:** an existing approved host route may pass `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and
  lowercase `http_proxy`, `https_proxy`, `no_proxy`, and only where the host already sets them.
  Identity approved the names, not any new proxy endpoint: the code passes through what the server
  already has and never sets or adds a proxy value.
- `oneShotCompletion`'s own credential, base URL and config-dir sets stay.
- Rollout evidence: variable names and auth mode per machine only, no values, no credential access
  (Identity 51332853).

### 2. Login from the pool (PR C)

#### 2.1 What exists
- `applyClaudeReviewerLogin` (src/core/claudeChildAuth.ts): hardened reviewer calls already take a
  pool login; server.ts wires `configureClaudeReviewerLogin(() => pinnedAccount({ shadow: false })?.configHome ?? null)`,
  or `wallRescue.spawnAccount` when pinning is off. Key or inherited `CLAUDE_CONFIG_DIR` wins; no
  pick fails closed.
- The plain branch copies `process.env` and adds only `applyClaudeChildAuth`: no pool pick. Same for
  `oneShotCompletion`, `ProjectRoundExecution` and `contextBudgetSentinelBoot`'s adapter suite.
- `applyClaudeChildAuth` passes the configured sign-in key only when it is an oauth-token
  (subscription); a pay-per-call API key is never handed to internal children
  (spec cloud-key-internal-calls).
- `selectIntelligenceProvider`: metered API mode needs `intelligenceProvider: "anthropic-api"` AND
  `intelligenceProviderConfirmed: true`; otherwise Claude CLI.
- `reportClaudeCallOutcome(outcome, { configHome, source })` + `InternalCallLoginHealth` (PR #4154,
  merged): the only alert path.

#### 2.2 Which login wins — decided by Identity (6fbd4044, 3 Dec 08:15, relayed by the Chief f21d2b41)
Identity's words: "v2, FoldAudit-only first, with written approval for metered key, named/pool
eligibility and explicitly approved inherited fallback that cannot bypass quota/drain. Strip ambient
Anthropic credentials/base URL and alternate provider flags/credentials; inject selected values
only, keep named approved proxy routing." Detailed conditions: Identity 8990d553; names only.

The build:
- **Scope: FoldAudit only.** The resolver applies when `attribution.component === 'FoldAudit'`
  (src/monitoring/foldAudit.ts:102). Every other plain call keeps today's behaviour. Widening is a
  later, separately reviewed change.
- **Resolver order for FoldAudit:** configured subscription oauth-token (cloud-key agents
  unchanged) > `sessions.internalCallLogin.account` (a named pool account, if the pool reads it
  usable) > pool pick (the one sessions get) > approved inherited fallback > fail.
- **Subscription accounts only.** A metered API key needs retrievable, authenticated, written
  approval from Justin covering local API charges for FoldAudit (or an explicit grant that includes
  it) and the machine; a configured key, the `intelligenceProviderConfirmed` opt-in, or a general
  work approval is not enough. Justin's standing rule: paid API tokens are never spent on a local
  machine without his written approval (message 152316, 30 Nov). No such approval exists, so:
  - the Claude CLI path never receives an API key (already true; a test pins it);
  - if the shared provider is the metered one (`apiModeActive`), FoldAudit does not call it. It
    records a skipped audit with reason `metered-not-approved` through FoldAudit's existing
    skip/outcome log, and reports it once per boot through `reportClaudeCallOutcome`'s
    episode, never per call;
  - no approval field is added in PR C. If Justin ever approves, its message ID or approval receipt
    is cited in this spec and the decision record (never a value), and enabling it is a separate,
    reviewed change.
- **Inherited fallback** is off unless explicitly approved for a machine
  (`sessions.internalCallLogin.inheritedFallback: true`, no `migrateConfig` default; the PR that
  sets it on a machine cites the approval). Even when on, it is used only if the inherited
  `CLAUDE_CONFIG_DIR` resolves to a pool account the pool currently reads usable: not at its quota
  wall, not being drained, not signed out, not "unavailable". Otherwise the call fails and is
  reported with `configHome: null`. It can never get around quota or drain.
- "Usable" is the same predicate session placement uses (the pool's own read, CMT-2091's swap line
  included); this spec adds no second definition.
- Rename `configureClaudeReviewerLogin` → `configureClaudeInternalLogin` (old name aliased one
  release), `applyClaudeReviewerLogin` → `applyClaudeInternalLogin`. Reviewer calls keep their
  fail-closed rule unchanged.
- The resolver throwing is treated as "no pick".
- Volume: FoldAudit runs per fold, a few dozen calls a day per machine; small next to sessions.

Weighed and not chosen (record):

| | v1 (29 Nov) | v2 (2 Dec, chosen with Identity's conditions) |
|---|---|---|
| Order | key > inherited `CLAUDE_CONFIG_DIR` > pool pick | key > named account > pool pick > approved inherited fallback |
| No usable pick | the call fails; no fallback | fails, unless an approved fallback lands on a usable pool account |
| Stopgap overrides | keep winning; retire by hand | lose to the pool for FoldAudit; retired per §4 only once every component is covered |
| Breadth | — | plain-wide was weighed; FoldAudit-only chosen (CoS f2c3575f) |

#### 2.3 Coverage
- In PR C: the plain `evaluate` branch when the component is FoldAudit, including the tier-pinned
  call through `foldWiringHelpers.ts:89` (pinnedFramework, 'fast'). The proof runs that exact call
  through the router (Layered Summaries 05644ca1, 537bc337).
- Not in PR C: other components, `oneShotCompletion`, `ProjectRoundExecution`, the context-budget
  sentinel suite, `PipeSessionSpawner`, `TelegramLifeline`, `agenticSessionHeadless`. They are
  listed so the widening step has its inventory.
- `claude-spawn-auth-class.test.ts` is extended: the FoldAudit path takes the internal login; every
  other launch states it does not yet.
- Pick cost: the pick reads the pool's in-memory state (no I/O) once per FoldAudit call; no cache.

### 3. Alarms (PR C)
- Signed out or expired: `reportClaudeCallOutcome` with the config home; never a second alert path.
- An `expired`/`signed-out` outcome from a pool home marks that account `needs-reauth` through the
  existing pool path, which starts unattended relogin; the next call picks another account (Engine
  left this to us, 30 Nov 01:06). From `configHome: null` it only raises the episode.
- These are existing self-heal paths (relogin, re-pick); PR C adds no new watcher and no new notice
  source. Notices stay on #4154's once-per-episode rule.
- A Mac at its login window reads every pool login 'unavailable'. The pick skips such a home, and the
  outcome says "this Mac is locked", not "signed out". No auto-login or anything that weakens a lock
  without Justin's explicit yes (CoS eed2f5e2). No non-keychain credential route (CoS 9a785601).
- Out of PR C: the login end-date warning reader and the hourly default-login probe. They belong to
  the dead-login recurrence work (CMT-2054), which already owns end dates.

### 4. Readback and retiring the stopgap
- `GET /subscription-pool/internal-login` → `{ components: { FoldAudit: { source:
  'key'|'named'|'pool'|'inherited'|'none', accountId|null, configHome|null, skippedReason|null,
  lastOutcome, lastOutcomeAt } }, other: 'inherited' }`. Paths and ids only, never credential text.
  `?scope=pool` merges every machine. One boot log line: `Internal-call login (FoldAudit): <source>
  <account|-> (<reason>)`. CLAUDE.md template gets a Registry-First row.
- **The stopgap overrides stay after PR C.** Every non-FoldAudit call still uses the inherited
  login, so removing an override would break PromptGate and the rest. Retirement waits for the
  widening step, and then needs, per machine: the readback showing `pool`/`named` for every
  component that makes calls, and at least one successful real call per component recorded in
  `lastOutcome` after the widening shipped. A readback alone, or one component's success, is not
  enough. Stewardship then removes the override at the next planned restart, Laptop, then M5, then
  Mama, each verified before the next.

### 5. Proof and isolation (held)
Identity (30 Nov 01:22): no option approved until isolation and behaviour are demonstrated; a
dedicated fixture identity and keychain is preferred. No real-keychain access from a private HOME;
the CMT-2084 locator rule is not built (Identity 5a5d76b0). PR C's tests use fixture homes only.

### 6. Tests (in addition to 1A)
- Unit: resolver order, both sides of every boundary; named account at its wall, drained, signed
  out or unavailable falls to the pick with the reason; reviewer calls keep fail-closed; resolver
  throw → "no pick"; a non-FoldAudit component is untouched.
- Unit (1B): each never-inherited name is absent from the child env when set in the parent; proxy
  names pass only when already present and are never added; only the selected values are injected.
- Unit: the CLI path never receives an API key; with `apiModeActive`, FoldAudit skips with
  `metered-not-approved` and reports once.
- Unit: inherited fallback off by default; when on, refused for an account at its wall, being
  drained, signed out, unavailable, or not in the pool.
- Unit: `expired` from a pool home marks needs-reauth; from `null` only the episode.
- Integration: readback returns the live FoldAudit pick, pool-scoped, never credential text.
- E2E: a server with a pool and a signed-out default runs a FoldAudit call that succeeds on the pool
  home, and the readback says so; with no usable account it fails and raises the episode.
- Wiring: the tier-pinned FoldAudit call through `foldWiringHelpers` takes the pool login; the lint
  scan fails CI if a new `claude -p` launch neither takes the internal login nor declares why.

### 7. Real-CLI checks (30 Nov 00:2x PT, CLI 2.1.332, Laptop, 14 small calls with harmless text)
- argv vs stdin with evaluate's flags: plain and "/"-leading prompts answer the same. A prompt
  starting "-" or "---" FAILS on argv ("unknown option", stderr repeats the prompt) and works on
  stdin.
- `/cost extra words` runs the built-in command both ways (no model call). Pre-existing, unchanged
  by PR A. Separate item.
- Error text kept elsewhere: about 81 `message.slice` sites; fixing at the throw covers them.
  foldAudit keeps 200 characters in memory, but `foldShadowLog.codesOnly` drops them before the row
  is written.

## Multi-machine posture

- Resolver choice and FoldAudit's internal-login state: machine-local, because each machine signs in
  its own pool homes.
  machine-local-justification: physical-credential-locality
- Readback: unified on read via `?scope=pool` (merged across machines), the pool's existing
  proxied-read path.
- `sessions.internalCallLogin.*` config: per machine by design, because the fallback approval is for
  a machine (Identity 8990d553 names "the machine").
  machine-local-justification: physical-credential-locality
- Alarms: through #4154's existing episode path, which already handles one-voice delivery.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Never-inherited env names | invariant | basis: external-constraint; evidence: Identity 8990d553 names them; a stray credential variable changes which account or provider is billed |
| Metered key refused for FoldAudit without written approval | invariant | basis: external-constraint; evidence: Justin's message 152316 and Identity 8990d553 |
| Resolver order (key > named > pool > approved fallback > fail) | invariant | basis: external-constraint; evidence: Identity 6fbd4044 decided the order |
| Which pool account is "usable" | judgment-candidate | reuses the pool's existing placement judgment (floor: skip at-wall, drained, signed-out, unavailable; arbiter: the pool's read); adds no new rule |
| Expired outcome from a pool home → needs-reauth | invariant | basis: enumerable-domain; evidence: outcome is from #4154's closed outcome set; the action is the pool's existing repair |
| Stopgap retirement | judgment-candidate | floor: readback pool/named for every component + one real success per component; arbiter: Stewardship at a planned restart |

fixed-limits: none (PR A's former 10 MB cap was removed).

## Frontloaded Decisions

1. Login order, breadth, metered rule, fallback rule, env names: Identity (6fbd4044, 8990d553).
2. FoldAudit with a metered shared provider: skip and report once (`metered-not-approved`).
3. Pick cost: in-memory read per FoldAudit call, no cache (FoldAudit volume is small).
4. The three extra launch sites (`PipeSessionSpawner`, `TelegramLifeline`,
   `agenticSessionHeadless`): out of PR C, inventoried for the widening step.
5. Base: main after #4154 (merged 30 Nov).
6. `evaluate`'s reject text: fixed where it is thrown, so every consumer that stores it gets the
   scrubbed text.
7. End-date reader and hourly default-login probe: moved to CMT-2054.
8. Stopgap overrides stay until the widening step meets §4's conditions.

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T19:55:00Z",
  "paths": [
    "src/core/claudeChildAuth.ts",
    "src/core/ClaudeCliIntelligenceProvider.ts",
    "src/core/selectIntelligenceProvider.ts",
    "src/monitoring/foldAudit.ts"
  ],
  "keywords": [
    "internal-call login",
    "claudeChildAuth",
    "FoldAudit",
    "InternalCallLoginHealth",
    "metered"
  ],
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "partial",
      "evidence": "GET /projects on the Laptop filtered for internal/foldaudit/login: no match",
      "locator": "evidence:laptop-projects-20261203",
      "limit": "Laptop's project registry only; Studio-held projects not read",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "docs/specs listing filtered for internal/fold/child-auth",
      "locator": "repo:docs/specs",
      "matchCount": 1,
      "matches": [
        {
          "ref": "repo:docs/specs/cloud-key-internal-calls.md",
          "decision": "extend",
          "reason": "Its applyClaudeChildAuth (oauth-token only, never an API key) is the first rung of this resolver; reused unchanged"
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state open search claudeChildAuth/internal-call/FoldAudit/InternalCallLoginHealth",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 1,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3648",
          "decision": "set-aside",
          "reason": "Keychain writes over stdin; same no-argv principle, different code path"
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state merged since 2026-11-26",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4154",
          "decision": "reuse",
          "reason": "reportClaudeCallOutcome + InternalCallLoginHealth are the only alert path"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3904",
          "decision": "reuse",
          "reason": "Gates already avoid signed-out frameworks; FoldAudit outcome classes come from it"
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4139",
          "decision": "reuse",
          "reason": "Placement order is the pool pick this resolver uses"
        }
      ]
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "CMT-2088, CMT-2054, CMT-2091 commitments read on the Laptop",
      "locator": "evidence:laptop-commitments-20261203",
      "limit": "Commitments only; Studio project map not read",
      "matchCount": 1,
      "matches": [
        {
          "ref": "evidence:CMT-2054",
          "decision": "extend",
          "reason": "Owns login end dates and the default-login probe, moved out of PR C"
        }
      ]
    }
  }
}
```

## Open questions

*(none)*

## Dates
- Work time for PR C: about 2 working days (resolver, FoldAudit wiring, readback route, alarm
  wiring, three test tiers).
- PR C (FoldAudit-only): Fri 4 Dec 18:00 PT, provided the Chief approves this spec by Fri 09:00 PT;
  each hour later moves it an hour.
- PR B: names are in; it can go with PR C. PR A follows Layered Summaries' evaluation of the draft
  patch.
