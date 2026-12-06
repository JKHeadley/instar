# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

Revoking an Antigravity account now deletes both of its sign-ins.

An Antigravity account keeps its sign-in in two places. One is the folder used for reviews; the other is the folder used for sessions and jobs. Each place has its own login. When an account was revoked from a machine, the follow-me wipe deleted only the folder the pool row recorded. Older rows recorded the review folder, so the work folder's login was left behind.

- `src/core/accountFollowMeCooperativeWipe.ts`: the new `slotDeletionTarget` points the delete at the whole slot for an Antigravity row. It does this only when the recorded path sits in a folder whose own name is a slot name. Any other path, and every other framework, is deleted exactly as recorded.
- If another pool row uses the same slot, or has its home inside it, the delete stays on the recorded folder, and one log line names that row.
- The protected-folder check now runs on both the recorded path and the folder actually deleted.

## What to Tell Your User

When you remove an Antigravity account from a machine, I now clear its sign-in completely, instead of leaving part of it behind.

## Summary of New Capabilities

Removing an Antigravity account now fully signs it out on that machine.

## Evidence

`tests/unit/account-followme-agy-slot-wipe.test.ts` covers:
- either home, or the slot itself, maps to the slot;
- an unrecognised path is deleted exactly as recorded;
- `~/projects/tools` never widens to `~/projects`;
- a bare `~/toolless` never widens to `$HOME`;
- other frameworks are unchanged;
- a slot shared by two rows is not widened, including when the other row is a different framework whose home sits inside the slot.

The existing revocation wiring tests pass unchanged.
