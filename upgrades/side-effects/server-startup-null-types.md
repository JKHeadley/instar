# Side-Effects Review — nine startup values keep their declared type after the wrappers

**Version / slug:** `server-startup-null-types`
**Date:** `2026-12-12`
**Author:** `Echo`
**Change class:** no-behaviour-change — type-only: nine null-initialised startup variables keep their declared type after the startup wrappers; emitted JavaScript identical
**Second-pass reviewer:** Echo Small Failures and Big Delays, CONCUR on ff68ca47, 12 Dec 2026 (message 0e05be85)
**Base:** `de7b971c2e` (main; re-cut from 855a90ab09, server.ts unchanged between)

## Summary of the change

The startup-flow fix (#4622, on main since 12 Dec 21:22 UTC) moved twelve startup blocks into awaited async functions, next to 48 blocks already wrapped that way. Nine variables are declared `= null` in `startServer` and assigned only inside one of those blocks. The compiler does not see an assignment made inside another function, so it narrowed every later direct read in `startServer` to the initializer's type, `null`. The reader of that car recorded six of them as a weaker type view, left to a later edit; this is that edit (CMT-4069). A probe over every read in the file found three more of the same kind, which this edit also covers.

The nine declarations change from `let x: T | null = null;` to `let x = null as T | null;`. The declared type is the same. The assigned value is now typed `T | null`, so the narrowing on assignment keeps `T | null` instead of `null`. The value at run time is still `null`.

The record of #4622 suggested "a type and no initializer". That form was not used: the outer reads would then fail the compiler's used-before-assigned check (the assignments are inside the wrappers), and the run-time value would become `undefined` instead of `null`.

Variables: `resumeQueue`, `resumeDrainer`, `autonomousLivenessReconciler`, `prHandLease` (declared at 13423-13471), `subscriptionReloginRuntime` (19690), `_machineLoadSampler` (21850), and the three found by the probe: `_cosProtocol` (13444), `_cosLoop` (13446), `_writeAdmissionOwnershipStore` (30171). Diff: 10 lines changed in src/commands/server.ts, nothing else.

## How "no behaviour change" is shown

- `ts.transpileModule` over main's server.ts and the changed one gives byte-identical JavaScript (sha256 prefix `3aded3faf45cd25c`, 3,068,964 bytes each). `null as T` emits `null`.
- A type probe walks every identifier reference in server.ts (53,170) and lists those typed `null` or `never`. On main, 10 belong to these nine variables: `_machineLoadSampler` at 30077; `_writeAdmissionOwnershipStore` at 37770; `resumeQueue`, `resumeDrainer`, `autonomousLivenessReconciler`, `prHandLease`, `_cosLoop`, `_cosProtocol` at 38983 (the AgentServer arguments); `subscriptionReloginRuntime` at 39632 (`null` and `never` in the ternary). After the change: 0. The probe's other hits are ordinary local narrowing, not caused by a wrapper, and are unchanged: `as never` casts (`row` 28864-28865), exhaustive guards (`t`, `payload`, `err`), and `parsed` at 25441-25447, which is assigned in a try block.
- Full `tsc --noEmit -p .` on the Studio: 0 errors.
- Deepest control-flow walk (instrumented TypeScript 5.9.3): 1,675 before and after, `stopHeartbeat` at 40842; TS2563 0.

## UX Impact
Who sees it: no user. What the user sees: nothing; the compiled JavaScript is identical. The only change is the declaration form, for example `let resumeQueue = null as import('../monitoring/ResumeQueue.js').ResumeQueue | null;` in src/commands/server.ts.

## Decision-point inventory
None. A type-annotation change with identical emitted code.

## 1. Over-block
None.

## 2. Under-block
Not applicable. The probe over every reference in the file finds no remaining read narrowed to `null` by a wrapper. A new variable declared `= null` and filled inside a wrapper would bring the effect back; it is harmless at run time, and this probe finds it.

## 3. Level-of-abstraction fit
The declaration is where the type comes from, so the fix is there, not at the ten reads.

## 4. Signal vs authority compliance
Not applicable: no decision logic.

## 5. Interactions
None at run time. Any car editing these ten lines re-pins; none is known in flight.

## 6. External surfaces
None.

## 7. Multi-machine posture
Not applicable (a compile-time change).

## 8. Rollback cost
One revert.

## Second-pass review
**Reviewer:** Echo Small Failures and Big Delays (non-author), 12 Dec 2026 16:47 PT, CONCUR on tree ff68ca47750d4b2cd6a3a0d609760840ad37d13b (message 0e05be85). Checked: the code diff is exactly the nine declarations; ts.transpileModule of main and the change gives byte-identical JS (3,068,964 bytes, sha256 3aded3faf45cd25c), re-run by the reader; the no-initializer form is rightly avoided (assignments in wrappers are not definite assignment for outer reads, and the value would start undefined). Relied on the author's type probe and full tsc. Advisory taken: the Change class line now carries its reason.
