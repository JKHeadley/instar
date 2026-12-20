# Side-Effects Review — Group: Session Capacity Observations

**Version / slug:** `group-resource-admission-shadow-pilot`

**Change class:** capability — ladder: not applicable: this development-only report requires explicit opt-in and leaves session limits and admission decisions unchanged

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Development-only comparison of session limits and cached memory pressure | resource-admission-shadow-pilot.md | Unit tests cover both launch paths and sampling. Integration and lifecycle tests cover the authenticated status report. |

## Decision points

The existing session limits govern every launch. The pilot runs only on a development agent with the explicit environment setting. It reports an unknown result when evidence is insufficient.

## Self-action

The observer reads cached measurements and records outcomes in memory. It cannot schedule a launch, retry a request or stop a session.

## Signal vs authority

A reported fit grants no capacity. A recorded runner start does not establish readiness. Failure to record an observation leaves the existing decision in force.

## Multi-machine posture

Each report describes the local host. No remote worker receives a command or a reservation.

## Rollback cost

Remove the development opt-in and restart the development server at a normal maintenance boundary. No data migration is required.

## Second-pass review

**Reviewer:** Ladder Operations verified that the earlier conflict resolution preserved both sets of imports. The revised documents and fallback annotations require a separate check before issuance. The earlier screen applies only to the earlier candidate.
