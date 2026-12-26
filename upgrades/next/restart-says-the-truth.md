# The restart command says when nothing was restarted

## What Changed

Before: a refused restart was answered with "Session restarted.". After: the answer says that the session was not restarted, and why, when the reason is a known one. A restart that went through is still answered with "Session restarted.".

## What to Tell Your User

If you ask for a restart and I cannot do it, I tell you so and say why.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A person who writes /restart in Telegram is told "Session restarted." also when the restart was refused, for example because the session was restarted too often in a short time. The person then waits for a session that is as stuck as before. No live case is counted: the fault was found by reading the code, and a test that fails on the old code shows it. New test files: tests/unit/restart-says-the-truth.test.ts, tests/unit/restartRefusalText.test.ts and tests/e2e/restart-refused-answer-lifecycle.test.ts. Planned failures on the code before this change: exactly 3 of the 5 cases in the first file. The other two files need the new source file. On the code before the change, exactly 3 of the 5 cases of tests/unit/restart-says-the-truth.test.ts fail, as planned. With the change, joined with main of 26 December, 1,454 unit, 192 integration and 65 end-to-end cases pass and none fails; the silent-fallback check (11 of 11) and the fixed-wait check (5 of 5) are among them. All 58 lint steps pass. Telegram and the terminal are stand-ins, and the session is invented. The command handler, the server's own piece of code and the part that restarts sessions with its limit are the real ones.
