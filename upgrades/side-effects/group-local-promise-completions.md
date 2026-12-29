- **Harm:** A promise reopened and delivered again could keep its first delivery time in the local count. Ordinary installations could also lack a record of completed work.
- **Smallest change:** The local record starts by default unless the owner has chosen otherwise. A later delivery moves the completion time forward without adding a second completion.
- **Left out on purpose:** Other timing records keep their first values. The record cannot change the promise, reopen it or mark it complete. Section 5 of docs/specs/throughput-metrics.md still describes the previous default. The unused practice setting in older files has no effect.

# Side-Effects Review — Group: local reports count the latest delivery of a promise

**Version / slug:** `group-local-promise-completions`

**Change class:** correction — corrects: observed: A promise reopened and delivered again could keep its first delivery time in the local count. Ordinary installations could also lack a record of completed work. — surface: The local summary can count completed promises on installations that have never set a preference.

## Summary of the change

The local record starts by default unless the owner has chosen otherwise. A later delivery moves the completion time forward without adding a second completion.

## Composition

The single member is upgrades/side-effects/local-promise-completions.md, with its plain record upgrades/side-effects/local-promise-completions.eli16.md and its release fragment upgrades/next/local-promise-completions.md.

## Decision-point inventory

- The local record starts by default unless the owner has chosen otherwise. A later delivery moves the completion time forward without adding a second completion.
- Other timing records keep their first values. The record cannot change the promise, reopen it or mark it complete.

## 1. Over-block

The rollout measures completed promises. Its planned error rate has no writer yet. The summary status and failed write counters show storage trouble in the meantime.

## 2. Under-block

If storage is unavailable the agent continues. The summary shows degraded recording and failure counters. Reconciliation slows down and pauses for fifteen minutes after repeated failures.

## 3. Level-of-abstraction fit

Simplest sound route: The existing local record already receives completion events. Updating only a newer completion in the same row handles replay without a second table or worker.

## Framework generality

Both server startup paths read the same preference for every framework.

## 4. Signal and authority

Other timing records keep their first values. The record cannot change the promise, reopen it or mark it complete. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

If storage is unavailable the agent continues. The summary shows degraded recording and failure counters. Reconciliation slows down and pauses for fifteen minutes after repeated failures.

## 6. External surfaces

The local summary can count completed promises on installations that have never set a preference.

## 7. Multi-machine posture

Each machine writes its local record. Recording adds no outbound path. Team members keep their existing access to the summary and gain no new right to edit promises.

## 8. Rollback cost

Set monitoring.blockerLifecycleLedger.enabled to false and restart the agent. Existing records remain on disk.

## Conclusion

Other timing records keep their first values. The record cannot change the promise, reopen it or mark it complete. The restart test replays a completion recorded while the service was offline. The live test checks that the later delivery replaces the earlier time without duplicating the count.

## Class-Closure Declaration

`unbounded-self-action`: The scheduled work has the following limits. On failure the existing reconciliation timer backs off from five seconds. From the sixth failed pass it pauses for fifteen minutes between attempts. The delay resets after recovery. Replaying the same delivery does not add another record.

## Evidence pointers

tests/e2e/blocker-throughput-count-alive.test.ts, tests/integration/blocker-throughput-reconciliation.test.ts, tests/unit/BlockerLifecycleLedger.test.ts, tests/unit/BlockerLifecycleService-throughput.test.ts, tests/unit/ConfigDefaults.test.ts, tests/unit/PostUpdateMigrator-commitmentsGuidancePayload.test.ts. The restart test replays a completion recorded while the service was offline. The live test checks that the later delivery replaces the earlier time without duplicating the count.

## Seen before

A promise reopened and delivered again could keep its first delivery time in the local count. Ordinary installations could also lack a record of completed work.

## Constitution check

On 29 December 2026 at 11:41 Pacific, one completed review checked 113 standards and identified five points, each answered in the record.

The existing recorder waits fifteen minutes after six consecutive failures. A storage repair during that interval can take until the next attempt to appear in the counts. Keeping that delay avoids repeated writes against an unavailable disk.

Ninety days is the existing retention window. Reports spanning more than that window cannot rely on a complete history. The existing limit of 250,000 rows bounds local storage and can shorten that history on a busy installation. Neither limit changes with this update.

A failed attempt ends its batch. Delays grow from five seconds before the longer pause takes effect. Persistent failure leaves the summary degraded. On recovery an existing completion can move forward but cannot be counted twice.

The fleet error rate has no writer today. Until the measurement is supplied or retired, the degraded status and failed write counts are the available signals. A separate follow-up tracks this decision for 15 January.

## Second-pass review

**Reviewer:** Claude Builder Two

**Verdict:** PASS on the code

The reviewer checked both startup paths, preservation of explicit choices, behavior when the store fails and the forward-only completion update. The revised registry keeps the fleet step and removes the obsolete practice step.
