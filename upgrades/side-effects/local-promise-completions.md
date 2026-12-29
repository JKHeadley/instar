# Local reports count the latest delivery of a promise: side effects

**Change class:** correction — corrects: observed: A promise reopened and delivered again could keep its first delivery time in the local count. Ordinary installations could also lack a record of completed work. — surface: The local summary can count completed promises on installations that have never set a preference.

Tier 1. Runtime file: src/commands/server.ts, src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/monitoring/BlockerLifecycleLedger.ts, src/monitoring/guardManifest.ts, src/scaffold/templates.ts, src/server/AgentServer.ts. Test file: tests/e2e/blocker-throughput-count-alive.test.ts, tests/integration/blocker-throughput-reconciliation.test.ts, tests/unit/BlockerLifecycleLedger.test.ts, tests/unit/BlockerLifecycleService-throughput.test.ts, tests/unit/ConfigDefaults.test.ts, tests/unit/PostUpdateMigrator-commitmentsGuidancePayload.test.ts.

- **Harm removed.** A promise reopened and delivered again could keep its first delivery time in the local count. Ordinary installations could also lack a record of completed work.
- **Smallest change.** The local record starts by default unless the owner has chosen otherwise. A later delivery moves the completion time forward without adding a second completion.
- **Left out on purpose.** Other timing records keep their first values. The record cannot change the promise, reopen it or mark it complete. Section 5 of docs/specs/throughput-metrics.md still describes the previous default. The unused practice setting in older files has no effect.
- **Over-block and under-block.** The rollout measures completed promises. Its planned error rate has no writer yet. The summary status and failed write counters show storage trouble in the meantime. Increasing Throughput is tracking the missing error rate separately. Until then, check the degraded status and failed writes in the summary.
- **Failure.** If storage is unavailable the agent continues. The summary shows degraded recording and failure counters. Reconciliation slows down and pauses for fifteen minutes after repeated failures.
- **Does the server wait?** The local feature scorer starts ten seconds after startup and repeats every six hours. It writes locally and leaves the separate notice switch unchanged.
- **Layer and authority.** Other timing records keep their first values. The record cannot change the promise, reopen it or mark it complete. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its local record. Recording adds no outbound path. Team members keep their existing access to the summary and gain no new right to edit promises.
- **External surfaces.** The local summary can count completed promises on installations that have never set a preference.
- **Rollback.** Set monitoring.blockerLifecycleLedger.enabled to false and restart the agent. Existing records remain on disk.
- LIVE: enabled after installation unless explicitly disabled

## Seen before

A promise reopened and delivered again could keep its first delivery time in the local count. Ordinary installations could also lack a record of completed work.

## Constitution check

On 29 December 2026 at 11:41 Pacific, one completed review checked 113 standards and identified five points, each answered in the record.

The existing recorder waits fifteen minutes after six consecutive failures. A storage repair during that interval can take until the next attempt to appear in the counts. Keeping that delay avoids repeated writes against an unavailable disk.

Ninety days is the existing retention window. Reports spanning more than that window cannot rely on a complete history. The existing limit of 250,000 rows bounds local storage and can shorten that history on a busy installation. Neither limit changes with this update.

A failed attempt ends its batch. Delays grow from five seconds before the longer pause takes effect. Persistent failure leaves the summary degraded. On recovery an existing completion can move forward but cannot be counted twice.

The fleet error rate has no writer today. Until the measurement is supplied or retired, the degraded status and failed write counts are the available signals. A separate follow-up tracks this decision for 15 January.

## Framework generality

Both server startup paths read the same preference for every framework.
