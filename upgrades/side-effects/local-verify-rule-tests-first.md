# Side-Effects Review — Local Verify rule tests first, slice 1 (observe)

**Version / slug:** `local-verify-rule-tests-first`
**Date:** `2026-12-04`
**Author:** `Echo (owner: Small Failures, Big Delays)`
**Second-pass reviewer:** `not required (Tier 1)`
**Change class:** `Change class: capability — ladder: not applicable: an off-by-default string-mode verifier setting (off, observe, enforce) that the switched-off set does not model, the same as the existing preflight mode, and observe only records and never decides`

**Tier:** 1. **Size:** 13 files, +823 / −6 lines measured against main 9c2951f0: 6 source files, 4 test files, the spec and its ELI16 overview (12 files, +819 / −6), plus the new 4-line awareness entry. **Effort:** medium; one slice of a two-slice plan.

**Commitment:** CMT-2777, ordered by the Chief of Staff on 4 December 2026 at 20:28, because the three wasted-run fixes promised between 30 November and 2 December never landed. Spec: `docs/specs/local-verify-rule-tests-first.md` (ELI16: `docs/specs/local-verify-rule-tests-first.eli16.md`).

## Summary of the change

Adds an optional PR-only Local Verify step that runs the merged tree's `tests/rule-tests.json` (repository-wide rule tests such as `no-silent-fallbacks` and `feature-ladders-coverage`, which failed 45 full runs in one week) before the full lanes, so their result is known minutes earlier. The setting `monitoring.localVerify.ruleTestsFirst` ships `off`. `observe` runs at most 12 listed files through the focused preflight's bounded runner (60 s including teardown), records a bounded `ruleTests` field on the verify record and a `rule-tests-first` log event, and then always runs the full lanes. `enforce` behaves as `observe` in this slice and records `enforced: false`; the enforced red ending, red mark and tombstone are slice 2 <!-- tracked: CMT-2777 -->.

Files: `src/localVerify/ruleTestsFirst.ts` (list parsing, limits, effective mode), `src/localVerify/runRuleTestsFirst.ts` (the bounded run), `src/localVerify/orchestrator.ts` (the step after the preflight, clock extension, clean-tree check, record field), `src/localVerify/record.ts` (`RuleTestsEvidence`, `isValidRuleTestsEvidence`, `validateRecord`), `src/localVerify/LocalVerifyService.ts` (mode read, PR-only gating, +60 s allowance, bypass retry for `rule-tests-*` errors), `src/localVerify/localVerifyWiring.ts` (live config read), and the awareness entry `src/data/awareness/local-verify-rule-tests-first.md` (how agents learn about the setting, through the awareness registry; no CLAUDE.md template or PostUpdateMigrator edit). Cleanup failures reuse the existing `PreflightCleanupError` with a `rule-tests ` message prefix, which the orchestrator maps to `errorStep: rule-tests-cleanup`; no new error class.

## Decision-point inventory

- Whether a listed file that failed is run once more — add — inside the step only, one bounded retry of exactly the failed listed files, never re-triggered; its outcome is recorded (`retry-green`, `repeatedFailedFile`) and never ends the run in this slice.
- Whether the rule-test step runs for an attempt — add — `off` unless the setting is exactly `observe` or `enforce`, and never for `main`, a preflight replay or a bypass retry.
- Whether a PR run ends early on a rule-test red — not added in this slice; every outcome continues to the full lanes.
- Whether a run may be green — pass-through; the lanes, `projectLocal` and green policy are unchanged.
- Whether an attempt error gets a bypass retry — modify — `rule-tests-*` and `deadline:rule-tests` error steps join the preflight's error steps that trigger one retry without the optional steps.
- Whether a record (own or peer) is valid — modify — a present `ruleTests` field must pass `isValidRuleTestsEvidence` and is refused on a `main` record.

---

## 1. Over-block

No new block surface on the verdict: in `observe` and in slice-1 `enforce` no outcome of the step can fail a run. Two narrower paths exist. (a) If the step leaves the merge worktree changed, its processes cannot be confirmed gone, or its git check exceeds the budget, the attempt ends as an error (`rule-tests-dirty-tree`, `rule-tests-cleanup`, `rule-tests-porcelain`, `deadline:rule-tests`). That costs one attempt, and the bypass retry then runs the full lanes without the step, so a legitimate change is delayed, not rejected. (b) A record carrying a malformed `ruleTests` field fails `validateRecord`, so a corrupt own or peer record is refused as a whole; the shape check is strict (file pattern, counts, head/base match, known keys), and a well-formed record from this code always passes it (record tests).

---

## 2. Under-block

The step is diagnostic in this slice, so it stops nothing: a PR that breaks a rule test still spends its full run, which is exactly today's behaviour. It also misses rule tests that are not on the list, list entries beyond 12, and any rule test the PR removes from the list (that file still runs in the unit lane). These are accepted: the full lanes remain the authority, and slice 2 adds the early ending <!-- tracked: CMT-2777 -->.

---

## 3. Level-of-abstraction fit

Right layer. The orchestrator is where the merged tree exists, which is the only place a rule broken only by the merge with a newer `main` can be seen (the pre-push list check from PR 4123 cannot see it). It reuses the focused preflight's bounded runner (private temp and tmux directories, process-group termination, clean-tree check) instead of a second runner, and reuses the list rules from `scripts/lib/rule-tests.mjs`. It is a separate step with its own setting, field and rollback, so it cannot disturb the preflight.

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

In `observe` (and slice-1 `enforce`) the step is a signal: a recorded field and a log event that no gate reads. It holds no authority over the verdict; the full lanes, the record validator and `projectLocal` decide green exactly as before, and a pass here counts for nothing. The attempt-error paths above are hygiene on the run's own worktree (the same rule the preflight follows), not a judgment about the change. The enforced ending in slice 2 is specified as a floor (two clean assertion reds in the same listed file) with an authoritative full-run arbiter <!-- tracked: CMT-2777 -->.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point in this slice. The 12-file and 60-second caps are resource bounds, not judgments about a change. The spec's `## Decision points touched` declares the slice-2 early ending as a judgment-candidate with a floor, an arbiter and a conservative default.

---

## 5. Interactions

- **Focused preflight:** runs after the preflight, as its own step, sharing only its bounded runner. The preflight's mode, replay obligation and records are untouched. A preflight replay never runs this step.
- **Isolation rerun:** unchanged. The listed files run again inside the unit lane, where a failure gets its normal isolation rerun; the step's own result never feeds the rerun decision.
- **failFast:** unchanged. failFast acts on lane failures; this step is not a lane and cannot stop a lane.
- **Restart hold allowance:** `preflightAllowanceMs` grows by 60 s (`RULE_TESTS_LIMITS.totalMs`) only when the step is on for that attempt, and the orchestrator's active-work clock is extended by the same amount only when the step is entered, so the step cannot push a run past its deadline and a restart hold waits long enough for it.
- **Bypass retry:** `preflightErrorNeedsBypass` now also matches `rule-tests-*` and `deadline:rule-tests`, so an error caused by this step is retried once with both optional steps off (same rule as the preflight). The retry is marked `preflightBypassRetry`, and the step never runs on it, so there is no retry loop.
- **Double-fire / races:** the step runs inside one attempt, before the lanes, on that attempt's worktree; its pids are added to the attempt's process set for teardown. No shared state with other attempts.
- **Feedback loops:** none. The recorded field is read by no controller in this slice.

---

## 6. External surfaces

- Other agents on the same machine: none.
- Install base: one awareness entry (`src/data/awareness/local-verify-rule-tests-first.md`) delivered through the existing awareness registry, so new and existing agents get it the same way; no CLAUDE.md template or migration edit. Behaviour is unchanged while the setting is `off`, which is the default.
- External systems: none (no GitHub, Telegram or Slack output).
- Persistent state: an optional `ruleTests` field on verify records and journal rows, and a log event. Older code ignores the field (the record validator does not refuse unknown top-level keys).
- Timing: up to 60 s more per PR attempt when switched on.
- Operator surface: no operator-facing actions; the setting is a monitoring tuning read at each start.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

- **Setting: machine-local by design.** Each verifying machine reads its own `monitoring.localVerify.ruleTestsFirst`, exactly as `preflightMode`; each record states the mode it ran under. A mode difference between machines changes only what is recorded, never what makes green. At rollout the same value is set on every verifying machine.
- **`ruleTests` field: replicated** on the record, imported from peers through the existing validated path (`validateRecord` → `isValidRuleTestsEvidence`), so the coordinator sees a helper's result.
- No user-facing notices, no URLs, no durable state outside the record. No status surface changes.

---

## 8. Rollback cost

The setting is the rollback: `off` (the default) means the step never runs. A code revert is a plain revert with no migration; records already carrying the field stay valid for code that ignores it. Reverting also removes the awareness entry; no per-agent file needs repair.

---

## Conclusion

A dark, signal-only first slice. It adds no authority over the verdict, reuses the preflight's runner and bypass rule, and ships `off`. Clear to ship as Tier 1. Slice 2 (enforced red, red mark, tombstone) needs its own review <!-- tracked: CMT-2777 -->.

---

## Evidence pointers

Run on the Mac Mini on 4 December 2026 at 22:31: `tsc --noEmit` clean; `tests/unit/localVerify/ruleTestsFirst.test.ts`, `runRuleTestsFirst.test.ts` and `record.test.ts`: 89 passed; `tests/unit/localVerify/orchestrator.test.ts`: 175 passed.

---

## Class-Closure Declaration

- **`defectClass`:** `unbounded-self-action`
- **`closure`:** `n/a`
- **`reason`:** one bounded retry of the failed listed files inside a single verify attempt, never re-triggered; not a self-triggered loop.

The retry runs at most once per step, inside the step's 60-second bound, only on the files that failed the first pass. The attempt-level bypass retry this change joins is likewise single and marked (`preflightBypassRetry`), and the step never runs on it. No agent-authored-artifact defect is being fixed.

## Group-review repair (5 Dec 2026, 00:05)

The group reviewer for the next composition found that the first version reused the focused preflight's `preflightBypassRetry` flag for rule-tests errors, and that the flag turned off both steps on the retry. So an observe-only rule-tests cleanup, dirty-tree or deadline error could switch off an independently configured focused preflight on the retry, and a preflight error could switch off rule tests.

Repair: rule-tests errors now set their own `ruleTestsBypassRetry` flag, and the retry turns off only the step that errored. `preflightErrorNeedsBypass` is back to its main-branch text (preflight steps only), and a new `ruleTestsErrorNeedsBypass` covers `rule-tests-*` and `deadline:rule-tests*`. The new flag is carried, saved and restored at every place the preflight flag is (queue entry, saved queue, operator queue validation, running-entry snapshot). A rule-tests bypass retry also stays local like a preflight bypass retry, because the peer request protocol carries neither flag.

Tests: two peer-verifier cases, one per direction (a rule-tests error keeps `preflightMode: enforce` and drops rule tests; a preflight error keeps rule tests and drops the preflight), plus the saved-entry field check in the operator queue test.

Multi-machine: unchanged; the flag is machine-local queue state, like the preflight flag.
