# When an end-of-turn check stops a turn, the session now sees why

**What changed.** Two checks that run when a session finishes a turn (the response review and the false-claim check) can stop the turn and give a reason to fix. They wrote that reason in a form both Claude Code and Codex read only from a check that ends normally, and then ended with an error code instead. So the reason was dropped: Codex printed "Stop hook exited with code 2 but did not write a continuation prompt to stderr", and the session had to guess what was wrong. Both checks now end normally after writing the reason, so it reaches the session.

**Why.** Found on 10 Dec 2026 while diagnosing that Codex message on a long-running session.

**What stays the same.** The checks stop a turn in exactly the same cases as before, and let it through in the same cases.

## What to Tell Your User

Nothing. This only affects how the agent's own sessions receive review feedback.
