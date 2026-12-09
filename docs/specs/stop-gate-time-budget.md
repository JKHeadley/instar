---
title: "The stop check runs on one time budget and records every fail-open"
date: 2026-12-09
author: echo (Small Failures, Big Delays; CMT-2817)
review-convergence: abbreviated-internal-2026-12-09 (one independent harm-only reviewer on the staged change, under the operator's one-review-round rule)
approved: true
approved-by: "echo (agent approval under Rule 82: no CODEOWNERS path), on Project Momentum's handoff 42681733 separating the change from #4337 for an ordinary car"
approved-via: "Project Momentum isolated the patch on current main and asked Small Failures to carry it; Increasing Throughput gave the harm-only CONCUR (495e215f)."
eli16-overview: stop-gate-time-budget.eli16.md
parent-principle: No Unbounded Loops — Every Repeating Behavior Carries Its Own Brakes
---

# The stop check runs on one time budget and records every fail-open

## Problem

The stop check (UnjustifiedStopGate) decides whether a session stopped too early. On the
M5 its circuit breaker stayed open for six days from 29 Nov 2026. The only real verdict in
that time took 1948 ms against a fixed 2000 ms client limit. More than 291 checks were
2000 ms timeouts. The half-open probe ran under the same 2000 ms limit, so it could never
succeed and close the breaker. Breaker and probe outcomes wrote no log row, so the probes
left no trace and nobody was told.

The limit lived in several places as separate fixed numbers: the 2000 ms client abort,
the 1400 ms model share, the 2500 ms Stop hook wait, and the generic 5000 ms Codex
registration. The parts disagreed, and a slow but working check could never finish.

## Design

1. **One budget.** `monitoring.unjustifiedStopGate.timeBudgetMs`, default 8000 ms,
   clamped to 1000-20000 ms; an invalid value uses the default.
   `deriveStopGateTimeBudget` (new `src/core/stopGateTimeBudget.ts`) derives every wait
   from it: the client abort is the budget, the model share is the budget minus 400 ms,
   and the Stop hook wait is the budget plus 500 ms. The half-open probe gets the full
   budget. The Stop hook reads its wait from `GET /internal/stop-gate/hot-path`
   (`timeBudget`), capped at 20500 ms and falling back to 8500 ms, instead of keeping a
   constant. PostUpdateMigrator regenerates the hook with these bounded constants on
   update. New Codex registrations get a 25000 ms timeout; existing ones keep 5000 ms,
   and a kill at 5 s is treated by Codex as proceed, which is today's outcome.
2. **Every fail-open writes a row.** StopGateDb gains nullable `fail_open` and
   `breaker_json` columns on `events` through the existing idempotent migration path.
   Timeout, model unavailable, malformed verdict, breaker open, probe already leased,
   a probe that reopened the breaker, and route error each write a row. While the
   breaker is open, short-circuits write at most one row per cooldown window with a
   count, so rows are bounded by time, not by stop volume. `decision` stays null on
   fail-open rows.
3. **Long-open alarm.** When one breaker episode is older than one hour, one
   `unjustifiedStopGate.breakerOpen` degradation names the route, the open time and the
   last failure kind. It is deduplicated per episode and is a signal only.

Fail-open is unchanged: when the wait ends without a verdict, the stop is allowed. No
verdict rule, prompt or model changes.

## Harms checked (one round, one non-author)

- **Machine down with no way back:** the update step only regenerates the hook with
  bounded numbers, and the new columns are additive and nullable; old code ignores
  them. Revert restores the old numbers.
- **Data lost, credentials, wrong message to a person, money:** none touched. The alarm
  is one degradation signal per episode, not a message to a person.
- **Sessions blocked:** every new path ends in the same fail-open allow. The end of a
  turn can wait up to about 8.5 s instead of 2.5 s, and only on the failures that open
  the breaker plus one probe per cooldown.

## Rollback

Revert the change. The hook regenerates on the next update; the two columns stay and
are ignored. No data migration to undo.

## Evidence

Mini screen msgate GREEN on tree 981d10c4 (Studio Turns e56bc70b): the unit, integration
and e2e stop-gate tests plus the readers of UnjustifiedStopGate, StopGateDb and
installCodexHooks. The tests cover a 3 s verdict closing the breaker under the default
budget, one row per failure kind, bounded rows while open, the one-hour alarm firing once,
and the production construction path using the configured budget.
