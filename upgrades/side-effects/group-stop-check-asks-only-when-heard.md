- **Harm:** at the end of every turn a background check asked a model whether the session had stopped too early, and the session waited for the answer. In the ordinary watching mode that answer changes nothing unless a notice about it can reach somebody. Measured on 26 December 2026 with a stand-in model that had real answering times, the turn was held 5.3 to 11.9 seconds, 7.7 in the middle, against 0.1 to 0.3 seconds without the question.
- **Smallest change:** before asking, the check looks whether a notice could follow at all, by the conditions of the notice itself. If not, the turn ends at once.
- **Left out on purpose:** the blocking mode with its limit on repeated reminders, the notice about a background run that stopped too early, the observation behind the self-deferral guard, the reminder about open pull requests, and every check that asks no model.

# Side-Effects Review — Group: the stop check asks a model only when somebody could hear the answer

**Version / slug:** `group-stop-check-asks-only-when-heard`

**Change class:** correction — corrects: observed: measured on 26 December 2026 on the installed version 1.3.2683, the end of a turn was held 5.3 to 11.9 seconds by a background check whose answer nobody could hear — surface: the end of every turn of a session on an ordinary installation

## Summary of the change

routes.ts skips the model in the watching mode with the guard off when StopNotifier.ts says that nobody could be told. StopNotifier.ts has that question as a function of its own and uses it for the notice too. AutonomousSessions.ts tells a run file that cannot be read from no run. Tier 1, the lightest of the review levels: one early exit in a check that blocks nothing, undone by a revert.

## Composition

The single member is upgrades/side-effects/stop-check-asks-only-when-heard.md, with its plain record upgrades/side-effects/stop-check-asks-only-when-heard.eli16.md and its release fragment upgrades/next/stop-check-asks-only-when-heard.md.

## Decision-point inventory

One, and it only leaves work out. It is decided by fixed conditions of the notice, never by a text, and only where the answer could not have changed anything.

## 1. Over-block

None. Nothing is refused or held back.

## 2. Under-block

If a background run starts in the few seconds in which the model would have answered, that one stop is not told. A conversation that cannot be found counts as nobody, because the notice would not find it either.

## 3. Level-of-abstraction fit

Simplest sound route: the one route that asks the model, with the one rule that decides about the notice.

## Framework generality

The check runs in the server and answers the hook at the end of a turn. It treats a session the same on every framework that has this hook, claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The limit on repeated reminders stands before it and the sampling behind it, both unchanged. The faster first model and the repeat of an earlier answer come after it, so neither runs without a listener.

## 6. External surfaces

The end of a turn. The route that answers the hook gives one new short reason, shadow-not-asked, and the log route has one more count, shadow.notAsked. On an installation with the guard off, such stops no longer leave a row, so the log command shows them only in that count. Stops of an unnamed or unclear run used to leave a line in the log of the watchers; in this state they now leave only the count as well. Where the comparison with the faster first model is set to watch only, unheard stops no longer add to it. The counter of repeated reminders does not grow from them, so a later switch to the blocking mode starts from real answers.

## 7. Multi-machine posture

Each machine checks the turns of its own sessions, as before. Nothing new is stored or shared; the new count lives in memory and starts again with the server.

## 8. Rollback cost

Revert the commit. Nothing is stored in a new form.

## Conclusion

A turn no longer waits for an answer that nobody can hear. The end of a turn was measured five times with and five times without the question on 26 December 2026, on the installed version 1.3.2683, with a made-up ending, in an empty folder, and with a stand-in model whose answering times follow real calls: 5.3, 5.8, 7.7, 9.8 and 11.9 seconds against 0.1 to 0.3 seconds. The full green run was made on head ab729e56. The sealed change agrees with that head in every file under src. Since then the two texts of the spec changed and one expected value in an existing test, which names the new count.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added; there are fewer model calls.

## Evidence pointers

tests/integration/stop-notify-named-run-route.test.ts, tests/unit/StopNotifier.test.ts, tests/unit/autonomous-run-goal.test.ts, tests/e2e/stop-gate-time-budget-lifecycle.test.ts, tests/integration/stop-gate-shadow-deferred-budget.test.ts. The end of a turn was measured five times with and five times without the question on 26 December 2026, on the installed version 1.3.2683, with a made-up ending, in an empty folder, and with a stand-in model whose answering times follow real calls: 5.3, 5.8, 7.7, 9.8 and 11.9 seconds against 0.1 to 0.3 seconds. The full green run was made on head ab729e56. The sealed change agrees with that head in every file under src. Since then the two texts of the spec changed and one expected value in an existing test, which names the new count.

## Seen before

- **Searched:** every reader of the answer in the source, scripts and dashboard, the feature ladders, the specs of the check and of the notice, all tests that call the route, open pull requests and the history of the files.
- **Found:** one reader that tells a person, the notice about a stopped background run. One reader that collects answers, the observation behind the self-deferral guard; where it is on, the turn is not held, and nothing changes there. The rows are otherwise only shown by a command and counted by nobody.
- **Not a repeat:** the sampling of these questions applies only where that guard is on. This change is about installations where it is off.
- **Honest limit:** the times come from the real hook, route and check with a stand-in model. A complete outside installation with its own model was not measured.

## Constitution check

One completed run, 113 standards, two possible points, both answered. No code changed after it.

- **Does the limit of one notice for each time window decide whether the model is asked?** No. The early end looks only at whether anybody could be told at all: Telegram, the switch of the notice, and a live background run with a name and a conversation. The time window is checked later, when the notice speaks, exactly as before. So a second stop within the window is still judged and leaves its row.
- **Is there proof through a real conversation?** The time was measured with the real hook, route and check of an installed version, but with a made-up ending and a stand-in model, and the texts say so. The cases on the new code call the real route and show that no model is asked. The same measurement is repeated on the installed version afterwards; until then nothing here claims a measured time for the new code.

## Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change, read the code and the whole route on 26 December 2026. Jev read the meaning and Simplify read its limits, both on the same day and neither of them the author.

**Verdict:** PASS on the code, PASS on the meaning, PASS on the limits

1. The notice itself answers whether somebody could be told, in a function without side effect, and uses the same function when it speaks. Asking uses up nothing of its limit of one notice for each time window.
2. The early end stands behind the limit on repeated reminders and before both models. The blocking mode never reaches it.
3. A run file that cannot be read, a notice that fails to answer, and a guard that is not clearly off all lead to the question, as before.
4. The first draft would have skipped everywhere. The author found that the observation behind the self-deferral guard still uses these answers, so the change is limited to installations where that guard is off.
5. Simplify asked for a more exact text in the spec: the rule holds only in the watching mode with that guard off. It was corrected.
6. Two effects are stated openly: such stops leave no row and show up only in a count, and the counter of repeated reminders does not grow from them.
