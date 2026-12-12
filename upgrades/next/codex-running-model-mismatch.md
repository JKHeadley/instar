<!-- bump: patch -->

## What Changed

The session monitor compares the model in a live Codex rollout with the model recorded at launch and the model resolved for the topic profile. A mismatch is reported through the existing recoverable degradation channel.

Codex launches also hide Codex's offer to move a running session to a smaller model near an account's usage limit (the notice.hide_rate_limit_model_nudge setting, in both interactive and headless launches), so nothing typed into a session's pane can accept that switch.

## What to Tell Your User

Codex can switch models when an account nears its usage limit. Session status now shows the model Codex last recorded alongside the model chosen at launch. If the session switched and you want to return to its configured model, restart it using its topic profile.

Codex also no longer offers, in the middle of a session, to switch to a smaller model when an account runs low, so a working session cannot be lowered by accident.

## Summary of New Capabilities

GET /sessions includes a read-only runningModel field for running Codex sessions. An unknown observation appears as null.

## Evidence

Unit tests cover the bounded tail, malformed records, deduplication, a matching model, and unknown rollouts. The integration and lifecycle tests cover the status response and the monitor’s connection to the resolved topic profile. These tests were written and are awaiting a booked run.
