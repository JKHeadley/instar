# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The completion-claim check (`CompletionClaimVerifier`) now observes a deterministic sample of turns while it is in dry run, instead of every turn (CMT-2205). New setting `monitoring.completionClaimVerification.generalObservationSampleRate` (0..1); the server defaults it to 0.25 when unset. A turn is in the sample when the first 32 bits of the SHA-256 of its message text, as a fraction, fall below the rate, so the same message always gets the same answer. Reproducing sample membership needs the original submitted text and the configured rate: provenance rows hold the scrubbed text, and turns left out write no row. Turns left out answer `POST /completion-claim/observe` with 200 and `reason: "not-sampled"` and are counted in the new `unsampledTurns` stat. The sample applies only while dryRun is on and general observation is on; once dryRun is off every turn is admitted again, and with general observation off the existing completion prefilter alone decides.

## What to Tell Your User

Nothing changes in what your agent says or does. A background check that only observes now looks at a quarter of messages instead of all of them, which cuts one of the larger model costs.

## Summary of New Capabilities

- `generalObservationSampleRate` setting for the completion-claim check; `unsampledTurns` in `GET /completion-claim/stats`.

## Evidence

In the week before 30 Nov 2026 the dry-run check used about 155M input tokens; at 0.25 the expected saving is about three quarters of that (an estimate from the admitted share). Tests: tests/unit/completion-claim-sampling.test.ts (deterministic bucket, sampled share and counter, dryRun off admits all, rate 1 and 0, prefilter path unchanged), tests/e2e/completion-claim-sampling-lifecycle.test.ts (production boot path: the 25% default answers 202 or 200 not-sampled per message and the stat counts it; an explicit rate of 1 admits every turn). Two existing e2e files that post one message now pin rate 1 explicitly.
