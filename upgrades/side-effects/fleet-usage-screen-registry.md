# Side effects: fleet-usage-screen-registry (#3826 rebased, carrier)

This change carries #3826 (fleet token usage) merged unchanged onto main, plus one line: `dashboard/console/fleet-usage.js` is added to the sources of the costs screen in `docs/design/screens.json`. Main's design-screen registry was added after #3826 was written, and its test requires every shipped dashboard script to be registered; the security group run went red on exactly that. No product code changes beyond #3826 itself.

## What changes for users

Nothing beyond what #3826 already describes in its own side-effects file.

## 6b. Operator-surface quality

From #3826 (dashboard/console/costs.js and fleet-usage.js): (1) the section leads with its single primary action, Show fleet token usage, behind the standard PIN flow; (2) it shows the start date, a combined total and per-agent coverage in words, with no raw internals as primary content, and unresolved data is named in words; (3) it has no destructive action; (4) it reads in plain language at phone width. The action appears only when the route is configured on.

## 6c. Delight the user

Screenshots: no visible change beyond #3826's own fleet token usage section on the costs page, which its own review covers; the registry line changes no screen.

## Second-pass review

**Reviewer:** Throughput session (echo-increasing-throughput), not an author of #3826, one-round harm-only read of #3826 on main 91668175: VERDICT: CONCUR (6b2ff85d, c77e727d); the fleet route is opt-in, requires an operator session, uses configured HTTPS sources, refuses redirects and bounds time and body.
**Reviewer (registry line):** independent reviewer subagent (fresh context; read costs.js, fleet-usage.js and the registry): fleet-usage.js is rendered by the costs screen, the line sits in that screen's sources in sorted order, the JSON is valid, no harm: VERDICT: CONCUR.

## Class-Closure Declaration

No new class: the registry line adds no code; #3826 carries its own declarations.
