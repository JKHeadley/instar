- **Harm:** The usual review sometimes delays a clear reply by asking the agent to rewrite it unnecessarily.
- **Smallest change:** The agent can ask a stronger model to review a reply first and use the usual fast model if the first review gives no usable answer in time.
- **Left out on purpose:** The review instructions, credential checks and rules against stopping work early stay the same.

# Side-Effects Review — Group: a second way to check outgoing replies

**Version / slug:** `group-stronger-reply-review`

**Change class:** capability — ladder: entry: toneGate.strongCheck

## Summary of the change

The agent can ask a stronger model to review a reply first and use the usual fast model if the first review gives no usable answer in time.

## Composition

The single member is upgrades/side-effects/stronger-reply-review.md, with its plain record upgrades/side-effects/stronger-reply-review.eli16.md and its release fragment upgrades/next/stronger-reply-review.md.

## Decision-point inventory

- The agent can ask a stronger model to review a reply first and use the usual fast model if the first review gives no usable answer in time.
- The review instructions, credential checks and rules against stopping work early stay the same.

## 1. Over-block

The stronger model can still hold a good reply. The fast model gets one attempt after fallback instead of its usual maximum of two.

## 2. Under-block

Some genuine problems can slip through. Grade only the decision reference selected by the gate. A fallback can leave two decision records. Exclude the unused record and leave an unreferenced result ungraded.

## 3. Level-of-abstraction fit

Simplest sound route: Development agents now try a stronger reviewer first. Other agents keep their usual reviewer unless you turn this option on.

## Framework generality

The same review runs across session engines. Without single subscription support the usual reviewer runs directly.

## 4. Signal and authority

The existing operator setting takes precedence over the development default. The stronger call uses a subscription only. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The selected model decides whether to release the reply or request a rewrite under the existing instructions. A usable refusal is final. The stronger review consumes the first of the two existing attempts. A usage limit on one subscription leaves ordinary routing available for the second attempt. No third review is added. Both decision records remain available for separate analysis. Only the returned decision can explain the outcome.

## 5. Interactions

The review instructions, credential checks and rules against stopping work early stay the same.

## 6. External surfaces

You may see fewer delays caused by unnecessary rewrites. Some reviews may take longer.

## 7. Multi-machine posture

The server handling the send reads the agent configuration on each check. Local subscription availability can change the route. Review instructions and the deadline apply on every computer.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The agent can ask a stronger model to review a reply first and use the usual fast model if the first review gives no usable answer in time. Two simulated timing cases check the fallback. In one, the fast review starts at ten seconds and refuses at 11.5 seconds. A late approval at eleven seconds cannot replace its verdict or reference. In the other, the first reviewer stays silent and the fast review starts halfway through a one second budget. Live review time must be measured before landing. The simulated cases do not establish live response times.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Set toneGate.strongCheck.enabled to false to restore the usual reviewer on the next check.

## Evidence pointers

tests/e2e/tone-gate-advisory-migration-alive.test.ts, tests/integration/tone-gate-interactive-lane.test.ts, tests/unit/tone-gate-operator-config.test.ts, tests/unit/tone-gate-strong-check.test.ts. Two simulated timing cases check the fallback. In one, the fast review starts at ten seconds and refuses at 11.5 seconds. A late approval at eleven seconds cannot replace its verdict or reference. In the other, the first reviewer stays silent and the fast review starts halfway through a one second budget. Live review time must be measured before landing. The simulated cases do not establish live response times.

## Seen before

The usual review sometimes delays a clear reply by asking the agent to rewrite it unnecessarily.

## Constitution check

The review checked 113 standards and raised four concerns.

- Maturation Path. The approved first live stage is a two-day development trial. The comparison on recorded and invented cases and the isolated server tests serve different purposes. Neither establishes live performance. The feature remains off by default for other agents pending review of outcomes and capacity.
- Judgment Within Floors. Both reviews share the existing two attempts and the same deadline. Spending the first attempt on the stronger model leaves one fast attempt. A transient failure can therefore hold a good reply. Measure this cost during the trial and restore fast review alone if it proves harmful.
- Judgment Within Floors. Trying multiple subscriptions on the first call could consume time needed for fallback. The fast call retains normal routing across available accounts and engines.
- Decision Provenance and Outcome Review. The grading of actual releases and holds uses the reference returned by the gate. Keep unused decisions available for separate comparisons and count missing references as gaps in evidence. Never assign a message outcome to a late answer simply because it appears last.

## Second-pass review

**Reviewer:** No Security Stalls

**Verdict:** PASS on the code

Codex Builder One wrote the change. The reviewer checked that the first call alone is limited to one subscription. The fast call retains ordinary account routing after a usage limit. A provider without that capability receives a single fast call directly. The reviewer also checked that a timely refusal stands and a late result cannot supply the reference for a different verdict.

The comparison favored the stronger reviewer overall. Some individual faults went undetected. The separate reading of disputed examples had few clear faults and used a model from the same provider. Daily grading must separate claims about past events and count only the returned decision. An author accepting a rewrite does not establish that the original was wrong.

The reviewer compared both revisions after the move to the release base. Every added and removed line matches the tested change. The base changed MessagingToneGate.ts and routes.ts. Both review attempts retain the topic number in the decision record. It affects neither the prompt nor the verdict.

The reviewer checked that a late answer arriving before the fast refusal cannot change which decision is recorded. The stronger call retains the original attribution fields and names its component explicitly.
