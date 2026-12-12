# Side-Effects Review — take twelve existing startup blocks out of the server function's flow chain

**Version / slug:** `server-startup-flow-margin`
**Date:** `2026-12-12`
**Author:** `Echo`
**Change class:** correction — corrects: observed: on 12 Dec 2026 the hooked group commit failed the type check with TS2563 ("containing function is too large for control flow analysis") at src/commands/server.ts line 40682 when signed placement v6 and persistMeta v8 were combined, and persistMeta alone on main plus three cars failed at 40638 — surface: the type check of `startServer` in src/commands/server.ts
**Second-pass reviewer:** Echo Small Failures (knows the server), CONCUR on 5a5f0a06, 12 Dec 2026 (message bf769405)
**Base:** `255adb6258` (main)

## Summary of the change

TypeScript stops analysing a function when the chain of branch points it walks for one reference reaches 2,000 deep. In `startServer`, references near the end (the shutdown handler) are walked back through every branch point since the start of the foreground block. A copy of the compiler instrumented for this change measured the deepest walk on main at **1,995**, from `stopHeartbeat` at line 40790, against the limit of 2,000. That is a margin of 5, less than one car.

The change wraps twelve existing top-level statements of the foreground block, unchanged inside, in `await (async () => { ... })();`. This is the file's own pattern: the mesh-rpc block and 47 smaller blocks already use it, with the same comment. The compiler analyses an async function on its own, so each block's branch points leave the startup chain. **Measured after: deepest walk 1,673** (same reference), a margin of 327. The full type check is clean (0 errors), and no other file changes.

The wrapped blocks (start lines on main): 7298 (coordinator identity), 11396 (app-native conversations), 12035 (Slack), 13530 (resume queue), 14818 (fold coordinator), 19670 (relogin), 24039 (threadline pipe spawner), 24268 (threadline bootstrap), 29101 (machine pool registry), 37044 (session-pool E2E store), 38376 (trust journey), 40531 (autostart). Diff: +48 lines in one file, four per block (two comment lines, the opening line and the closing line). Nothing inside a block moves or changes.

Most wrapped blocks do assign outer variables that later code reads (eleven of the twelve; for example `leaseCoordinatorRef`, `_slackAdapter`, `machinePoolRegistry`). At run time that is unchanged: each wrapper is awaited where the block stood, so every assignment completes before the next statement runs. The candidates rejected were those where wrapping made the compiler refuse the build, because later code relies on the compiler seeing the assignment: `sharedIntelligence` 8741 and 9174, `anthropicRegistration` 5924, `coherenceJournal` 6196, `_lineSteward` 28806, and the PresenceProxy block 20331. They stay as they are.

Weaker type view (no runtime effect), found by the reader: six variables are declared `= null` and assigned only inside a wrapper. The compiler now types their later direct reads as `null`:
- `resumeQueue`, `resumeDrainer`, `autonomousLivenessReconciler` and `prHandLease`, in the AgentServer arguments (about line 38981);
- `subscriptionReloginRuntime`, in the ternary at about 39630;
- `_machineLoadSampler`, at about 30075-30087.

The build passes and run-time behaviour is unchanged, but type checking of those few lines is weaker for future edits. Declaring them with a type and no initializer would restore it; that is left for a later edit to those lines.

## How "no behaviour change" is shown

For each wrapped block, a syntax-tree check over the main source found:
- no `return` and no `break` or `continue` leaving the block;
- no `arguments` and no `this`;
- 1 to 21 `await`s already inside each block.

Every wrapped statement is an `if` or a `try`, so nothing it declares was visible after it before the change either. The arrow is awaited where the block stood, so statements after it run after it finishes, as before. An exception propagates the same way: the `try` blocks catch their own, as before, and the `if` blocks' exceptions reject the awaited promise, which throws at the same point in `startServer`.

The one runtime difference: when an `if` block's condition is false, or its awaits are skipped, startup now yields one microtask turn where it did not before. Only promise callbacks already queued can run in that turn, not timers or I/O. The file already accepts this for its existing 48 wrapped blocks.

## UX Impact
Who sees it: no user. What the user sees: nothing changes; startup does the same work in the same order. First contact: none, since no message, route or page changes. The only added code is the wrapper line `await (async () => {` and its closing line around twelve existing startup blocks in src/commands/server.ts.

## Decision-point inventory
None. This is a mechanical refactor with no gate, filter or authority.

## 1. Over-block
None.

## 2. Under-block
Not applicable. The margin is not permanent: code added to `startServer` uses it up. The Chief's working rule (new server wiring in its own module, one calling line in the function), together with Small Failures' planned pre-commit depth report, is what keeps it.

## 3. Level-of-abstraction fit
Wrapping in place is the smallest diff that frees margin. Moving blocks into modules would free the same margin with hundreds of lines of parameter plumbing.

## 4. Signal vs authority compliance
Not applicable: no decision logic.

## 5. Interactions
- **Signed placement v6:** Stewardship's own extraction. It edits lines 189, 29404 and 32265-34073, inside the mesh-rpc block, which this car does not touch (agreed 08:53, message 7142ed1c).
- **persistMeta v8 and the flush car:** these re-pin on this car.
- **Merges:** any car whose server.ts edit falls inside a wrapped block still applies, because the inner lines are unchanged and only shifted.

## 6. External surfaces
None.

## 7. Multi-machine posture
Not applicable (a compile-time change).

## 8. Rollback cost
One revert.

## Proof
- Full `tsc --noEmit -p tsconfig.json` on the Studio: 0 errors.
- Measured the deepest flow walk with an instrumented compiler copy (TypeScript 5.9.3): main 1,995, after 1,673.
- Screen owed on the Mini: tsc, lint, and the server boot tests (e2e).

## Second-pass review
**Reviewer:** Echo Small Failures and Big Delays (non-author), 12 Dec 2026, CONCUR on tree 5a5f0a06 (message bf769405). Source read plus a TypeScript-parser check of all twelve wrappers:
- exactly 48 added lines, nothing inside any block changed;
- no return to startServer, no labelled break or continue, no this, arguments or var;
- assignments are safe because each wrapper is awaited inline;
- the microtask point is confirmed.

It asked for two record corrections (the rejected-candidates sentence, and the six-variable type note), both made here; the source is unchanged from 5a5f0a06.
