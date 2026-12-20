<!-- bump: patch -->

## What Changed

Queue pace is now on for every agent, not only development agents. It is a measure-only, hourly ledger that pairs arrivals with completions for each work queue the agent has (promises, self-improvement items, and on agents that run them, feedback sorting, feedback fixes and maturation fixes), and gives each queue a plain verdict through `GET /queue-pace` and the console Pace card.

A missing `queuePace.enabled` is now treated as on; nothing is written to your config. It is no longer on the development-only list. Setting `queuePace.enabled: false` turns it off again: the route answers 503 and the ledger writes nothing from the next tick. The parts that can act keep their own defaults, unchanged: the triage pace tuner stays off (`queuePace.tuner.enabled` defaults false, and dry-run when on), and attention items stay in dry-run (`queuePace.notices.dryRun` defaults true), so the fleet gains a measurement, not a new message or a new model call.

## What to Tell Your User

I now keep an hourly tally of whether my work piles are shrinking or growing, for example promises I've made and improvements I've queued for myself. If you ask "are you keeping up?", I can answer from real numbers instead of a guess. It sends you nothing on its own and costs nothing in subscription allowance.

## Summary of New Capabilities

Queue pace (`GET /queue-pace`, the console Pace card) is live on every agent by default. Rollback: `queuePace.enabled: false`.

## Evidence

On the development agent (Echo), 14 days to 2026-12-19 15:00 UTC: 1,350 hourly interval rows against a 1,000 bar; 99.1% of intervals measured cleanly (bar 90%); count drift 0.9% of intervals (ceiling 5%). Every drift row is from before the adapter fix (#4759). Replaying 337 recorded hours per queue through the fixed code gives no drift on the 66 active evolution hours and the 24 active feedback sorting hours (13 drifted as recorded). Count drift stays the rollback signal on the ladder. Tests: the unit ledger runs on a fleet config with no setting and stops at the next tick once switched off; the resolver is on for omitted or true and off only for an explicit false; the integration route answers 200 on a fleet config and 503 with the switch off; existing agents' CLAUDE.md has its old "dark on the fleet" sentence replaced once on update; the e2e test boots the production server as a fleet agent, gets 200 and a real `maturation.fix` row, and gets 503 with nothing written under the switch.
