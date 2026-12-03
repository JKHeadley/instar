# Round 7 — Integration reviewer — scope-coherence-per-session

Checkout: origin/main 8a913a6197 plus the rewritten spec (165 lines).

**Verdict: SERIOUS ISSUES** (one design finding, which can't be closed by the author alone)

## Round-6 findings
- R6-A (sync basis contradicted by the code): **mechanics resolved, justification not.** The FileClassifier exclusions, the direct-write entry and the routes classified `machine-local` are all now specified. But the fix widens the closed taxonomy; see finding 1.
- R6-B (sweep errors alerting the operator): **resolved.** `internalOnly: true` suppresses the Telegram alert (DegradationReporter.ts:888) and the remediator (573, 630).
- R6-P1 (writing GET can't be classified): **resolved.** `/check` becomes read-only.
- R6-P2 (no async `safeUnlink`): **resolved.** It uses `safeUnlinkSync` (SafeFsExecutor.ts:582) in batches with a yield.
- R6-P3 (`source` parsing): **resolved.** The hook reads `source` itself, and a missing source means no reset.
- R6-P4 ("one writer"): **resolved.** It now says "one hook writer", and the server writes are named.
- R6-P5 (legacy removal timing): **resolved.** "The first update after it is 7 days old".

## New findings
1. **DESIGN — `ephemeral-session-scratch` widens the closed Standard A taxonomy, and the posture section carries no marker.**
   - `docs/STANDARDS-REGISTRY.md` (~528) says the machine-local justification is jailed to a closed set: physical-credential-locality, hardware-bound-resource, operator-ratified-exception, migrating-to-unified. It adds that "widening the set remains a constitution-bound operator decision, never an author's convenience."
   - Adding `ephemeral-session-scratch` to `DirectWriteFileEntry.justification` widens that set in code, without the operator.
   - Separately, `## Multi-machine posture` declares `machine-local` but has no `machine-local-justification: <key>` line. `scripts/lint-machine-local-justification.js` reports that as A1 (an undefended machine-local), and a marker using the new key would be A2 (a key outside the taxonomy).
   - The "per-machine cache" reasoning ("only delays a nudge when lost") is a reason the standard denies by default.
   - Fix, either:
     - (a) declare `machine-local-justification: operator-ratified-exception` with an existence-checkable ref, which means one owner decision and contradicts "Open questions: none"; or
     - (b) take the taxonomy amendment to the operator explicitly, as a constitution change.
   - Either way, the spec must stop presenting the new key as a routine code addition.

## Precision
- P1: the WriteDomainRegistry story is described as "matching the disk-steward precedent". Disk-steward uses `logical: 'pool-scope-read-merge'` (WriteDomainRegistry.ts ~160), not `per-machine-path`. `ephemeral-rebuildable` (in the `LogicalConvergenceStory` union) describes this state more accurately.
- P2: a sentence left over in item 6 still says "More than 200 sessions active within 48 hours … unusual" after the target moved to 1,000.
- P3: `internalOnly` events still reach the feedback submitter (DegradationReporter.ts:851). A repeatedly failing sweep may file upstream feedback, which is circular on Echo. State the dedupe, or log only.

Everything else in my lens checks out: the migration through always-overwritten hooks, the guard bypass being declared, rollback, the cap and the timer brakes, and the P20 allow-on-unmeasurable cases.
