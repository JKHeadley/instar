---
title: "Rule tests first: an early red for repository-wide rule tests in Local Verify"
slug: local-verify-rule-tests-first
author: echo
status: draft
parent-spec: local-verify-fast-focused-preflight
parent-principle: Signal vs. Authority
ships-staged: true
eli16-overview: local-verify-rule-tests-first.eli16.md
---

# Rule tests first: an early red for repository-wide rule tests in Local Verify

## Problem and evidence

Some tests check a rule about the whole repository instead of code a change imports: a recorded count of silent fallbacks, feature-ladder coverage, release-note sections, write-domain conformance. In the lead machine's run journal, 21 to 29 November 2026 (523 pull-request runs), four such files failed 45 full runs:

| File | Failed runs | Pull requests | Test time |
|---|---|---|---|
| `tests/unit/no-silent-fallbacks.test.ts` | 20 | 19 | 0.36 s |
| `tests/unit/feature-ladders-coverage.test.ts` | 16 | 16 | 0.18 s |
| `tests/unit/feature-delivery-completeness.test.ts` | 5 | 5 | 1.3 s |
| `tests/unit/write-domain-conformance-ratchet.test.ts` | 4 | 4 | 0.02 s |

Each failure was found inside the unit lane, after the run had taken the full-suite slot, and was followed by a second full run.

Pull request 4123 makes the pre-push check run the list in `tests/rule-tests.json`. That cannot see a rule broken only by the merge of a change with a newer main (two changes each fine alone). The verifier tests the merged tree, so it can.

The focused preflight does not cover this: it selects by `--changed`, which follows imports, and these tests import nothing a change touches.

## Decision

Add a PR-only **rule-test check** as its own step, after build and lint and before the run claims the full-suite slot. It sits beside the focused preflight and shares only that preflight's bounded runner; it has its own setting, its own telemetry field and its own rollback, so turning it off or back cannot disturb the preflight. `main` verifies never use it and never read the list, even when a pull request edits the list.

1. **What runs.** The files listed in `tests/rule-tests.json` **of the merged tree**, parsed with the same rules as `scripts/lib/rule-tests.mjs` (unit or integration test files only, each existing and inventoried). At most 12 files are run; a longer list runs the first 12 and records `truncated: true`. An unreadable or empty list is a skip with a reason, never a failure.
2. **How.** `vitest run --config vitest.push.config.ts <files>` with the JSON reporter and the trusted unhandled-errors reporter, through the focused preflight's bounded runner: its private temp and tmux directories, its process-group termination, its clean-tree check afterwards.
3. **Modes.** `monitoring.localVerify.ruleTestsFirst`: `off` (default), `observe`, `enforce`; anything else reads as `off`. Resolved on the machine that runs the verify, as `preflightMode` is.
   - `observe`: run it, record the result, then run the full lanes whatever it said.
   - `enforce`: when the same listed file reports an assertion failure on two consecutive attempts, with zero unhandled errors on each, end the run as a failure with reason `rule-test-red` and that file as `failedFiles`. In every other case (pass, one red then a pass, timeout, runner error, dirty tree) the full lanes run.
4. **A pass means nothing.** The listed files run again inside the unit lane. A green still requires every full lane with counts above zero; the record shape, `projectLocal` and the policy for green are unchanged.
5. **No eager replay.** The focused preflight follows a stable red with one automatic full replay of the same head. For a rule test that would spend the very run this step exists to save, and it would almost always fail the same way. So an enforced `rule-test-red` marks that head red and stops. The authoritative full run happens only if the **same head is offered again** (the owner disputes the result, or main has moved): that run bypasses this step and runs all three lanes. A new head from the owner discharges the mark. A tombstone for `(repo, PR, head, target, policy)` is kept so this step can never end a run early twice for one head.
6. **Time.** Bounded at 60 seconds including teardown, charged to the run by the same explicit-extension rule the preflight uses. At the bound the step is recorded as `timeout`, its processes are terminated and confirmed gone, and the full lanes run: a timeout is never a red. The measured cost on the Studio is 6 to 11 seconds for four files including the push configuration's setup.
7. **Record and telemetry.** One bounded `ruleTests` field per attempt: the machine that ran the step, mode, list length, files run, `pass | red | skip | timeout | error`, skip reason, elapsed, and in observe the join to the full run on the same head (red here and the same file red in the unit lane; red here and green there; pass here and that file red there).

## What it cannot do

- It cannot pass a change. Only a repeated, reported assertion failure ends a run early.
- A pull request can edit `tests/rule-tests.json`. Removing an entry only removes the early stop for that pull request; the file still runs in the unit lane. Adding an entry can only add an early stop for a file that would run anyway. A changed list is recorded (`listChanged: true`).
- `tests/rule-tests.json` is not a harness file: it selects nothing for the lanes.

## Multi-machine posture

- **Setting:** per machine, set to the same value on every verifying machine at rollout; each attempt records the mode it ran under. A mode difference changes how quickly a red returns, never what makes green.
- **`ruleTests` field:** carried on the record like the `preflight` field, so the coordinator imports it from a peer through the existing validated path.
- **Red mark and tombstone:** kept by the coordinator beside its existing queue, in the same store the preflight's replay obligation uses.

machine-local-justification: operator-ratified-exception — the parent Local Verify capacity spec's queue ownership shipped at commit `93254cd753e9d7b1aff97c7b2f6ae5bea6642af1`; the red mark and tombstone sit beside that queue.

## Rollout and rollback

Ships `off`. The first mode turned on is `observe`, on the development test line, with the pull request targeted for Wednesday 2 December 2026. Move to `enforce` when the observe rows show, for at least 20 red results here, that the same file was red in the unit lane on the same head every time, and no red here with green there. That figure is a first one: at about five such failures a day it is roughly four days, and the condition is exact agreement, so any single disagreement stops the move and is investigated. Rollback is the setting.

**Slices.** Slice 1 builds items 1, 2, 4, 6 and 7 with `off` and `observe`; in slice 1 an `enforce` setting behaves exactly as `observe` and records `enforced: false`, so no run ends early. Slice 2 builds the enforced `rule-test-red` ending, the red mark and the tombstone (items 3 and 5).

## Acceptance

- Unit: list parsing boundaries; the enforce rule's truth table (red+red same file, red+red different files, red+pass, pass, timeout, runner error, unhandled error present).
- Integration: fixture runs for a listed file that fails deterministically (enforce ends the run with `rule-test-red`; observe runs the lanes), for a list that is missing, for a list longer than the cap, for a hung runner (the lanes still run, nothing is left behind).
- E2E: production wiring with the setting `observe` writes the field; `off` writes none.
- Invariance: with the check passing, the record's lanes, outcome and projection are identical to `off`.

## Decision points touched

| Decision point | Classification | Notes |
|---|---|---|
| Ending a pull-request run early as a failure | judgment-candidate; floor: only a repeated assertion failure in the same listed file with zero unhandled errors, in a bounded run, at most once per head; arbiter: an authoritative full run whenever the same head is offered again; conservative default: run the full lanes | Same shape as the focused preflight's stable red |
| Which files are on the list | judgment-candidate; floor: only inventoried unit or integration test files, capped at 12 per run; arbiter: the list's maintainers reading `scripts/rule-test-candidates.mjs` (from pull request 4123); conservative default: not listed | The cap bounds time before the slot; revise from recorded elapsed |
| Whether a run may be green | invariant; basis: enumerable-domain; evidence: this check has no path to a pass; the lanes, the record validator and `projectLocal` are unchanged | |

## Frontloaded Decisions

1. A separate step beside the preflight, sharing its bounded runner (decided by Increasing Throughput, message b7f1abac, 29 November 2026).
2. No eager replay after an enforced red; a full run only when the same head is offered again (same message).
3. Two consecutive reds in the same file before ending a run.
4. Ships off; the first mode turned on is observe.
5. The list comes from the merged tree.

## Open questions

*(none)*
