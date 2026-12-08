# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

When a Telegram delivery diagnosis reaches its existing 30-second limit, Instar cancels the request. A request still in the model queue is removed before it starts, and a running request receives cancellation from the same deadline.

## What to Tell Your User

If Telegram has not confirmed a delivery, Instar still keeps the original delivery record and reports the uncertainty. An expired background diagnosis no longer keeps waiting for a model slot.

## Summary of New Capabilities

This is a correction to the existing Telegram delivery diagnosis. The original delivery and retry rules still apply.

## Evidence

The Mac Mini passed the focused queue, diagnostic and production-boot tests. The M5 native TypeScript check passed. The tests cover cancellation before a model call starts, cancellation during a call, and the unavailable diagnosis retained at the deadline.
