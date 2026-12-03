# Side-Effects Review — Emergency stop intent and reply recovery

**Version / slug:** emergency-stop-model-intent
**Date:** 2026-12-02
**Author:** Echo
**Second-pass reviewer:** Chief of Staff’s independent reviewer. The review is recorded against the staged tree.

Change class: correction — corrects: Telegram misclassified conversational stop wording and lost the stop message — surface: emergency-stop admission and acknowledgment

## Summary of the change

This changes the existing Telegram emergency-stop decision and uses a local SQLite record to reserve each confirmed stop before it can execute. The work also changes the spelling and custody tests for the sentinel, the local poller and the lifeline forwarding route.

## Decision-point inventory

- MessageSentinel keeps the canonical exact-command path. Jev and then Luna judge other stop wording.
- The Telegram adapter and lifeline ingress share a record keyed by the original message.
- The session identity is captured before classification. Both paths recheck it before touching the session or its queued work.
- The acknowledgment uses the persisted result and original text. A missing result is reported as uncertain.

## 1. Over-block

An exact official command is still a stop. Conversational wording can be misread by a model, so the judgment requires a clear emergency verdict and runs only for an authorized sender.

## 2. Under-block

Both providers can be unavailable, in which case non-exact wording is delivered normally. If the process exits after the reservation but before recording an outcome, a later delivery reports uncertainty and does not attempt another stop.

## 3. Level-of-abstraction fit

Identity and provenance checks remain at ingress. The existing sentinel owns classification. The SQLite store records whether an authorized stop has already been attempted, independently of receipt delivery.

## 4. Signal vs authority

The exact official commands are the existing deterministic exception. Outside that list, the model is the authority for stop intent. The record gates replay of the resulting effect, not interpretation of conversational text.

## 5. Interactions

Both Telegram entrances use the same key. Only the first local reservation can call the stop handler. Exact commands also use an exclusive on-disk claim so a SQLite open failure does not disable the command. A receipt retry can read the record after a restart. If transport accepts a receipt immediately before a crash, Telegram may show a second copy of that receipt on redelivery.

A stop-history connection may remain open while Telegram accepts a receipt. The SQLite registry closes it on process exit. Normal request cleanup unregisters the connection. The registry uses weak references for retired registrations so per-message opens do not accumulate retained IDs. A shutdown callback that unregisters or closes another connection still leaves it closed once.

## 6. External surfaces

Telegram shows the original text and the stop outcome together. A forwarded message, bot or unverified Telegram sender has no stop authority. A signed team sender can stop only their own authorized conversation.

## 7. Multi-machine posture

The SQLite record and exact-command claims live in the serving agent's state directory. Both local polling and lifeline forwarding use that directory. The original Telegram send time prevents a delayed stop from acting after two minutes. A handoff inside that window needs replicated custody for an unconditional once-only guarantee. The pull request tracks that work and the date. The older lifeline cannot supply the required provenance, so the coordinated upgrade must restart both processes.

## 8. Rollback cost

The record is additive and can be left on disk if the release is rolled back. The previous implementation cannot consult it, so rollback during an in-flight stop needs custody to be settled before forwarding resumes.

## Class-Closure Declaration

The `unbounded-self-action` class is not applicable. A verified inbound user request authorizes one synchronous stop of its captured session. Retries consult the saved outcome and never call the stop handler. Receipt delivery does not run a self-triggered loop.
