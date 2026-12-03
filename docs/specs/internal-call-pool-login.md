---
title: The server's own Claude calls — prompt transport, environment, and a pool-managed login
status: draft (merged v1 29 Nov + v2 2 Dec; not converged, not approved)
owner: echo (Subscription Management)
collaborators: Engine (alert path, CMT-110 / PR #4154), Identity (environment names, login order, isolation), Machine Stewardship (overrides to retire), Layered Summaries (FoldAudit proof)
origin: Chief of Staff decision f613b48d (2026-11-29), option A made a real Instar fix; CMT-2088
---

# The server's own Claude calls

This draft merges two drafts I wrote without cross-checking: v1 (29 Nov, three PRs) and v2
(2 Dec, login only). v1's structure stands. v2 adds the readback route, the needs-reauth decision
and the stopgap retirement. The one place they disagree, which login wins, is set out in §2.2 as a
decision for Identity rather than settled by me.

Code read on main 586714b5f (v1) and 71a3820434 (v2). Nothing built. Real-CLI checks: §7.

## Problem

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

Three PRs. A does not wait for B or C.

## 1A. Prompt transport and failure text (PR A)

Both launch paths: `ClaudeCliIntelligenceProvider.evaluate` (non-hardened) and anthropic-headless
`oneShotCompletion`.
- Keep `-p`; drop the prompt from argv; write it on stdin behind `guardChildStdin`. Tools, MCP,
  working folder and turn limit unchanged (Identity 51332853).
- The thrown error never carries the command line (today `evaluate` throws "Command failed:
  <command line>" and callers copy it). Fixing it where it is thrown covers every consumer (§7).
- stderr is kept (the rate-limit classifier needs it), but prompt text echoed in it is cut before
  throwing. The echo is confirmed (§7).
- Order with PR #4154 (same function): rebase if it merges first, else stay off its lines.
- Tests, both classes: prompt absent from argv; Identity bb62ce85's fabricated sign-in label and
  expected-email sentinel absent from argv and the thrown error, including timeout, non-zero exit,
  stderr echo and abort; prompts starting "/" and "-"; a prompt over the OS argv limit; a child that
  exits before reading; a prompt over 10 MB fails clearly. Fake-claude tests that read argv are
  updated, not deleted.
- Status: a draft patch exists (untested, uncompiled); its bytes were handed to Layered Summaries
  on 2 Dec, held on a local branch with push controls kept.

## 1B. Environment (PR B) — names DECIDED by Identity (8990d553, relayed by the Chief 6b64664f, 3 Dec 11:47)

- One **positive allowlist** for the child environment, shared by the hardened and plain paths. It
  drops the blanket `ANTHROPIC_` prefix, which changes the hardened path too.
- **Never inherited** (removed even if present in the server's environment): `ANTHROPIC_API_KEY`,
  `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK`,
  `CLAUDE_CODE_USE_VERTEX`, and ambient AWS/GCP credential and provider settings (`AWS_*`,
  `GOOGLE_APPLICATION_CREDENTIALS`, `CLOUDSDK_*`, `GCLOUD_*`, `ANTHROPIC_VERTEX_*`,
  `ANTHROPIC_BEDROCK_*`: this expansion of "ambient AWS/GCP" into names is mine, for Identity to
  confirm in review; the list is a constant with a unit test per name).
- **Injected only:** the values the resolver selected (§2.2): the chosen account's
  `CLAUDE_CONFIG_DIR`, nothing else credential-shaped.
- **Proxy:** an existing approved host route may pass `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` and
  lowercase `http_proxy`, `https_proxy`, `no_proxy`, and only where the host already requires them.
  Identity approved the names, not any new proxy endpoint: the code passes through what the server
  already has and never sets or adds a proxy value.
- `oneShotCompletion`'s own credential, base URL and config-dir sets stay.
- Rollout evidence: variable names and auth mode per machine only, no values, no credential access
  (Identity 51332853).

## 2. Login from the pool (PR C)

### 2.1 What exists
- `applyClaudeReviewerLogin` (src/core/claudeChildAuth.ts): hardened reviewer calls already take a
  pool login; server.ts wires `configureClaudeReviewerLogin(() => pinnedAccount({ shadow: false })?.configHome ?? null)`,
  or `wallRescue.spawnAccount` when pinning is off. Key or inherited `CLAUDE_CONFIG_DIR` wins; no
  pick fails closed.
- The plain branch copies `process.env` and adds only `applyClaudeChildAuth`: no pool pick. Same for
  `oneShotCompletion`, `ProjectRoundExecution` and `contextBudgetSentinelBoot`'s adapter suite.
- `reportClaudeCallOutcome(outcome, { configHome, source })` + `InternalCallLoginHealth` (PR #4154,
  Engine): the only alert path.

### 2.2 Which login wins — DECIDED by Identity (6fbd4044, 3 Dec 08:15, relayed by the Chief f21d2b41)
Identity's words: "v2, FoldAudit-only first, with written approval for metered key, named/pool
eligibility and explicitly approved inherited fallback that cannot bypass quota/drain. Strip ambient
Anthropic credentials/base URL and alternate provider flags/credentials; inject selected values
only, keep named approved proxy routing." Detailed conditions: Identity 8990d553 (relayed by the
Chief 6b64664f, 3 Dec 11:47); names only, no values.

What this means for the build:
- Order is v2. First PR covers **FoldAudit only** (via `attribution.component`), not plain calls
  everywhere; widening is a later, separate step.
- **Subscription accounts only.** A metered API key needs retrievable, authenticated, written
  approval from Justin covering local API charges for FoldAudit (or an explicit grant that includes
  it) and the machine; a configured key or a general work approval is not enough. Justin's standing
  rule is that paid API tokens are never spent on a local machine without his written approval
  (message 152316, 30 Nov). No such approval exists for FoldAudit, so PR C configures no key and,
  for FoldAudit calls, does not apply a configured key at all. If an approval is ever given, its
  conversation/message ID or approval receipt is cited here and in the decision record, never a
  value, and enabling the key is a separate change.
- Resolver order for FoldAudit calls: named account (if usable) > pool pick > approved inherited
  fallback > fail.
- **Inherited fallback** is off unless explicitly approved per machine
  (`sessions.internalCallLogin.inheritedFallback: true`, no `migrateConfig` default). Even when
  approved it is used only if the inherited `CLAUDE_CONFIG_DIR` is itself a pool account that the
  pool currently reads usable: not at its quota wall, not being drained, not signed out. Otherwise
  the call fails and is reported with `configHome: null`, so it can never get around quota or drain.
- §1B's names are set (see §1B).

The table below is kept as the record of what was weighed. Both orders start with a configured
sign-in key (cloud-key agents unchanged). After that:

| | v1 (29 Nov) | v2 (2 Dec) |
|---|---|---|
| Order | key > inherited `CLAUDE_CONFIG_DIR` > pool pick | key > named account (if usable) > pool pick > inherited env |
| No usable pick | the call fails, as today; no fallback | falls back to the inherited env (today's behaviour), reported with `configHome: null` |
| Stopgap overrides | keep winning; retire by hand | lose to the pool once this ships; retired per §4 |
| Reviewer calls | unchanged (fail closed) | unchanged (fail closed) |
| For | no login a person didn't place is ever used silently; matches the reviewer rule | the pool, which is refreshed and watched, wins; stopgaps stop mattering on their own |
| Against | stopgaps stay load-bearing and invisible | an inherited default can still serve calls when the pool is empty (visible via readback + alarm) |

Also Identity's: plain calls everywhere, or the narrower FoldAudit-only option on record (CoS
f2c3575f, via `attribution.component`).

Either way:
- Rename `configureClaudeReviewerLogin` → `configureClaudeInternalLogin` (old name aliased one
  release), `applyClaudeReviewerLogin` → `applyClaudeInternalLogin`.
- The pick is the one sessions get, so CMT-2091's swap line applies to it; background calls spend
  the account being drained, not the default one. Volume is small (largest seven-day row: PromptGate
  about 1.3k calls).
- Optional `sessions.internalCallLogin.account` (v2): a named pool account, used only while the pool
  reads it usable; otherwise the pick, with the reason in the readback. No `migrateConfig` default.
- The resolver throwing is treated as "no pick".

### 2.3 Coverage
- In: both `evaluate` branches, `oneShotCompletion`, `ProjectRoundExecution`, the context-budget
  sentinel suite.
- Each needs its own yes or no (Engine): `PipeSessionSpawner`, `TelegramLifeline`,
  `agenticSessionHeadless`. `claude-spawn-auth-class.test.ts` is extended: every launch takes the
  internal login or states why not. A lint scan fails CI if a new `claude -p` launch skips it.
- Cost per call: the pick runs on every plain call, about 104 call sites. Engine: cheap enough
  uncached, or a short cache?
- Tier pin: FoldAudit asks for 'fast'; its family pin comes from `foldWiringHelpers.ts:89`
  (pinnedFramework). The proof runs that exact call through the router (Layered Summaries 05644ca1,
  537bc337 30 Nov 01:17).

## 3. Alarms (PR C, stacked on #4154)
- Signed out or expired: `reportClaudeCallOutcome` with the config home; never a second alert path.
- **Decided (Engine left it to us, 30 Nov 01:06):** an `expired`/`signed-out` outcome from a pool
  home marks that account `needs-reauth` through the existing pool path, which starts unattended
  relogin; the next call picks another account. From `configHome: null` it only raises the episode.
- Readback probe, boot and hourly: if the resolver lands on the inherited login and it reads signed
  out (`claude auth status`, no credential read), report `'signed-out'` with source
  `'internal-login-probe'`. Under v1's order this fires when there is no pick at all.
- End dates: logins have a fixed end a refresh cannot move; the CLI warns about 7 days ahead. Read
  each home's warning on a schedule and raise it through CMT-110. Re-signing stays on the approved
  relogin route; nothing here types a secret.
- A Mac at its login window reads every pool login 'unavailable'. The pick skips a home whose last
  check failed for that reason, and the alarm says "this Mac is locked", not "signed out". No
  auto-login or anything that weakens a lock without Justin's explicit yes (CoS eed2f5e2). No
  non-keychain credential route is proposed (CoS 9a785601).

## 4. Readback and retiring the stopgap
- `GET /subscription-pool/internal-login` → `{ source: 'key'|'named'|'pool'|'inherited',
  accountId|null, configHome|null, namedAccountSkippedReason|null, lastOutcome, lastOutcomeAt }`.
  Paths and ids only. `?scope=pool` for every machine at once. One boot log line:
  `Internal-call login: <source> <account|-> (<reason>)`. CLAUDE.md template gets a Registry-First
  row.
- Under v2's order: once a machine reads `pool`/`named` and a real internal call succeeds,
  Stewardship removes its override at the next planned restart, never a separate one. Laptop, then
  M5, then Mama, each verified before the next. Under v1's order the overrides stay until removed by
  a separate decision.

## 5. Proof and isolation (held)
Identity (30 Nov 01:22): no option approved until isolation and behaviour are demonstrated; a
dedicated fixture identity and keychain is preferred. No real-keychain access from a private HOME;
the CMT-2084 locator rule is not built (Identity 5a5d76b0). Parts 1 and 2 do not unblock the Layered
Summaries private-HOME run.

## 6. Tests (in addition to 1A)
- Unit: resolver order under the chosen rule, both sides of every boundary; named account at its
  wall or signed out falls to the pick with the reason; reviewer calls keep fail-closed; resolver
  throw → "no pick".
- Unit (1B): each never-inherited name is absent from the child env when set in the parent; proxy
  names pass only when already present and are never added; only the selected `CLAUDE_CONFIG_DIR`
  is injected.
- Unit: a FoldAudit call with a configured API key and no approval receipt does not use the key.
- Unit: inherited fallback off by default; when on, refused for an account at its wall, being
  drained, signed out, or not in the pool.
- Unit: `expired` from a pool home marks needs-reauth; from `null` only the episode.
- Integration: readback returns the live pick, pool-scoped, never credential text.
- E2E: a server with a pool and a signed-out default makes an internal call that succeeds on the
  pool home, and the readback says so (v2 order), or fails with the alarm raised (v1 order).
- Wiring: every launch path in §2.3 calls `applyClaudeInternalLogin`; the tier-pinned FoldAudit call
  through `foldWiringHelpers` takes the pool login.

## 7. Real-CLI checks (30 Nov 00:2x PT, CLI 2.1.332, Laptop, 14 small calls with harmless text)
- argv vs stdin with evaluate's flags: plain and "/"-leading prompts answer the same. A prompt
  starting "-" or "---" FAILS on argv ("unknown option", stderr repeats the prompt) and works on
  stdin.
- `/cost extra words` runs the built-in command both ways (no model call). Pre-existing, unchanged
  by PR A; a fixed first line avoids it. Separate item.
- Error text kept elsewhere: about 81 `message.slice` sites; fixing at the throw covers them.
  Correction: foldAudit keeps 200 characters in memory, but `foldShadowLog.codesOnly` drops them
  before the row is written.

## 8. Open questions
- **Identity:** answered (6fbd4044, 8990d553). Remaining: none.
- **Engine:** pick cost; the three extra launch sites; stack order with #4154.
- **Me:** whether `evaluate`'s reject text has other consumers that store it.

## Dates
- Merged draft to the Chief and Engine: Thu 3 Dec 12:00 PT. Then Identity's decisions, Engine's
  review of the alert parts, `/spec-converge`, the Chief's approval.
- Work time for PR C: about 2 working days (resolver, five launch paths, readback route, alarm
  wiring, three test tiers).
- Identity answered §2.2 on Thu 3 Dec 08:15, so the build starts today. PR C (FoldAudit-only):
  Fri 4 Dec 18:00 PT, provided the Chief approves the updated spec by Fri 09:00 PT; each hour later
  moves it an hour.
- PR B: Identity's names are in (8990d553); it can go with PR C. PR A follows Layered Summaries' evaluation of the draft patch.
