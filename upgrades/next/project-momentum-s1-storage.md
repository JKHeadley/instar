# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Project Momentum, step 1, first slice (docs/specs/project-momentum-registry-additions.md §1, §3, §7). This adds the storage and read side only, and it is off by default.

- A new replicated journal kind, `project-momentum-record`. It is registered in every per-kind journal table with never-delete retention (8 MiB, `rotateKeep: 0`). Its sync switch is `multiMachine.stateSync.projectMomentum`, and its reconciler and backup entries are in place.
- Validated record types for milestone nodes and waits. Writer roles are fixed per type. `done` and `checkAccepted` can never be written by a session. Evidence must come from the closed list of typed evidence. A write over a cap is refused and the limit is named; nothing is truncated.
- A deterministic fold. It derives `done` only from a judge record for the node's current acceptance hash, and clears `checkAccepted` whenever the result, check or done item changes. It marks dependency cycles as not runnable without dropping an edge. Every replica produces the same result.
- A complete union reader (own journal plus peer streams). It reports when it is incomplete rather than showing an empty project.
- `GET /work/projects/:key/momentum`. It answers 503 `project-momentum-off` while `projectMomentum.enabled` is off. Only the owner or the bearer token gets the view.
- `migrateConfig` adds the owner-tunable starting values under `projectMomentum` (budget, wait-check, command-check and outage values). It never writes `enabled`.

Nothing in this slice wakes, judges, throttles or writes anything for a project. Those parts are later slices.

## What to Tell Your User

Nothing changes yet. This lays down storage for the coming Project Momentum feature, which keeps every project moving and records why a project is waiting. It stays switched off until the remaining parts are built and tested.

## Summary of New Capabilities

- `GET /work/projects/:key/momentum` (off by default): the folded milestone tree and wait records for one project.

## Evidence

- tests/unit/ProjectMomentumRecords.test.ts covers validation, writer roles, the acceptance hash, envelope refusals and the feature switch.
- tests/unit/ProjectMomentumFold.test.ts covers derived `done`, the self-judged done staying provisional, `checkAccepted` clearing, cycles, dependencies, and the same result in any order.
- tests/unit/project-momentum-wiring.test.ts covers the journal tables, the server.ts registration, store gating, routes, the migration, backup and the union reader.
- tests/integration/project-momentum-routes.test.ts covers the route over HTTP: off, invalid key, unknown caller, bearer view, and an incomplete read.
- tests/unit/CoherenceJournal.test.ts has its advert key list updated.
