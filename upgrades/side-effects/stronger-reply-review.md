# A second way to check outgoing replies: side effects

**Change class:** capability — ladder: entry: toneGate.strongCheck

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/server/routes.ts. Test file: tests/e2e/tone-gate-advisory-migration-alive.test.ts, tests/integration/tone-gate-interactive-lane.test.ts, tests/unit/tone-gate-operator-config.test.ts, tests/unit/tone-gate-strong-check.test.ts.

- **Harm removed.** The usual review sometimes delays a clear reply by asking the agent to rewrite it unnecessarily.
- **Smallest change.** The agent can ask a stronger model to review a reply first and use the usual fast model if the first review gives no usable answer in time.
- **Left out on purpose.** The review instructions, credential checks and rules against stopping work early stay the same.
- **Over-block and under-block.** The stronger model can still hold a good reply. The fast model gets one attempt after fallback instead of its usual maximum of two.
- **Failure.** Some genuine problems can slip through. Grade only the decision reference selected by the gate. A fallback can leave two decision records. Exclude the unused record and leave an unreferenced result ungraded.
- **Does the server wait?** The first review gets at most ten seconds and half the remaining time. Both reviews share the original deadline. A provider that ignores cancellation can continue working in the background for up to thirty seconds.
- **Layer and authority.** The existing operator setting takes precedence over the development default. The stronger call uses a subscription only. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The server handling the send reads the agent configuration on each check. Local subscription availability can change the route. Review instructions and the deadline apply on every computer.
- **External surfaces.** You may see fewer delays caused by unnecessary rewrites. Some reviews may take longer.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: Development agents now try a stronger reviewer first. Other agents keep their usual reviewer unless you turn this option on.

## Seen before

The usual review sometimes delays a clear reply by asking the agent to rewrite it unnecessarily.

## Constitution check

The review checked 113 standards and raised four concerns.

- Maturation Path. The approved first live stage is a two-day development trial. The comparison on recorded and invented cases and the isolated server tests serve different purposes. Neither establishes live performance. The feature remains off by default for other agents pending review of outcomes and capacity.
- Judgment Within Floors. Both reviews share the existing two attempts and the same deadline. Spending the first attempt on the stronger model leaves one fast attempt. A transient failure can therefore hold a good reply. Measure this cost during the trial and restore fast review alone if it proves harmful.
- Judgment Within Floors. Trying multiple subscriptions on the first call could consume time needed for fallback. The fast call retains normal routing across available accounts and engines.
- Decision Provenance and Outcome Review. The grading of actual releases and holds uses the reference returned by the gate. Keep unused decisions available for separate comparisons and count missing references as gaps in evidence. Never assign a message outcome to a late answer simply because it appears last.

## Framework generality

The same review runs across session engines. Without single subscription support the usual reviewer runs directly.
