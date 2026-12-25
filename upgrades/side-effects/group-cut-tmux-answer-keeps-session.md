# Side-Effects Review — An answer that tmux cut short no longer ends a live session

**Version / slug:** `group-cut-tmux-answer-keeps-session`

**Change class:** correction — corrects: observed: on 25 December 2026 a live script session counted as dead for one request and was refused with 403, in the check of a pull request — surface: the check whether a session is alive

## Three questions

1. **Harm removed, and how often:** one failed check of a pull request, on 25 December 2026: a live session was refused with 403 because the server took it for dead. That the cut answer caused this very refusal is inferred. Measured with the same question on a busy machine with tmux 3.8: 3 cut answers in 31,400, and the old rule reads one of the three as a dead session.
2. **Smallest change:** one rule of one line, asked in the three places that read this answer: when the start command and the later field pane_dead are both empty, the answer was cut and the session stays alive.
3. **Left out on purpose:** asking tmux again, a setting for tmux, and the other places that read tmux answers. All of them were looked at; no case was seen there.

## What is known and what is inferred

- Known: when the answer about a shell that was really left over is cut, that shell counts as alive until the next whole answer.
- Known: two other readers would take a missing first field as a fact, the list of session names in SessionLivenessOracle and the window list in mcpProcessReaperDeps. In 31,400 measured answers the first field was never missing; they are not changed.
- Known: sessions whose program is claude or node were never affected.
- Inferred: the refused request in the failed check was such a cut answer. The run left no record of the answer itself.

## What changes

- `src/core/SessionManager.ts`: paneAnswerCutShort, asked in the blocking check, in the check of the monitor and in its older form.
- `tests/unit/session-manager-is-session-alive-async-tristate.test.ts`: one new case, for all three: a cut answer keeps the session, a whole answer about a bare shell still ends it.

## 1. Over-block

A left-over shell whose answer was cut is kept for one more round. The next whole answer ends it.

## 2. Under-block

An answer that is cut before the name of a program that is no shell was already read as alive and stays so.

## 3. Level-of-abstraction fit

At the place that reads the answer. The shared function that judges a program name is not changed, because another caller asks it without the later field.

## 4. Signal vs authority compliance

No new power: the rule can only keep a session, never end one.

## 4b. Judgment-point check

No judgment by the program: two fields are empty or they are not. A whole answer always fills in pane_dead with 0 or 1.

## 5. Interactions

A planned change lets the monitor ask once for all sessions. It was joined with this one: the test file runs on both together, and its left-over shell is still ended.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

A person whose helper script runs on a busy machine keeps it; it does not vanish from the list because the machine was slow for a moment.

## Self-action
none: the check answers when it is asked and starts nothing by itself.

## Simplest robust route
simplestRobustRoute: Required outcome: a slow machine never makes a live session look dead. Asking again was left out: on a busy machine the second answer can be cut too. Putting the rule into the shared function was tried and left out: the planned question for all sessions would then keep every left-over shell for good. Failure prevented: a live session taken for dead. Guard: the new case, which fails on the old code.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine asks its own tmux about its own sessions, because a session and its window exist only on the machine that runs them.

## Team posture
Who may see: nothing new is shown. Who may act: the answer decides only whether a session counts as running; who may use a session is decided by the same checks as before.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** open pull requests, the history of the file, the server logs of two machines, and every place in the program that reads a tmux answer
- **Found:** one planned change to the same file, which asks once for all sessions; no earlier repair of this
- **Differs:** the planned change asks less often; this one reads a cut answer correctly.

## Constitution check

Constitution check, one run on this text, 25 December 2026 12:22: completed, one remark. Rule 57 (Judgment Within Floors): two empty fields do not prove that tmux cut the answer; it could also be malformed, so the state should stay unknown. Answer: the rule does treat it as unknown. In these three places an answer that cannot be read already keeps the session until the next check, and a cut or malformed answer now joins that class. The rule never ends a session, and a whole answer always names pane_dead, so a real left-over shell is not hidden by it.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, 25 December 2026, read on the join with the planned change. A first form of this change was withdrawn after such a reading.
