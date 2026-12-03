---
title: "The server's own Claude calls — prompt transport, environment, and a pool-managed login"
slug: "internal-call-pool-login"
author: "echo (Subscription Management)"
status: "draft v3 (round-1 review folded; under /spec-converge)"
parent-principle: "No Silent Degradation to Brittle Fallback"
eli16-overview: "docs/specs/internal-call-pool-login.eli16.md"
collaborators: "Engine (alert path, PR #4154), Identity (environment names, login order, isolation), Machine Stewardship (overrides to retire), Layered Summaries (FoldAudit proof)"
origin: "Chief of Staff decision f613b48d (2026-11-29), option A made a real Instar fix; CMT-2088"
---

# The server's own Claude calls

Code read on main 586714b5f (29 Nov), 71a3820434 (2 Dec) and eea5933c45 (3 Dec). Nothing built.
Real-CLI checks: §7. Identity's decisions (6fbd4044, 8990d553) are folded in.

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
- The prompt travels in argv, so a prompt starting with "-" fails outright, and the CLI echoes the
  prompt in stderr, which reaches thrown error text (§7).

**Stopgap today:** Machine Stewardship gives the server process alone a `CLAUDE_CONFIG_DIR`
pointing at a pool home (M5, Laptop, Mama). It sits outside Instar's config, a new machine doesn't
get it, and it doesn't follow the pool when that account fills up or signs out.

**What PR C does and does not fix.** PR C moves FoldAudit onto the pool (Identity chose
FoldAudit-only first). PromptGate and every other internal call stay on the inherited login until
the widening step (§8), which has an owner and a date. Until then the stopgap stays, and #4154
makes a dead inherited login loud rather than silent.

## Parent standards

- **No Silent Degradation to Brittle Fallback** (parent, STANDARDS-REGISTRY.md): today an internal
  call silently rides an unmanaged login. After this, FoldAudit's login is the managed pool's, a
  dead pool login is re-read and repaired by the pool, and the readback says which login served
  each call.
- **Structure > Willpower:** the stopgap is a per-machine hand edit; the resolver and a CI lint
  replace remembering it (§2.3).
- **Subscription only:** the server already refuses metered API mode (server.ts, path-constraints
  Rule 2) and Justin's rule is no paid tokens on a local machine without his written approval
  (message 152316). §1B and §2.2 close the two remaining ways an API key could reach a child.
- **Self-Heal Before Notify:** a dead pool home goes to the pool's own re-read and relogin first
  (§3).
- **Verify the State, Not Its Symbol:** §4 retires the stopgap on counted real outcomes per launch
  site, not on one pick.

Three PRs. A does not wait for B or C.

## Proposed design

### 1A. Prompt transport and failure text (PR A)

Both launch paths: `ClaudeCliIntelligenceProvider.evaluate` (both branches) and anthropic-headless
`oneShotCompletion`.
- Keep `-p`; drop the prompt from argv; write it on stdin behind `guardChildStdin` (EPIPE from a
  child that exits early is already handled, pipeErrorGuard.ts:27). Tools, MCP, working folder and
  turn limit unchanged (Identity 51332853).
- `describeExecFailure` already drops the command line from the thrown error
  (ClaudeCliIntelligenceProvider.ts:220-228). What still leaks is the stderr slice, which can echo
  the prompt. PR A classifies stdout and stderr inside the launcher (rate-limit, auth outcome,
  other) and throws a fixed diagnostic: category and exit status, no child text. The rate-limit
  classifier reads the raw streams before the throw, so it loses nothing.
- **No new size cap.** stdin removes the OS argv limit. A prompt larger than the old argv limit
  writes one signal-only log line with its size (no content); nothing is refused. Prompt size stays
  bounded by each caller's own input and the model's context limit; FoldAudit's is bounded
  (foldAudit.ts:69-71).
- Base: main after PR #4154 (merged 30 Nov, e3cfea31).
- Tests, both classes: prompt absent from argv; Identity bb62ce85's fabricated sign-in label and
  expected-email sentinel absent from argv and the thrown error, including timeout, non-zero exit,
  partial and full stderr echo, abort, and the two recorded auth responses; prompts starting "/" and
  "-"; a prompt over the OS argv limit succeeds and logs its size; a child that exits before reading.
  Fake-claude tests that read argv are updated, not deleted.
- Owner: echo. A draft patch exists (untested); Layered Summaries is evaluating it. PR A opens with
  PR C if their evaluation is in by Fri 4 Dec 09:00 PT; otherwise CMT-2088 carries PR A's new date,
  set that morning.

### 1B. Environment (PR B) — names decided by Identity (8990d553, relayed by the Chief 6b64664f)

- **One positive allowlist** for both `evaluate` branches: `PATH`, `HOME`, `USER`, `LOGNAME`,
  `SHELL`, `LANG`, `TERM`, `TMPDIR`, `TZ`, `NODE_EXTRA_CA_CERTS`, `SSL_CERT_FILE`, `SSL_CERT_DIR`,
  `CLAUDE_CONFIG_DIR`, `XDG_CONFIG_HOME`, `XDG_CACHE_HOME`, `XDG_DATA_HOME`, the `LC_` prefix, and
  the proxy names below. This is today's hardened set (ClaudeCliIntelligenceProvider.ts:51-56)
  minus its `ANTHROPIC_` prefix.
- **Dropping the `ANTHROPIC_` prefix reverses a recorded property**: the hardened path kept it to
  preserve an operator's own `ANTHROPIC_BASE_URL` gateway set in the environment. Identity 8990d553
  decides it: the base URL is stripped from the inherited environment. A base URL the operator
  configured in Instar (`sessions.credentials.anthropic.baseUrl`) still reaches the child through
  `applyClaudeChildAuth`, because it is a selected value, not an ambient one. Before rollout,
  Stewardship lists which machines set `ANTHROPIC_BASE_URL` in the server's environment (names
  only); any that do are moved to the configured field first.
- **Never inherited** (test oracle, one test per name; the allowlist already drops them):
  `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_BASE_URL`,
  `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, and ambient AWS/GCP credential and provider
  settings, tested by one example name each: `AWS_ACCESS_KEY_ID`, `AWS_PROFILE`,
  `GOOGLE_APPLICATION_CREDENTIALS`, `CLOUDSDK_CORE_PROJECT`, `ANTHROPIC_VERTEX_PROJECT_ID`. Identity
  confirms the example names at code review.
- **Order:** strip to the allowlist first, then inject selected values. Injection is
  `applyClaudeChildAuth` (configured oauth-token and configured base URL, never an API key) and, for
  FoldAudit only, the resolver's `CLAUDE_CONFIG_DIR` (§2.2).
- **Non-FoldAudit calls keep the inherited `CLAUDE_CONFIG_DIR`, `HOME` and `XDG_*`** until the
  widening step: these are on the allowlist, so the stopgap keeps working for PromptGate and the
  rest. A test pins it.
- **Proxy:** `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and lowercase `http_proxy`, `https_proxy`,
  `no_proxy` pass through only when the server already has them. Identity approved the names, not
  any new endpoint: the code never sets or adds a proxy value.
- **`oneShotCompletion`:** today its config reads `ANTHROPIC_API_KEY` from the server's environment
  (anthropic-headless config `configFromEnv`) and puts it back on the child when no oauth-token is
  configured. PR B stops that read in production: the credential comes only from what the caller
  passes explicitly (the configured oauth-token). Callers that need a key pass it by name; the build
  lists every caller in the PR. A test with `ANTHROPIC_API_KEY` in the parent environment asserts it
  never reaches the child.
- **Rollback lever:** `intelligence.childEnvAllowlist.enabled` (default true, read per call,
  PATCH-able). Off restores today's environment copy.
- Rollout evidence: variable names and auth mode per machine only, no values (Identity 51332853).

### 2. FoldAudit's login from the pool (PR C)

#### 2.1 What exists
- `applyClaudeReviewerLogin` (claudeChildAuth.ts): hardened reviewer calls take
  `pinnedAccount`/`wallRescue.spawnAccount`. Those return null on purpose to mean "use the default"
  (fewer than two usable accounts, pinning off, stale readings: UsageWallRescue.ts:83, 690-695), and
  an inherited `CLAUDE_CONFIG_DIR` wins (claudeChildAuth.ts:85). Reviewer calls stay exactly as
  they are.
- `pickInternalCallAccount(accounts, framework)` (SubscriptionPool.ts:381): the internal-call picker
  Codex calls already use. Only `active`, locally executable, no identity drift, a live reading
  below 100% on every window; most room first (Codex: soonest weekly reset). Null means none.
- `applyClaudeChildAuth` passes the configured sign-in key only when it is an oauth-token, plus the
  configured base URL; a pay-per-call key is never handed to internal children.
- `reportClaudeCallOutcome` + `InternalCallLoginHealth` (PR #4154, merged): the alert path. Its
  outcome set is closed (`ok`, `rejected`, `no-auth`, `expired`, `signed-out`).
- A FoldAudit call may instead be served by `AnthropicSubscriptionRouter`'s
  `InteractivePoolIntelligenceProvider` when `intelligence.subscriptionPath` routes it there
  (intelligenceProviderFactory.ts:179). That path never runs `claude -p` and already uses pool
  sessions; PR C does not change it (§2.3).

#### 2.2 The resolver — decided by Identity (6fbd4044, 8990d553)
Identity's words: "v2, FoldAudit-only first, with written approval for metered key, named/pool
eligibility and explicitly approved inherited fallback that cannot bypass quota/drain. Strip ambient
Anthropic credentials/base URL and alternate provider flags/credentials; inject selected values
only, keep named approved proxy routing."

- **Which calls:** FoldAudit only. The marker is a module-private symbol option that only
  `foldPinnedIntelligence` sets for the audit call, not `attribution.component`, which any caller
  can write. A lint fails CI if the symbol is imported outside the fold-audit wiring.
- **How FoldAudit launches:** the hardened reviewer launch with no tools (`--tools ''`,
  `--strict-mcp-config`, empty scratch working folder, allowlisted environment). FoldAudit prompts
  carry conversation text, and a pool home's own settings must not grant that text tools, hooks or
  MCP servers.
- **Order:**
  1. a configured subscription oauth-token (cloud-key agents unchanged, with their configured base
     URL);
  2. `sessions.internalCallLogin.account`, a named pool account, if it passes the eligibility
     predicate; absent means this step is skipped;
  3. `pickInternalCallAccount(accounts, 'claude-code')`;
  4. none: **the child is not started.**
- **Eligibility** is one exported predicate, extracted from `pickInternalCallAccount`'s filter, used
  by steps 2 and 3: active, locally executable, no identity drift, a fresh reading, not walled on
  any window, and not an account the pool reads `unavailable` (a locked Mac). "Cannot bypass quota
  or drain" is this predicate: a walled or draining account is never chosen. When CMT-2091's swap
  line ships, it joins the same predicate.
- **The inherited `CLAUDE_CONFIG_DIR` is always removed** on the FoldAudit path before the selected
  one is set, so the stopgap or a default login never serves a FoldAudit call.
- **No inherited fallback.** Identity allowed one if explicitly approved. With step 3 in place, any
  inherited home that is a usable pool account is already reachable, so a fallback would only add a
  way to use a login the pool does not vouch for. It is not built.
- **When nothing qualifies:** FoldAudit records `no-judge` with a fixed reason (`no-usable-account`,
  `mac-locked`) in its existing outcome log, and the fold is declined, as it is today when the judge
  fails. This is not sent through `reportClaudeCallOutcome`, whose `configHome: null` means "the
  default login" and would raise a false alarm (for example, in the boot window before the first
  reading). The readback shows the reason.
- **Metered keys:** none can reach this path. The server refuses API mode, the allowlist strips
  `ANTHROPIC_API_KEY`, `applyClaudeChildAuth` passes only an oauth-token, and §1B closes
  `oneShotCompletion`'s environment read. Using a metered key needs Justin's retrievable, written
  approval covering local API charges for FoldAudit and the machine; a configured key, an opt-in
  flag or a general work approval is not enough (Identity 8990d553). None exists, so nothing here
  adds a key path. If one is ever given, its message ID is cited here and enabling it is a separate,
  reviewed change.
- **Pick cost:** an in-memory read of the pool list per FoldAudit call (a few dozen a day per
  machine); no shadow placement row; no cache.
- **Rollback lever:** `sessions.internalCallLogin.enabled` (default true, read per call,
  PATCH-able). Off restores today's FoldAudit launch.
- Reviewer calls, `configureClaudeReviewerLogin` and `applyClaudeReviewerLogin` are unchanged; PR C
  adds `applyFoldAuditLogin` beside them. No rename.

Weighed and not chosen (record): v1's order (key > inherited > pool pick, fail when no pick), which
keeps the stopgaps load-bearing; plain calls everywhere at once (CoS f2c3575f chose FoldAudit-only);
an approved inherited fallback (above).

#### 2.3 Coverage
- **In PR C:** FoldAudit's `claude -p` launch, including the tier-pinned call through
  `foldWiringHelpers.ts:89` (pinnedFramework, 'fast'). The proof runs that exact call through the
  router (Layered Summaries 05644ca1, 537bc337).
- **Unchanged by PR C:** FoldAudit served by the router's interactive pool provider. It already runs
  on pool sessions; the readback records it as `router-pool` with the account that provider reports,
  or `unknown`.
- **Inventory for the widening step** (inherit the stopgap until then): every other plain `evaluate`
  component (PromptGate first), `oneShotCompletion`, `ProjectRoundExecution`, the context-budget
  sentinel suite, `PipeSessionSpawner`, `TelegramLifeline`, `agenticSessionHeadless`.
- `claude-spawn-auth-class.test.ts` is extended, and a lint fails CI on a new `claude -p` launch
  that neither takes a resolver nor carries the marker `// internal-login: deferred(<reason>)`.

### 3. When a pool login fails (PR C)
- A FoldAudit call on a resolver-chosen pool home that comes back `no-auth`, `expired` or `rejected`
  asks the poller to re-read that account now (`requestRead`, debounced, overlap-guarded). The
  poller's existing check decides; if it confirms, its existing `markNeedsReauth` marks the account
  and unattended relogin starts. No new marking path, and nothing is marked on one call's word, so a
  wrong read cannot loop healthy accounts through relogin. A locked Mac reads `unavailable` and is
  not marked (CoS eed2f5e2: nothing weakens a lock without Justin's explicit yes).
- The next FoldAudit call picks another eligible account.
- **Notices:** for resolver-chosen pool homes, `InternalCallLoginHealth` stays quiet. The pool's own
  relogin path owns that account and already tells the operator if relogin stops or fails. The
  default-login path keeps #4154's behaviour unchanged. PR C adds no watcher and no notice source.
- Calls still on the inherited login (everything except FoldAudit) are unchanged and keep #4154's
  alarm.

### 4. Readback and retiring the stopgap
- `GET /subscription-pool/internal-login`, behind the standard Bearer check, registered before
  `GET /subscription-pool/:id`. Per launch site, the last completed call: `{ source:
  'key'|'named'|'pool'|'router-pool'|'inherited'|'none'|'unknown', accountId|null, configHome|null,
  outcome, at, skippedReason|null, ok24h, authFailures24h }`. Rows are written from the completed
  call itself, so a later pick never relabels an earlier outcome. `outcome` is #4154's closed set;
  `skippedReason` is the fixed list in §2.2. Never credential text.
- `?scope=pool`: a new fan-out to each peer's `/subscription-pool/internal-login` through
  `PoolPollCache.fetchPeer`, with a per-peer timeout. A peer on an older version (404) shows
  `not-supported`; a peer that doesn't answer shows `failed`. Peer rows carry no `configHome`: config
  homes never cross machines (SubscriptionPool.ts:15-20).
- One boot log line: `Internal-call login (FoldAudit): <source> <account|-> (<reason>)`.
- CLAUDE.md: a Registry-First row in both template tables (templates.ts:1438, 1496), with the
  `migrateClaudeMd` insertion and its test.
- **The stopgap overrides stay after PR C.** Retirement waits for the widening step. Then, per
  machine, every launch site in §2.3's inventory must show `pool`/`named`/`router-pool` with
  `ok24h ≥ 1` and `authFailures24h = 0` over at least 24 hours after the widening shipped.
  Stewardship then removes the override at the next planned restart: Laptop, then M5, then Mama,
  each verified before the next.

### 5. Proof and isolation (held)
Identity (30 Nov 01:22): no option approved until isolation and behaviour are demonstrated; a
dedicated fixture identity and keychain is preferred. No real-keychain access from a private HOME
(Identity 5a5d76b0). PR C's tests use fixture homes only.

### 6. Tests (in addition to 1A)
- Unit (resolver): each step on both sides of its boundary; named account absent, ineligible
  (walled, stale, unavailable, drifted) falls to the pick; exactly one usable account is picked
  (not null); none → no child started (asserted by spawn count), with the stopgap's
  `CLAUDE_CONFIG_DIR` set and a signed-in fixture default home present; resolver throw → none.
- Unit (marker): a call labelled `attribution.component: 'FoldAudit'` without the symbol is not
  resolved; the lint rejects an import of the symbol elsewhere.
- Unit (1B): each never-inherited name absent when set in the parent; configured base URL present
  only on step 1 and never with a pool home; a non-FoldAudit call keeps the inherited
  `CLAUDE_CONFIG_DIR`; proxy names pass only when already set; `oneShotCompletion` never forwards a
  parent `ANTHROPIC_API_KEY`; the allowlist switch off restores today's copy.
- Unit (§3): `no-auth`, `expired`, `rejected` on a resolver-chosen home each request one re-read;
  N simultaneous failures cause one re-read; nothing is marked without the poller's confirmation;
  `InternalCallLoginHealth` is not notified for resolver-chosen homes; default-login path unchanged.
- Integration: readback per launch site, written from the completed call; a pool change between
  call and read does not relabel; 401 without Bearer; `?scope=pool` shows `not-supported` for a
  404 peer; no peer `configHome`.
- E2E: a server with a pool and a signed-out default runs a FoldAudit call that succeeds on the pool
  home, and the readback says so; with no eligible account, no child starts and the fold records
  `no-judge` `no-usable-account`.
- Wiring: the tier-pinned FoldAudit call through `foldWiringHelpers` takes the resolver; the launch
  lint passes on the current tree with deferred markers.

### 7. Real-CLI checks (30 Nov 00:2x PT, CLI 2.1.332, Laptop, 14 small calls with harmless text)
- argv vs stdin with evaluate's flags: plain and "/"-leading prompts answer the same. A prompt
  starting "-" or "---" FAILS on argv ("unknown option", stderr repeats the prompt) and works on
  stdin.
- `/cost extra words` runs the built-in command both ways (no model call). Pre-existing, unchanged
  by PR A. Separate item.
- foldAudit keeps 200 characters of error text in memory, but `foldShadowLog.codesOnly` drops them
  before the row is written.

### 8. The widening step
Owner: echo (Subscription Management), tracked as its own commitment. A spec covering PromptGate
first, then the rest of §2.3's inventory, goes to the Chief by Wed 9 Dec 2026 18:00 PT. It reuses
this resolver and readback.

## Multi-machine posture

- FoldAudit's resolver choice and its readback rows are machine-local: they name pool homes whose
  logins live in that Mac's keychain.
  machine-local-justification: physical-credential-locality impossible-because="a pool home's Claude login is keychain-bound to the Mac that holds it" permanence=permanent
- `sessions.internalCallLogin.account` names a pool account by id; only the machine that holds that
  account's login can use it.
  machine-local-justification: physical-credential-locality impossible-because="the named account's login exists only in its own Mac's keychain" permanence=permanent
- The readback is unified on read: `?scope=pool` merges every machine (§4).
- The two rollback switches are ordinary config, read per machine like every other config key; they
  carry no state.
- Failure handling uses the pool's existing per-machine poller and relogin, and #4154's existing
  episode path; nothing new crosses machines.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Never-inherited environment names | invariant | basis: external-constraint; evidence: Identity 8990d553 names them; a stray credential variable changes which account or provider is billed |
| No metered key on any internal-call child | invariant | basis: external-constraint; evidence: Justin's message 152316, Identity 8990d553, server.ts Rule 2 |
| No eligible account → child not started | invariant | basis: irreversible-consequence; evidence: a started child spends an unapproved login's quota and identity, which cannot be undone |
| Account eligibility | judgment-candidate | floor: active, locally executable, no drift, fresh reading, not walled, not unavailable; arbiter: `pickInternalCallAccount`'s room ranking; fallback ends at "none, child not started" |
| Failed pool login → needs-reauth | judgment-candidate | floor: one re-read request per failure, never a direct mark; arbiter: the poller's existing check |
| Stopgap retirement | judgment-candidate | floor: every inventoried launch site on pool/named/router-pool, ok24h ≥ 1, authFailures24h = 0 over 24 h; arbiter: Stewardship at a planned restart |

fixed-limits:
- 24-hour observation window and `ok24h ≥ 1` for retirement: judgment floor, not a cap; Stewardship
  may wait longer, never less.
- Re-read debounce: the poller's existing debounce, unchanged.

## Frontloaded Decisions

1. Order (oauth-token > named > pool pick > none), FoldAudit-only, subscription-only, environment
   names: Identity 6fbd4044 and 8990d553.
2. No inherited fallback (§2.2).
3. Picker: reuse `pickInternalCallAccount` with one extracted eligibility predicate.
4. FoldAudit launches locked down (no tools, strict MCP, scratch folder).
5. No eligible account: no child; FoldAudit `no-judge` with a fixed reason; no #4154 report.
6. Failed pool login: request a poller re-read; notices stay with the pool's relogin path.
7. Marker: a private symbol, not `attribution.component`.
8. `oneShotCompletion` stops reading `ANTHROPIC_API_KEY` from the environment in production.
9. Rollback: two per-call switches, default on.
10. No rename; `applyFoldAuditLogin` is added beside the reviewer functions.
11. Readback rows from completed calls; peers without `configHome`; 404 peer = `not-supported`.
12. Stopgaps stay until the widening step meets §4.
13. Widening owner and date: echo, spec by Wed 9 Dec 18:00 PT (§8).
14. PR A owner echo; date set with Layered Summaries' evaluation (§1A).

## Related work

```related-work-json
{
  "observedAt": "2026-12-03T20:10:00Z",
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
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/cloud-key-internal-calls.md",
          "decision": "extend",
          "reason": "Its applyClaudeChildAuth (oauth-token only, never an API key) is the first rung of this resolver; reused unchanged"
        },
        {
          "ref": "repo:docs/specs/internal-codex-account-room.eli16.md",
          "decision": "reuse",
          "reason": "pickInternalCallAccount (SubscriptionPool.ts:381) is reused as FoldAudit's picker, with its filter extracted as one eligibility predicate"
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
- Work time: PR C about 2 working days (resolver, locked-down FoldAudit launch, readback route and
  fan-out, re-read wiring, three test tiers); PR B about half a day more (allowlist, oneShotCompletion
  caller list).
- PR C: Fri 4 Dec 2026 18:00 PT, provided the Chief approves this spec by Fri 09:00 PT; each hour
  later moves it an hour. PR B: Mon 7 Dec 12:00 PT.
- PR A: §1A. Widening spec: Wed 9 Dec 18:00 PT (§8).
