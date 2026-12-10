# Side-Effects Review — One Decision Card: server routes that self-approve or are dead lose their asks, and the attention-topic restart needs an allowed sender (batch 3)

## Summary of the change
The fifth One Decision Card car, commit 3f8b1218 (tree 749ad514), stacked on car 4 at 3e582162. It carries patch-batch3-remove-asks.patch. Rows D-031, D-102, D-103 and D-153, plus the carried attention-topic restart check. D-085 is dropped because removing that ask would open a harm, and D-112 is a dated follow-up (see patch-batch3-NOTES.md).

### Car 4 check: nothing here starts a session, a restart or a repair by itself
Car 4 removed the lifeline's automatic repair session because an unattended session that can edit code and restart the server is a named harm. Batch 3 was checked against that:
- No file in this diff touches src/lifeline/TelegramLifeline.ts, src/lifeline/ServerSupervisor.ts or src/monitoring/CoherenceMonitor.ts. At 3f8b1218, `startDoctor()` is still called only from `handleDoctorCommand`, the handler for a person's `/lifeline doctor`.
- The one restart path in this diff is the existing "restart" command in the Agent Attention topic. It runs only when a person types it, and this car narrows it with a sender check. Nothing new writes a restart request.
- The only code this car uses from car 4 is `lifelineSenderAllowed` (src/lifeline/TelegramLifeline.ts:208 at 3f8b1218), which car 4 kept. Nothing depends on the removed automatic start or its once-per-outage latch.
- The gate change only turns some answers from "proceed with a note" into a refusal. The deleted routes and the comment change start nothing.

1. **The external operation gate no longer answers "show-plan" (D-031).** `GateAction` in src/core/ExternalOperationGate.ts drops 'show-plan'. An "approve" behavior, a model escalation and the bulk rule now give `block` with `needsPerson: true` and a plain reason. A configured block stays a block without that mark. The model may still answer 'show-plan' internally (type `LlmSuggestion`), which means "escalate to approve", so a model failure still fails closed. `buildPlan` and the `plan` field are deleted.
2. **The hook branch that said "APPROVAL REQUIRED ... DO NOT PROCEED" and then approved the call is deleted** from the hook template in src/core/PostUpdateMigrator.ts and from the installed .instar/hooks/instar/external-operation-gate.js. The template's instruction text and the capability text in src/server/CapabilityIndex.ts no longer list show-plan.
3. **The one internal caller keeps its behavior.** src/commands/antigravityWiring.ts went ahead on 'show-plan' and now goes ahead on `needsPerson`. It runs only after the owner's recorded consent (review-batch3.md, section b).
4. **The attention-topic "restart" checks the sender.** `handleFixCommand` in src/commands/server.ts gains an optional `fromUserId`, passed from the Telegram routing. "restart" runs only when `lifelineSenderAllowed('/lifeline restart', fromUserId, authorized)` passes, with the Telegram allowlist from the agent's messaging config. A refused sender gets "Only the owner can restart the server." and no restart request is written. An empty or missing allowlist keeps today's behavior.
5. **The early clear of the lease hand-back latch is deleted (D-102).** DELETE /pool/lease-handback/latch, its PIN step and the `latchClear` member in the route context, server types and wiring are removed. `clearHandbackLatch` stays in src/core/handbackLatch.ts. The agent text says the latch expires on its own.
6. **The reserved test-name override is deleted (D-103).** POST /users/allow-test-identity and its PIN step, its INTERNAL_PREFIXES entry, its write-surface inventory line and its end-to-end test file (tests/e2e/silent-loss-allow-identity-route.test.ts, really deleted: absent from tree 749ad514) are removed. The marker signing and checking code stays.
7. **The pin-quarantine re-admit comment (D-153)** now calls it housekeeping. No code change.

## Decision-point inventory
- `ExternalOperationGate.evaluate`: the "approve" mapping and the bulk rule now give `block` with `needsPerson` instead of 'show-plan'. The batch checkpoint is still attached when the block is only for the person (`action !== 'block' || needsPerson`).
- The generated and installed gate hook: the 'show-plan' branch is removed. An old server's 'show-plan' now meets the existing "unknown action" refusal.
- `wireAgyQuotaGate`'s gate check: goes ahead on `proceed` or `needsPerson`.
- `handleFixCommand` "restart": one added gate, `lifelineSenderAllowed`.
- Two routes removed: DELETE /pool/lease-handback/latch and POST /users/allow-test-identity.
No other decision point is added or changed.

## 1. Over-block
- Item 1: an outside action that needs the person's approval on the legacy gate path (Instar's own system service, kinds with an unchanged legacy grant, or a machine without the trust path) is now refused instead of let through with a note. With the model down, medium-risk calls on that path are also refused. That is slower work, not one of the five harms. Kinds the person has set still go through the existing approval card.
- Item 4: a sender outside a set allowlist can no longer restart the server from the attention topic. A sender not on the list cannot message the bot at all, an empty list allows everyone, and the lifeline's own restart stays as a second way back, so the owner is not cut off. None of the five harms.
- Item 5: a person can no longer end the latch early. The lease already sits where the person put it and the latch expires on its own (default 24 hours). No machine goes down.
- Item 6: a real user whose id collides with a test fixture must take another id. The fixture-quarantine migration still backs up users.json before it rewrites it, so no data is lost.

## 2. Under-block
- "fix shadow" (deletes project files) and "clean processes" in the attention topic still have no sender check. Carried from the NOTES, dated follow-up (15 Dec).
- tests/unit/remove-asks-batch3.test.ts covers only refusals. The owner-allowed and empty-allowlist passes are covered for the rule in batch 2's test but not at the handleFixCommand wiring. Dated follow-up (15 Dec).
- The release note's Evidence paragraph said "no decision carries a plan", wider than the tests. The corrected copy (car5/release-note.md) narrows it and adds the model-failure test.
- Wording follow-ups (15 Dec): PostUpdateMigrator.ts still says "If an operation requires a plan, show the plan to the user", the comment in src/users/UserManager.ts still mentions a PIN-minted marker, and a comment in tests/e2e/self-unblock-lifecycle.test.ts still lists show-plan.

## 3. Level-of-abstraction fit
Each change sits where the behavior already lives: the gate's decision mapping, the hook that reads it, the single fix-command handler, and the routes themselves. The sender check reuses car 4's exported rule rather than adding a second one. No new module, route, store or setting. `needsPerson` is one optional field on the existing decision.

## 4. Signal vs authority compliance
The change only removes authority. The gate can no longer let a call through while claiming approval is needed, strangers lose the attention-topic restart, and two PIN routes are gone. No automatic session, restart, repair, config write or credential write is added.

## 5. Interactions
- Car 4: only `lifelineSenderAllowed` is used, with its string comparison of ids. No car 4 file is edited.
- Mixed versions fail closed both ways: an old hook treats 'block' as a refusal, and a new hook refuses an old server's 'show-plan' as an unknown answer.
- `/operations/evaluate` returns the decision unchanged, so its callers see `block` with `needsPerson`.
- Removing `latchClear` leaves POST /pool/lease-handback/latch, the status route and the reconciler as they were.
- tests/fixtures/write-surface-inventory.json loses the two removed routes, so the write-domain ratchet stays in step.

## 6. External surfaces
Agent-facing: the gate's answers (no 'show-plan', a new optional `needsPerson`), the hook's output, the agent instruction text and capability text. Telegram: one new refusal line for "restart" in the attention topic. HTTP: two routes removed. One release note under upgrades/next/. No config key or stored state changes.

## 7. Rollback cost
Revert the one commit. Nothing is written to disk by this change, so a revert loses no data. The installed hook copy in the agent home comes back with the revert, and other agents get the template again on the next update. After a revert the gate answers 'show-plan' again and the two routes return.

## Class-Closure Declaration
- **Class:** unbounded-self-action
- **Closure:** n/a — this car adds no self-triggered action. The external operation gate now refuses an action that needs the person instead of answering with a plan; the attention-topic "restart" needs an allowlisted sender; the lease hand-back latch early-clear route and the test-identity override routes are removed. The latch still expires on its own at its configured time (default 24 hours). Every touched path loses a trigger or a surface; none gains a trigger, retry or loop.

## Second-pass review
**Reviewer:** Scaling the Test Line (CONCUR at afe37204 on base 692a5484, 9 Dec 00:06, message 067321a1). A harm-only read found no named real harm: the hand-back latch still expires at its configured time (default 24 hours), only the early-clear route goes, and the other changes reduce who can trigger a restart and remove self-approval surfaces. Only this section and the Class-Closure Declaration changed after the review.
