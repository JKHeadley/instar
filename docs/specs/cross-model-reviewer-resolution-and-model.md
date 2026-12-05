---
title: "Cross-model reviewer: load the newest instar, name the real failure, allow a model override"
slug: "cross-model-reviewer-resolution-and-model"
author: "echo (Scaling the Test Line, topic 145097)"
status: "draft"
parent-principle: "No Silent Degradation"
eli16-overview: "docs/specs/cross-model-reviewer-resolution-and-model.eli16.md"
commitment: "CMT-2072 (origin m_cc2ec651a91f03f85abb19bfe5e7e8f7); handles feedback fb-b5946d0f-a99 and fb-15744a5a-291"
lessons-engaged: "No Silent Degradation; Verify the State, Not Its Symbol; Signal vs Authority; Migration Parity"
review-convergence: "2026-11-29T03:14:13.293Z"
review-iterations: 3
review-completed-at: "2026-11-29T03:14:13.293Z"
review-report: "docs/specs/reports/cross-model-reviewer-resolution-and-model-convergence.md"
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "the script's own external pass is what this spec repairs (stale repo dist pins gpt-5.5, refused on the ChatGPT account); direct codex exec -m gpt-6.2-astra reads ran in rounds 1-3 outside the script"
single-run-completable: true
frontloaded-decisions: 10
cheap-to-change-tags: 0
contested-then-cleared: 2
approved: true
approved-by: "echo (Scaling the Test Line) on 2026-11-28 19:15 PST after reading docs/specs/reports/cross-model-reviewer-resolution-and-model-convergence.md; the fix was directed by the Chief of Staff session 2026-11-28 17:35 PST (message 52d888a2). Amends neither the constitution nor the protected list, so the operator's approval is not required."
---

# Cross-model reviewer: load the newest instar, name the real failure, allow a model override

## Problem

Every spec converged on Echo on 2026-11-28 recorded `cross-model-review: degraded-all-rounds`, including the test-machine self-heal spec (CMT-2069, six rounds). The external GPT-tier pass never ran through the sanctioned script, for reasons the script hid. Verified that day:

1. **A stale repo build shadows the installed package.** `skills/spec-converge/scripts/cross-model-review.mjs` `moduleCandidates()` tries `<ROOT>/dist/core/crossModelReviewer.js` first, then the agent's shadow install, then `node_modules/instar`. On the Studio the agent-home checkout's `dist/` is an old build (its codex tier map still names `gpt-5.5` as the `capable` model) while the installed package (1.3.2131) names the GPT-6 family. The script loaded the old build and pinned `gpt-5.5`.
2. **The account refuses that model.** codex-cli 0.171.0 on a ChatGPT account answers "The 'gpt-5.5' model is not supported when using Codex with a ChatGPT account"; `gpt-6.2-sol` and `gpt-6.2-astra` answer on the same account.
3. **The failure is reported as `error`.** `classifyReviewFailure` (src/core/crossModelReviewer.ts:2264) keeps no message text, so the round log shows `degraded: error` and the operator cannot tell a refused model from a crash, a missing `node` on PATH (exit 127, also `error`), or a network fault.
4. **Detection says available.** `--detect-only` reports codex available because detection checks the binary and the auth file only; a dead reviewer therefore records an activation and makes the external pass mandatory for seven days while never once succeeding.
5. **No model override on the command line.** `runCrossModelReview` accepts `codexModelOverride: 'astra' | 'sol'` (src/core/crossModelReviewer.ts:1412) and the wrapper exposes no flag for it; the operator's only way around a refused model was a hand-edited copy of the script.
6. **Gemini.** `gemini` 0.71.1 with a personal OAuth login is retired by Google ("This client is no longer supported for Gemini Code Assist for individuals… migrate to the Antigravity suite"); detection says available for the same reason as 4.

Echo runs the `/feedback` pipeline itself, so the two feedback items filed for this were circular (Chief of Staff, 52d888a2); this spec is the direct fix and closes both.

## What already exists (foundation, read on main ba179e18)

- `moduleCandidates()` / `loadModule()` in the wrapper, with `tests/integration/cross-model-review-module-resolution.test.ts` asserting the candidate ladder end to end through a child process and the surfaced `resolvedModulePath`.
- `classifyReviewFailure` already distinguishes `weekly-pool-exhausted`, `rate-limited` and `timeout` by error class and message text; everything else is `error`.
- The codex family's `review()` resolves the model from `detection.model` or the tier map, applies `codexModelForCliAsync` for older CLIs, and runs the model-resolution canary before invoking the provider (src/core/crossModelReviewer.ts:1476-1505).
- `aggregateRoundOutcomes` and the frontmatter disclosure (`cross-model-review`, `cross-model-review-reason`) already carry a per-round reason to the report; they only need a better reason.
- The activation history (`state/framework-activation-history.jsonl`) drives the 7-day mandatory-check.

## What this adds

**A. Prefer the newest instar module, and say which one loaded.** `moduleCandidates()` keeps its ladder but `loadModule()` reads the `package.json` version at each existing candidate's package root (`path.resolve(dirname(candidate), '..', '..', 'package.json')`; for `dist/core/crossModelReviewer.js` that is the directory holding `dist/`) and loads the highest version; a candidate with no readable version sorts last. A checkout candidate (a package root that also has `src/`) whose `dist/core/crossModelReviewer.js` is older than its own `package.json` is a stale build whatever its version says: it sorts below every installed candidate and the script prints "dist older than package.json: rebuild". (A `git checkout` or `npm install` that touches `package.json` without a rebuild trips this rule too; the consequence is benign, the installed candidate is preferred and the line says why.) The rule cannot see a stale build copied in after the manifest changed; that case is bounded by the version comparison and named as a limit. When the checkout candidate exists but is skipped, the script prints one stderr line naming both versions and paths, and `--detect-only` adds `resolvedModuleVersion` and `skippedStaleModule: { path, version, reason }`. On a version tie the installed candidate wins over a checkout unless the checkout's `dist` is newer than its own `package.json`; a build with unknown provenance (no `package.json`, or no readable mtimes) sorts last. The checkout still wins when it is strictly newest and freshly built, or the only candidate, so the existing integration test keeps its meaning. Test fixtures include two candidates with equal manifest versions and different compiled tier maps. All candidates are written by the same principal (the script's own location decides `ROOT`; nothing is taken from the cwd), so the preference adds no new code-loading exposure.

**B. Keep the provider's reason.** `classifyReviewFailure` returns, in addition to the class, a `detail` rendered only from fixed templates and validated fields, never from copied text: for `model-unsupported`, `codex refused model <model> on this account` (the model is the one the reviewer passed, not text from the provider); for `client-retired`, `gemini client retired by the vendor`; for `timeout`, `rate-limited` and `weekly-pool-exhausted`, the canonical sentence alone; for `error`, `provider error (<ErrorClassName>, exit <code|signal|none>)` with the class name and exit status taken from the error object, plus one of a closed set of diagnostic tags when the message matches it (`binary-not-found`, `permission-denied`, `codex-json-error`), and no other text. The codex `{"type":"error"...}` JSON line is parsed, but its `message` field is used only to choose the class and tag, never rendered. Every detail is at most 200 characters by construction (the longest template plus a 64-character model id), so no truncation or redaction is needed; the wrapper's own `main().catch` path is changed to render the same way instead of `err.message.slice(0, 200)`. A unit test embeds a sentinel string inside a valid codex error message and inside a thrown provider error, and asserts it reaches neither stderr nor the report. The prompt never appears: codex and gemini read it on stdin and do not echo it on stderr, and nothing here copies free text.

**C. One bounded retry on `model-unsupported`.** When the codex family's first call fails with `model-unsupported`, it retries exactly once with the other reviewer-grade tier (the `balanced` model, today `gpt-6.2-sol`, when the `capable` one was refused; the `capable` model when a `--codex-model sol` run was refused), through the same `codexModelForCliAsync` and canary, records both attempts in the result (`attempts: [{ model, reason, detail }]`), and the flag names the model that ran. The retry model is compared after the older-CLI mapping (`codexModelForCliAsync`); when it resolves to the same model that just failed, the duplicate call is skipped and the result degrades at once. A second refusal degrades with `model-unsupported` and both details. A mixed outcome (first `model-unsupported`, retry `timeout` or `rate-limited`) reports the retry's reason and keeps both attempts. The outcome record (D) carries `refusedModels`: the distinct effective models the account refused in this review; suppression in D requires at least two distinct refused models, so a refused `--codex-model sol` alone never marks a working default reviewer inactive (test: sol refused, then a default astra review succeeds and records `ok`). The retry never crosses families and never runs on any other reason.

**D. A dead reviewer is named, not laundered.** The activation history gains a second record kind, `outcome` (`{ kind: 'outcome', ts, framework, runId, specHash, result: 'ok' | 'model-unsupported' | 'client-retired' | 'weekly-pool-exhausted' | 'rate-limited' | 'timeout' | 'error', refusedModels: string[] }`; `ts` as the observations already use), written by the wrapper after every real review. `runId` identifies one convergence: the wrapper takes `--run-id <id>`, and `/spec-converge` mints one at round 1 and passes it to every round; when absent the wrapper uses the `specHash` and says so, with the documented limit that two convergences started from identical text then share an identity. The history writer (`recordFrameworkActivationObservation`) is changed to hold an exclusive lock file for the whole read-modify-write, cap enforcement included, with a short bounded wait, so two concurrent writers can neither drop an in-window activation (which would lift the mandate) nor drop a recovery `ok`; a unit test starts two writers from the same history and asserts both lines survive. Existing records keep their shape and read as observations. `weekly-pool-exhausted`, `rate-limited`, `timeout` and `error` outcomes are recorded and leave the family eligible for the next call. Two separate uses of the records:

- *Detection honesty (machine-wide).* `--detect-only` reads the latest `outcome` per framework before recording availability: a framework whose latest outcome is `client-retired`, or `model-unsupported` with at least two distinct `refusedModels`, is recorded `frameworks: { <id>: false }` with `reasons: { <id>: <result> }` and listed under `inactive` with that reason, so binary-plus-auth detection can no longer re-arm a dead reviewer by itself.
- *Skipping the dead call (this convergence only).* On rounds 2+ (the existing `--round N` flag, default 1, is the carrier) the wrapper skips a family only when an `outcome` record with the SAME `runId` already shows that family retired, or refused on at least two distinct effective models, in this convergence (the same threshold detection uses); a single refused model (for example a round-1 `--codex-model sol`) never skips the family, and another convergence running on the machine cannot change the decision (test: two interleaved convergences from identical spec text with opposite outcomes). The skip is printed in the banner with the reason.

This is a signal only: `wasNonClaudeFrameworkActiveWithin` keeps its union-over-time rule (a framework active at any point in the window keeps externals mandatory), so a self-authored outcome can never lift the mandate. SKILL.md Phase 3 gets one clarifying sentence: a framework that is *inactive with a recorded outcome carried in the banner* is not the "available at round 1, gone at round N" deactivation that fails report validation; that rule guards the state (an operator switching a reviewer off to dodge it), and an honest recorded refusal is the opposite case. Recovery: an explicit `--family <id>` run always probes that framework regardless of the latest outcome, and round 1 of any later convergence tries it once; a successful review writes `outcome: ok`, which makes it `available` again.

**E. `--codex-model sol|astra`.** The wrapper maps it to `codexModelOverride`; any other value is refused with the two accepted values named; with `--family` naming another framework it is refused ("only applies to codex-cli"); without `--family` it applies to the codex family only. The round log records the override.

**F. Migration parity.** VERIFIED: `PostUpdateMigrator` already syncs `skills/spec-converge/scripts/cross-model-review.mjs` from the bundled package to every template root with `alwaysOverwrite: true` (src/core/PostUpdateMigrator.ts:3713-3717, label "spec-converge cross-model-review enabledFrameworks plumbing"), so installed agent homes receive the new script content on the next update with no new step. The classifier change ships in `dist`. No config key is added.

## Decision points touched

- Which module loads — invariant; basis: enumerable-domain; evidence: candidates are the three fixed paths plus the resolvable package; the highest readable package version wins, ties keep the existing ladder order, unreadable versions sort last.
- Failure classification — invariant; basis: external-constraint; evidence: the two new wordings are the exact strings codex-cli 0.171.0 and gemini 0.71.1 emit (observed 2026-11-28 16:52-17:20 PST on the Studio and Laptop); unknown text stays `error` with its detail attached, never a guessed class.
- Retry budget on `model-unsupported` — invariant; basis: irreversible-consequence; evidence: each attempt spends the account's quota on a full spec read; the codex tier map has exactly two reviewer-grade models, so one retry onto the other tier exhausts the options, and a second refusal means the account, not the model, is the problem.
- Skipping a dead framework within a convergence — judgment-candidate; floor: the deterministic rule in D (an outcome with this convergence's `specHash` showing refusal or retirement ⇒ skip on rounds 2+; round 1 of the next convergence tries again; the mandatory-check is untouched); arbiter: the spec author reads the report banner, which still prints the ⚠ non-ran state, and decides whether to converge.
- Suppression threshold (two distinct refused effective models, or a retired client) — invariant; basis: enumerable-domain; evidence: the codex tier map offers exactly two reviewer-grade models (balanced, capable); both refused is every option refused, one refused is one option refused.
- `detail` content — invariant; basis: enumerable-domain; evidence: the detail is one of a closed set of templates with validated fields (class, model id, error class name, exit status, diagnostic tag), so its length is bounded by construction (under 200 characters) and no free text can enter it.

## Frontloaded Decisions

- Prefer the newest package, do not forbid the checkout: a developer building in a checkout still gets their build when it is newest.
- `detail` is built from approved fields, bounded to 200 characters and stripped; it is a provider error line, not reviewer output, so it does not enter the "reviewer output is quoted untrusted data" rule's scope, and it never contains the spec. It appears in the banner and the round log only; the frontmatter `cross-model-review-reason` carries the class and the model, never the free-text detail, so the quoted YAML scalar stays parseable for `/instar-dev`.
- Retry only within the codex family and only on `model-unsupported`.
- No config knob for the model: the flag is per-run; the tier map in `src/providers/adapters/openai-codex/models.ts` stays the default.
- Gemini is marked `client-retired`, not removed: a future login kind may revive it.
- The stale `dist/` in the Studio checkout is not rebuilt or deleted by this change (Stewardship owns that checkout); the script simply stops preferring it.
- The `inactive` record is a signal, never authority over the mandatory-check (it is written by the principal whose convergence would benefit from skipping externals).
- Fixtures: the classifier tests feed the real captured codex `--json` lines and gemini stderr from 2026-11-28 (saved under `tests/fixtures/cross-model/`, scrubbed of account ids, e-mails, session ids and home paths before commit), not hand-typed wording; the retry tests use provider stubs: one that refuses every model (terminal `model-unsupported`, `refusedModels` has two entries, detection marks inactive), one that refuses astra and accepts sol (two attempts, flag names sol, `outcome: ok`), and one `--codex-model sol` refusal followed by a default astra success (no suppression); a test runs two interleaved convergences with opposite outcomes and asserts each skips only on its own records.
- The change touches a dev-only script and a classification helper; nothing in the agent runtime changes, so fleet exposure is the script refresh the migrator already does.

## Multi-machine posture

- Module choice, classification, retry, flag: machine-local by nature of a local script run, with no state; the activation history is already a per-machine file read only by that machine's convergence runs. machine-local-justification: hardware-bound-resource — the candidates are files on this machine's disk and the installed version differs per machine by design (the self-heal spec exists because machines drift); no cross-machine read is meaningful.

## Self-heal before notify (Standard B)

Not a watcher: a one-shot script run. The retry in C is the bounded self-heal; the report banner is the notice, and it fires only after the retry fails. The activation record in D is how the next run avoids repeating the dead call.

## Verify the state, not its symbol

- "Reviewer available" — symbol: binary on PATH and an auth file. State: a review can run. Corroboration: the latest `outcome` record (D), read by detection before it records availability; a refused family or retired client is `inactive` with its reason. Unmeasurable (no prior outcome): stays `available`, as today, and the first run decides.
- "Module loaded" — symbol: a file exists at a candidate path. State: the current reviewer code is running. Corroboration: the package version beside it, compared across candidates (A); `--detect-only` prints which won and what it skipped. Unmeasurable (no package.json): sorts last, named in the output.

## Open questions

*(none)*

## Maturation plan

- **test-agent-live:** a throwaway agent home with a stale checkout `dist/` (older `package.json`) beside a newer shadow install: `--detect-only` names the installed module and `skippedStaleModule`; a provider stub that throws the codex wording degrades `model-unsupported` with `detail`, retries once on the balanced model, and the activation history records `inactive`; `--codex-model sol` reaches the provider.
- **dev-agent-live:** Echo on the Studio: `--detect-only` from the agent home resolves the installed 1.3.21xx module; one real `--family codex-cli` review of a small spec returns `status: ok` with `codex-cli:gpt-6.2-astra` (or `-sol` after the retry) and the frontmatter flag is clean for the first time since 2026-11-27.
- **fleet:** no gate: the change is to a dev-only script and a classification helper; it ships on the next release and the migrator refreshes the installed script.
- **graduation criterion:** the next spec converged on Echo records a clean `cross-model-review: codex-cli:<model>`; zero `degraded: error` rounds with an empty detail across the following week.
- **dark-window:** none (no dark phase; the behaviour is a repair of an already-live path).
- **ladder:** specConverge.crossModel

## Deliverables beyond code

- `skills/spec-converge/SKILL.md`: the `--codex-model sol|astra` flag, the `detail` field, the `inactive`-with-reason detection output, the explicit `--family <id>` probe as the recovery step, and the Phase 3 sentence distinguishing a recorded refusal from a deactivation (Agent Awareness: an agent that does not know the flag or the probe effectively does not have them). The SKILL.md change ships through the same migrator sync as the script.
- Tests: unit (resolver preference with equal-version fixtures and the stale-dist mtime rule; classifier on captured fixtures with the sentinel test; retry with the two stubs; detection reading the latest outcome), integration (the existing module-resolution child-process test extended with a stale checkout beside a newer install; `--codex-model` plumbing), and the dev-agent-live run named in the maturation plan.

## Non-goals

Rebuilding the Studio's `dist/`; changing the default tier map; adding Gemini's Antigravity client; changing the convergence tag writer.
