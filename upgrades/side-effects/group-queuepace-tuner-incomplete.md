# Side-Effects Review — Group: the pace tuner never counts inferred hours toward eligibility

**Version / slug:** `group-queuepace-tuner-incomplete`

**Change class:** correction — corrects: CMT-5197 — surface: the feedback-sorting pace tuner no longer adds runs because of hours whose turnover was guessed

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Tuner eligibility excludes `turnover: 'incomplete'` hours: `hourlyWindow` option, the ledger's worker count needs falling-behind on complete hours and records its rule (a legacy count restarts from zero), the tuner needs a new-rule count above 0, and a step-up stands only while the latest ledger evaluation would grant one | queuepace-tuner-incomplete.md | docs/specs/queue-pace.md §2 (incomplete rows never count toward tuner eligibility); CMT-5197 |

This group has one member. It names its reviewer and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main f552f299 (#4770, which shares no files with this change), after the adapter fix #4759 (946ae1f1) landed. Revision 4 applied revision 3's change cleanly to main e4ecc39e with no conflict; revision 9 is revision 8 applied cleanly to f552f299, changing only this line.
- **Scope:**
  - code: src/monitoring/QueuePace.ts, src/monitoring/QueuePaceLedger.ts and src/monitoring/QueuePaceTuner.ts;
  - tests: tests/unit/queue-pace.test.ts, tests/unit/queue-pace-ledger.test.ts and tests/unit/queue-pace-tuner.test.ts;
  - records: the member's release note, record and plain overview, plus this group record.
- **Tier:** declared 1. Signal: suggested 2 by size, risk floor 1, no risk reasons. A revert fully undoes it.
- **Reviewers:**
  - member: one read-only, non-author Claude reviewer, 2026-12-18 18:07 PST, on this staged diff: Concur. Logic, unchanged display/notices/routes, test reasoning and records confirmed. Two non-blocking notes recorded in the member record (a pre-upgrade workerEvaluations count carries over once; the step-down reason reads evaluation-falling-behind-worker);
  - this composition: Echo Ladder Operations, independent non-author: held revisions 1 and 2 at the upgrade boundary, then CONCUR on revision 3 (patch 5a9df30c, tree a50305b5, 18:15 PT). Revision 4 on main e4ecc39e: composition PASS with #4759 (19 Dec, reproduced tree 6f347cae; the implied return reaches incomplete turnover and is excluded by the strict window; #4770 no overlap). Revision 5 held at 00:09 PT for the revert-then-re-apply step-up; revision 6 bound step-up to ledger evidence; revision 7 (patch ea023df8, tree ad62826e) fixed one test title, and Operations gave composition and syntax PASS at 00:14 PT: all six TypeScript files parse, and the ledger check closes the stale-grant gap after rollback and re-apply. Static read only; runtime tests and type checking come from the screen.

## Self-action
unbounded-self-action: none; none added. The change only narrows when the existing tuner may add a bounded extra triage run.

## Signal vs authority
It narrows an existing, default-off, bounded action and adds no authority.

## Multi-machine posture
Unchanged: each machine's tuner reads its own ledger.

## Rollback cost
Revert the commit. The change writes one optional field, `workerRule` on each saved pace evaluation; no migration is needed either way. Older code ignores it and rebuilds each evaluation without it. The tuner state gains no field: a step-up is judged on each pass against the latest ledger evidence, so a step-up granted across a revert and re-apply is withdrawn like any other unqualified one.

## Seen before

- **Searched:** seen-before.mjs on queue pace and tuner wording; GitHub PRs matching queue pace.
- **Found:** the rule was written but not enforced when queue pace v1 shipped on 2026-10-31 (#2481). The gap was found on 2026-12-18 (CMT-5197). No earlier report was found.
- **Differs:** the first enforcement of the rule in code.

## Second-pass review

**Reviewer:** member: one read-only, non-author Claude reviewer, 2026-12-18 18:07 PST, on this staged diff: Concur. Logic, unchanged display/notices/routes, test reasoning and records confirmed. Two non-blocking notes recorded in the member record (a pre-upgrade workerEvaluations count carries over once; the step-down reason reads evaluation-falling-behind-worker). Composition: Echo Ladder Operations, independent non-author: held revisions 1 and 2 at the upgrade boundary, then CONCUR on revision 3 (patch 5a9df30c, tree a50305b5, 18:15 PT). Revision 4 on main e4ecc39e: composition PASS with #4759 (19 Dec, reproduced tree 6f347cae; the implied return reaches incomplete turnover and is excluded by the strict window; #4770 no overlap). Revision 5 held at 00:09 PT for the revert-then-re-apply step-up; revision 6 bound step-up to ledger evidence; revision 7 (patch ea023df8, tree ad62826e) fixed one test title, and Operations gave composition and syntax PASS at 00:14 PT: all six TypeScript files parse, and the ledger check closes the stale-grant gap after rollback and re-apply. Static read only; runtime tests and type checking come from the screen.
