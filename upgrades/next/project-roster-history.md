# A daily record of where the two project lists disagree (off by default)

<!-- bump: patch -->

## What Changed

The read-only roster inventory can now keep a daily record. When `chiefOfStaff.rosterInventoryJournal` is switched on, the machine lease holder's Chief of Staff tick writes one run per UTC date to `.instar/state/project-roster-inventory.jsonl`, beside the registry it read. When that run could not read both lists, it may try once more the same day. A run contains every row's class, its key and its project set. `GET /projects/roster-inventory/history` (master key only) works out what appeared, persisted or stopped being seen, separately for each registry machine, and gives a reason only when a run shows one. A run that could not read both lists never ends a disagreement. Each run also carries an independent cross-check of the comparison, and `scripts/project-roster-compare.mjs` prints it. The switch is off by default, and nothing is written into the Chief of Staff's shared records.

## What to Tell Your User

Nothing changes for you. When it's switched on, the agent can see over days whether a gap between the two project lists is new, lasting or gone.

## Summary of New Capabilities

- `GET /projects/roster-inventory/history`: per-registry-machine transitions from the daily record (`?scope=local` or the default pool read).
- `chiefOfStaff.rosterInventoryJournal` (off by default): turns the daily record on.
- `scripts/project-roster-compare.mjs`: the cross-check verdict for each daily run.

## Evidence

- Unit tests:
  - `tests/unit/project-roster-history.test.ts` covers chunking, the manifest, winners and transitions, including the seeded three-day sequence.
  - `tests/unit/project-roster-journal.test.ts` covers the writer and the cross-check.
  - `tests/unit/ChiefOfStaffLoop.test.ts` covers the tick hook.
  - `tests/unit/chief-of-staff-loop-wiring.test.ts` covers the wiring.
- Integration: `tests/integration/project-roster-history-route.test.ts` covers the route.
- E2E: `tests/e2e/project-roster-inventory-alive.test.ts` checks that the history route is alive.
