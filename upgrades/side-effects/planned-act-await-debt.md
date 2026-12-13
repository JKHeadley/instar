# Side-Effects Review — the planned-act cold read waits for its frontier debt before exiting

**Version / slug:** `planned-act-await-debt`

**Change class:** correction — corrects: observed: tests/integration/graph-native-planned-act.test.ts failed the Studio main confirmation run of 62c15b6d (13 Dec 2026) with ENOENT reading its peer-frontier debt folder, because the cold process could exit before its proof exchange with the surviving machine wrote the debt — surface: that test and the cold-read helper's opt-in wait only

## Summary of the change

Test files only; no src file changes.

- `tests/helpers/graph-owned-cold-read.mjs`: new opt-in input fields `awaitFrontierDebt` (default false) and `awaitFrontierDebtMs` (default 30000). When `awaitFrontierDebt` is true, after the read and before printing, the process polls every 250 ms until `<stateDir>/conversation-graph/peer-frontier/<canonicalHash('echo')>` holds a debt `.json` file (refusal files, named `refusal-*.json`, do not count). On timeout it prints `frontierDebt: 'not-written-within-<ms>ms'` with the manager's `ownerStep` and its recorded open-step failures, then exits 0 as before. Callers that do not set the field are unchanged.
- `tests/integration/graph-native-planned-act.test.ts`: the restored-M1 cold-process call passes `awaitFrontierDebt: true` with `awaitFrontierDebtMs: waitDeadlineMs(30_000)` (the existing load-scale helper, `tests/helpers/loadScale.ts`), and checks the debt folder exists with a message carrying the helper's diagnostic before reading it. The read skips `refusal-*.json` files, which share the folder and are not debts. That call sits inside the shared `nonemptyAct` body, so it serves both restored-M1 cases (`nonemptyAct(true)` and `nonemptyAct(true,true)`); both already read the debt folder. The three `it(...)` calls are unchanged.

What drives the exchange in the cold process (read on origin/main 62c15b6d): the one read goes through the surface's owner step (`ConversationGraphDefaultSurface.ts` lines 32-33 and 89: with no mounted runtime, `ownerRuntime` awaits `manager.ensureOwner` in full), `ensureOwner` (`ConversationGraphDefault.ts` line 257, ending in `compose(publication,true)` at line 261) and `compose`, which calls `synchronizeFrontiers` (line 288 for a fresh runtime, line 284 for an open one). `synchronizeFrontiers` (line 314) probes machine1 and calls `GraphCustodyPeerFrontier.observeHead`/`observe` (lines 84 and 89), which `persist` the debt (line 87, creating the folder with `ensureGraphLocalDirectory`). A failed probe is caught per peer, so `compose` continues and arms the 10-second upkeep (`start()`, line 428, called at the end of line 288), which re-runs `compose` → `synchronizeFrontiers`. Waiting therefore lets the upkeep retry a probe that failed under load.

Proven: the debt folder is created only by `persist` and the refusal write; the test read it unconditionally after the cold process exited; the cold process's own read and its 10 s upkeep are the two paths that can write it.
Inferred: on the failing run the first probe failed or did not finish before the process exited (the cold process's stderr is shown only on a non-zero exit, so the log holds nothing). If `compose` throws before line 288's `this.start()`, no upkeep runs and the wait cannot help; the new diagnostic names that case (`ownerStep`, open-step failures) instead of ENOENT.

## Decision points

None. No block/allow surface, no gate, no runtime decision is added or changed.

## Self-action

unbounded-self-action: n/a (closed). Test-only change; the wait is bounded by the caller's deadline.

## Signal vs authority

No signal or authority surface. Nothing here decides, blocks or acts in the product.

## Multi-machine posture

Not applicable. Test-only; no state, sync or machine-specific path changes.

## Rollback cost

Revert the two test files. No data, migration or agent-installed file is involved.

## Seen before

Searched: graph-native-planned-act failures on main | peer-frontier ENOENT | graph-owned-cold-read callers
Found: main a53ed93f failed this file on Sat 12 Dec 2026 11:50 PT with a 'graph-bootstrap-peer...' error (a failure, not a retry); main 62c15b6d's confirmation run failed it on Sun 13 Dec 2026 01:02 PT with ENOENT on the debt folder, and its isolation rerun passed.
Differs: no earlier fix touched this wait; the cold read had no wait for the peer exchange before.

## Second-pass review

**Reviewer:** Scaling the Test Line, an independent session that wrote none of this change, source read on tree bc5fd420 over main 62c15b6d (2026-12-13): CONCUR. Skipping refusal records in the debt read is sound for this proof: refusals are stored separately (GraphCustodyPeerFrontier.ts 61-67, 85-89), a verified newer observation persists debt and throws before clearRefusal so both files can coexist, and ConversationGraphDefault.ts 314 keeps that throw from recording a new refusal; the test still requires a 2/2 observation, the withheld canary and false current readiness, so a refusal alone fails. Noted, not required: attaching the timeout details to the final observation assertion would keep the named cause for a refusal-only folder.
