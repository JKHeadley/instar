# Side-Effects Review — Group: one helper limit per machine

**Version / slug:** `group-one-helper-limit-per-machine`

**Change class:** correction — corrects: observed: an agent with a smaller limit refused to start any AI helper while its neighbour's helpers filled the shared list, although the computer had room, and a damaged list was read as empty so every process could start its full number again — surface: all agents on one computer use the highest limit any live one has set, below a ceiling that follows from the memory, and a damaged list pauses new starts for up to five seconds while live processes write themselves in again

## Summary of the change

Every process on a computer uses the highest limit of the live ones, below a memory ceiling. A damaged list pauses new starts while live processes write themselves in again. Tier 1.

## Composition

The single member is upgrades/side-effects/one-helper-limit-per-machine.md, with its plain record upgrades/side-effects/one-helper-limit-per-machine.eli16.md and its release fragment upgrades/next/one-helper-limit-per-machine.md.

## Decision-point inventory

- `HostSpawnSemaphore.acquire` — modify — compares with the shared limit and refuses during a recount.
- `HostSpawnSemaphore.pruneDead` — modify — a dead process that wrote down its limit stops counting at once; an older one still after five minutes.

## 1. Over-block

Up to five seconds of refusal after damage. A lower limit on a computer with little memory.

## 2. Under-block

An older version keeps its own limit and can still erase a damaged list.

## 3. Level-of-abstraction fit

The rule stays in the one primitive that counts helpers.

## 4. Signal and authority

The hard limit stays where it was. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

Fixed arithmetic. No model call is added.

## 5. Interactions

The list keeps its format. The limits are in a second file under the same lock.

## 6. External surfaces

`GET /spawn-limiter` shows the shared limit. No route or setting changes.

## 7. Multi-machine posture

Machine-local.

## 8. Rollback cost

Revert the commit. No flag, migration or state repair.

## Conclusion

A small fix for a fault that made an agent go quiet. No live run.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts nothing by itself. Its timer runs only while this process has helpers and writes only this process's own helpers back; it makes the limit on starts hold after damage.

## Evidence pointers

tests/unit/host-spawn-machine.test.ts, tests/unit/host-spawn-semaphore.test.ts and tests/unit/host-spawn-semaphore-burst-invariant.test.ts.

## Seen before

- **Searched:** main's history and source, and open pull requests, for `host-spawn-holders`, `resolveSpawnCap` and `spawn cap`.
- **Found:** 2026-11-28, an agent with a smaller limit was refused for 25 minutes; and 2026-11-29, the open pull requests #4125 and #4138, which fix this together with an operator ceiling, new settings and notices, and conflict with main.
- **Differs:** this takes only the shared limit and the damaged list from #4125. #4125 closes when this is published. #4138 stays open for the parts about replies.

## Second-pass review

**Reviewer:** echo-machine-stewardship (Machine Stewardship), the non-author reviewer

The reviewer reproduced five faults in three versions: a released helper could come back after a changed setting, damage to both files lifted the pause, a lock left by a dead process kept a starting server from writing down its limit, an older reference kept the old limit, and it kept the old setting for reply slots. Each was fixed with a test that fails on the version before it. The reviewer then agreed.
