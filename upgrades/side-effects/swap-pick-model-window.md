# Side-Effects Review — a swap for a Fable session skips accounts whose Fable window is full

**Change class:** correction — corrects: observed: 2026-12-12 01:34 PT an exhausted-account swap placed a Fable session on an account at Fable 100 percent, where it walled on its first call — surface: the account a reactive swap picks for a Fable session skips accounts whose Fable window is at or over the soft threshold while another has Fable room
**Version / slug:** `swap-pick-model-window`
**Date:** `2026-12-12`
**Author:** `Echo Bugs`
**Second-pass reviewer:** Echo Gemini Support (non-author), CONCUR 76ce32b8, 2026-12-12 01:48 PT

## Summary of the change

Harm prevented: a walled Fable session is moved onto an account with weekly room but a full Fable window and walls again on its first call, so the rescue does nothing and the session stays stopped until the Fable reset. This happened to a ladder session on 11 Dec and again on 12 Dec 01:34 PT.

`src/core/QuotaAwareScheduler.ts`: `selectAccount`'s plain (not window-aware) path, given a Fable model, drops accounts whose known Fable window is at or over the soft threshold while at least one candidate has Fable room. When none has room, the candidate set is unchanged, the same fallback `rankAccounts` already uses, so `placeable` and `selectAccount` stay in step and the pick never empties. An unread or unknown Fable window is not treated as full. `onQuotaPressure`'s reactive pick passes the session's model, read through a new optional `sessionModel` hook. It never throws: no model means today's pick. The window-aware path already ranks by model and now receives it. `src/commands/server.ts` wires `sessionModel` from the running session record. `src/core/UsageWallRescue.ts`: the "being moved" notice check passes the session's model to the same pick.

## Decision-point inventory

- Changed: the reactive account pick for a session whose recorded model is Fable. Its candidate set excludes Fable-full accounts when another has Fable room.
- Unchanged: picks for non-Fable or unknown models; repair, manual and proactive explicit-target paths; placement of new sessions (no model passed there).

## 1. Over-block
A Fable session with every Fable window full still gets an account (fallback), as before. No account is newly excluded for any other model.

## 2. Under-block
The legacy proactive monitor's existence check for an alternate stays model-blind; the swap it triggers goes through the reactive pick, which is now model-aware. New-session placement is not changed here.

## 3. Level-of-abstraction fit
The rule lives in the one shared pick function, beside the existing Fable rule of the window-aware ranking.

## 4. Signal vs authority compliance
Readings decide as before; the session record's model is a fact, not a guess. A missing reading is never read as full.

## 4b. Judgment-point check
No new judgment point. A deterministic filter with a fallback.

## 5. Interactions
The reactive path was documented as byte-identical to v1.3.722 (I6, anti-thrash work). This deliberately changes it, only for Fable sessions with a Fable-full candidate, and the comment says so.

## 6. External surfaces
None.

## 7. Multi-machine posture
Machine-local by design: the pick acts on sessions on this machine using this machine's pool readings.

## 8. Rollback cost
Revert the commit. No state or config.

## Seen before

Searched: swap picks account with full Fable window | per-model window ignored in reactive account choice (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-11 memory lesson (wall rescue ignores per-model (Fable) windows: a Fable session sat walled on an account at Fable 100 percent, weekly 82 percent, until a manual swap); 2026-12-11 ruling log (no Fable session placed on that account until its Fable reset or the fix installs)
Differs: the 11 Dec work made the rescue notice and act on a Fable wall; it still moved the session with the model-blind pick. This car makes the pick itself read the session's model, on the plain and window-aware paths.

## Conclusion
Small, deterministic correction to the shared account pick, with the existing fallback kept.

## Second-pass review (if required)

**Reviewer:** Echo Gemini Support (echo-gemini-support), who did not write this change, 12 Dec 2026 01:48 PT, read tree 2cc117c3 on 325b8f50: CONCUR, no named harm. The pick never empties and placeable stays in step; an unread Fable window is not full; non-Fable, null and unset models are unchanged on the plain path; the other selectAccount callers pass no model; the sessionModel lookup never throws or blocks. Noted, not holds: with window-aware choice on, a non-Fable session now ranks as 'non-fable' instead of 'unknown', which differs only in the last tiebreak of an exact tie (Fable room versus id), so it is not byte-identical there; on the plain path a 100 percent Fable reading whose reset has passed still counts as full, which can only skip an account while another has room. On the window-aware path the old reactive call passed no model at all, which fits the 01:34 incident; passing it is the main fix for agents with window-aware choice on.

## Evidence pointers
- tests/unit/swap-pick-model-window.test.ts
