# Give ordinary sessions their startup context: side effects

**Change class:** correction — corrects: observed: ordinary agents can ask again for setup details they already have — surface: session startup context

Tier 1. Runtime file: src/core/BootSelfKnowledge.ts, src/config/ConfigDefaults.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/scaffold/templates.ts, src/server/routes.ts. Test file: Startup lifecycle, mobile availability, route defaults, config defaults, migration and renderer unit coverage..

- **Harm removed.** Ordinary agents can start without the local context they need to understand their setup.
- **Smallest change.** Resolve an unset session context flag to enabled and share that decision between startup and the mobile route.
- **Left out on purpose.** Inventory rendering, the data sources, and the mobile permission checks.
- **Over-block and under-block.** Explicit false still disables the feature. Missing, unreadable or malformed settings suppress the inventory.
- **Failure.** The existing fail-open startup behavior and generic decryption warning are preserved.
- **Does the server wait?** The change adds no network call or model call.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each agent reads its own settings and inventory through the existing local paths.
- **External surfaces.** The existing startup context and authenticated mobile capability route.
- **Rollback.** A code revert can leave a saved enabled:true active. To switch off this rollout, set selfKnowledge.sessionContext.enabled to false on affected agents that inherited the rollout default and verify at the next session start. Preserve pre-existing explicit choices and record which settings the rollback changes.
- LIVE: on with the installation

## Seen before

The existing renderer, mobile route, feature gate and update migration implement the same feature.

## Constitution check

The conformance check read 113 standards and raised one possible Maturation Path finding. Identity resolved it for candidate 9a88c670. The existing startup context has already run at the development-agent stage. This change completes the user-facing follow-up to reduce repeated requests for setup information. The original design in docs/specs/session-boot-self-knowledge.md, Availability, names Rule 76 as the condition for this follow-up. The per-agent opt-out, fail-open hook, bounded rendering and audit continue to apply. The independent installed check remains pending.

## Framework generality

The setting is resolved by the server and applies wherever the installed startup hook consumes this context.
