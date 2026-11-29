# Side-Effects Review — Cross-model reviewer: load the newest instar, name the real failure, allow a model override

**Version / slug:** `cross-model-reviewer-resolution-and-model`
**Date:** `2026-11-28`
**Author:** `echo (Scaling the Test Line, topic 145097; CMT-2072)`
**Second-pass reviewer:** `independent reviewer subagent (see appended response)`

## Summary of the change

Tier 1, 7 files (3 modified, 2 new tests, spec + ELI16 + report), about +480/-80 lines; 3 spec review rounds (the Tier-1 cap, each round removed a design defect), 1 commit attempt. Spec: `docs/specs/cross-model-reviewer-resolution-and-model.md`.

For the whole of 2026-11-28 the `/spec-converge` external pass reported `degraded: error` on every round. Verified causes: the Studio checkout's stale `dist/` shadowed the installed package in `skills/spec-converge/scripts/cross-model-review.mjs`'s module ladder, so every codex review pinned a model the ChatGPT account refuses; `classifyReviewFailure` mapped the refusal to `error`; `--detect-only` kept saying `available: true` because it checks only binary + auth. This change:

- **§A** `cross-model-review.mjs` `loadModule()` ranks EXISTING candidates by package version; a checkout whose `dist` is older than its own `package.json` sorts below every install; on a version tie a freshly built checkout (dist newer than its own `package.json`) wins and a checkout of unknown provenance loses to the install, as spec §A says; one stderr line names a skipped checkout; `--detect-only` carries `resolvedModuleVersion` and `skippedStaleModule`.
- **§B** `src/core/crossModelReviewer.ts` `classifyReviewFailureDetailed()` returns `{reason, detail}` with the detail built ONLY from fixed templates and validated fields (model id regex, error class name, exit status, closed tag set); two new classes `model-unsupported` (the one captured codex JSON error wording) and `client-retired` (the captured gemini wording). Provider text is matched to choose the class, never rendered. Every family's catch path (codex, gemini, grok, claude clean-door) now carries `detail`. `classifyReviewFailure` keeps its string signature.
- **§C** the codex family retries ONCE onto the other reviewer-grade tier after a `model-unsupported` refusal, through the same older-CLI mapping and canary, skipped when it resolves to the model that just failed; results carry `attempts[]` and `refusedModels[]`.
- **§D** a new `outcome` record kind in `state/framework-activation-history.jsonl` (`recordFrameworkOutcome`, `latestFrameworkOutcomes`, `frameworkInactiveReason`, `runSkipReason`); the file's read-modify-write now holds an exclusive lock file. `--detect-only` lists a framework as inactive (with `source: last-review-outcome`) when its latest outcome is `client-retired` or a `model-unsupported` with two distinct refused models; rounds 2+ of the SAME convergence skip such a family with a templated detail. The convergence identity is `--run-id` (minted by `/spec-converge` at round 1, now in SKILL.md); without it the spec's content hash stands in and the result says `runIdSource: 'spec-hash'` (documented limit: identical spec text shares an identity). `wasNonClaudeFrameworkActiveWithin` ignores outcome lines, so the 7-day mandate is unchanged.
- **§E** `--codex-model sol|astra` (refused with a non-codex `--family`) and `--run-id` flags.
- SKILL.md: the run-id minting line, the new result fields (`detail`, `attempts`, `refusedModels`, `runId`), the `--codex-model` flag, the inactive-with-reason detection output and the `--family` probe as recovery, and the Phase 3 sentence distinguishing a recorded refusal from a deactivation.

## Decision-point inventory

- `cross-model-review.mjs --detect-only` availability report — **modify** — a framework with a dead latest outcome is reported inactive with its reason and `probe: true` instead of available, and the observation records `frameworks[id]: false` with the reason. Signal to the `/spec-converge` skill (which decides what to run); it never blocks. SKILL.md step 1 now tells the skill to run a round-1 `--family` probe for every such entry, which is the scheduled recovery.
- `cross-model-review.mjs --family X` on rounds 2+ — **add** — skips a family only when THIS convergence already recorded it retired or refused on two distinct models; emits `degraded` with `skippedThisRound: true`. The convergence identity is `--run-id`, or the spec's content hash when the flag is absent (`runIdSource` says which). Round 1 always probes.
- codex family retry — **add** — one bounded retry on a `model-unsupported` refusal only.
- `wasNonClaudeFrameworkActiveWithin` (the externals-mandatory check) — **pass-through** — reads observations only; outcome records are invisible to it by construction (tested).

---

## 1. Over-block

**What legitimate inputs does this change reject that it shouldn't?**

- A working reviewer could be reported inactive if its last recorded outcome were `model-unsupported` with two distinct refused models and the account has since been fixed. Bounded: the mark is the LAST outcome, so one `--family` run (which always probes) writes an `ok` and clears it; the ELI16 says so.
- The skip on rounds 2+ could hide a reviewer that recovers mid-convergence. Bounded to one convergence by `--run-id`; the next convergence probes again at round 1.
- The `--detect-only` back-compat `framework`/`model` fields now follow the shown list, so `available: false` never co-occurs with a framework name that the outcome filter removed.
- `--codex-model` accepts exactly `sol`/`astra`; a future third reviewer-grade model needs a code change (deliberate: the override maps to `codexModelOverride`, which the core already restricts to those two).
- Module choice: a checkout whose `package.json` was touched after a perfectly good build sorts below an install with a lower version. The stderr line says "rebuild"; a `pnpm build` restores it. Named in spec §A.

## 2. Under-block

**What failure modes does this still miss?**

- A stale build COPIED in after the manifest changed (dist mtime newer than package.json but content old) is not detected by the mtime rule; bounded by the version comparison and named in spec §A.
- Detection still reports an untried reviewer as available until the first real review runs (as today).
- A refusal wording change by codex or gemini drops the classification back to `error` with the exit code and tag; the templated detail still says something, and the captured fixtures in the unit test pin the current wordings.
- One `model-unsupported` outcome (e.g. a `--codex-model sol` experiment) never marks the framework inactive by design (threshold = two distinct models), so a genuinely dead single-model account shows available until a second model is refused; the retry makes that second refusal happen in the same review.

## 3. Level-of-abstraction fit

The module choice belongs in the wrapper script (it is the thing that loads the module; the module cannot choose itself). Classification and the retry belong in the core `codexReviewerFramework.review` (it already owns model resolution and the canary). Outcome records sit beside the existing activation observations in the same history file and are read by the same module, so the mandate reader and the new readers share one source. No smarter gate exists for "which reviewer actually works"; the `/spec-converge` skill is the consumer and this feeds it.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change produces a signal consumed by an existing smart gate.
- [ ] No — this change has no block/allow surface.
- [ ] Yes — but the logic is a smart gate with full conversational context.
- [ ] ⚠️ Yes, with brittle logic — STOP.

Every output here is a field in a JSON result the `/spec-converge` skill reads: `inactive[].reason`, `detail`, `skippedThisRound`, `skippedStaleModule`. Nothing blocks a commit, a convergence, or a message. The one place a brittle rule could have gained authority (letting a recorded dead reviewer lift the externals mandate) was removed in spec round 1: `wasNonClaudeFrameworkActiveWithin` cannot see outcome records.

## 4b. Judgment-point check (Judgment Within Floors standard)

Two static rules are added: "two distinct refused models or a retired client ⇒ inactive" and "newest version wins, stale build below installs". Neither is a competing-signals point: the inputs are enumerable facts (a vendor's refusal of a named model, a package version, two file mtimes) and the outputs are advisory fields. The spec's `## Decision points touched` classifies both as `invariant` with that justification; the retry is bounded to one attempt and classified the same way.

---

## 5. Interactions

- **Shadowing:** `--detect-only` still runs the real detection first; the outcome filter runs after it and only removes frameworks detection found available, so a `codex-not-authed` reason is never replaced by a `model-unsupported` one. The skip on rounds 2+ runs AFTER detection and BEFORE the template read, so an unavailable framework still reports `unavailable` as before.
- **Double-fire:** the retry and the `/spec-converge` skill's own per-round re-run are different layers; a skill re-run on round N+1 is suppressed only by the run-id skip, which requires the outcome the retry produced. No loop: at most two provider calls per review, at most one outcome record per script invocation.
- **Races:** the history file was a read-truncate-write with no lock; two concurrent convergences could drop a line. Now every writer holds `<file>.lock` (O_EXCL) for the whole read-modify-write, waits up to ~2 s in 50 ms steps, and clears a lock older than 10 s by renaming it first (only one waiter wins the rename, so a fresh lock made meanwhile is never removed). After the bounded wait the writer proceeds unlocked rather than hang: the worst case is the pre-fix behaviour for that one write. Tested with two parallel node processes writing 40 lines each (80 survive). The existing 2000-line cap is unchanged.
- **Feedback loops:** an outcome written by the very run that benefits from skipping can only skip ITS OWN later rounds (rounds 2+ under the same run identity); it cannot change another run, and a round-1 `--family` call always probes. Indirect influence on the mandate, stated plainly: a sticky outcome makes `--detect-only` record `false` for that framework, and `wasNonClaudeFrameworkActiveWithin` reads those observations; after seven days of `false` the externals pass becomes advisory for that machine through the ordinary path, as for any unavailable reviewer. Two things bound it: the mark needs two distinct refused models or a vendor-retired client, and every convergence's round 1 probes the marked family (SKILL.md), so one working review within the window records `ok` and `true`.

## 6. External surfaces

- Other agents on the machine: the history file is per state dir; no cross-agent surface.
- Install base: all instar agents receive the new wrapper via `PostUpdateMigrator`'s `alwaysOverwrite` entry for `cross-model-review.mjs` (verified at `src/core/PostUpdateMigrator.ts:3713-3717`), and the core via the package. The old wrapper against a new core keeps working (it never calls the new exports); the new wrapper against an old core guards every new export with `typeof mod.x === 'function'`.
- External systems: codex and gemini are called exactly as before plus at most one extra codex call per review after a refusal.
- Persistent state: one new record kind in an existing JSONL; readers of the old kind skip it (no `frameworks` object). No migration.
- Timing: the mtime rule depends on file clocks on one disk; named limit above.
- **Operator surface:** none. The reviewer runs inside the agent's dev loop; the operator reads the convergence report banner, which now carries a templated reason instead of `error`.

## 6b. Operator-surface quality

No operator surface — not applicable.

## 6c. Delight the user

No screen a person sees is touched — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

`machine-local-justification: physical-credential-locality`. The outcome records describe one machine's installed CLIs and the account logged into them (the Studio's codex login refuses a model the Laptop's might accept; gemini's retired client is a per-login fact). Replicating them would let one machine's dead login mark another's live one inactive. The same posture the activation history already has; declared in spec §Multi-machine posture. No user-facing notices, no generated URLs, no durable state that a topic transfer strands (a convergence runs to completion on one machine).

## 8. Rollback cost

Revert the PR. The old wrapper ignores `kind: outcome` lines (they lack `frameworks`), so the history file needs no repair; `classifyReviewFailure` keeps its signature, so no caller changes. No config, no migration, no data to restore. A hot-fix release is the full back-out.

## Tests

- `tests/unit/crossModelReviewer-resolution-outcomes.test.ts` (19): templated detail incl. the no-copied-text sentinel, retry once / twice-refused / non-refusal-no-retry, outcome records, two-model threshold, run-id scoping, mandate reader ignores outcomes, stale lock cleared, two parallel writer processes lose no line.
- `tests/integration/cross-model-review-newest-module.test.ts` (11): older checkout skipped and named, stale checkout below install whatever its version, newer checkout wins, tie prefers install, versionless lone candidate loads, observation line carries `kind`, flag validation (`--codex-model`, `--run-id`).
- Existing suites green on this branch: `crossModelReviewer.test.ts` (60), `-piece3` (35), `-clean-door` (31), `-per-family-timeout` (16), `write-convergence-tag-crossmodel` (5), integration `cross-model-review-module-resolution` (6), `-flow` (8), `-config-resolution` (7).
- Live check: `--detect-only` on the Laptop worktree reports `resolvedModuleVersion: 1.3.2133` from the worktree's fresh build.

---

## Second-pass review

Reviewer (independent subagent, no author context, 2026-11-28 19:42 PST): **Concern raised** on six points, all folded before commit:

1. Run-id wording was stale against the code (the spec-hash fallback). Artifact corrected above; `runIdSource` is emitted.
2. No scheduled recovery for an outcome-inactive framework. Folded: `--detect-only` marks such entries `probe: true` and SKILL.md step 1 requires a round-1 `--family` probe for each; the indirect effect on the 7-day mandate is now stated plainly in §5.
3. Tie-break deviated from spec §A (install won every tie). Folded: a freshly built checkout wins a version tie; a stale or unknown-provenance checkout loses; integration tests cover both.
4. Only the codex family carried `detail`. Folded: gemini, grok and the claude clean-door catch paths use `classifyReviewFailureDetailed`.
5. Stale-lock clearing could remove another waiter's fresh lock. Folded: rename-then-remove.
6. An unverified second codex wording in the regex, and `available:false` co-occurring with a filtered `framework`. Folded: regex holds the one captured wording; back-compat fields follow the shown list.

Reviewer's verification held on the points it checked: no outcome record reaches `wasNonClaudeFrameworkActiveWithin` directly; `detail` is templated end to end; the retry is bounded to two calls on `model-unsupported` only; module choice always loads an existing candidate; the outcome filter never replaces a detection reason.
