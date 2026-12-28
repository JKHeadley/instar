- **Harm:** A summary could retain the lesson but lose that the person disputed who made a decision or what happened earlier.
- **Smallest change:** Ask the existing reader for one more field and keep it on the record and each occurrence.
- **Left out on purpose:** A message still judged noise is not stored. The entry shows the newest label, which can cover an earlier one.

# Side-Effects Review — Group: keep what a correction says about the source

**Version / slug:** `group-correction-source-label`

**Change class:** correction — corrects: observed: a correction could lose the distinction between a disputed decision and a routine preference — surface: correction records

## Summary of the change

Preserve source corrections in the existing record.

## Composition

The single member is upgrades/side-effects/correction-source-label.md, with its plain record upgrades/side-effects/correction-source-label.eli16.md and its release fragment upgrades/next/correction-source-label.md.

## Decision-point inventory

Use only the correcting turn. A later unknown label can cover an earlier specific label on the entry.

## 1. Over-block

Some corrections now count as failure reports and may receive more investigation.

## 2. Under-block

A message judged noise without a specific label still leaves no record.

## 3. Level-of-abstraction fit

Simplest sound route: The label is advisory. It cannot change deterministic weight or bypass the existing recurrence threshold.

## Framework generality

A correction can be about who made a decision or about what happened before.

## 4. Signal and authority

Existing access checks, recording settings and failure context controls stay in place. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The existing distiller judges meaning. It sees the scrubbed conversation but only the correcting user turn supplies evidence of attribution. The parser validates the returned category and resolves explicit contradictions. No model call is added.

## 5. Interactions

The backlog and immediate capture paths use the same parser. Repeated lessons share a key. Each occurrence retains its own label.

## 6. External surfaces

The local corrections response includes the latest label. Its summary still excludes the raw lesson.

## 7. Multi-machine posture

The recording machine stores the label with the correction and each occurrence. No new transmission is added. An older record with no label reads as unknown.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Measure the retained occurrences rather than the newest entry alone. After installation, compare independently identified incidents with individual retained occurrences. Count incidents lost to noise separately.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. This adds no model request, timer or job. More existing investigations can qualify under the revised wording.

## Evidence pointers

tests/unit/CorrectionCaptureLoop.test.ts, tests/unit/CorrectionLedger.test.ts, tests/integration/corrections-routes.test.ts and tests/e2e/correction-capture-backlog-lifecycle.test.ts. After installation, compare independently identified incidents with individual retained occurrences. Count incidents lost to noise separately.

## Seen before

- **Searched:** the correction reader, delayed capture path, storage migration and existing read route.
- **Who calls it:** the correction learning loop and the backlog drain.
- **Reused:** the existing model call, validation and database transaction.
- **Not used:** a separate classifier would read the same material twice.

## Constitution check

One completed run on 28 December 2026 checked 113 standards and raised three points.

- The existing model receives context. The correcting turn is the sole authority for the label. The review now names this judgment explicitly. An agent apology cannot establish a correction.
- A specific correction overrides an explicit noise classification. Unlabelled noise still leaves no entry. The comparison on invented examples found more calls for investigation and one fewer unrelated example kept out in the tuning set. The fresh examples showed the same number of unrelated messages excluded. The live measurement must include missed incidents separately.
- The existing recurrence threshold governs promotion. It does not prevent recording a single correction or investigating an individual failure report. No new threshold is added.

## Second-pass review

**Reviewer:** Ladder Operations
**Verdict:** PASS on the code.

The first review covered the two capture paths, the migration and the unchanged weight, recurrence and deduplication rules. The paired comparison found that the first wording lost corrections. Constitutional Alignment verified that the revised prompt matches the wording that passed. Operations accepted the revision. A message still classified as noise is not saved. The newest label can cover an earlier one on the summary.
The tests ran on changes based on fda741dd. Both the test-only and complete changes matched byte for byte on 656a0247. Install with or after the change that keeps internal findings out of conversations (S2084).
