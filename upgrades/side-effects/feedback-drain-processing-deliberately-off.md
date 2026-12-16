# Side-Effects Review — processing switched off on purpose leaves the feedback drain dark, not failed

**Version / slug:** `feedback-drain-processing-deliberately-off`
**Date:** `2026-12-15`
**Author:** `echo (Small Failures builder)`
**Second-pass reviewer:** `Jobs and Projects (non-author)`

**Change class:** correction — corrects: observed: on 15 Dec 2026 the Laptop raised the FeedbackFactory.drainPosture degradation 'drain posture unavailable: initialization-failure' while its feedback processing was switched off on purpose, so a chosen off-state read as a fault and the feedback-factory-process job failed — surface: src/feedback-factory/drain/FeedbackDrainPosture.ts resolveFeedbackDrainPosture and its AgentServer boot call

## Summary of the change

On a development agent the operated feedback drain is on by default and needs the feedback processing service. When processing is switched off in config (feedbackFactory.processing.enabled: false) the service is never built, so the drain's posture read unavailable / initialization-failure: the boot degradation report fired and the cadenced drain job failed every run. resolveFeedbackDrainPosture now takes processingDeliberatelyOff and, after the drain-off check, returns dark / processing-deliberately-off. AgentServer passes it only for an explicit false. The reason joins the posture type in routes.ts.

## Decision-point inventory

- resolveFeedbackDrainPosture: one new branch after drain-off, before the data-dir and dependency checks.

## 1. Over-block

None: nothing is blocked; the posture is a signal.

## 2. Under-block

A real processing failure (enabled or unset, service fails to build) still reads initialization-failure and still raises the degradation. Only an explicit false selects the new reason.

## 3. Level-of-abstraction fit

The posture resolver is where the classification lives; the report and the job already key on its state.

## 4. Signal vs authority compliance

Signal only.

## 4b. Judgment-point check (Judgment Within Floors standard)

No LLM judgment.

## 5. Interactions

Dark: the degradation report requires unavailable, the status route returns the posture even on 503, and the feedback-factory-process job ends 'dark' quietly. Drain-off keeps priority over processing-off.

## 6. External surfaces

None.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

One false degradation fewer for the operator.

## 7. Multi-machine posture (Cross-Machine Coherence)

Per machine, from that machine's config.

## 8. Rollback cost

Revert the commit. No state or config change.

## Migration parity

Code only.

## Unverified, stated plainly

The posture cases were replayed with plain node (5/5); the unit test runs in the Turns screen. Not verified: that the Laptop's processing is off by an explicit enabled: false (its config was not read).

## Seen before

- **Searched:** the drain posture spec notes in AgentServer and the posture test.
- **Found:** none found for a deliberate processing off-state (searched 15 Dec 2026); the posture already separates fleet-dark from development failures.
- **Differs:** the first dark reason for a development agent's own choice.

## Conclusion

A development agent that switches feedback processing off on purpose no longer reports a drain failure.

## Second-pass review

**Reviewer:** Jobs and Projects (non-author), 15 Dec 2026: CONCUR on head 7eaf851b, static. Checked that the development gate honours an explicit false, drain-off keeps priority, an enabled or unset processing that fails still reads unavailable, and the route, job and report treat dark as no fault.
