<!-- bump: patch -->

## What Changed

When a Codex session refuses an agent message before typing anything, for example because its rollout baseline is missing, the sender is now told the message was refused, not that "the message may have arrived". Before, every failed send read as an unknown outcome, so the sender could not tell a certain refusal from a possible arrival. A send that fails after typing may have begun still reads as an unknown outcome. Nothing is retried that was not retried before.

## What to Tell Your User

Nothing to do. When one of your agents messages a session that cannot take the message, its record now says plainly that the message was refused.

## Summary of New Capabilities

None; a fix to the wording of one delivery result.

## Evidence

tests/unit/refused-before-typing-cmt2792.test.ts: through the real message router and delivery, a refusal flag reads as "refused before typing" with no "may have arrived", a failure without the flag and a tmux layer without the read stay "outcome unknown", a typed message never reads the flag, and the production tmux operations take SessionManager's flag for the current send only, set it for their own confined-pane refusal, never pass a stale flag to a physical failure, and clear it on the next send. Against a real SessionManager with the Codex fixture: a confined pane, a session with no rollout id, a rollout file that is gone and the journal's own backpressure refusal each refuse with nothing pasted and set the flag once; a throw after the row was prepared, and a throw from prepare's readback after its commit, leave no flag (outcome unknown), and the committed row stays prepared; a typed message leaves no flag and clears an old one.
