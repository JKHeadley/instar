---
title: Create a Telegram conversation with its project binding
status: draft
parent-principle: Close the Loop
---

A new project conversation should appear under Projects as soon as its registry binding is read by the owner’s chat list. Creating the conversation and registering its topic currently require two calls. The Project Momentum topic exposed the gap when the first call succeeded and the second was missed.

Add optional `projectId` and `projectVersion` to the existing Telegram topic creation route. Both must be supplied together. The project must be active, the initiating machine must hold the shared write lease, and the version must be current. A project that already has a topic returns an idempotent result only for the exact existing topic. An issue or an ordinary conversation retains its existing path.

After Telegram supplies a new topic ID, check that it is not already in the registry and check the lease again. Use the registry’s existing compare-and-swap update to link the new ID. Return success and send the first message only after the registry write succeeds. A competing registry write returns a 409 version conflict with the exact topic ID and current version; a lost lease or uncertain bind returns the exact topic ID and a typed pending result. Never adopt a same-name conversation based on name matching. A caller can reconcile an independently verified existing topic through the versioned registry route. No path creates or changes a Chief of Staff tracking binding.

Verify the authorized HTTP route with the real registry store, refusal before remote effects, replay, competing registry updates and legacy callers. Verify the production listener separately with a disposable Telegram adapter and read the registry through its normal endpoint. A real Telegram topic is not needed to exercise the failure cases.

Success also requires reading the binding back from the durable store, because a lost TaskFlow revision race is logged rather than raised; a missing read-back returns `project-topic-binding-not-saved` with the exact topic ID. A fresh topic ID already held by any other registry record (project or task) is refused. `messageSent` is true only when Telegram posted the first message; a quiet selectivity receipt reports `firstMessageHeld`. The route gets the outbound-messaging request budget, and a creation that still finishes after the request deadline records its exact topic ID through the degradation reporter, since the caller only saw a 408. A JSON-store update whose file write fails no longer stays visible in memory.

The lease checks before creation and before the bind narrow, but do not fence, a cross-machine write: an asynchronous write can still commit after the lease moves, and the same is true of every existing registry write, including `PATCH /initiatives/:id`. Fencing registry writes by lease epoch is tracked as its own change. <!-- tracked: CMT-2393 -->

> **CMT-2393** — "Fix it in the registry write layer (InitiativeTracker/TaskFlow): carry the lease epoch into each project-registry write and refuse a stale epoch, covering PATCH /initiatives/:id and the new project-topic route. Draft the spec and PR from Jobs, Projects and One Source of Truth."

