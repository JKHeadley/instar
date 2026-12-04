---
title: "The server's own Claude calls — prompt transport, environment, and a pool-managed login"
slug: "internal-call-pool-login"
author: "echo (Subscription Management)"
status: "approved for PR C (Chief f172ff73, 3 Dec); converged v16 (six rounds, Tier 2 cap; Chief 18ae6310, Identity a8b33425/e98ca495, the fresh post-round review and the Chief's three text corrections folded); PR B held on Identity points 4 and 5"
parent-principle: "No Silent Degradation to Brittle Fallback"
eli16-overview: "docs/specs/internal-call-pool-login.eli16.md"
collaborators: "Engine (alert path, PR #4154), Identity (environment names, login order, isolation), Machine Stewardship (overrides to retire), Layered Summaries (FoldAudit proof)"
origin: "Chief of Staff decision f613b48d (2026-11-29), option A made a real Instar fix; CMT-2088"
review-convergence: "2026-12-03T22:23:58.245Z"
review-iterations: 6
review-completed-at: "2026-12-03T22:23:58.245Z"
review-report: "docs/specs/reports/internal-call-pool-login-convergence.md"
related-work-review-sha256: 8ec533600c9fd213986c405c52b5f88a64fa888db5e3ae8442af3333a70e49a4
cross-model-review: "codex-cli:gpt-6.2-astra (gemini-cli degraded: error all rounds)"
single-run-completable: true
frontloaded-decisions: 18
cheap-to-change-tags: 0
contested-then-cleared: 3
approved: true
approved-by: "echo, on the Chief of Staff's text approval of PR C (f172ff73, 14:16 PT 3 Dec 2026, read at 21c789cbee, with its three text corrections and Identity f72d6f36 folded) after the direction approval 18ae6310 and Identity's conditions a8b33425 and e98ca495; the convergence report was read first. PR B is released on Identity f72d6f36 (positive allowlist in both switch states)."
---

# The server's own Claude calls

Code read on main 586714b5f (29 Nov), 71a3820434 (2 Dec) and eea5933c45 (3 Dec). Nothing built.
Real-CLI checks: §7. Identity's decisions (6fbd4044, 8990d553) are folded in.

## Problem statement

*In plain terms:* when a long conversation is folded into a summary, a check called FoldAudit asks
Claude whether the summary kept what mattered; if the check cannot run, the fold is set aside. That
check, and the server's other small Claude calls, sign in with a login nobody looks after. This spec
gives FoldAudit a looked-after pool login first, and tightens how all such calls are launched.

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

**What PR C does and does not fix.** PR C moves the fold's three calls onto the pool: FoldAudit,
FoldProbe question generation and FoldGrade grading (Identity chose the fold first, 8990d553, and
included both probe calls, a8b33425, relayed by the Chief 311ea018). A whole fold therefore runs on a
pool-only agent, and Finding B is fixed. PromptGate and every other internal call stay on the
inherited login until the widening step (§8, CMT-2109). Until then the stopgap stays, and #4154
makes a dead inherited login loud rather than silent.

## Parent standards

- **No Silent Degradation to Brittle Fallback** (parent, STANDARDS-REGISTRY.md): today an internal
  call silently rides an unmanaged login. After this, FoldAudit's login is the managed pool's, a
  dead pool login is re-read and repaired by the pool, and the readback says which login served
  each call.
- **Structure > Willpower:** the stopgap is a per-machine hand edit; the resolver and a CI lint
  replace remembering it (§2.3).
- **Subscription only (the product rule):** Instar never calls the Anthropic API itself
  (path-constraints Rule 2), and an internal call spends a pay-per-use key only with the owner's
  written, retrievable approval covering metered use for this workload on the intended machine.
  The owner's message 152316 of 30 Nov (relayed by the Chief 6b64664f) establishes that requirement for
  Echo; it is the requirement, never itself a usage grant (Identity e98ca495). His own wording could
  not be retrieved on 3 Dec because the Studio search failed. This spec builds no approved-key path:
  for the fold's three calls, keys and inherited fallback stay disabled. An agent with only a
  pay-per-use key and no subscription login gets a clear refusal, never a silent failure: the fold's
  calls do not start, the fold aborts `no-judge: metered-key-not-approved`, and the readback shows that
  reason. Identity confirmed this reading (e98ca495, relayed by the Chief 135ecf77).
  The CLI would still use an API key from its environment or settings; §1B and §2.2 close those.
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
  other) and throws a fixed diagnostic: category and exit status, no child text. Rate limits are
  classified downstream from the error (the breaker's `classifyRateLimit`,
  CircuitBreakingIntelligenceProvider.ts:360; the router's `isRateLimitError`, IntelligenceRouter.ts:383;
  `classifyLlmError`), so a rate limit is thrown as the existing `RateLimitError` with its retry-after
  hint, and tests prove the breaker and the router still back off.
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
  the proxy names below (`HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and their lowercase forms, only where
  the server's environment sets them). **Everything else is dropped.** This is today's hardened set
  (ClaudeCliIntelligenceProvider.ts:51-56) minus its `ANTHROPIC_` prefix. The model and tier survive:
  the launch passes them as `--model` (ClaudeCliIntelligenceProvider.ts:97, 137), not through the
  environment; an operator's ambient `ANTHROPIC_MODEL` or alias-mapping variables are dropped, so the
  CLI's built-in alias mapping applies, which is what a fresh login uses.
- **Dropping the `ANTHROPIC_` prefix reverses a recorded property**: the hardened path kept it to
  preserve an operator's own `ANTHROPIC_BASE_URL` gateway set in the environment. Identity 8990d553
  decides it: the base URL is stripped from the inherited environment. A base URL the operator
  configured in Instar (`sessions.credentials.anthropic.baseUrl`) still reaches the child through
  `applyClaudeChildAuth`, because it is a selected value, not an ambient one. On every
  agent, not just ours: when the server's environment carries `ANTHROPIC_BASE_URL` and no base URL is
  configured, the first of PR B or PR C to ship raises one `internalOnly` DegradationReporter notice to the agent
  per boot (dedupe key `internal-call-base-url-ignored`; the variable's name only) saying internal
  calls no longer use it. The configured field is operator-only (routes.ts:3191), so the agent offers
  the change to the operator through the usual approval surface rather than editing it. Before PR
  B merges, echo also checks our own machines (Laptop, Studio, M5, Mini, Mama) and asks Stewardship to
  move any it finds.
- **Never inherited** (test oracle, one test per name; the allowlist already drops them):
  `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_BASE_URL`,
  `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, and ambient AWS/GCP credential and provider
  settings. Five representative names are exclusion tests: `AWS_ACCESS_KEY_ID`, `AWS_PROFILE`,
  `GOOGLE_APPLICATION_CREDENTIALS`, `CLOUDSDK_CORE_PROJECT`, `ANTHROPIC_VERTEX_PROJECT_ID`. They are
  examples under the positive allowlist, never the complete strip list: the allowlist drops every
  name not on it (Identity e98ca495, confirmed; PR B's merge is released on this point). If the
  base-URL move is missing by Mon 7 Dec 09:00 PT, CMT-2111 carries PR B's new date, set that morning.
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
  configured. PR B stops that read for the one-shot path in production and replaces the whole-copy of
  `process.env` (oneShotCompletion.ts:60) with ONE EMPTY child environment into which only named,
  approved runtime, route and selected auth inputs are injected: a positive allowlist in BOTH switch
  states (Identity f72d6f36 via the Chief 16ebda8b, 3 Dec: "the switch may change login selection; it
  must never restore ambient credentials"). `agenticSessionHeadless` shares `configFromEnv` and is the
  ONE named exemption: its existing, untouched path keeps today's behaviour until Tue 9 Dec 2026, when
  the widening spec (CMT-2109) must close it; it is kept out of the new routing, no new code path or
  expanded use runs under the exemption, and the written metered-use rule applies to it unchanged. Callers pass credentials explicitly. The one existing caller
  that passes an API key, `ReloginLastResortProvider` (a key the operator stored in the vault under
  its repair-specific name, ReloginLastResortProvider.ts:11-16, 198), is unchanged: storing it there
  is not an internal-call path; this spec neither widens nor asserts the scope of that feature's
  consent. Every other caller with no
  configured oauth-token runs with no credential and fails loudly through #4154. The PR lists every
  caller. A test with `ANTHROPIC_API_KEY` in the parent environment asserts it
  never reaches the child.
- **Rollback lever:** `intelligence.childEnvAllowlist.enabled` (inline default true, read per call).
  Off changes login selection only: plain non-FoldAudit calls go back to today's credential choice,
  but the child environment is STILL built empty with named inputs (never today's whole copy, never
  the never-inherited names: Identity f72d6f36); the fold's resolver-managed environment (§2.2) does not
  depend on it. It is changed by extending the existing `intelligence` validator block (routes.ts:40429-40436,
  today only `selfActionGovernor`) with this one boolean, not by opening `intelligence` wider.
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
  below 100% on every window; ordered by room, then soonest weekly reset first. Null means none.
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

- **Which calls:** the fold's three calls, each marked with its kind (`audit`, `probe`, `grade`) so
  the readback counts them separately (grading and probe generation share the `FoldProbe`
  attribution today): FoldAudit (foldAudit.ts:102), FoldProbe question
  generation (foldProbe.ts:289) and FoldGrade grading (foldGrade.ts:139). Identity a8b33425: "Include
  FoldAudit, FoldProbe question generation and FoldGrade grading in PR C. All three must use the same
  pinned, subscription-only launch with tools and hooks disabled, no setting sources, and the agreed
  environment stripping." Throughout this spec, "FoldAudit's launch" means all three. The marker is a module-private `Symbol()` (never `Symbol.for`),
  set as an enumerable own property of the options, so the router's option spreads carry it
  (IntelligenceRouter.ts:1201, 1238). Each of the three call sites sets it itself, because
  `foldPinnedIntelligence` (foldWiringHelpers.ts:86-95) wraps the audit and both probe calls alike
  and cannot tell them apart.
- **Not
  `attribution.component`, which any caller can write. A lint fails CI if the symbol is imported
  anywhere except foldAudit.ts, foldProbe.ts, foldGrade.ts and `ClaudeCliIntelligenceProvider`.
- **Breaker:** the breaker admits a call (`acquire()`, CircuitBreakingIntelligenceProvider.ts:260)
  before the provider runs, and any non-rate-limit error then closes a half-open breaker
  (`onResolved()`, line 392). PR C adds a state-neutral `release()` to `LlmCircuitBreaker`; the
  wrapper calls it, instead of `onResolved()`, for `NoEligibleLoginError` and for the account-scoped
  usage-limit error (matched by `instanceof`). So neither takes credit for a recovery nor trips the
  breaker, and one pool account's limit never sheds PromptGate on the inherited login. The reverse is
  accepted: a breaker opened by rate limits on the inherited login (only rate limits open it; other errors call
  `onResolved()`, CircuitBreakingIntelligenceProvider.ts:385-393) still refuses FoldAudit calls (fail closed; the
  fold aborts as today) until the widening step moves PromptGate too. Resolver-chosen calls also skip
  the provider's `reportClaudeUsageLimited()` (ClaudeCliIntelligenceProvider.ts:188). The fixed
  rate-limit diagnostic uses the breaker's own `RateLimitError` (LlmCircuitBreaker.ts:35) and spells
  the retry-after hint in the form its parser reads (lines 137-166). The account-scoped error's message is fixed text that does not match
  `classifyRateLimit`.
- **How FoldAudit launches (always, whatever the switch says):** the locked-down launch below applies
  to every marked fold call, with the switch on or off and whatever login it uses; the switch decides
  only which login (resolver or today's choice). The marker selects `buildClaudeReviewerArgs(model, undefined, true)`
  (FoldAudit sets no `reviewerHardening` today, CCIP.ts:140), i.e. the hardened reviewer launch with no tools (`--tools ''`,
  `--strict-mcp-config`, empty scratch working folder), and it loads **no setting sources** (in
  place of today's `--setting-sources user`, ClaudeCliIntelligenceProvider.ts:100) plus
  `--settings '{"disableAllHooks":true}'`. A pool home's settings.json can carry hooks, an `env`
  block, an `apiKeyHelper`, enabled plugins (three live homes list plugins today), and the home has
  a CLAUDE.md; none of these may touch conversation text or bring a key back. Credentials are not a
  setting source, so the login still loads. (`--bare` is not usable: it never reads OAuth.) Its environment is built by PR C itself, independent of PR B and its switch:
  the hardened allowlist without its `ANTHROPIC_` prefix, every never-inherited name removed, the
  inherited `CLAUDE_CONFIG_DIR` removed, then the selected values injected. So no switch, and no
  order of shipping B and C, can hand an ambient token or key to a resolver-managed call.
  **Exact flag:** the build uses the form the real-CLI gate proves loads no setting source (an
  explicitly empty `--setting-sources` value); the gate asserts that form passes, not only that the
  fallback refusal works.
  **Build gate:** a real-CLI test with a fixture home whose settings.json carries a harmless hook
  that writes a marker file, an `env` entry and an `apiKeyHelper` that would each write their own
  marker or change the billed identity, an enabled plugin, and a CLAUDE.md with a canary line. Each input (hook, `env`, `apiKeyHelper`, plugin,
  CLAUDE.md) is tested on its own, each beside a positive control that proves the canary would show
  if loaded. No login is spent: the first API call goes to a local capture endpoint (the home's `env`
  or the parent env points `ANTHROPIC_BASE_URL` at it with a placeholder key, it answers 401 and keeps
  the request body), so hooks, the helper and a plugin's hook are seen as marker files, `env` as the
  request arriving, and a CLAUDE.md canary is looked for in the captured request body. PR C ships only
  if the locked-down argv is accepted and every canary is absent. An input with NO positive control on
  the installed CLI is neither proven nor assumed isolated: it is listed as unproven
  (`UNPROVEN_HOME_INPUTS`) and a home carrying it is refused (`home-settings-unsafe`) until a positive
  control exists. Measured 3 Dec 2026 on claude 2.1.336: all five inputs have a positive control (the
  config home's CLAUDE.md is the one `--setting-sources user` loads; HOME's is not read when
  `CLAUDE_CONFIG_DIR` is set, the cwd's only with the `project` source) and none reaches the
  locked-down launch, so both sets are empty. If an input still loads, the resolver refuses homes that actually carry that input
  (`home-settings-unsafe`): a non-empty value for that settings key (hooks, `env`, `apiKeyHelper`,
  enabled plugins), or a non-empty CLAUDE.md; an empty settings file disqualifies nothing. That refusal
  must pass the same gate. If an input can be neither isolated nor reliably detected, PR C ships without
  the resolver's launch branch (only the readback route and PR C's environment build), so no setting,
  explicit `true` included, can start a resolver-managed child; FoldAudit keeps today's login, nothing
  that works today stops, and the finding is owned by echo in the widening spec (CMT-2109, Wed 9 Dec).
- **Order:**
  1. a configured subscription oauth-token (a subscription login, never a pay-per-use key; the fold's
     launch never applies a pay-per-use key) that `applyClaudeChildAuth` will actually inject (its
     own switch, `sessions.claudeChildAuth.enabled`, on), with the configured base URL; with that
     switch off this step is skipped, so a default login can never answer while the readback says
     `key`;
  2. `sessions.internalCallLoginAccount`, a named pool account, if it passes the eligibility
     predicate; absent means this step is skipped;
  3. `pickInternalCallAccount(accounts, 'claude-code')`;
  4. none: **the child is not started.**
- **Eligibility** is a Claude-only wrapper around `pickInternalCallAccount`'s existing filter (Codex's
  internal-call picker at server.ts:17940 is unchanged), used by steps 2 and 3. It adds: the
  reading passes the scheduler's existing `readingValid` check (no new freshness constant), and the
  account is neither cooling down nor excluded after exhausted self-heal (§3). The poller's
  per-account `loginCheck` is not used: it reads `unavailable` by default before its first check.
  When every account is cooling down while the Mac reads locked, the reason is `mac-locked`. "Cannot bypass
  quota or drain" is this predicate: a walled account is never chosen. When CMT-2091's swap line
  ships, it joins the wrapper.
- **The inherited `CLAUDE_CONFIG_DIR` and the switch, stated once.** With the switch ON, the
  inherited home is removed before the selected one is set, so the stopgap or a default login never
  serves one of the three calls. With the switch OFF (the rollback, and the fleet default until
  graduation) the three calls use today's login choice, which is today's behaviour: still locked
  down, still stripped of the never-inherited names (Chief f172ff73, 3 Dec: accepted for the staged
  rollout). A key-only agent with the switch off runs them on its configured subscription sign-in
  token (`CLAUDE_CODE_OAUTH_TOKEN`, injected by `applyClaudeChildAuth`), never on a metered key: the
  allowlist drops `ANTHROPIC_API_KEY` before the off path adds anything back, and the off path adds
  only the inherited home and the sign-in token. An agent holding ONLY a metered key (a metered-shaped
  credential in the server's environment, no sign-in token, no inherited login) gets an explicit
  refusal in the off state too: `no-judge: metered-key-not-approved`, and no child is started, with
  or without that key (Identity f72d6f36 via the Chief 16ebda8b, 3 Dec). With no credential of any
  kind and no inherited login the CLI's own auth check decides as today. The unit test "with the
  resolver off, a key-only agent runs on the sign-in token, never a metered key (Chief f172ff73 point
  2)" in tests/unit/ClaudeCliIntelligenceProvider-foldCall.test.ts holds all three cases, including
  that no child process is spawned on the refusal.
- **No inherited fallback.** Identity allowed one if explicitly approved. With step 3 in place, any
  inherited home that is a usable pool account is already reachable, so a fallback would only add a
  way to use a login the pool does not vouch for. It is not built.
- **When nothing qualifies:** the provider throws a typed `NoEligibleLoginError{reason}` before any
  spawn. `auditHandoff` checks `instanceof NoEligibleLoginError` before its catch-all `invalid`
  (foldAudit.ts:104) and maps it to `{status:'no-judge', reason}` and the shadow runner records the
  fold `aborted` with `no-judge: <reason>`; the fixed reasons (`no-usable-account`, `mac-locked`,
  `all-cooling-down`, `home-settings-unsafe`, `metered-key-not-approved`; the last when no
  subscription login exists and a pay-per-use key is configured or inherited) are on the codes-only allowlist so they survive `foldShadowLog.codesOnly`. The
  fold is stopped, never passed unaudited. This is not sent through `reportClaudeCallOutcome`, whose
  `configHome: null` means "the default login" and would raise a false alarm. The alarm gating keys
  on the resolver's per-call result, not on `configHome`.
- **Metered keys:** none can reach this path. Path-constraints Rule 2 only means Instar never calls
  the Anthropic API itself; the `claude` CLI would still use an API key it finds in its environment,
  so the closure is the environment: PR C's FoldAudit environment drops `ANTHROPIC_API_KEY` and the
  other never-inherited names itself (not waiting for PR B), no setting source can add one back, `applyClaudeChildAuth` passes only an oauth-token, and §1B closes
  `oneShotCompletion`'s environment read. Using a metered key needs the owner's retrievable, written
  approval covering local API charges for FoldAudit and the machine; a configured key, an opt-in
  flag or a general work approval is not enough (Identity 8990d553). None exists, so nothing here
  adds a key path. If one is ever given, its message ID is cited here and enabling it is a separate,
  reviewed change.
- **Pick cost:** an in-memory read of the pool list per FoldAudit call (a few dozen a day per
  machine); no shadow placement row; no cache.
- **Dev-gated entry:** PR C adds a `DEV_GATED_FEATURES` entry (src/core/devGatedFeatures.ts:28-45;
  checked by scripts/lint-dev-agent-dark-gate.js) for configPath `sessions.internalCallLogin.enabled`,
  justification: the quota is already spent today on the default login, only billed to an unmanaged
  account, so the gate adds no new cost. The default stays inline, never an `enabled: false` literal
  in ConfigDefaults; in the "unprovable isolation" case the launch branch is not shipped at all (above).
- **Staged default (maturation path):** the switch's inline default is true on development agents
  through the existing `resolveDevAgentGate(flag, config)` (an explicit setting wins; unset means on for development agents, off on the fleet). A follow-up one-line PR flips the fleet default once the <!-- tracked: CMT-2109 -->
  readback shows model-answered successes for each of the three fold calls from pool sources on at
  least two development machines over 48 h with no unresolved auth failure (the graduation criterion
  in the maturation plan); that PR is due Wed 9 Dec with the widening spec
  (CMT-2109).
- **Rollback lever:** `sessions.internalCallLogin.enabled` (inline default per the staged default, read per call;
  `sessions` is already PATCH-able). Off returns the fold's three calls to today's login choice and
  nothing else: they still launch locked down (no tools, no setting sources, hooks off, scratch
  folder, stdin prompt) and their environment stays stripped of the never-inherited names. The named account chooses which account pays, so it is
  its own top-level key, `sessions.internalCallLoginAccount`, added to `OPERATOR_ONLY_SESSION_KEYS`
  (routes.ts:3179). Keeping it out of the `internalCallLogin` object means a one-level PATCH of the
  switch can never erase it. A named account this machine does not hold falls to the pick with
  `skippedReason: named-not-local`.
- Reviewer calls' login logic (`configureClaudeReviewerLogin`, `applyClaudeReviewerLogin`, where an
  inherited home wins) is unchanged; PR C adds a FoldAudit branch in the hardened launch
  (ClaudeCliIntelligenceProvider.ts:156) that calls `applyFoldAuditLogin` instead. No rename. PR B's
  allowlist change does reach reviewer calls' environment (the `ANTHROPIC_` prefix goes for them
  too). FoldAudit's 'fast' model comes from foldAudit.ts:102; it has no JSON schema, so the reply is
  read from `result`.

Weighed and not chosen (record): v1's order (key > inherited > pool pick, fail when no pick), which
keeps the stopgaps load-bearing; plain calls everywhere at once (CoS f2c3575f chose FoldAudit-only);
an approved inherited fallback (above).

#### 2.3 Coverage
- **In PR C:** the fold's three `claude -p` launches (audit, probe generation, grading), including the tier-pinned call through
  `foldWiringHelpers.ts:89` (pinnedFramework, 'fast'). The proof runs that exact call through the
  router (Layered Summaries 05644ca1, 537bc337).
- **Unchanged by PR C:** FoldAudit served by the router's interactive pool provider. It already runs
  on pool sessions; the readback records it as `router-pool` with the account that provider reports,
  or `unknown`.
- **Inventory for the widening step** (inherit the stopgap until then): every other plain `evaluate`
  component (PromptGate first), `oneShotCompletion`, `ProjectRoundExecution`, the context-budget
  sentinel suite, `PipeSessionSpawner`, `TelegramLifeline`, `agenticSessionHeadless`.
- `claude-spawn-auth-class.test.ts` is extended, and a lint fails CI on a new `claude -p` launch
  that neither takes a resolver nor carries `// internal-login: deferred(CMT-<id>)` naming an open <!-- tracked: CMT-2109 -->
  commitment; today's sites cite CMT-2109.

### 3. When a pool login fails (PR C)
- **Steer first (in memory):** a FoldAudit call on a resolver-chosen account that comes back
  `no-auth`, `expired` or `rejected` puts that account in the resolver's cooldown for one poller
  interval (the poller's configured interval, default 15 min). A usage limit instead holds the
  account until its retry-after passes (the limited window's `resetsAt` in the account snapshot,
  SubscriptionPool.ts:102-109; the CLI's own text gives a clock time the breaker's parser cannot
  read) or a fresh pool reading shows room (`measuredAt`, SubscriptionPool.ts:125, later than the
  start of the hold), whichever comes first; it
  never counts toward the exhausted case below and never reaches #4154 (which has no usage-limit
  outcome). The failing call is
  not retried; that fold aborts as today and the next call picks the next eligible account. Calls
  already running on that account when the first failure lands may also fail; their repair requests
  coalesce into the same re-read. The cooldown ends early when the pool confirms a repair (the
  account's status or stored-credential fingerprint changes). The
  cooldown only steers this resolver and is lost on restart, which is safe (the worst case is one
  more failed call).
- **Repair through the pool's existing paths, never on one call's word:**
  - `no-auth`, `expired` and `rejected` all → `requestRead` (debounced, overlap-guarded, breaker
    after six failures). The poller's own read decides through its existing corroborated rules.
    `observeCliLoginExpired` is deliberately not used: it marks on an `inconclusive` probe
    (QuotaPoller.ts:1634; FreshProbeScheduler returns that when the probe is off, backed off or has
    no fingerprint), which would bench a working account on one call's word. A login the poller
    keeps reading as fine while the CLI refuses it is the exhausted case below.
  - If the poller confirms, its existing `markNeedsReauth` runs and unattended relogin starts. No new
    marking path.
  - The lock reader is wired today only on dev agents (server.ts:28646, inside `mmEnabled()`), so PR C
    constructs its own read-only `MachineLockStateReader` when none is active, with a wiring test on a
    non-dev agent. While it reads `locked` or `screensaver-or-display-sleep`, failures still
    cool the account but are not routed for repair and raise no notice (CoS eed2f5e2: never mark a
    locked Mac). `unknown` and `not-applicable` count as unlocked. Calls are not gated on the lock.
- **Exhausted self-heal (auth failures only):** if a fresh attempt launched after the cooldown ended
  fails again with an auth failure on the same account and the pool did not mark it (late failures from calls launched before or during the
  cooldown never count), the pool did not mark it, and the poller has completed a read of that account
  since the first failure (its `measuredAt` advanced past it; a stalled read never declares
  exhaustion, the two-interval no-account notice covers that case), the resolver:
  - reports once through `reportClaudeCallOutcome` with that config home and a FoldAudit-scoped
    impact field on `ClaudeCallContext`, so #4154's notice says "the fold check on one pool account"
    rather than "the server's safety checks are not running";
  - excludes that account until its pool status or stored-credential fingerprint changes, so it is
    not picked again and again. Neither emits an event: the resolver records
    `QuotaPoller.lastCredentialFingerprint(id)` (QuotaPoller.ts:1267) and the pool status when it
    excludes, and compares them at each pick. The exclusion is in memory; a restart
    allows at most one more failure and report, which #4154's once-per-episode rule absorbs. A changed
    status or fingerprint only makes the account eligible again; the next real call is the proof, and
    if it fails the same bounded cycle repeats.
- **No usable account for a sustained time:** when no account qualifies (reasons other than
  `mac-locked`) and still none qualifies once every account's `measuredAt` has advanced past the episode's start (there
  is no cycle-complete hook), or two poller intervals have elapsed since the episode began, whichever
  comes first (so a stalled poller cannot keep it silent), the resolver raises
  one DegradationReporter notice for the episode (dedupe key `internal-call-no-eligible-account`).
  DegradationReporter has no episodes of its own, so the resolver holds the episode state in memory;
  it closes when any account qualifies again, and a restart during an episode allows one repeat. This
  keeps today's loudness: a pool-only agent's FoldAudit failure is never quiet.
- **Failures are dispatched by credential source:** a failure on the configured oauth-token (step 1)
  reaches `ClaudeKeyHealth.noteCallOutcome` (ClaudeKeyHealth.ts:211) through the existing
  `reportClaudeCallOutcome` listener (server.ts:25874 (`setClaudeCallOutcomeListener`)), as the approved cloud-key design assigns it
  (cloud-key-internal-calls, Part 2); no new wiring. It never goes to the pool; no pool account is
  cooled or re-read for it. (The reverse is not exact: that listener drops the call context, so the
  resolver's one exhausted-self-heal report for a pool home also prompts a key probe on an agent that
  has a key. Harmless, since the probe decides.) Only `named` and `pool`
  sources take the §3 pool path.
- **The provider's own report:** on resolver-chosen calls whose source is `named` or `pool` (never
  `key`, whose failures must reach `ClaudeKeyHealth`) the provider skips its unconditional
  auth-failure report (ClaudeCliIntelligenceProvider.ts:187) and leaves reporting to the resolver as
  above; successes are still reported `ok`, so episodes close.
- The default-login path and every call still on the inherited login keep #4154's behaviour
  unchanged. PR C adds no watcher.

### 4. Readback and retiring the stopgap
- `GET /subscription-pool/internal-login`, behind the standard Bearer check, registered before
  `GET /subscription-pool/:id`. Per launch site, the last attempt: `{ source:
  'key'|'named'|'pool'|'router-pool'|'inherited'|'none'|'unknown', accountId|null,
  outcome|null, at, skippedReason|null }`, plus per-source counts since `windowStart` (set at the route's first write, reset once when the
  widening ships): model-answered
  successes and auth failures. Rows are written from the attempt itself, including a refused one
  (`source: 'none'`, `outcome: null`, its reason), so a later pick never relabels an earlier result.
  A success counts only when the model answered (a local CLI command such as `/cost` does not).
  `outcome` is #4154's closed set; `skippedReason` is the fixed list in §2.2. Counts and
  `windowStart` are kept in a small per-machine state file, so a restart does not reset them. The
  router-pool row is written in the fold wiring after the routed call returns, from the account the
  routed provider reports, or `unknown`; the interactive pool provider itself is unchanged.
  Never credential text.
- `?scope=pool`: a new fan-out to each peer's `/subscription-pool/internal-login` through
  the same authenticated peer fetch `subscriptionPoolScopeView` already uses (routes.ts:43029;
  direct `poolPeerFetch`, skipping offline peers), with its existing per-peer timeout. The route
  answers 200 even on a machine with no pool. An older peer answers through `/:id`: 404 shows
  `not-supported`, 503 shows `failed`. At most one request per peer is in flight; concurrent callers share
  it, so load is bounded by the peer count. A peer on an older version (404) shows
  `not-supported`; a peer that doesn't answer shows `failed`. The route never serializes a config home
  at all (rows carry the account id; the boot log line is the only local place a path appears), so
  nothing path-shaped leaves a machine (SubscriptionPool.ts:15-20). Peer replies are checked for the
  expected shape, so an older peer that happens to hold an account with id `internal-login` is not
  misread.
- One boot log line: `Internal-call login (FoldAudit): <source> <account|-> (<reason>)`.
- CLAUDE.md: a Registry-First row in both template tables (templates.ts:1438, 1496) with a
  content-sniff marker and a Lookup-details entry, the `migrateClaudeMd` insertion and its test, and
  a CapabilityIndex entry for the route. The two switches have inline defaults, so no
  `migrateConfig` step.
- **The stopgap overrides stay after PR C.** Retirement waits for the widening step. Because a
  resolver-managed call always removes the inherited `CLAUDE_CONFIG_DIR`, a success on such a call
  proves that site no longer depends on the override. Floor, per machine: every launch site in §2.3's
  inventory is resolver-managed, each has at least one model-answered success from a `key`, `named`,
  `pool` or `router-pool` source since the widening shipped, and no auth failure is unresolved. "Unresolved" is kept per site and account in the readback store:
  an auth failure on account A clears only on a later model answer from A (another account's success
  at the same site does not clear it).
  Stewardship is the arbiter: it weighs a rarely used site (a deliberate test call counts), a
  repaired transient failure, and how long to watch (24 hours is the guidance, not a veto), then
  removes the override at the next planned restart: Laptop, then M5, then Mama, each verified before
  the next.

### 5. Proof and isolation
Identity (30 Nov 01:22) held every option until isolation and behaviour are demonstrated. Identity's
3 Dec rulings (8990d553, a8b33425) released: the fold's three calls on the locked-down,
subscription-only pool launch, on condition that PR C's real-CLI isolation gate (§2.2) passes; if it
does not, the launch branch does not ship. Still held: any metered key, any inherited fallback, real
keychain access from a private HOME (Identity 5a5d76b0), and every call beyond the fold's three. PR
C's tests use fixture homes only.

### 6. Tests (in addition to 1A)
- Unit (resolver): each step on both sides of its boundary; named account absent, not local
  (`named-not-local`), ineligible (walled, invalid reading, cooling down, drifted) falls to the pick;
  exactly one usable account is picked; the lock never gates a call; every account cooling while locked → `mac-locked`; none → no child started (spawn
  count), with the stopgap's `CLAUDE_CONFIG_DIR`, a signed-in fixture default home and
  `ANTHROPIC_API_KEY` all present in the parent; resolver throw → none; Codex's picker unchanged.
- Unit (FoldAudit failure path): `NoEligibleLoginError` → `no-judge` → fold `aborted` with the
  reason surviving `codesOnly`; through the real breaker wrapper it is released state-neutral: a half-open breaker stays
  half-open; a pool
  account's usage limit does not trip the shared breaker.
- Unit (1A): a rate limit still reaches the breaker and router as `RateLimitError` with retry-after.
- Unit (§3 batch): a late failure from a call launched before the cooldown never triggers the
  repeat-failure notice; a pool-confirmed repair ends the cooldown early.
- Unit (marker): `attribution.component: 'FoldAudit'` without the symbol is not resolved; the symbol
  survives the router's spreads; the lint rejects an import outside the allowed files.
- Unit (environment): FoldAudit's child lacks every never-inherited name with PR B absent and with
  both switches off; with `sessions.claudeChildAuth.enabled` off and a signed-in default home, step 1
  is skipped (with and without an eligible pool account) and the readback never says `key`; configured base URL only on step 1, never with a pool home; a non-FoldAudit
  call keeps the inherited `CLAUDE_CONFIG_DIR`; proxy names pass only when already set;
  `oneShotCompletion` never forwards a parent `ANTHROPIC_API_KEY`; the configured-token branch with
  `sessions.claudeChildAuth.enabled` off.
- Unit (§3, usage limit): a usage limit holds the account until retry-after or a fresh reading with
  room; two limits then a quota reset with unchanged credentials make it eligible again; it never
  triggers exclusion or #4154.
- Unit (lock): a healthy account on a locked Mac launches and succeeds (the lock never gates).
- Unit (source dispatch): a `rejected` (and a `no-auth`) configured oauth-token with a healthy pool
  account present still calls `ClaudeKeyHealth.noteCallOutcome` (`expired` is ignored there by
  design, ClaudeKeyHealth.ts:212-213); the pool account stays eligible and is not re-read.
- Unit (stalled poller): with a read that never completes, the no-account notice fires after two
  poller intervals, once per episode.
- E2E (fold on a pool-only agent, Identity a8b33425): a complete fold runs its audit, probe
  generation and grading on pool accounts; with no eligible account all three refuse and the fold
  aborts `no-judge`; with only a pay-per-use key it aborts `no-judge: metered-key-not-approved`.
- Unit (marker): the symbol is set at all three call sites and nowhere else.
- Unit (lockdown regardless of switch): with `sessions.internalCallLogin.enabled` false, each of the
  three fold calls still launches with no setting sources, hooks off, no tools and the stripped
  environment; only the login is today's.
- Unit (failed isolation): with the launch branch absent and an explicit `true`, no resolver-managed
  child starts.
- Unit (stalled read): a stalled read across cooldown expiry and two failed calls never declares
  exhaustion or excludes the account.
- Unit (staged default): unset, the switch resolves on for a development agent and off otherwise through `resolveDevAgentGate`; an empty settings file
  never triggers `home-settings-unsafe`.
- Unit (§3): each of `no-auth`, `expired` and `rejected` cools the account and
  requests one poller re-read (never `observeCliLoginExpired`); with the fresh-login probe off or
  inconclusive nothing is marked; a second call during the cooldown picks another account; N simultaneous failures
  cause one re-read; nothing is marked without the poller; the first failure makes zero `report()`
  calls; a repeat failure after the cooldown with no pool mark makes exactly one, with the
  FoldAudit-scoped text, and excludes the account until its status or fingerprint changes; while
  locked, no repair routing and no notice; all accounts cooling → `all-cooling-down`; none eligible
  after one more poller cycle → one DegradationReporter notice per episode; successes report `ok`.
- Unit (marker): the symbol also survives `wrapForFunnel` (intelligenceProviderFactory.ts:193).
- Integration: readback rows written per attempt (including refused ones), persisted across a
  restart; a pool change between call and read does not relabel; `/cost`-style no-model completions
  are not counted; 401 without Bearer; 200 with no pool; `?scope=pool` shows `not-supported` (404)
  and `failed` (503 or offline) peers; neither the raw peer response nor the merged answer carries a
  config home; an older peer's 200 for an account named `internal-login` is rejected by shape; the
  extended `intelligence` validator accepts only the new boolean; a PATCH of
  `sessions.internalCallLogin` leaves `sessions.internalCallLoginAccount` intact, and that key is
  refused without operator authority.
- E2E: a server with a pool and a signed-out default runs a FoldAudit call that succeeds on the pool
  home, and the readback says so; with no eligible account, no child starts and the fold aborts
  `no-judge: no-usable-account`.
- Real-CLI build gate (fixture identity and keychain only, §5): the hook/env/apiKeyHelper/plugin/
  CLAUDE.md fixture of §2.2.
- Wiring: the tier-pinned FoldAudit call takes the resolver; the launch lint passes on the current
  tree with `deferred(CMT-2109)` markers. <!-- tracked: CMT-2109 -->

### 7. Real-CLI checks (30 Nov 00:2x PT, CLI 2.1.332, Laptop, 14 small calls with harmless text)
- argv vs stdin with evaluate's flags: plain and "/"-leading prompts answer the same. A prompt
  starting "-" or "---" FAILS on argv ("unknown option", stderr repeats the prompt) and works on
  stdin.
- `/cost extra words` runs the built-in command both ways (no model call). Pre-existing, unchanged
  by PR A. Separate item.
- foldAudit keeps 200 characters of error text in memory, but `foldShadowLog.codesOnly` drops them
  before the row is written.

### 8. The widening step
Owner: echo (Subscription Management), tracked as CMT-2109. A spec covering PromptGate
first, then the rest of §2.3's inventory, goes to the Chief by Wed 9 Dec 2026 18:00 PT. It reuses
this resolver and readback. Direct credential probes (cloud-key-internal-calls' `probeClaudeKey`,
  which tests one credential and must bypass routing) get a permanent launch-lint exemption and are
  left out of the retirement counts.

## Multi-machine posture

- FoldAudit's account choice is machine-local: it chooses among pool homes whose logins live in
  this Mac's keychain, and a named account only works on the machine that holds it
  (`named-not-local` otherwise).
  machine-local-justification: physical-credential-locality impossible-because="a pool home's Claude login is keychain-bound to the Mac that holds it" permanence=permanent
- The readback is unified: each machine keeps its own rows on disk, and `?scope=pool` merges every
  machine on read (§4), without config homes.
- The two switches and the named account are ordinary per-machine config, like every other
  `sessions.*`/`intelligence.*` key.
- The cooldown (§3) is in-memory steering for this machine's resolver only; losing it is safe.
- Failure handling uses the pool's existing per-machine poller and relogin, and #4154's existing
  episode path; nothing new crosses machines.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Never-inherited environment names, on every internal call this spec routes and under every switch (the one named exemption: the existing, untouched `agenticSessionHeadless` path until Tue 9 Dec 2026, Identity f72d6f36) | invariant | basis: external-constraint; evidence: Identity 8990d553 names them; a stray credential variable changes which account or provider is billed |
| No metered key on FoldAudit's child (env and settings both closed, §2.2); no inherited key in any internal-call child's environment (§1B) | invariant | basis: external-constraint; evidence: the owner's rule (message 152316, as relayed by the Chief 6b64664f) and Identity 8990d553. `agenticSessionHeadless`'s environment read (anthropic-headless/config.ts:54) and settings-borne keys (`env`, `apiKeyHelper`) on non-FoldAudit launches are deferred to the widening step (CMT-2109) <!-- tracked: CMT-2109 -->, which must close them before moving any call |
| Shared breaker: a breaker opened by rate limits on the inherited login also refuses FoldAudit | judgment-candidate | floor: fail closed, the fold aborts as today; arbiter: the widening step (CMT-2109), which scopes breaker state per login |
| No eligible account → child not started | invariant | basis: irreversible-consequence; evidence: a started child spends an unapproved login's quota under its identity, which cannot be undone |
| FoldAudit loads no setting sources and no hooks | invariant | basis: irreversible-consequence; evidence: a pool home's hook would run on conversation text, and its `apiKeyHelper` or `env` could change who is billed; neither can be taken back |
| Account eligibility | judgment-candidate | floor: active, locally executable, no drift, `readingValid`, not walled, not cooling down or excluded (`mac-locked` is a reason label only, never a gate); arbiter: `pickInternalCallAccount`'s room ranking; fallback ends at "none, child not started" |
| Cooldown after an auth failure; hold after a usage limit | judgment-candidate | floor: auth → skip for one poller interval; usage limit → until retry-after or a fresh reading with room; steering only; arbiter: the pool's state (a confirmed repair ends it early) |
| Exclusion after exhausted self-heal | judgment-candidate | floor: out until its pool status or stored-credential fingerprint changes; arbiter: the pool's own state |
| Sustained no-usable-account notice | judgment-candidate | floor: none eligible after every reading refreshed or two poller intervals, whichever first, `mac-locked` excluded, once per episode; arbiter: DegradationReporter |
| Failed pool login → needs-reauth | judgment-candidate | floor: request the poller's re-read, never a direct mark and never the inconclusive-marking observer; arbiter: the poller |
| Notice after a repeat failure the pool did not confirm | judgment-candidate | floor: second failure after the cooldown, no pool mark; arbiter: #4154's once-per-episode rule |
| Fleet default for the pool login | judgment-candidate | floor: off on the fleet, on for development agents; flips only on readback evidence (pool-sourced model-answered successes on two dev machines over 48 h, or equivalent evidence the reviewer accepts; no unresolved per-account auth failure); arbiter: the widening PR's review |
| Stopgap retirement | judgment-candidate | floor: every inventoried site resolver-managed, a model-answered success from a managed source since widening, no unresolved auth failure; arbiter: Stewardship, 24 h as guidance |

## Fixed limits

fixed-limits:
- Cooldown length = the poller's configured interval (default 15 min) — judgment-candidate; floor: skip the account until the poller has had one interval to re-read it; arbiter: the pool's state (a confirmed repair ends it early). Counterexample rejected: a shorter cooldown re-hits a login the poller has not re-read. Verdict: clears.
- Re-read debounce and breaker after six failures — invariant; basis: external-constraint; evidence: the poller's existing values (QuotaPoller.ts:1330), unchanged by this spec. Verdict: clears.
- No retry of a failing fold call on another account — judgment-candidate; floor: one aborted fold, today's safe outcome; arbiter: the widening step. Counterexample accepted: a fold a second healthy account would have served. Verdict: clears.
- "Below 100% on every window" (walled) — invariant; basis: external-constraint; evidence: the provider's own usage wall. Verdict: clears.
- 24 h observation before retiring the stopgap — judgment-candidate; floor: no unresolved per-account auth failure; arbiter: Stewardship, 24 h as guidance only. Verdict: clears.
- One in-flight request per peer in the `?scope=pool` fan-out — invariant; basis: enumerable-domain; evidence: one answer per peer per request cannot differ, so a second request only adds load. Verdict: clears.
- Lock states that suppress repair and notices (`locked`, `screensaver-or-display-sleep`) — invariant; basis: external-constraint; evidence: CoS eed2f5e2 ("never mark a locked Mac"); calls are not gated, so `unknown` costs nothing. Verdict: clears.
- Sustained no-usable-account trigger (every reading refreshed, or two poller intervals) — judgment-candidate; floor: once per episode, `mac-locked` excluded; arbiter: DegradationReporter. Counterexample rejected: a reading merely stale at boot. Verdict: clears.
- Repeat-failure alarm (a fresh attempt after the cooldown and a completed read, no pool mark) — judgment-candidate; floor: never on one failure; arbiter: #4154's once-per-episode rule. Verdict: clears.
- Argv-size log line (the platform's `ARG_MAX` read at boot) — invariant; basis: external-constraint; evidence: the OS limit, a measurement not a cap. Verdict: clears.

## Carrier commitments

The later steps this spec names (the widening step and PR B) are carried by commitments in the registry (ledger: `docs/specs/carriers/internal-call-pool-login.json`, generated from the registry, never hand-written):

> **CMT-2109** — "Widening spec to the Chief by Wed 9 Dec 2026 18:00 PT" (the widening step, §8: PromptGate first, then the rest of the §2.3 inventory; the fleet-default flip PR; the agenticSessionHeadless exemption's end)
>
> **CMT-2111** — "PR B open by Mon 7 Dec 2026 12:00 PT" (the environment for the other internal calls, §1B)

## Frontloaded Decisions

1. Order (oauth-token > named > pool pick > none), FoldAudit-only, subscription-only, environment
   names: Identity 6fbd4044 and 8990d553.
2. No inherited fallback (§2.2).
3. Picker: `pickInternalCallAccount` with a Claude-only eligibility wrapper; Codex unchanged.
4a. Staged default: the pool login is on for development agents and off on the fleet until readback
    evidence; the locked-down launch is on everywhere regardless. If isolation can't be proven, the
    resolver's launch branch is not shipped.
4. FoldAudit launches locked down: no tools, strict MCP, scratch folder, no setting sources, hooks
   disabled; if the real-CLI gate shows the CLI loads them anyway, refuse such homes
   (`home-settings-unsafe`); if an input can't be isolated or detected, the resolver's launch branch is not shipped
   (an explicit `true` cannot start it). The lockdown applies whatever the switch says.
5. PR C builds FoldAudit's environment itself; it does not wait for PR B or depend on its switch.
6. No eligible account: typed error, no child, fold aborted `no-judge: <reason>`, no #4154 report.
7. Failed pool login: a usage limit holds the account until retry-after or a fresh reading with
   room (no repair, no notice); an auth failure gets a cooldown, then the poller's re-read only (never `observeCliLoginExpired`); a
   repeat failure the pool did not confirm goes to #4154 and excludes the account; PR C builds the
   lock reader where the dev gate leaves it absent.
8. Marker: a private `Symbol()` set at the three call sites (audit, probe, grade), each tagged with its kind; a CI lint restricts who may import it.
9. Probe calls: included (Identity a8b33425 via the Chief 311ea018, 3 Dec).
9a. Breaker: a state-neutral `release()` for the two resolver errors; accepted reverse case: a
    breaker opened by inherited-login rate limits fails closed for FoldAudit until the widening step.
10. `oneShotCompletion` stops reading `ANTHROPIC_API_KEY` from the environment; no caller other than
    `ReloginLastResortProvider` (its vault key, unchanged) is given a key.
11. Rollback: two per-call switches with inline defaults (`intelligence.childEnvAllowlist.enabled`
    through the extended `intelligence` validator; `sessions.internalCallLogin.enabled` through the
    existing `sessions` PATCH); the never-inherited names stay stripped when they are off. The named
    account is its own top-level key, `sessions.internalCallLoginAccount`, in
    `OPERATOR_ONLY_SESSION_KEYS`.
12. Readback rows on disk, written from each attempt; no config home is ever serialized.
13. Stopgaps stay until the widening step meets §4; Stewardship arbitrates retirement.
14. Widening: echo, spec by Wed 9 Dec 18:00 PT (CMT-2109).
15. PR A: echo; date set with Layered Summaries' evaluation (§1A).
16. `ANTHROPIC_BASE_URL` in a server environment: checked by echo on every machine before PR B
    merges; moved by Stewardship if present.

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

## Maturation plan

PR C's pool login is a dev-gated feature (`sessions.internalCallLogin.enabled` through
`resolveDevAgentGate`, with a `DEV_GATED_FEATURES` entry). PRs A and B are on-by-default corrections.

- **test-agent-live:** PR C's whole-fold E2E (audit, probe generation, grading) runs on a throwaway
  pool-only agent under test-as-self with fixture homes, including refusal when no account is eligible
  and the `metered-key-not-approved` case, before the PR opens.
- **dev-agent-live:** on from the release that carries PR C on development agents (unset switch
  resolves on); echo watches the readback on the Laptop and the Studio.
- **fleet:** a one-line PR flips the fleet default, due with the widening spec Wed 9 Dec 2026 (CMT-2109),
  only once the graduation criterion holds.
- **graduation criterion:** pool-sourced, model-answered successes for each of the three fold calls on
  at least two development machines over 48 h, and no unresolved per-account auth failure in the
  readback store (or equivalent evidence the widening PR's reviewer accepts). A zero count is not a pass.
- **dark-window:** at most 14 days on the fleet after PR C's release; if the criterion is not met by
  then, the reason and a new date go on CMT-2109.
- **ladder:** sessions.internalCallLogin
- **ladder rungs:** dev-gated: test agent, then dev agents, then fleet (CMT-2109); the entry is in src/data/feature-ladders.json

## Open questions

*(none)*

## Dates
- Work time, PR C as it now stands (the fold's three calls only): about 22 work hours. Resolver and
  eligibility 4; locked-down launch and real-CLI isolation gate 4; failure path, source dispatch and
  breaker release 4; readback route and peer fan-out 3; lock reader and dev-gated entry 1; the two
  probe call sites (marker, lint, whole-fold E2E) 2; tests across three tiers 4. PR B about half a day
  more (allowlist, oneShotCompletion caller list).
- PR C: Fri 4 Dec 2026 12:00 PT if nothing waits; that needs a test lane by Fri 08:00 PT (the Laptop
  lanes are closed today). Without one, Fri 18:00 PT stands. PR B: Mon 7 Dec 12:00 PT (CMT-2111).
- PR A: §1A. Widening spec: Wed 9 Dec 18:00 PT (§8).
