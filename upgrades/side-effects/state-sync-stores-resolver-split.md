# Side effects: the stateSync stores map moves out of server.ts into resolveFinalStateSyncStores

In plain words: `src/commands/server.ts` built `_stateSyncStoresResolved` (the per-store `enabled` map the record emitter, the receive advert and the union readers consult) in an inline IIFE. That IIFE sat at TypeScript's TS2563 control-flow-analysis limit for the enclosing function, so adding one more condition made `tsc` fail. Its body now lives, unchanged, in `resolveFinalStateSyncStores(input)` in `src/core/resolveStateSyncStores.ts`; server.ts passes the same values it used to read from scope and keeps the variable name and type annotation.

Tier 1. Size: 1 new source file (about 40 lines of body, moved verbatim), 1 call site in server.ts, 7 source-string test expectations repointed, 1 new unit test file. No decision point. No behaviour change.

## What changes for running agents
Nothing. The function body is the IIFE body character for character; every free variable it read now arrives on `input` under the same name and is destructured back into locals, so every expression, its evaluation order and its short-circuits are the same:
- `resolveCorrectionLearningMode(config)` and `resolveDevAgentGate(config.ecosystemIdeas?.enabled, config)` are imported into the module and still called inside it, so the first is still only reached when the journal is on (both are pure reads of config anyway).
- `coherenceJournal` is only read for truthiness (`!!coherenceJournal`), as before.
- In the "nothing forces a store on" case the function returns `_stateSyncStoresBase` itself (the same object, or `undefined`), as the IIFE did.

The function is named `resolveFinalStateSyncStores`, not `resolveStateSyncStores`, because `src/core/devAgentGate.ts` already exports a `resolveStateSyncStores` (it builds the base map) and server.ts imports it.

## Decision-point inventory
None. No gate, check or threshold is added, removed or changed.

## Over-block
No issue identified: the map is unchanged for every input.

## Under-block
No issue identified: the map is unchanged for every input.

## Level of abstraction
A pure function in core, called once from server.ts. Testable without booting the server, which the inline IIFE was not.

## Signal vs authority
No change. The map is consumed by the same funnels with the same `enabled === true` semantics.

## Interactions
The seven source-string wiring tests that read the IIFE text out of server.ts now read the same lines from the new module, and also check that server.ts passes the matching flag into the call. Their intent is unchanged.

## External surfaces
None.

## Multi-machine posture
Unchanged: each machine resolves its own map from its own config and journal, as before.

## Rollback
Revert the commit.

## Second-pass review
Reviewer: independent code-review subagent, no author context, read only. CONCUR, 29 Nov 2026 08:52 PT.
- The function body is IDENTICAL to origin/main's IIFE once indentation is ignored.
- All 15 free names are passed in, the short-circuit order is unchanged, and the else case returns the same base object.
- The call site evaluates at the same point. Every input is assigned before it, so the snapshot equals what the closure would read.
- The seven wiring tests were moved to a two-part check and none were weakened. Nothing stale is left.
- No compile risk was spotted.
- Nits, accepted: the pinning test has no case for monitoring.failureCallouts false with the journal on, and none for a base failureCallout being overwritten.

## Evidence
- `tests/unit/resolveStateSyncStores.test.ts` (new): everything off with no base returns `undefined`; everything off with a non-empty base returns its own map (base entries kept, failureCallout added, base untouched), since any base is truthy; each flag on by itself; the journal alone; the kill switches; a mixed case that also checks the base is not mutated.
- Repointed source-string tests: `tests/unit/chief-of-staff-store-wiring.test.ts`, `tests/unit/work-board-wiring.test.ts`, `tests/unit/project-app-custom-wiring.test.ts`, `tests/unit/recommended-services-wiring.test.ts`, `tests/unit/ws52-account-follow-me-wiring.test.ts`, `tests/e2e/telegram-topic-name-replication-alive.test.ts`, `tests/e2e/conversation-graph-suggestion-decisions-alive.test.ts`.

Note added after the first booked test run (29 Nov, 09:00). One pinning test wrongly expected the same base object back when the base was non-empty. Any base is truthy, so both the IIFE and the function return their own map in that case. The test was corrected to the actual behaviour, which is unchanged from main. The code itself was not changed.
