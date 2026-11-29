# Convergence Report — Project Momentum S12: wait states, owner-wait cards, agent-fixable waits and the repeat-wake floor

**Spec:** [docs/specs/project-momentum-s12-states.md](../project-momentum-s12-states.md)
**Slug:** `project-momentum-s12-states`
**Converged at:** 2026-11-29 04:00 PT, at the Tier 2 cap of 6 rounds
**Iterations:** 6
**Final-round design findings:** round 6 raised 8 design findings: 4 from GPT 6.2 Astra, 2 from the decisions reviewer and 2 from the security reviewer. All 8 were resolved in the spec after the round, either by a fix or by narrowing scope. None was a safety, security or data-loss finding left open. See Left behind.

---

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT 6.2 Astra review ran in all six rounds through the agent's Codex login, with the parent spec attached as context. Every round returned "serious issues" with 4 to 5 design findings, and each round's findings went into the next revision. Gemini isn't signed in on this machine, so it was not run.

## ELI10 Overview

Momentum watches every project and nudges any that stop moving. Part 12 decides what the Chief of Staff and the owner see when a project is waiting. It also closes six places where time still slipped.

A project whose every next step is held by a real wait is no longer called stalled or restarted for nothing. Old answers say how old they are. Busy work off the plan is called drifting. A second stall on the same day is nudged within an hour instead of a day.

The biggest change comes from the owner's Windows case study. When a wait has a cause an agent could fix in minutes, such as a missing safeguard on a shared machine, Momentum now nudges the project at once. It also sends a tracked request to the session that looks after that machine. The safety step itself is never skipped.

## Original vs Converged

- **Approvals and credentials.** At first, Momentum was going to put approval and credential cards in front of the owner. Over five rounds that design grew a second approval system: grant stores, spend reservations, slip binding across machines, and secret storage. The converged spec drops all of it. Approvals, credential asks and every escalation now go to the Chief of Staff session as typed requests within minutes. That session already applies the owner's standing rules and uses Face ID or Secret Drop only when it must. Momentum's own cards are limited to single physical steps, and they use the existing card kind, so no app change is needed.
- **Agent-fixable waits.** At first, a fixable wait was simply released. Now the wait stays real. The fix runs as a durable episode bound to a target in a replicated resource registry, and its proof is a typed probe. The fix wake and release wake skip the restart backoff. Handoffs to the owning session are typed, deduplicated and capped. Security changes go to the Chief of Staff and are never handed off.
- **The floor.** At first, the floor read a single "latest progress" time. Now each linked change counts only once, from when it was first seen. It is written straight into the Chief of Staff's own journal as a lifecycle event that older builds ignore. Progress-followed attempts never park a project.
- **Facets, not verdicts.** At first, an owner wait set the `waiting-on-user` verdict. That made a second dashboard card and could hide other stalls. Now the owner wait is a facet. Any uncovered work keeps the Chief of Staff's own assessment.
- **Unknown.** At first, the failure streak was counted from judge records. Now it counts failed probes, so an outage costs no extra model calls.
- **Version gate.** New record types are written only when every machine advertises the new S12 capability. The capability is re-read before every write.

## Experience fit

- **Goal and source.** The owner wants every project moving "VERY AGGRESSIVE[ly]" (message 150868). His card rules (24 Nov) say real asks only, one immediate action, and never the dashboard. His case study (29 Nov) asks Momentum to balance Stewardship so that safeguards don't become hours of delay.
- **Ordinary journey.** A project waits. The judge checks whether the wait is real, whether an agent could fix it, and whether the owner truly must act.
  - If an agent can fix it, the project and the owning session hear within minutes.
  - If it needs an approval or a credential, the Chief of Staff agent decides under standing policy.
  - If it needs a physical step, the owner gets one card with one instruction.
  - When the wait ends, the project resumes at once.
- **Contrasting cases checked.**
  - A spend under the daily budget: goes to the Chief of Staff, no owner ask.
  - A machine that is asleep: no card for 6 hours, then a ruling on its last listing.
  - A refiled wait: keeps its horizon and its failure streak.
  - A Windows-style missing safeguard: a typed handoff to Stewardship.
  - Two waits on one node: one release wake.
- **Evidence limits.** Turning on the routing of approvals to the Chief of Staff session assumes that session is running and acknowledges requests. When it doesn't acknowledge, the request falls back to the daily note after 3 passes.
- **Disposition.** Fits the owner's stated outcome. The remaining risk is listed in Left behind.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | codex, security, decisions, lessons | 4 + 8 + 6 + 10 | 0 | full v2 rewrite: one judge call, pool inventory, all-held facet, owner-card rules, agent-fixable path, floor via `momentumProgressAt` |
| 2 | codex, security, decisions | 5 + 7 + 7 | 0 | fix as runnable work, first-observed progress, probe streak, typed owner action, audience fence |
| 3 | codex, security, decisions | 5 + 8 + 7 | 0 | approval records, slip binding, standing grants, fix-wake action kind, registry, linked-progress in the Chief of Staff journal |
| 4 | codex, security, decisions | 5 + 6 + 3 | 0 | owner facet replaces the verdict, consume route, grant reservations, version capability |
| 5 | codex, security, decisions | 5 + 5 + 4 | 0 | durable tap submissions, reservations, non-empty facet, S12 capability, probe streak across revisions |
| 6 | codex, security, decisions | 4 + 2 + 2 | 0 | scope cut: approvals, credentials and escalations go to the Chief of Staff session; fix episodes; release only when a node becomes runnable; R52 evidence; handoff caps; validators named |

Standards-Conformance Gate: ran in round 1 (advisory flags), round 2 (13 flags) and round 3 (16 flags). Rounds 4 to 6 relied on the reviewers, who engaged the same flagged standards.

## Proportion

Tier 2. About 260 spec lines over 6 rounds, the full cap. The approval sub-design drove most of rounds 3 to 5, and round 6 removed it from scope. That cut is the main lesson: an owner-facing authority surface belongs to its existing owner, not to a new subsystem.

## Left behind

- **Chief of Staff session dependency.** Approvals, credentials and escalations depend on the Chief of Staff session acknowledging typed requests. If it doesn't, the request falls back to the daily note after 3 passes. Accepted: the session is a standing one on Echo. Its acknowledgement behaviour is covered by a replay case and will be watched in the first week of observe mode.
- **Starting values.** The tunable values (floor 1 h, 10 floor wakes a week, 14 fix wakes a week, 6 handoffs per conversation per day, 30-minute acknowledgement timeout, 6-hour away hold) are starting values. They are to be measured in the first week of observe mode, from the recorded attempts and outcomes.
- **Resource evidence coverage.** The server attaches `resource:<id>` only from registered resources' booking and cancellation records. A cause outside the registry gives `fix-unresolved` and a Chief of Staff request. Accepted: the registry grows as resources are added.
- **Done looks.** The 15-minute and 3-a-day Done-look limits may delay a genuine third Done. Accepted for cost. The card stays open.

## Full Findings Catalog

The per-round raw outputs are kept in the session scratchpad: codex `s12-codex-r1..r6.json`, gate `s12-gate-r1..r3.json`, and the internal reviewer results recorded in the Project Momentum session transcript for 29 Nov 2026, 01:00–04:00 PT. Each round's findings and their resolutions are summarised in the Iteration Summary above. Every design finding from rounds 1 to 6 was either fixed in the next revision or removed by the round-6 scope cut.

## Convergence verdict

Converged at the round-6 cap. All eight round-6 design findings were resolved in the spec, by fix or by scope cut. None was a safety, security or data-loss finding left open. Four items are left behind as accepted risks. The spec is ready to approve and build.
