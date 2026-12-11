# Side-Effects Review — the wall rescue counts the Fable window for a Fable session

**Version / slug:** `wall-rescue-model-window`
**Date:** `2026-12-11`
**Author:** `Echo (Echo Bugs session)`
**Change class:** correction — corrects: observed: on 11 Dec 2026 the usage-wall rescue saw the Chief of Staff's Fable session stopped at its Fable limit twice (14:25, 14:37) and refused both times as source-not-walled, because its check counted only the 5-hour and weekly windows (weekly 82%, fable 100%); the session sat stopped 18 min until moved by hand, and would have waited about 22 h — surface: UsageWallRescue corroborate
**Second-pass reviewer:** `independent reviewer subagent (see below)`

## Summary of the change

`src/core/UsageWallRescue.ts`: `corroborate()` (the check that a settled wall banner is real before a proven-identity session is moved) now uses `wallUtilization(account, model)` instead of `bindingUtilization(account.lastQuota)`. It is the max of the 5-hour and weekly windows plus, only when the session's model classifies as Fable (`classifyLaunchModel`) and the reading measured it (not `fableUnknown`), the Fable window. `walledWindowResetMs()` takes the same model so a Fable wall's reset is known for the resets-soon hold. The session's model comes from the record `getSession` already returns (server.ts passes the full running-session record, which carries `model`); the deps type gains the optional field. Both call sites (the move in `attempt`, the wording in `describeWall`) pass it, so the wording never promises a move the code will not make. Rule from the Chief (3c7b2ff1): a full model window corroborates only for a session using that model.

## Decision-point inventory

- `corroborate()` in UsageWallRescue: for a Fable session whose Fable window is at or over the soft threshold while 5-hour and weekly are under it, the answer changes from hold (source-not-walled) to move. Every other input gives the same answer as before.

## 1. Over-block

None: no case that was moved before is now held. The change only adds a reason to move.

## 2. Under-block (moves it now makes)

A Fable session showing a settled wall banner on an account whose measured Fable window is full is moved. If the banner were stale while the Fable window is full, the session is moved once more than strictly needed: one restart onto an account with room, the same cost the rescue already accepts for untagged sessions. A session whose model is unrecorded keeps the old reading (5-hour and weekly only), so it is held exactly as before.

## 3. Level-of-abstraction fit

The corroboration is the only place the rescue turns the account reading into "the wall is real"; the fix sits there. Placement already reads the Fable window for Fable launches (windowAwareBindingPct), so this brings the rescue in line with placement rather than adding a new rule.

## 4. Signal vs authority compliance

No new authority. The rescue already holds the authority to move; this corrects a false "account has room" reading that vetoed it. The model is taken from the session's own record, not guessed.

## 5. Interactions

- After a corroborated wall the rescue remembers the account as walled for 30 minutes (observedWalls, existing). A Fable wall now enters that memory too, so for up to 30 minutes new sessions of any model avoid that account at spawn. Bounded and in the safe direction; it also keeps a new Fable session off the full account.
- `isKnownWalled` and the Codex placement path are unchanged (account-level, no model).
- The target choice of the move (QuotaAwareScheduler.onQuotaPressure, which ranks accounts with no model) and the selectAccount call in describeWall are unchanged and still ignore the Fable window. So a Fable session can be moved onto an account whose Fable window is also full, or be told "being moved" when no account has Fable room; it would wall again and be moved again. That is bounded by the 10-minute per-session check interval and the 12-moves-per-hour cap, and is no worse than today's stop until the Fable reset. Follow-up (owner Echo Bugs): pass the session's model into target selection.

## 6. External surfaces

None. No config key, route or file format. The wall-rescue status route shows "swapped" where it showed "source-not-walled" for this case.

## 7. Rollback cost

Revert the one file; or turn the rescue off with subscriptionPool.wallRescue.enabled false (existing switch).

## Second-pass review

**Reviewer:** independent non-author reviewer subagent (fresh context, did not write the change), 2026-12-11 14:45 PT: CONCUR. Checked: wallUtilization differs from bindingUtilization only for a Fable-classified model with a measured, finite Fable window; walledWindowResetMs likewise, and isKnownWalled (no model) keeps the old answer; both call sites pass session.model with session in scope; classifyLaunchModel counts claude-fable-5-2 and the fable alias, not sonnet/opus ids or null; the server's getSession returns the Session record whose type carries model (types.ts:146); the 30-minute wall memory side effect is bounded and safe; each test assertion traced through the code and expected to pass (fresh within 60 min, soft 90, reset ~22.5 h past the 15-minute hold, fresh rescue per test, selectAccount finds roomy). Gap noted, not a hold: target selection ignores the Fable window (recorded above as a follow-up).
