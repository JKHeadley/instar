---
title: "Queue pace fleet rung: the measure-only ledger on for every agent"
slug: "queuepace-fleet"
author: "echo"
parent-principle: "Close the Loop"
parent-spec: "docs/specs/queue-pace.md"
eli16-overview: "docs/specs/queuepace-fleet.eli16.md"
review-convergence: "2026-12-19T15:37:35.570Z"
review-iterations: 7
review-completed-at: "2026-12-19T15:37:35.570Z"
review-report: "docs/specs/reports/queuepace-fleet-convergence.md"
related-work-review-sha256: 15b1dd76fed58cefcaa7f143532cba859187ea47980e99821f0a04cb4f1ba69f
cross-model-review: "codex-cli:gpt-6.3-astra"
single-run-completable: true
frontloaded-decisions: 4
cheap-to-change-tags: 0
contested-then-cleared: 0
approved: true
approved-by: "echo (its own converged spec; not a constitution or protected-list change; convergence report read 2026-12-19)"
---

# Queue pace fleet rung

Commitment: CMT-5088 (maturation:queuePace). Parent spec: `docs/specs/queue-pace.md`. That spec's
rollout section names this step: "the ledger and card become default-on after the graduation
criterion holds; the tuner stays opt-in". This spec covers only that step. It changes no ledger
logic, verdict, bottleneck rule, tuner rule or notice rule.

## Status (2026-12-19, after the adapter fix)

**Review converged on 2026-12-19; not yet tested.** Round 1 withdrew this rung until the adapter fix (CMT-5196) landed and the evidence on active hours was read again. The fix merged on 2026-12-18 (PR #4759). The related tuner rule (CMT-5197) merged on 2026-12-19 (PR #4778). The evidence was read again on 2026-12-19 by replaying the recorded hours through the fixed code (section 1). The criterion is not changed.

## Problem statement

Queue pace has run only on development agents. Fleet agents cannot answer "are we keeping up?" from numbers. The parent spec planned this rung once its graduation criterion held, and it now holds (section 1).

## 1. Graduation evidence (the parent criterion, unchanged)

The parent criterion is used as written: for 14 consecutive days on the dev agent, at least 95% of
hourly rows per queue are `ok`, zero `count-drift` rows remain unexplained, and every dry-run
would-tick had fresh `worker` evidence and no gate it would have breached.

The full record is `docs/specs/reports/queuepace-fleet-graduation-evidence.md` (read 2026-12-18,
read-only). In summary:

- **Per queue ok share:** commitments 100%, feedback.fix 100%, evolution 97.9%, feedback.triage
  97.3%, maturation.fix 6 of 6 stepped rows. Rows exist on 15 days, with no gap day.
- **Count drift:** 16 rows. Each is traced to its items. Seven evolution rows (12 actions) are
  actions created and archived between two hourly reads: the adapter emits the archive exit but
  emits `entered` only from live actions. Nine feedback.triage rows are an item held twice in one
  window, whose hold-to-queued return has no timestamp (the parent spec already names this
  transition as untimestamped). Both causes are on the measurement side, and no owner count is
  wrong. The adapters were fixed first, as their own
  change (CMT-5196, PR #4759). It is not a change to the criterion.
- **Idle hours (review round 1):** most `ok` rows are hours with no transition at all. The feedback
  drain has had none since 12-07, and evolution has had 0 to 4 a day since 12-09. Counting only
  active rows, feedback.triage drift is about 9 of 47 rows and evolution about 7 of 93. The
  criterion says nothing about activity, so it is met as written. The evidence for the
  measurement's honesty is still thin, and that is the reason for the precondition. The window's
  first interval row (12-04 17:00 UTC) is only 2 h 40 min before the window opens; older history
  survives only as daily rows.
- **Evolution completions mislabelled (review round 1):** the adapter tags every archive exit
  `exitedOther: auto-expired`, including completed actions such as ACT-2740 and ACT-2749 to 2752.
  Over 14 days the rows add up to 501 entered, 0 completed and 2 exitedOther. This was the third
  defect fixed in CMT-5196.
- **Replay through the fixed code (2026-12-19):** live hours after the fix cannot answer this
  quickly, because feedback.triage has had no transition since 12-07 and evolution had one active
  hour in the ten rows after the merge. So 337 recorded hours per queue (12-05 14:00 to 12-19 15:00 UTC)
  were rebuilt from the owner stores and run through the installed adapters and reconciliation
  (version 1.3.2258). For evolution, every open set rebuilt from timestamps matches the id digest recorded at the
  time. For feedback.triage, the recorded digest was used to find each open set, and none was unrecoverable. As a control, the old logic on the same input gives the recorded ok or drift
  result on every active hour. With the fixed code, **0 of 66 active evolution hours and 0 of 24
  active feedback.triage hours drift** (recorded: 5 and 8 in this range),
  and no idle hour drifts either. Evolution now shows 5
  completions where the old logic showed none.
- **What the replay does not show:** it tests the known causes on past data, not new kinds of
  activity. For feedback.triage, a decision on an item that was not open now counts as an implied
  return, so that cause can no longer appear as drift. It appears as `turnover: 'incomplete'` (8 of
  the 24 hours), and the tuner never counts those hours (PR #4778).
- **maturation.fix** is a stepped queue (one row per review), not hourly. It is reported here, but
  the 14-day hourly test applies to the four hourly queues only.
- **Tuner would-ticks:** none. The tuner was never on, so the clause holds only because nothing
  happened, and it proves nothing for any later tuner rung. This rung leaves the tuner off.

The maturation ladder's own bars for this rung (`src/data/feature-ladders.json`, queuePace fleet:
at least 1,000 intervals, at least 90% ok, at most 5% count drift, 7 days of soak) also hold:
1,350 intervals, 99.1% ok, 0.9% drift (14 days to 2026-12-19 15:00 UTC; every
drift row is from before the fix). Both review
model families recommended promotion on 12-14, 12-16 and 12-18.

## 2. The change

1. **Default on in code, nothing saved.** No entry is added to `SHARED_DEFAULTS`, so the config
   migration writes nothing to any agent's config. (Review round 1: a saved `true` would look the
   same as an operator's choice, and a back-out could not tell them apart.) The ladder entry carries
   `shippedOn`, with a ref naming the resolver, so the maturation ladder reads the rung as fleet.
   An agent switched off with an explicit `false` still reads fleet there, because the rung is what ships.
2. **One resolver.** `isQueuePaceEnabled` (`src/monitoring/QueuePaceLedger.ts`) becomes
   `queuePace.enabled !== false`: a missing setting is on and only an explicit `false` is off.
   Any value other than the boolean `false` (absent, `true`, `null`, a string, a number) is on.
   It was the development-agent gate before. The route, the ledger tick, the tick-row sink
   (feedback triage and executor pace rows) and the tuner all read this one resolver, on every call.
3. **Off the development-only list.** The `queuePace` entry is removed from `DEV_GATED_FEATURES`
   (`src/core/devGatedFeatures.ts`).
4. **Unchanged acting parts.** The tuner keeps its own flag `queuePace.tuner.enabled` (default
   false) and its `dryRun` (default true). Notices keep `queuePace.notices.dryRun` (default true).
   So an agent on default settings gains a measurement, but no extra triage round, message or
   model call. The exception is an agent whose operator already set `queuePace.tuner.enabled: true` or
   `queuePace.notices.dryRun: false`: those settings had no effect while the ledger was dark and take
   effect with this rung, as that operator asked. This is a stated exception to the separate rungs in
   decision 2: an explicit operator setting is honoured, and only the defaults wait for their own evidence. The
   parent spec now says the same beside its graduation rule.
   The tuner still needs its own `dryRun: false` to act. On 2026-12-19 none of the four agents on the
   Studio (Echo, Sagemind, Juno, Groky) had any `queuePace` setting.
5. **Agent-facing text.** The CLAUDE.md section, the capability index entry, the route comment and
   the 503 message no longer say fleet agents are dark. The parent spec's rollout line records the
   move. The ladder entry's tracking note records the drift figure at the move.
6. **Migration parity.** No config migration is needed, because absence means on (an
   `_instar_noMigrate` entry therefore changes nothing). New agents get the section from the
   template. For existing agents, `migrateClaudeMd` replaces the
   installed sentence "503 = dark on this agent (`queuePace.enabled` omitted ⇒ live on a
   development agent, dark on the fleet)." with the fleet sentence, in place and once. It matches
   the exact text, so an operator-edited section is left alone.

## 3. Rollback

- **One agent:** `queuePace.enabled: false`. The ledger reads config through the server's config
  object; the ladder entry marks the feature `restartNeeded: true`, so the off switch is certain
  after a restart and live only where the config object is reloaded in place.
- **The fleet:** a plain code revert. Nothing was saved to configs, so reverting the resolver puts
  every agent that has no explicit setting back on the development-agent gate. No migration, no
  config write, no data repair. The ledger files can stay. One thing remains: an existing agent's CLAUDE.md
  keeps the sentence "on for every agent by default", which is then wrong about the default but still names
  the right setting. A revert that is meant to last should reverse that one sentence too.
- **Who watches:** the maturation review reads the ladder's `count-drift-rate` harm metric each run.
  It reads only Echo's own log, so Echo stands in for the fleet. A fleet agent's drift is visible
  only on that agent (`GET /queue-pace`, the Pace card) or through `?scope=pool` for its own
  machines.
- **One check beyond Echo:** seven days after the release reaches them, the owner of CMT-5088 reads the
  rows of the ordinary agents on the Studio (Sagemind, Juno, Groky) and records, per queue, count drift,
  incomplete turnover and coverage separately. A queue the agent has but that wrote no rows, coverage
  below the parent's 80%, or drift above the ladder's 5% is traced to its cause. The owner then repairs
  that adapter or reverts the rung, by how widely the cause applies. Coverage applies to
  the hourly queues; `maturation.fix` has a row per review, so no review means no row. Incomplete turnover is reported as a share of the active hours, and a queue
  with no activity is recorded as not enough evidence, never as a pass. CMT-5088 stays open until that is done.
- **Why that is enough:** the feature is measure-only by default, and CMT-5196 has removed the known
  false drift. For feedback.triage, read `turnover: 'incomplete'` beside drift (section 1).

## 4. Tests

- Unit (`tests/unit/queue-pace-ledger.test.ts`): a fleet config with no setting ticks and writes
  rows; switching it off stops it at the next tick; resolver truth table (omitted, true, false,
  null).
- Unit (`tests/unit/queue-pace-tuner.test.ts`): the explicit switch keeps the tuner off even with
  its flag on; a default fleet agent writes no tuner audit; a fleet agent that already set the tuner
  flag gets it in dry-run.
- Unit (`tests/unit/PostUpdateMigrator-queuePaceSection.test.ts`): the old sentence is replaced
  once, it is idempotent, and an edited section is left alone.
- Integration (`tests/integration/queue-pace-route.test.ts`): 200 on a fleet config, 503 with the
  switch off.
- E2E (`tests/e2e/queue-pace-alive.test.ts`): the production server boots as a fleet agent, answers
  200, and a real tick writes a `maturation.fix` row and the first (baseline) row of the hourly
  evolution queue; with the switch off it answers 503 and writes
  nothing.
- Live user surface, before "done": on a throwaway fleet agent, load the console Pace card and the
  maturation-board pace line at 1280x728 and 390x844 and read the first screen, including one
  queue in `unknown`. This runs in a booked turn, never on a machine a person is using.

## Maturation plan

This is the parent's plan at its last step. Nothing here is a new bar.

- **test-agent-live:** the tests in section 4 run on throwaway agents, including a fleet agent with no setting.
- **dev-agent-live:** done for the ledger, route and Pace card, which have run on Echo's machines. The parent also wanted the tuner in dry-run there; it was never turned on, so that step stays open and belongs to the later tuner rung.
- **fleet:** this change. A missing `queuePace.enabled` means on; only an explicit `false` turns it off.
- **graduation criterion:** the parent's criterion, unchanged; section 1 gives the evidence.
- **dark-window:** 14 days, the parent's window, already served on the development agent.
- **ladder:** queuePace

## Multi-machine posture

Unchanged from the parent spec, which declared it. This rung adds no new state surface.

- The ledger rows (`logs/queue-pace.jsonl`) and tick rows: proxied-on-read. Each machine measures
  the queues whose owner stores it holds, and `GET /queue-pace?scope=pool` merges every answering
  machine's rows. The posture is `unified` through that merged read, so no machine-local marker is
  needed.
- The switch: `unified`. The code default (on) is the same on every machine, because it ships in
  the code rather than in any one machine's config, and a fleet back-out is a code revert that
  reaches every machine. An operator's explicit `false` is per-machine config. A machine switched
  off shows in the pool read as a source that is not ok, and when the local machine is off,
  `?scope=pool` answers 503 as a whole. During a mixed-version window, a peer that has not updated
  answers 503 the same way.
- Notices stay dry-run by default, so there is no new operator voice at this rung. Where an owner had
  already turned them live, they go through the existing attention queue, as on a development agent.
  The live tuner and live notices have their own unit tests; the only thing this rung changes for them is
  the one resolver, which is tested for a fleet agent.

## Decision points touched

| decision point | classification | notes |
|---|---|---|
| `isQueuePaceEnabled`: is the measure-only ledger on for this agent? | invariant; basis: enumerable-domain; evidence: the domain is two outcomes, the boolean `false` (off) and every other value (on), and the mapping is an operator switch, not a choice among competing signals | Default changes from "development agent" to "on". Only an explicit `false` turns it off. It gates a measurement. It is also a precondition of the tuner and of live notices, which each need their own explicit setting as well. |
| `migrateClaudeMd` in-place sentence refresh | invariant; basis: enumerable-domain; evidence: an exact-string match on one known installed sentence; anything else (edited or absent) is left as is | Idempotent; leaves an operator edit alone. |
| Tuner gate (`tuner.enabled && isQueuePaceEnabled`), notice dry-run, route 503 | invariant; basis: enumerable-domain; evidence: each is an explicit boolean setting with one fixed default, read as two outcomes | Unchanged, pass-through. This rung does not touch their logic or defaults. |

## Fixed limits

None are introduced. The graduation bars are the parent spec's and the ladder's, used
as written.

## Frontloaded Decisions

1. **The criterion stays as written.** The fleet move rests on the parent criterion with each drift
   row explained, not on a lowered bar. Any change to the criterion needs its own decision and its
   own evidence.
2. **By default the tuner stays off and notices stay dry-run on the fleet.** Changing either default is a
   separate rung with its own evidence. An operator's own earlier setting is honoured (section 2, item 4).
3. **The adapter fix comes first** (CMT-5196: archived actions get `entered`; a repeated decision on
   a held item counts as a return; completed-and-archived actions count as completed). It shipped as
   its own change with its own tests (PR #4759), and the evidence on active rows was read again
   after it (section 1).
4. **Back-out shape.** A plain code revert (section 3). Nothing is saved to configs, so nothing has
   to be flipped.

## Open questions

*(none)*

## Side effects

The side-effects review is `upgrades/side-effects/queuepace-fleet.md`. The tier is 2 (it changes a
default for every agent and refreshes installed CLAUDE.md text).

## Related work

```related-work-json
{
  "observedAt": "2026-12-19T15:29:00Z",
  "paths": [
    "src/monitoring/QueuePaceLedger.ts",
    "src/monitoring/QueuePaceAdapters.ts",
    "src/core/devGatedFeatures.ts",
    "src/config/ConfigDefaults.ts",
    "src/core/PostUpdateMigrator.ts",
    "src/data/feature-ladders.json",
    "src/server/queuePaceRoutes.ts"
  ],
  "keywords": [
    "queuePace",
    "queue-pace",
    "queuepace"
  ],
  "semanticScope": "Moving the queue pace ledger from development agents to every agent (fleet rung), and anything else changing the queue pace switch, its adapters or its ladder entry.",
  "mergedLookbackHours": 720,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on Echo's server lists two projects (simplify-instar and one other); neither names queue pace, the maturation ladder entry or its files.",
      "locator": "evidence:echo-server-GET-projects-2026-12-18T19:54Z",
      "matches": [],
      "matchCount": 0
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check spec scan with keywords queuePace and queue-pace matched five specs: queue-pace.md (the parent), this spec and its overview, mobile-native-console-pages.md and quota-pacing-forecast.md.",
      "locator": "repo:docs/specs",
      "matches": [
        {
          "ref": "repo:docs/specs/queue-pace.md",
          "decision": "extend",
          "reason": "The parent spec. Its rollout section names this fleet step and its graduation criterion, which this spec uses unchanged."
        },
        {
          "ref": "repo:docs/specs/mobile-native-console-pages.md",
          "decision": "set-aside",
          "reason": "It only renders the Pace card on the phone; it reads the same route and needs no change when the route answers on the fleet."
        },
        {
          "ref": "repo:docs/specs/quota-pacing-forecast.md",
          "decision": "set-aside",
          "reason": "A different feature (account quota forecast); it mentions queue pace only as a neighbour."
        }
      ],
      "matchCount": 3
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list (all 183 open PRs, with files, 2026-12-19): none touches src/monitoring/QueuePace* or src/server/queuePaceRoutes.ts. Others touch the shared files this change also edits (feature-ladders.json, devGatedFeatures.ts, PostUpdateMigrator.ts).",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4394",
          "decision": "set-aside",
          "reason": "Edits other entries in devGatedFeatures.ts and feature-ladders.json; at most a text-level merge conflict in shared registry files, no overlap in behaviour."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3869",
          "decision": "set-aside",
          "reason": "Another fleet move (Needs You) that edits its own entry in feature-ladders.json; same pattern, different key, no overlap."
        }
      ],
      "matchCount": 2
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "git log of main 2e7a8659 since 2026-11-01 over the five queue pace source files shows three commits: #4759 and #4778 (this rung's preconditions) and #3479 (disk-steward busy checks, shared import only).",
      "locator": "repo:src/monitoring/QueuePaceLedger.ts",
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4759",
          "decision": "reuse",
          "reason": "The adapter count fix (CMT-5196). This rung depends on it and changes no adapter."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4778",
          "decision": "reuse",
          "reason": "The tuner rule that skips incomplete hours (CMT-5197). This rung relies on it and changes no tuner code."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3479",
          "decision": "set-aside",
          "reason": "A disk-steward fix that touched the file without changing queue pace behaviour."
        }
      ],
      "matchCount": 3
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "GET /initiatives (two items, both feedback reviews unrelated to queue pace) and the maturation ladder entry queuePace (CMT-5088, this work). A search by meaning over stored facts (GET /semantic/search, 2026-12-19, for measuring whether work queues keep up with arrivals) returned this work's own notes and no competing design in the results read.",
      "locator": "evidence:echo-server-GET-initiatives-and-commitments-2026-12-18T19:54Z",
      "matches": [
        {
          "ref": "evidence:CMT-5196",
          "decision": "set-aside",
          "reason": "The adapter count-drift fix was a separate measurement change, merged as #4759; this rung changes no adapter."
        }
      ],
      "matchCount": 1
    }
  }
}
```
