# Side-Effects Review — job script runners on for the fleet

**Version / slug:** `jobs-scriptrunners-fleet`
**Date:** `2026-12-09`
**Author:** `Echo (maturation build session, CMT-3489)`
**Second-pass reviewer:** `one non-author peer session (see Second-pass review below)`
**Change class:** `Change class: capability — ladder: entry: jobs.scriptRunners`

## Summary of the change

Moves the `jobs.scriptRunners` ladder entry from dev-agent-live to fleet (job-cost-reduction spec F6). Tier 1 (a flag default; a revert or `enabled: false` undoes it), 11 files, about 200 lines including docs and tests, two review rounds, each finding stale unit cases (three in all), fixed here.

- `src/config/ConfigDefaults.ts`: ship `jobs.scriptRunners.enabled: true`. applyDefaults is add-missing per key, so an operator's saved value is kept.
- `src/scheduler/JobScheduler.ts` `scriptRunnerConfiguredFor`: a missing setting now means on (was: development-agent gate). Only an explicit `false` turns runners off. `disabledSlugs`, the code-owned audit gates (`JOB_COST_AUDIT_READY`, `AUDIT_READY_SCRIPT_SLUGS`), the supervision census and the read-only standby check are unchanged.
- `src/core/devGatedFeatures.ts`: remove the `scriptRunners` entry (it is no longer dark on the fleet, so the both-sides wiring test must not hold it).
- `src/core/PostUpdateMigrator.ts`: the agent-awareness text no longer says fleet agents run every converted job as a session.
- Tests: unit (`JobScheduler-script-runner`: fleet health-check case updated, the 'dev gate off (fleet)' session row becomes an explicit-false fleet row, and a new fleet script case; `JobScheduler-post-gate-definition`: the fleet case becomes the explicit-false rollback case; fleet agent with no setting runs a script with no session; explicit false rolls back), integration (`GET /jobs` reports `script` for llm-decision-grading and `session-rollback` for health-check on a fleet config; the switch still works), e2e job-cost lifecycle (the same split plus the rollback switch, on the production init path).

Net effect on a fleet agent with default settings: only `llm-decision-grading` (hourly, previously a Haiku session) runs as a script. health-check and the other converted jobs stay on their sessions through the shipped `disabledSlugs`; `script-job-supervisor` stays inactive through `dailySupervision`. Echo (developmentAgent, own saved `disabledSlugs`, no `enabled` key) behaves exactly as before.

## Decision-point inventory

- `JobScheduler.scriptRunnerConfiguredFor` — modify — the default when `jobs.scriptRunners.enabled` is absent changes from "developmentAgent" to "on".
- `JobScheduler.scriptRunnersActiveFor`, census admission, `disabledSlugs`, audit gates — pass-through, unchanged.
- Script canary timer (`AgentServer`, gated on any active runner) — pass-through; it now also runs on fleet agents where llm-decision-grading is active.

---

## 1. Over-block

No block/allow surface added. The change widens where an existing runner may run; it blocks nothing new.

---

## 2. Under-block

A fleet agent whose config is unreadable now resolves runners on (was off). The fallback `disabledSlugs` is the shipped first-wave list, so even then only llm-decision-grading runs as a script. That script makes no model call and calls the same local endpoint the session did.

A fleet agent whose supervision census cannot read its run history (for example a malformed history row) now records a `script-supervision-census-unavailable` skip for llm-decision-grading and retries, where before it ran the job as a session. This is the census's existing fail-closed design, already live on development agents: the skip is in the skip ledger and the job event stream, nothing runs unsupervised, and the cost is a missed hourly grading pass, not a wrong one. Accepted as is (raised by the non-author review).

---

## 3. Level-of-abstraction fit

Right layer. The flag default lives in ConfigDefaults and the one live reader; per-job choice stays in `disabledSlugs` and the code-owned audit gates, which this change leaves alone.

---

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

It changes a default, not a gate. The census (fail-closed authority over script admission) is untouched.

---

## 4b. Judgment-point check

No new heuristic at a competing-signals decision point.

---

## 5. Interactions

- Supervision census: fleet agents with an active runner now open the supervision journal and run the census. Echo's 7-8 December incident (the run history passed the census page limit, so runners fell back to sessions and the daily canary had nothing to test) was repaired in #4426, which reads the history in bounded batches. A fleet agent has a far smaller history.
- Daily must-fail canary: now runs on fleet agents with an active runner. Its side effects are confined to a temp directory by design (spec §5.6.4); a failing canary raises one attention item per machine.
- Canary scope: once any runner is active, the daily pass canaries every installed script job, including ones still excluded by `disabledSlugs` (health-check on the fleet). That is today's behaviour on Echo, which canaries its excluded jobs daily. A fleet agent whose shipped script file went missing would therefore get one canary attention item even though that job still runs as a session. Accepted: a missing shipped script is an install defect worth surfacing (raised by the round-3 review).
- Triage: stays code-dark (`resultTriage: false`), so no triage session can start.

---

## 6. External surfaces

Fleet agents: one hourly Haiku session (llm-decision-grading) is replaced by a script with no model call. `GET /jobs` shows `runner: script` for that job. No new route, message or notice. A failing canary would raise an attention item, as it already does on Echo. The awareness section in an existing agent's CLAUDE.md is added only when missing, so agents that already have it keep the old sentence that fleet jobs all run as sessions until their reference files are rewritten; new agents and the template get the new text. No behaviour depends on that sentence.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Unchanged from the dev-agent rung: script runs are `unified` and take the same claim/lease as session jobs; llm-decision-grading is `perMachineIndependent` and reads only its own machine's data; the canary is machine-local by design (it proves this machine's script and scheduler code). A read-only standby runs no script (the `readOnly` check is unchanged).

**Status surfaces:** `GET /jobs` `runner` field — unchanged code, reports the new value on the fleet.

---

## 8. Rollback cost

Low, with one point to know. `jobs.scriptRunners.enabled: false` (read live at the next trigger) restores sessions on any agent. A code-only revert of this PR is NOT enough on agents that already updated: the config migration (add-missing defaults) will have saved `enabled: true` in their config, and the old scheduler reads a saved true as an explicit opt-in. So a fleet-wide back-out ships `enabled: false` as the default plus an idempotent migration that flips a saved `true` that the operator did not set (the saved value equals the shipped one). No data migration and no state repair beyond that (raised by the non-author review).

---

## Second-pass review

**Reviewer:** Codex (GPT family) read-only reviewer runs started by the author with no author context beyond the brief; three rounds, final round on tree 847864d024b8cbeebb78532cb4994ec5cbbee1c0 (2026-12-09 11:55 PST).

- Round 1 (tree ea847396): three findings. Two stale unit cases: fixed. Census-unavailable skip on the fleet and code-only revert: recorded in sections 2 and 8.
- Round 2 (tree 2747f36a): one more stale unit row: fixed.
- Round 3 (tree 847864d0): no test in tests/ still assumes the old fleet gate; the template literal is valid. One concern: the canary covers excluded script jobs (section 5). Author disposition: accepted, matches Echo's live behaviour; no other harm named.
