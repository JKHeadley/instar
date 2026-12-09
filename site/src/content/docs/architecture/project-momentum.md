---
title: Project Momentum internals
description: How Instar records project progress, evaluates waits, and wakes stalled sessions.
---

Project Momentum tracks whether a project has runnable work and whether its session is making progress. It runs behind the `projectMomentum.enabled` flag. During rollout, the existing idle checker still covers sessions that Momentum cannot assess.

For a closer look at the two paths, see the [wait pipeline](/architecture/project-momentum-wait-pipeline/) and the [daily purpose review](/architecture/project-momentum-purpose-review/).

## Project records and progress

- `ProjectMomentumRecords` defines the replicated records for projects, milestones, waits, and progress. `ProjectMomentumUnion` reads the replicated view, and `ProjectMomentumFold` derives the current state from its records.
- `ProjectMomentumSessionBinding` resolves which project a session can update. `MomentumCaptureService` captures turn ends and progress evidence, and `MomentumTurnEndQueue` stores turn-end events for processing.
- `MomentumRolloutLookup` reads the delivery store to identify the Codex rollout associated with a running session. `MomentumCodexTurnEnds` follows that rollout for turn-completion records. If the rollout lookup has no usable binding, the existing idle checker can still cover the project.

## Waiting and judgment

- `MomentumWaitCheck` represents a check against a recorded wait. `MomentumWaitSchedule` determines when it is due, and `MomentumWaitCheckService` evaluates due checks. `MomentumEvidenceReaders` supplies observations about dependencies and project state.
- `MomentumCheckService` dispatches typed evidence checks. For command checks, `MomentumCommandPolicy` constrains accepted commands and `MomentumCommandRunner` executes the permitted check.
- `MomentumJudgeService` evaluates wait and progress evidence. `MomentumJudgment` represents its result, and `MomentumJudgmentFold` derives the current judgment from stored results.
- `MomentumSmallModelCheck` handles checks that need a model. `MomentumSpendLedger` tracks spending. `MomentumOutageRecorder` records judge availability, and `MomentumSelfJudge` handles the bounded fallback permitted during an outage.

- `MomentumWaitStates` folds recorded waits into the current blocking state. The owner-wait pass can include an owner wait only when the standing judgment explicitly confirms it. See [how Momentum counts a wait](/features/project-momentum-wait-states/).

The [wait pipeline](/architecture/project-momentum-wait-pipeline/) follows a reported wait through evidence collection, judgment, and a possible wake.

## Wakes and priorities

- `MomentumStall` assesses whether a project with runnable work has stopped moving. `MomentumWakeLedger` tracks wakes so repeated checks do not send duplicate nudges. `MomentumStopgapBridge` coordinates coverage with the existing idle checker as projects enter rollout.
- `MomentumPriorityRegister` stores owner-set priorities. `MomentumPrioritySuggestions` builds suggested changes, and `MomentumPrioritySuggestionService` handles when to present them. Suggestions need an owner decision to change the priority.
- `MomentumPurposeReview` reads daily purpose-review results. `MomentumReplay` exercises recorded project situations to catch regressions in wait decisions and wake timing.
