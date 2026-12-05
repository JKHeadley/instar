# Side-effects review: Antigravity parity, batch 5 (revoke deletes the whole slot)

**Tier:** 1. One source file (about 50 lines) plus one new test file. Parity gap G3 in `.instar/state/handoffs/agy-parity-scan-20261203.md`, verified against the code.
- Review: four rounds.
  - Round 1: I raised point (a) myself (`~/projects/tools` would widen), and narrowed the widening.
  - Round 2: OBJECT on a slot shared by two rows. I added the sibling guard.
  - Round 3: CONCUR, with a containment suggestion, which I applied.
  - Round 4: CONCUR on diff sha256 75bb308a.
- Tests: Mini run I, 2026-12-03 10:34 (tree 0666ccde): account-followme-agy-slot-wipe 10, account-followme-revocation-wiring 13, account-followme-revocation-server-wiring 17, 40 of 40 passed. Typecheck: the commit's slot-precheck.

**Change class:** correction — corrects: observed: revoking an Antigravity account deleted only the pool row's recorded home, so the other home's login (usually `<slot>/tools`) survived the revoke — surface: the follow-me wipe deletes the whole slot when that is safe

## What changes
- The new exported `slotDeletionTarget(configHome, framework)` returns the slot folder for an Antigravity path that is recognisably a slot or one of its two homes, and only when that folder's own name is a slot name. Anything else is returned as the recorded path, expanded.
- `defaultDeleteSlot` deletes that target, or only the recorded home when `narrow` is set. It checks `isProtectedConfigHome` on both paths.
- `buildCooperativeWipe` sets `narrow` in two cases:
  - another pool row's home is the slot or sits inside it, or that row maps to the same slot;
  - the pool list throws.
- The token is only ever deleted with its folder; it is never opened (terms clause 6).

New framework-id literals: none. Stage-B certified closure: unchanged, at 157 files with none unclassified. No certified file was edited.

## Behaviour changes to know about
- **Deleted on a revoke:** for an Antigravity account alone in its slot, the slot's run logs and job scratch go along with both homes. That is right for a revoked account. Any saved resume entry that pointed there fails its containment check and starts fresh.

## Not in this batch (tracked in the parity notes as F1-F3)
- **F1:** every Antigravity, Gemini or Pi revoke stays pending until its deadline, because these frameworks have no logout command. This is older than this batch, and it changes what a revoke means, so it gets its own review.
- **F2:** follow-me slots shared across agents on one machine, and the lossy sanitising of the slot name.
- **F3:** a running session could write its token back after the delete.

## Signal vs authority
No new authority. The existing operator-revoked wipe now deletes more of the same account's own data, and its guard can only make the delete smaller.

## Risks considered
- **Deleting something that is not this account's slot.**
  - The widening requires a slot-named folder.
  - The protected-folder check runs on the folder actually deleted.
  - A shared slot narrows back to the recorded home.
  - Every one of these cases is tested.
- **Rollback:** revert this commit. The delete then goes back to the recorded home only.

## Class-Closure Declaration (display-only mirror)
Not applicable. The operator triggers the revoke; nothing here starts it on its own.
