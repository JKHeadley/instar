# Keep what a correction says about the source: side effects

**Change class:** correction — corrects: observed: a correction could lose the distinction between a disputed decision and a routine preference — surface: correction records

Tier 1. Runtime file: src/monitoring/CorrectionCaptureLoop.ts and src/monitoring/CorrectionLedger.ts. Test file: tests/unit/CorrectionCaptureLoop.test.ts, tests/unit/CorrectionLedger.test.ts, tests/integration/corrections-routes.test.ts and tests/e2e/correction-capture-backlog-lifecycle.test.ts.

- **Harm removed.** A summary could retain the lesson but lose that the person disputed who made a decision or what happened earlier.
- **Smallest change.** Ask the existing reader for one more field and keep it on the record and each occurrence.
- **Left out on purpose.** A message still judged noise is not stored. The entry shows the newest label, which can cover an earlier one.
- **Over-block and under-block.** An ordinary comment might be taken for a correction. In the fresh comparison the two versions kept the same number of unrelated messages out.
- **Failure.** An absent or invalid label means unknown. Only explicit noise with a specific correction label changes kind.
- **Does the server wait?** The existing single request and backlog limits are unchanged.
- **Layer and authority.** Existing access checks, recording settings and failure context controls stay in place. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The recording machine stores the label with the correction and each occurrence. No new transmission is added. An older record with no label reads as unknown.
- **External surfaces.** The local corrections response includes the latest label. Its summary still excludes the raw lesson.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: with the installation carrying S2084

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

## Framework generality

A correction can be about who made a decision or about what happened before.
