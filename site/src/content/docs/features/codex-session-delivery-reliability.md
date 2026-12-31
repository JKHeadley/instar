---
title: Codex Session Delivery Reliability
description: Durable proof that a Codex message was accepted and answered, with fail-closed restart and transfer safety.
---

Sending paste and Enter keystrokes to a terminal proves only that Instar tried
to dispatch a message. It does not prove Codex accepted it. When its observer
is active, Codex session delivery reliability records each inbound delivery
durably and distinguishes dispatch, composer clearing, matching-turn
consumption, and response.

If a rollout event or composer view is clipped, malformed, resized, or
ambiguous, the result is `unknown`. Instar does not turn absence into success
and does not blindly replay uncertain work.

A separate recovery path handles a Codex session wedged at its prompt: `SessionRecoveryChannel` durably passes a restart request from the server to the lifeline, and `SessionRecoveryConsumer` checks its cooldown and attempt identity before acting. A pending message remains queued for replay across that restart. This path is off by default (`monitoring.codexWedgeRecovery.enabled`), starts in dry-run mode, and performs a real restart only when `codexSessionLifecycle.stageCRecoveryEnabled` is also on.

`PresenceProxy` can send a standby heartbeat when a user's message remains unanswered past its threshold. `HelperWatchdog` separately signals a stalled or failed helper; its consumer decides whether to retry or tell the user. These signals are visible progress checks, not proof that Codex consumed an inbound message.

Inspect the privacy-safe status with:

```bash
curl -H "Authorization: Bearer $AUTH" http://localhost:4040/sessions/inbound-delivery-status
```

The response contains state counts, observer backlog and lag, startup
activation status, breaker state, and uncertain-effect counts. It never
contains message bodies. When the observer is not active it answers with
`enabled: false`.

## Component map

- `CodexComposerAdapter` reconstructs the complete visible input region.
- `CodexDeliveryObserver` correlates bounded rollout events and composer state.
- `InboundDeliveryStore` owns the FULL-durable delivery and transfer ledger.
- `CodexLifecycleProductionComposition` wires transfer and dark recovery seams
  into the production server.
- `PhysicalEffectLock` and `TrackedPhysicalEffectDispatcher` serialize and
  journal terminal or filesystem mutations across crashes.
- `RecoveryActuationAuthority` is the delivery-scoped, once-only authority for
  future automatic recovery. It remains dark in this release.
- `StageBActivationGate` and `StageBStartupReadiness` require exact signed
  release evidence and prove local durability and lock conformance at restart.
- `FrameworkProcessProvenance` proves a process is the pinned Codex host before
  watchdog policy may treat it as framework infrastructure.

## Rollout safety

The observer activates only when exact release evidence passes the signed Echo
canary gate. Explicit disable always wins. Autonomous refresh or replay remains
separately dark, even when observation is active.
