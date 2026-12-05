# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The stop check (UnjustifiedStopGate) is now a Jev-first decision point, shadow only (CMT-2538). The shared Jev-first path (`JevFirstDecision`) gains optional choice questions: a point may declare labelled criteria and which labels count as "yes"; the point's probability is the summed probability of those labels, and the full distribution is recorded on the provenance row (`jevChoice`, `jevYesChoices`). The incumbent can attach a small structured label (`fallbackDetail`) for later grading. Yes/no points send byte-identical requests. A choice answer with a missing or extra label, or a total outside two-decimal rounding of 1, is treated as invalid (the incumbent decides).

The new `stop-check` point (`src/core/JevFirstStopCheck.ts`) asks why the agent is ending its session (finished / waiting on another / blocked by an error / could continue / unclear) and treats p(finished)+p(waiting)+p(blocked) >= 0.99 as a confident allow. The stop route answers from the incumbent alone; the Jev comparison starts only after the incumbent has settled and is never awaited, so it cannot delay a stop. Each field is secret-scrubbed whole before being cut to length. Rows carry the incumbent's three-way verdict and join the stop-gate event on `producerCorrelationId`. The point asks its choice question in both option orders at once (criteria forward and reversed, `JevChoiceQuestion.bothOrders`), records both answers (`jevOrders`), and counts a stop as settleable only when both orders reach 0.99; prompt id `stop-reason-choice-v2-both-orders`. The stage is clamped to shadow in code. Dev-gated: `intelligence.jevFirstStopCheck` (on for development agents, off on the fleet).

## What to Tell Your User

Nothing changes in how your agent stops or continues. On development agents, a cheaper model now quietly gives its own opinion on each stop so we can measure whether it could later take over some of that work and save cost.

## Summary of New Capabilities

- `GET /jev-first/summary` lists a `stop-check` point on development agents.
- Jev-first points may ask a choice question (`JevPoint.choice`), optionally in both option orders (`bothOrders`).

## Evidence

Exploratory replay on 30 Nov 2026 over 766 logged stops (27–29 Nov): the choice question matched the big model's category on 232 of 335 completions and 95 of 116 waiting-on-info; at the 0.99 rule it settled 37% of tuning rows and 17% of confirmation rows, and the one send-back row was labelled could_continue (withheld). Order check, 3 Dec 2026 (docs/research/jev/reviews/2026-12-03.md): reversing option order flipped 9.3% of labels and 5.7% of allows at 0.99 (plain repeat 1.4%); requiring both orders cut wrong-labelled allows 5 to 4 on confirmation, settle 17% to 15%. Tests: tests/unit/JevFirstStopCheck.test.ts (including both-orders settle, split, partial failure and single-order points) (choice parsing and transport, clamp, framing, mapping, never-throwing observer), tests/integration/jev-first-stop-check-route.test.ts (real route: response is always the incumbent's, slow Jev never holds the hook, fleet makes no Jev call), tests/e2e/decision-quality-alive.test.ts (production factory wiring and `/jev-first/summary`).
