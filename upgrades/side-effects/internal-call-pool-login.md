# Side-Effects Review — the fold's three Claude calls: locked-down launch, pool login

**Version / slug:** `internal-call-pool-login`
**Date:** `2026-12-03`
**Author:** `echo`
**Second-pass reviewer:** `independent general-purpose reviewer agent` (required: the change adds a refusal gate in front of a model call and touches the LLM circuit breaker)
**Change class:** `Change class: capability — ladder: dark: sessions.internalCallLogin`

Spec: `docs/specs/internal-call-pool-login.md` (v15, converged in six rounds at the Tier 2 cap, direction approved by the Chief 18ae6310, text approval pending). Plain version: `docs/specs/internal-call-pool-login.eli16.md`. Report: `docs/specs/reports/internal-call-pool-login-convergence.md`.

## Summary of the change

The context fold's three Claude calls (the handoff audit in `foldAudit.ts`, probe-question generation in `foldProbe.ts`, grading in `foldGrade.ts`) used to launch through the hardened reviewer path with `--setting-sources user` on whatever login the server inherited. The real CLI (2.1.336, measured here on 3 Dec) loads a home's `hooks`, `env` and `apiKeyHelper` under that launch, so a pool home could put a pay-per-use key or a hook under a fold call. This change does two things, kept separate:

1. **Lockdown, on every agent, whatever the switch says.** Each marked fold call now launches with `--setting-sources ''`, `--settings '{"disableAllHooks":true}'`, no tools, strict MCP, one turn, a scratch cwd, and an environment built by a positive allowlist (`buildFoldCallChildEnv`) that drops every never-inherited name (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX`, the AWS/GCP names). With the switch off, or no resolver, the inherited `CLAUDE_CONFIG_DIR` and today's sign-in key are added back (today's login choice); only a resolver-decided call drops them. A real-CLI gate test proves each settings input the spec names is kept out, each with a positive control (see Under-block for the measured set).
2. **Pool login, dev-gated.** `InternalCallLoginResolver` (`src/core/internalCallLogin.ts`) picks the login in a fixed order: a configured subscription oauth-token that will actually be injected, then `sessions.internalCallLoginAccount`, then the pool's own `pickInternalCallAccount` over fit accounts (reading valid, not cooling, not excluded, home not unsafe). None fit ⇒ `NoEligibleLoginError(reason)` before any child starts; the fold maps it to `no-judge: <reason>`. After a pool-login failure: one poller interval of cooldown plus a `requestRead`; a usage limit holds the account until its window resets or a fresh reading; a repeat auth failure after the cooldown and a completed read, with the pool still reading the account as active, reports once and excludes the account until its status or stored-credential fingerprint changes. The resolver never marks an account. `sessions.internalCallLogin.enabled` omitted ⇒ live on a development agent, dark on the fleet (`resolveDevAgentGate`, registered in `DEV_GATED_FEATURES`). Off returns the calls to today's login choice only.

Also: one shared-evidence row per resolver-decided call (`fired` / `held` / `error`, feature id `sessions.internalCallLogin`) so the maturation ladder reads what the switch did; a state-neutral `release()` on `LlmCircuitBreaker`, used by the wrapper for `NoEligibleLoginError` and the account-scoped `AccountUsageLimitedError`; a readback store and route `GET /subscription-pool/internal-login` (`?scope=pool`), account ids only; `sessions.internalCallLoginAccount` added to `OPERATOR_ONLY_SESSION_KEYS`; a CI lint restricting who may import the marker; an awareness entry; a release-note fragment.

Files: `src/core/internalCallLogin.ts` (new), `src/core/ClaudeCliIntelligenceProvider.ts`, `src/core/CircuitBreakingIntelligenceProvider.ts`, `src/core/LlmCircuitBreaker.ts`, `src/core/devGatedFeatures.ts`, `src/core/types.ts`, `src/monitoring/foldAudit.ts`, `foldProbe.ts`, `foldGrade.ts`, `foldShadowRunner.ts`, `src/server/routes.ts`, `src/server/AgentServer.ts`, `src/commands/server.ts`, `scripts/lint-fold-call-marker-imports.mjs` (new), `src/data/awareness/fold-calls-pool-login.md` (new), `package.json` (lint chain), `src/data/feature-ladders.json` (ladder entry `sessions.internalCallLogin`), `src/data/state-coherence-registry.json` (the readback store, fixed-cardinality), `src/data/stageBCertifiedSet.ts` (exclusion with reason), `scripts/framework-name-ratchet-baseline.json` untouched (literals keyed off `CLAUDE_CODE_FRAMEWORK`), `upgrades/next/fold-calls-pool-login.md`, tests in all three tiers plus the real-CLI gate.

## Decision-point inventory

- **Refuse to start a fold child when no login is fit** (`InternalCallLoginResolver.resolve`, and `planFoldCallLaunch` for an agent holding only a metered key with the switch off: `metered-key-not-approved`, no child) — add — the one invariant: an irreversible spend on an unfit or unapproved login never happens; the fold aborts `no-judge`.
- **Which login a fold call uses** (order key → named → pool pick) — add — deterministic order; ranking within the pool is the pool's own existing `pickInternalCallAccount`.
- **Eligibility floor** (reading valid, not cooling, not excluded, home not unsafe) — add — deterministic signals, each with its own test; none is an LLM judgment.
- **Breaker treatment of a refusal or an account-scoped usage limit** (`release()`) — add — state-neutral; a breaker opened by real rate limits still refuses (accepted reverse case).
- **Lockdown launch flags and env allowlist** — add — applies to every marked call regardless of the switch.
- **Outcome dispatch by source** (key/today's login → `reportClaudeCallOutcome`; named/pool → the resolver) — add — key-health and the no-key InternalCallLoginHealth hear exactly what they heard before.
- **Pool account status marking** — pass-through — the poller's rules are untouched; the resolver only asks for a re-read.
- **Fold's `no-judge` policy** (§9.3: no fold without its judge) — pass-through — the reason is added to the same outcome.

---

## 1. Over-block

- An account whose reading is stale (older than `quotaFreshnessMs`) is skipped even if it would work. This is the pool's own freshness rule applied to a new consumer; the no-account notice says why. Accepted.
- During a cooldown the account is skipped for one poller interval even if the failure was a transient CLI error misread as auth. `classifyClaudeAuthFailure` is the same classifier the key path uses; a pool-confirmed repair (status or fingerprint change) ends the cooldown early.
- A home carrying a listed leaking or unproven input is refused. Both sets are empty on this CLI (proven by the gate, five inputs each with a positive control), so nothing is refused for that reason today.
- With the switch on and every account unfit, the fold stops where today it would have run on the inherited login. This is the spec's intent (no inherited fallback), approved by the Chief and conditioned by Identity.
- An agent holding only a metered key (no sign-in token, no inherited login) is refused in the off state too (`metered-key-not-approved`), where today its fold calls ran on that key. Identity's condition (f72d6f36); the only spend it prevents is the one the rule forbids.
- The lockdown drops `ANTHROPIC_MODEL` and the like from the child env. The model travels on `--model`, so no legitimate model choice is lost (`resolveCliFlag` maps the tier).

## 2. Under-block

- A pool account whose stored credential is valid but belongs to a different email than the pool believes: the resolver trusts the pool's identity (`identityDrifted` excluded by `isLocallyExecutable`); drift the pool has not yet detected is not caught here.
- The exhausted-self-heal exclusion needs a completed read after the first failure. If the poller never reads (stalled), the account cools repeatedly and is never excluded; the no-account notice fires after two intervals, so the condition is still visible.
- The real-CLI gate measures the five inputs the spec names, each with a positive control: hooks, `env`, `apiKeyHelper`, an installed and enabled plugin's hook, and the config home's CLAUDE.md (the file `--setting-sources user` loads; HOME's `.claude/CLAUDE.md` is not read when `CLAUDE_CONFIG_DIR` is set, the cwd's only with the `project` source). All five are proven isolated on claude 2.1.336, so `LEAKING_HOME_INPUTS` and `UNPROVEN_HOME_INPUTS` are both empty. An input that ever loses its positive control goes to `UNPROVEN_HOME_INPUTS` and a home carrying it is refused rather than trusted on an unproven negative. A new input a future CLI adds is not measured until added to `HomeSettingsInput`.
- The lock reading is advisory: calls are not gated on it (by design), so a fold call can run on a locked Mac; only repair requests and notices are suppressed.

## 3. Level-of-abstraction fit

The login choice lives in one module beside `claudeChildAuth`, injected into the provider through a configure hook, the same shape as the configured-key path. The call sites only mark their options; they know nothing about accounts. The lockdown lives in the provider, where the argv and env are built, not in the three call sites. The breaker gets the smallest possible new verb (`release`) rather than a new error taxonomy. The readback is its own small store, not a field on the pool. The pool's own ranking and freshness are reused, not re-implemented.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

The one blocking decision (refuse to start a child) is a deterministic invariant on irreversible spend, which the signal-vs-authority principle allows: there is no competing signal to weigh, only "a fit login exists" or not, and the floor is conservative (don't spend). Everything else is a signal: cooldowns and holds steer the next pick; the exhausted report and the no-account notice are deduped degradation events; the readback records. No LLM holds authority here, and no brittle string check blocks anything: the usage-limit and auth classifiers are the existing ones, and a misclassification costs one interval of cooldown, never a dropped message.

## 4b. Judgment-point check (Judgment Within Floors standard)

The refusal is classified `invariant` in the spec's Decision points table. The eligibility inputs are each deterministic (a timestamp, a status, a fingerprint, a file). The spec classifies the no-account notice timing and the exhausted-self-heal trigger as judgment candidates with deterministic floors (two poller intervals; one completed read), and both are implemented at the floor only. No new heuristic sits at a competing-signals point.

---

## 5. Interactions

- **ClaudeKeyHealth / InternalCallLoginHealth (cloud-key-internal-calls):** key-source and today's-login outcomes still flow through `reportClaudeCallOutcome`, so neither monitor changes behaviour. Resolver-chosen outcomes do not, by design. The one exhausted report goes through the same listener with a fold-scoped `impact` on `ClaudeCallContext` (new optional field), so InternalCallLoginHealth's notice reads "The fold check on pool account X" and names the account, never "the server's safety checks are not running"; on an agent that has a key the listener drops the context and prompts a key probe instead: harmless, the probe decides. There is no second notice.
- **QuotaPoller:** `requestRead` is the existing debounced request; `lastCredentialFingerprint` and `pollInterval` are read, never written. No new poller state.
- **SubscriptionPool:** `list`, `isLocallyExecutable`, `pickInternalCallAccount` are read-only. No status is written.
- **LlmCircuitBreaker and the per-feature metrics:** `release()` is only reached for the two typed errors; `onResolved` / `onRateLimited` paths are unchanged. A breaker opened by real limits still sheds fold calls (accepted). A refusal before any child is recorded as a `shed` row (no round-trip ran), not an `error` of FoldAudit/FoldProbe/FoldGrade, so a dev agent with every account unfit does not inflate those features' error rates; an account-scoped usage limit, where a child did run, stays an `error` row.
- **Fold shadow runner:** the `aborted` outcome is unchanged; the reason gains a sub-code the codes-only filter keeps.
- **Maturation ladder / feature evidence:** rows go through the shared `featureEvidence` singleton (no new file); the ladder entry's bars read them. A key or inherited login writes no row, so the switch is never credited with calls it did not decide.
- **The hardened reviewer path (PromptGate etc.):** untouched; the fold branch is selected only by the marker. The widening step is the spec's §8.
- **PR B (environment allowlist):** independent. The fold's env builder is its own; PR B's switch has no effect on fold calls.
- **MachineLockStateReader:** a second reader instance with its own 5 s cache; read-only probes; no interaction with the machine-maintenance reader beyond sharing the helper binary.

---

## 6. External surfaces

- **New route** `GET /subscription-pool/internal-login` (+ `?scope=pool`), bearer-gated like the rest of the prefix; account ids only, never a config home (tested). Pool scope keeps one in-flight read per peer (concurrent callers share it) and labels a peer `not-supported` (404, older version), `http-<status>`, `bad-shape`, `timeout` or `unreachable` under `unknown[]`.
- **New config keys** `sessions.internalCallLogin.enabled` (dev-gated, PATCH-able) and `sessions.internalCallLoginAccount` (operator-only, refused over PATCH).
- **Child processes:** the fold's `claude` children now see a short env and different flags. A pool home's hooks no longer run for them (that is the point).
- **Operator notices:** two deduped degradation events (`InternalCallLogin`: sustained no account; exhausted self-heal), plain-language, routed through the existing reporter.
- **Spend:** which pool account pays for fold calls changes on development agents. Never a pay-per-use key; never the inherited login when the switch is on.
- **Timing:** the lock reading is cached and never awaited on the pick; the resolver adds no await to a fold call.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no dashboard, approval-page or form file is touched. The new route is read by the agent and by tests; its plain words are in the awareness entry.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen a person sees is touched.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

**machine-local BY DESIGN**, justification `physical-credential-locality`: a Claude login lives on one disk, so which login a fold call on this machine uses, its cooldowns and its exclusions, are facts about this machine's logins. The readback is **proxied-on-read**: `?scope=pool` reads each peer's own route by shape and lists an unreachable peer as `unknown`, never guessed. Notices go through the existing DegradationReporter, which is already one-voice gated. No durable state travels with a conversation: the readback is per-machine observability, and a fold on another machine runs on that machine's logins.

**Status surfaces:** `GET /subscription-pool/internal-login` (new; `enabled`, `namedAccountId`, `lockdown: 'always'`, `windowStart`, per-kind `last`/`counts`/`successes`/`unresolved`; `?scope=pool` adds `machines[]` + `unknown[]`). The boot log prints one line naming whether the resolver is live. `/capabilities` picks the route up through the existing `/subscription-pool` prefix.

---

## 8. Rollback cost

- **The pool-login part:** `sessions.internalCallLogin.enabled: false` returns the three calls to today's login choice at the next call (read per call, no restart). Nothing persists that acts: the readback file is observability; cooldowns and exclusions are in memory.
- **The lockdown:** has no switch by design (it closes a real leak on the real CLI). Rolling it back means reverting the provider's fold branch; the spec records why no switch exists. If a future CLI rejects `--setting-sources ''`, the gate test fails on the machine that has it, and the fold's calls would fail loudly as `invalid` (not silently run unlocked).
- **Hot-fix path:** revert the PR; no migration, no state repair; the readback file can be deleted.

---

## Conclusion

The review changed one thing mid-build: the fresh post-round reviewer (Chief point 5) showed that gating the lockdown behind the staged default would have left the fleet's fold calls loading a home's settings, so the lockdown now applies regardless of the switch (spec v14). The real-CLI gate then confirmed both the leak under today's flags and the isolation under the new ones, for all three inputs, each with a positive control. The second-pass reviewer (below) raised four concerns; all four were fixed in the build before the trace (the artifact's env-strip sentence; the gate's two missing inputs, both now measured with a positive control and proven; the exhausted-login notice now scoped through `ClaudeCallContext.impact`, one notice not two; refusals recorded as `shed`, not `error`), plus two of its minors (one in-flight read per peer with the spec's `not-supported` label; the ladder plan now states the spec's graduation rule). The gate's five inputs ran green on the Laptop after the fixes. Clear to ship once the Chief's text approval lands on the spec.

---

## Second-pass review (if required)

**Reviewer:** independent general-purpose reviewer agent (read-only, 3 Dec 2026; two passes)
**First pass: concern. Second pass, after the fixes below: concur** (change class affirmed both times: `capability — ladder: dark: sessions.internalCallLogin` is right; no `class-challenged`). On the second pass the reviewer re-ran the real-CLI gate itself on the Laptop (6/6 on claude 2.1.336, all five inputs with their positive controls) and the route integration file (5/5), and found every concern and minor resolved in code, tests and spec. One small residual: the claudeMd lockdown negative ("no captured body carries the canary") could pass vacuously if a future CLI never reached its first API call. **Fixed before the trace:** that case now also asserts a request was captured under the locked-down launch. The reviewer confirmed this section describes its review fairly.

Concerns raised on the first pass, and how each was resolved before the trace:
- Artifact Summary item 1 said the inherited `CLAUDE_CONFIG_DIR` is dropped "whatever the switch says"; the code re-adds it when the switch is off or no resolver is wired (`planFoldCallLaunch`). **Fixed:** the sentence now says only a resolver-decided call drops it; the spec's §2.2 wording was already right.
- The spec's §2.2 names five gate inputs; the first gate measured three (hooks, `env`, `apiKeyHelper`), and the narrowing was unrecorded. **Fixed:** the gate now installs and enables a plugin in the throwaway home with the CLI's own commands (positive control fires its SessionStart hook; locked down does not) and looks for the config home's CLAUDE.md canary in the request body captured by a local endpoint standing in for the API (positive control: present under today's launch; absent under the locked-down one). Both proven; the spec's §2.2 records the method and the measurement, and `UNPROVEN_HOME_INPUTS` exists for any input that ever loses its positive control.
- The exhausted-login report had no scoped impact, so `InternalCallLoginHealth` would have said "the server's safety checks are not running" and a second notice followed. **Fixed:** `ClaudeCallContext.impact` (scope, fallback, advice) added and honoured by the monitor; the resolver's report carries the fold scope and the account id; the duplicate DegradationReporter notice is gone. Unit test added.
- A refusal before any child was recorded as an LLM `error` row for the fold feature. **Fixed:** recorded as `shed` before `release()`; an account-scoped usage limit (a child ran) stays `error`. Unit test added.
- Minors: one in-flight pool-scope read per peer and the spec's `not-supported` label added (integration test added); the ladder plan now states the spec's graduation rule. `router-pool` stays a typed readback source the widening (§8) will write; recorded, not changed.

**Tooling review (Chief-routed, 21:19 3 Dec):** **Reviewer:** echo-gemini-support, read-only on head 221c44d6e9 (21:22 3 Dec). **Concur** on the real-CLI gate test and its skip (it skips only when no `claude` program is found; a present but broken program runs and fails; positive controls stop a vacuous pass). **Concern** on the marker lint: it checked one line at a time, so a multi-line import, a dynamic `await import()` destructure, a namespace import and a re-export got past it. **Fixed:** the lint is now per file: a file that references the internalCallLogin module in any of those ways and names `markFoldCall`, `foldCallKind` or `isFoldCall` is flagged at each naming line, keeping the tracked deferred exception; a new unit test covers all four shapes plus the clean cases, and the tree stays clean. The header nit (five allowed files, not four) is fixed. Re-read by the reviewer on 6709811e4f (21:21 3 Dec): **concur**. Their one non-blocking residual, a wildcard `export * from` barrel of the module, is closed too: the lint flags it by itself, with a test case.

---

## Evidence pointers

- Real-CLI gate: `tests/integration/fold-call-isolation-gate.test.ts` (ran green against claude 2.1.336 on the Laptop, 3 Dec 2026: hooks, env, apiKeyHelper, an installed plugin's hook and the config home's CLAUDE.md each loaded under `--setting-sources user` and none under the locked-down launch).
- Whole-fold E2E on a pool-only agent: `tests/e2e/fold-calls-pool-login-alive.test.ts` (three fold steps on a pool home, locked down; refusal before any child with every account unfit; fleet default still locked down on today's login).
- Unit: `tests/unit/internalCallLogin.test.ts` (26), `ClaudeCliIntelligenceProvider-foldCall.test.ts` (15, including the key-only agent with the switch off: sign-in token when configured, explicit refusal and no child when only a metered key is held), `LlmCircuitBreaker-release.test.ts` (8), `fold-calls-no-eligible-login.test.ts` (7), `devGatedFeatures-wiring.test.ts` (registry entry).
- Integration: `tests/integration/internal-call-login-route.test.ts` (4).
- Spec convergence report with the fresh review attached: `docs/specs/reports/internal-call-pool-login-convergence.md`.
