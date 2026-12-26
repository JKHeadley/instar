# The stop check asks a model only when somebody could hear the answer: side effects

**Change class:** correction — corrects: observed: measured on 26 December 2026 on the installed version 1.3.2683, the end of a turn was held 5.3 to 11.9 seconds by a background check whose answer nobody could hear — surface: the end of every turn of a session on an ordinary installation

Tier 1. Runtime file: src/server/routes.ts, src/monitoring/StopNotifier.ts, src/core/AutonomousSessions.ts, docs/specs/NOTIFY-ON-STOP-SPEC.md, docs/specs/NOTIFY-ON-STOP-SPEC.eli16.md. Test file: tests/integration/stop-notify-named-run-route.test.ts, tests/unit/StopNotifier.test.ts, tests/unit/autonomous-run-goal.test.ts, tests/e2e/stop-gate-time-budget-lifecycle.test.ts, tests/integration/stop-gate-shadow-deferred-budget.test.ts.

- **Harm removed.** At the end of every turn a background check asked a model whether the session had stopped too early, and the session waited for the answer. In the ordinary watching mode that answer changes nothing unless a notice about it can reach somebody. Measured on 26 December 2026 with a stand-in model that had real answering times, the turn was held 5.3 to 11.9 seconds, 7.7 in the middle, against 0.1 to 0.3 seconds without the question.
- **Smallest change.** Before asking, the check looks whether a notice could follow at all, by the conditions of the notice itself. If not, the turn ends at once.
- **Left out on purpose.** The blocking mode with its limit on repeated reminders, the notice about a background run that stopped too early, the observation behind the self-deferral guard, the reminder about open pull requests, and every check that asks no model.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: if a background run starts in the few seconds in which the model would have answered, its first stop is not told; the next one is.
- **Failure.** If the question to the notice fails, or the note about the run cannot be read, the model is asked as before.
- **Does the server wait?** Less than before. The new question reads what is already at hand, and one small file only when no live run was found.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks the turns of its own sessions, as before. Nothing new is stored or shared; the new count lives in memory and starts again with the server.
- **External surfaces.** The end of a turn. The route that answers the hook gives one new short reason, shadow-not-asked, and the log route has one more count, shadow.notAsked. On an installation with the guard off, such stops no longer leave a row, so the log command shows them only in that count. Stops of an unnamed or unclear run used to leave a line in the log of the watchers; in this state they now leave only the count as well. Where the comparison with the faster first model is set to watch only, unheard stops no longer add to it. The counter of repeated reminders does not grow from them, so a later switch to the blocking mode starts from real answers.
- **Rollback.** Revert the commit. Nothing is stored in a new form.

## Seen before

- **Searched:** every reader of the answer in the source, scripts and dashboard, the feature ladders, the specs of the check and of the notice, all tests that call the route, open pull requests and the history of the files.
- **Found:** one reader that tells a person, the notice about a stopped background run. One reader that collects answers, the observation behind the self-deferral guard; where it is on, the turn is not held, and nothing changes there. The rows are otherwise only shown by a command and counted by nobody.
- **Not a repeat:** the sampling of these questions applies only where that guard is on. This change is about installations where it is off.
- **Honest limit:** the times come from the real hook, route and check with a stand-in model. A complete outside installation with its own model was not measured.

## Constitution check

One completed run, 113 standards, two possible points, both answered. No code changed after it.

- **Does the limit of one notice for each time window decide whether the model is asked?** No. The early end looks only at whether anybody could be told at all: Telegram, the switch of the notice, and a live background run with a name and a conversation. The time window is checked later, when the notice speaks, exactly as before. So a second stop within the window is still judged and leaves its row.
- **Is there proof through a real conversation?** The time was measured with the real hook, route and check of an installed version, but with a made-up ending and a stand-in model, and the texts say so. The cases on the new code call the real route and show that no model is asked. The same measurement is repeated on the installed version afterwards; until then nothing here claims a measured time for the new code.

## Framework generality

The check runs in the server and answers the hook at the end of a turn. It treats a session the same on every framework that has this hook, claude-code, codex-cli or gemini-cli.
