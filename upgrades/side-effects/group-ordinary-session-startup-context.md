- **Harm:** ordinary agents can start without the local context they need to understand their setup.
- **Smallest change:** resolve an unset session context flag to enabled and share that decision between startup and the mobile route.
- **Left out on purpose:** inventory rendering, the data sources, and the mobile permission checks.

# Side-Effects Review — Group: give ordinary sessions their startup context

**Version / slug:** `group-ordinary-session-startup-context`

**Change class:** correction — corrects: observed: ordinary agents can ask again for setup details they already have — surface: session startup context

## Summary of the change

Enable the existing context by default and use the same flag resolution for startup and mobile availability.

## Composition

The single member is upgrades/side-effects/ordinary-session-startup-context.md, with its plain record upgrades/side-effects/ordinary-session-startup-context.eli16.md and its release fragment upgrades/next/ordinary-session-startup-context.md.

## Decision-point inventory

Unset in valid settings enables the feature. Explicit false or unreadable settings suppress it.

## 1. Over-block

The migration covers existing agents and preserves explicit choices.

## 2. Under-block

The default changes only after a valid settings read. Existing read guards and access checks still apply.

## 3. Level-of-abstraction fit

Simplest sound route: Use the existing shared flag reader for boot and mobile.

## Framework generality

The setting is resolved by the server and applies wherever the installed startup hook consumes this context.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Update migration and new installs use the same default. Existing inventory rendering remains the source for the startup block.

## 6. External surfaces

The existing startup context and authenticated mobile capability route.

## 7. Multi-machine posture

Each agent reads its own settings and inventory through the existing local paths.

## 8. Rollback cost

A code revert can leave a saved enabled:true active. To switch off this rollout, set selfKnowledge.sessionContext.enabled to false on affected agents that inherited the rollout default and verify at the next session start. Preserve pre-existing explicit choices and record which settings the rollback changes.

## Conclusion

Both entry points use one decision about feature availability. The injected block grew from 0 to 620 characters for one ordinary test agent with one invented inventory key. This measures the block alone.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Verify the installed behavior through the already assigned Identity check after rollout.

## Evidence pointers

Startup lifecycle, mobile availability, route defaults, config defaults, migration and renderer unit coverage.. The injected block grew from 0 to 620 characters for one ordinary test agent with one invented inventory key. This measures the block alone.

## Seen before

The existing renderer, mobile route, feature gate and update migration implement the same feature.

## Constitution check

The conformance check read 113 standards and raised one possible Maturation Path finding. Identity resolved it for candidate 9a88c670. The existing startup context has already run at the development-agent stage. This change completes the user-facing follow-up to reduce repeated requests for setup information. The original design in docs/specs/session-boot-self-knowledge.md, Availability, names Rule 76 as the condition for this follow-up. The per-agent opt-out, fail-open hook, bounded rendering and audit continue to apply. The independent installed check remains pending.

## Second-pass review

**Reviewer:** Echo, independent Identity and Security Levels session.

Identity independently accepted the final candidate at 9a88c670. The mobile boundary repair changes tests only relative to the reviewed source at 90ca7578. The review receipt is 2687e186. The ordinary mobile case checks availability and inventory state. The explicit-off case checks that the existing opt-out still applies.
Identity confirmed on that code pass stands and approved the Rule 76 disposition with the rollback correction.

Operations confirmed the same source and test changes on 4639dce8 and b7d227ce using d80cb9f1. The documentation now distinguishes the current default from the earlier development rollout. The combined type check passed on the new base.
The package check required the companion guide to reflect the current rollout. The revised pair efad90af and 279b75fd changes only that guide. The source, tests and type-check results are unchanged.
