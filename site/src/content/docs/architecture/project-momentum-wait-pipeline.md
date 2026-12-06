---
title: Project Momentum wait pipeline
description: How a reported wait becomes evidence, a judgment, and a possible project wake.
---

A project can report that a step is waiting, but that report does not decide whether work must stop. Momentum checks the specific step, records what it can observe, and keeps an unreadable source as unknown. This page follows that path through the components described in [Project Momentum internals](/architecture/project-momentum/).

## Read the project state

`ProjectMomentumRecords` defines the durable project and wait entries. `ProjectMomentumUnion` reads them across machines, and `ProjectMomentumFold` derives the current project state. `ProjectMomentumSessionBinding` ties a running session to the project it may update. `MomentumCaptureService` supplies progress and turn-end observations, while `MomentumTurnEndQueue` holds completion events until they can be assessed. These inputs give a wait check a specific project step and current progress to examine.

## Check the reported wait

`MomentumWaitCheck` evaluates due evidence sources and reports changes that warrant a full judgment. `MomentumWaitSchedule` gives checks a due time, and `MomentumWaitCheckService` runs them. `MomentumEvidenceReaders` reads the linked project and dependency evidence. An unreadable evidence source stays unknown; it does not prove that the reported wait is false.

## Related milestone acceptance checks

Milestone acceptance checks run through `MomentumCheckService`. For command checks, `MomentumCommandPolicy` limits the command and `MomentumCommandRunner` executes it. An unexecuted check remains unknown; a completed negative result is recorded as failed. These checks supply separate progress evidence rather than judging a reported wait by themselves.

## Judge the evidence

`MomentumJudgeService` evaluates the observations and produces a `MomentumJudgment`. `MomentumJudgmentFold` derives the current result from the durable judgments, including a later correction or a resolved wait. If a check needs a model, `MomentumSmallModelCheck` makes the bounded call and `MomentumSpendLedger` records its spend. `MomentumOutageRecorder` records an unavailable judge; `MomentumSelfJudge` applies only the limited fallback allowed during that outage.

## Decide whether to wake

`MomentumStall` asks whether runnable work has actually stopped. `MomentumWakeLedger` prevents repeated checks from sending the same wake twice. `MomentumStopgapBridge` hands coverage between Momentum and the older idle checker, so a project is not left without a watcher during rollout. The wake decision still checks current session activity and the project's enabled state before delivery.
