# Work Stays Off Accounts the Operator Has Set Aside

**Change class:** capability — ladder: not applicable: no feature flag, behaviour follows the presence of the operator record on placement that already runs everywhere

## What this is

An agent can run its work on several subscription accounts. Sometimes the operator says to keep new work off one of them for a while, for example because a person needs what is left of it. That instruction is written to a small record file with who said it, the message it came from and when it ends. Until now only a separate pacing helper read that file, so Instar itself could put the next session right back on the account.

## What changes

- Every automatic account choice now reads the record and skips the accounts it lists, including a second slot that holds the same login.
- A restarted session that would keep its previous account does not keep it if that account is set aside.
- If only set-aside accounts have room, routine new work waits and the refusal names the record. Urgent work still starts on the machine's default login.
- If the file cannot be read for a moment, the last good reading stays in force.
- The account list marks which accounts are set aside.

## Known limits

If nothing else qualifies, a session can still start on a default login that is set aside. The Codex chooser cannot tell which account the default Codex login is. An older automatic login switcher does not read the record yet. Each machine reads its own copy. There has been no live run.

## How to undo it

Remove the record file, or revert the change. There is no setting or stored data to repair.

## Seen before

- **Searched:** main's history and source for placement exclusions, the exclusion record, `spawnAccount`, `codexSpawnAccount`, `selectAccount` and the proactive swap's target choice.
- **Found:** #3408 (2026-11-22, window-aware account choice), #3729 (2026-11-23, manual balance against unused allowance), #4139 (2026-11-29, weekly reset order), #4611 (2026-12-12, Fable-aware swap pick) and #4872 (2026-12-20, a recreated session keeps its last account); each changes the order or timing of a choice among eligible accounts, and none reads the operator's record.
- **Differs:** the first time Instar's own choosers read the record, which until now only an agent-side pacing guard did.
