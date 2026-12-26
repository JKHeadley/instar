# Silent folding trials read the whole answer

<!-- bump: patch -->

## What Changed

The silent folding trial (`contextBudget.fold.shadow`) took the agent's note from the Stop event, which keeps only the last 200 characters of an answer, so every trial ended as `handoff-unparseable`. It now reads the note from the session's transcript, only when written after the request, with secrets removed as before. The runner also looks 75 seconds after a turn end instead of in the same second, when closing hooks still run and the token ledger is behind; a new turn end starts the wait anew, and an error in the look gives the warning `[fold-shadow] Stop trigger failed` instead of an uncaught exception. At most ten trials begin in 24 hours on one machine (`day-cap` in the record).

## What to Tell Your User

Nothing. The trials are silent, and live conversations are still not shortened.

## Summary of New Capabilities

None. This repairs an existing trial.

## Evidence

No trial had finished; three real notes pass the reader and the checker when they arrive whole. New cases stand in `tests/unit/fold-shadow-runner-boot.test.ts`; the end-to-end case in `tests/e2e/context-budget-fold-shadow-alive.test.ts` now runs its turn end through the real shortening step.
