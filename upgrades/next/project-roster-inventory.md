# A read-only view comparing the project list with the Chief of Staff's list

<!-- bump: patch -->

## What Changed

The new route `GET /projects/roster-inventory` is read-only and master-key only. It joins the project registry with the Chief of Staff's supervised conversations by exact Telegram topic. Each row is labelled on both lists, on one only, in conflict, malformed, not comparable, or could not be checked. It answers from the machine lease holder, and it never treats a failed read as an empty list. The project registry gains a `readStatus()` report of a failed or partial load. The Chief of Staff loop gains a complete read of its bindings that returns null rather than empty when it cannot read them.

## What to Tell Your User

Nothing changes for you. This gives the agent a precise picture of where the two project lists disagree, as the first step toward one project list.

## Summary of New Capabilities

- `GET /projects/roster-inventory`: a read-only comparison of the project registry and the Chief of Staff roster, with explicit "could not be checked" rows.

## Evidence

`tests/unit/project-roster-inventory.test.ts` covers every class, the precedence, and unavailable sources. `tests/integration/project-roster-inventory-route.test.ts` covers the production route table with real auth and a real registry: the join, a failed roster, the Chief of Staff off, a corrupt registry, a healthy empty inventory, and bearer refusal.
