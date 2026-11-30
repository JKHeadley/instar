# Side-Effects Review — Rule tests before every push

**Version / slug:** `pre-push-rule-tests`
**Date:** `2026-11-29`
**Author:** `echo (Pipeline Strategy session)`
**Second-pass reviewer:** `not required (no messaging, session-lifecycle, gate or sentinel surface); an independent fresh reviewer reads the staged tree before the commit slot`

## Summary of the change

Tier 1 (small, reversible, developer tooling only). The pre-push hook's smoke tier selects tests by import graph, so tests that scan the repository as text were never selected and failed full verify runs instead (45 failed runs in nine days on four files). This adds a named list `tests/rule-tests.json`, a runner `scripts/pre-push-rule-tests.mjs` called from `.husky/pre-push` beside the smoke tier, pure helpers in `scripts/lib/rule-tests.mjs`, a read-only ranking report `scripts/rule-test-candidates.mjs`, and unit tests `tests/unit/pre-push-rule-tests.test.ts`. No file under `src/` changes. Size: 9 files, about 500 added lines. Effort: no spec rounds (Tier 1), one build pass.

## Decision-point inventory

- `.husky/pre-push` rule-test step — add — stops a push when a listed rule test reports a failure; passes through in every other case.
- `scripts/rule-test-candidates.mjs` — add — prints a ranking; decides nothing.

---

## 1. Over-block

**What legitimate inputs does this change reject that it shouldn't?**

A push whose change legitimately moves a rule's baseline is stopped until the baseline is updated in the same change. That is the intended behaviour: the full verify run would refuse the same change for the same reason later. A push is NOT stopped when the list is unreadable, when it has no usable entry, or when the test runner exits without reporting a failed file (for example a crash in global setup); each of those prints a loud "NOT RUN" line and exits 0. One real cost: when a listed rule test is itself broken on main, every push from a copy based on that main is stopped until main is repaired or the author sets `INSTAR_PRE_PUSH_RULES_SKIP=1`. The same broken main would also fail every verify run, so the hook adds no new stoppage, only an earlier one, and the opt-out exists.

## 2. Under-block

**What failure modes does this still miss?**

A rule broken only by the combination of the change with a newer main is not visible on the author's own tree. Rule tests not on the list are not run. A rule test that is on the smoke tier's exclusion list would not run under the push configuration; a unit test refuses such an entry. The verifier-side early run of the same list is proposed separately to the session that owns the test line <!-- tracked: pipeline-strategy-task-35-part-2 --> and is not part of this change.

## 3. Level-of-abstraction fit

**Is this at the right layer?**

Yes. The gap is in the pre-push selection, which is import-based by design; a fixed list beside it is the smallest correct addition. Making the smoke tier's selection smarter (tracing which tests read which files) is a larger project and is not needed to close this loss. The authority for merging stays where it is, in the full verify run.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

**Does this change hold blocking authority with brittle logic?**

No. The blocking condition is a deterministic test's own reported failure, the same evidence the merge authority uses, surfaced earlier. No heuristic, pattern match or threshold decides a block. Every "could not determine" path lets the push through and says so. The ranking script is a signal only.

## 4b. Judgment-point check (Judgment Within Floors standard)

**Does this change add a static heuristic at a competing-signals decision point?**

No. There are no competing signals: a listed test passes or fails. Which files belong on the list is a judgment, and it is left to a person or agent reading the ranking report; the script applies no threshold and adds nothing by itself. The report's `--days` and `--top` are display arguments.

## 5. Interactions

**Does this interact with existing checks, recovery paths, or infrastructure?**

The runner is bounded at ten minutes, after which it reports that it could not reach a result and lets the push through. It runs after the hook's existing skip switch (`INSTAR_PRE_PUSH_SKIP=1` still skips everything) and only in smoke mode; full mode already includes these files, so they are not run twice there. In smoke mode a listed file that the import graph also selects will run twice, once here and once in the smoke tier; at under a second each that is accepted. It uses the same `vitest.push.config.ts` as the smoke tier, so it pays the same global setup (a build when `dist` is stale). When the smoke tier would have skipped as too broad, this step still runs and so adds that setup cost to such pushes. It does not touch the path-scoped end-to-end gate that follows.

## 6. External surfaces

**Does this change anything visible outside the immediate code path?**

Developers and agents see a new line of output at push time and, on a failure, a message naming the failed file and the re-run command. No runtime, API, dashboard, config or agent-installed file changes; nothing ships to end-user agents' behaviour (`scripts/` is published, but these scripts are only called by the repository's own hook).

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no operator surface is touched.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen a person sees is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

**When this agent runs on MORE THAN ONE machine, what is this feature's posture?**

Not a runtime feature and it holds no state. The list is a tracked file, so every machine and every checkout runs the same list. The ranking script reads whichever journal it is pointed at; a journal is per machine, and the report says how many records it read, so a reader knows it is one machine's view.

**Status surfaces:** none added or changed.

## 8. Rollback cost

**If this turns out wrong in production, what's the back-out?**

Revert the commit, or set `INSTAR_PRE_PUSH_RULES_SKIP=1` in the meantime. No data, no migration, no agent state.

## Conclusion

Small, reversible developer-tooling change that moves an existing deterministic failure from minute 20 of a shared full run to the author's own machine before the push. No blocking authority is added beyond a test's own result.

## Evidence pointers

- Ranking over the lead machine's run journal, 21 to 29 November 2026 (523 records): 20/19, 16/16, 5/5 and 4/4 failed runs/pull requests for the four listed files.
- Failure text sampled from the verifier's run detail: "no new silent fallbacks beyond tracked baseline: expected 494 to be less than or equal to 493" (pull request 4057), and "every spec that names a ladder names a real entry" (pull request 3780).
- `tests/unit/pre-push-rule-tests.test.ts`.
