# Side-Effects Review — the pace tuner never counts inferred hours toward eligibility

**Version / slug:** `queuepace-tuner-incomplete`
**Date:** `2026-12-18`
**Author:** `Echo (maturation build session, CMT-5197)`
**Second-pass reviewer:** `one non-author reviewer (see below)`
**Change class:** `Change class: correction — corrects: CMT-5197 — surface: the feedback-sorting pace tuner no longer adds runs because of hours whose turnover was guessed`
**Tier:** `1` declared. Classifier signal on the staged paths: suggested 2 by size (6 files counting tests), risk floor 1, no risk reasons. Declared at the floor: a revert fully undoes it, and the tuner it narrows is off by default and dry-run when on.

## Summary of the change

docs/specs/queue-pace.md §2: "A row with incomplete turnover counts toward coverage for display but never toward tuner eligibility." The code did not enforce this.

- `src/monitoring/QueuePace.ts`: `hourlyWindow` takes `opts.excludeIncomplete`. When set, `turnover: 'incomplete'` rows count as uncovered (coverage, sums and `last3Ok`). The default is unchanged.
- `src/monitoring/QueuePaceLedger.ts`: `evaluate` computes an eligibility verdict over the window with incomplete rows excluded (hourly queues; maturation.fix keeps its stepped window). A worker evaluation (`workerEvaluations` increments) needs both the display verdict and the eligibility verdict to read falling-behind with a worker bottleneck.
- `src/monitoring/QueuePaceLedger.ts` (revision 2, upgrade boundary): each evaluation records `workerRule: 'complete-turnover-1'` (`WORKER_COUNT_RULE`). A saved evaluation without it, written by an older build whose count included inferred hours, is never carried forward: the next count starts from zero. Hysteresis and notice state restore unchanged.
- `src/monitoring/QueuePaceTuner.ts` (revision 6, step-up bound to evidence): on every pass, after any outcome wait and the hourly step decision, a stepped-up tuner keeps its step-up only if the latest ledger evaluation, new or already consumed, would itself grant one: falling-behind, worker bottleneck, counted under `WORKER_COUNT_RULE`, count at least 2. Otherwise the step-up is withdrawn whatever `lastEvalAt` says, before any tick, and the audit row reads `step-down` / `unqualified-authorization`. This covers a step-up saved by an older build and one left over across a revert and re-apply. The day's count, any run awaiting its outcome, and any cooldown are kept. No tick happens while an outcome is awaited, so withdrawal there waits for the outcome. Revision 3's saved `stepRule` marker is removed, because a marker can survive a revert.
- `src/monitoring/QueuePaceTuner.ts`: the hourly step decision also needs `ev.workerRule === WORKER_COUNT_RULE` and `ev.workerEvaluations > 0`. A falling-behind worker evaluation that is not eligible, or a legacy one, never steps up, and a stepped-up tuner steps down. Step-up still needs two new-rule evaluations.
- Tests:
  - tests/unit/queue-pace.test.ts: the window option, both sides.
  - tests/unit/queue-pace-ledger.test.ts: falling-behind built only from inferred hours gives `workerEvaluations: 0`. At a restart with a legacy saved count of 1, display and notice state are kept, and the next two measured evaluations count 1 and then 2.
  - tests/unit/queue-pace-tuner.test.ts (revision 6):
    - An older build's step-up on a consumed legacy evaluation (equal times) is withdrawn with no tick, the count of 3 and the cooldown kept.
    - A step-up whose state still carries revision 3's marker, on a consumed legacy evaluation, is withdrawn (the revert-then-re-apply case).
    - A run awaiting its outcome is kept with no tick, and the unqualified step-up is withdrawn once it clears.
    - One new-rule evaluation before the first pass, new or consumed, gives no tick until a second.
    - A step-up on a qualifying new-rule evaluation that was already consumed still ticks.
  - tests/unit/queue-pace-tuner.test.ts: an ineligible evaluation never steps up and steps down a stepped-up tuner. A legacy count of 5 never steps up and steps down a stepped-up tuner. New-rule counts need 2: 1 stays idle and 2 ticks. The fixture's worker evaluation carries the rule.

Size: 3 source and 3 test files, 50 insertions and 5 deletions, plus records. One review round.

## Decision-point inventory

- Tuner step-up and step-down (modify): narrows when an automated extra triage run may be added. It is a stricter floor, judgment-free, and on the conservative side (fewer extra runs). Not a new authority.

## 1. Over-block

On a triage queue where most hours are inferred (the feedback triage adapter declares untimestamped returns), the tuner may now rarely or never step up. That is the documented intent. The tuner is off by default.

## 2. Under-block

A queue that reads falling-behind on complete hours alone still steps up as before. The other eligibility checks (quota margin, call projection, owner serving, fresh bottleneck) are unchanged.

## 3. Level-of-abstraction fit

The rule lives where eligibility is counted (the ledger's worker evaluation), and the tuner reads that count, which it already uses for step-up. The display verdict and hysteresis are not touched.

## 4. Signal vs authority compliance

- [x] It narrows an existing automated action. No new block or allow surface on messages, sessions or people.

## 4b. Judgment-point check

No new heuristic; it applies a written rule.

## 5. Interactions

- The adapter fix (CMT-5196) turns some former triage drift hours into inferred ok hours. With this change those hours never count toward tuner action. The adapter fix landed as #4759 (946ae1f1) and this change is rebased onto it. They touch different regions of QueuePace.ts (`hourlyWindow` here; `reconcileInterval` there) and compose: the adapter fix marks more hours `turnover: 'incomplete'` (a completion with an implied untimestamped return), and this change keeps exactly those hours out of tuner eligibility. Neither ledger test here produces a completion of an item that was not open, so the adapter fix leaves their inputs unchanged.
- Notices use the display verdict and are unchanged.
- One extra window read per hourly queue per evaluation, over rows already in memory.

## 6. External surfaces

None. `GET /queue-pace`, the Pace card and notices are unchanged. The tuner's audit log may show `step-down` with reason `evaluation-falling-behind-worker` where it previously stayed stepped up.

## 7. Multi-machine posture (Cross-Machine Coherence)

Unchanged: each machine's tuner reads its own ledger evaluation for its own triage queue.

## 8. Rollback cost

Revert the commit. The change writes one optional field, `workerRule` on each saved pace evaluation; no migration is needed either way. Older code ignores it and rebuilds each evaluation without it. The tuner state gains no field: a step-up is judged on each pass against the latest ledger evidence, so a step-up granted across a revert and re-apply is withdrawn like any other unqualified one.

## Seen before

- **Searched:** `.claude/scripts/seen-before.mjs` on queue pace drift and tuner wording, and merged and open PRs on GitHub matching queue pace.
- **Found:** queue pace v1 with the tuner shipped 2026-10-31 (#2481) with this rule written in its spec but not enforced. The gap was found 2026-12-18 by the non-author review of the queue pace adapter fix (CMT-5196) and tracked as CMT-5197. No earlier report was found.
- **Differs:** the first enforcement of the rule; eligibility now excludes inferred hours while the display does not.

## Second-pass review

Not required by the high-risk list (the tuner is not a gate on messages or sessions). One non-author read before handoff per the standing one-review rule.

**Reviewer:** one read-only, non-author Claude reviewer, 2026-12-18 18:07 PST, on this staged diff: Concur. Logic, unchanged display/notices/routes, test reasoning and records confirmed. Two non-blocking notes recorded in the member record (a pre-upgrade workerEvaluations count carries over once; the step-down reason reads evaluation-falling-behind-worker).
- Carry-over: a `workerEvaluations` count saved by the old code was restored at boot, so the first eligible evaluation after the upgrade could step up after one evaluation instead of two. Operations (composition review, 18:10 PT) made this blocking, because an opted-in live tuner is not protected by the default. Fixed in revision 2: the count records its rule, a legacy count restarts from zero, and the tuner ignores legacy evaluations. Operations then found that a saved stepped-up tuner state skipped the new check when its legacy evaluation had already been consumed (equal `lastEvalAt`); revision 3 withdrew such a step-up using a saved marker. After the rebase onto #4759, Operations found (19 Dec 00:09 PT) that the marker survives a revert, so a re-applied change could keep an older build's step-up; revision 6 binds every step-up to qualifying ledger evidence instead. Revisions 2 to 7 have not had the member reviewer's read; Operations, as composition reviewer, read each and gave composition and syntax PASS on revision 7 (00:14 PT).
- The step-down reason for an ineligible evaluation is logged as `evaluation-falling-behind-worker`. Harmless; left as is to keep the reviewed code unchanged.
