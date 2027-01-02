- **Harm:** Two safeguards for an agent on paired computers stayed off unless somebody switched them on, although the receiving side was ready. A message sent by name to another computer did not ask for signed proof of the exact receiving session. And paired computers of one agent did not share the status of their reviews.
- **Smallest change:** Turn both settings on by default for new agents and on update: named cross-machine sends require signed recipient session proof unless explicitly set to false, and paired computers of the same agent share advisory review records unless set to off or explicit preview. Update existing configs whose review setting held only the former one-key preview default, and keep saved off and explicit preview choices intact.
- **Left out on purpose:** The comparison of settings between paired computers still reads this one switch by its older rule, so it can name a difference where there is none. That has its own small change. Creating reviews and checking completion claims keep their own separate switches. Earlier messages held for missing proof have unknown outcomes. Paired computers still running an older version without the session-generation check cannot receive named cross-machine messages from an updated sender until they update, unless the sender sets multiMachine.messageSessionGeneration.enabled to false. The HTTP lifecycle check for review sharing uses a synthetic remote reader and exercises the read path only. The feature overview calls review sharing on also when the whole block of sharing settings is missing, while sharing starts only once an update has added it. The server case that sends between two computers hands the setting over itself; the missing setting is covered by a case of the overview only.

# Side-Effects Review — Group: cross-machine messages check the receiving session and paired computers share review status by default

**Version / slug:** `group-default-on-session-proof-and-paired-review-sharing`

**Change class:** correction — corrects: observed: named cross-machine sends and paired review sharing remained dark by default after their receiving paths were ready — surface: ConfigDefaults, server startup, PostUpdateMigrator and state-sync store resolution

## Summary of the change

Switch multiMachine.messageSessionGeneration.enabled to default on in server startup, fresh-agent defaults and migration defaults, and switch multiMachine.stateSync.classReview to default live sharing while removing its dev-only gate. Upgrade only the former one-key { dryRun: true } review setting on update, honor explicit preview by keeping it from copying, and update awareness pages, capability text, feature ladders and the review spec.

## Composition

The single member is upgrades/side-effects/default-on-session-proof-and-paired-review-sharing.md, with its plain record upgrades/side-effects/default-on-session-proof-and-paired-review-sharing.eli16.md and its release fragment upgrades/next/default-on-session-proof-and-paired-review-sharing.md.

## Decision-point inventory

On server startup, a missing multiMachine.messageSessionGeneration.enabled defaults to true and is read live so flipping it to false restores legacy sends without restart. In resolveStateSyncStores, classReview resolves to enabled only when enabled is not false and dryRun is not true, so explicit preview stops copying where the old sender ignored preview. In PostUpdateMigrator, only an exact one-key { dryRun: true } block (and not excluded by _instar_noMigrate) is cleared so applyDefaults writes { enabled: true, dryRun: false }; any explicit enabled value or extra key is preserved.

## 1. Over-block

Named cross-machine sends to an un-updated peer or a peer that cannot answer within five seconds fail visibly at once rather than relaying unbound. A saved { enabled: true, dryRun: true } review config now stops copying records instead of ignoring preview.

## 2. Under-block

Explicitly setting multiMachine.messageSessionGeneration.enabled to false restores legacy unbound sends. For review sharing, if multiMachine.stateSync or its classReview key is absent from config before migration runs, resolveStateSyncStores leaves classReview unset rather than synthesizing an enabled entry.

## 3. Level-of-abstraction fit

Simplest sound route: Changing the defaults in ConfigDefaults, server startup, devAgentGate and PostUpdateMigrator uses the existing configuration, migration, and store-resolution chokepoints without adding a second toggle or wrapper.

## Framework generality

Both behaviors run inside the Instar server and apply the same way regardless of which agent framework runs inside a session.

## 4. Signal and authority

No new permission or decision authority is added. Session proof binds a message to an observed session generation and cannot grant trust or change leadership. Shared review copies are advisory context only and never approve a change or authorize work; local writers keep all decision authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new model decision is introduced. Both switches are deterministic configuration and migration checks.

## 5. Interactions

Both settings compose with existing _instar_noMigrate exclusions and live configuration reads. Review sharing stays independent of monitoring.correctionClassReview and monitoring.completionClaimVerification, which keep their own switches.

## 6. External surfaces

No new page, card, button, route, or user-facing message is added. The change updates default configuration values, server startup default, migration behavior, feature-ladder shipped status, capability index wording, and internal agent awareness notes.

## 6b. Operator-surface quality

No dashboard page, card, or form changes. The change updates default configuration values, server startup default, migration behavior, internal awareness text, and spec documentation.

1. **Leads with its primary action:** none added; no screen changes.
2. **Raw internals as primary content:** none shown to a person.
3. **Destructive actions de-emphasized:** none added; no button is drawn.
4. **Plain language at phone width:** no new text appears on a screen.

**Agent proposes, operator approves:** unchanged. Shared review copies are advisory only and cannot approve a change.

## 6c. Delight the user

No visible screen changes; paired computers get safer message targeting and shared review visibility without manual configuration.

- Screenshots: no visible change — this change turns on two background multi-machine defaults and updates internal awareness and spec text; no page, card, or button is drawn from it

## 7. Multi-machine posture

Both changes apply only between paired computers belonging to the same agent. Session proof is checked over signed machine communication against the intended peer. Review sharing replicates only scrubbed lifecycle fields to peers that advertise classReview support and stops copying whenever preview (dryRun: true) or disabled (enabled: false) is resolved.

## 8. Rollback cost

Revert the commit. The settings the update has written stay in the file, and an older version goes on using them. To switch them off, set multiMachine.messageSessionGeneration.enabled and multiMachine.stateSync.classReview.enabled to false.

## Conclusion

Both multi-machine safeguards are now enabled by default for new and updated agents while keeping explicit opt-outs and preview semantics clear. On the code before the change, seven planned checks fail on their assertions: fresh install and update do not turn on session-generation proof while keeping explicit off; a cross-machine send to a paired peer does not carry sessionGenerationRequired and sessionId; a send without session proof does not return a visible 502 failure that leaves no copy on the peer; the feature ladder does not mark recipient proof as shipped before a local setting is saved; fresh install and update do not enable review sharing while preserving saved off and preview choices; default store selection does not emit and serve a paired review as remote-advisory; and update migration does not upgrade only the former one-key dryRun preview idempotently.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new background loop, timer, or retry lane is added. Existing preflight budgets and state-sync bounds remain unchanged.

## Evidence pointers

tests/unit/message-generation-delivery.test.ts, tests/unit/MaturationLadder.test.ts, tests/unit/PostUpdateMigrator-stateSyncStoresDevGate.test.ts, tests/e2e/messages-send-cross-machine-alive.test.ts and tests/e2e/state-sync-union-alive.test.ts. On the code before the change, seven planned checks fail on their assertions: fresh install and update do not turn on session-generation proof while keeping explicit off; a cross-machine send to a paired peer does not carry sessionGenerationRequired and sessionId; a send without session proof does not return a visible 502 failure that leaves no copy on the peer; the feature ladder does not mark recipient proof as shipped before a local setting is saved; fresh install and update do not enable review sharing while preserving saved off and preview choices; default store selection does not emit and serve a paired review as remote-advisory; and update migration does not upgrade only the former one-key dryRun preview idempotently.

## Seen before

- **Searched:** the config defaults, PostUpdateMigrator, devAgentGate, devGatedFeatures, server startup wiring, feature ladders, capability index, awareness pages, and both spec pairs.
- **Found:** earlier work had already built and gated both the session-generation endpoint and the classReview state-sync store, and an earlier update migration had left existing configs with a one-key { dryRun: true } review block.
- **Difference:** this change flips both defaults to on, removes the dev-only gate on classReview, upgrades only the former one-key preview default, and ensures explicit preview does not copy records.

## Constitution check

One completed run, 113 standards, six possible points, answered here. The sentence about undoing the change was wrong and is repaired. Nothing in the program was changed.

- **Why five seconds for the proof?** That limit exists already and is not changed here. When it is reached nothing is sent, and the sender is told at once.
- **Is a preview that somebody saved by hand switched to sharing?** Yes, if it is exactly the old default of one entry. The two cannot be told apart. The release text says so and names both ways to choose otherwise. A preview that was switched on explicitly, and a saved "off", stay.
- **Does the overview call sharing on when the whole block is missing?** Yes, until the update has added it. The update does that in the same installation. Named as a limit in the text.
- **Are the real default and the way between two computers tested?** The updater and the defaults have their own cases, and the cases on the server's start path cover sending and the shared reading. No case starts two whole computers without a saved setting; the text says so.
- **Is there really nothing to repair after undoing it?** No, that was wrong. The update writes the new settings into the file, and an older program then goes on using them. The text now says how to switch each of them off.
- **May a named message to an older computer be refused?** Yes. Without the proof it could reach a session that only carries the same name. The sender is told at once, nothing is lost silently, and the check can be switched off until both computers are updated.

## Second-pass review

**Reviewer:** Constitutional Alignment, another session than the builder.

**Verdict:** PASS on the code on 1 January 2027 (message f253c5c9).

1. Proof of the receiving session is right as it is. The papers say that such a send fails at once, that five seconds are the whole budget, and that an older computer gets no named message until it is updated.
2. Review sharing needed one addition, which is in: an update turns a block that holds only the old preview default into the new one. Every other saved choice stays.
3. A third default was taken out of this change, because it puts separate conversations into new threads. It follows as a change of its own.
4. The later correction of one delete call in a test, and the corrected guide pages, leave the source lines unchanged.
5. The reviewer read the source and did not run the tests. The results stand in the evidence.
